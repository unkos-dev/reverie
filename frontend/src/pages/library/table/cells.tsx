import {
  graphql,
  useMutation,
  usePaginationFragment,
  usePreloadedQuery,
  useQueryLoader,
  type PreloadedQuery,
} from "react-relay";
import { GraphQLExecutionError } from "@/api/graphql";
import type { cellsAuthorsQuery } from "@/lib/relay/__generated__/cellsAuthorsQuery.graphql";
import type { cellsLockMutation } from "@/lib/relay/__generated__/cellsLockMutation.graphql";
import type { cellsUnlockMutation } from "@/lib/relay/__generated__/cellsUnlockMutation.graphql";
import type { cells_authorEditing$key } from "@/lib/relay/__generated__/cells_authorEditing.graphql";
import type { cellsAuthorEditingPaginationQuery } from "@/lib/relay/__generated__/cellsAuthorEditingPaginationQuery.graphql";
import {
  Check,
  FileTextSparkles,
  GripVertical,
  Lock,
  LockOpen,
  PenLine,
  Star,
  X,
} from "lucide-react";
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Button as AriaButton,
  Dialog,
  DropIndicator,
  FieldError,
  Form,
  GridList,
  GridListItem,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  TextField,
  useDragAndDrop,
  useListData,
  type KeyboardEvent,
  type PressEvent,
} from "react-aria-components";
import { z } from "zod";

import { PageCountInputSchema, type Density } from "@/api";
import type { ReadingStatus } from "@/api/books";
import { Link } from "@/components/ui/link";
import { Tooltip, TooltipContent } from "@/components/ui/tooltip";
import { ToggleButton, ToggleButtonGroup } from "@/components/ui/toggle-button-group";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export type CellState = {
  pending: string | undefined;
};

export type FieldMarks = {
  bookId: string;
  field: string;
  fieldPath: string;
  locked: boolean;
  drafts: number;
  onLockNotice: (message: string | null) => void;
};

const STATUS_OPTIONS: readonly { id: ReadingStatus; label: string }[] = [
  { id: "want_to_read", label: "Want to read" },
  { id: "reading", label: "Reading" },
  { id: "on_hold", label: "On hold" },
  { id: "finished", label: "Finished" },
  { id: "abandoned", label: "Abandoned" },
];

const STATUS_LABELS: Readonly<Record<ReadingStatus, string>> = {
  want_to_read: "Want to read",
  reading: "Reading",
  on_hold: "On hold",
  finished: "Finished",
  abandoned: "Abandoned",
};

const STARS = [1, 2, 3, 4, 5] as const;
const STAR_STEP = 18;
const STAR_INSET = 12;

const ROW_MIN: Record<Density, string> = {
  comfortable: "min-h-[52px]",
  compact: "min-h-10",
};

const TRIGGER_MIN: Record<Density, string> = {
  comfortable: "min-h-[52px]",
  compact: "min-h-10",
};

const WRAP = "truncate";

function statusLabel(status: ReadingStatus | null): string {
  return status === null ? "None" : STATUS_LABELS[status];
}

function isReadingStatus(key: unknown): key is ReadingStatus {
  return typeof key === "string" && key in STATUS_LABELS;
}

type Opening<T> = {
  seed: string | undefined;
  height: number;
  commit: ((value: T) => void) | undefined;
  initial: T | undefined;
};

function useCellEditor<T>(
  anchor: RefObject<HTMLElement | null>,
  onCommit?: (value: T) => void,
  initial?: T,
) {
  const [opening, setOpening] = useState<Opening<T> | null>(null);
  return {
    opening,
    open: (seed?: string): void => {
      setOpening({
        seed,
        height: anchor.current?.offsetHeight ?? 0,
        commit: onCommit,
        initial,
      });
    },
    close: (): void => {
      setOpening(null);
    },
    // Commits against the row captured at open, so a refresh while editing cannot pair the draft with a newer validator.
    commit: (value: T): void => {
      const commit = opening?.commit;
      setOpening(null);
      commit?.(value);
    },
  };
}

function editKeys(
  open: (seed?: string) => void,
  allowTyping: boolean,
  direct?: (key: string) => boolean,
): (event: KeyboardEvent) => void {
  return (event) => {
    if (event.key === "F2") {
      event.preventDefault();
      open();
      return;
    }
    if (direct?.(event.key) === true) {
      event.preventDefault();
      return;
    }
    if (
      allowTyping &&
      event.key.length === 1 &&
      event.key !== " " &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      open(event.key);
      return;
    }
    event.continuePropagation();
  };
}

type CellPopoverProps = {
  anchor: RefObject<HTMLElement | null>;
  opening: Pick<Opening<never>, "height"> | null;
  label: string;
  overlay: boolean;
  onClose: () => void;
  className?: string;
  children: ReactNode;
};

function CellPopover({
  anchor,
  opening,
  label,
  overlay,
  onClose,
  className,
  children,
}: Readonly<CellPopoverProps>): ReactElement {
  const popoverRef = useRef<HTMLElement>(null);
  return (
    <Popover
      ref={popoverRef}
      triggerRef={anchor}
      isOpen={opening !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      shouldCloseOnInteractOutside={() => {
        const form = popoverRef.current?.querySelector("form");
        if (form === null || form === undefined) return true;
        form.requestSubmit();
        return false;
      }}
      placement="bottom start"
      offset={overlay ? -(opening?.height ?? 0) : 4}
      className={cn(
        "bg-surface text-fg border-border-strong min-w-(--trigger-width) rounded-lg border shadow-md outline-none",
        className,
      )}
    >
      <Dialog aria-label={label} className="outline-none">
        {children}
      </Dialog>
    </Popover>
  );
}

function EmptyValue({ field }: Readonly<{ field: string }>): ReactElement {
  return (
    <span
      aria-hidden="true"
      className="text-fg-faint opacity-0 transition-opacity duration-150 group-data-hovered/row:opacity-100 group-focus-within/row:opacity-100"
    >
      Add {field}
    </span>
  );
}

function PendingValue({ text }: Readonly<{ text: string }>): ReactElement {
  return <span className="text-fg-muted">{text === "unset" ? "Clearing…" : text}</span>;
}

const lockMutation = graphql`
  mutation cellsLockMutation($input: LockMetadataFieldInput!) {
    lockMetadataField(input: $input) {
      __typename
      ... on MetadataFieldLockAdded {
        manifestation {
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

const unlockMutation = graphql`
  mutation cellsUnlockMutation($input: UnlockMetadataFieldInput!) {
    unlockMetadataField(input: $input) {
      __typename
      ... on MetadataFieldLockRemoved {
        manifestation {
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

function FieldMarkers({ marks }: Readonly<{ marks: FieldMarks }>): ReactElement {
  const { bookId, field, fieldPath, locked, drafts, onLockNotice } = marks;
  const [commitLock, locking] = useMutation<cellsLockMutation>(lockMutation);
  const [commitUnlock, unlocking] = useMutation<cellsUnlockMutation>(unlockMutation);
  const lockPending = locking || unlocking;
  const changeLock = (next: boolean): void => {
    if (lockPending) return;
    onLockNotice(null);
    const variables = { input: { id: bookId, fieldName: fieldPath } };
    const onError = (error: Error): void => {
      onLockNotice(error.message);
    };
    const refused = (
      result: { __typename: string; message?: string } | undefined,
      done: string,
    ): void => {
      if (result !== undefined && result.__typename !== done)
        onLockNotice(result.message ?? "Request failed.");
    };
    if (next)
      commitLock({
        variables,
        onCompleted: (data: cellsLockMutation["response"] | undefined) => {
          refused(data?.lockMetadataField, "MetadataFieldLockAdded");
        },
        onError,
      });
    else
      commitUnlock({
        variables,
        onCompleted: (data: cellsUnlockMutation["response"] | undefined) => {
          refused(data?.unlockMetadataField, "MetadataFieldLockRemoved");
        },
        onError,
      });
  };
  const draftLabel =
    drafts > 1 ? `Review ${String(drafts)} ${field} drafts` : `Review ${field} draft`;
  const fieldName = field.charAt(0).toUpperCase() + field.slice(1);
  return (
    <span className="pointer-events-auto flex shrink-0 items-center gap-0.5">
      {drafts > 0 ? (
        <Tooltip>
          <Link
            href={`/b/${bookId}?tab=versions#field-${fieldPath}`}
            aria-label={draftLabel}
            className="text-accent-text data-hovered:text-accent-text data-hovered:bg-surface-3 h-6 min-w-6 gap-[3px] rounded-[7px] px-1 text-xs font-semibold"
          >
            <FileTextSparkles className="size-3.5" aria-hidden="true" />
            {drafts > 1 ? <span aria-hidden="true">{drafts}</span> : null}
          </Link>
          <TooltipContent>{draftLabel}</TooltipContent>
        </Tooltip>
      ) : null}
      <Tooltip>
        <ToggleButton
          aria-label={`Lock ${field}`}
          isSelected={locked}
          onChange={changeLock}
          className={cn(
            "text-fg-faint data-hovered:text-fg data-hovered:bg-surface-3 dark:data-hovered:bg-surface-3 data-selected:text-fg-muted data-selected:bg-transparent dark:data-selected:bg-transparent size-6 rounded-[7px] border-0 px-0 [&_svg]:size-3.5",
            !locked &&
              "opacity-0 group-hover/cell:opacity-100 group-focus-within/cell:opacity-100 data-focus-visible:opacity-100 pointer-coarse:opacity-100",
          )}
        >
          {locked ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />}
        </ToggleButton>
        <TooltipContent>{locked ? `${fieldName} locked` : `Lock ${field}`}</TooltipContent>
      </Tooltip>
    </span>
  );
}

type TriggerProps = {
  density: Density;
  field: string;
  valueText: string;
  state: CellState;
  align?: "end";
  wrap?: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onOpen: (seed?: string) => void;
  allowTyping: boolean;
  direct?: (key: string) => boolean;
  onPointerPress?: (event: PressEvent) => boolean;
  onPointerMove?: (offsetX: number) => void;
  onHoverEnd?: () => void;
  renderPending?: (text: string) => ReactNode;
  marks?: FieldMarks;
  children: ReactNode;
};

function Trigger({
  density,
  field,
  valueText,
  state,
  align,
  wrap = false,
  triggerRef,
  onOpen,
  allowTyping,
  direct,
  onPointerPress,
  onPointerMove,
  onHoverEnd,
  renderPending,
  marks,
  children,
}: Readonly<TriggerProps>): ReactElement {
  const pending = state.pending !== undefined;
  let label = valueText === "" ? `Add ${field}` : `${valueText}, edit ${field}`;
  if (pending) label = `${field} saving`;
  const content =
    state.pending === undefined
      ? children
      : (renderPending?.(state.pending) ?? <PendingValue text={state.pending} />);
  const valueClass = cn(
    "min-w-0",
    wrap ? WRAP : "truncate",
    valueText === "" && "overflow-hidden text-clip whitespace-nowrap",
    align === "end" && "tabular-nums",
  );
  const button = (
    <AriaButton
      ref={triggerRef}
      aria-label={label}
      aria-haspopup="dialog"
      aria-busy={pending || undefined}
      onPress={(event) => {
        if (pending || onPointerPress?.(event) === true) return;
        onOpen();
      }}
      onKeyDown={pending ? undefined : editKeys(onOpen, allowTyping, direct)}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || onPointerMove === undefined) return;
        onPointerMove(event.clientX - event.currentTarget.getBoundingClientRect().left);
      }}
      onHoverChange={(hovered) => {
        if (!hovered) onHoverEnd?.();
      }}
      className={cn(
        "group/trigger relative isolate flex h-full w-full cursor-text items-center gap-2 px-3 py-1 text-left text-sm outline-none",
        "before:absolute before:inset-1 before:-z-10 before:rounded-md before:transition-colors before:duration-150 data-pressed:before:bg-surface-3",
        marks === undefined
          ? "data-hovered:before:bg-surface-2"
          : "group-hover/cell:before:bg-surface-2 col-start-1 row-start-1",
        TRIGGER_MIN[density],
        align === "end" && "justify-end text-right",
        state.pending !== undefined && "rv-pending",
      )}
    >
      {marks === undefined ? <span className={valueClass}>{content}</span> : null}
    </AriaButton>
  );
  if (marks === undefined) return button;
  const { locked } = marks;
  return (
    <div className="group/cell grid size-full">
      {locked ? null : button}
      <div
        className={cn(
          "relative col-start-1 row-start-1 flex min-w-0 items-center gap-2 px-3 py-1 text-sm",
          align === "end" && "justify-end text-right",
          locked ? [TRIGGER_MIN[density], pending && "rv-pending"] : "pointer-events-none",
        )}
      >
        {align === "end" ? <FieldMarkers marks={marks} /> : null}
        <span
          aria-hidden={!locked || undefined}
          className={cn(valueClass, align !== "end" && "flex-1")}
        >
          {locked && valueText === "" && !pending ? null : content}
        </span>
        {align === "end" ? null : <FieldMarkers marks={marks} />}
      </div>
    </div>
  );
}

type TextKind = "text" | "pages";

type TextEditorProps = {
  field: string;
  initial: string;
  seed: string | undefined;
  kind: TextKind;
  required: boolean;
  onCommit: (value: string | null) => void;
  onCancel: () => void;
};

function validateText(
  kind: TextKind,
  required: boolean,
  field: string,
  value: string,
): string | null {
  const trimmed = value.trim();
  if (required && trimmed === "") return `A ${field} is required.`;
  if (kind === "pages" && trimmed !== "" && !PageCountInputSchema.safeParse(trimmed).success)
    return "Enter a whole number of pages.";
  return null;
}

function TextEditor({
  field,
  initial,
  seed,
  kind,
  required,
  onCommit,
  onCancel,
}: Readonly<TextEditorProps>): ReactElement {
  return (
    <Form
      action={(data) => {
        const trimmed = z.string().parse(data.get("value")).trim();
        onCommit(trimmed === "" ? null : trimmed);
      }}
      className="flex items-start gap-1 p-1"
    >
      <TextField
        name="value"
        aria-label={field}
        defaultValue={seed ?? initial}
        validate={(value) => validateText(kind, required, field, value)}
        autoFocus
        className="min-w-0 flex-1"
      >
        <Input
          inputMode={kind === "pages" ? "numeric" : undefined}
          onFocus={(event) => {
            if (seed === undefined) event.currentTarget.select();
          }}
          className={cn(
            "border-border-control bg-canvas text-fg selection:bg-accent selection:text-fg-on-accent h-9 w-full rounded-md border px-2 text-sm outline-none",
            "data-invalid:border-danger",
            kind === "pages" && "tabular-nums",
          )}
        />
        <FieldError className="text-danger-text block px-1 pt-1.5 pb-0.5 text-xs" />
      </TextField>
      <Button type="submit" variant="ghost" size="icon" aria-label={`Save ${field}`}>
        <Check aria-hidden="true" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Cancel" onPress={onCancel}>
        <X aria-hidden="true" />
      </Button>
    </Form>
  );
}

type TextCellProps = {
  density: Density;
  field: string;
  value: string | null;
  editValue?: string | null;
  kind: TextKind;
  required?: boolean;
  wrap?: boolean;
  align?: "end";
  mono?: boolean;
  state: CellState;
  marks?: FieldMarks;
  onCommit: (value: string | null) => void;
};

export function TextCell({
  density,
  field,
  value,
  editValue = value,
  kind,
  required = false,
  wrap = false,
  align,
  mono = false,
  state,
  marks,
  onCommit,
}: Readonly<TextCellProps>): ReactElement {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const editor = useCellEditor<string | null>(triggerRef, onCommit, editValue ?? "");
  return (
    <>
      <Trigger
        density={density}
        field={field}
        valueText={value ?? ""}
        state={state}
        align={align}
        wrap={wrap}
        triggerRef={triggerRef}
        onOpen={editor.open}
        allowTyping
        marks={marks}
      >
        {value === null ? (
          <EmptyValue field={field} />
        ) : (
          <span className={cn(mono && "font-mono text-xs")}>{value}</span>
        )}
      </Trigger>
      <CellPopover
        anchor={triggerRef}
        opening={editor.opening}
        label={`Edit ${field}`}
        overlay
        onClose={editor.close}
        className="w-(--trigger-width) min-w-72"
      >
        <TextEditor
          field={field}
          initial={editor.opening?.initial ?? ""}
          seed={editor.opening?.seed}
          kind={kind}
          required={required}
          onCommit={editor.commit}
          onCancel={editor.close}
        />
      </CellPopover>
    </>
  );
}

type TitleBook = { id: string; coverUrl: string; title: string; authors: readonly string[] };

function CoverMark({
  book,
  density,
}: Readonly<{ book: TitleBook; density: Density }>): ReactElement {
  const [failed, setFailed] = useState(false);
  if (book.coverUrl !== "" && !failed) {
    return (
      <img
        src={book.coverUrl}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => {
          setFailed(true);
        }}
        className={cn(
          "ring-border-strong shrink-0 rounded-[2px] object-cover ring-1",
          density === "comfortable" ? "h-[42px] w-[29px]" : "h-8 w-[22px]",
        )}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-surface-2 text-fg-muted ring-border-strong flex shrink-0 items-center justify-center rounded-[2px] text-xs leading-none ring-1",
        density === "comfortable" ? "h-[42px] w-[29px]" : "h-8 w-[22px]",
      )}
    >
      {book.title.slice(0, 3).toUpperCase()}
    </span>
  );
}

type TitleCellProps = {
  book: TitleBook;
  initial: string;
  density: Density;
  showAuthors: boolean;
  state: CellState;
  marks?: FieldMarks;
  onCommit: (value: string) => void;
};

export function TitleCell({
  book,
  initial,
  density,
  showAuthors,
  state,
  marks,
  onCommit,
}: Readonly<TitleCellProps>): ReactElement {
  const anchorRef = useRef<HTMLDivElement>(null);
  const editor = useCellEditor(anchorRef, onCommit, initial);
  const authors = book.authors.join(", ");
  return (
    <div
      ref={anchorRef}
      className={cn(
        "group/cell flex h-full min-w-0 w-full items-center gap-3 px-3 py-1",
        ROW_MIN[density],
        state.pending !== undefined && "rv-pending",
      )}
    >
      <Tooltip delay={400}>
        <Link href={`/b/${book.id}`} aria-label={`Open ${book.title}`} className="shrink-0">
          <CoverMark book={book} density={density} />
        </Link>
        <TooltipContent placement="top start" offset={12} className="overflow-auto p-1">
          {book.coverUrl === "" ? (
            book.title
          ) : (
            <img
              src={book.coverUrl}
              alt={`Cover of ${book.title}`}
              className="max-h-72 w-44 rounded object-contain"
            />
          )}
        </TooltipContent>
      </Tooltip>
      <div className="min-w-0 flex-1">
        {state.pending === undefined ? (
          <Link
            href={`/b/${book.id}`}
            onKeyDown={marks?.locked === true ? undefined : editKeys(editor.open, true)}
            className="text-fg decoration-accent-text/60 data-hovered:underline flex min-h-6 w-full min-w-0 items-center justify-start text-left font-book text-[0.9375rem] leading-5 font-semibold underline-offset-[3px] outline-none"
          >
            <span className="min-w-0 truncate">{book.title}</span>
          </Link>
        ) : (
          <span
            aria-busy="true"
            className={cn(
              "flex min-h-6 items-center font-book text-[0.9375rem] leading-5 font-semibold",
              WRAP,
            )}
          >
            <PendingValue text={state.pending} />
          </span>
        )}
        {showAuthors && authors !== "" ? (
          <div className={cn("text-fg-muted text-xs leading-5", WRAP)}>{authors}</div>
        ) : null}
      </div>
      {marks?.locked === true ? null : (
        <Button
          variant="ghost"
          size="icon-sm"
          data-slot="edit-pencil"
          aria-label={`Edit title of ${book.title}`}
          onPress={() => {
            if (state.pending === undefined) editor.open();
          }}
          className="text-fg-muted data-hovered:text-fg -my-1 shrink-0 opacity-0 transition-opacity duration-150 group-data-hovered/row:opacity-100 group-data-focus-visible-within/row:opacity-100 data-focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <PenLine aria-hidden="true" />
        </Button>
      )}
      {marks === undefined ? null : <FieldMarkers marks={marks} />}
      <CellPopover
        anchor={anchorRef}
        opening={editor.opening}
        label="Edit title"
        overlay
        onClose={editor.close}
        className="w-(--trigger-width) min-w-80"
      >
        <TextEditor
          field="title"
          initial={editor.opening?.initial ?? book.title}
          seed={editor.opening?.seed}
          kind="text"
          required
          onCommit={(next) => {
            if (next === null) editor.close();
            else editor.commit(next);
          }}
          onCancel={editor.close}
        />
      </CellPopover>
    </div>
  );
}

type AuthorDraft = { id: string; name: string };

type AuthorsEditorProps = {
  authors: readonly string[];
  seed: string | undefined;
  onCommit: (authors: string[]) => void;
  onCancel: () => void;
};

function AuthorsEditor({
  authors,
  seed,
  onCommit,
  onCancel,
}: Readonly<AuthorsEditorProps>): ReactElement {
  const list = useListData<AuthorDraft>({
    initialItems: authors.map((name, index) => ({ id: `author-${String(index)}`, name })),
  });
  const [draft, setDraft] = useState(seed ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const nextId = useRef(authors.length);
  const { dragAndDropHooks } = useDragAndDrop<AuthorDraft>({
    getItems: (_keys, items) => items.map((entry) => ({ "text/plain": entry.name })),
    renderDropIndicator: (target) => (
      <DropIndicator
        target={target}
        className="data-drop-target:bg-accent mx-0.5 w-0.5 self-stretch rounded-full outline-none"
      />
    ),
    onReorder(event) {
      if (event.target.dropPosition === "before") {
        list.moveBefore(event.target.key, event.keys);
      } else if (event.target.dropPosition === "after") {
        list.moveAfter(event.target.key, event.keys);
      }
    },
  });

  function add(): boolean {
    const name = draft.trim();
    if (name === "") return false;
    const id = `author-${String(nextId.current)}`;
    nextId.current += 1;
    list.append({ id, name });
    setDraft("");
    setProblem(null);
    return true;
  }

  return (
    <Form
      action={() => {
        const pending = draft.trim();
        const final = list.items.map((entry) => entry.name);
        if (pending !== "") final.push(pending);
        if (final.length === 0) {
          setProblem("Add at least one author.");
          return;
        }
        onCommit(final);
      }}
      className="flex flex-col gap-3 p-3"
    >
      <GridList
        aria-label="Authors"
        items={list.items}
        dragAndDropHooks={dragAndDropHooks}
        renderEmptyState={() => <span className="text-fg-muted text-sm">No authors yet.</span>}
        layout="grid"
        keyboardNavigationBehavior="tab"
        className="flex flex-wrap gap-x-1 gap-y-1.5 outline-none"
      >
        {(entry) => (
          <GridListItem
            id={entry.id}
            textValue={entry.name}
            className="bg-surface-2 text-fg border-border-strong data-focus-visible:outline-accent-text data-dragging:opacity-50 inline-flex items-center gap-0.5 rounded-full border py-0.5 pr-0.5 pl-0.5 text-sm outline-none data-focus-visible:outline-2 data-focus-visible:outline-offset-1"
          >
            <AriaButton
              slot="drag"
              className="text-fg-muted data-focus-visible:outline-accent-text flex size-6 cursor-grab items-center justify-center rounded outline-none data-focus-visible:outline-2"
            >
              <GripVertical className="size-3.5" aria-hidden="true" />
            </AriaButton>
            <span className="min-w-0">{entry.name}</span>
            <AriaButton
              aria-label={`Remove ${entry.name}`}
              onPress={() => {
                list.remove(entry.id);
              }}
              className="text-fg-muted data-hovered:bg-surface-3 data-hovered:text-fg data-focus-visible:outline-accent-text flex size-6 items-center justify-center rounded-full outline-none data-focus-visible:outline-2"
            >
              <X className="size-3.5" aria-hidden="true" />
            </AriaButton>
          </GridListItem>
        )}
      </GridList>
      <TextField
        aria-label="Add an author"
        value={draft}
        onChange={(value) => {
          setDraft(value);
          setProblem(null);
        }}
        autoFocus
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            if (add() || event.key === ",") event.preventDefault();
            return;
          }
          const last = list.items.at(-1);
          if (event.key === "Backspace" && draft === "" && last !== undefined) {
            event.preventDefault();
            list.remove(last.id);
            return;
          }
          event.continuePropagation();
        }}
      >
        <Input
          placeholder="Add an author"
          className="border-border-control bg-canvas text-fg placeholder:text-fg-faint selection:bg-accent selection:text-fg-on-accent h-9 w-full rounded-md border px-2.5 text-sm outline-none"
        />
      </TextField>
      {problem === null ? null : (
        <p role="alert" className="text-danger-text text-xs">
          {problem}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <Button type="button" variant="ghost" size="sm" onPress={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm">
          Save
        </Button>
      </div>
    </Form>
  );
}

const authorEditingFragment = graphql`
  fragment cells_authorEditing on Manifestation
  @argumentDefinitions(count: { type: "Int", defaultValue: 20 }, cursor: { type: "String" })
  @refetchable(queryName: "cellsAuthorEditingPaginationQuery", preferFetchable: true)
  @throwOnFieldError {
    id
    metadata {
      etag
      authors(first: $count, after: $cursor) @connection(key: "cells_authorEditing_authors") {
        edges {
          node {
            name
          }
        }
      }
    }
  }
`;

const authorsQuery = graphql`
  query cellsAuthorsQuery($id: ID!) @throwOnFieldError {
    manifestation(id: $id) {
      ...cells_authorEditing
    }
  }
`;

type AuthorsCellProps = {
  id: string;
  authors: readonly string[];
  density: Density;
  state: CellState;
  marks?: FieldMarks;
  onCommit: (authors: string[], baseline: string, previousAuthors: readonly string[]) => void;
};

function MatchedAuthorsEditor({
  reference,
  seed,
  onCommit,
  onCancel,
}: Readonly<{
  reference: PreloadedQuery<cellsAuthorsQuery>;
  seed: string | undefined;
  onCommit: AuthorsCellProps["onCommit"];
  onCancel: () => void;
}>): ReactElement {
  const query = usePreloadedQuery<cellsAuthorsQuery>(authorsQuery, reference);
  const { data, hasNext, isLoadingNext, loadNext, refetch } = usePaginationFragment<
    cellsAuthorEditingPaginationQuery,
    cells_authorEditing$key
  >(authorEditingFragment, query.manifestation ?? null);
  const [error, setError] = useState<Error | null>(null);
  const [baseline, setBaseline] = useState<{ etag: string; authors: readonly string[] }>();
  if (baseline === undefined && data != null && !hasNext && !isLoadingNext && error === null)
    setBaseline({
      etag: data.metadata.etag,
      authors: data.metadata.authors.edges.map((edge) => edge.node.name),
    });
  useEffect(() => {
    if (data == null || baseline !== undefined || !hasNext || isLoadingNext || error !== null)
      return;
    loadNext(20, {
      onComplete: (failure) => {
        if (
          failure instanceof GraphQLExecutionError &&
          failure.errors.some((entry) => entry.extensions?.code === "invalid-cursor")
        ) {
          refetch({ cursor: null }, { fetchPolicy: "network-only", onComplete: setError });
        } else if (failure !== null) setError(failure);
      },
    });
  }, [data, baseline, hasNext, isLoadingNext, error, loadNext, refetch]);
  if (error !== null) throw error;
  if (data == null) throw new Error("This book is unavailable.");
  if (baseline === undefined) return <Skeleton aria-busy="true" className="m-2 h-10" />;
  return (
    <AuthorsEditor
      authors={baseline.authors}
      seed={seed}
      onCancel={onCancel}
      onCommit={(next) => {
        onCommit(next, baseline.etag, baseline.authors);
      }}
    />
  );
}

export function AuthorsCell({
  id,
  authors,
  density,
  state,
  marks,
  onCommit,
}: Readonly<AuthorsCellProps>): ReactElement {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [reference, load, dispose] = useQueryLoader<cellsAuthorsQuery>(authorsQuery);
  const editor = useCellEditor<{
    authors: string[];
    baseline: string;
    previousAuthors: readonly string[];
  }>(triggerRef, (value) => {
    onCommit(value.authors, value.baseline, value.previousAuthors);
  });
  const text = authors.join(", ");
  function close(): void {
    editor.close();
    dispose();
  }
  function editorContent(): ReactElement | null {
    const opening = editor.opening;
    if (opening === null) return null;
    if (reference != null)
      return (
        <Suspense fallback={<Skeleton aria-busy="true" className="m-2 h-10" />}>
          <MatchedAuthorsEditor
            reference={reference}
            seed={opening.seed}
            onCommit={(next, etag, previousAuthors) => {
              editor.commit({ authors: next, baseline: etag, previousAuthors });
              dispose();
            }}
            onCancel={close}
          />
        </Suspense>
      );
    return null;
  }
  return (
    <>
      <Trigger
        density={density}
        field="authors"
        valueText={text}
        state={state}
        wrap
        triggerRef={triggerRef}
        onOpen={(seed) => {
          load({ id }, { fetchPolicy: "store-or-network" });
          editor.open(seed);
        }}
        allowTyping
        marks={marks}
      >
        {text === "" ? <EmptyValue field="authors" /> : text}
      </Trigger>
      <CellPopover
        anchor={triggerRef}
        opening={editor.opening}
        label="Edit authors"
        overlay={false}
        onClose={close}
        className="w-[23rem] max-w-[calc(100vw-2rem)]"
      >
        {editorContent()}
      </CellPopover>
    </>
  );
}

type StatusCellProps = {
  density: Density;
  status: ReadingStatus | null;
  state: CellState;
  onCommit: (status: ReadingStatus | null) => void;
};

export function StatusCell({
  density,
  status,
  state,
  onCommit,
}: Readonly<StatusCellProps>): ReactElement {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const editor = useCellEditor(triggerRef, onCommit, status);
  const label = statusLabel(status);
  return (
    <>
      <Trigger
        density={density}
        field="status"
        valueText={label}
        state={state}
        triggerRef={triggerRef}
        onOpen={editor.open}
        allowTyping={false}
        renderPending={(text) => (
          <PendingValue text={isReadingStatus(text) ? STATUS_LABELS[text] : "unset"} />
        )}
      >
        {label === "" ? (
          <EmptyValue field="status" />
        ) : (
          <span className={cn(status === "reading" ? "text-fg font-medium" : "text-fg-muted")}>
            {label}
          </span>
        )}
      </Trigger>
      <CellPopover
        anchor={triggerRef}
        opening={editor.opening}
        label="Reading status"
        overlay={false}
        onClose={editor.close}
        className="w-52 p-1"
      >
        <ListBox
          aria-label="Reading status"
          selectionMode="single"
          selectedKeys={[editor.opening?.initial ?? "none"]}
          autoFocus
          onSelectionChange={(keys) => {
            if (keys === "all") return;
            const key = [...keys].at(0);
            if (key === undefined || key === (editor.opening?.initial ?? "none")) return;
            editor.commit(isReadingStatus(key) ? key : null);
          }}
          className="flex flex-col gap-px outline-none"
        >
          {[...STATUS_OPTIONS, { id: "none", label: "No status" }].map((option) => (
            <ListBoxItem
              key={option.id}
              id={option.id}
              textValue={option.label}
              className={cn(
                "group/option text-fg flex cursor-default items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-focused:bg-surface-2",
                option.id === "none" && "border-border mt-1 border-t pt-2.5 text-fg-muted",
              )}
            >
              <Check
                aria-hidden="true"
                className="text-accent-text size-3.5 opacity-0 group-data-selected/option:opacity-100"
              />
              {option.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </CellPopover>
    </>
  );
}

function starFromOffset(offsetX: number): number | null {
  const index = Math.floor((offsetX - STAR_INSET) / STAR_STEP) + 1;
  return index >= 1 && index <= 5 ? index : null;
}

function Stars({
  filled,
  muted = false,
}: Readonly<{ filled: number; muted?: boolean }>): ReactElement {
  return (
    <span className="flex items-center gap-0.5" aria-hidden="true">
      {STARS.map((star) => (
        <Star
          key={star}
          className={cn(
            "size-4 transition-[opacity,color] duration-150",
            star <= filled
              ? "text-fg"
              : "text-fg-faint opacity-0 group-data-hovered/row:opacity-100 group-focus-within/row:opacity-100",
            muted && star <= filled && "text-fg-muted",
          )}
          fill={star <= filled ? "currentColor" : "none"}
          strokeWidth={1.5}
        />
      ))}
    </span>
  );
}

type RatingCellProps = {
  density: Density;
  rating: number | null;
  state: CellState;
  onCommit: (rating: number | null) => void;
};

export function RatingCell({
  density,
  rating,
  state,
  onCommit,
}: Readonly<RatingCellProps>): ReactElement {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const editor = useCellEditor(triggerRef, onCommit, rating);
  const [preview, setPreview] = useState<number | null>(null);
  const value = rating !== null && rating >= 1 ? Math.min(rating, 5) : null;
  const openedRating = editor.opening?.initial ?? null;
  const shown = preview ?? value ?? 0;
  const valueText = value === null ? "" : `${String(value)} of 5 stars`;

  function set(next: number | null): void {
    if (next !== value) onCommit(next);
  }

  return (
    <>
      <Trigger
        density={density}
        field="rating"
        valueText={valueText}
        state={state}
        triggerRef={triggerRef}
        onOpen={editor.open}
        allowTyping={false}
        direct={(key) => {
          if (/^[1-5]$/.test(key)) {
            set(Number(key));
            return true;
          }
          if (key === "0" || key === "Delete" || key === "Backspace") {
            set(null);
            return true;
          }
          return false;
        }}
        onPointerPress={(event) => {
          if (event.pointerType === "keyboard" || event.pointerType === "virtual") return false;
          const star = starFromOffset(event.x);
          if (star === null) return false;
          set(star === value ? null : star);
          return true;
        }}
        onPointerMove={(offsetX) => {
          setPreview(starFromOffset(offsetX));
        }}
        onHoverEnd={() => {
          setPreview(null);
        }}
        renderPending={(text) => <Stars filled={Number(text) || 0} muted />}
      >
        <Stars filled={shown} muted={preview !== null} />
      </Trigger>
      <CellPopover
        anchor={triggerRef}
        opening={editor.opening}
        label="Rating"
        overlay={false}
        onClose={editor.close}
        className="p-2"
      >
        <div className="flex items-center gap-2">
          <ToggleButtonGroup
            aria-label="Rating"
            selectionMode="single"
            selectedKeys={openedRating === null ? [] : [String(openedRating)]}
            onSelectionChange={(keys) => {
              const key = [...keys].at(0);
              editor.commit(key === undefined ? null : Number(key));
            }}
            className="flex items-center"
          >
            {STARS.map((star) => (
              <ToggleButton
                key={star}
                id={String(star)}
                autoFocus={star === (openedRating ?? 1)}
                aria-label={star === 1 ? "1 star" : `${String(star)} stars`}
                className={cn(
                  "text-fg-faint flex size-9 items-center justify-center rounded-md outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent-text data-hovered:bg-surface-2",
                  star <= (openedRating ?? 0) && "text-fg",
                  "[&:has(~[data-hovered])]:text-fg-muted data-hovered:text-fg-muted",
                )}
              >
                <Star
                  aria-hidden="true"
                  className="size-5"
                  strokeWidth={1.5}
                  fill={star <= (openedRating ?? 0) ? "currentColor" : "none"}
                />
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Button
            variant="ghost"
            size="sm"
            isDisabled={openedRating === null}
            onPress={() => {
              editor.commit(null);
            }}
          >
            Clear
          </Button>
        </div>
      </CellPopover>
    </>
  );
}

export function StaticCell({
  density,
  align,
  children,
  className,
}: Readonly<{
  density: Density;
  align?: "end";
  children: ReactNode;
  className?: string;
}>): ReactElement {
  return (
    <div
      className={cn(
        "flex h-full w-full items-center px-3 py-1 text-sm",
        ROW_MIN[density],
        align === "end" && "justify-end text-right tabular-nums",
        className,
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}
