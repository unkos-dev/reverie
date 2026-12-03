/** Manual metadata editing keeps the revision it opened with as its baseline through save recovery. */
import {
  Suspense,
  useActionState,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { z } from "zod";
import { Lock, X } from "lucide-react";
import {
  Form,
  Dialog as AriaDialog,
  FieldError as AriaFieldError,
  TextField,
  Text as AriaText,
  Label as AriaLabel,
  Input as AriaInput,
  TextArea as AriaTextArea,
} from "react-aria-components";
import { FocusScope } from "react-aria/FocusScope";
import { ErrorBoundary } from "react-error-boundary";
import {
  fetchQuery,
  graphql,
  useFragment,
  useMutation,
  usePreloadedQuery,
  useRelayEnvironment,
  type PreloadedQuery,
} from "react-relay";
import { type FetchPolicy } from "relay-runtime";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { FieldError } from "@/components/ui/field";

import { ApiError, UpdateBookMetadataFieldsSchema, type UpdateBookMetadataFields } from "@/api";
import { editingFailureAction } from "@/api/graphql";
import { invalidateAfterMetadataEdit } from "@/lib/relay/library-visit";
import type { EditMetadataDialogQuery as FormQuery } from "@/lib/relay/__generated__/EditMetadataDialogQuery.graphql";
import type { EditMetadataDialog_locks$key } from "@/lib/relay/__generated__/EditMetadataDialog_locks.graphql";
import type {
  EditMetadataDialog_opening$data as FormSnapshot,
  EditMetadataDialog_opening$key,
} from "@/lib/relay/__generated__/EditMetadataDialog_opening.graphql";
import type {
  EditMetadataDialogSaveMutation as SaveForm,
  MetadataPatch,
  UpdateMetadataInput,
} from "@/lib/relay/__generated__/EditMetadataDialogSaveMutation.graphql";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

const formQuery = graphql`
  query EditMetadataDialogQuery($id: ID!) @throwOnFieldError {
    manifestation(id: $id) {
      id
      ...EditMetadataDialog_locks
      work {
        id
      }
      metadata {
        ...EditMetadataDialog_opening
      }
    }
  }
`;

const openingFragment = graphql`
  fragment EditMetadataDialog_opening on MetadataRevision @throwOnFieldError {
    etag
    title
    subtitle
    description
    language
    publisher
    publicationDate
    isbn10
    isbn13
    isbnMismatch
  }
`;

const locksFragment = graphql`
  fragment EditMetadataDialog_locks on Manifestation @updatable {
    lockedFields
  }
`;

const saveFormMutation = graphql`
  mutation EditMetadataDialogSaveMutation($input: UpdateMetadataInput!) {
    updateMetadata(input: $input) {
      __typename
      ... on MetadataSaved {
        manifestation {
          id
          metadata {
            ...EditMetadataDialog_opening
          }
          work {
            id
          }
          ...LibraryTable_cell
          ...BookPage_book
          ...VersionsTab_proposals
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

/** One editable field on the edit form, seeded from the metadata revision the form opened with. */
export type EditableField = {
  /** Wire name — must match a key in [`UpdateBookMetadataFields`] and a
   *  scalar field on the metadata revision. */
  name: keyof UpdateBookMetadataFields;
  /** Display label shown above the input. */
  label: string;
};

type EditMetadataDialogProps = {
  /** The form read the opening event handler started. */
  queryRef: PreloadedQuery<FormQuery> | null | undefined;
  /** Starts the form read again with the given fetch policy. */
  load: (fetchPolicy: FetchPolicy) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
  onDraftChange: (dirty: boolean) => void;
  lockedFields: readonly string[];
  title: string;
  fields: readonly EditableField[];
};

/** Reads one editable field's canonical value off the opening revision. Limited to the scalar string
 *  fields [`VersionsTab`] currently offers; an unmapped field (e.g. `contributors`) has no single string
 *  representation and seeds empty. */
function canonicalValue(
  metadata: FormSnapshot,
  field: keyof UpdateBookMetadataFields,
): string | null {
  switch (field) {
    case "title":
      return metadata.title;
    case "subtitle":
      return metadata.subtitle ?? null;
    case "description":
      return metadata.description ?? null;
    case "language":
      return metadata.language ?? null;
    case "publisher":
      return metadata.publisher ?? null;
    case "pub_date":
      return metadata.publicationDate ?? null;
    case "isbn_10":
      return metadata.isbn10 ?? null;
    case "isbn_13":
      return metadata.isbn13 ?? null;
    default:
      return null;
  }
}

const FIELDS_AS_TEXTAREA: ReadonlySet<string> = new Set(["description"]);

type SheetState = Pick<EditMetadataDialogProps, "open" | "onOpenChange" | "title">;

function MetadataSheet({
  open,
  onOpenChange,
  title,
  children,
  pending = false,
}: Readonly<SheetState & { children: ReactNode; pending?: boolean }>): ReactElement {
  return (
    <SheetContent
      isOpen={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
      isDismissable={!pending}
      showCloseButton={false}
      side="right"
      overlayClassName="supports-backdrop-filter:backdrop-blur-none"
      className="bg-sheet flex flex-col gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[540px]"
    >
      <SheetHeader className="border-hairline shrink-0 border-b px-5 pt-[18px] pb-3.5">
        <SheetTitle className="text-[clamp(1rem,0.93rem+0.3vw,1.125rem)] font-semibold">
          Edit metadata
        </SheetTitle>
        <SheetDescription>{title}</SheetDescription>
        <Button
          aria-label="Close Edit metadata"
          variant="ghost"
          size="icon-sm"
          className="absolute top-3 right-3"
          isDisabled={pending}
          onPress={() => {
            onOpenChange(false);
          }}
        >
          <X aria-hidden="true" />
        </Button>
      </SheetHeader>
      {children}
    </SheetContent>
  );
}

export function EditMetadataDialog({
  queryRef,
  load,
  open,
  onOpenChange,
  onDiscard,
  onDraftChange,
  lockedFields,
  title,
  fields,
}: Readonly<EditMetadataDialogProps>): ReactElement {
  const sheet = { open, onOpenChange, title };
  const loading = (
    <MetadataSheet {...sheet}>
      <p className="text-fg-muted p-5 text-sm" role="status">
        Loading current metadata…
      </p>
    </MetadataSheet>
  );
  return (
    <ErrorBoundary
      resetKeys={[queryRef]}
      fallback={
        <MetadataSheet {...sheet}>
          <LoadFailure
            onRetry={() => {
              load("network-only");
            }}
          />
        </MetadataSheet>
      }
    >
      <Suspense fallback={loading}>
        {queryRef != null ? (
          <EditMetadataForm
            queryRef={queryRef}
            fields={fields}
            sheet={sheet}
            lockedFields={lockedFields}
            onDiscard={onDiscard}
            onDraftChange={onDraftChange}
          />
        ) : (
          loading
        )}
      </Suspense>
    </ErrorBoundary>
  );
}

function LoadFailure({ onRetry }: Readonly<{ onRetry: () => void }>): ReactElement {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-8">
      <p className="text-fg-muted text-sm">Couldn&apos;t load the latest metadata.</p>
      <Button type="button" variant="outline" onPress={onRetry}>
        Retry
      </Button>
    </div>
  );
}

type EditMetadataFormProps = {
  queryRef: PreloadedQuery<FormQuery>;
  fields: readonly EditableField[];
  sheet: SheetState;
  lockedFields: readonly string[];
  onDiscard: () => void;
  onDraftChange: (dirty: boolean) => void;
};

/** Owns the explicit Reload, which replaces the opening revision only once a fresh read has arrived. */
function EditMetadataForm({
  queryRef,
  fields,
  sheet,
  lockedFields,
  onDiscard,
  onDraftChange,
}: Readonly<EditMetadataFormProps>): ReactElement {
  const environment = useRelayEnvironment();
  const { manifestation: book } = usePreloadedQuery<FormQuery>(formQuery, queryRef);
  const [opening, setOpening] = useState<(OpeningValues & { generation: number }) | null>(null);
  const [captureReload, setCaptureReload] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState(false);
  const reloadRequest = useRef<{ unsubscribe: () => void } | null>(null);
  useEffect(
    () => () => {
      reloadRequest.current?.unsubscribe();
    },
    [],
  );
  if (book == null) throw new Error("Book not found.");

  const read = (
    <MetadataOpening
      queryRef={queryRef}
      onRead={(values) => {
        setOpening((previous) => ({ ...values, generation: (previous?.generation ?? 0) + 1 }));
        setCaptureReload(false);
        setReloading(false);
        setReloadError(false);
        onDraftChange(false);
      }}
    />
  );
  if (opening === null)
    return (
      <MetadataSheet {...sheet}>
        {read}
        <p className="text-fg-muted p-5 text-sm" role="status">
          Loading current metadata…
        </p>
      </MetadataSheet>
    );
  const reload = (): void => {
    if (reloading) return;
    setReloading(true);
    let loaded = false;
    reloadRequest.current = fetchQuery<FormQuery>(
      environment,
      formQuery,
      { id: opening.manifestationId },
      { fetchPolicy: "network-only" },
    ).subscribe({
      next: (result) => {
        loaded = result.manifestation != null;
      },
      complete: () => {
        if (loaded) setCaptureReload(true);
        else {
          setReloading(false);
          setReloadError(true);
        }
      },
      error: () => {
        setReloading(false);
        setReloadError(true);
      },
    });
  };
  return (
    <>
      {captureReload && (
        <ErrorBoundary
          fallback={null}
          onError={() => {
            setCaptureReload(false);
            setReloading(false);
            setReloadError(true);
          }}
        >
          <Suspense fallback={null}>{read}</Suspense>
        </ErrorBoundary>
      )}
      <EditMetadataFields
        book={book}
        key={opening.generation}
        onReload={reload}
        reloading={reloading}
        reloadError={reloadError}
        manifestationId={opening.manifestationId}
        fields={fields}
        metadata={opening.metadata}
        sheet={sheet}
        lockedFields={lockedFields}
        onDiscard={onDiscard}
        onDraftChange={onDraftChange}
      />
    </>
  );
}

type OpeningValues = { manifestationId: string; metadata: FormSnapshot };

function MetadataOpening({
  queryRef,
  onRead,
}: Readonly<{
  queryRef: PreloadedQuery<FormQuery>;
  onRead: (values: OpeningValues) => void;
}>): null {
  const { manifestation } = usePreloadedQuery<FormQuery>(formQuery, queryRef);
  const metadata = useFragment<EditMetadataDialog_opening$key>(
    openingFragment,
    manifestation?.metadata,
  );
  useLayoutEffect(() => {
    if (manifestation != null && metadata != null)
      onRead({ manifestationId: manifestation.id, metadata });
  }, [manifestation, metadata, onRead]);
  if (manifestation == null || metadata == null) throw new Error("Book not found.");
  return null;
}

type EditMetadataFieldsProps = {
  book: EditMetadataDialog_locks$key;
  onReload: () => void;
  reloading: boolean;
  reloadError: boolean;
  manifestationId: string;
  fields: readonly EditableField[];
  metadata: FormSnapshot;
  sheet: SheetState;
  lockedFields: readonly string[];
  onDiscard: () => void;
  onDraftChange: (dirty: boolean) => void;
};

function EditMetadataFields({
  book,
  onReload,
  reloading,
  reloadError,
  manifestationId,
  fields,
  metadata,
  sheet,
  lockedFields,
  onDiscard,
  onDraftChange,
}: Readonly<EditMetadataFieldsProps>): ReactElement {
  const environment = useRelayEnvironment();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const lifetime = new AbortController();
    controller.current = lifetime;
    return () => {
      lifetime.abort();
    };
  }, []);
  const finish = (): void => {
    if (!controller.current?.signal.aborted) onDiscard();
  };
  const [commitSave] = useMutation<SaveForm>(saveFormMutation);
  const attempt = useRef<MetadataPatch | null>(null);
  const [draft, setDraft] = useState<Partial<Record<keyof UpdateBookMetadataFields, string>>>({});
  const [clearingFields, setClearingFields] = useState<string[]>([]);
  const hasLockedChanges = lockedFields.some((field) => Object.hasOwn(draft, field));
  const clearingNames = new Intl.ListFormat(undefined).format(clearingFields);
  const formId = useId();
  function buildBody(values: Record<string, string>): { patch: MetadataPatch; fields: string[] } {
    const raw: Record<string, string | null> = {};
    for (const field of fields) {
      if (!Object.hasOwn(draft, field.name)) continue;
      const trimmed = (values[field.name] ?? "").trim();
      if (trimmed.length === 0) {
        raw[field.name] = null;
      } else {
        raw[field.name] = trimmed;
      }
    }
    const body = UpdateBookMetadataFieldsSchema.parse(raw);
    const patch: MetadataPatch = {
      ...("title" in body ? { title: body.title } : {}),
      ...("subtitle" in body ? { subtitle: body.subtitle } : {}),
      ...("description" in body ? { description: body.description } : {}),
      ...("language" in body ? { language: body.language } : {}),
      ...("publisher" in body ? { publisher: body.publisher } : {}),
      ...("pub_date" in body ? { publicationDate: body.pub_date } : {}),
      ...("isbn_10" in body ? { isbn10: body.isbn_10 } : {}),
      ...("isbn_13" in body ? { isbn13: body.isbn_13 } : {}),
    };
    return { patch, fields: Object.keys(body) };
  }

  function save(input: UpdateMetadataInput): Promise<SaveForm["response"]["updateMetadata"]> {
    return new Promise((resolve, reject) => {
      commitSave({
        variables: { input },
        updater: (store, response) => {
          const result = response?.updateMetadata;
          if (result?.__typename !== "FieldsLocked") return;
          const { updatableData } = store.readUpdatableFragment<EditMetadataDialog_locks$key>(
            locksFragment,
            book,
          );
          updatableData.lockedFields = [
            ...new Set([...updatableData.lockedFields, ...result.fields]),
          ];
        },
        onCompleted: (response) => {
          resolve(response.updateMetadata);
        },
        onError: reject,
      });
    });
  }

  const [state, action, pending] = useActionState<
    {
      values: Partial<Record<string, string>>;
      error: string | null;
      errors?: Readonly<Record<string, string>>;
      recovery?: ReturnType<typeof editingFailureAction> | "locked";
    },
    FormData
  >(
    async (_previous, data) => {
      const values = z.record(z.string(), z.string()).parse(Object.fromEntries(data));
      let change: ReturnType<typeof buildBody>;
      try {
        change = buildBody(values);
      } catch (err) {
        console.error("[EditMetadataDialog.buildBody] schema parse failed", err);
        const error = "Form has an invalid value. Refresh and try again.";
        return { values, error };
      }
      if (change.fields.length === 0) {
        const error = "You haven't changed any fields yet.";
        return { values, error };
      }
      setClearingFields([]);
      const { patch, fields: changedFields } = change;
      const previous = attempt.current;
      const unchanged = previous !== null && JSON.stringify(previous) === JSON.stringify(patch);
      if (
        unchanged &&
        _previous.recovery !== undefined &&
        _previous.recovery !== "retry" &&
        _previous.recovery !== "locked"
      )
        return { ..._previous, values };
      attempt.current = patch;
      let result: SaveForm["response"]["updateMetadata"];
      try {
        result = await save({ id: manifestationId, patch, baseline: metadata.etag });
      } catch (error_) {
        const recovery = editingFailureAction(error_);
        const errors = error_ instanceof ApiError ? error_.errors : undefined;
        const message =
          recovery === "retry"
            ? "Couldn't save your changes. Check your connection and try again. Your edits are kept."
            : formatError(error_);
        return {
          values,
          error: Object.keys(errors ?? {}).length > 0 ? null : message,
          errors,
          recovery,
        };
      }
      switch (result.__typename) {
        case "MetadataSaved": {
          const { id, work } = result.manifestation;
          invalidateAfterMetadataEdit(environment, changedFields, id, work?.id);
          finish();
          return { values, error: null };
        }
        case "StaleBaseline":
          return {
            values,
            error: "Another session changed this book. Your edits are kept.",
            recovery: "reload",
          };
        case "MetadataInvalid":
          return {
            values,
            error: result.message,
            errors: Object.fromEntries(
              result.fieldErrors.map(({ field, message }) => [field, message]),
            ),
            recovery: "correct",
          };
        case "FieldsLocked": {
          const labels = result.fields.map(
            (name) => fields.find((field) => field.name === name)?.label ?? name,
          );
          const names = new Intl.ListFormat(undefined).format(labels);
          const plural = labels.length > 1;
          const message = `Couldn't save. ${names} ${plural ? "were" : "was"} locked in another session. Close this sheet and unlock ${plural ? "these fields" : "this field"} on Metadata, then reopen your draft. Your edits are kept.`;
          return { values, error: message, recovery: "locked" };
        }
        case "NotFound":
          return { values, error: result.message, recovery: "none" };
        default:
          return { values, error: "Request failed.", recovery: "none" };
      }
    },
    { values: {}, error: null },
  );

  const retrying = state.recovery === "retry";
  const saveLabel = retrying ? "Retry save" : "Save changes";
  const pendingLabel = retrying ? "Retrying…" : "Saving…";

  return (
    <MetadataSheet {...sheet} pending={pending}>
      <Form
        id={formId}
        action={action}
        onSubmit={(event) => {
          const submitter =
            event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
          const data = new FormData(event.currentTarget, submitter);
          if (data.get("confirm_clear") === "true") return;
          const clears = fields.filter((field) => {
            const value = data.get(field.name);
            return (
              Object.hasOwn(draft, field.name) &&
              canonicalValue(metadata, field.name) !== null &&
              typeof value === "string" &&
              value.trim().length === 0
            );
          });
          if (clears.length > 0) {
            event.preventDefault();
            setClearingFields(clears.map(({ label }) => label));
          }
        }}
        validationErrors={state.errors ?? {}}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5"
      >
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 py-5">
          <p className="text-fg-muted col-span-2 text-[0.8125rem]">
            To clear a field, empty it and save. Fields you leave alone stay as they are. Closing
            this sheet keeps your draft while you stay on this book.
          </p>
          {fields.map((field) => (
            <FieldRow
              key={field.name}
              field={field}
              defaultValue={
                draft[field.name] ??
                state.values[field.name] ??
                canonicalValue(metadata, field.name) ??
                ""
              }
              isReadOnly={pending || state.recovery === "retry"}
              locked={lockedFields.includes(field.name)}
              onChange={(value) => {
                setClearingFields([]);
                setDraft((previous) => ({ ...previous, [field.name]: value }));
                onDraftChange(true);
              }}
            />
          ))}
          {metadata.isbnMismatch ? (
            <p className="text-danger-text bg-danger-soft col-span-2 rounded-md p-3 text-sm">
              These ISBN-10 and ISBN-13 values do not correspond. Check both values.
            </p>
          ) : null}
        </div>
        {clearingFields.length > 0 ? (
          <FocusScope restoreFocus>
            <AriaDialog
              role="alertdialog"
              aria-label={`Confirm clearing ${clearingNames}`}
              className="bg-surface border-border-control mb-4 flex flex-col gap-2.5 rounded-[10px] border p-3 text-[0.8125rem] outline-none"
            >
              <p>
                Clear <strong>{clearingNames}</strong>? Saving removes{" "}
                {clearingFields.length === 1 ? "its current value" : "their current values"}. While
                a field is unlocked, enrichment can fill it again.
              </p>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setClearingFields([]);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  name="confirm_clear"
                  value="true"
                  isPending={pending}
                >
                  Clear and save
                </Button>
              </div>
            </AriaDialog>
          </FocusScope>
        ) : null}
        {state.error && !pending && (state.recovery !== "locked" || hasLockedChanges) ? (
          <FieldError>{state.error}</FieldError>
        ) : null}
        {state.recovery === "reload" ? (
          <div className="space-y-2 py-2">
            <FieldError>
              Reload the latest metadata before another editing decision. Your entered edits are
              retained.
            </FieldError>
            <p className="text-fg-muted text-sm">
              Reloading replaces your entered edits with the latest metadata.
            </p>
            <Button type="button" variant="outline" isPending={reloading} onPress={onReload}>
              Discard edits and reload
            </Button>
            {reloadError ? (
              <FieldError>
                Could not reload metadata. Your entered edits are still available. Try again.
              </FieldError>
            ) : null}
          </div>
        ) : null}
        <SheetFooter className="border-hairline flex-row flex-wrap justify-end border-t px-0 pt-3.5">
          <Button type="button" variant="ghost" onPress={onDiscard} isDisabled={pending}>
            Discard
          </Button>
          <Button
            type="button"
            variant="outline"
            onPress={() => {
              sheet.onOpenChange(false);
            }}
            isDisabled={pending}
          >
            Close
          </Button>
          <Button type="submit" isPending={pending} isDisabled={hasLockedChanges}>
            {pending ? pendingLabel : saveLabel}
          </Button>
        </SheetFooter>
      </Form>
    </MetadataSheet>
  );
}

type FieldRowProps = {
  field: EditableField;
  locked: boolean;
  defaultValue: string;
  isReadOnly: boolean;
  onChange: (value: string) => void;
};

function FieldRow({
  field,
  locked,
  defaultValue,
  isReadOnly,
  onChange,
}: Readonly<FieldRowProps>): ReactElement {
  const useTextarea = FIELDS_AS_TEXTAREA.has(field.name);
  const half = ["publisher", "language", "isbn_13", "isbn_10"].includes(field.name);
  return (
    <TextField
      name={field.name}
      defaultValue={defaultValue}
      isReadOnly={isReadOnly || locked}
      onChange={onChange}
      className={
        half
          ? "col-span-2 min-w-0 space-y-1.5 min-[380px]:col-span-1"
          : "col-span-2 min-w-0 space-y-1.5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <AriaLabel render={(props) => <Label {...props} />}>{field.label}</AriaLabel>
        {locked ? (
          <span className="text-fg-muted flex items-center gap-1 text-xs">
            <Lock aria-hidden="true" className="size-3" /> Locked
          </span>
        ) : null}
      </div>
      {useTextarea ? (
        <AriaTextArea
          render={(props) => <Textarea {...props} className="min-h-[108px] text-base md:text-sm" />}
          rows={5}
        />
      ) : (
        <AriaInput render={(props) => <Input {...props} className="h-9 text-base md:text-sm" />} />
      )}
      {locked ? (
        <AriaText slot="description" className="text-fg-muted block text-xs">
          Locked against edits. Unlock {field.label} on the Metadata tab to change this value.
        </AriaText>
      ) : null}
      {!locked && field.name === "pub_date" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AriaText slot="description" className="text-fg-muted block text-xs">
            Use 2025, 2025-04 or 2025-04-10. Leave empty if unknown.
          </AriaText>
          <Popover>
            <Button type="button" variant="ghost" size="xs">
              Accepted formats
            </Button>
            <PopoverContent
              aria-label="Accepted publication date formats"
              placement="bottom end"
              className="w-max max-w-[calc(100vw-2rem)]"
            >
              <p className="mb-2 font-semibold">Accepted formats</p>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                <dt>Year</dt>
                <dd className="font-mono">2025</dd>
                <dt>Month</dt>
                <dd className="font-mono">2025-04</dd>
                <dt>Full date</dt>
                <dd className="font-mono">2025-04-10</dd>
                <dt>Date and time</dt>
                <dd className="font-mono wrap-break-word">2025-04-10T09:30+10:00</dd>
              </dl>
              <p className="text-fg-muted mt-2 text-xs">
                A time needs Z for UTC or an offset such as +10:00.
              </p>
            </PopoverContent>
          </Popover>
        </div>
      ) : null}
      <AriaFieldError className="text-fg block text-sm font-normal" />
    </TextField>
  );
}

function formatError(err: unknown): string {
  if (err instanceof ApiError) return [err.title, err.detail].filter(Boolean).join(": ");
  if (err instanceof Error) return err.message;
  return "Request failed.";
}
