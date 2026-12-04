/** Pending metadata proposals and field-owned review outcomes. */
import {
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactElement,
} from "react";
import { Link, useLocation } from "react-router";
import { ArrowUpRight, Lock, LockOpen, Pencil } from "lucide-react";
import { Dialog as AriaDialog, ToggleButton } from "react-aria-components";
import { FocusScope } from "react-aria/FocusScope";
import {
  graphql,
  useFragment,
  useMutation,
  usePaginationFragment,
  usePreloadedQuery,
  useRelayEnvironment,
  useSubscribeToInvalidationState,
  type PreloadedQuery,
} from "react-relay";
import { commitLocalUpdate } from "relay-runtime";
import { invalidateAfterMetadataEdit, invalidateLibraryVisits } from "@/lib/relay/library-visit";
import type { VersionsTabEditionsPaginationQuery } from "@/lib/relay/__generated__/VersionsTabEditionsPaginationQuery.graphql";
import type { VersionsTab_editions$key } from "@/lib/relay/__generated__/VersionsTab_editions.graphql";
import type { VersionsTabLockMutation } from "@/lib/relay/__generated__/VersionsTabLockMutation.graphql";
import type { VersionsTabUnlockMutation } from "@/lib/relay/__generated__/VersionsTabUnlockMutation.graphql";
import type { VersionsTabQuery } from "@/lib/relay/__generated__/VersionsTabQuery.graphql";
import type { VersionsTab_fileRecord$key } from "@/lib/relay/__generated__/VersionsTab_fileRecord.graphql";
import type {
  VersionsTab_book$data,
  VersionsTab_book$key,
} from "@/lib/relay/__generated__/VersionsTab_book.graphql";
import type { VersionsTabPaginationQuery } from "@/lib/relay/__generated__/VersionsTabPaginationQuery.graphql";
import type {
  VersionsTab_proposals$data,
  VersionsTab_proposals$key,
} from "@/lib/relay/__generated__/VersionsTab_proposals.graphql";
import type {
  VersionsTab_proposal$data,
  VersionsTab_proposal$key,
} from "@/lib/relay/__generated__/VersionsTab_proposal.graphql";
import type { VersionsTabAcceptMutation } from "@/lib/relay/__generated__/VersionsTabAcceptMutation.graphql";
import type { VersionsTabRejectMutation } from "@/lib/relay/__generated__/VersionsTabRejectMutation.graphql";
import type { VersionsTabClearMutation } from "@/lib/relay/__generated__/VersionsTabClearMutation.graphql";
import { FieldError } from "@/components/ui/field";

import { ApiError } from "@/api";
import { CoverArtwork } from "@/components/CoverArtwork";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Operator-visible labels for the editable canonical fields. */
const FIELD_LABEL: Partial<Record<string, string>> = {
  title: "Title",
  subtitle: "Subtitle",
  "contributors.author": "Authors",
  series: "Series",
  description: "Description",
  language: "Language",
  publisher: "Publisher",
  pub_date: "Publication date",
  isbn_13: "ISBN-13",
  isbn_10: "ISBN-10",
  pages: "Pages",
};

const ADDITIONAL_FIELD_LABEL: Partial<Record<string, string>> = {
  subjects: "Subjects",
  "contributors.editor": "Editors",
  "contributors.translator": "Translators",
  "contributors.narrator": "Narrators",
  "contributors.other": "Other contributors",
};

const UNCLEARABLE = new Set(["title", "contributors.author", "series"]);
const UNLOCKABLE = new Set(["series"]);

function fieldLabel(field: string): string {
  const known = FIELD_LABEL[field] ?? ADDITIONAL_FIELD_LABEL[field];
  if (known !== undefined) return known;
  const identifier = /^identifiers\.(?:work|manifestation)\.(.+)$/.exec(field)?.[1];
  if (identifier !== undefined)
    return `${PROPOSAL_SOURCES[identifier] ?? catalogueStatus(identifier)} ID`;
  return field.split(/[._]/).map(catalogueStatus).join(" ");
}

const versionsQuery = graphql`
  query VersionsTabQuery($id: ID!, $count: Int = 20, $cursor: String) @throwOnFieldError {
    manifestation(id: $id) {
      ...VersionsTab_fileRecord
      work {
        id
        ...VersionsTab_editions
      }
      ...VersionsTab_proposals @arguments(count: $count, cursor: $cursor)
    }
  }
`;

const fileRecordFragment = graphql`
  fragment VersionsTab_fileRecord on Manifestation @throwOnFieldError {
    fileRecord {
      sizeBytes
      managedPath
    }
  }
`;

const versionsBook = graphql`
  fragment VersionsTab_book on Manifestation @throwOnFieldError {
    id
    coverUrl
    fileFormat
    isbnMismatch
    lockedFields
    ingestionStatus
    enrichmentStatus
    validationStatus
    isbn10
    isbn13
    publisher
    publicationDate
    pages
    work {
      title
      subtitle
      description
      language
      selectedSeries {
        node {
          name
        }
        position
      }
    }
  }
`;

const editionsFragment = graphql`
  fragment VersionsTab_editions on Work
  @throwOnFieldError
  @argumentDefinitions(count: { type: "Int", defaultValue: 20 }, cursor: { type: "String" })
  @refetchable(queryName: "VersionsTabEditionsPaginationQuery", preferFetchable: true) {
    manifestations(first: $count, after: $cursor) @connection(key: "VersionsTab_manifestations") {
      edges {
        node {
          id
          fileFormat
          fileRecord {
            sizeBytes
          }
          isbn13
          publicationDate
          publisher
        }
      }
    }
  }
`;

const lockMutation = graphql`
  mutation VersionsTabLockMutation($input: LockMetadataFieldInput!) {
    lockMetadataField(input: $input) {
      __typename
      ... on MetadataFieldLockAdded {
        manifestation {
          ...VersionsTab_book
        }
      }
      ... on MetadataInvalid {
        message
      }
      ... on NotFound {
        message
      }
    }
  }
`;

const unlockMutation = graphql`
  mutation VersionsTabUnlockMutation($input: UnlockMetadataFieldInput!) {
    unlockMetadataField(input: $input) {
      __typename
      ... on MetadataFieldLockRemoved {
        manifestation {
          ...VersionsTab_book
        }
      }
      ... on MetadataInvalid {
        message
      }
      ... on NotFound {
        message
      }
    }
  }
`;

const proposalsFragment = graphql`
  fragment VersionsTab_proposals on Manifestation
  @throwOnFieldError
  @argumentDefinitions(count: { type: "Int", defaultValue: 20 }, cursor: { type: "String" })
  @refetchable(queryName: "VersionsTabPaginationQuery", preferFetchable: true) {
    versions {
      __id
      pendingCount
      pending(first: $count, after: $cursor) @connection(key: "VersionsTab_proposals_pending") {
        edges {
          node {
            id
            fieldName
            fieldLockable
            ...VersionsTab_proposal
          }
        }
      }
    }
  }
`;

const proposalFragment = graphql`
  fragment VersionsTab_proposal on MetadataVersion @throwOnFieldError {
    id
    source
    matchType
    confidenceScore
    newValue {
      __typename
      ... on MetadataProposalText {
        text
      }
      ... on MetadataProposalInteger {
        integer
      }
      ... on MetadataProposalStringList {
        strings
      }
      ... on MetadataProposalSeries {
        name
        position
      }
      ... on MetadataProposalContributors {
        contributors {
          name
          code
        }
      }
    }
  }
`;

const acceptVersionMutation = graphql`
  mutation VersionsTabAcceptMutation($input: AcceptMetadataVersionInput!) {
    acceptMetadataVersion(input: $input) {
      __typename
      ... on MetadataVersionAccepted {
        manifestation {
          id
          work {
            id
          }
          metadata {
            ...EditMetadataDialog_opening
          }
          ...LibraryTable_cell
          ...BookPage_book
          ...VersionsTab_proposals
        }
      }
      ... on FieldsLocked {
        message
        fields
      }
      ... on MetadataInvalid {
        message
        fieldErrors {
          field
          message
        }
      }
      ... on NotFound {
        message
      }
    }
  }
`;

const rejectVersionMutation = graphql`
  mutation VersionsTabRejectMutation($input: RejectMetadataVersionInput!) {
    rejectMetadataVersion(input: $input) {
      __typename
      ... on MetadataVersionRejected {
        manifestation {
          id
          ...LibraryTable_cell
          ...BookPage_book
          ...VersionsTab_proposals
        }
      }
      ... on NotFound {
        message
      }
    }
  }
`;

const clearVersionMutation = graphql`
  mutation VersionsTabClearMutation($input: RevertMetadataFieldInput!) {
    revertMetadataField(input: $input) {
      __typename
      ... on MetadataFieldReverted {
        manifestation {
          id
          work {
            id
          }
          metadata {
            ...EditMetadataDialog_opening
          }
          ...LibraryTable_cell
          ...BookPage_book
          ...VersionsTab_proposals
        }
      }
      ... on FieldsLocked {
        message
        fields
      }
      ... on MetadataInvalid {
        message
        fieldErrors {
          field
          message
        }
      }
      ... on NotFound {
        message
      }
    }
  }
`;

type Proposal = NonNullable<
  VersionsTab_proposals$data["versions"]
>["pending"]["edges"][number]["node"];
type VersionIdentity = { id: string; source: string };
type FieldActionVariables = { field: string } & (
  | { action: "clear" }
  | { version: VersionIdentity; action: "accept" | "reject" }
);
type FieldActionState = {
  status: "submitted" | "success" | "error";
  variables: FieldActionVariables;
  message?: string;
};

type VersionsTabProps = {
  book: VersionsTab_book$key;
  authors: readonly string[];
  reference: PreloadedQuery<VersionsTabQuery> | null;
  onEdit: () => void;
  draftRetained: boolean;
};

export function VersionsTab({
  book: bookKey,
  authors,
  reference,
  onEdit,
  draftRetained,
}: Readonly<VersionsTabProps>): ReactElement {
  const book = useFragment(versionsBook, bookKey);
  const title = book.work?.title ?? "";
  const [cover, setCover] = useState<{ path: string; dimensions: string | null }>();
  const coverPath = book.coverUrl.replace(/\/thumb$/, "");
  const noCover = coverPath === "" || (cover?.path === coverPath && cover.dimensions === null);
  return (
    <div className="space-y-8">
      <header className="border-hairline flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b pb-[22px]">
        <div className="flex min-w-0 flex-[1_1_300px] gap-4">
          <div className="bg-canvas-2 aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-md">
            {noCover ? (
              <CoverArtwork bookId={book.id} title={title} authors={[...authors]} />
            ) : (
              <img
                src={coverPath}
                alt=""
                className="size-full object-contain"
                onLoad={({ currentTarget }) => {
                  setCover({
                    path: coverPath,
                    dimensions: `${String(currentTarget.naturalWidth)} × ${String(currentTarget.naturalHeight)} px${currentTarget.naturalWidth < 280 ? " (native, unscaled)" : ""}`,
                  });
                }}
                onError={() => {
                  setCover({ path: coverPath, dimensions: null });
                }}
              />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-book text-fg font-medium leading-[1.12] tracking-[0.01em] [font-variant-caps:small-caps] [font-synthesis-small-caps:none] text-balance wrap-break-word text-[clamp(1.35rem,1.05rem+1vw,1.85rem)]">
              {title}
            </h1>
            <p className="text-fg-muted mt-1 text-sm text-balance wrap-break-word">
              {authors.join(", ")}
            </p>
          </div>
        </div>
        <Button onPress={onEdit}>
          <Pencil aria-hidden="true" className="size-3.5" />
          {draftRetained ? "Resume metadata draft" : "Edit metadata"}
        </Button>
      </header>
      <Suspense fallback={<Skeleton className="h-32 w-full" aria-busy="true" />}>
        {reference === null ? null : (
          <VersionsLedger
            book={bookKey}
            authors={authors}
            reference={reference}
            coverFact={noCover ? "Generated cloth fallback (image unavailable)" : cover?.dimensions}
          />
        )}
      </Suspense>
    </div>
  );
}

function VersionsLedger({
  book: bookKey,
  authors,
  reference,
  coverFact,
}: Readonly<{
  book: VersionsTab_book$key;
  authors: readonly string[];
  reference: PreloadedQuery<VersionsTabQuery>;
  coverFact: string | null | undefined;
}>): ReactElement {
  const book = useFragment(versionsBook, bookKey);
  const query = usePreloadedQuery<VersionsTabQuery>(versionsQuery, reference);
  const fileRecord = useFragment<VersionsTab_fileRecord$key>(
    fileRecordFragment,
    query.manifestation,
  )?.fileRecord;
  const { data, hasNext, isLoadingNext, loadNext, refetch } = usePaginationFragment<
    VersionsTabPaginationQuery,
    VersionsTab_proposals$key
  >(proposalsFragment, query.manifestation);
  const [pageError, setPageError] = useState<Error | null>(null);
  const [, startTransition] = useTransition();
  useEffect(() => {
    if (hasNext && !isLoadingNext)
      loadNext(20, {
        onComplete: (error) => {
          if (error !== null) setPageError(error);
        },
      });
  }, [hasNext, isLoadingNext, loadNext]);
  if (pageError !== null) throw pageError;
  const grouped = new Map<string, Proposal[]>();
  for (const { node } of data?.versions.pending.edges ?? []) {
    const rows = grouped.get(node.fieldName);
    if (rows === undefined) grouped.set(node.fieldName, [node]);
    else rows.push(node);
  }
  const [actions, setActions] = useState<FieldActionState[]>([]);
  const refresh = (): void => {
    startTransition(() => {
      refetch({}, { fetchPolicy: "network-only" });
    });
  };
  useSubscribeToInvalidationState(
    [book.id, query.manifestation?.work?.id, data?.versions.__id].filter((id) => id !== undefined),
    refresh,
  );
  const retainedFields = actions.flatMap((action) =>
    action.status === "submitted" || action.status === "error" ? [action.variables.field] : [],
  );
  const fieldNames = [
    ...new Set([
      ...grouped.keys(),
      ...Object.keys(FIELD_LABEL),
      ...book.lockedFields,
      ...retainedFields,
    ]),
  ];

  const pendingCount = data?.versions.pendingCount ?? 0;
  const pendingText =
    pendingCount === 0
      ? "No pending enrichment drafts. Lock any field below to protect it from automated updates."
      : `${String(pendingCount)} pending enrichment draft${pendingCount === 1 ? "" : "s"} awaiting review. Lock a field to protect it from automated updates.`;

  function recordAction(action: FieldActionState): void {
    const replaceAction = (current: FieldActionState[]): FieldActionState[] => [
      ...current.filter((previous) => previous.variables.field !== action.variables.field),
      action,
    ];
    setActions(replaceAction);
  }

  const facts = [
    { label: "Format", value: book.fileFormat.toUpperCase(), mono: true },
    {
      label: "File size",
      value: formatFileSize(fileRecord?.sizeBytes),
      mono: true,
    },
    { label: "Cover artwork", value: coverFact, mono: true },
    { label: "Ingestion", value: catalogueStatus(book.ingestionStatus) },
    { label: "Enrichment", value: catalogueStatus(book.enrichmentStatus) },
    { label: "Validation", value: catalogueStatus(book.validationStatus) },
  ];
  return (
    <div className="grid items-start gap-9 min-[960px]:grid-cols-[minmax(0,1.35fr)_minmax(0,0.75fr)] min-[960px]:gap-12">
      <section aria-labelledby="book-field-ledger">
        <h2
          id="book-field-ledger"
          className="text-fg text-[clamp(1rem,0.93rem+0.3vw,1.125rem)] font-semibold"
        >
          Fields, locks &amp; pending drafts
        </h2>
        <p className="text-fg-muted mt-3.5 mb-5 text-sm">{pendingText}</p>
        <div>
          {fieldNames.map((field) => (
            <FieldGroup
              key={field}
              manifestationId={book.id}
              field={field}
              locked={book.lockedFields.includes(field)}
              canonical={
                Object.hasOwn(FIELD_LABEL, field) ? canonicalValue(book, authors, field) : undefined
              }
              rows={grouped.get(field) ?? []}
              actionState={actions.findLast((action) => action.variables.field === field)}
              onAction={recordAction}
            />
          ))}
        </div>
      </section>
      <section aria-labelledby="book-file-record">
        <h2
          id="book-file-record"
          className="text-fg text-[clamp(1rem,0.93rem+0.3vw,1.125rem)] font-semibold"
        >
          File &amp; catalogue record
        </h2>
        {book.isbnMismatch ? (
          <p role="status" className="bg-danger-soft text-danger-text mt-3.5 rounded-md p-3">
            <strong>ISBN mismatch.</strong> These ISBN-10 and ISBN-13 values do not correspond.
            Check both values in Edit metadata.
          </p>
        ) : null}
        <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3.5">
          {facts.map(({ label, value, mono }) =>
            value == null ? null : (
              <div key={label} className="min-w-0">
                <dt className="text-fg-muted mb-1 text-xs font-medium">{label}</dt>
                <dd className={cn("text-fg text-sm wrap-break-word", mono && "font-mono text-xs")}>
                  {value}
                </dd>
              </div>
            ),
          )}
          {fileRecord?.managedPath ? (
            <div className="col-span-2">
              <dt className="text-fg-muted mb-1 text-xs font-medium">Managed path</dt>
              <dd className="text-fg font-mono text-xs wrap-break-word">
                {fileRecord.managedPath}
              </dd>
            </div>
          ) : null}
        </dl>
        {query.manifestation?.work != null ? (
          <OtherEditions work={query.manifestation.work} current={book.id} />
        ) : null}
      </section>
    </div>
  );
}

function catalogueStatus(status: string): string {
  const label = status.toLowerCase().replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const fileSizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

function formatFileSize(bytes: number | undefined): string | undefined {
  if (bytes === undefined) return undefined;
  if (bytes >= 1_000_000) return `${fileSizeFormat.format(bytes / 1_000_000)} MB`;
  if (bytes >= 1_000) return `${fileSizeFormat.format(bytes / 1_000)} kB`;
  return `${fileSizeFormat.format(bytes)} B`;
}

function OtherEditions({
  work,
  current,
}: Readonly<{ work: VersionsTab_editions$key; current: string }>): ReactElement | null {
  const { data, hasNext, isLoadingNext, loadNext } = usePaginationFragment<
    VersionsTabEditionsPaginationQuery,
    VersionsTab_editions$key
  >(editionsFragment, work);
  const [error, setError] = useState<Error | null>(null);
  const editions = data.manifestations.edges
    .map(({ node }) => node)
    .filter(({ id }) => id !== current);
  if (editions.length === 0 && !hasNext) return null;
  return (
    <section className="border-hairline mt-5 space-y-3.5 border-t pt-4">
      <h2 className="text-fg text-[clamp(1rem,0.93rem+0.3vw,1.125rem)] font-semibold">
        Other editions of this work
      </h2>
      <ul className="space-y-2">
        {editions.map((edition) => {
          const year = edition.publicationDate?.slice(0, 4);
          const format = edition.fileFormat.toUpperCase();
          const label = [edition.publisher, year == null ? format : `${format} (${year})`]
            .filter(Boolean)
            .join(" · ");
          const details = [formatFileSize(edition.fileRecord.sizeBytes), edition.isbn13]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={edition.id}>
              <Link
                to={`/b/${edition.id}`}
                className="bg-canvas-2 hover:bg-surface-2 flex items-center justify-between gap-2 rounded-lg p-3"
              >
                <span className="min-w-0">
                  <span className="text-fg block text-[0.8125rem] font-semibold wrap-break-word">
                    {label}
                  </span>
                  <span className="text-fg-muted block font-mono text-xs wrap-break-word">
                    {details}
                  </span>
                </span>
                <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
      {error !== null ? (
        <FieldError>Couldn&apos;t load more editions. Try again.</FieldError>
      ) : null}
      {hasNext ? (
        <Button
          variant="outline"
          size="sm"
          isPending={isLoadingNext}
          onPress={() => {
            loadNext(20, { onComplete: setError });
          }}
        >
          Load more editions
        </Button>
      ) : null}
    </section>
  );
}

type FieldGroupProps = {
  manifestationId: string;
  field: string;
  canonical: string | null | undefined;
  locked: boolean;
  rows: readonly Proposal[];
  actionState: FieldActionState | undefined;
  onAction: (action: FieldActionState) => void;
};

/** One field's section: current canonical row + pending alternatives. */
function FieldGroup({
  manifestationId,
  field,
  canonical,
  locked,
  rows,
  actionState,
  onAction,
}: Readonly<FieldGroupProps>): ReactElement | null {
  const environment = useRelayEnvironment();
  const [commitAccept, accepting] = useMutation<VersionsTabAcceptMutation>(acceptVersionMutation);
  const [commitReject, rejecting] = useMutation<VersionsTabRejectMutation>(rejectVersionMutation);
  const [commitRevert, clearing] = useMutation<VersionsTabClearMutation>(clearVersionMutation);
  const [commitLock, locking] = useMutation<VersionsTabLockMutation>(lockMutation);
  const [commitUnlock, unlocking] = useMutation<VersionsTabUnlockMutation>(unlockMutation);
  const [lockError, setLockError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const pending = accepting || rejecting || clearing;
  const submitted = actionState?.variables;
  const sectionRef = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  const anchor = `field-${field}`;
  const highlighted = hash === `#${anchor}`;
  const label = fieldLabel(field);
  const canLock =
    !UNLOCKABLE.has(field) && (rows.at(0)?.fieldLockable ?? (locked || canonical !== undefined));
  useEffect(() => {
    if (highlighted) sectionRef.current?.scrollIntoView({ block: "start" });
  }, [highlighted]);

  function changeLock(next: boolean): void {
    if (locking || unlocking || pending) return;
    setLockError(null);
    const variables = { input: { id: manifestationId, fieldName: field } };
    const onError = (): void => {
      setLockError("Couldn't change the lock. Check your connection and try again.");
    };
    function finish(outcome: { __typename: string; message?: string }, success: string): void {
      if (outcome.__typename !== success)
        setLockError(outcome.message ?? "Couldn't change the lock.");
    }
    if (next) {
      commitLock({
        variables,
        onCompleted: ({ lockMetadataField }) => {
          finish(lockMetadataField, "MetadataFieldLockAdded");
        },
        onError,
      });
    } else {
      commitUnlock({
        variables,
        onCompleted: ({ unlockMetadataField }) => {
          finish(unlockMetadataField, "MetadataFieldLockRemoved");
        },
        onError,
      });
    }
  }
  const clearPending = clearing;
  function failed(variables: FieldActionVariables, message: string): void {
    commitLocalUpdate(environment, (store) => {
      store.get(manifestationId)?.invalidateRecord();
    });
    onAction({ status: "error", variables, message });
  }
  function mutate(variables: FieldActionVariables): void {
    if (pending || locking || unlocking || (locked && variables.action !== "reject")) return;
    onAction({ status: "submitted", variables });
    const completed = (
      result:
        | VersionsTabAcceptMutation["response"]["acceptMetadataVersion"]
        | VersionsTabRejectMutation["response"]["rejectMetadataVersion"]
        | VersionsTabClearMutation["response"]["revertMetadataField"],
    ): void => {
      switch (result.__typename) {
        case "MetadataVersionAccepted":
        case "MetadataFieldReverted": {
          const { id, work } = result.manifestation;
          invalidateAfterMetadataEdit(environment, [variables.field], id, work?.id);
          onAction({ status: "success", variables });
          break;
        }
        case "MetadataVersionRejected":
          invalidateLibraryVisits(environment, ["needsReview"]);
          onAction({ status: "success", variables });
          break;
        case "NotFound":
          failed(
            variables,
            variables.action === "clear" ? result.message : "This draft is no longer available.",
          );
          break;
        case "MetadataInvalid":
        case "FieldsLocked":
          failed(variables, result.message);
          break;
        default:
          failed(variables, "Request failed.");
      }
    };
    const onError = (error: Error): void => {
      console.error("[VersionsTab] field action failed", error);
      failed(variables, formatError(error));
    };
    const id = manifestationId;
    if (variables.action === "clear")
      commitRevert({
        variables: { input: { id, fieldName: variables.field, versionId: null } },
        onCompleted: (response) => {
          completed(response.revertMetadataField);
        },
        onError,
      });
    else if (variables.action === "accept")
      commitAccept({
        variables: { input: { id, versionId: variables.version.id } },
        onCompleted: (response) => {
          completed(response.acceptMetadataVersion);
        },
        onError,
      });
    else
      commitReject({
        variables: { input: { id, versionId: variables.version.id } },
        onCompleted: (response) => {
          completed(response.rejectMetadataVersion);
        },
        onError,
      });
  }
  return (
    <section
      ref={sectionRef}
      id={anchor}
      className={cn(
        "border-hairline scroll-mt-24 space-y-2 border-t py-[11px] first:border-t-0 first:pt-0",
        highlighted && "bg-accent-soft rounded-lg px-3",
      )}
      aria-labelledby={`versions-${field}-heading`}
    >
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 min-[641px]:grid-cols-[140px_minmax(0,1fr)_auto]">
        <h3
          id={`versions-${field}-heading`}
          className="text-fg-muted font-mono text-xs font-medium"
        >
          {label}
        </h3>
        {canonical === undefined ? null : (
          <p className="text-fg col-span-2 row-start-2 text-sm leading-[1.45] wrap-break-word min-[641px]:col-span-1 min-[641px]:row-start-auto">
            {canonical ?? <span className="text-fg-muted">Unset</span>}
          </p>
        )}
        <div className="col-start-2 row-start-1 grid grid-cols-[auto_48px] items-center justify-items-end gap-1 min-[641px]:col-start-3">
          {canLock ? (
            <ToggleButton
              aria-label={`Lock ${label}`}
              aria-busy={locking || unlocking}
              className="border-hairline text-fg-muted data-hovered:bg-surface-2 data-selected:bg-accent-soft data-selected:text-accent-text data-selected:border-border-control inline-flex h-[26px] items-center gap-1 rounded-[7px] border px-2 text-xs"
              isSelected={locked}
              onChange={changeLock}
            >
              {locked ? (
                <Lock aria-hidden="true" className="size-3.5" />
              ) : (
                <LockOpen aria-hidden="true" className="size-3.5" />
              )}
              {locked ? "Locked" : "Lock"}
            </ToggleButton>
          ) : null}
          {(canonical != null || clearPending) && !UNCLEARABLE.has(field) && !locked ? (
            <Button
              size="xs"
              variant="ghost"
              onPress={() => {
                setConfirmOpen(true);
              }}
              isPending={clearPending}
              isDisabled={(pending && !clearPending) || locking || unlocking}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </header>
      {confirmOpen ? (
        <FocusScope restoreFocus>
          <AriaDialog
            role="alertdialog"
            aria-label={`Confirm clear ${label}`}
            className="bg-surface border-border-control flex flex-col gap-2.5 rounded-[10px] border p-3 text-[0.8125rem] outline-none"
          >
            <p>
              Clear <strong>{label}</strong>? This removes its current value. While the field is
              unlocked, enrichment can fill it again.
            </p>
            <div className="flex justify-end gap-1.5">
              <Button
                size="xs"
                variant="outline"
                onPress={() => {
                  setConfirmOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button
                size="xs"
                variant="destructive"
                onPress={() => {
                  mutate({ field, action: "clear" });
                  setConfirmOpen(false);
                }}
              >
                Clear value
              </Button>
            </div>
          </AriaDialog>
        </FocusScope>
      ) : null}
      {lockError !== null ? <FieldError>{lockError}</FieldError> : null}
      <ul className="space-y-1.5 empty:hidden min-[641px]:ml-[152px]">
        {rows.map((row) => (
          <PendingRow
            key={row.id}
            row={row}
            accepting={
              accepting && submitted?.action === "accept" && submitted.version.id === row.id
            }
            rejecting={
              rejecting && submitted?.action === "reject" && submitted.version.id === row.id
            }
            busy={pending || locking || unlocking}
            locked={locked}
            field={field}
            fieldLabel={label}
            onAccept={(version) => {
              mutate({ field, version, action: "accept" });
            }}
            onReject={(version) => {
              mutate({ field, version, action: "reject" });
            }}
          />
        ))}
      </ul>

      <FieldOutcome actionState={actionState} pending={pending} rows={rows} />
    </section>
  );
}

function FieldOutcome({
  actionState,
  pending,
  rows,
}: Readonly<
  Pick<FieldGroupProps, "actionState" | "rows"> & { pending: boolean }
>): ReactElement | null {
  if (actionState === undefined) return null;
  const variables = actionState.variables;
  if (variables.action === "clear") {
    return actionState.status === "error" ? (
      <FieldError>Clear failed: {actionState.message}</FieldError>
    ) : null;
  }
  const { version, action } = variables;
  if (actionState.status === "error")
    return (
      <FieldError>
        {version.source} draft: {actionState.message}
      </FieldError>
    );
  if (pending && !rows.some((pendingRow) => pendingRow.id === version.id))
    return (
      <p role="status" className="text-fg-muted text-sm">
        {action === "accept" ? "Accepting" : "Rejecting"} {version.source} draft…
      </p>
    );
  return null;
}

type PendingRowProps = {
  row: VersionsTab_proposal$key;
  accepting: boolean;
  rejecting: boolean;
  busy: boolean;
  locked: boolean;
  field: string;
  fieldLabel: string;
  onAccept: (version: VersionIdentity) => void;
  onReject: (version: VersionIdentity) => void;
};

const PROPOSAL_SOURCES: Readonly<Record<string, string>> = {
  openlibrary: "Open Library",
  googlebooks: "Google Books",
  hardcover: "Hardcover",
  opf: "OPF",
};

const PROPOSAL_MATCHES: Readonly<Record<string, string>> = {
  isbn: "ISBN",
  external_id: "External ID",
  title: "Title",
  title_author_exact: "Title + Author",
  title_author_fuzzy: "Approximate title + author",
};

function PendingRow({
  row,
  accepting,
  rejecting,
  busy,
  locked,
  field,
  fieldLabel,
  onAccept,
  onReject,
}: Readonly<PendingRowProps>): ReactElement {
  const { id, source, matchType, confidenceScore, newValue } = useFragment(proposalFragment, row);
  const proposed = renderProposalValue(newValue);
  const value = field === "pub_date" ? formatPublicationDate(proposed) : proposed;
  const reasonId = useId();

  const segments = [
    "Proposed",
    PROPOSAL_SOURCES[source] ?? source,
    PROPOSAL_MATCHES[matchType] ?? matchType,
    `${String(Math.round(confidenceScore * 100))}%`,
  ];
  return (
    <li className="border-hairline bg-canvas-2 space-y-1.5 rounded-[10px] border p-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 basis-full min-[641px]:flex-1">
          <p className="text-fg-muted flex flex-wrap font-mono text-[0.6875rem]">
            {segments.map((part, index) => (
              <span key={`${String(index)}:${part}`} className="whitespace-nowrap">
                {part}
                {index === segments.length - 1 ? null : (
                  <span aria-hidden="true" className="mx-1.5">
                    ·
                  </span>
                )}
              </span>
            ))}
          </p>
          <p className="text-fg mt-1 text-sm wrap-break-word">{value}</p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Button
            size="xs"
            onPress={() => {
              onAccept({ id, source });
            }}
            isPending={accepting}
            isDisabled={locked || (busy && !accepting)}
            aria-describedby={locked ? reasonId : undefined}
          >
            Accept
          </Button>
          <Button
            size="xs"
            variant="outline"
            onPress={() => {
              onReject({ id, source });
            }}
            isPending={rejecting}
            isDisabled={busy && !rejecting}
          >
            Reject
          </Button>
        </div>
      </div>
      {locked ? (
        <p id={reasonId} className="text-fg-muted flex items-center gap-1.5 text-xs">
          <Lock aria-hidden="true" className="size-3" /> Unlock {fieldLabel} to accept this draft.
        </p>
      ) : null}
    </li>
  );
}

function canonicalValue(
  book: VersionsTab_book$data,
  authors: readonly string[],
  field: string,
): string | null {
  switch (field) {
    case "title":
      return book.work?.title ?? null;
    case "subtitle":
      return book.work?.subtitle ?? null;
    case "contributors.author":
      return authors.length === 0 ? null : authors.join(", ");
    case "series": {
      const series = book.work?.selectedSeries;
      if (series == null) return null;
      return series.position == null
        ? series.node.name
        : `${series.node.name} · Book ${String(series.position)}`;
    }
    case "pages":
      return book.pages === null || book.pages === undefined ? null : String(book.pages);
    case "description":
      return book.work?.description ?? null;
    case "language":
      return book.work?.language ?? null;
    case "isbn_10":
      return book.isbn10 ?? null;
    case "isbn_13":
      return book.isbn13 ?? null;
    case "publisher":
      return book.publisher ?? null;
    case "pub_date":
      return book.publicationDate == null ? null : formatPublicationDate(book.publicationDate);
    default:
      return null;
  }
}

const monthFormat = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });

function formatPublicationDate(text: string): string {
  const recorded = text.slice(0, 10);
  if (!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(recorded)) return text;
  const parts = recorded.split("-").map(Number);
  if (parts.length === 1) return recorded;
  const hasDay = parts.length === 3;
  const date = new Date(0);
  date.setUTCFullYear(parts[0], parts[1] - 1, hasDay ? parts[2] : 1);
  if (date.getUTCMonth() !== parts[1] - 1 || (hasDay && date.getUTCDate() !== parts[2]))
    return text;
  return (hasDay ? dayFormat : monthFormat).format(date);
}

function renderProposalValue(value: VersionsTab_proposal$data["newValue"]): string {
  switch (value.__typename) {
    case "MetadataProposalText":
      return value.text;
    case "MetadataProposalInteger":
      return String(value.integer);
    case "MetadataProposalStringList":
      return value.strings.join(", ");
    case "MetadataProposalSeries":
      return value.position == null ? value.name : `${value.name} · Book ${String(value.position)}`;
    case "MetadataProposalContributors":
      return value.contributors
        .map(({ name, code }) => (code == null || code === "aut" ? name : `${name} (${code})`))
        .join(", ");
    default:
      return "(null)";
  }
}

function formatError(err: unknown): string {
  if (err instanceof ApiError) return `${err.title}: ${err.detail}`;
  if (err instanceof Error) return err.message;
  return "Request failed.";
}
