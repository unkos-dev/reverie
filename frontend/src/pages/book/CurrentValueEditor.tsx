/**
 * In-place Current-cell metadata editor for the Book comparison matrix.
 *
 * Captures one opening revision and ETag per edit session across retries until Reload,
 * skips mutations when submitted values are unchanged, and stops awaiting the form action
 * on unmount while leaving an in-flight Relay save undisposed.
 */
import {
  Suspense,
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type SyntheticEvent,
} from "react";
import {
  Dialog as AriaDialog,
  FieldError as AriaFieldError,
  Form,
  Input as AriaInput,
  Label as AriaLabel,
  Text as AriaText,
  TextArea as AriaTextArea,
  TextField,
} from "react-aria-components";
import { FocusScope } from "react-aria/FocusScope";
import { ErrorBoundary } from "react-error-boundary";
import {
  graphql,
  useFragment,
  useMutation,
  usePreloadedQuery,
  useQueryLoader,
  useRelayEnvironment,
  type PreloadedQuery,
} from "react-relay";

import { editingFailureAction } from "@/api/graphql";
import {
  TypeaheadMultiSelect,
  type TypeaheadOption,
} from "@/components/library/TypeaheadMultiSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { publicationCalendarDate } from "@/lib/format/datetime";
import { invalidateAfterMetadataEdit } from "@/lib/relay/library-visit";
import type { TypeaheadMultiSelect_suggestions$key } from "@/lib/relay/__generated__/TypeaheadMultiSelect_suggestions.graphql";
import type { CurrentValueEditor_locks$key } from "@/lib/relay/__generated__/CurrentValueEditor_locks.graphql";
import type {
  CurrentValueEditor_opening$data,
  CurrentValueEditor_opening$key,
} from "@/lib/relay/__generated__/CurrentValueEditor_opening.graphql";
import type { CurrentValueEditorQuery as EditorQuery } from "@/lib/relay/__generated__/CurrentValueEditorQuery.graphql";
import type { CurrentValueEditorSaveMutation as SaveMutation } from "@/lib/relay/__generated__/CurrentValueEditorSaveMutation.graphql";

const editorQuery = graphql`
  query CurrentValueEditorQuery($id: ID!) @throwOnFieldError {
    ...TypeaheadMultiSelect_suggestions
    manifestation(id: $id) {
      id
      ...CurrentValueEditor_locks
      work {
        id
      }
      currentMetadataVersions {
        fieldName
        versionId
      }
      metadata {
        ...CurrentValueEditor_opening
      }
    }
  }
`;

const openingFragment = graphql`
  fragment CurrentValueEditor_opening on MetadataRevision @throwOnFieldError {
    id
    etag
    title
    subtitle
    description
    language
    publisher
    publicationDate
    isbn10
    isbn13
    pages
    authors(first: 20) {
      edges {
        node {
          name
        }
      }
    }
    tags(first: 50) {
      edges {
        node {
          name
        }
      }
    }
    workIdentifiers(first: 20) {
      edges {
        node {
          scheme
          value
        }
      }
    }
    manifestationIdentifiers(first: 20) {
      edges {
        node {
          scheme
          value
        }
      }
    }
  }
`;

const locksFragment = graphql`
  fragment CurrentValueEditor_locks on Manifestation @updatable {
    lockedFields
  }
`;

const saveMutation = graphql`
  mutation CurrentValueEditorSaveMutation($input: UpdateMetadataInput!) {
    updateMetadata(input: $input) {
      __typename
      ... on MetadataSaved {
        manifestation {
          metadata {
            ...CurrentValueEditor_opening
          }
          ...BookPage_book
          ...LibraryTable_cell
          ...MetadataMatrix_manifestation
        }
      }
      ... on StaleBaseline {
        message
      }
      ... on MetadataInvalid {
        message
        fieldErrors {
          field
          message
        }
      }
      ... on FieldsLocked {
        message
        fields
      }
      ... on NotFound {
        message
      }
    }
  }
`;

type MetadataPatchInput = SaveMutation["variables"]["input"]["patch"];

/** Revert pointer captured at save time so Undo can restore the previous version or clear an empty field. */
export type EditorRevertTarget = {
  fieldName: string;
  versionId: string | null;
};

type CurrentVersionPointer = {
  readonly fieldName: string;
  readonly versionId: string | null | undefined;
};

function canonicalField(field: string): string {
  return field === "subjects" ? "tags" : field;
}

function identifierTarget(
  field: string,
): { level: "work" | "manifestation"; scheme: string } | null {
  const match = /^identifiers\.(work|manifestation)\.(.+)$/.exec(field);
  if (match === null) return null;
  const level = match[1] === "work" ? "work" : "manifestation";
  return { level, scheme: match[2] };
}

function isListFieldName(field: string): field is "contributors.author" | "tags" {
  return field === "contributors.author" || field === "tags";
}

function openingListForField(opening: CurrentValueEditor_opening$data, field: string): string[] {
  if (field === "contributors.author") {
    return opening.authors.edges.map((edge) => edge.node.name);
  }
  if (field === "tags") {
    return opening.tags.edges.map((edge) => edge.node.name);
  }
  return [];
}

function openingValueForField(opening: CurrentValueEditor_opening$data, field: string): string {
  switch (field) {
    case "title":
      return opening.title;
    case "subtitle":
      return opening.subtitle ?? "";
    case "description":
      return opening.description ?? "";
    case "language":
      return opening.language ?? "";
    case "publisher":
      return opening.publisher ?? "";
    case "pub_date":
      return opening.publicationDate == null
        ? ""
        : publicationCalendarDate(opening.publicationDate);
    case "pages":
      return opening.pages == null ? "" : String(opening.pages);
    case "isbn_13":
      return opening.isbn13 ?? "";
    case "isbn_10":
      return opening.isbn10 ?? "";
    default: {
      const target = identifierTarget(field);
      if (target === null) return "";
      const edges =
        target.level === "work"
          ? opening.workIdentifiers.edges
          : opening.manifestationIdentifiers.edges;
      return edges.find((edge) => edge.node.scheme === target.scheme)?.node.value ?? "";
    }
  }
}

type ParseResult =
  | { ok: true; empty: boolean; patch: MetadataPatchInput }
  | { ok: false; message: string };

function requiredEmptyMessage(field: string): string | null {
  switch (field) {
    case "title":
      return "Title cannot be empty.";
    case "language":
      return "Language cannot be empty.";
    case "contributors.author":
      return "Authors cannot be empty.";
    default:
      return null;
  }
}

function validateScalarValue(field: string, raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return requiredEmptyMessage(field);
  }
  if (
    field === "pages" &&
    (!/^[1-9]\d*$/.test(trimmed) || !Number.isSafeInteger(Number(trimmed)))
  ) {
    return "Pages must be a positive whole number.";
  }
  return null;
}

function buildPatchFromText(field: string, raw: string): ParseResult {
  const error = validateScalarValue(field, raw);
  if (error !== null) return { ok: false, message: error };
  const trimmed = raw.trim();
  switch (field) {
    case "title":
      return { ok: true, empty: false, patch: { title: trimmed } };
    case "subtitle":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { subtitle: trimmed === "" ? null : trimmed },
      };
    case "description":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { description: trimmed === "" ? null : trimmed },
      };
    case "publisher":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { publisher: trimmed === "" ? null : trimmed },
      };
    case "pub_date":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { publicationDate: trimmed === "" ? null : trimmed },
      };
    case "language":
      return { ok: true, empty: false, patch: { language: trimmed } };
    case "isbn_13":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { isbn13: trimmed === "" ? null : trimmed },
      };
    case "isbn_10":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { isbn10: trimmed === "" ? null : trimmed },
      };
    case "pages":
      return {
        ok: true,
        empty: trimmed === "",
        patch: { pages: trimmed === "" ? null : Number(trimmed) },
      };
    default: {
      const target = identifierTarget(field);
      if (target === null) {
        return { ok: false, message: `Unsupported field '${field}'.` };
      }
      const entry = [{ scheme: target.scheme, value: trimmed === "" ? null : trimmed }];
      return {
        ok: true,
        empty: trimmed === "",
        patch:
          target.level === "work"
            ? { workIdentifiers: entry }
            : { manifestationIdentifiers: entry },
      };
    }
  }
}

function buildPatchFromList(field: "contributors.author" | "tags", terms: string[]): ParseResult {
  if (field === "contributors.author") {
    if (terms.length === 0) {
      return { ok: false, message: "Authors cannot be empty." };
    }
    return { ok: true, empty: false, patch: { contributors: { author: terms } } };
  }
  return {
    ok: true,
    empty: terms.length === 0,
    patch: { tags: terms.length === 0 ? null : terms },
  };
}

function readListFromFormData(formData: FormData, field: string): string[] {
  return formData
    .getAll(field)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function buildUndoTarget(
  field: string,
  openedPopulated: boolean,
  currentVersions: readonly CurrentVersionPointer[],
): EditorRevertTarget | null {
  const canonical = canonicalField(field);
  const pointer =
    currentVersions.find((entry) => canonicalField(entry.fieldName) === canonical)?.versionId ??
    null;
  if (openedPopulated && pointer === null) return null;
  return { fieldName: canonical, versionId: openedPopulated ? pointer : null };
}

type CapturedOpening = {
  generation: number;
  manifestationId: string;
  metadata: CurrentValueEditor_opening$data;
  locksKey: CurrentValueEditor_locks$key;
  workId: string | undefined;
  suggestionsKey: TypeaheadMultiSelect_suggestions$key;
  currentVersions: readonly CurrentVersionPointer[];
};

type CurrentValueEditorProps = {
  manifestationId: string;
  field: string;
  label: string;
  multiline?: boolean;
  onSaved: (undo: EditorRevertTarget | null) => void;
  onCancel: () => void;
};

/**
 * Render the in-place React Aria form editor for one unlocked metadata field.
 *
 * Calls `onSaved` with the save-time revert target (`null` when an already-populated field
 * has no unique backing version pointer) and `onCancel` on escape, cancel, or an unchanged save.
 */
export function CurrentValueEditor({
  manifestationId,
  field,
  label,
  multiline = false,
  onSaved,
  onCancel,
}: Readonly<CurrentValueEditorProps>): ReactElement {
  const [queryRef, loadQuery, disposeQuery] = useQueryLoader<EditorQuery>(editorQuery);
  const [reloadRef, loadReload, disposeReload] = useQueryLoader<EditorQuery>(editorQuery);
  const [captured, setCaptured] = useState<CapturedOpening | null>(null);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);

  useEffect(() => {
    loadQuery({ id: manifestationId }, { fetchPolicy: "network-only" });
    return () => {
      disposeQuery();
      disposeReload();
    };
  }, [disposeQuery, disposeReload, loadQuery, manifestationId]);

  function handleCaptured(
    capturedId: string,
    metadata: CurrentValueEditor_opening$data,
    locksKey: CurrentValueEditor_locks$key,
    workId: string | undefined,
    suggestionsKey: TypeaheadMultiSelect_suggestions$key,
    currentVersions: readonly CurrentVersionPointer[],
  ): void {
    setCaptured((prev) => ({
      generation: (prev?.generation ?? 0) + 1,
      manifestationId: capturedId,
      metadata,
      locksKey,
      workId,
      suggestionsKey,
      currentVersions,
    }));
    setReloading(false);
    setReloadError(null);
    disposeReload();
  }

  function handleReloadRequest(): void {
    if (reloading) return;
    setReloading(true);
    setReloadError(null);
    loadReload({ id: manifestationId }, { fetchPolicy: "network-only" });
  }

  if (captured === null) {
    return (
      <div className="space-y-2">
        <ErrorBoundary
          fallback={
            <p role="alert" className="text-danger-text text-xs">
              Could not load current metadata.
            </p>
          }
        >
          <Suspense fallback={<p className="text-fg-muted text-xs">Loading editor…</p>}>
            {queryRef != null ? (
              <OpeningReader queryRef={queryRef} onCapture={handleCaptured} />
            ) : (
              <p className="text-fg-muted text-xs">Loading editor…</p>
            )}
          </Suspense>
        </ErrorBoundary>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onPress={onCancel}>
            Cancel
          </Button>
        </div>
        <p className="text-fg-muted text-xs">Save or cancel {label} to make other changes</p>
      </div>
    );
  }

  return (
    <>
      {reloading && reloadRef != null ? (
        <ErrorBoundary
          fallback={null}
          onError={() => {
            setReloading(false);
            setReloadError("Could not reload metadata.");
            disposeReload();
          }}
        >
          <Suspense fallback={null}>
            <OpeningReader queryRef={reloadRef} onCapture={handleCaptured} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      <EditorFields
        key={captured.generation}
        manifestationId={captured.manifestationId}
        field={field}
        label={label}
        multiline={multiline}
        captured={captured}
        reloading={reloading}
        reloadError={reloadError}
        onReload={handleReloadRequest}
        onSaved={onSaved}
        onCancel={onCancel}
      />
    </>
  );
}

function OpeningReader({
  queryRef,
  onCapture,
}: Readonly<{
  queryRef: PreloadedQuery<EditorQuery>;
  onCapture: (
    manifestationId: string,
    metadata: CurrentValueEditor_opening$data,
    locksKey: CurrentValueEditor_locks$key,
    workId: string | undefined,
    suggestionsKey: TypeaheadMultiSelect_suggestions$key,
    currentVersions: readonly CurrentVersionPointer[],
  ) => void;
}>): null {
  const data = usePreloadedQuery<EditorQuery>(editorQuery, queryRef);
  const manifestation = data.manifestation;
  if (manifestation == null) {
    throw new Error("Book metadata was not found.");
  }
  const opening = useFragment<CurrentValueEditor_opening$key>(
    openingFragment,
    manifestation.metadata,
  );
  const capturedOnceRef = useRef(false);
  useEffect(() => {
    if (capturedOnceRef.current) return;
    capturedOnceRef.current = true;
    onCapture(
      manifestation.id,
      opening,
      manifestation,
      manifestation.work?.id,
      data,
      manifestation.currentMetadataVersions,
    );
  }, [data, manifestation, onCapture, opening]);
  return null;
}

const UNMOUNTED = Symbol("editor-unmounted");

function waitForAbort(signal: AbortSignal): {
  promise: Promise<typeof UNMOUNTED>;
  cancel: () => void;
} {
  let onAbort: (() => void) | undefined;
  const promise = new Promise<typeof UNMOUNTED>((resolve) => {
    if (signal.aborted) {
      resolve(UNMOUNTED);
      return;
    }
    onAbort = () => {
      resolve(UNMOUNTED);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
  return {
    promise,
    cancel: () => {
      if (onAbort !== undefined) {
        signal.removeEventListener("abort", onAbort);
      }
    },
  };
}

type EditorActionState = {
  submittedText?: string;
  errors: Readonly<Record<string, string>>;
  formError: string | null;
  stale: boolean;
};

function EditorFields({
  manifestationId,
  field,
  label,
  multiline,
  captured,
  reloading,
  reloadError,
  onReload,
  onSaved,
  onCancel,
}: Readonly<{
  manifestationId: string;
  field: string;
  label: string;
  multiline: boolean;
  captured: CapturedOpening;
  reloading: boolean;
  reloadError: string | null;
  onReload: () => void;
  onSaved: (undo: EditorRevertTarget | null) => void;
  onCancel: () => void;
}>): ReactElement {
  const environment = useRelayEnvironment();
  const [commitSave, isMutating] = useMutation<SaveMutation>(saveMutation);
  const unmountControllerRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    unmountControllerRef.current = controller;
    return () => {
      controller.abort();
    };
  }, []);

  const isListField = isListFieldName(field);
  const initialList = isListField ? openingListForField(captured.metadata, field) : [];
  const initialText = isListField ? "" : openingValueForField(captured.metadata, field);
  const openedPopulated = isListField ? initialList.length > 0 : initialText.trim() !== "";

  const [selectedOptions, setSelectedOptions] = useState<TypeaheadOption[]>(() =>
    initialList.map((value) => ({ value })),
  );
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [dismissedFieldError, setDismissedFieldError] = useState(false);

  function save(
    input: SaveMutation["variables"]["input"],
  ): Promise<SaveMutation["response"]["updateMetadata"]> {
    return new Promise((resolve, reject) => {
      commitSave({
        variables: { input },
        updater: (store, response) => {
          const result = response?.updateMetadata;
          if (result?.__typename === "FieldsLocked") {
            const { updatableData } = store.readUpdatableFragment<CurrentValueEditor_locks$key>(
              locksFragment,
              captured.locksKey,
            );
            updatableData.lockedFields = [
              ...new Set([...updatableData.lockedFields, ...result.fields]),
            ];
          }
        },
        onCompleted: (response: SaveMutation["response"] | undefined) => {
          const outcome = response?.updateMetadata;
          if (outcome === undefined) {
            reject(new Error("Could not save changes."));
            return;
          }
          resolve(outcome);
        },
        onError: reject,
        onUnsubscribe: () => {
          reject(new Error("Could not save changes."));
        },
      });
    });
  }

  const [state, formAction, isActionPending] = useActionState<EditorActionState, FormData>(
    async (previous, formData) => {
      const submittedRaw = formData.get(field);
      const rawText = typeof submittedRaw === "string" ? submittedRaw : "";
      const submittedList = isListField ? readListFromFormData(formData, field) : [];

      if (
        (isListField && sameList(submittedList, initialList)) ||
        (!isListField && rawText.trim() === initialText.trim())
      ) {
        onCancel();
        return previous;
      }

      const parsed = isListField
        ? buildPatchFromList(field, submittedList)
        : buildPatchFromText(field, rawText);
      if (!parsed.ok) {
        return {
          submittedText: isListField ? undefined : rawText,
          errors: { [field]: parsed.message },
          formError: null,
          stale: false,
        };
      }

      const unmountSignal = unmountControllerRef.current?.signal;
      if (unmountSignal?.aborted) return previous;

      const undoTarget = buildUndoTarget(field, openedPopulated, captured.currentVersions);
      const unmountWait = unmountSignal === undefined ? null : waitForAbort(unmountSignal);

      let result: SaveMutation["response"]["updateMetadata"];
      try {
        const savePromise = save({
          id: manifestationId,
          baseline: captured.metadata.etag,
          patch: parsed.patch,
        });
        const outcome =
          unmountWait === null
            ? await savePromise
            : await Promise.race([savePromise, unmountWait.promise]);
        unmountWait?.cancel();
        if (outcome === UNMOUNTED || unmountSignal?.aborted) return previous;
        result = outcome;
      } catch (error_) {
        unmountWait?.cancel();
        if (unmountSignal?.aborted) return previous;
        setConfirmingClear(false);
        const recovery = editingFailureAction(error_);
        let message = "Could not save changes.";
        if (recovery === "retry") {
          message = "Could not save changes. Check your connection and try again.";
        } else if (error_ instanceof Error && error_.message) {
          message = error_.message;
        }
        return {
          submittedText: isListField ? undefined : rawText,
          errors: {},
          formError: message,
          stale: recovery === "reload",
        };
      }

      setConfirmingClear(false);

      switch (result.__typename) {
        case "MetadataSaved":
          invalidateAfterMetadataEdit(environment, [field], manifestationId, captured.workId);
          onSaved(undoTarget);
          return {
            submittedText: isListField ? undefined : rawText,
            errors: {},
            formError: null,
            stale: false,
          };
        case "StaleBaseline":
          return {
            submittedText: isListField ? undefined : rawText,
            errors: {},
            formError:
              "This book's metadata was updated while you were editing. Your text is kept.",
            stale: true,
          };
        case "MetadataInvalid": {
          const canonical = canonicalField(field);
          const match = result.fieldErrors.find((item) => canonicalField(item.field) === canonical);
          const fieldMessage = match?.message ?? result.message;
          return {
            submittedText: isListField ? undefined : rawText,
            errors: { [field]: fieldMessage },
            formError: match ? null : result.message,
            stale: false,
          };
        }
        default: {
          const message =
            "message" in result && typeof result.message === "string"
              ? result.message
              : "Could not save changes.";
          return {
            submittedText: isListField ? undefined : rawText,
            errors: {},
            formError: message,
            stale: false,
          };
        }
      }
    },
    { errors: {}, formError: null, stale: false },
  );

  const isSaving = isActionPending || isMutating;
  const busy = isSaving || reloading;

  function handleBeforeSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    if (busy) {
      event.preventDefault();
      return;
    }
    setDismissedFieldError(false);

    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
    const formData = new FormData(event.currentTarget, submitter);

    if (isListField) {
      const submittedList = readListFromFormData(formData, field);
      if (sameList(submittedList, initialList)) {
        event.preventDefault();
        onCancel();
        return;
      }
      if (
        formData.get("confirm_clear") !== "true" &&
        requiredEmptyMessage(field) === null &&
        openedPopulated &&
        submittedList.length === 0
      ) {
        event.preventDefault();
        setConfirmingClear(true);
      }
      return;
    }

    const raw = formData.get(field);
    const rawText = typeof raw === "string" ? raw : "";
    if (rawText.trim() === initialText.trim()) {
      event.preventDefault();
      onCancel();
      return;
    }
    if (
      formData.get("confirm_clear") !== "true" &&
      requiredEmptyMessage(field) === null &&
      openedPopulated &&
      rawText.trim() === ""
    ) {
      event.preventDefault();
      setConfirmingClear(true);
    }
  }

  const displayedFormError = reloadError ?? state.formError;
  const activeValidationErrors = dismissedFieldError ? {} : state.errors;

  return (
    <div
      className="space-y-2"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && !busy && !confirmingClear) {
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <Form
        action={formAction}
        onSubmit={handleBeforeSubmit}
        validationErrors={activeValidationErrors}
        className="space-y-2"
      >
        {isListField ? (
          <TypeaheadMultiSelect
            suggestions={captured.suggestionsKey}
            kind={field === "contributors.author" ? "authors" : "tags"}
            label={label}
            name={field}
            valueKey="label"
            allowCreate
            autoFocus
            isReadOnly={busy}
            selected={selectedOptions}
            onChange={(next) => {
              setDismissedFieldError(true);
              if (confirmingClear) setConfirmingClear(false);
              setSelectedOptions(next);
            }}
          />
        ) : (
          <TextField
            name={field}
            defaultValue={state.submittedText ?? initialText}
            isReadOnly={busy}
            validate={(value) => validateScalarValue(field, value)}
            onChange={() => {
              setDismissedFieldError(true);
              if (confirmingClear) setConfirmingClear(false);
            }}
          >
            <AriaLabel className="sr-only">{label}</AriaLabel>
            {multiline ? (
              <AriaTextArea
                autoFocus
                rows={5}
                className="font-book text-[0.9375rem] leading-[1.55]"
                render={(props) => <Textarea {...props} />}
              />
            ) : (
              <AriaInput
                autoFocus
                inputMode={field === "pages" ? "numeric" : undefined}
                render={(props) => <Input {...props} />}
              />
            )}
            {field === "pub_date" ? (
              <AriaText slot="description" className="text-fg-muted mt-1 block text-xs">
                Use 2025, 2025-04 or 2025-04-10. Leave empty if unknown.
              </AriaText>
            ) : null}
            <AriaFieldError className="text-danger-text mt-1 block text-xs" />
          </TextField>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="submit" size="sm" isPending={isSaving} isDisabled={reloading}>
            Save
          </Button>
          <Button type="button" variant="outline" size="sm" isDisabled={busy} onPress={onCancel}>
            Cancel
          </Button>
        </div>

        {confirmingClear ? (
          <FocusScope restoreFocus>
            <AriaDialog
              role="alertdialog"
              aria-label={`Confirm clearing ${label}`}
              className="border-hairline bg-surface space-y-2 rounded-lg border p-2.5 text-xs outline-none"
            >
              <p className="text-fg font-medium">Clear {label}?</p>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="submit"
                  variant="destructive"
                  size="xs"
                  name="confirm_clear"
                  value="true"
                  isPending={isSaving}
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  isDisabled={isSaving}
                  onPress={() => {
                    setConfirmingClear(false);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </AriaDialog>
          </FocusScope>
        ) : null}
      </Form>

      {displayedFormError !== null ? (
        <div role="alert" className="text-danger-text space-y-1.5 text-xs">
          <p>{displayedFormError}</p>
          {state.stale ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              isPending={reloading}
              isDisabled={isSaving}
              onPress={onReload}
            >
              Reload
            </Button>
          ) : null}
        </div>
      ) : null}

      <p className="text-fg-muted text-xs">Save or cancel {label} to make other changes</p>
    </div>
  );
}
