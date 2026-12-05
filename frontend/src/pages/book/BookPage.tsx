/** Book detail renders its preloaded Relay reference and complete visible relations. */
import {
  graphql,
  useFragment,
  useMutation,
  usePaginationFragment,
  useLazyLoadQuery,
  usePreloadedQuery,
  useQueryLoader,
  useRelayEnvironment,
  useSubscribeToInvalidationState,
  type PreloadedQuery,
} from "react-relay";
import type { BookPageQuery } from "@/lib/relay/__generated__/BookPageQuery.graphql";
import type { BookPage_book$key } from "@/lib/relay/__generated__/BookPage_book.graphql";
import type { BookPageCoverPreviewQuery } from "@/lib/relay/__generated__/BookPageCoverPreviewQuery.graphql";
import type { BookPage_cover$key } from "@/lib/relay/__generated__/BookPage_cover.graphql";
import type { BookPage_overview$key } from "@/lib/relay/__generated__/BookPage_overview.graphql";
import type { BookPage_authors$key } from "@/lib/relay/__generated__/BookPage_authors.graphql";
import type { BookPageAuthorsPaginationQuery } from "@/lib/relay/__generated__/BookPageAuthorsPaginationQuery.graphql";
import type { BookPage_tags$key } from "@/lib/relay/__generated__/BookPage_tags.graphql";
import type { BookPageTagsPaginationQuery } from "@/lib/relay/__generated__/BookPageTagsPaginationQuery.graphql";
import versionsTabQuery, {
  type VersionsTabQuery,
} from "@/lib/relay/__generated__/VersionsTabQuery.graphql";
import {
  Suspense,
  useEffect,
  useId,
  useState,
  useTransition,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type ReactElement,
} from "react";
import { ErrorBoundary } from "react-error-boundary";
import { SelectionIndicator, ToggleButton, ToggleButtonGroup } from "react-aria-components";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  CircleAlert,
  Download,
  Ellipsis,
  Star,
} from "lucide-react";
import { Link, useLoaderData, useSearchParams } from "react-router";

import { CoverArtwork } from "@/components/CoverArtwork";
import { NotFound } from "@/components/RootErrorBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
} from "@/components/ui/dropdown-menu";
import { Checkbox, CheckboxGroup } from "@/components/ui/checkbox";
import { Popover, PopoverContent } from "@/components/ui/popover";
import type { BookPage_membership$key } from "@/lib/relay/__generated__/BookPage_membership.graphql";
import type { BookPageMembershipPaginationQuery } from "@/lib/relay/__generated__/BookPageMembershipPaginationQuery.graphql";
import { ConnectionHandler, type RecordSourceSelectorProxy } from "relay-runtime";
import type { BookPageAddShelfMutation } from "@/lib/relay/__generated__/BookPageAddShelfMutation.graphql";
import type { BookPageRemoveShelfMutation } from "@/lib/relay/__generated__/BookPageRemoveShelfMutation.graphql";
import type { BookPageShelvesQuery } from "@/lib/relay/__generated__/BookPageShelvesQuery.graphql";
import type { ShelvesListPagePaginationQuery } from "@/lib/relay/__generated__/ShelvesListPagePaginationQuery.graphql";
import shelvesFragment, {
  type ShelvesListPage_shelves$key,
} from "@/lib/relay/__generated__/ShelvesListPage_shelves.graphql";
import shelfFragment, {
  type ShelvesListPage_shelf$key,
} from "@/lib/relay/__generated__/ShelvesListPage_shelf.graphql";
import { editingFailureAction } from "@/api/graphql";
import { invalidateLibraryVisits } from "@/lib/relay/library-visit";
import { cn } from "@/lib/utils";
import type {
  BookPageReadingMutation,
  ReadingPatch,
  UpdateReadingStateInput,
} from "@/lib/relay/__generated__/BookPageReadingMutation.graphql";
import type {
  BookPage_reading$data,
  BookPage_reading$key,
} from "@/lib/relay/__generated__/BookPage_reading.graphql";
import type { BookPage_readingUpdatable$key } from "@/lib/relay/__generated__/BookPage_readingUpdatable.graphql";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabPanel, TabList, Tab } from "@/components/ui/tabs";

import { VersionsTab } from "./VersionsTab";
import { EditMetadataDialog, type EditableField } from "./EditMetadataDialog";
import editMetadataDialogQuery, {
  type EditMetadataDialogQuery,
} from "@/lib/relay/__generated__/EditMetadataDialogQuery.graphql";
import { BookTabSchema, type BookRouteData, type loader } from "@/routes/book";

const bookPageQuery = graphql`
  query BookPageQuery($id: ID!) @throwOnFieldError {
    manifestation(id: $id) {
      id
      ...BookPage_book
    }
  }
`;

const coverPreviewQuery = graphql`
  query BookPageCoverPreviewQuery($id: ID!) {
    manifestation(id: $id) @catch(to: NULL) {
      coverUrl
    }
  }
`;

const bookFragment = graphql`
  fragment BookPage_book on Manifestation @throwOnFieldError {
    id
    work {
      id
      title
      subtitle
      ...BookPage_authors
      selectedSeries {
        node {
          id
          name
        }
        position
      }
    }
    ...BookPage_overview
    ...BookPage_cover
    ...BookPage_reading
    ...VersionsTab_book
    lockedFields
    versions {
      __id
      pendingCount
    }
  }
`;

const coverFragment = graphql`
  fragment BookPage_cover on Manifestation @throwOnFieldError {
    id
    coverUrl
  }
`;

const overviewFragment = graphql`
  fragment BookPage_overview on Manifestation @throwOnFieldError {
    fileFormat
    publisher
    publicationDate
    pages
    work {
      description
      language
    }
    ...BookPage_tags
  }
`;

const readingFragment = graphql`
  fragment BookPage_reading on Manifestation @throwOnFieldError {
    id
    readingState {
      etag
      status
      rating
      progressPct
      startedAt
      lastReadAt
      finishedAt
    }
    ...BookPage_readingUpdatable
  }
`;

const readingUpdatableFragment = graphql`
  fragment BookPage_readingUpdatable on Manifestation @updatable {
    readingState {
      status
      rating
    }
  }
`;

const readingMutation = graphql`
  mutation BookPageReadingMutation($input: UpdateReadingStateInput!) {
    updateReadingState(input: $input) {
      __typename
      ... on ReadingStateUpdated {
        manifestation {
          ...BookPage_reading
          ...LibraryTable_cell
          ...BookCard_book
          ...useCellEdit_batchRows
        }
      }
      ... on StaleBaseline {
        message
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

const bookShelvesQuery = graphql`
  query BookPageShelvesQuery($id: ID!) @throwOnFieldError {
    manifestation(id: $id) {
      ...BookPage_membership
    }
    ...ShelvesListPage_shelves
  }
`;

const shelfMembership = graphql`
  fragment BookPage_membership on Manifestation
  @throwOnFieldError
  @argumentDefinitions(count: { type: "Int", defaultValue: 50 }, cursor: { type: "String" })
  @refetchable(queryName: "BookPageMembershipPaginationQuery", preferFetchable: true) {
    id
    manualShelves(first: $count, after: $cursor) @connection(key: "BookPage_manualShelves") {
      edges {
        node {
          id
          ...ShelvesListPage_shelf
        }
      }
    }
  }
`;

const addShelf = graphql`
  mutation BookPageAddShelfMutation($input: AddShelfItemInput!, $connections: [ID!]!) {
    addShelfItem(input: $input) {
      __typename
      ... on ShelfItemAdded {
        shelf @appendNode(connections: $connections, edgeTypeName: "ShelfEdge") {
          ...ShelvesListPage_shelf
        }
      }
    }
  }
`;

const removeShelf = graphql`
  mutation BookPageRemoveShelfMutation($input: RemoveShelfItemInput!, $connections: [ID!]!) {
    removeShelfItem(input: $input) {
      __typename
      ... on ShelfItemRemoved {
        shelf {
          id @deleteEdge(connections: $connections)
          ...ShelvesListPage_shelf
        }
      }
    }
  }
`;

const bookAuthors = graphql`
  fragment BookPage_authors on Work
  @throwOnFieldError
  @argumentDefinitions(count: { type: "Int", defaultValue: 20 }, cursor: { type: "String" })
  @refetchable(queryName: "BookPageAuthorsPaginationQuery", preferFetchable: true) {
    id
    detailAuthors: authors(first: $count, after: $cursor)
      @connection(key: "BookPage_detailAuthors") {
      edges {
        node {
          id
          name
        }
      }
    }
  }
`;

const bookTags = graphql`
  fragment BookPage_tags on Manifestation
  @throwOnFieldError
  @argumentDefinitions(count: { type: "Int", defaultValue: 20 }, cursor: { type: "String" })
  @refetchable(queryName: "BookPageTagsPaginationQuery", preferFetchable: true) {
    id
    tags(first: $count, after: $cursor) @connection(key: "BookPage_tags") {
      edges {
        node {
          id
          name
        }
      }
    }
  }
`;

const PAGE_FRAME =
  "mx-auto max-w-[1248px] px-[clamp(16px,2.4vw,32px)] pt-[clamp(16px,2.4vw,32px)] pb-[clamp(56px,7vw,96px)]";
const TOP_ROW = "mb-[clamp(20px,3vw,38px)]";
const STUDY_GRID =
  "grid min-w-0 items-start gap-[clamp(22px,3.2vw,44px)] min-[560px]:grid-cols-[minmax(140px,184px)_minmax(0,1fr)] min-[560px]:gap-6 min-[860px]:grid-cols-[minmax(212px,244px)_minmax(0,1fr)] min-[860px]:gap-[clamp(26px,2.8vw,38px)]";
const COVER_COLUMN =
  "flex flex-col items-center gap-3 min-[560px]:items-start min-[860px]:sticky min-[860px]:top-[84px]";
const COVER_BOX =
  "relative flex aspect-[2/3] w-full max-w-[172px] items-center justify-center overflow-hidden rounded-[10px] min-[560px]:max-w-[184px] min-[860px]:max-w-[244px]";

const EDITABLE_FIELDS = [
  { name: "title", label: "Title" },
  { name: "subtitle", label: "Subtitle" },
  { name: "description", label: "Description" },
  { name: "publisher", label: "Publisher" },
  { name: "language", label: "Language" },
  { name: "pub_date", label: "Publication date" },
  { name: "isbn_13", label: "ISBN-13" },
  { name: "isbn_10", label: "ISBN-10" },
] satisfies readonly EditableField[];

export function BookPage(): ReactElement | null {
  const prepared = useLoaderData<typeof loader>();
  return prepared === null ? null : (
    <BookVisit key={prepared.book.variables.id} prepared={prepared} />
  );
}

function BookVisit({ prepared }: Readonly<{ prepared: BookRouteData }>): ReactElement | null {
  const [reference, load] = useQueryLoader<BookPageQuery>(bookPageQuery, prepared.book);
  if (reference == null) return null;
  return (
    <Suspense fallback={<BookSkeleton id={prepared.book.variables.id} />}>
      <BookContent
        reference={reference}
        prepared={prepared}
        reload={(id) => {
          load({ id }, { fetchPolicy: "network-only" });
        }}
      />
    </Suspense>
  );
}

function BookContent({
  reference,
  prepared,
  reload,
}: Readonly<{
  reference: PreloadedQuery<BookPageQuery>;
  prepared: BookRouteData;
  reload: (id: string) => void;
}>): ReactElement {
  const query = usePreloadedQuery<BookPageQuery>(bookPageQuery, reference);
  if (query.manifestation == null) return <NotFound />;
  return <BookInformation book={query.manifestation} prepared={prepared} reload={reload} />;
}

function BookInformation({
  book,
  prepared,
  reload,
}: Readonly<{
  book: BookPage_book$key;
  prepared: BookRouteData;
  reload: (id: string) => void;
}>): ReactElement {
  const { isChild, versions: initialVersions, shelves: initialShelves } = prepared;
  const data = useFragment(bookFragment, book);
  const {
    data: authorData,
    hasNext: hasAuthors,
    isLoadingNext: loadingAuthors,
    loadNext: loadAuthors,
  } = usePaginationFragment<BookPageAuthorsPaginationQuery, BookPage_authors$key>(
    bookAuthors,
    data.work,
  );
  const [pageError, setPageError] = useState<Error | null>(null);
  const [, startTransition] = useTransition();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = BookTabSchema.parse(searchParams.get("tab") ?? undefined);
  const [versions, loadVersions] = useQueryLoader<VersionsTabQuery>(
    versionsTabQuery,
    initialVersions,
  );
  const [shelves, loadShelves] = useQueryLoader<BookPageShelvesQuery>(
    bookShelvesQuery,
    initialShelves,
  );
  const reloadShelves = (): void => {
    loadShelves({ id: data.id }, { fetchPolicy: "network-only" });
  };
  const [editOpen, setEditOpen] = useState(false);
  const [draftRetained, setDraftRetained] = useState(false);
  const [form, loadForm, disposeForm] =
    useQueryLoader<EditMetadataDialogQuery>(editMetadataDialogQuery);
  function openEdit(): void {
    if (form == null) loadForm({ id: data.id }, { fetchPolicy: "network-only" });
    setEditOpen(true);
  }
  function discardEdit(): void {
    setEditOpen(false);
    setDraftRetained(false);
    disposeForm();
  }
  useSubscribeToInvalidationState(
    [data.id, data.work?.id, data.versions.__id].filter((id) => id !== undefined),
    () => {
      startTransition(() => {
        reload(data.id);
      });
    },
  );
  useEffect(() => {
    if (hasAuthors && !loadingAuthors) loadAuthors(20, { onComplete: setPageError });
  }, [hasAuthors, loadingAuthors, loadAuthors]);
  if (pageError !== null) throw pageError;
  if (data.work == null) throw new Error("Book not found.");
  const { title, subtitle, selectedSeries: series } = data.work;
  const authors = authorData?.detailAuthors.edges.map(({ node }) => node.name) ?? [];
  const seriesLabel =
    series?.position != null
      ? `${series.node.name} · Book ${String(series.position)}`
      : series?.node.name;
  const pendingVersions = data.versions.pendingCount;
  const libraryLink = (
    <Link
      to="/library"
      className="text-fg-muted hover:text-fg hover:bg-surface inline-flex h-[34px] items-center gap-2 rounded-sm px-2 text-sm font-medium"
    >
      <ArrowLeft aria-hidden="true" className="size-4" /> Library
    </Link>
  );
  const overview = (
    <article className={STUDY_GRID}>
      <DetailCover book={data} reading={data} title={title} authors={authors} />
      <div className="@container/book-study min-w-0 max-w-[904px]">
        <header>
          <h1
            className={cn(
              "font-book text-fg font-medium tracking-[0.01em] [font-variant-caps:small-caps] [font-synthesis-small-caps:none] text-balance wrap-break-word hyphens-auto",
              title.length > 50
                ? "text-[clamp(1.4rem,1.05rem+1.5vw,2.35rem)]"
                : "text-[clamp(1.6rem,1.15rem+1.8vw,2.75rem)]",
              "leading-[1.12]",
            )}
          >
            {title}
          </h1>
          {subtitle ? (
            <p className="font-book text-fg-muted mt-2.5 max-w-[58ch] text-[clamp(1rem,0.92rem+0.35vw,1.1875rem)] leading-[1.42] text-balance wrap-break-word">
              {subtitle}
            </p>
          ) : null}
          <div className="mt-3.5 flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
            {authors.length > 0 ? (
              <p className="text-fg text-[1.03125rem] font-medium text-balance wrap-break-word">
                {authors.join(", ")}
              </p>
            ) : null}
            {series != null && seriesLabel !== undefined ? (
              <SeriesLink id={series.node.id} label={seriesLabel} />
            ) : null}
          </div>
        </header>
        <ReaderStrip
          book={data}
          reload={() => {
            reload(data.id);
          }}
          shelves={isChild ? undefined : shelves}
          onReloadShelves={reloadShelves}
        />
        <OverviewTab book={data} shelves={shelves} onEdit={isChild ? undefined : openEdit} />
      </div>
    </article>
  );

  return (
    <div data-slot="book-page" className={PAGE_FRAME}>
      {isChild ? (
        <>
          <div className={TOP_ROW}>{libraryLink}</div>
          {overview}
        </>
      ) : (
        <Tabs
          selectedKey={tab}
          onSelectionChange={(key) => {
            const next = BookTabSchema.parse(key);
            if (next === "versions" && versions == null) loadVersions({ id: data.id });
            if (next === "overview" && shelves == null) loadShelves({ id: data.id });
            setSearchParams(
              (current) => {
                const params = new URLSearchParams(current);
                if (next === "overview") params.delete("tab");
                else params.set("tab", next);
                return params;
              },
              { replace: true },
            );
          }}
          className="gap-0"
        >
          <div className={cn(TOP_ROW, "flex flex-wrap items-center justify-between gap-3")}>
            {libraryLink}
            <TabList aria-label="Book views" className="bg-canvas-2 gap-0.5">
              <Tab id="overview">Overview</Tab>
              <Tab id="versions">
                Metadata
                {pendingVersions > 0 ? (
                  <Badge className="bg-accent text-fg-on-accent size-5 rounded-full px-0 text-[11px] font-bold">
                    {pendingVersions}
                  </Badge>
                ) : null}
              </Tab>
            </TabList>
          </div>
          <TabPanel id="overview">{overview}</TabPanel>
          <TabPanel id="versions">
            <VersionsTab
              book={data}
              authors={authors}
              reference={versions ?? null}
              onEdit={openEdit}
              draftRetained={draftRetained}
            />
          </TabPanel>
        </Tabs>
      )}
      {!isChild && form != null ? (
        <EditMetadataDialog
          queryRef={form}
          load={(fetchPolicy) => {
            loadForm({ id: data.id }, { fetchPolicy });
          }}
          open={editOpen}
          onOpenChange={(open) => {
            setEditOpen(open);
            if (!open && !draftRetained) disposeForm();
          }}
          onDiscard={discardEdit}
          onDraftChange={setDraftRetained}
          lockedFields={data.lockedFields}
          title={title}
          fields={EDITABLE_FIELDS}
        />
      ) : null}
    </div>
  );
}

function SeriesLink({ id, label }: Readonly<{ id: string; label: string }>): ReactElement {
  const tail = label.lastIndexOf(" ") + 1;
  return (
    <Link
      to={`/series/${id}`}
      className="text-accent-text min-w-0 rounded-sm text-[0.9375rem] font-medium text-balance wrap-break-word hover:underline"
    >
      {label.slice(0, tail)}
      <span className="whitespace-nowrap">
        {label.slice(tail)}
        <ArrowUpRight aria-hidden="true" className="ml-1 inline size-3" />
      </span>
    </Link>
  );
}

function DetailCover({
  book,
  reading,
  title,
  authors,
}: Readonly<{
  book: BookPage_cover$key;
  reading: BookPage_reading$key;
  title: string;
  authors: string[];
}>): ReactElement {
  const { id, coverUrl: thumbnailUrl } = useFragment(coverFragment, book);
  const coverUrl = thumbnailUrl.replace(/\/thumb$/, "");
  const { readingState } = useFragment(readingFragment, reading);
  const [loaded, setLoaded] = useState<{ src: string; width: number; height: number }>();
  const unavailable = coverUrl === "" || (loaded?.src === coverUrl && loaded.width === 0);
  const natural = loaded?.src === coverUrl ? loaded : undefined;
  const matted =
    !unavailable &&
    natural !== undefined &&
    (natural.width < 280 || Math.abs(natural.width / natural.height - 2 / 3) > 0.015);
  const finished = readingState.progressPct === 100;

  return (
    <aside aria-label="Book cover" className={COVER_COLUMN}>
      <div
        data-slot="book-cover"
        data-matted={matted || undefined}
        className={cn(
          COVER_BOX,
          matted
            ? "bg-canvas-2 border-hairline border p-3.5 shadow-(--book-track-inset)"
            : "shadow-(--book-cover-shadow)",
        )}
      >
        {unavailable ? (
          <CoverArtwork bookId={id} title={title} authors={authors} />
        ) : (
          <img
            src={coverUrl}
            alt={`Cover of ${title}`}
            decoding="async"
            onLoad={({ currentTarget }) => {
              setLoaded({
                src: coverUrl,
                width: currentTarget.naturalWidth,
                height: currentTarget.naturalHeight,
              });
            }}
            onError={() => {
              setLoaded({ src: coverUrl, width: 0, height: 0 });
            }}
            style={
              natural === undefined
                ? {
                    backgroundImage: `url(${JSON.stringify(thumbnailUrl)})`,
                    backgroundSize: "cover",
                  }
                : undefined
            }
            className={cn(
              "relative block max-h-full max-w-full object-contain",
              matted ? "rounded-sm shadow-(--book-cover-print-shadow)" : "size-full",
            )}
          />
        )}
        {finished ? (
          <div aria-hidden="true" className="bg-accent absolute inset-x-0 bottom-0 h-[3px]" />
        ) : null}
      </div>
      {finished && readingState.status !== "FINISHED" ? (
        <p className="text-fg-muted text-xs">Finished previously</p>
      ) : null}
    </aside>
  );
}

const PRIMARY_STATUSES = [
  ["WANT_TO_READ", "Want to read"],
  ["READING", "Reading"],
  ["FINISHED", "Finished"],
] as const;
const SECONDARY_STATUSES = [
  ["ON_HOLD", "On hold"],
  ["ABANDONED", "Abandoned"],
] as const;
const STATUSES = [...PRIMARY_STATUSES, ...SECONDARY_STATUSES] as const;
const STARS = [1, 2, 3, 4, 5] as const;

type ReaderFeedback<Retry> = { message: string } & (
  | { state: "saving" | "saved" }
  | { state: "error"; retry?: Retry }
);

type ShelfChange = { shelfId: string; name: string; checked: boolean };

const SAVED_VISIBLE_MS = 2500;

function useReaderFeedback<Retry>() {
  const [feedback, setFeedback] = useState<ReaderFeedback<Retry> | null>(null);
  useEffect(() => {
    if (feedback?.state !== "saved") return;
    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, SAVED_VISIBLE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [feedback]);
  return [feedback, setFeedback] as const;
}

const SWEEP_STEP_MS = 35;

function sweepStep(star: number, filled: boolean): number {
  return filled ? star - 1 : STARS.length - star;
}

function statusName(status: BookPage_reading$data["readingState"]["status"]): string {
  return STATUSES.find(([value]) => value === status)?.[1] ?? "No status";
}

function ReaderStrip({
  book,
  reload,
  shelves,
  onReloadShelves,
}: Readonly<{
  book: BookPage_reading$key;
  reload: () => void;
  shelves?: PreloadedQuery<BookPageShelvesQuery> | null;
  onReloadShelves: () => void;
}>): ReactElement {
  const reading = useFragment(readingFragment, book);
  const { id, readingState } = reading;
  const { etag, status, rating } = readingState;
  const reasonId = useId();
  const stripRef = useRef<HTMLElement>(null);
  const environment = useRelayEnvironment();
  const [commit, pending] = useMutation<BookPageReadingMutation>(readingMutation);
  const [feedback, setFeedback] = useReaderFeedback<UpdateReadingStateInput>();
  const [shelfFeedback, setShelfFeedback] = useReaderFeedback<ShelfChange>();
  const [commitAdd, adding] = useMutation<BookPageAddShelfMutation>(addShelf);
  const [commitRemove, removing] = useMutation<BookPageRemoveShelfMutation>(removeShelf);
  const [, startTransition] = useTransition();
  const [previewRating, setPreviewRating] = useState<number | null>(null);
  const secondary = SECONDARY_STATUSES.find(([value]) => value === status);
  const label = statusName(status);
  const reporting = feedback !== null || shelfFeedback !== null;

  function save(input: UpdateReadingStateInput): void {
    if (pending) return;
    const { status: nextStatus, rating: nextRating } = input.patch;
    let field = "cleared rating";
    if (nextStatus !== undefined)
      field = `reading status (${statusName(nextStatus).toLowerCase()})`;
    else if (nextRating != null) field = `${String(nextRating)}-star rating`;
    setFeedback({ state: "saving", message: `Saving ${field}…` });
    commit({
      variables: { input },
      optimisticUpdater: (store) => {
        const { updatableData } = store.readUpdatableFragment<BookPage_readingUpdatable$key>(
          readingUpdatableFragment,
          reading,
        );
        if (nextStatus !== undefined) updatableData.readingState.status = nextStatus;
        if (nextRating !== undefined) updatableData.readingState.rating = nextRating;
      },
      onCompleted: ({ updateReadingState: result }) => {
        if (result.__typename === "ReadingStateUpdated") {
          invalidateLibraryVisits(environment, [
            input.patch.status === undefined ? "rating" : "status",
          ]);
          setFeedback({ state: "saved", message: `Saved ${field}.` });
        } else if (result.__typename === "StaleBaseline") {
          invalidateLibraryVisits(environment, [], { reloadId: id });
          startTransition(reload);
          setFeedback({ state: "error", message: result.message });
        } else {
          setFeedback({
            message: "message" in result ? result.message : `Couldn't save ${field}.`,
            state: "error",
          });
        }
      },
      onError: (error) => {
        const recovery = editingFailureAction(error);
        if (recovery === "reload") startTransition(reload);
        setFeedback({
          message: `Couldn't save ${field}. Check your connection and try again.`,
          state: "error",
          retry: recovery === "retry" ? input : undefined,
        });
      },
    });
  }

  function changeShelf(change: ShelfChange): void {
    if (adding || removing) return;
    const { shelfId, name, checked } = change;
    const input = { shelfId, manifestationId: id };
    const connections = [ConnectionHandler.getConnectionID(id, "BookPage_manualShelves")];
    setShelfFeedback({
      state: "saving",
      message: checked ? `Adding to ${name}…` : `Removing from ${name}…`,
    });

    function succeed(): void {
      invalidateLibraryVisits(environment, ["shelfFacets"], { shelfId });
      environment.commitUpdate((store) => {
        store.get(shelfId)?.invalidateRecord();
      });
      setShelfFeedback({
        state: "saved",
        message: checked ? `Added to ${name}.` : `Removed from ${name}.`,
      });
    }

    function fail(error?: Error): void {
      const retry = error !== undefined && editingFailureAction(error) === "retry";
      setShelfFeedback({
        message: `${checked ? `Couldn't add to ${name}.` : `Couldn't remove from ${name}.`} Check your connection and try again.`,
        state: "error",
        retry: retry ? change : undefined,
      });
      startTransition(onReloadShelves);
    }

    function optimisticUpdater(store: RecordSourceSelectorProxy): void {
      const book = store.get(id);
      const connection =
        book == null ? undefined : ConnectionHandler.getConnection(book, "BookPage_manualShelves");
      if (connection == null) return;
      if (!checked) {
        ConnectionHandler.deleteNode(connection, shelfId);
        return;
      }
      const shelf = store.get(shelfId);
      if (shelf == null) return;
      const edge = ConnectionHandler.createEdge(store, connection, shelf, "ShelfEdge");
      ConnectionHandler.insertEdgeAfter(connection, edge);
    }

    if (checked) {
      commitAdd({
        variables: { input, connections },
        optimisticUpdater,
        onCompleted: ({ addShelfItem }) => {
          if (addShelfItem.__typename === "ShelfItemAdded") succeed();
          else fail();
        },
        onError: fail,
      });
    } else {
      commitRemove({
        variables: { input, connections },
        optimisticUpdater,
        onCompleted: ({ removeShelfItem }) => {
          if (removeShelfItem.__typename === "ShelfItemRemoved") succeed();
          else fail();
        },
        onError: fail,
      });
    }
  }

  function setStatus(value: Exclude<ReadingPatch["status"], undefined>): void {
    if (value !== status) save({ id, baseline: etag, patch: { status: value } });
  }

  function setRating(value: number | null): void {
    if (value !== rating) save({ id, baseline: etag, patch: { rating: value } });
  }

  function ratingKey(event: KeyboardEvent): void {
    if (/^[1-5]$/.test(event.key)) setRating(Number(event.key));
    else if (["0", "Backspace", "Delete"].includes(event.key)) setRating(null);
    else return;
    event.preventDefault();
  }

  return (
    <>
      <section
        ref={stripRef}
        data-slot="book-reader-strip"
        aria-label="Reading controls"
        className="border-hairline bg-bar relative z-20 mt-[clamp(20px,2.6vw,28px)] space-y-2 rounded-[14px] border p-2 backdrop-blur-[22px] [@media(min-width:1024px)_and_(min-height:600px)]:sticky [@media(min-width:1024px)_and_(min-height:600px)]:top-[76px] [@media(prefers-reduced-transparency)]:bg-sheet [@media(prefers-reduced-transparency)]:backdrop-blur-none"
      >
        <div className="flex items-center justify-between gap-2 @max-[620px]/book-study:flex-col @max-[620px]/book-study:items-stretch">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 @max-[810px]/book-study:hidden">
              <ToggleButtonGroup
                aria-label="Reading status"
                className="border-hairline flex gap-0.5 rounded-[10px] border p-[3px] shadow-(--book-track-inset)"
                selectionMode="single"
                selectedKeys={PRIMARY_STATUSES.map(([value]) => value).filter(
                  (value) => value === status,
                )}
                onSelectionChange={(keys) => {
                  const match = PRIMARY_STATUSES.find(([value]) => keys.has(value));
                  setStatus(match?.[0] ?? null);
                }}
              >
                {PRIMARY_STATUSES.map(([value, name]) => (
                  <ToggleButton
                    key={value}
                    id={value}
                    className="group text-fg-muted data-selected:text-fg relative isolate inline-flex h-[26px] items-center gap-1 rounded-[7px] border border-transparent px-[7px] text-sm whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none"
                  >
                    <SelectionIndicator className="border-border-control bg-surface-2 data-entering:opacity-0 data-exiting:opacity-0 pointer-events-none absolute -inset-y-px -left-px -z-10 w-[calc(100%+2px)] rounded-[7px] border transition-[translate,width,opacity] duration-200 ease-(--ease-standard) motion-reduce:transition-none" />
                    <span
                      aria-hidden="true"
                      className="bg-fg-faint group-data-selected:bg-accent size-[7px] rounded-full transition-colors duration-200 motion-reduce:transition-none"
                    />
                    {name}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              <StatusMenu
                label={label}
                selected={status}
                compact={false}
                secondary={secondary !== undefined}
                onSelect={setStatus}
              />
            </div>
            <div className="hidden @max-[810px]/book-study:block">
              <StatusMenu
                label={label}
                selected={status}
                compact
                secondary={false}
                onSelect={setStatus}
              />
            </div>
            <ToggleButtonGroup
              aria-label="Rating"
              className="border-hairline flex rounded-[10px] border p-[3px] @max-[620px]/book-study:p-0 @max-[480px]/book-study:order-last @max-[480px]/book-study:w-full @max-[480px]/book-study:justify-between @max-[480px]/book-study:gap-1"
              selectionMode="single"
              selectedKeys={rating == null ? [] : [String(rating)]}
              onSelectionChange={(keys) => {
                const star = STARS.find((value) => keys.has(String(value)));
                setRating(star ?? null);
              }}
            >
              {STARS.map((star) => {
                const filled = star <= (previewRating ?? rating ?? 0);
                const sweep = previewRating === null ? sweepStep(star, filled) : 0;
                return (
                  <ToggleButton
                    key={star}
                    id={String(star)}
                    aria-label={star === 1 ? "1 star" : `${String(star)} stars`}
                    className={cn(
                      "text-fg-muted data-hovered:bg-surface-2 grid size-[26px] place-items-center rounded-md transition-colors duration-150 ease-(--ease-standard) motion-reduce:transition-none @max-[620px]/book-study:size-[34px] [&>svg]:transition-[fill] [&>svg]:duration-150 [&>svg]:ease-(--ease-standard) motion-reduce:[&>svg]:transition-none",
                      filled && "text-accent-text",
                    )}
                    style={{ transitionDelay: `${String(sweep * SWEEP_STEP_MS)}ms` }}
                    onKeyDown={ratingKey}
                    onHoverStart={() => {
                      setPreviewRating(star);
                    }}
                    onHoverEnd={() => {
                      setPreviewRating(null);
                    }}
                  >
                    <Star
                      aria-hidden="true"
                      size={16}
                      className={filled ? "fill-current" : "fill-transparent"}
                      style={{ transitionDelay: `${String(sweep * SWEEP_STEP_MS)}ms` }}
                    />
                  </ToggleButton>
                );
              })}
            </ToggleButtonGroup>
            {shelves != null ? (
              <ErrorBoundary
                resetKeys={[shelves]}
                fallback={
                  <ShelfPopover stripRef={stripRef}>
                    <div className="px-2">
                      <p className="text-danger-text" role="alert">
                        Couldn&apos;t load your shelves. Check your connection and try again.
                      </p>
                      <Button
                        size="xs"
                        variant="destructive"
                        className="mt-2"
                        onPress={onReloadShelves}
                      >
                        Retry
                      </Button>
                    </div>
                  </ShelfPopover>
                }
              >
                <Suspense
                  fallback={
                    <Button
                      variant="secondary"
                      className="border-border-control @max-[620px]/book-study:h-9"
                      isPending
                    >
                      <Bookmark aria-hidden="true" /> Shelves
                    </Button>
                  }
                >
                  <ShelfChooser reference={shelves} stripRef={stripRef} onChange={changeShelf} />
                </Suspense>
              </ErrorBoundary>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-1.5 @max-[620px]/book-study:[&>button]:h-9 @max-[620px]/book-study:[&>button]:flex-1">
            <Button isDisabled aria-describedby={reasonId}>
              <BookOpen aria-hidden="true" className="size-4" /> Read
            </Button>
            <Button isDisabled aria-describedby={reasonId} variant="secondary">
              <Download aria-hidden="true" className="size-4" /> Download
            </Button>
          </div>
        </div>
        <div className="grid px-1 text-xs">
          <p
            id={reasonId}
            className={cn(
              "text-fg-muted transition-opacity duration-200 ease-(--ease-standard) [grid-area:1/1] motion-reduce:transition-none",
              reporting && "opacity-0",
            )}
          >
            Reading in the browser and downloading from this page aren&apos;t available yet.
          </p>
          {reporting ? (
            <div className="flex items-center gap-x-6 [grid-area:1/1]">
              <ReaderOutcome
                feedback={feedback}
                dismiss={() => {
                  setFeedback(null);
                }}
                retry={save}
              />
              <ReaderOutcome
                feedback={shelfFeedback}
                dismiss={() => {
                  setShelfFeedback(null);
                }}
                retry={changeShelf}
              />
            </div>
          ) : null}
        </div>
      </section>
      <ReadingDates readingState={readingState} />
    </>
  );
}

function ReaderOutcome<Retry>({
  feedback,
  dismiss,
  retry,
}: Readonly<{
  feedback: ReaderFeedback<Retry> | null;
  dismiss: () => void;
  retry: (change: Retry) => void;
}>): ReactElement | null {
  if (feedback === null) return null;
  const change = feedback.state === "error" ? feedback.retry : undefined;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1 transition-opacity @max-[620px]/book-study:block duration-200 ease-(--ease-standard) starting:opacity-0 motion-reduce:transition-none",
        feedback.state === "saved" && "reader-outcome-leave",
      )}
    >
      <p
        className="flex items-center gap-1.5 @max-[620px]/book-study:inline [&>svg]:@max-[620px]/book-study:me-1.5 [&>svg]:@max-[620px]/book-study:inline [&>svg]:@max-[620px]/book-study:align-[-0.15em]"
        role={feedback.state === "error" ? "alert" : "status"}
      >
        {feedback.state === "saving" ? (
          <span
            aria-hidden="true"
            className="bg-accent size-1.5 rounded-full motion-safe:animate-pulse"
          />
        ) : null}
        {feedback.state === "saved" ? (
          <Check
            aria-hidden="true"
            className="text-accent-text size-3.5 transition-[scale,opacity] duration-200 ease-(--ease-emphasised) starting:scale-50 starting:opacity-0 motion-reduce:transition-none"
          />
        ) : null}
        {feedback.state === "error" ? (
          <CircleAlert
            aria-hidden="true"
            className="text-danger-text size-3.5 transition-[scale,opacity] duration-200 ease-(--ease-emphasised) starting:scale-50 starting:opacity-0 motion-reduce:transition-none"
          />
        ) : null}
        {feedback.message}
      </p>
      {feedback.state === "error" ? (
        <div className="flex gap-3 @max-[620px]/book-study:ms-2 @max-[620px]/book-study:inline-flex">
          {change !== undefined ? (
            <Button
              variant="link"
              className="h-auto border-0 px-0 text-xs underline"
              onPress={() => {
                retry(change);
              }}
            >
              Retry
            </Button>
          ) : null}
          <Button
            variant="link"
            className="text-fg-muted h-auto border-0 px-0 text-xs underline"
            onPress={dismiss}
          >
            Dismiss
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function StatusMenu({
  compact,
  label,
  selected,
  secondary,
  onSelect,
}: Readonly<{
  compact: boolean;
  label: string;
  selected: BookPage_reading$data["readingState"]["status"];
  secondary: boolean;
  onSelect: (status: Exclude<ReadingPatch["status"], undefined>) => void;
}>): ReactElement {
  const options = compact ? STATUSES : SECONDARY_STATUSES;
  const showLabel = compact || secondary;
  return (
    <DropdownMenu>
      <Button
        aria-label={showLabel ? `Reading status: ${label}` : "More reading statuses"}
        variant={showLabel ? "secondary" : "ghost"}
        className="border-border-control @max-[620px]/book-study:h-9"
      >
        {showLabel ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "size-[7px] rounded-full",
                selected == null ? "bg-fg-faint" : "bg-accent",
              )}
            />
            {label}
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </>
        ) : (
          <Ellipsis aria-hidden="true" className="size-4" />
        )}
      </Button>
      <DropdownMenuContent>
        <DropdownMenuRadioGroup
          aria-label="Reading status"
          selectionMode="single"
          selectedKeys={[selected ?? "none"]}
          disallowEmptySelection
        >
          {options.map(([value, name]) => (
            <DropdownMenuItem
              key={value}
              id={value}
              onAction={() => {
                onSelect(value);
              }}
            >
              {name}
            </DropdownMenuItem>
          ))}
          {compact || selected != null ? (
            <DropdownMenuItem
              id="none"
              onAction={() => {
                onSelect(null);
              }}
            >
              No status
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ShelfPopover({
  stripRef,
  count,
  children,
}: Readonly<{
  stripRef: RefObject<HTMLElement | null>;
  count?: number;
  children: ReactNode;
}>): ReactElement {
  const [stripWidth, setStripWidth] = useState<number | null>(null);
  useEffect(() => {
    const strip = stripRef.current;
    if (strip === null) return;
    const observer = new ResizeObserver(() => {
      setStripWidth(strip.getBoundingClientRect().width);
    });
    observer.observe(strip);
    return () => {
      observer.disconnect();
    };
  }, [stripRef]);
  const narrow = stripWidth !== null && stripWidth <= 620;
  const full = stripWidth !== null && stripWidth <= 480;
  return (
    <Popover>
      <Button
        variant="secondary"
        className="border-border-control @max-[620px]/book-study:h-9"
        aria-label={count === undefined ? "Shelves" : `Shelves (${String(count)} selected)`}
      >
        <Bookmark aria-hidden="true" /> Shelves
        {count !== undefined && count > 0 ? (
          <span className="bg-accent-soft text-accent-text overflow-hidden rounded-md px-1.5 text-xs">
            <span
              key={count}
              className="inline-block transition-[translate,opacity] duration-200 ease-(--ease-emphasised) starting:-translate-y-2 starting:opacity-0 motion-reduce:transition-none"
            >
              {count}
            </span>
          </span>
        ) : null}
      </Button>
      <PopoverContent
        aria-label="Shelf membership"
        placement="bottom end"
        triggerRef={narrow ? stripRef : undefined}
        style={full ? { width: stripWidth - 16, marginRight: 8 } : undefined}
        className="max-w-[calc(100vw-2rem)]"
      >
        <h2 className="text-fg mb-2 px-2 text-sm font-semibold">Shelves</h2>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function ShelfChooser({
  reference,
  stripRef,
  onChange,
}: Readonly<{
  reference: PreloadedQuery<BookPageShelvesQuery>;
  stripRef: RefObject<HTMLElement | null>;
  onChange: (change: ShelfChange) => void;
}>): ReactElement {
  const query = usePreloadedQuery<BookPageShelvesQuery>(bookShelvesQuery, reference);
  const {
    data: membership,
    hasNext,
    isLoadingNext,
    loadNext,
  } = usePaginationFragment<BookPageMembershipPaginationQuery, BookPage_membership$key>(
    shelfMembership,
    query.manifestation,
  );
  const [pageError, setPageError] = useState<Error | null>(null);
  useEffect(() => {
    if (hasNext && !isLoadingNext) loadNext(50, { onComplete: setPageError });
  }, [hasNext, isLoadingNext, loadNext]);
  if (pageError !== null) throw pageError;
  if (membership == null) throw new Error("Book not found.");
  const selected = membership.manualShelves.edges.map(({ node }) => node.id);
  return (
    <ShelfPopover stripRef={stripRef} count={hasNext ? undefined : selected.length}>
      {hasNext ? (
        <p role="status" className="text-fg-muted px-2">
          Loading shelves…
        </p>
      ) : (
        <ShelfOptions shelves={query} selected={selected} onChange={onChange} />
      )}
    </ShelfPopover>
  );
}

function ShelfOptions({
  shelves,
  selected,
  onChange,
}: Readonly<{
  shelves: ShelvesListPage_shelves$key;
  selected: readonly string[];
  onChange: (change: ShelfChange) => void;
}>): ReactElement {
  const { data, hasNext, isLoadingNext, loadNext } = usePaginationFragment<
    ShelvesListPagePaginationQuery,
    ShelvesListPage_shelves$key
  >(shelvesFragment, shelves);
  const [pageError, setPageError] = useState<Error | null>(null);
  useEffect(() => {
    if (hasNext && !isLoadingNext) loadNext(50, { onComplete: setPageError });
  }, [hasNext, isLoadingNext, loadNext]);
  if (pageError !== null) throw pageError;
  const manual = useFragment<ShelvesListPage_shelf$key>(
    shelfFragment,
    data.shelves.edges.map(({ node }) => node),
  ).filter((shelf) => !shelf.isSystem);

  return (
    <>
      {manual.length > 0 ? (
        <CheckboxGroup
          aria-label="Shelves"
          value={[...selected]}
          onChange={(keys) => {
            const shelf = manual.find(
              ({ id: key }) => keys.includes(key) !== selected.includes(key),
            );
            if (shelf !== undefined)
              onChange({ shelfId: shelf.id, name: shelf.name, checked: keys.includes(shelf.id) });
          }}
          className="space-y-1"
        >
          {manual.map((shelf) => (
            <Checkbox
              key={shelf.id}
              value={shelf.id}
              className="hover:bg-surface-2 grid w-full grid-cols-[auto_minmax(0,1fr)_auto] gap-2 rounded-md px-2 py-1.5"
            >
              <span className="wrap-break-word">{shelf.name}</span>
              <span className="text-fg-muted font-mono text-xs">{shelf.itemCount}</span>
            </Checkbox>
          ))}
        </CheckboxGroup>
      ) : null}
      {manual.length === 0 && hasNext ? (
        <p role="status" className="text-fg-muted px-2">
          Loading shelves…
        </p>
      ) : null}
      {manual.length === 0 && !hasNext ? (
        <div className="text-fg-muted space-y-1 px-2">
          <p>You don&apos;t have any shelves yet.</p>
          <Link className="text-accent-text underline" to="/shelves">
            Create a shelf in Shelves
          </Link>
        </div>
      ) : null}
    </>
  );
}

function ShelfChips({
  reference,
}: Readonly<{ reference: PreloadedQuery<BookPageShelvesQuery> }>): ReactElement | null {
  const query = usePreloadedQuery<BookPageShelvesQuery>(bookShelvesQuery, reference);
  const membership = useFragment<BookPage_membership$key>(shelfMembership, query.manifestation);
  const selected = useFragment<ShelvesListPage_shelf$key>(
    shelfFragment,
    membership?.manualShelves.edges.map(({ node }) => node) ?? [],
  );
  if (selected.length === 0) return null;
  return (
    <div className="text-fg-muted flex flex-wrap items-center gap-2 text-[0.8125rem]">
      <span>On shelves</span>
      {selected.map(({ id, name }) => (
        <Link
          className="bg-accent-soft text-accent-text rounded-lg px-2.5 py-1 hover:underline"
          key={id}
          to={`/shelves/${id}`}
        >
          {name}
        </Link>
      ))}
    </div>
  );
}

const readingDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function ReadingDates({
  readingState,
}: Readonly<{ readingState: BookPage_reading$data["readingState"] }>): ReactElement | null {
  const dates = [
    { label: "Started", date: readingState.startedAt },
    { label: "Last read", date: readingState.lastReadAt },
    { label: "Finished", date: readingState.finishedAt },
  ].filter(({ date }) => date != null);
  if (dates.length === 0) return null;
  return (
    <dl className="text-fg-muted mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {dates.map(({ label, date }) =>
        date == null ? null : (
          <div key={label} className="inline-flex items-baseline gap-1.5">
            <dt>{label}</dt>
            <dd>
              <time dateTime={date}>{readingDateFormat.format(new Date(date))}</time>
            </dd>
          </div>
        ),
      )}
    </dl>
  );
}

const DESCRIPTION_LINE_LIMIT = 6;

function descriptionCut(prose: HTMLElement): number | null {
  const top = prose.getBoundingClientRect().top;
  const range = document.createRange();
  const lineBottoms: number[] = [];
  for (const paragraph of prose.children) {
    range.selectNodeContents(paragraph);
    for (const rect of range.getClientRects()) {
      const bottom = rect.bottom - top;
      if (lineBottoms.every((seen) => Math.abs(seen - bottom) > 1)) lineBottoms.push(bottom);
    }
  }
  return lineBottoms.length > DESCRIPTION_LINE_LIMIT
    ? (lineBottoms[DESCRIPTION_LINE_LIMIT - 1] ?? null)
    : null;
}

function BookDescription({ paragraphs }: Readonly<{ paragraphs: string[] }>): ReactElement {
  const proseId = useId();
  const proseRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [cut, setCut] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    const prose = proseRef.current;
    if (prose === null) return;
    const observer = new ResizeObserver(() => {
      setCut(descriptionCut(prose));
    });
    observer.observe(prose);
    for (const paragraph of prose.children) observer.observe(paragraph);
    return () => {
      observer.disconnect();
    };
  }, []);
  const overflows = cut != null;
  return (
    <>
      <div
        ref={proseRef}
        id={proseId}
        style={overflows && !expanded ? { maxHeight: cut } : undefined}
        className={cn(
          "font-book text-fg-muted max-w-[40em] space-y-[1.15em] text-[1.25rem] leading-[1.6]",
          !expanded && "overflow-hidden",
          cut === undefined && "max-h-[9.6em]",
          overflows &&
            !expanded &&
            "[mask-image:linear-gradient(to_bottom,black_calc(100%-1.6em),transparent)]",
        )}
      >
        {paragraphs.map((paragraph, index) => (
          <p key={`${String(index)}:${paragraph}`} className="text-pretty wrap-break-word">
            {paragraph}
          </p>
        ))}
      </div>
      {overflows ? (
        <Button
          variant="link"
          className="mt-2 h-auto border-0 px-0 underline"
          aria-controls={proseId}
          aria-expanded={expanded}
          onPress={() => {
            setExpanded((value) => !value);
          }}
        >
          {expanded ? "Show less" : "Show more"}
        </Button>
      ) : null}
    </>
  );
}

function OverviewTab({
  book,
  shelves,
  onEdit,
}: Readonly<{
  book: BookPage_overview$key;
  shelves?: PreloadedQuery<BookPageShelvesQuery> | null;
  onEdit?: () => void;
}>): ReactElement {
  const data = useFragment(overviewFragment, book);
  const {
    data: tagData,
    hasNext,
    isLoadingNext,
    loadNext,
  } = usePaginationFragment<BookPageTagsPaginationQuery, BookPage_tags$key>(bookTags, data);
  const [pageError, setPageError] = useState<Error | null>(null);
  useEffect(() => {
    if (hasNext && !isLoadingNext) loadNext(20, { onComplete: setPageError });
  }, [hasNext, isLoadingNext, loadNext]);
  if (pageError !== null) throw pageError;
  const paragraphs = (data.work?.description ?? "")
    .split(/\n\s*\n/)
    .filter((paragraph) => paragraph.trim() !== "");
  const imprint = [
    ["publisher", data.publisher],
    ["year", data.publicationDate?.slice(0, 4)],
    ["pages", data.pages == null ? null : `${String(data.pages)} pages`],
    ["language", data.work?.language],
    ["format", data.fileFormat.toUpperCase()],
  ].filter(([, value]) => value);
  const tags = tagData.tags.edges;

  return (
    <>
      <section aria-label="Description" className="mt-[clamp(28px,3.5vw,44px)]">
        {paragraphs.length > 0 ? (
          <BookDescription key={paragraphs.join("\n\n")} paragraphs={paragraphs} />
        ) : (
          <div className="text-fg-muted flex flex-wrap items-baseline gap-x-3.5 gap-y-2 py-3 text-[0.95rem]">
            <p>No description recorded for this book.</p>
            {onEdit !== undefined ? (
              <Button variant="link" className="h-auto border-0 px-0 underline" onPress={onEdit}>
                Add description
              </Button>
            ) : null}
          </div>
        )}
      </section>
      {imprint.length > 0 || tags.length > 0 || shelves != null ? (
        <section
          aria-label="Publication summary"
          className="border-hairline mt-[clamp(32px,4.2vw,52px)] space-y-5 border-t pt-6"
        >
          {imprint.length > 0 ? (
            <p
              aria-label="Publication imprint"
              className="text-fg-muted flex flex-wrap gap-y-0.5 font-mono text-xs leading-relaxed"
            >
              {imprint.map(([part, value], index) => (
                <span key={part} className="min-w-0 wrap-break-word">
                  {value}
                  {index < imprint.length - 1 ? (
                    <span aria-hidden="true" className="text-fg-faint mx-2 select-none">
                      /
                    </span>
                  ) : null}
                </span>
              ))}
            </p>
          ) : null}
          {shelves != null ? (
            <ErrorBoundary resetKeys={[shelves]} fallback={null}>
              <Suspense fallback={null}>
                <ShelfChips reference={shelves} />
              </Suspense>
            </ErrorBoundary>
          ) : null}
          {tags.length > 0 ? (
            <div aria-label="Tags" className="flex flex-wrap gap-2">
              {tags.map(({ node: tag }) => (
                <Badge key={tag.id} variant="outline">
                  {tag.name}
                </Badge>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

function BookSkeleton({ id }: Readonly<{ id: string }>): ReactElement {
  const { manifestation } = useLazyLoadQuery<BookPageCoverPreviewQuery>(
    coverPreviewQuery,
    { id },
    { fetchPolicy: "store-only" },
  );
  const cover = manifestation?.coverUrl ?? "";
  return (
    <div data-slot="book-page" className={PAGE_FRAME} aria-busy="true">
      <div className={cn(TOP_ROW, "flex h-[38px] items-center")}>
        <Skeleton className="h-5 w-24" />
      </div>
      <div className={STUDY_GRID}>
        <div className={COVER_COLUMN}>
          {cover === "" ? (
            <Skeleton className={COVER_BOX} />
          ) : (
            <div data-slot="book-cover" className={cn(COVER_BOX, "shadow-(--book-cover-shadow)")}>
              <img src={cover} alt="" className="size-full object-cover" />
            </div>
          )}
        </div>
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    </div>
  );
}
