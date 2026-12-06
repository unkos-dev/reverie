import { Suspense, useEffect, useRef, useState, type ReactElement } from "react";
import {
  Dialog as AriaDialog,
  Form,
  Input as AriaInput,
  Label as AriaLabel,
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

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { invalidateAfterMetadataEdit } from "@/lib/relay/library-visit";
import type { CurrentValueEditor_locks$key } from "@/lib/relay/__generated__/CurrentValueEditor_locks.graphql";
import type {
  CurrentValueEditor_opening$data,
  CurrentValueEditor_opening$key,
} from "@/lib/relay/__generated__/CurrentValueEditor_opening.graphql";
import type { CurrentValueEditorQuery as EditorQuery } from "@/lib/relay/__generated__/CurrentValueEditorQuery.graphql";
import type { CurrentValueEditorSaveMutation as SaveMutation } from "@/lib/relay/__generated__/CurrentValueEditorSaveMutation.graphql";

const editorQuery = graphql`
  query CurrentValueEditorQuery($id: ID!) @throwOnFieldError {
    manifestation(id: $id) {
      id
      ...CurrentValueEditor_locks
      work {
        id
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
    contributors(first: 20) {
      edges {
        role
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

function canonicalField(field: string): string {
  return field === "subjects" ? "tags" : field;
}

function splitListTerms(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function identifierTarget(
  field: string,
): { level: "work" | "manifestation"; scheme: string } | null {
  const match = /^identifiers\.(work|manifestation)\.(.+)$/.exec(field);
  if (match === null) return null;
  const level = match[1] === "work" ? "work" : "manifestation";
  return { level, scheme: match[2] };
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
      return opening.publicationDate ?? "";
    case "pages":
      return opening.pages == null ? "" : String(opening.pages);
    case "isbn_13":
      return opening.isbn13 ?? "";
    case "isbn_10":
      return opening.isbn10 ?? "";
    case "contributors.author":
      return opening.contributors.edges
        .filter((edge) => edge.role === "AUTHOR")
        .map((edge) => edge.node.name)
        .join(", ");
    case "tags":
      return opening.tags.edges.map((edge) => edge.node.name).join(", ");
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

function buildPatchFromText(field: string, raw: string): ParseResult {
  const trimmed = raw.trim();
  if (trimmed === "") {
    const required = requiredEmptyMessage(field);
    if (required !== null) return { ok: false, message: required };
  }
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
    case "pages": {
      if (trimmed === "") return { ok: true, empty: true, patch: { pages: null } };
      if (!/^[1-9]\d*$/.test(trimmed) || !Number.isSafeInteger(Number(trimmed))) {
        return { ok: false, message: "Pages must be a positive whole number." };
      }
      return { ok: true, empty: false, patch: { pages: Number(trimmed) } };
    }
    case "contributors.author": {
      const terms = splitListTerms(raw);
      if (terms.length === 0) {
        return { ok: false, message: "Authors cannot be empty." };
      }
      return { ok: true, empty: false, patch: { contributors: { author: terms } } };
    }
    case "tags": {
      const terms = splitListTerms(raw);
      return {
        ok: true,
        empty: terms.length === 0,
        patch: { tags: terms.length === 0 ? null : terms },
      };
    }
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

type CapturedOpening = {
  generation: number;
  manifestationId: string;
  metadata: CurrentValueEditor_opening$data;
  locksKey: CurrentValueEditor_locks$key;
  workId: string | undefined;
};

type CurrentValueEditorProps = {
  manifestationId: string;
  field: string;
  label: string;
  multiline?: boolean;
  onSaved: () => void;
  onCancel: () => void;
};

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
  ): void {
    setCaptured((prev) => ({
      generation: (prev?.generation ?? 0) + 1,
      manifestationId: capturedId,
      metadata,
      locksKey,
      workId,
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
    onCapture(manifestation.id, opening, manifestation, manifestation.work?.id);
  }, [manifestation, onCapture, opening]);
  return null;
}

type EditorFormState = {
  draft: string;
  openedPopulated: boolean;
  stale: boolean;
  fieldError: string | null;
  formError: string | null;
  clearConfirm: MetadataPatchInput | null;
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
  onSaved: () => void;
  onCancel: () => void;
}>): ReactElement {
  const environment = useRelayEnvironment();
  const [commitSave, isSaving] = useMutation<SaveMutation>(saveMutation);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const initialText = openingValueForField(captured.metadata, field);
  const [state, setState] = useState<EditorFormState>(() => ({
    draft: initialText,
    openedPopulated: initialText.trim() !== "",
    stale: false,
    fieldError: null,
    formError: null,
    clearConfirm: null,
  }));

  function executeSave(patch: MetadataPatchInput): void {
    if (isSaving || reloading) return;
    commitSave({
      variables: {
        input: {
          id: manifestationId,
          baseline: captured.metadata.etag,
          patch,
        },
      },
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
      onCompleted: (response) => {
        if (!mountedRef.current) return;
        const result = response.updateMetadata;
        if (result.__typename === "MetadataSaved") {
          invalidateAfterMetadataEdit(environment, [field], manifestationId, captured.workId);
          onSaved();
          return;
        }
        if (result.__typename === "StaleBaseline") {
          setState((prev) => ({
            ...prev,
            stale: true,
            fieldError: null,
            formError:
              "This book's metadata was updated while you were editing. Your text is kept.",
            clearConfirm: null,
          }));
          return;
        }
        if (result.__typename === "MetadataInvalid") {
          const canonical = canonicalField(field);
          const match = result.fieldErrors.find((item) => canonicalField(item.field) === canonical);
          setState((prev) => ({
            ...prev,
            fieldError: match?.message ?? result.message,
            formError: match ? null : result.message,
            clearConfirm: null,
          }));
          return;
        }
        const message =
          "message" in result && typeof result.message === "string"
            ? result.message
            : "Could not save changes.";
        setState((prev) => ({
          ...prev,
          fieldError: null,
          formError: message,
          clearConfirm: null,
        }));
      },
      onError: (error) => {
        if (!mountedRef.current) return;
        setState((prev) => ({
          ...prev,
          fieldError: null,
          formError: error.message || "Could not save changes.",
          clearConfirm: null,
        }));
      },
    });
  }

  function handleSubmit(): void {
    const parsed = buildPatchFromText(field, state.draft);
    if (!parsed.ok) {
      setState((prev) => ({
        ...prev,
        fieldError: parsed.message,
        formError: null,
        clearConfirm: null,
      }));
      return;
    }

    if (parsed.empty && state.openedPopulated) {
      setState((prev) => ({
        ...prev,
        fieldError: null,
        formError: null,
        clearConfirm: parsed.patch,
      }));
      return;
    }

    executeSave(parsed.patch);
  }

  const busy = isSaving || reloading;
  const displayedFormError = reloadError ?? state.formError;

  return (
    <div
      className="space-y-2"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy && state.clearConfirm === null) {
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <Form
        validationBehavior="aria"
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
        className="space-y-2"
      >
        <TextField
          name={field}
          value={state.draft}
          isReadOnly={busy}
          isInvalid={state.fieldError !== null}
          onChange={(next) => {
            setState((prev) => ({
              ...prev,
              draft: next,
              fieldError: null,
              clearConfirm: null,
            }));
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
          {state.fieldError !== null ? <FieldError>{state.fieldError}</FieldError> : null}
        </TextField>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="submit" size="sm" isPending={isSaving} isDisabled={reloading}>
            Save
          </Button>
          <Button type="button" variant="outline" size="sm" isDisabled={busy} onPress={onCancel}>
            Cancel
          </Button>
        </div>
      </Form>

      {state.clearConfirm !== null ? (
        <FocusScope restoreFocus>
          <AriaDialog
            role="alertdialog"
            aria-label={`Confirm clearing ${label}`}
            className="border-hairline bg-surface space-y-2 rounded-lg border p-2.5 text-xs outline-none"
          >
            <p className="text-fg font-medium">Clear {label}?</p>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="destructive"
                size="xs"
                isPending={isSaving}
                onPress={() => {
                  if (state.clearConfirm !== null) executeSave(state.clearConfirm);
                }}
              >
                Clear
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                isDisabled={isSaving}
                onPress={() => {
                  setState((prev) => ({ ...prev, clearConfirm: null }));
                }}
              >
                Cancel
              </Button>
            </div>
          </AriaDialog>
        </FocusScope>
      ) : null}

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
