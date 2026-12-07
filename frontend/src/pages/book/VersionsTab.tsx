/** Metadata tab header, section rail, comparison matrix, file record and other editions. */
import { useState, type ReactElement } from "react";
import {
  graphql,
  useFragment,
  useMutation,
  usePaginationFragment,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { Link } from "react-router";

import { CoverArtwork } from "@/components/CoverArtwork";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SwitchButton, SwitchField } from "@/components/ui/switch";
import { formatPublicationDate } from "@/lib/format/datetime";
import type {
  VersionsTab_book$data,
  VersionsTab_book$key,
} from "@/lib/relay/__generated__/VersionsTab_book.graphql";
import type {
  VersionsTab_counts$data,
  VersionsTab_counts$key,
} from "@/lib/relay/__generated__/VersionsTab_counts.graphql";
import type { VersionsTab_editions$key } from "@/lib/relay/__generated__/VersionsTab_editions.graphql";
import type { VersionsTab_fileRecord$key } from "@/lib/relay/__generated__/VersionsTab_fileRecord.graphql";
import type { VersionsTab_viewer$key } from "@/lib/relay/__generated__/VersionsTab_viewer.graphql";
import type { VersionsTabEditionsPaginationQuery } from "@/lib/relay/__generated__/VersionsTabEditionsPaginationQuery.graphql";
import type { VersionsTabHighlightPreferencesMutation } from "@/lib/relay/__generated__/VersionsTabHighlightPreferencesMutation.graphql";
import type { VersionsTabQuery } from "@/lib/relay/__generated__/VersionsTabQuery.graphql";
import type { VersionsTabSetFieldLocksMutation } from "@/lib/relay/__generated__/VersionsTabSetFieldLocksMutation.graphql";
import { MetadataMatrix } from "./MetadataMatrix";

const reviewPreferencesFragment = graphql`
  fragment VersionsTab_viewer on Viewer @throwOnFieldError {
    metadataReviewPreferences {
      highlightChanges
    }
  }
`;

const versionsTabQuery = graphql`
  query VersionsTabQuery($id: ID!) @throwOnFieldError {
    viewer {
      ...VersionsTab_viewer
    }
    manifestation(id: $id) {
      ...VersionsTab_book
      ...VersionsTab_fileRecord
      ...VersionsTab_counts
      ...MetadataMatrix_manifestation
      work {
        ...VersionsTab_editions
      }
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

const versionsTabBookFragment = graphql`
  fragment VersionsTab_book on Manifestation @throwOnFieldError {
    id
    coverUrl
    lockedFields
    isbnMismatch
    fileFormat
    ingestionStatus
    validationStatus
    enrichmentStatus
    work {
      title
    }
  }
`;

const countsFragment = graphql`
  fragment VersionsTab_counts on Manifestation @throwOnFieldError {
    countIdentifiers: identifiers(first: 20) {
      edges {
        node {
          level
          scheme
        }
      }
    }
    work {
      countWorkIdentifiers: identifiers(first: 20) {
        edges {
          node {
            level
            scheme
          }
        }
      }
    }
    metadataSources {
      values {
        comparison
        version {
          fieldName
          status
        }
      }
    }
  }
`;

const editionsFragment = graphql`
  fragment VersionsTab_editions on Work
  @argumentDefinitions(count: { type: "Int", defaultValue: 20 }, cursor: { type: "String" })
  @refetchable(queryName: "VersionsTabEditionsPaginationQuery")
  @throwOnFieldError {
    id
    manifestations(first: $count, after: $cursor) @connection(key: "VersionsTab_manifestations") {
      edges {
        node {
          id
          fileFormat
          publisher
          publicationDate
          isbn13
          fileRecord {
            sizeBytes
          }
        }
      }
    }
  }
`;

const highlightPreferencesMutation = graphql`
  mutation VersionsTabHighlightPreferencesMutation($input: UpdateMetadataReviewPreferencesInput!) {
    updateMetadataReviewPreferences(input: $input) {
      __typename
      ... on MetadataReviewPreferencesUpdated {
        viewer {
          ...VersionsTab_viewer
        }
      }
    }
  }
`;

const setFieldLocksMutation = graphql`
  mutation VersionsTabSetFieldLocksMutation($input: SetMetadataFieldLocksInput!) {
    setMetadataFieldLocks(input: $input) {
      __typename
      ... on MetadataFieldLocksSet {
        manifestation {
          ...VersionsTab_book
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
        }
      }
      ... on NotFound {
        message
      }
    }
  }
`;

type SectionId =
  | "cover"
  | "people"
  | "description"
  | "publication"
  | "subjects"
  | "identifiers"
  | "file"
  | "editions";

const SECTIONS: readonly { id: SectionId; label: string }[] = [
  { id: "cover", label: "Cover" },
  { id: "people", label: "Title and people" },
  { id: "description", label: "Description" },
  { id: "publication", label: "Publication" },
  { id: "subjects", label: "Subjects" },
  { id: "identifiers", label: "Identifiers" },
  { id: "file", label: "File record" },
  { id: "editions", label: "Other editions" },
];

const LOCKABLE_MATRIX_FIELDS = new Set([
  "title",
  "subtitle",
  "contributors.author",
  "description",
  "publisher",
  "pub_date",
  "pages",
  "language",
  "tags",
  "isbn_13",
  "isbn_10",
]);

function formatEnumStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .filter((word) => word.length > 0)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  const kib = bytes / 1024;
  if (kib < 1024) return `${kib.toFixed(1)} KiB`;
  const mib = kib / 1024;
  return `${mib.toFixed(1)} MiB`;
}

function sectionForFieldName(fieldName: string): SectionId {
  const canonical = fieldName === "subjects" ? "tags" : fieldName;
  if (canonical === "cover") return "cover";
  if (
    canonical === "title" ||
    canonical === "subtitle" ||
    canonical === "contributors.author" ||
    canonical === "series"
  ) {
    return "people";
  }
  if (canonical === "description") return "description";
  if (
    canonical === "publisher" ||
    canonical === "pub_date" ||
    canonical === "pages" ||
    canonical === "language"
  ) {
    return "publication";
  }
  if (canonical === "tags") return "subjects";
  return "identifiers";
}

function computeSectionCounts(
  sources: VersionsTab_counts$data["metadataSources"],
): Readonly<Record<SectionId, number>> {
  const counts: Record<SectionId, number> = {
    cover: 0,
    people: 0,
    description: 0,
    publication: 0,
    subjects: 0,
    identifiers: 0,
    file: 0,
    editions: 0,
  };
  for (const source of sources) {
    for (const value of source.values) {
      if (value.version.status === "PENDING" && value.comparison !== "SAME") {
        const canonical = value.version.fieldName === "subjects" ? "tags" : value.version.fieldName;
        if (canonical !== "cover") {
          counts[sectionForFieldName(canonical)] += 1;
        }
      }
    }
  }
  return counts;
}

type VersionsTabProps = {
  book: VersionsTab_book$key;
  reference: PreloadedQuery<VersionsTabQuery> | null;
};

export function VersionsTab({
  book: bookKey,
  reference,
}: Readonly<VersionsTabProps>): ReactElement {
  const book = useFragment<VersionsTab_book$key>(versionsTabBookFragment, bookKey);
  if (reference === null) {
    return (
      <div aria-busy="true" className="text-fg-muted py-6 text-sm">
        Loading metadata comparison…
      </div>
    );
  }
  return <VersionsTabLoaded book={book} reference={reference} />;
}

function VersionsTabLoaded({
  book,
  reference,
}: Readonly<{
  book: VersionsTab_book$data;
  reference: PreloadedQuery<VersionsTabQuery>;
}>): ReactElement {
  const query = usePreloadedQuery<VersionsTabQuery>(versionsTabQuery, reference);
  const manifestation = query.manifestation;
  if (manifestation == null) {
    return (
      <p role="alert" className="text-danger-text py-6 text-sm">
        Book metadata could not be loaded.
      </p>
    );
  }

  return <VersionsTabContent book={book} viewer={query.viewer} manifestation={manifestation} />;
}

function VersionsTabContent({
  book,
  viewer,
  manifestation,
}: Readonly<{
  book: VersionsTab_book$data;
  viewer: VersionsTab_viewer$key;
  manifestation: VersionsTab_fileRecord$key &
    VersionsTab_counts$key &
    React.ComponentProps<typeof MetadataMatrix>["manifestationKey"] & {
      readonly work?: VersionsTab_editions$key | null;
    };
}>): ReactElement {
  const reviewPreferences = useFragment<VersionsTab_viewer$key>(reviewPreferencesFragment, viewer);
  const fileRecord = useFragment<VersionsTab_fileRecord$key>(fileRecordFragment, manifestation);
  const matrixCounts = useFragment<VersionsTab_counts$key>(countsFragment, manifestation);

  const [editingField, setEditingField] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>("cover");
  const [headerError, setHeaderError] = useState<string | null>(null);

  const [commitHighlight, highlightPending] = useMutation<VersionsTabHighlightPreferencesMutation>(
    highlightPreferencesMutation,
  );
  const [commitSetLocks, settingLocks] =
    useMutation<VersionsTabSetFieldLocksMutation>(setFieldLocksMutation);
  const [lockDirection, setLockDirection] = useState<boolean | null>(null);

  const highlightChanges = reviewPreferences.metadataReviewPreferences.highlightChanges;
  const coverPath = book.coverUrl.replace(/\/thumb$/, "");
  const title = book.work?.title ?? "Untitled";

  const lockableFields = new Set(LOCKABLE_MATRIX_FIELDS);
  for (const edge of matrixCounts.work?.countWorkIdentifiers.edges ?? []) {
    lockableFields.add(`identifiers.${edge.node.level.toLowerCase()}.${edge.node.scheme}`);
  }
  for (const edge of matrixCounts.countIdentifiers.edges) {
    lockableFields.add(`identifiers.${edge.node.level.toLowerCase()}.${edge.node.scheme}`);
  }
  for (const source of matrixCounts.metadataSources) {
    for (const value of source.values) {
      if (value.version.fieldName.startsWith("identifiers.")) {
        lockableFields.add(value.version.fieldName);
      }
    }
  }
  const lockedSet = new Set(book.lockedFields);
  const hasUnlockedLockable = [...lockableFields].some((field) => !lockedSet.has(field));
  const counts = computeSectionCounts(matrixCounts.metadataSources);

  function jumpToSection(sectionId: SectionId): void {
    setActiveSection(sectionId);
    const target = document.getElementById(`section-${sectionId}`);
    if (target === null) return;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  }

  function handleToggleHighlight(selected: boolean): void {
    setHeaderError(null);
    commitHighlight({
      variables: { input: { highlightChanges: selected } },
      onError: (error) => {
        setHeaderError(error.message || "Could not update preference.");
      },
    });
  }

  function handleSetAllLocks(locked: boolean): void {
    if (locked && editingField !== null) return;
    setHeaderError(null);
    setLockDirection(locked);
    commitSetLocks({
      variables: { input: { id: book.id, locked } },
      onCompleted: (response) => {
        setLockDirection(null);
        const result = response.setMetadataFieldLocks;
        if (result.__typename !== "MetadataFieldLocksSet") {
          setHeaderError(
            "message" in result && typeof result.message === "string"
              ? result.message
              : "Could not update locks.",
          );
        }
      },
      onError: (error) => {
        setLockDirection(null);
        setHeaderError(error.message || "Could not update locks.");
      },
    });
  }

  return (
    <div className="metadata-tab">
      <header className="metadata-tab-header">
        <div className="metadata-tab-thumb" aria-hidden="true">
          {coverPath === "" ? (
            <CoverArtwork bookId={book.id} title={title} authors={[]} />
          ) : (
            <img src={coverPath} alt="" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="metadata-tab-title">{title}</h1>
          <p className="metadata-tab-subtitle">
            Every change applies when you make it. Its result and Undo appear beside it.
          </p>
        </div>
        <div className="metadata-tab-tools">
          <div className="text-fg-muted inline-flex items-center gap-2 text-[0.8125rem]">
            <SwitchField
              isSelected={highlightChanges}
              isDisabled={highlightPending}
              aria-labelledby="highlight-changes-label"
              onChange={handleToggleHighlight}
            >
              <SwitchButton />
              <span id="highlight-changes-label">Highlight changes</span>
            </SwitchField>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            isPending={lockDirection === true && settingLocks}
            isDisabled={
              editingField !== null ||
              (settingLocks && lockDirection !== true) ||
              !hasUnlockedLockable
            }
            onPress={() => {
              handleSetAllLocks(true);
            }}
          >
            Lock all
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            isPending={lockDirection === false && settingLocks}
            isDisabled={(settingLocks && lockDirection !== false) || book.lockedFields.length === 0}
            onPress={() => {
              handleSetAllLocks(false);
            }}
          >
            Unlock all
          </Button>
        </div>
      </header>

      {headerError !== null ? (
        <p role="alert" className="text-danger-text mb-3 text-xs">
          {headerError}
        </p>
      ) : null}

      <div className="metadata-tab-body">
        <nav aria-label="Metadata sections" className="metadata-nav">
          {SECTIONS.map((section, index) => {
            const count = counts[section.id];
            return (
              <div key={section.id}>
                {index === 6 ? <hr /> : null}
                <Button
                  type="button"
                  variant="ghost"
                  data-active={activeSection === section.id ? "true" : "false"}
                  className="metadata-nav-item"
                  onPress={() => {
                    jumpToSection(section.id);
                  }}
                >
                  <span>{section.label}</span>
                  {count > 0 ? <i className="metadata-nav-count">{count}</i> : null}
                </Button>
              </div>
            );
          })}
        </nav>

        <div className="metadata-tab-main">
          <div className="metadata-secsel">
            <Select
              aria-label="Metadata section"
              value={activeSection}
              onChange={(key) => {
                if (typeof key !== "string") return;
                const match = SECTIONS.find((section) => section.id === key);
                if (match !== undefined) jumpToSection(match.id);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {() => {
                    const current = SECTIONS.find((s) => s.id === activeSection);
                    const count = counts[activeSection];
                    const label = current?.label ?? "Cover";
                    return count > 0
                      ? `Section: ${label} · ${String(count)} to decide`
                      : `Section: ${label}`;
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {SECTIONS.map((section) => {
                  const count = counts[section.id];
                  const label =
                    count > 0 ? `${section.label} · ${String(count)} to decide` : section.label;
                  return (
                    <SelectItem key={section.id} id={section.id}>
                      {label}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <MetadataMatrix
            manifestationKey={manifestation}
            highlightChanges={highlightChanges}
            editingField={editingField}
            onEditingFieldChange={setEditingField}
          />

          <section
            id="section-file"
            aria-labelledby="section-file-heading"
            className="border-hairline mt-10 border-t pt-6"
          >
            <h2
              id="section-file-heading"
              className="text-fg-muted font-mono text-[11px] font-medium tracking-[0.06em] uppercase"
            >
              File record
            </h2>
            {book.isbnMismatch ? (
              <p
                role="status"
                className="bg-danger-soft text-danger-text mt-3 rounded-lg border border-(--danger-7) p-3 text-sm"
              >
                <strong>ISBN mismatch.</strong> These ISBN-10 and ISBN-13 values do not correspond.
                Check both values above.
              </p>
            ) : null}
            <dl className="mt-3 grid grid-cols-[minmax(120px,auto)_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-fg-muted">Format</dt>
              <dd className="font-mono text-xs">{book.fileFormat.toUpperCase()}</dd>
              <dt className="text-fg-muted">Size</dt>
              <dd className="font-mono text-xs">
                {formatFileSize(fileRecord.fileRecord.sizeBytes)}
              </dd>
              <dt className="text-fg-muted">Path</dt>
              <dd className="font-mono text-xs break-all">{fileRecord.fileRecord.managedPath}</dd>
              <dt className="text-fg-muted">Ingestion</dt>
              <dd>{formatEnumStatus(book.ingestionStatus)}</dd>
              <dt className="text-fg-muted">Enrichment</dt>
              <dd>{formatEnumStatus(book.enrichmentStatus)}</dd>
              <dt className="text-fg-muted">Validation</dt>
              <dd>{formatEnumStatus(book.validationStatus)}</dd>
            </dl>
          </section>

          {manifestation.work != null ? (
            <OtherEditions work={manifestation.work} current={book.id} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function OtherEditions({
  work,
  current,
}: Readonly<{ work: VersionsTab_editions$key; current: string }>): ReactElement {
  const { data, hasNext, isLoadingNext, loadNext } = usePaginationFragment<
    VersionsTabEditionsPaginationQuery,
    VersionsTab_editions$key
  >(editionsFragment, work);
  const [pageError, setPageError] = useState<Error | null>(null);

  if (pageError !== null) throw pageError;
  const others = data.manifestations.edges
    .map((edge) => edge.node)
    .filter((node) => node.id !== current);

  return (
    <section
      id="section-editions"
      aria-labelledby="section-editions-heading"
      className="border-hairline mt-8 border-t pt-6"
    >
      <h2
        id="section-editions-heading"
        className="text-fg-muted font-mono text-[11px] font-medium tracking-[0.06em] uppercase"
      >
        Other editions
      </h2>
      {others.length === 0 ? (
        <p className="text-fg-muted mt-3 text-sm">No other editions for this work.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {others.map((edition) => {
            const parts = [
              edition.fileFormat.toUpperCase(),
              formatFileSize(edition.fileRecord.sizeBytes),
              edition.publisher ?? undefined,
              edition.publicationDate != null
                ? formatPublicationDate(edition.publicationDate)
                : undefined,
              edition.isbn13 ?? undefined,
            ].filter((item): item is string => item !== undefined);
            return (
              <li key={edition.id} className="text-sm">
                <Link
                  to={`/b/${edition.id}?tab=versions`}
                  className="text-accent-text hover:underline"
                >
                  {parts.join(" · ")}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {hasNext ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          isPending={isLoadingNext}
          onPress={() => {
            loadNext(20, {
              onComplete: (err) => {
                if (err !== null) setPageError(err);
              },
            });
          }}
        >
          Show more editions
        </Button>
      ) : null}
    </section>
  );
}
