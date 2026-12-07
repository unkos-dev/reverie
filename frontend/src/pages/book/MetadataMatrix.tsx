/**
 * Side-by-side metadata comparison matrix for one edition on the Book Metadata tab.
 *
 * Keeps Field and Current columns pinned, holds other revision-raising writes while one
 * Current cell editor is open, tracks pending state through each Relay mutation's `isInFlight`,
 * and scopes single and batch Undo to local session outcomes.
 */
import { diffWords } from "diff";
import { Check, ChevronLeft, ChevronRight, Ellipsis, Lock, TriangleAlert } from "lucide-react";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { graphql, useFragment, useMutation, useRelayEnvironment } from "react-relay";
import { useLocation } from "react-router";

import { CoverArtwork } from "@/components/CoverArtwork";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { formatPublicationDate } from "@/lib/format/datetime";
import { invalidateAfterMetadataEdit, invalidateLibraryVisits } from "@/lib/relay/library-visit";
import type { MetadataMatrixAcceptBatchMutation } from "@/lib/relay/__generated__/MetadataMatrixAcceptBatchMutation.graphql";
import type { MetadataMatrixAcceptOneMutation } from "@/lib/relay/__generated__/MetadataMatrixAcceptOneMutation.graphql";
import type { MetadataMatrixLockOneMutation } from "@/lib/relay/__generated__/MetadataMatrixLockOneMutation.graphql";
import type { MetadataMatrixPartialSaveMutation } from "@/lib/relay/__generated__/MetadataMatrixPartialSaveMutation.graphql";
import type { MetadataMatrixRejectBatchMutation } from "@/lib/relay/__generated__/MetadataMatrixRejectBatchMutation.graphql";
import type { MetadataMatrixRejectOneMutation } from "@/lib/relay/__generated__/MetadataMatrixRejectOneMutation.graphql";
import type { MetadataMatrixReopenBatchMutation } from "@/lib/relay/__generated__/MetadataMatrixReopenBatchMutation.graphql";
import type { MetadataMatrixRevertBatchMutation } from "@/lib/relay/__generated__/MetadataMatrixRevertBatchMutation.graphql";
import type { MetadataMatrixRevertOneMutation } from "@/lib/relay/__generated__/MetadataMatrixRevertOneMutation.graphql";
import type { MetadataMatrixUnlockOneMutation } from "@/lib/relay/__generated__/MetadataMatrixUnlockOneMutation.graphql";
import type {
  MetadataMatrix_manifestation$data,
  MetadataMatrix_manifestation$key,
} from "@/lib/relay/__generated__/MetadataMatrix_manifestation.graphql";
import { CurrentValueEditor, type EditorRevertTarget } from "./CurrentValueEditor";
import "./metadata-matrix.css";

const manifestationFragment = graphql`
  fragment MetadataMatrix_manifestation on Manifestation @throwOnFieldError {
    id
    coverUrl
    lockedFields
    publisher
    publicationDate
    pages
    isbn13
    isbn10
    work {
      id
      title
      subtitle
      description
      language
      selectedSeries {
        position
        node {
          name
        }
      }
      matrixAuthors: authors(first: 20) {
        edges {
          node {
            name
          }
        }
      }
      matrixWorkIdentifiers: identifiers(first: 20) {
        edges {
          node {
            level
            scheme
            value
          }
        }
      }
    }
    matrixTags: tags(first: 50) {
      edges {
        node {
          name
        }
      }
    }
    matrixIdentifiers: identifiers(first: 20) {
      edges {
        node {
          level
          scheme
          value
        }
      }
    }
    currentMetadataVersions {
      fieldName
      versionId
    }
    metadataSources {
      sourceKey
      name
      matchType
      confidenceScore
      values {
        comparison
        version {
          id
          fieldName
          status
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
              }
            }
          }
        }
      }
    }
    metadata {
      etag
    }
  }
`;

const acceptOneMutation = graphql`
  mutation MetadataMatrixAcceptOneMutation($input: AcceptMetadataVersionInput!) {
    acceptMetadataVersion(input: $input) {
      __typename
      ... on MetadataVersionAccepted {
        manifestation {
          metadata {
            ...CurrentValueEditor_opening
          }
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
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

const acceptBatchMutation = graphql`
  mutation MetadataMatrixAcceptBatchMutation($input: AcceptMetadataVersionsInput!) {
    acceptMetadataVersions(input: $input) {
      __typename
      ... on MetadataVersionsAccepted {
        manifestation {
          metadata {
            ...CurrentValueEditor_opening
          }
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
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

const partialSaveMutation = graphql`
  mutation MetadataMatrixPartialSaveMutation($input: UpdateMetadataInput!) {
    updateMetadata(input: $input) {
      __typename
      ... on MetadataSaved {
        manifestation {
          metadata {
            ...CurrentValueEditor_opening
          }
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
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

const rejectOneMutation = graphql`
  mutation MetadataMatrixRejectOneMutation($input: RejectMetadataVersionInput!) {
    rejectMetadataVersion(input: $input) {
      __typename
      ... on MetadataVersionRejected {
        manifestation {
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

const rejectBatchMutation = graphql`
  mutation MetadataMatrixRejectBatchMutation($input: RejectMetadataVersionsInput!) {
    rejectMetadataVersions(input: $input) {
      __typename
      ... on MetadataVersionsRejected {
        manifestation {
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

const reopenBatchMutation = graphql`
  mutation MetadataMatrixReopenBatchMutation($input: ReopenMetadataVersionsInput!) {
    reopenMetadataVersions(input: $input) {
      __typename
      ... on MetadataVersionsReopened {
        manifestation {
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

const revertOneMutation = graphql`
  mutation MetadataMatrixRevertOneMutation($input: RevertMetadataFieldInput!) {
    revertMetadataField(input: $input) {
      __typename
      ... on MetadataFieldReverted {
        manifestation {
          metadata {
            ...CurrentValueEditor_opening
          }
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
        }
      }
      ... on FieldsLocked {
        message
        fields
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

const revertBatchMutation = graphql`
  mutation MetadataMatrixRevertBatchMutation($input: RevertMetadataFieldsInput!) {
    revertMetadataFields(input: $input) {
      __typename
      ... on MetadataFieldsReverted {
        manifestation {
          metadata {
            ...CurrentValueEditor_opening
          }
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
        }
      }
      ... on FieldsLocked {
        message
        fields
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

const lockOneMutation = graphql`
  mutation MetadataMatrixLockOneMutation($input: LockMetadataFieldInput!) {
    lockMetadataField(input: $input) {
      __typename
      ... on MetadataFieldLockAdded {
        manifestation {
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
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

const unlockOneMutation = graphql`
  mutation MetadataMatrixUnlockOneMutation($input: UnlockMetadataFieldInput!) {
    unlockMetadataField(input: $input) {
      __typename
      ... on MetadataFieldLockRemoved {
        manifestation {
          ...MetadataMatrix_manifestation
          ...BookPage_book
          ...LibraryTable_cell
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

type MatrixSectionId =
  | "cover"
  | "people"
  | "description"
  | "publication"
  | "subjects"
  | "identifiers";

const MATRIX_SECTION_HEADINGS: Readonly<Record<MatrixSectionId, string>> = {
  cover: "Cover",
  people: "Title and people",
  description: "Description",
  publication: "Publication",
  subjects: "Subjects",
  identifiers: "Identifiers",
};

type MatrixRowKind =
  | "cover"
  | "text"
  | "authors"
  | "series"
  | "longtext"
  | "date"
  | "integer"
  | "language"
  | "subjects"
  | "mono";

type MatrixRowDef = {
  section: MatrixSectionId;
  field: string;
  label: string;
  lockable: boolean;
  editable: boolean;
  kind: MatrixRowKind;
};

const STATIC_ROWS: readonly MatrixRowDef[] = [
  {
    section: "cover",
    field: "cover",
    label: "Cover",
    lockable: false,
    editable: false,
    kind: "cover",
  },
  {
    section: "people",
    field: "title",
    label: "Title",
    lockable: true,
    editable: true,
    kind: "text",
  },
  {
    section: "people",
    field: "subtitle",
    label: "Subtitle",
    lockable: true,
    editable: true,
    kind: "text",
  },
  {
    section: "people",
    field: "contributors.author",
    label: "Authors",
    lockable: true,
    editable: true,
    kind: "authors",
  },
  {
    section: "people",
    field: "series",
    label: "Series",
    lockable: false,
    editable: false,
    kind: "series",
  },
  {
    section: "description",
    field: "description",
    label: "Description",
    lockable: true,
    editable: true,
    kind: "longtext",
  },
  {
    section: "publication",
    field: "publisher",
    label: "Publisher",
    lockable: true,
    editable: true,
    kind: "text",
  },
  {
    section: "publication",
    field: "pub_date",
    label: "Published",
    lockable: true,
    editable: true,
    kind: "date",
  },
  {
    section: "publication",
    field: "pages",
    label: "Pages",
    lockable: true,
    editable: true,
    kind: "integer",
  },
  {
    section: "publication",
    field: "language",
    label: "Language",
    lockable: true,
    editable: true,
    kind: "language",
  },
  {
    section: "subjects",
    field: "tags",
    label: "Subjects",
    lockable: true,
    editable: true,
    kind: "subjects",
  },
  {
    section: "identifiers",
    field: "isbn_13",
    label: "ISBN-13",
    lockable: true,
    editable: true,
    kind: "mono",
  },
  {
    section: "identifiers",
    field: "isbn_10",
    label: "ISBN-10",
    lockable: true,
    editable: true,
    kind: "mono",
  },
];

const PROPOSAL_SOURCES: Readonly<Record<string, string>> = {
  openlibrary: "Open Library",
  open_library: "Open Library",
  googlebooks: "Google Books",
  hardcover: "Hardcover",
};

const PROPOSAL_MATCHES: Readonly<Record<string, string>> = {
  isbn: "ISBN match",
  external_id: "External ID match",
  title_author: "Title and author match",
  title_author_exact: "Title and author match",
  title_author_fuzzy: "Fuzzy title and author match",
  title: "Title match",
};

function canonicalField(field: string): string {
  return field === "subjects" ? "tags" : field;
}

function titleCaseToken(token: string): string {
  return token
    .toLowerCase()
    .split("_")
    .filter((word) => word.length > 0)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}

function identifierLabel(field: string): string {
  const match = /^identifiers\.(work|manifestation)\.(.+)$/.exec(field);
  if (match === null) return field.split(/[._]/).map(titleCaseToken).join(" ");
  const scheme = match[2];
  return `${PROPOSAL_SOURCES[scheme] ?? titleCaseToken(scheme)} ID`;
}

function refusalMessage(result: { readonly __typename: string }, fallback: string): string {
  if ("message" in result && typeof result.message === "string") return result.message;
  return fallback;
}

const languageDisplay =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "language" })
    : null;

function languageDisplayName(tag: string): string | null {
  if (languageDisplay === null) return null;
  try {
    return languageDisplay.of(tag) ?? null;
  } catch {
    return null;
  }
}

type SourceProposal =
  MetadataMatrix_manifestation$data["metadataSources"][number]["values"][number];
type ProposalValue = SourceProposal["version"]["newValue"];

function listStringsFromProposal(value: ProposalValue): string[] | null {
  if (value.__typename === "MetadataProposalStringList") return [...value.strings];
  if (value.__typename === "MetadataProposalContributors") {
    return value.contributors.map((contributor) => contributor.name);
  }
  return null;
}

function scalarTextFromProposal(kind: MatrixRowKind, value: ProposalValue): string | null {
  switch (value.__typename) {
    case "MetadataProposalText":
      return kind === "date" ? formatPublicationDate(value.text) : value.text;
    case "MetadataProposalInteger":
      return String(value.integer);
    case "MetadataProposalSeries":
      return value.position == null ? value.name : `${value.name} #${String(value.position)}`;
    case "MetadataProposalStringList":
      return value.strings.join(", ");
    case "MetadataProposalContributors":
      return value.contributors.map((contributor) => contributor.name).join(", ");
    default:
      return null;
  }
}

type RevertTarget = EditorRevertTarget;
type InitiatorSlot =
  | "acceptOne"
  | "partialSave"
  | "acceptBatch"
  | "rejectOne"
  | "rejectBatch"
  | "reopenBatch"
  | "revertOne"
  | "revertBatch"
  | "lockOne"
  | "unlockOne";
type ActiveTargets = Readonly<Record<InitiatorSlot, readonly string[]>>;
const EMPTY_ACTIVE_TARGETS: ActiveTargets = {
  acceptOne: [],
  partialSave: [],
  acceptBatch: [],
  rejectOne: [],
  rejectBatch: [],
  reopenBatch: [],
  revertOne: [],
  revertBatch: [],
  lockOne: [],
  unlockOne: [],
};
type CurrentOutcome = {
  text: string;
  undo: RevertTarget | null;
};
type ColumnOutcome = {
  kind: "used" | "rejected";
  count: number;
  revertTargets?: readonly RevertTarget[];
  reopenIds?: readonly string[];
};
type MatrixCssVars = CSSProperties & {
  "--val-cols": string;
  "--headh"?: string;
};

function renderDiffText(currentText: string, sourceText: string): ReactNode {
  const parts = diffWords(currentText, sourceText);
  return parts
    .filter((part) => !part.removed)
    .map((part, index) =>
      part.added ? (
        <mark key={`${String(index)}:${part.value}`} className="metadata-diff-add">
          {part.value}
        </mark>
      ) : (
        <span key={`${String(index)}:${part.value}`}>{part.value}</span>
      ),
    );
}

function LanguageDisplay({
  tag,
  highlighted,
}: Readonly<{ tag: string; highlighted?: ReactNode }>): ReactElement {
  if (highlighted !== undefined) {
    return <span className="metadata-mono">{highlighted}</span>;
  }
  const displayName = languageDisplayName(tag);
  if (displayName === null || displayName.toLowerCase() === tag.toLowerCase()) {
    return <span className="metadata-mono">{tag}</span>;
  }
  return (
    <span>
      {displayName} <span className="metadata-mono text-fg-faint">{tag}</span>
    </span>
  );
}

function LongTextBlock({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  const [expanded, setExpanded] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const element = textRef.current;
    if (element === null || expanded) return;
    setOverflows(element.scrollHeight > element.clientHeight + 1);
  }, [expanded]);

  return (
    <div>
      <p ref={textRef} className={expanded ? "metadata-long" : "metadata-long metadata-clamp"}>
        {children}
      </p>
      {overflows || expanded ? (
        <Button
          type="button"
          variant="link"
          size="xs"
          className="h-auto border-0 px-0 pt-1 text-xs underline underline-offset-3"
          onPress={() => {
            setExpanded((prev) => !prev);
          }}
        >
          {expanded ? "Show less" : "Show all"}
        </Button>
      ) : null}
    </div>
  );
}

function formatMatchHeader(matchType: string, confidenceScore: number): string {
  const label = PROPOSAL_MATCHES[matchType] ?? `${titleCaseToken(matchType)} match`;
  const pct = Math.round(confidenceScore * 100);
  return `${label} · ${String(pct)}%`;
}

function coverDimensionLabel(
  coverPath: string,
  coverDims: { readonly src: string; readonly w: number; readonly h: number } | null,
): string {
  if (coverPath === "") return "No cover";
  if (coverDims !== null && coverDims.src === coverPath) {
    return `${String(coverDims.w)} × ${String(coverDims.h)} px`;
  }
  return "Cover";
}

type MetadataMatrixProps = {
  manifestationKey: MetadataMatrix_manifestation$key;
  highlightChanges: boolean;
  editingField: string | null;
  onEditingFieldChange: (field: string | null) => void;
};

/**
 * Render the comparison matrix table with source proposals, field locks, and in-place editing.
 *
 * `editingField` and `onEditingFieldChange` coordinate the single-open-editor write hold with
 * parent header actions; `highlightChanges` marks added word spans on differing text proposals.
 */
export function MetadataMatrix({
  manifestationKey,
  highlightChanges,
  editingField,
  onEditingFieldChange,
}: Readonly<MetadataMatrixProps>): ReactElement {
  const environment = useRelayEnvironment();
  const data = useFragment(manifestationFragment, manifestationKey);
  const location = useLocation();
  const workId = data.work?.id;
  const title = data.work?.title ?? "Untitled";
  const coverPath = data.coverUrl.replace(/\/thumb$/, "");

  const scrollerRef = useRef<HTMLDivElement>(null);
  const theadRef = useRef<HTMLTableSectionElement>(null);
  const [scrolledX, setScrolledX] = useState(false);
  const [headHeight, setHeadHeight] = useState<number | null>(null);
  const [coverDims, setCoverDims] = useState<{ src: string; w: number; h: number } | null>(null);

  const [currentOutcomes, setCurrentOutcomes] = useState<ReadonlyMap<string, CurrentOutcome>>(
    () => new Map(),
  );
  const [columnOutcomes, setColumnOutcomes] = useState<ReadonlyMap<string, ColumnOutcome>>(
    () => new Map(),
  );
  const [rejectedUndoIds, setRejectedUndoIds] = useState<ReadonlySet<string>>(() => new Set());
  const [chipKeepMap, setChipKeepMap] = useState<ReadonlyMap<string, readonly number[]>>(
    () => new Map(),
  );
  const [cellErrors, setCellErrors] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [columnErrors, setColumnErrors] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [lockError, setLockError] = useState<string | null>(null);
  const [activeTargets, setActiveTargets] = useState<ActiveTargets>(EMPTY_ACTIVE_TARGETS);

  const [commitAcceptOne, isAcceptingOne] =
    useMutation<MetadataMatrixAcceptOneMutation>(acceptOneMutation);
  const [commitAcceptBatch, isAcceptingBatch] =
    useMutation<MetadataMatrixAcceptBatchMutation>(acceptBatchMutation);
  const [commitPartialSave, isPartialSaving] =
    useMutation<MetadataMatrixPartialSaveMutation>(partialSaveMutation);
  const [commitRejectOne, isRejectingOne] =
    useMutation<MetadataMatrixRejectOneMutation>(rejectOneMutation);
  const [commitRejectBatch, isRejectingBatch] =
    useMutation<MetadataMatrixRejectBatchMutation>(rejectBatchMutation);
  const [commitReopenBatch, isReopeningBatch] =
    useMutation<MetadataMatrixReopenBatchMutation>(reopenBatchMutation);
  const [commitRevertOne, isRevertingOne] =
    useMutation<MetadataMatrixRevertOneMutation>(revertOneMutation);
  const [commitRevertBatch, isRevertingBatch] =
    useMutation<MetadataMatrixRevertBatchMutation>(revertBatchMutation);
  const [commitLockOne, isLockingOne] = useMutation<MetadataMatrixLockOneMutation>(lockOneMutation);
  const [commitUnlockOne, isUnlockingOne] =
    useMutation<MetadataMatrixUnlockOneMutation>(unlockOneMutation);

  function addActiveTarget(slot: InitiatorSlot, key: string): void {
    setActiveTargets((prev) => ({
      ...prev,
      [slot]: prev[slot].includes(key) ? prev[slot] : [...prev[slot], key],
    }));
  }

  function removeActiveTarget(slot: InitiatorSlot, key: string): void {
    setActiveTargets((prev) => ({
      ...prev,
      [slot]: prev[slot].filter((item) => item !== key),
    }));
  }

  const lockedSet = useMemo(() => new Set(data.lockedFields), [data.lockedFields]);

  const currentPointerMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const entry of data.currentMetadataVersions) {
      map.set(canonicalField(entry.fieldName), entry.versionId ?? null);
    }
    return map;
  }, [data.currentMetadataVersions]);

  const currentValues = useMemo(() => {
    const authors = data.work?.matrixAuthors.edges.map((edge) => edge.node.name) ?? [];
    const tags = data.matrixTags.edges.map((edge) => edge.node.name);
    const identifierMap = new Map<string, string>();
    for (const edge of data.work?.matrixWorkIdentifiers.edges ?? []) {
      const level = edge.node.level.toLowerCase();
      identifierMap.set(`identifiers.${level}.${edge.node.scheme}`, edge.node.value);
    }
    for (const edge of data.matrixIdentifiers.edges) {
      const level = edge.node.level.toLowerCase();
      identifierMap.set(`identifiers.${level}.${edge.node.scheme}`, edge.node.value);
    }
    return { authors, tags, identifierMap };
  }, [data.matrixIdentifiers.edges, data.matrixTags.edges, data.work]);

  const rows = useMemo(() => {
    const extraFields = new Set<string>(currentValues.identifierMap.keys());
    for (const source of data.metadataSources) {
      for (const value of source.values) {
        if (value.version.fieldName.startsWith("identifiers.")) {
          extraFields.add(value.version.fieldName);
        }
      }
    }
    const extraRows: MatrixRowDef[] = [...extraFields]
      .map((field) => ({
        section: "identifiers" as const,
        field,
        label: identifierLabel(field),
        lockable: true,
        editable: true,
        kind: "mono" as const,
      }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.field.localeCompare(b.field));
    return [...STATIC_ROWS, ...extraRows];
  }, [currentValues.identifierMap, data.metadataSources]);

  const sourceMaps = useMemo(() => {
    return data.metadataSources.map((source) => {
      const byField = new Map<string, SourceProposal>();
      for (const item of source.values) {
        const canonical = canonicalField(item.version.fieldName);
        if (canonical !== "cover") byField.set(canonical, item);
      }
      return { source, byField };
    });
  }, [data.metadataSources]);

  const targetField = useMemo(() => {
    if (!location.hash.startsWith("#field-")) return null;
    return canonicalField(location.hash.slice("#field-".length));
  }, [location.hash]);

  useEffect(() => {
    if (targetField === null) return;
    const row = document.getElementById(`field-${targetField}`);
    if (row === null) return;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  }, [targetField]);

  useEffect(() => {
    const thead = theadRef.current;
    if (thead === null || typeof ResizeObserver === "undefined") return;
    const update = (): void => {
      const measured = Math.ceil(thead.getBoundingClientRect().height);
      if (measured > 0) setHeadHeight(measured);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(thead);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    return () => {
      onEditingFieldChange(null);
    };
  }, [onEditingFieldChange]);

  const clearFieldLocalState = useCallback((fields: readonly string[]) => {
    const canonicalSet = new Set(fields.map(canonicalField));
    setCurrentOutcomes((prev) => {
      const next = new Map(prev);
      for (const field of canonicalSet) next.delete(field);
      return next;
    });
    setColumnOutcomes((prev) => {
      const next = new Map(prev);
      for (const [sourceId, outcome] of prev.entries()) {
        if (outcome.revertTargets?.some((t) => canonicalSet.has(canonicalField(t.fieldName)))) {
          next.delete(sourceId);
        }
      }
      return next;
    });
    setCellErrors((prev) => {
      const next = new Map(prev);
      for (const key of prev.keys()) {
        const [, fieldPart] = key.split(":", 2);
        if (canonicalSet.has(fieldPart)) next.delete(key);
      }
      return next;
    });
  }, []);

  function currentScalarValue(field: string): string | null {
    switch (field) {
      case "title":
        return data.work?.title ?? null;
      case "subtitle":
        return data.work?.subtitle ?? null;
      case "description":
        return data.work?.description ?? null;
      case "publisher":
        return data.publisher ?? null;
      case "pub_date":
        return data.publicationDate ?? null;
      case "pages":
        return data.pages == null ? null : String(data.pages);
      case "language":
        return data.work?.language ?? null;
      case "series": {
        const s = data.work?.selectedSeries;
        if (s == null) return null;
        return s.position == null ? s.node.name : `${s.node.name} #${String(s.position)}`;
      }
      case "isbn_13":
        return data.isbn13 ?? null;
      case "isbn_10":
        return data.isbn10 ?? null;
      default:
        return currentValues.identifierMap.get(field) ?? null;
    }
  }

  function currentComparableString(row: MatrixRowDef): string {
    if (row.field === "contributors.author") return currentValues.authors.join(", ");
    if (row.field === "tags") return currentValues.tags.join(", ");
    const raw = currentScalarValue(row.field);
    if (raw === null) return "";
    if (row.kind === "date") return formatPublicationDate(raw);
    return raw;
  }

  function rowHasValue(field: string): boolean {
    if (field === "contributors.author") return currentValues.authors.length > 0;
    if (field === "tags") return currentValues.tags.length > 0;
    const raw = currentScalarValue(field);
    return raw !== null && raw.trim() !== "";
  }

  function buildUndoTarget(field: string): RevertTarget | null {
    const canonical = canonicalField(field);
    const pointer = currentPointerMap.get(canonical) ?? null;
    const hadValue = rowHasValue(canonical);
    if (hadValue && pointer === null) return null;
    return { fieldName: canonical, versionId: hadValue ? pointer : null };
  }

  function openEditor(field: string): void {
    if (lockedSet.has(field) || (editingField !== null && editingField !== field)) return;
    onEditingFieldChange(field);
  }

  function closeEditor(): void {
    onEditingFieldChange(null);
  }

  function handleEditorSaved(field: string, undo: RevertTarget | null): void {
    clearFieldLocalState([field]);
    setCurrentOutcomes((prev) => {
      const next = new Map(prev);
      next.set(field, { text: "Saved", undo });
      return next;
    });
    closeEditor();
  }

  function handleToggleLock(field: string, label: string, lock: boolean): void {
    if (lock && editingField === field) return;
    const lockBusy =
      (isLockingOne && activeTargets.lockOne.includes(field)) ||
      (isUnlockingOne && activeTargets.unlockOne.includes(field));
    if (lockBusy) return;
    setLockError(null);
    if (lock) {
      addActiveTarget("lockOne", field);
      commitLockOne({
        variables: { input: { id: data.id, fieldName: field } },
        onCompleted: (response) => {
          removeActiveTarget("lockOne", field);
          const result = response.lockMetadataField;
          if (result.__typename !== "MetadataFieldLockAdded") {
            setLockError(refusalMessage(result, `Could not lock ${label}.`));
          }
        },
        onError: (error) => {
          removeActiveTarget("lockOne", field);
          setLockError(error.message || `Could not lock ${label}.`);
        },
      });
      return;
    }
    addActiveTarget("unlockOne", field);
    commitUnlockOne({
      variables: { input: { id: data.id, fieldName: field } },
      onCompleted: (response) => {
        removeActiveTarget("unlockOne", field);
        const result = response.unlockMetadataField;
        if (result.__typename !== "MetadataFieldLockRemoved") {
          setLockError(refusalMessage(result, `Could not unlock ${label}.`));
        }
      },
      onError: (error) => {
        removeActiveTarget("unlockOne", field);
        setLockError(error.message || `Could not unlock ${label}.`);
      },
    });
  }

  function invalidateManifestationRecord(): void {
    environment.commitUpdate((store) => {
      store.get(data.id)?.invalidateRecord();
    });
  }

  function handleUseCell(
    sourceId: string,
    sourceName: string,
    row: MatrixRowDef,
    proposal: SourceProposal,
  ): void {
    if (editingField !== null || lockedSet.has(row.field)) return;
    const undo = buildUndoTarget(row.field);
    const cellKey = `${sourceId}:${row.field}`;
    const listAll = listStringsFromProposal(proposal.version.newValue);
    const keptIndices = chipKeepMap.get(proposal.version.id);
    const keptItems =
      listAll !== null && keptIndices !== undefined
        ? keptIndices.flatMap((i) => {
            const value = listAll.at(i);
            return value === undefined ? [] : [value];
          })
        : listAll;

    setCellErrors((prev) => {
      const next = new Map(prev);
      next.delete(cellKey);
      return next;
    });

    if (keptItems !== null && listAll !== null && keptItems.length < listAll.length) {
      if (keptItems.length === 0) return;
      const targetId = proposal.version.id;
      addActiveTarget("partialSave", targetId);
      const patch =
        row.field === "contributors.author"
          ? { contributors: { author: keptItems } }
          : { tags: keptItems };
      commitPartialSave({
        variables: {
          input: {
            id: data.id,
            baseline: data.metadata.etag,
            patch,
          },
        },
        onCompleted: (response) => {
          removeActiveTarget("partialSave", targetId);
          const result = response.updateMetadata;
          if (result.__typename === "MetadataSaved") {
            invalidateAfterMetadataEdit(environment, [row.field], data.id, workId);
            clearFieldLocalState([row.field]);
            setChipKeepMap((prev) => {
              const next = new Map(prev);
              next.delete(proposal.version.id);
              return next;
            });
            setCurrentOutcomes((prev) => {
              const next = new Map(prev);
              next.set(row.field, { text: `Used ${sourceName}`, undo });
              return next;
            });
            return;
          }
          invalidateManifestationRecord();
          const message =
            result.__typename === "MetadataInvalid"
              ? (result.fieldErrors.find((e) => canonicalField(e.field) === row.field)?.message ??
                result.message)
              : refusalMessage(result, "Could not use value.");
          setCellErrors((prev) => {
            const next = new Map(prev);
            next.set(cellKey, message);
            return next;
          });
        },
        onError: (error) => {
          removeActiveTarget("partialSave", targetId);
          invalidateManifestationRecord();
          setCellErrors((prev) => {
            const next = new Map(prev);
            next.set(cellKey, error.message || "Could not use value.");
            return next;
          });
        },
      });
      return;
    }

    const targetId = proposal.version.id;
    addActiveTarget("acceptOne", targetId);
    commitAcceptOne({
      variables: { input: { id: data.id, versionId: proposal.version.id } },
      onCompleted: (response) => {
        removeActiveTarget("acceptOne", targetId);
        const result = response.acceptMetadataVersion;
        if (result.__typename === "MetadataVersionAccepted") {
          invalidateAfterMetadataEdit(environment, [row.field], data.id, workId);
          clearFieldLocalState([row.field]);
          setChipKeepMap((prev) => {
            const next = new Map(prev);
            next.delete(proposal.version.id);
            return next;
          });
          setCurrentOutcomes((prev) => {
            const next = new Map(prev);
            next.set(row.field, { text: `Used ${sourceName}`, undo });
            return next;
          });
          return;
        }
        invalidateManifestationRecord();
        const message =
          result.__typename === "MetadataInvalid"
            ? (result.fieldErrors.find((e) => canonicalField(e.field) === row.field)?.message ??
              result.message)
            : refusalMessage(result, "Could not use value.");
        setCellErrors((prev) => {
          const next = new Map(prev);
          next.set(cellKey, message);
          return next;
        });
      },
      onError: (error) => {
        removeActiveTarget("acceptOne", targetId);
        invalidateManifestationRecord();
        setCellErrors((prev) => {
          const next = new Map(prev);
          next.set(cellKey, error.message || "Could not use value.");
          return next;
        });
      },
    });
  }

  function handleRejectCell(sourceId: string, row: MatrixRowDef, proposal: SourceProposal): void {
    const targetId = proposal.version.id;
    addActiveTarget("rejectOne", targetId);
    setCellErrors((prev) => {
      const next = new Map(prev);
      next.delete(`${sourceId}:${row.field}`);
      return next;
    });
    commitRejectOne({
      variables: { input: { id: data.id, versionId: proposal.version.id } },
      onCompleted: (response) => {
        removeActiveTarget("rejectOne", targetId);
        if (response.rejectMetadataVersion.__typename === "MetadataVersionRejected") {
          invalidateLibraryVisits(environment, ["needsReview"]);
          setRejectedUndoIds((prev) => {
            const next = new Set(prev);
            next.add(proposal.version.id);
            return next;
          });
          return;
        }
        invalidateManifestationRecord();
        setCellErrors((prev) => {
          const next = new Map(prev);
          next.set(
            `${sourceId}:${row.field}`,
            refusalMessage(response.rejectMetadataVersion, "Could not reject value."),
          );
          return next;
        });
      },
      onError: (error) => {
        removeActiveTarget("rejectOne", targetId);
        invalidateManifestationRecord();
        setCellErrors((prev) => {
          const next = new Map(prev);
          next.set(`${sourceId}:${row.field}`, error.message || "Could not reject value.");
          return next;
        });
      },
    });
  }

  function handleReopenVersions(versionIds: readonly string[], sourceId?: string): void {
    if (versionIds.length === 0) return;
    const targetKey = sourceId ?? versionIds[0];
    addActiveTarget("reopenBatch", targetKey);
    commitReopenBatch({
      variables: { input: { id: data.id, versionIds: [...versionIds] } },
      onCompleted: (response) => {
        removeActiveTarget("reopenBatch", targetKey);
        if (response.reopenMetadataVersions.__typename === "MetadataVersionsReopened") {
          invalidateLibraryVisits(environment, ["needsReview"]);
          setRejectedUndoIds((prev) => {
            const next = new Set(prev);
            for (const vid of versionIds) next.delete(vid);
            return next;
          });
          if (sourceId !== undefined) {
            setColumnOutcomes((prev) => {
              const next = new Map(prev);
              next.delete(sourceId);
              return next;
            });
          }
          return;
        }
        invalidateManifestationRecord();
      },
      onError: () => {
        removeActiveTarget("reopenBatch", targetKey);
        invalidateManifestationRecord();
      },
    });
  }

  function handleRevertSingle(field: string, undo: RevertTarget): void {
    if (editingField !== null) return;
    addActiveTarget("revertOne", field);
    commitRevertOne({
      variables: {
        input: {
          id: data.id,
          fieldName: undo.fieldName,
          ...(undo.versionId !== null ? { versionId: undo.versionId } : {}),
        },
      },
      onCompleted: (response) => {
        removeActiveTarget("revertOne", field);
        if (response.revertMetadataField.__typename === "MetadataFieldReverted") {
          invalidateAfterMetadataEdit(environment, [field], data.id, workId);
          clearFieldLocalState([field]);
        } else {
          invalidateManifestationRecord();
          setLockError(refusalMessage(response.revertMetadataField, "Could not undo change."));
        }
      },
      onError: (error) => {
        removeActiveTarget("revertOne", field);
        invalidateManifestationRecord();
        setLockError(error.message || "Could not undo change.");
      },
    });
  }

  function handleRevertBatch(sourceId: string, targets: readonly RevertTarget[]): void {
    if (editingField !== null || targets.length === 0) return;
    addActiveTarget("revertBatch", sourceId);
    commitRevertBatch({
      variables: {
        input: {
          id: data.id,
          fields: targets.map((t) => ({
            fieldName: t.fieldName,
            ...(t.versionId !== null ? { versionId: t.versionId } : {}),
          })),
        },
      },
      onCompleted: (response) => {
        removeActiveTarget("revertBatch", sourceId);
        if (response.revertMetadataFields.__typename === "MetadataFieldsReverted") {
          invalidateAfterMetadataEdit(
            environment,
            targets.map((t) => t.fieldName),
            data.id,
            workId,
          );
          clearFieldLocalState(targets.map((t) => t.fieldName));
        } else {
          invalidateManifestationRecord();
          setColumnErrors((prev) => {
            const next = new Map(prev);
            next.set(
              sourceId,
              refusalMessage(response.revertMetadataFields, "Could not undo batch."),
            );
            return next;
          });
        }
      },
      onError: (error) => {
        removeActiveTarget("revertBatch", sourceId);
        invalidateManifestationRecord();
        setColumnErrors((prev) => {
          const next = new Map(prev);
          next.set(sourceId, error.message || "Could not undo batch.");
          return next;
        });
      },
    });
  }

  function handleUseAll(sourceId: string, items: readonly SourceProposal[]): void {
    if (editingField !== null || items.length === 0) return;
    const fields = items.map((item) => canonicalField(item.version.fieldName));
    const revertTargets: RevertTarget[] = [];
    let canUndoAll = true;
    for (const item of items) {
      const target = buildUndoTarget(canonicalField(item.version.fieldName));
      if (target === null) {
        canUndoAll = false;
        break;
      }
      revertTargets.push(target);
    }

    setColumnErrors((prev) => {
      const next = new Map(prev);
      next.delete(sourceId);
      return next;
    });
    setCellErrors((prev) => {
      const next = new Map(prev);
      for (const field of fields) next.delete(`${sourceId}:${field}`);
      return next;
    });
    addActiveTarget("acceptBatch", sourceId);

    commitAcceptBatch({
      variables: {
        input: {
          id: data.id,
          versionIds: items.map((item) => item.version.id),
        },
      },
      onCompleted: (response) => {
        removeActiveTarget("acceptBatch", sourceId);
        const result = response.acceptMetadataVersions;
        if (result.__typename === "MetadataVersionsAccepted") {
          invalidateAfterMetadataEdit(environment, fields, data.id, workId);
          clearFieldLocalState(fields);
          setColumnOutcomes((prev) => {
            const next = new Map(prev);
            next.set(sourceId, {
              kind: "used",
              count: items.length,
              revertTargets: canUndoAll ? revertTargets : undefined,
            });
            return next;
          });
          return;
        }
        invalidateManifestationRecord();
        setColumnErrors((prev) => {
          const next = new Map(prev);
          next.set(sourceId, "Nothing was used.");
          return next;
        });
        if (result.__typename === "MetadataInvalid") {
          setCellErrors((prev) => {
            const next = new Map(prev);
            for (const err of result.fieldErrors) {
              next.set(`${sourceId}:${canonicalField(err.field)}`, err.message);
            }
            return next;
          });
        } else if (result.__typename === "FieldsLocked") {
          setCellErrors((prev) => {
            const next = new Map(prev);
            for (const lockedField of result.fields) {
              next.set(`${sourceId}:${canonicalField(lockedField)}`, result.message);
            }
            return next;
          });
        }
      },
      onError: () => {
        removeActiveTarget("acceptBatch", sourceId);
        invalidateManifestationRecord();
        setColumnErrors((prev) => {
          const next = new Map(prev);
          next.set(sourceId, "Nothing was used.");
          return next;
        });
      },
    });
  }

  function handleRejectAll(sourceId: string, items: readonly SourceProposal[]): void {
    if (items.length === 0) return;
    const versionIds = items.map((item) => item.version.id);
    setColumnErrors((prev) => {
      const next = new Map(prev);
      next.delete(sourceId);
      return next;
    });
    addActiveTarget("rejectBatch", sourceId);
    commitRejectBatch({
      variables: { input: { id: data.id, versionIds } },
      onCompleted: (response) => {
        removeActiveTarget("rejectBatch", sourceId);
        if (response.rejectMetadataVersions.__typename === "MetadataVersionsRejected") {
          invalidateLibraryVisits(environment, ["needsReview"]);
          setColumnOutcomes((prev) => {
            const next = new Map(prev);
            next.set(sourceId, {
              kind: "rejected",
              count: versionIds.length,
              reopenIds: versionIds,
            });
            return next;
          });
          return;
        }
        invalidateManifestationRecord();
        setColumnErrors((prev) => {
          const next = new Map(prev);
          next.set(
            sourceId,
            refusalMessage(response.rejectMetadataVersions, "Could not reject proposals."),
          );
          return next;
        });
      },
      onError: (error) => {
        removeActiveTarget("rejectBatch", sourceId);
        invalidateManifestationRecord();
        setColumnErrors((prev) => {
          const next = new Map(prev);
          next.set(sourceId, error.message || "Could not reject proposals.");
          return next;
        });
      },
    });
  }

  function scrollToSource(index: number): void {
    const scroller = scrollerRef.current;
    const thead = theadRef.current;
    if (scroller === null || thead === null) return;
    const sourceHeaders = thead.querySelectorAll<HTMLElement>("th.metadata-src-col");
    if (index < 0 || index >= sourceHeaders.length) return;
    const target = sourceHeaders[index];
    const curHeader = thead.querySelector<HTMLElement>("th.metadata-pinc");
    const pinnedOffset = curHeader ? curHeader.getBoundingClientRect().width : 0;
    const left = Math.max(0, target.offsetLeft - pinnedOffset);
    scroller.scrollTo({ left, behavior: "smooth" });
  }

  function handleMatrixFocus(event: FocusEvent<HTMLDivElement>): void {
    const sc = scrollerRef.current;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const cell = target?.closest<HTMLTableCellElement>("td, th") ?? null;
    if (sc === null || target === null || cell === null) return;

    const pinf = sc.querySelector<HTMLElement>("thead th.metadata-pinf");
    const pinc = sc.querySelector<HTMLElement>("thead th.metadata-pinc");
    const pincWidth = (pinf?.offsetWidth ?? 0) + (pinc?.offsetWidth ?? 0);
    const headTh = sc.querySelector<HTMLElement>("thead th");
    const headBottom = headTh
      ? headTh.getBoundingClientRect().bottom
      : sc.getBoundingClientRect().top;

    if (
      !cell.classList.contains("metadata-pinf") &&
      !cell.classList.contains("metadata-pinc") &&
      cell.closest(".metadata-fieldrow") === null &&
      cell.closest(".metadata-section-row") === null
    ) {
      const er = target.getBoundingClientRect();
      const sr = sc.getBoundingClientRect();
      const leftEdge = pinc ? pinc.getBoundingClientRect().right : sr.left;
      if (er.left < leftEdge - 1 || er.right > sr.right + 1) {
        sc.scrollLeft = Math.max(0, cell.offsetLeft - pincWidth);
      }
    }

    if (cell.closest("thead") === null) {
      const er = target.getBoundingClientRect();
      if (er.top < headBottom) {
        sc.scrollTop = Math.max(0, sc.scrollTop - (headBottom - er.top + 8));
      }
    }
  }

  function renderCurrentCell(row: MatrixRowDef, isLocked: boolean): ReactNode {
    if (row.field === "cover") {
      return (
        <div>
          <div className="metadata-cover">
            {coverPath === "" ? (
              <CoverArtwork bookId={data.id} title={title} authors={[...currentValues.authors]} />
            ) : (
              <img
                src={coverPath}
                alt={`Current cover for ${title}`}
                onLoad={(event) => {
                  const { naturalWidth, naturalHeight } = event.currentTarget;
                  if (naturalWidth > 0 && naturalHeight > 0) {
                    setCoverDims({ src: coverPath, w: naturalWidth, h: naturalHeight });
                  }
                }}
                onError={() => {
                  setCoverDims(null);
                }}
              />
            )}
          </div>
          <p className="metadata-dims">{coverDimensionLabel(coverPath, coverDims)}</p>
        </div>
      );
    }

    if (editingField === row.field) {
      return (
        <Suspense fallback={<p className="text-fg-muted text-xs">Loading editor…</p>}>
          <CurrentValueEditor
            manifestationId={data.id}
            field={row.field}
            label={row.label}
            multiline={row.kind === "longtext"}
            onSaved={(undo) => {
              handleEditorSaved(row.field, undo);
            }}
            onCancel={closeEditor}
          />
        </Suspense>
      );
    }

    const currentOutcome = currentOutcomes.get(row.field);
    const undoPending = isRevertingOne && activeTargets.revertOne.includes(row.field);
    return (
      <div>
        {row.editable && !isLocked ? (
          <AriaButton
            type="button"
            aria-label={`Edit ${row.label}`}
            isDisabled={editingField !== null}
            className="metadata-cur-trigger"
            onPress={() => {
              openEditor(row.field);
            }}
          >
            {renderCurrentDisplay(row, currentScalarValue(row.field), currentValues)}
          </AriaButton>
        ) : (
          <div className="metadata-cur-readonly">
            {renderCurrentDisplay(row, currentScalarValue(row.field), currentValues)}
          </div>
        )}
        {currentOutcome !== undefined ? (
          <div className="metadata-out">
            <span>{currentOutcome.text}</span>
            {currentOutcome.undo !== null ? (
              <>
                <span aria-hidden="true">·</span>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="text-fg h-auto border-0 p-0 text-xs underline underline-offset-3"
                  isPending={undoPending}
                  isDisabled={!undoPending && editingField !== null}
                  onPress={() => {
                    if (currentOutcome.undo !== null) {
                      handleRevertSingle(row.field, currentOutcome.undo);
                    }
                  }}
                >
                  Undo
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  const totalValueCols = 1 + data.metadataSources.length;
  const tabStyle: MatrixCssVars = {
    "--val-cols": String(totalValueCols),
    ...(headHeight !== null ? { "--headh": `${String(headHeight)}px` } : {}),
  };

  let currentSection: MatrixSectionId | null = null;

  return (
    <div style={tabStyle}>
      {lockError !== null ? (
        <p role="alert" className="text-danger-text mb-2 text-xs">
          {lockError}
        </p>
      ) : null}
      <div className="metadata-matrix-wrapq" data-sources={data.metadataSources.length}>
        <div
          ref={scrollerRef}
          className="metadata-matrix-scroller"
          data-scrolled={scrolledX ? "true" : "false"}
          onFocus={handleMatrixFocus}
          onScroll={(event) => {
            const scrolled = event.currentTarget.scrollLeft > 4;
            if (scrolled !== scrolledX) setScrolledX(scrolled);
          }}
        >
          <table className="metadata-matrix-table" aria-label="Metadata comparison">
            <colgroup>
              <col className="metadata-col-field" />
              <col className="metadata-col-value" />
              {data.metadataSources.map((source) => (
                <col key={source.sourceKey} className="metadata-col-value" />
              ))}
            </colgroup>
            <thead ref={theadRef}>
              <tr>
                <th scope="col" className="metadata-pinf">
                  Field
                </th>
                <th scope="col" className="metadata-pinc">
                  <b>Current</b>
                  <span className="metadata-cur-sub">Select a value to edit it</span>
                </th>
                {sourceMaps.map(({ source }, sourceIndex) => {
                  const sourceLabel = PROPOSAL_SOURCES[source.sourceKey] ?? source.name;
                  const useAllItems = source.values.filter((v) => {
                    const canonical = canonicalField(v.version.fieldName);
                    return (
                      canonical !== "cover" &&
                      v.version.status === "PENDING" &&
                      v.comparison === "DIFFERENT" &&
                      !lockedSet.has(canonical)
                    );
                  });
                  const rejectAllItems = source.values.filter((v) => {
                    const canonical = canonicalField(v.version.fieldName);
                    return (
                      canonical !== "cover" &&
                      v.version.status === "PENDING" &&
                      (v.comparison === "DIFFERENT" || v.comparison === "LESS_PRECISE")
                    );
                  });
                  const colOutcome = columnOutcomes.get(source.sourceKey);
                  const colError = columnErrors.get(source.sourceKey);
                  const useAllPending =
                    isAcceptingBatch && activeTargets.acceptBatch.includes(source.sourceKey);
                  const rejectAllPending =
                    isRejectingBatch && activeTargets.rejectBatch.includes(source.sourceKey);
                  const undoColPending =
                    isRevertingBatch && activeTargets.revertBatch.includes(source.sourceKey);
                  const reopenColPending =
                    isReopeningBatch && activeTargets.reopenBatch.includes(source.sourceKey);
                  const hasHeaderActions =
                    colOutcome !== undefined ||
                    useAllItems.length > 0 ||
                    rejectAllItems.length > 0 ||
                    data.metadataSources.length > 1;

                  return (
                    <th key={source.sourceKey} scope="col" className="metadata-src-col">
                      <b>{sourceLabel}</b>
                      <span>{formatMatchHeader(source.matchType, source.confidenceScore)}</span>
                      {hasHeaderActions ? (
                        <div className="metadata-head-acts">
                          {colOutcome !== undefined ? (
                            <div className="metadata-out">
                              <span>
                                {colOutcome.kind === "used"
                                  ? `Used ${String(colOutcome.count)}`
                                  : `Rejected ${String(colOutcome.count)}`}
                              </span>
                              {colOutcome.kind === "used" &&
                              colOutcome.revertTargets !== undefined ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <Button
                                    type="button"
                                    variant="link"
                                    size="xs"
                                    className="text-fg h-auto border-0 p-0 text-xs underline underline-offset-3"
                                    isPending={undoColPending}
                                    isDisabled={!undoColPending && editingField !== null}
                                    onPress={() => {
                                      if (colOutcome.revertTargets !== undefined) {
                                        handleRevertBatch(
                                          source.sourceKey,
                                          colOutcome.revertTargets,
                                        );
                                      }
                                    }}
                                  >
                                    Undo
                                  </Button>
                                </>
                              ) : null}
                              {colOutcome.kind === "rejected" &&
                              colOutcome.reopenIds !== undefined ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <Button
                                    type="button"
                                    variant="link"
                                    size="xs"
                                    className="text-fg h-auto border-0 p-0 text-xs underline underline-offset-3"
                                    isPending={reopenColPending}
                                    onPress={() => {
                                      if (colOutcome.reopenIds !== undefined) {
                                        handleReopenVersions(
                                          colOutcome.reopenIds,
                                          source.sourceKey,
                                        );
                                      }
                                    }}
                                  >
                                    Undo
                                  </Button>
                                </>
                              ) : null}
                            </div>
                          ) : (
                            <>
                              {useAllItems.length > 0 ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  aria-label={`Use all ${String(useAllItems.length)} from ${sourceLabel}`}
                                  isPending={useAllPending}
                                  isDisabled={!useAllPending && editingField !== null}
                                  onPress={() => {
                                    handleUseAll(source.sourceKey, useAllItems);
                                  }}
                                >
                                  Use all {useAllItems.length}
                                </Button>
                              ) : null}
                              {rejectAllItems.length > 0 ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="metadata-full-reject"
                                    aria-label={`Reject all from ${sourceLabel}`}
                                    isPending={rejectAllPending}
                                    onPress={() => {
                                      handleRejectAll(source.sourceKey, rejectAllItems);
                                    }}
                                  >
                                    Reject all
                                  </Button>
                                  <div className="metadata-narrow-more">
                                    <DropdownMenu>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        aria-label={`More actions for ${sourceLabel}`}
                                        isPending={rejectAllPending}
                                      >
                                        <Ellipsis className="size-3.5" aria-hidden="true" />
                                      </Button>
                                      <DropdownMenuContent placement="bottom end">
                                        <DropdownMenuItem
                                          onAction={() => {
                                            handleRejectAll(source.sourceKey, rejectAllItems);
                                          }}
                                        >
                                          Reject all
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </>
                              ) : null}
                            </>
                          )}
                          {data.metadataSources.length > 1 ? (
                            <div className="metadata-colnav">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-xs"
                                aria-label="Previous source"
                                isDisabled={sourceIndex === 0}
                                onPress={() => {
                                  scrollToSource(sourceIndex - 1);
                                }}
                              >
                                <ChevronLeft className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-xs"
                                aria-label="Next source"
                                isDisabled={sourceIndex === data.metadataSources.length - 1}
                                onPress={() => {
                                  scrollToSource(sourceIndex + 1);
                                }}
                              >
                                <ChevronRight className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      {colError !== undefined ? (
                        <p role="alert" className="metadata-err">
                          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          <span>{colError}</span>
                        </p>
                      ) : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const sectionShow = row.section !== currentSection ? row.section : undefined;
                if (sectionShow !== undefined) currentSection = sectionShow;

                const isLocked = row.lockable && lockedSet.has(row.field);
                const lockBusy =
                  (isLockingOne && activeTargets.lockOne.includes(row.field)) ||
                  (isUnlockingOne && activeTargets.unlockOne.includes(row.field));
                const lockDisabled = !lockBusy && !isLocked && editingField === row.field;
                const isTarget = targetField === row.field;

                const lockControl = row.lockable ? (
                  <ToggleButton
                    className="metadata-lock-btn"
                    aria-label={isLocked ? `Locked: unlock ${row.label}` : `Lock ${row.label}`}
                    aria-busy={lockBusy}
                    isSelected={isLocked}
                    isDisabled={lockDisabled}
                    onChange={(selected) => {
                      handleToggleLock(row.field, row.label, selected);
                    }}
                  >
                    {isLocked ? (
                      <>
                        <Lock className="size-3" aria-hidden="true" />
                        Locked
                      </>
                    ) : (
                      "Lock"
                    )}
                  </ToggleButton>
                ) : null;

                return (
                  <RowGroup
                    key={row.field}
                    sectionId={sectionShow}
                    colSpan={1 + totalValueCols}
                    row={row}
                    isTarget={isTarget}
                    lockControl={lockControl}
                    currentCell={renderCurrentCell(row, isLocked)}
                    sourceCells={sourceMaps.map(({ source, byField }) => {
                      if (row.field === "cover") {
                        return (
                          <td key={source.sourceKey}>
                            <span className="metadata-none" />
                          </td>
                        );
                      }
                      const proposal = byField.get(row.field);
                      if (proposal === undefined) {
                        return (
                          <td key={source.sourceKey}>
                            <span className="metadata-none">No proposal</span>
                          </td>
                        );
                      }

                      const sourceLabel = PROPOSAL_SOURCES[source.sourceKey] ?? source.name;
                      const listAll = listStringsFromProposal(proposal.version.newValue);
                      const cellError = cellErrors.get(`${source.sourceKey}:${row.field}`);

                      if (proposal.version.status === "REJECTED") {
                        const hasRejectUndo = rejectedUndoIds.has(proposal.version.id);
                        const reopenPending =
                          isReopeningBatch &&
                          activeTargets.reopenBatch.includes(proposal.version.id);
                        return (
                          <td key={source.sourceKey}>
                            <div className="metadata-rejected">
                              {renderProposalBody(
                                row,
                                proposal.version.newValue,
                                currentComparableString(row),
                                false,
                              )}
                            </div>
                            {hasRejectUndo ? (
                              <div className="metadata-note">
                                <span>Rejected · </span>
                                <Button
                                  type="button"
                                  variant="link"
                                  size="xs"
                                  className="text-fg h-auto border-0 p-0 text-xs underline underline-offset-3"
                                  isPending={reopenPending}
                                  onPress={() => {
                                    handleReopenVersions([proposal.version.id]);
                                  }}
                                >
                                  Undo
                                </Button>
                              </div>
                            ) : (
                              <p className="metadata-note metadata-note-why">Rejected</p>
                            )}
                          </td>
                        );
                      }

                      if (proposal.comparison === "SAME") {
                        return (
                          <td key={source.sourceKey}>
                            <div className="metadata-match flex items-start gap-1">
                              <Check
                                className="metadata-check mt-0.5 size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                {renderProposalBody(
                                  row,
                                  proposal.version.newValue,
                                  currentComparableString(row),
                                  false,
                                )}
                              </div>
                            </div>
                          </td>
                        );
                      }

                      const keptIndices =
                        listAll === null
                          ? null
                          : (chipKeepMap.get(proposal.version.id) ??
                            listAll.map((_, index) => index));
                      const keptChips =
                        listAll !== null && keptIndices !== null
                          ? keptIndices.flatMap((index) => {
                              const text = listAll.at(index);
                              return text === undefined ? [] : [{ index, text }];
                            })
                          : null;

                      const isList = keptChips !== null;
                      const isUsing =
                        (isAcceptingOne && activeTargets.acceptOne.includes(proposal.version.id)) ||
                        (isPartialSaving &&
                          activeTargets.partialSave.includes(proposal.version.id));
                      const isRejecting =
                        isRejectingOne && activeTargets.rejectOne.includes(proposal.version.id);
                      const useDisabled =
                        !isUsing &&
                        (editingField !== null || isLocked || (isList && keptChips.length === 0));

                      return (
                        <td key={source.sourceKey}>
                          <div>
                            {keptChips !== null ? (
                              <div className="metadata-chips">
                                {keptChips.map((chip) => (
                                  <span
                                    key={`${String(chip.index)}:${chip.text}`}
                                    className="metadata-chip"
                                    data-removable="true"
                                  >
                                    <span>{chip.text}</span>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className="h-4 w-4 rounded-full p-0 text-xs"
                                      aria-label={`Remove ${chip.text}`}
                                      onPress={() => {
                                        setChipKeepMap((prev) => {
                                          const next = new Map(prev);
                                          const filtered = keptChips
                                            .filter((item) => item.index !== chip.index)
                                            .map((item) => item.index);
                                          next.set(proposal.version.id, filtered);
                                          return next;
                                        });
                                      }}
                                    >
                                      ×
                                    </Button>
                                  </span>
                                ))}
                                {keptChips.length === 0 ? (
                                  <Button
                                    type="button"
                                    variant="link"
                                    size="xs"
                                    className="h-auto border-0 p-0 text-xs underline"
                                    onPress={() => {
                                      setChipKeepMap((prev) => {
                                        const next = new Map(prev);
                                        next.delete(proposal.version.id);
                                        return next;
                                      });
                                    }}
                                  >
                                    Restore chips
                                  </Button>
                                ) : null}
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-baseline">
                                {renderProposalBody(
                                  row,
                                  proposal.version.newValue,
                                  currentComparableString(row),
                                  highlightChanges && proposal.comparison === "DIFFERENT",
                                )}
                                {proposal.comparison === "LESS_PRECISE" ? (
                                  <span className="metadata-flag">Less precise</span>
                                ) : null}
                              </div>
                            )}
                          </div>

                          <div className="metadata-ctl">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={
                                isList
                                  ? `Use ${String(keptChips.length)} ${row.label} from ${sourceLabel}`
                                  : `Use ${row.label} from ${sourceLabel}`
                              }
                              isPending={isUsing}
                              isDisabled={useDisabled}
                              onPress={() => {
                                handleUseCell(source.sourceKey, sourceLabel, row, proposal);
                              }}
                            >
                              {isList ? `Use ${String(keptChips.length)}` : "Use"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Reject ${row.label} from ${sourceLabel}`}
                              isPending={isRejecting}
                              onPress={() => {
                                handleRejectCell(source.sourceKey, row, proposal);
                              }}
                            >
                              Reject
                            </Button>
                          </div>

                          {isLocked ? (
                            <p className="metadata-note">Unlock {row.label} to use this value</p>
                          ) : null}

                          {cellError !== undefined ? (
                            <p role="alert" className="metadata-err">
                              <TriangleAlert
                                className="mt-0.5 size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                {cellError}
                                {row.field === "tags" ? " Remove subjects to use the rest." : ""}
                              </span>
                            </p>
                          ) : null}
                        </td>
                      );
                    })}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="metadata-edgefade" aria-hidden="true" />
      </div>
    </div>
  );
}

function renderCurrentDisplay(
  row: MatrixRowDef,
  scalar: string | null,
  lists: { authors: readonly string[]; tags: readonly string[] },
): ReactNode {
  if (row.field === "contributors.author") {
    return lists.authors.length > 0 ? (
      <span>{lists.authors.join(", ")}</span>
    ) : (
      <span className="metadata-none">Add authors</span>
    );
  }
  if (row.field === "tags") {
    return lists.tags.length > 0 ? (
      <div className="metadata-chips">
        {lists.tags.map((tag) => (
          <span key={tag} className="metadata-chip">
            {tag}
          </span>
        ))}
      </div>
    ) : (
      <span className="metadata-none">Add subjects</span>
    );
  }
  if (scalar === null || scalar.trim() === "") {
    return (
      <span className="metadata-none">
        {row.editable ? `Add ${row.label.toLowerCase()}` : "Empty"}
      </span>
    );
  }
  if (row.kind === "longtext") {
    return <p className="metadata-long">{scalar}</p>;
  }
  if (row.kind === "language") {
    return <LanguageDisplay tag={scalar} />;
  }
  if (row.kind === "date") {
    return <span>{formatPublicationDate(scalar)}</span>;
  }
  if (row.kind === "mono") {
    return <span className="metadata-mono">{scalar}</span>;
  }
  return <span>{scalar}</span>;
}

function renderProposalBody(
  row: MatrixRowDef,
  value: ProposalValue,
  currentComparable: string,
  highlightDiff: boolean,
): ReactNode {
  const list = listStringsFromProposal(value);
  if (list !== null) {
    return (
      <div className="metadata-chips">
        {list.map((term, index) => (
          <span key={`${String(index)}:${term}`} className="metadata-chip">
            {term}
          </span>
        ))}
      </div>
    );
  }

  const text = scalarTextFromProposal(row.kind, value);
  if (text === null) return <span className="metadata-none">Unsupported value</span>;

  const content = highlightDiff ? renderDiffText(currentComparable, text) : text;

  if (row.kind === "longtext") {
    return <LongTextBlock key={text}>{content}</LongTextBlock>;
  }
  if (row.kind === "language") {
    if (highlightDiff) {
      const displayName = languageDisplayName(text);
      const formatted =
        displayName !== null && displayName.toLowerCase() !== text.toLowerCase()
          ? `${displayName} ${text}`
          : text;
      const curTag = currentComparable;
      const curName = curTag ? languageDisplayName(curTag) : null;
      const curFormatted =
        curName !== null && curName.toLowerCase() !== curTag.toLowerCase()
          ? `${curName} ${curTag}`
          : curTag;
      return <LanguageDisplay tag={text} highlighted={renderDiffText(curFormatted, formatted)} />;
    }
    return <LanguageDisplay tag={text} />;
  }
  if (row.kind === "mono") {
    return <span className="metadata-mono">{content}</span>;
  }
  return <span>{content}</span>;
}

function RowGroup({
  sectionId,
  colSpan,
  row,
  isTarget,
  lockControl,
  currentCell,
  sourceCells,
}: Readonly<{
  sectionId: MatrixSectionId | undefined;
  colSpan: number;
  row: MatrixRowDef;
  isTarget: boolean;
  lockControl: ReactNode;
  currentCell: ReactNode;
  sourceCells: readonly ReactNode[];
}>): ReactElement {
  return (
    <>
      {sectionId !== undefined ? (
        <tr id={`section-${sectionId}`} className="metadata-section-row">
          <th colSpan={colSpan} scope="colgroup">
            <span>{MATRIX_SECTION_HEADINGS[sectionId]}</span>
          </th>
        </tr>
      ) : null}
      <tr className="metadata-fieldrow">
        <th colSpan={colSpan} scope="row">
          <div>
            <span className="metadata-fname">{row.label}</span>
            {lockControl}
          </div>
        </th>
      </tr>
      <tr
        id={`field-${row.field}`}
        className="metadata-row"
        data-target={isTarget ? "true" : "false"}
      >
        <th scope="row" className="metadata-pinf metadata-fcell">
          <div className="metadata-fname">{row.label}</div>
          {lockControl}
        </th>
        <td className="metadata-pinc">{currentCell}</td>
        {sourceCells}
      </tr>
    </>
  );
}
