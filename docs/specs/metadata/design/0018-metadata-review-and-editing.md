---
type: DESIGN
profile-version: 1
id: "REV-DESIGN-0018"
title: "Metadata review and editing"
satisfies:
  - "REV-REQ-0052"
  - "REV-REQ-0055"
  - "REV-REQ-0056"
  - "REV-REQ-0072"
  - "REV-REQ-0073"
  - "REV-REQ-0102"
  - "REV-REQ-0103"
governed-by:
  - "REV-ADR-0067"
---

# Metadata review and editing

This Design covers how an operator reviews, accepts, rejects, reverts, locks and manually edits a manifestation's or
work's bibliographic metadata: the observation journal and canonical-pointer promotion mechanism, the review-queue
reads, the accept/reject/revert/lock/unlock routes, the manual `PATCH` surface with its per-field apply/clear dispatch
and external-identifier editing, and the Book page's Metadata comparison matrix and in-place editor that drive them.

## Purpose and boundaries

This subject owns canonical operations in `backend/src/services/metadata/editing.rs`, server-side source comparison in
`backend/src/services/metadata/comparison.rs`, and HTTP adapters in `backend/src/routes/metadata.rs`: the review-queue
reads (`GET /api/v1/manifestations/{id}/metadata`, `GET /api/v1/works/{id}/metadata`), the singular and batch review,
revert and lock operations (`accept`, `reject`, `reopen`, `revert`, `lock`, `unlock`, and `set_field_locks`), the
matched `GET`/`PATCH` pair at `/api/v1/books/{id}/metadata` that an operator edits through, the field-dispatch helpers
those routes share (`apply_version`, `clear_field`, `apply_contributors_patch`, `apply_vocabulary_patch`,
`apply_identifier_patch(es)`, `insert_manual_version`, `canonical_field`), and the client surface that drives them:
`frontend/src/api/metadata.ts`, the metadata- and identifier-editing exports of `frontend/src/api/books.ts`, and
`frontend/src/pages/book/{VersionsTab,MetadataMatrix,CurrentValueEditor}.tsx`, and the Library table's lock toggles and
draft links (`frontend/src/pages/library/table/{cells.tsx,useCellEdit.ts}`). It owns the `metadata_versions` journal's
promotion mechanism (canonical pointers, junction `source_version_id`s) and the manual-edit and resolution write paths
onto it (`insert_manual_version`, `reject_manifestation`); it does not own every writer of the journal itself or of the
canonical columns it promotes into (see the state-writer census).

It does not own the `If-Match` precondition grammar, the strong entity-tag hashing (`hash_etag`), the `428`/`412`
contract, or the client's editing-baseline ownership: that is the Design "Conditional requests and optimistic
concurrency", and this subject only states where its own routes plug into it. It does not own the background flush of an
applied canonical value into the on-disk `EPUB` file: that is the Design "Writeback pipeline"; this subject only
enqueues a `writeback_jobs` row (`enqueue_writeback`) and never touches the file itself. It does not own the enrichment
orchestrator, which decides which incoming observation auto-applies and, separately from this subject's own
`apply_version`/`clear_field`, runs its own canonical-column and pointer writes when one does
(`backend/src/services/enrichment/orchestrator.rs`), nor the `field_locks` CRUD and lookup functions themselves
(`backend/src/services/enrichment/field_lock.rs`), nor the automatic-apply decision that consumes a lock flag computed
in advance (`backend/src/services/enrichment/policy.rs`); all three belong to the Design "Enrichment pipeline". This
subject's `lock`/`unlock` routes call that module's `lock_tx`/`unlock_tx` functions. Canonical manual writes use its
batch `locked_fields_tx` lookup before mutation. It does not own the FRBR data model (`works`, `manifestations`,
authors, or the ISBN-triggered work-rematch algorithm in `backend/src/models/work.rs`), which is the Design "Works and
manifestations data model"; this subject calls `work::rematch_on_isbn_change`, `work::find_or_create_author` and
`work::refresh_first_author_sort` without describing their internals. It does not own the two-level external-identifier
registry's provider-visibility or rating-cache concerns (`backend/src/models/external_identifier.rs`,
`backend/src/services/metadata/external_id.rs`); this subject owns only the *editing* path onto that registry (the
canonical `identifiers.<level>.<scheme>` field addressing, validation, and journal-integrated apply/clear), not the
registry's storage model or read-side visibility filtering. `cover` is out of scope: neither `apply_version` nor
`clear_field` dispatches on it, and `UpdateMetadataFields` carries no `cover` key, even though a `cover_version_id`
canonical-pointer column exists on `manifestations` for another subject to fill.

Depends on: `crate::db::acquire_with_rls` and the `manifestations`/`works` row-level-security policies (Design
"Row-level security and database context") for every route; `CurrentUser::require_not_child` and `require_scope` (Design
"Authorization axes") on every route; `routes::etag::parse_if_match` and `routes::etag::if_match_mismatch` in the HTTP
adapter, and `routes::etag::MetadataRevision`, `StrongEntityTag` and `Conditional` in the operation, for the manual
save's precondition; the `isbn` crate and `services::metadata::external_id` for field-level parsing; and
`load_genres_for_manifestations`, `load_moods_for_manifestations` and `load_tags_for_manifestations`, defined in
`services::reader` and imported through the `routes::library` re-export, to assemble the editable metadata span.

Depended on by: `GET /api/v1/books/{id}` (`backend/src/routes/library/mod.rs`), whose `services::reader::book_detail`
reads `metadata_versions` directly through `load_pending_versions` to populate the book-detail pending payload: a
dependency in the other direction from every other route this subject owns, and described only as an interface here,
since that handler belongs to the book detail subject. The Library table's cell editing calls the GraphQL
`updateMetadata` mutation.

## Structure

### State-writer census

- `works.{title,subtitle,description,language}` and the matching `{title,subtitle,description,language}_version_id`
  pointers: this subject writes them via `apply_version` (accept, revert-to-version, manual set) or `clear_field`
  (revert-to-null, manual clear), under the parent locks described below. The enrichment orchestrator
  (`backend/src/services/enrichment/orchestrator.rs`, part of the Design "Enrichment pipeline") is a second writer of
  every one of these columns and pointers, through its own scalar-apply code, under its own `SELECT ... FOR UPDATE` on
  the work row. Ingestion writes their first values through `work::upgrade_stub`.
- `manifestations.{pages,publisher,isbn_10,isbn_13,pub_date}` and their matching `*_version_id` pointers: the same
  writers as above, scoped to one manifestation instead of its work; ingestion writes their first values from the
  ingestion orchestrator. `content_rating` and `content_rating_version_id` are the one field in this family this subject
  alone writes; the enrichment orchestrator's scalar-apply code has no `content_rating` arm.
- `work_authors` rows and their `source_version_id`: this subject rebuilds the role wholesale via `delete_role_rows` +
  `insert_role_rows`, from either `apply_version`'s `contributors.*` arm or `apply_contributors_patch`. Ingestion's
  `work::upgrade_stub` inserts the first rows from extracted metadata. The enrichment orchestrator's field-apply
  dispatch has no `contributors.*` arm, so an incoming contributor observation always stays staged in
  `metadata_versions` for a human reviewer, regardless of confidence.
- `manifestation_genres`, `manifestation_moods`, `manifestation_tags` junction rows and their `source_version_id`:
  rebuilt wholesale per field by `delete_vocabulary_rows` + `insert_vocabulary_rows`, from either `apply_version`'s
  vocabulary arm or `apply_vocabulary_patch`. The enrichment orchestrator has no writer for these three tables.
- `work_external_identifiers` and `manifestation_external_identifiers` registry rows: written by
  `upsert_{work,manifestation}_identifier` / `delete_{work,manifestation}_identifier`
  (`backend/src/models/external_identifier.rs`), called from this subject's `apply_version` and `clear_field`
  `identifiers.*` arms and also called directly by the enrichment orchestrator, which upserts the same rows itself.
- `metadata_versions` rows: this subject writes them when `insert_manual_version` inserts or updates a row for a manual
  edit (PATCH set or clear on any field family), when `reject_manifestation` or `reject_versions` marks pending rows
  `rejected` with resolver metadata, and when `reopen_versions` returns rejected rows to `pending` and clears
  `resolved_by` and `resolved_at`. The enrichment orchestrator is a further writer, inserting the proposed rows this
  subject's `accept_manifestation` and `accept_versions` read and promote without inserting rows of their own.
- `field_locks` rows: written by `lock_field`/`unlock_field` and `set_field_locks` through
  `field_lock::{lock_tx,unlock_tx}` and whole-manifestation unlock deletes. The enrichment orchestrator reads this
  table, via `field_lock::is_locked_tx`, to produce the flag computed in advance that its automatic-apply decision
  consumes; neither the orchestrator nor the decision itself writes it.
- `writeback_jobs`: insert-only from this subject, via `enqueue_writeback`, once per pointer-move inside the same
  transaction as the move. The Design "Writeback pipeline" owns every other writer and every reader of this table.
- The manifestation's `enrichment_status`, `enrichment_rerun_requested`, `enrichment_attempt_count`,
  `enrichment_attempted_at`, `enrichment_retry_not_before` and `enrichment_error` columns: conditionally reset by
  `requeue_identifier_enrichment` after manual identifier writes (see Runtime behaviour); the enrichment worker is the
  other writer of these columns, out of this subject's scope.
- `works.first_author_sort_name`: recomputed by `work::refresh_first_author_sort`, called whenever an `author`-role edit
  touches `work_authors` (`apply_version`'s contributors arm and `apply_contributors_patch`, gated on `author_touched`),
  and by ingestion's `work::upgrade_stub`.

Every write above that this subject makes against `works` or `manifestations` columns runs inside a transaction that
first locks both parent rows. The review operations (`accept_manifestation`, `reject_manifestation`,
`revert_manifestation`) take one joined `FOR UPDATE OF m, w`. Save (`update_book_metadata`) takes two distinct locks
through `lock_parents`: the manifestation row, then its work row, each `FOR UPDATE`. The enrichment orchestrator takes
its own `SELECT ... FOR UPDATE` on the same row before its own scalar-apply writes. Both are ordinary Postgres row locks
on the same physical row, so a concurrent write from either subject against the same manifestation or work still
serialises against the other, even though the two lock statements are not identical. Enrichment rereads canonical
scalars under those locks before deciding whether to apply; a value committed during its provider requests stages the
observation instead of being overwritten. `lock_field` and `unlock_field` also open an RLS-scoped transaction, lock the
visible manifestation row, and mutate `field_locks` before committing, so a missing or hidden manifestation returns
`404` and a concurrent manifestation deletion cannot leave the field-lock foreign-key write as an internal error.

### Component relationships

`graphql/mutations.rs` adapts typed, presence-aware inputs to these same operations. Target version IDs are encoded
`MetadataVersion` global IDs. A save takes a non-null `ETag` baseline. Review actions take no aggregate precondition.

Selected GraphQL acknowledgement pages are materialised before commit under the operation's parent locks. Snapshot reads
batch selected pages and core revisions in one caller-scoped REPEATABLE READ transaction. Scalar-only results skip
contributor, vocabulary and identifier projection loaders. Writeback work remain part of the submitted action. HTTP
selects its complete response through the same operation. Relation pages keep their per-relation bounds and continuation
cursors, with no universal snapshot ceiling.

- `router()` registers the matched metadata pair alongside the review operations: the two review-queue `GET`s, `accept`,
  `reject`, `revert`, `lock`, `unlock`, and the `get`/`update` pair at `/api/v1/books/{id}/metadata`.
- `apply_version` and `clear_field` are the two field-dispatch cores every promotion or clear routes through: one
  `match` arm per supported canonical field, each doing the type-specific parse (ISBN checksum, `content_rating` enum,
  `pub_date` via `publication_date::normalise`), the `UPDATE` that swaps the pointer, and, for every field but an
  `identifiers.*` one, a call to `enqueue_writeback`. `EntityType::of_field` in `field_lock.rs` names a field's scope.
  Work scope decides whether a version journaled under one manifestation is a legitimate revert target for a sibling
  manifestation of the same work (`title`/`subtitle`/`description`/`language`, every `contributors.*` role, and
  `identifiers.work.*`); the per-manifestation fields (`genres`/`moods`/`tags`, `identifiers.manifestation.*`) are not.
  `accept_manifestation` never extends this sibling allowance: its row lookup matches only `mv.manifestation_id = $2`,
  so accepting a work-scoped draft is possible only from the exact manifestation that observed it, while reverting to
  the same version id from a sibling manifestation of the same work succeeds.
- `apply_contributors_patch` and `apply_vocabulary_patch` are the manual-`PATCH`-only counterparts of the
  `contributors.*` and vocabulary arms inside `apply_version`/`clear_field`: they additionally call
  `insert_manual_version` themselves (accept/revert apply a version that was already journaled) without returning
  journal pointers to the client.
- `apply_identifier_patch(es)` is the manual-`PATCH` counterpart for `identifiers.<level>.<scheme>`: it validates the
  scheme against the level (`external_id::validate_scheme_level`) before writing anything to the journal, so an unknown
  scheme or a wrong-level address produces no journal row on either the set or the clear path.
- `load_book_metadata` assembles the complete values for `get_book_metadata` and for the complete HTTP post-write
  response, pairing them with owner identities and revisions. A save compares its baseline under the parent locks
  against `metadata_revision(...).etag()`, which reads the same owner identities and revisions, so
  `MetadataRevision::etag` produces the same validator for GET, the locked comparison and the confirmed response.
- `lockable_field_scope` accepts the fields `apply_version` can write and returns their scope. `canonical_field` maps
  `"subjects"` onto `"tags"` before lock checks (`require_unlocked_fields`), `lockable_field_scope` resolution,
  `apply_version`, `clear_field`, and comparison, while vocabulary validation errors report the version's own field name
  (`subjects`). `lock_field` and `unlock_field` derive stored scope from `lockable_field_scope`, `set_field_locks` locks
  all fixed lockable matrix fields plus present `identifiers.*` fields or deletes all locks for that manifestation, and
  `reader::locked_fields` reports only rows whose stored scope matches.
- `comparison::compare` in `backend/src/services/metadata/comparison.rs` compares a source proposal value against the
  edition's canonical value and returns `Same`, `Different`, or `LessPrecise` under exact field rules: Unicode NFC and
  whitespace-run collapsing plus end trimming (without stripping markup tags), ordered exact comparison for
  contributors, calendar-date prefixes that ignore time of day (`Same` when the calendar parts match, `LessPrecise` when
  strictly coarser and matching, otherwise `Different`), ISBN-13 digit equality, integer page equality, RFC 5646
  conventional-case language equality, and case-insensitive set equality for `subjects` against `tags`.
- `accept_versions`, `reject_versions`, `reopen_versions`, `revert_fields`, and `set_field_locks` execute one
  all-or-nothing transaction per request. Batch operations validate `1..=100` unique entries, acquire sorted per-version
  advisory locks before locking the `manifestations` and `works` rows once, verify all field locks through
  `canonical_field` before writing, apply versions in caller order, invoke `work::rematch_on_isbn_change` at most once
  when any ISBN field changes, and roll back completely if any element fails.
- The Book page reads its tab from `?tab=`. Overview omits the parameter and Metadata uses `?tab=versions`. Selecting a
  tab replaces the current history entry. The route loader starts `VersionsTabQuery` for a direct Metadata URL.
  Otherwise the tab selection handler starts it with `useQueryLoader`. The loader does not run again when only the
  search or hash changes. Child accounts see Overview without the Metadata tab.
- `VersionsTab.tsx` and `MetadataMatrix.tsx` render the Metadata comparison matrix (`Current` beside each enabled API
  source, ordered `openlibrary`, `googlebooks`, `hardcover`, then alphabetically). Rows follow fixed editorial sections
  (`Cover`, `Title and people`, `Description`, `Publication`, `Subjects`, `Identifiers`); `Series` is read-only without
  a Lock toggle, and `Cover` shows the saved thumbnail dimensions alongside blank source cells. Source headers show
  match kind, confidence percentage, `Use all N`, and `Reject all` (moving `Reject all` into a menu below `720px`
  alongside source paging buttons and a section selector). Cells show a check mark when `SAME`, `Use` and `Reject` when
  `DIFFERENT`, a `Less precise` badge when coarser date prefixes match, lock notices when locked, faint `Rejected`
  labels when rejected, and `No proposal` when absent. `Highlight changes` persists
  `Viewer.metadataReviewPreferences.highlightChanges` (`updateMetadataReviewPreferences`) and highlights added text in
  `DIFFERENT` cells with `diffWords`. Removable chips let curators drop unwanted contributors or subjects before `Use`
  (`acceptMetadataVersion` when untouched, `MetadataMatrixPartialSaveMutation` when trimmed). Each `Use`, `Use all`,
  `Reject`, `Reject all`, or inline edit displays its outcome and a session-local `Undo` (`revertMetadataField`,
  `revertMetadataFields`, or `reopenMetadataVersions`). `Lock all` and `Unlock all` drive `setMetadataFieldLocks`. Below
  the matrix sit the File record (`format`, size, managed path, ingestion, enrichment, and validation status) and links
  to other visible editions.
- Selecting any editable `Current` value opens `CurrentValueEditor.tsx` in place, loading `CurrentValueEditorQuery` and
  tracking one shared `editingField` hold across the matrix. While that editor is open, `Use`, `Use all`, `Lock all`,
  the edited row's lock toggle, other `Current` edit triggers, and `Undo` after `Use` or editing stay disabled beside
  the reminder `"Save or cancel <Field> to make other changes"`, while `Reject`, other rows' lock toggles, `Unlock all`,
  and `Highlight changes` remain active. Saving sends touched changes with the opening `etag`
  (`CurrentValueEditorSaveMutation`); clearing an optional populated value opens an inline confirmation panel beside the
  editor and returns focus to the editor on cancel. A `FieldsLocked` refusal updates `lockedFields` through
  `CurrentValueEditor_locks` with `@updatable`, and a `StaleBaseline` refusal keeps the typed input and opening
  validator beside `"This book's metadata was updated while you were editing. Your text is kept."` until `Reload`
  fetches a fresh revision.

### Three distinct review-queue reads

- `GET /api/v1/manifestations/{id}/metadata` (`load_versions`) selects every `metadata_versions` row for the given
  `manifestation_id` at any status (`pending` or `rejected`), with no join to `manifestations` at all.
- `GET /api/v1/works/{id}/metadata` selects across every manifestation of a work, also at any status, but its query
  joins only `manifestations` to reach `m.work_id = $1` (a column on `manifestations` itself, so no join to `works` is
  needed): a join that puts that table's own row-level-security policies in the query plan, unlike the
  manifestation-scoped read above.
- Selecting Metadata loads `VersionsTabQuery`, whose `VersionsTab_counts`, `MetadataMatrix_manifestation`, and
  `VersionsTab_editions` fragments populate the source comparison matrix, section counts, and paginated sibling
  editions. `MetadataVersion.newValue` returns a union member for text, a signed integer, a list of strings, series
  details, or contributor names. `status` is a review-status enum (`PENDING` or `REJECTED`). Field names, source names,
  and comparisons (`MetadataComparison`) are strings. Basic detail reads select only `pendingCount`. The HTTP
  book-detail representation uses `load_pending_versions` and its `MAX_PENDING_VERSIONS` bound of 200.
- Each field group's section carries the id `field-<field path>`. A group whose id matches the location hash scrolls
  itself into view once it renders, below the sticky application bar.
- `MetadataVersions.pendingFields` counts the same eligible pending rows as `pendingCount`. Both values come from
  `version_set_from_sources` (through `reader::versions`), which calls `reader::source_values` and counts only each
  enabled API source's latest `status = 'pending'` row per field whose `comparison` is `Different` or `LessPrecise`. The
  Library table reads `pendingFields` with `Manifestation.lockedFields` through `LibraryTable_cell` in one batched
  RequestLoader pass per page.
- `Manifestation.metadataSources` (`reader::source_values`) loads canonical edition values (scalars, contributors,
  vocabularies, and external identifiers) in one RLS snapshot transaction alongside the latest `metadata_versions` row
  per `(manifestation, source, field_name)` across enabled `kind = 'api'` sources (excluding `cover_url` and JSON
  `null`) at either review status, pairs each row with `comparison::compare`, sets source header `matchType` and
  `confidenceScore` from the source's most recent returned row, orders sources as `openlibrary`, `googlebooks`,
  `hardcover`, then alphabetically, and short-circuits to an empty list before querying for child callers.
- `Manifestation.currentMetadataVersions` (`reader::current_version_ids`) returns each field's current canonical pointer
  (`*_version_id`, unanimous non-null `source_version_id` across junction rows, or external identifier
  `source_version_id`), and returns an empty list before querying for child callers.

## Interfaces and dependencies

- `GET /api/v1/manifestations/{id}/metadata`, `GET /api/v1/works/{id}/metadata`: review-queue reads, `MetadataRow`
  shaped, `read` scope, `require_not_child`.
- `POST /api/v1/manifestations/{id}/metadata/accept` (`VersionPayload`), `.../reject` (`VersionPayload`), `.../revert`
  (`RevertPayload`): `write` scope, `require_not_child`.
- `POST /api/v1/manifestations/{id}/metadata/lock`, `.../unlock` (`LockPayload`: `field_name`, `entity_type`): `write`
  scope, `require_not_child`. `entity_type` must equal the field's scope. The GraphQL `lockMetadataField` and
  `unlockMetadataField` inputs carry only `id` and `fieldName`.
- `Manifestation.lockedFields` returns the field paths of a visible manifestation's enforced locks.
  `MetadataVersions.pendingFields` returns `{ fieldName, count }` for each field with undecided source proposals
  (`pending` and not `SAME`), in field-path order, and is empty for a child account. `Manifestation.metadataSources`
  returns latest API source rows and comparisons (`MetadataComparison`), and `Manifestation.currentMetadataVersions`
  returns `{ fieldName, versionId }` pointers. Both return empty lists for a child account.
- Batch and review GraphQL mutations (`acceptMetadataVersions`, `rejectMetadataVersions`, `reopenMetadataVersions`,
  `revertMetadataFields`, `setMetadataFieldLocks`): `WriteScope` and `require_not_child`, returning `manifestation` with
  look-ahead `metadata` selection. `setMetadataFieldLocks` locks all lockable matrix fields plus present `identifiers.*`
  fields (excluding `cover` and `series`) or clears every lock for the manifestation.
- `GET /api/v1/books/{id}/metadata` (`read` scope) / `PATCH /api/v1/books/{id}/metadata` (`UpdateMetadataFields` in,
  `UpdateMetadataResponse` out, `write` scope): the matched editable-metadata pair; `PATCH` additionally requires an
  `If-Match` header whose grammar and status contract belong to "Conditional requests and optimistic concurrency".
- Browser review and editing use generated GraphQL operations through the account-scoped Relay environment. The GraphQL
  network boundary attaches CSRF and validates selected matched responses before publication. The HTTP adapters share
  the same domain operations and conditional-write contracts.
- `enqueue_writeback` is this subject's one call into the writeback pipeline's interface: an
  `INSERT INTO writeback_jobs (manifestation_id, reason, field_name)`, retaining the changed field and the `"cover"` or
  `"metadata"` reason.

## Data and state

`metadata_versions.submitted_by` identifies the manual submitter separately from `resolved_by` and `resolved_at`, which
record mutable review activity. The exact insertion-time `observation_key` hashes the JSONB value, including array
order, match method and submitting user. Edition, source and field complete uniqueness. `value_hash` retains normalised
value comparison for enrichment. Runtime UPDATE grants exclude observation meaning and its key. Account deletion can
clear the submission reference without recomputing the insertion key.

- **`metadata_versions`.** One row per observed (manifestation, source, field, value) combination, with duplicates
  suppressed on `(manifestation_id, source, field_name, observation_key)`. `status` is a two-value enum, `pending` or
  `rejected`; there is no `applied`/`accepted` value. A row promoted to canonical keeps `status = 'pending'`: promotion
  is recorded solely by a `*_version_id` pointer column (or a junction row's `source_version_id`) referencing the row's
  id, never by the enum. Rows accumulate without limit; nothing in this subject deletes one. The table carries no
  row-level-security policy of its own (see Security and operations).
- **`field_locks`.** One row per `(manifestation_id, entity_type, field_name)` (its primary key), recording the locking
  user (`locked_by`, nullable) and timestamp. `entity_type` is `work` for `title`, `subtitle`, `description`,
  `language`, every `contributors.*` role and `identifiers.work.*`, and `manifestation` for every other lockable field.
  A duplicate lock is a no-op (`ON CONFLICT DO NOTHING`); an unlock of a non-existent lock reports `false` back to the
  route, which the route turns into `404`. Also carries no row-level-security policy.
- **Canonical pointers.** Each editable scalar field on `works` or `manifestations` has a matching nullable
  `*_version_id` column; `NULL` means the field has never been set through this journal (or has been cleared). Each
  vocabulary junction row and each `work_authors` row carries its own `source_version_id` instead of a shared column.
- **`enrichment_rerun_requested`/`enrichment_status` etc.** Touched only when a manual identifier edit lands
  (`apply_identifier_patches`): if the manifestation's enrichment is not `in_progress`, its status resets to `pending`
  with the attempt count, attempted-at, and error columns cleared, so the edit's new identifier is available to the next
  enrichment run without an artificial backoff wait; if a run is `in_progress`, only the `enrichment_rerun_requested`
  flag is set (see Runtime behaviour).

## Runtime behaviour

### Metadata review and ordinary editing

Manual edits, acceptance and reversion validate title and language before canonical promotion through the shared
metadata admission functions. A supplied title empty after stripping ASCII whitespace is refused. Explicit title and
language clears are refused. Language must be a string accepted by `oxilangtag` 0.1.6
`LanguageTag::parse_and_normalize`, which checks RFC 5646 syntax without registry validation and places an admitted tag
in RFC 5646 conventional case via `normalise_language`. Canonical writes in `apply_version`, ingestion
(`work::upgrade_stub`), and enrichment (`orchestrator::apply_field`) store the normalised tag, while raw file, provider,
and manual observations stay unchanged in `metadata_versions`. A refusal rolls back canonical values, journal entries
and scheduled writeback work. Raw file and provider observations can remain in the journal without promotion.

`pub_date` is nullable bibliographic text. `PATCH`, accept and revert validate through the shared publication-date
validator before canonical writes. Reads preserve the accepted precision and spelling. An omitted `PATCH` key retains
its value; explicit `null` clears it. Matrix cells format `publicationDate` from its literal calendar prefix (`YYYY`,
`YYYY-MM`, or `YYYY-MM-DD`) in the viewer's locale and display invalid values as written. The in-place `Published`
editor opens with the literal calendar prefix so editing drops any stored time of day, sends `null` when cleared, leaves
unknown dates empty, and displays format examples (`Use 2025, 2025-04 or 2025-04-10. Leave empty if unknown.`) below the
text field. For `Authors` and `Subjects`, `CurrentValueEditor` opens `CurrentValueEditor_opening.authors` and `tags` as
removable chips in `TypeaheadMultiSelect` (`authorSuggestions` and `tagSuggestions`, with opt-in item creation that
keeps commas and chip order intact), while an empty `Pages` input sends `null` and non-positive integers fail before
submission. Unchanged submissions close the editor without sending a request. `CurrentValueEditor` submits uncontrolled
fields through React Aria `<Form action={...}>` with `useActionState` wrapping Relay `useMutation`, returning submitted
values and server `validationErrors` so `FieldError` displays refusals while keeping the user's draft for retry. While
saving or reloading, editor inputs stay read-only and non-editor metadata-writing controls stay held by `editingField`.
On `StaleBaseline`, the draft and opening validator remain mounted beside
`"This book's metadata was updated while you were editing. Your text is kept."` until `Reload` replaces them from one
fresh revision; a failed reload retains the draft. A reload that finds the book no longer visible shows Book detail's
not-found state. Clearing a populated field opens an inline confirmation panel beside the editor, and cancelling returns
focus to the editor. Refused `Use` or `Use all` writes leave canonical values unchanged and display the refusal beside
the matrix cell or column header.

**An operator edits publisher and clears publication date in the comparison matrix.**

1. Selecting `Publisher` in the `Current` column starts `CurrentValueEditorQuery` and captures its opening revision via
   `OpeningReader` (`CurrentValueEditor_opening`) as the Design "Conditional requests and optimistic concurrency"
   describes
   ([Client editing baselines](../../api/design/0007-conditional-requests-and-optimistic-concurrency.md#client-editing-baselines)).
2. Submitting the React Aria `Form` sends only the changed field and its starting baseline through
   `CurrentValueEditorSaveMutation` (`updateMetadata`). A transport retry keeps both.
3. The GraphQL resolver parses the supplied strong baseline and calls `editing::update_book_metadata`. The operation
   opens `acquire_with_rls_read_committed` and locks the manifestation and then its work. Hidden or missing identities
   produce the `NotFound` member.
4. Under those locks, `metadata_revision(...).etag()` recomputes the current tag and compares it to the supplied
   baseline. A mismatch returns the `StaleBaseline` member before semantic patch validation. The HTTP adapter maps the
   same refusal to `412`.
5. Once the precondition holds, the operation rejects an entirely-empty patch, which GraphQL returns as the
   `MetadataInvalid` member and HTTP as `422`. It collects every touched scalar, vocabulary, contributor-role and
   identifier key and checks those keys against the target edition's locks in one query, using `EntityType::of_field`
   for ownership. Any matching lock refuses the request before journal, canonical or writeback writes: GraphQL returns
   the `FieldsLocked` member with the refused `fields`, and HTTP returns `409` `field-locked` with `locked_fields`. It
   then dispatches each touched family in turn: scalars through `apply_scalar_patch_field` (ISBN fields normalise and
   checksum-validate first), vocabularies through `apply_vocabulary_patch`, contributors through
   `apply_contributors_patch`, and identifiers through `apply_identifier_patches`. Every family journals via
   `insert_manual_version` before it applies or clears. The journal rows, canonical changes and writeback enqueues share
   one transaction, so a later family's failure rolls all of them back together. Writeback enqueue granularity differs
   by family: each scalar and each vocabulary field enqueues its own job as it applies, `apply_contributors_patch`
   journals one `contributors.<role>` version per role touched but calls `enqueue_writeback` once for `contributors`
   after its role loop, and the identifier family never enqueues.
6. If an ISBN field was touched, `work::rematch_on_isbn_change` runs before the response is assembled.
7. The operation materialises the selected matched acknowledgement inside the transaction. The response contains its
   aggregate validator and selected canonical fields. HTTP returns its complete canonical response.
8. The save response spreads `CurrentValueEditor_opening`, `BookPage_book`, `VersionsTab_counts`,
   `MetadataMatrix_manifestation`, and `LibraryTable_cell` through the manifestation. Relay links the new revision with
   the values the retained table reads, closes the inline editor, and updates the `Current` cell and comparison states.
   Single and batch `Use`, `Reject`, `Reopen`, and `Undo` mutations publish the same matrix fragments and maintain
   per-cell or per-column outcomes locally. A refusal or failed review invalidates the manifestation record so Book and
   matrix readers refetch.
9. Successful cell saves, table saves, `Use`, `Use all`, and their `Undo` actions pass changed field names to the
   Library visit owner, while `Reject`, `Reject all`, and reopening rejected versions invalidate `needsReview`. Table
   saves publish the edition's ISBN values and mismatch flag and invalidate its review record. Book detail and the
   matrix read that record, refreshing the badge and comparison states after a table edit. For shared metadata changes,
   the browser invalidates the Work record so Book detail, matrix rows, and editor queries refetch. Reopening a sibling
   edition fetches the current badge, source comparisons, or editing revision as needed. The Library visit owner also
   refreshes retained connections containing sibling editions.

**Accepting a pending enrichment draft (the Metadata tab's Accept button) for `isbn_13`.**

1. Accept and reject open Read Committed RLS transactions and acquire a transaction advisory lock keyed by the version
   ID in the metadata-review namespace before accessing the version. Acceptance reads eligibility in a subsequent
   statement, so a rejection committed while it waits is visible. The lock lasts through commit or rollback; it
   serialises these two endpoints for one version, not metadata updates generally. If acceptance commits first,
   subsequent rejection still succeeds without undoing the canonical value or its queued writeback. Rejection locks the
   visible manifestation and its work before updating the journal, as manual PATCH does. Submission attribution and
   current confidence participate in field identity; review actor and status changes do not.
2. `accept_manifestation` selects only a `pending` version for the requested manifestation and locks the manifestation
   and work (`FOR UPDATE OF m, w`) in the same query. A missing, mismatched, or already-rejected version returns `404`,
   or `NotFound` over GraphQL: none identifies an eligible draft for this operation. The Metadata tab refreshes book
   details after failed acceptance to reconcile stale drafts. Acceptance leaves review status `pending`; canonical
   pointers record promotion. Repeated acceptance is allowed. File-backed changes schedule durable writeback in the
   canonical transaction.
3. The target edition's field lock is checked before promotion, including for a field owned by the shared work. A
   matching lock refuses the action with `409` `field-locked`, or `FieldsLocked` over GraphQL. `apply_version` rejects
   the row outright if its `new_value` is JSON `null` (a manual-clear audit row, never a draft eligible for promotion),
   `422`. ISBN promotion parses the supplied format through the `isbn` crate, requires a `978` or `979` prefix for
   ISBN-13, and normalises the value before the `UPDATE ... RETURNING` swaps the pointer. Invalid values return
   field-keyed `FieldValidation`; accepting or reverting a raw provider observation uses the same gate.
4. Because the field is an ISBN, `work::rematch_on_isbn_change` runs before commit to refresh the possible-duplicate
   pointer while preserving work membership.
5. `enqueue_writeback` inserts a `writeback_jobs` row in the same transaction the pointer moved in.

**Reverting a field, to a specific version versus to null.**

Both branches acquire a Read Committed RLS transaction, lock the target manifestation and work, and check the field
against that edition's locks before any mutation. A matching lock refuses either branch with `409` `field-locked`.

- **Revert-to-version** (`RevertPayload.version_id = Some(vid)`): the same-manifestation match is used unless
  `EntityType::of_field` says the field is work-scoped, in which case a version journaled under any sibling
  manifestation of the same work is also accepted; `apply_version` then runs exactly as the accept path's step 2-4.
- **Revert-to-null** (`version_id: None`): `clear_field` nulls the canonical column and its pointer, returning what the
  pointer held before. `title`, `language` and `contributors.author` refuse this (`422`), a work's required text and its
  author list cannot become empty through this path. `enqueue_writeback` still runs for every field that can be cleared
  but `identifiers.*`.

Either revert branch leaves the field's canonical column and pointer as the sole record of what is current:
revert-to-version copies the targeted `metadata_versions` row's value onto the canonical column and moves the pointer of
`*_version_id` (or the junction rows' `source_version_id`) to that row's id, whatever that row's own `status` reads;
revert-to-null sets both the canonical column and its pointer to `NULL`. Neither branch changes any `metadata_versions`
row's `status`, so the version that was canonical before the revert, and every other pending or rejected draft for the
field, stays in the journal unchanged. Pending drafts remain available to a subsequent accept or revert; rejected drafts
remain available to a subsequent revert.

ISBN reverts and clears refresh the candidate pointer before commit. Each ISBN field changes independently; clearing one
leaves its counterpart intact. Individually valid, non-equivalent pairs can be saved. The detail and editable metadata
responses derive `isbn_mismatch` from their returned canonical pair, with false for either value absent.

Book detail and the Metadata tab display the saved ISBN mismatch beside the ISBN pair. Both client reads select
`isbnMismatch`; each surface reads its own query rather than computing a warning from drafts. A successful save or
accept acknowledges `isbnMismatch` with the Book detail fields and the new revision, so correction or clearing removes
the warning from Book detail and the matrix. Native `FieldError` associations display ISBN refusals beside the in-place
editor and retain submitted values for correction. A valid mismatch remains savable.

The table uses typed Relay mutation outcomes. A failed save shows one dismissible notice. A stale refusal refreshes the
visit so a new edit uses the current value and validator. Relay normalises acknowledged values. The visit owner
invalidates connections that sort or filter by the changed field or contain another edition of a changed work.

**A manual identifier edit while enrichment is `in_progress`, for the same manifestation.**

`apply_identifier_patches` delegates to `requeue_identifier_enrichment`, which inspects the manifestation's current
`enrichment_status` in the same `UPDATE` that resets it. An `in_progress` row is never flipped back to `pending` here:
the active worker still owns its claim, and making the row newly eligible would let a second worker start against the
same manifestation concurrently. Instead only `enrichment_rerun_requested` is set; the worker's own completion
bookkeeping (owned by the Design "Enrichment pipeline") is what turns that flag into a fresh eligible row once the
in-flight run finishes, since that run's lookup keys, read once at the start, may already be stale against the edit.

**Locking or unlocking a field** (`POST .../metadata/lock` or `POST .../metadata/unlock`) opens an
`acquire_with_rls_read_committed` transaction, takes `SELECT id FROM manifestations WHERE id = $1 FOR UPDATE`, and
returns `404` when the manifestation is missing or hidden by the caller's RLS policy. Before opening it,
`lockable_field_scope` refuses a field that has no editable value, and the HTTP adapter's `entity_type` must equal the
field's scope. It then calls `field_lock::{lock_tx,unlock_tx}` with the derived scope on the same transaction before
committing. Lock insertion is idempotent (`ON CONFLICT DO NOTHING`); unlock reports `404` when the visible manifestation
has no matching lock.

**Lock and draft state in the Library table.** Each Title, Subtitle, Authors, ISBN and Pages cell shows a lock toggle
and, when its field has pending drafts, a link to that field's group on the Book page's Metadata tab
(`/b/:id?tab=versions#field-<field path>`). A locked cell always shows its toggle; an unlocked cell shows it while the
cell is hovered or holds focus, and always on a coarse pointer. A locked cell's editor does not open. Each toggle
commits `lockMetadataField` or `unlockMetadataField` from its own cell (`cells.tsx`), and both responses spread
`LibraryTable_cell`. The toggle ignores presses while its own request is in flight, and a refusal or failure reaches the
table's single inline notice through `useCellEdit`.

## Failure and recovery

- `AppError::FieldLocked` (`409` or `FieldsLocked`) reports canonical keys in `locked_fields` when the target edition
  protects any touched field (including a `tags` lock blocking a `subjects` proposal). The entire singular or batch
  request is refused before journal, canonical or writeback mutation. PATCH preconditions are checked first; Accept
  requires an eligible pending version, and Reject and Reopen are permitted on locked fields.
- Batch mutation bounds and atomic rollback: `accept_versions`, `reject_versions`, `reopen_versions`, and
  `revert_fields` require `1..=100` unique IDs or distinct canonical fields, returning `AppError::Validation`
  (`validation` error or `MetadataInvalid`) on bad counts or duplicates. Missing versions, sibling mismatches, or
  versions in the wrong review state (`rejected` passed to accept or reject; `pending` passed to reopen) fail the entire
  transaction with `AppError::NotFound`. Any `apply_version` or `clear_field` validation failure mid-batch (such as a
  `subjects` list exceeding 50 terms after an earlier field succeeded) maps to `MetadataInvalid` keyed by the version's
  field name and rolls back every canonical, pointer, and writeback change in that transaction.
- `AppError::IfMatchRequired` (`428`) when `PATCH /api/v1/books/{id}/metadata` carries no `If-Match`; a malformed or
  policy-refused header (wildcard, weak tag, tag list, repeated header) is `AppError::MalformedHeader` (`400`); a
  non-matching tag is `AppError::IfMatchMismatch` (`412`, carrying the current tag). All three are evaluated before
  request-body validation.
- Publication and ISBN refusals use `AppError::FieldValidation` (`422`) with the registered validation type and a
  message keyed by the submitted field (`pub_date`, `isbn_10` or `isbn_13`). The entire metadata transaction rolls back,
  including journal, pointer and job writes.
- `AppError::Validation` (`422`) covers: an entirely empty `PATCH` body; an attempt to clear `title`, `language` or
  `contributors.author`; a supplied blank title or malformed language; an author-role rewrite that would leave a
  previously-authored work with zero authors; an over-cap or duplicate contributor/vocabulary/identifier list; an
  unknown vocabulary/role/scheme, or an identifier whose scheme does not belong to its stated level; a malformed
  identifier value; accepting a `null`-valued audit row directly; and a lock or unlock of a field that cannot be locked,
  or whose `entity_type` is not the field's scope. GraphQL returns the lock refusals as the `MetadataInvalid` member.
- The zero-authors guard is not one rule but two, with different comparisons. `apply_version`'s `contributors.author`
  arm (accept and revert-to-version) rejects whenever the role's post-write count is zero, with no reference to what it
  was before, so it also blocks re-promoting an old author list onto a work that has no author by design.
  `apply_contributors_patch` (the manual `PATCH`) rejects only when the post-write count is zero *and* the pre-write
  count was greater than zero, so a manual edit may leave a stub that already has no author still without one (clearing
  it, or patching only `editor`/`translator`, both succeed); accept/revert cannot.
- `AppError::NotFound` (`404`) for a missing or RLS-hidden manifestation or work on any route that joins one, for a
  version id that does not belong to the manifestation or eligible sibling named in the request, and for `unlock` when
  no matching `field_locks` row exists.
- `accept_manifestation` filters the target version at `status = 'pending'`; `revert_manifestation` accepts a target
  version at either status so it can restore a prior journal entry. `reject_manifestation` does not check whether the
  row it is marking `rejected` is the field's current canonical pointer. Canonical state is carried entirely by the
  pointer columns and junction `source_version_id`s, never by this enum, so a pointer can reference a
  `metadata_versions` row whose `status` reads `rejected`.
- A `field_locks` row protects the target edition against PATCH, Accept, Clear and historical revert as well as
  automatic enrichment. A sibling edition's lock does not prohibit a shared-work edit through another edition. Reject
  changes only proposal review state and is permitted. Lock/unlock and canonical manual decisions hold the same
  manifestation row lock through commit or rollback. Read Committed lookups see a lock committed while a writer waits.

## Security and operations

Every mutating route (`accept`, `reject`, `revert`, `lock`, `unlock`, `PATCH`) calls
`current_user.require_scope(Scope::Write)` and `current_user.require_not_child()` before touching state; the three
`GET`s call only `require_not_child()`, since authentication already refuses a credential with no scope at all. No route
in this subject distinguishes `admin` from `adult`: either role passes `require_not_child`. A child account therefore
cannot reach any of this subject's routes that mutate it regardless of the scopes its credential carries, because
`require_not_child` (`backend/src/auth/middleware.rs`) is checked independently of `require_scope` and rejects a child
caller with `Forbidden` before a handler writes anything; the three review-queue `GET`s refuse a child caller on the
same basis, and the book-detail read outside this subject returns a child caller an empty pending list rather than the
proposals it cannot act on.

`metadata_versions` and `field_locks` carry no row-level-security policy of their own: neither table appears in either
migration that enables row-level security. This subject's visibility rests on two things instead: `require_not_child` on
every route, and, for `GET /api/v1/works/{id}/metadata`, the join through `manifestations`, whose own policies (Design
"Row-level security and database context") filter which manifestations the join can reach. The manifestation-scoped
review read (`GET /api/v1/manifestations/{id}/metadata`) queries `metadata_versions` directly with no join, so no policy
filters it there; because the `manifestations` policies already admit every row to an `adult` or `admin` caller, and
this subject refuses every other caller outright, that absence of a join-side filter selects the same rows a filtered
join would have.

`lock_field` and `unlock_field` use `acquire_with_rls`, resolve the manifestation through its RLS policy, and hold its
row lock while `field_lock::{lock_tx,unlock_tx}` mutates the unprotected `field_locks` table. The visibility check and
mutation share one transaction, so the foreign-key write cannot race a concurrent manifestation deletion.

Every field-dispatch `match` in `apply_version` and `clear_field` compares the caller-influenced field name against
fixed string literals (or, for `identifiers.*`, against the registry's own scheme list via
`external_id::validate_scheme_level`); no field name, scheme, or value is ever interpolated into SQL text. Contributor
names, vocabulary terms, and identifier values are bounded (`MAX_CONTRIBUTOR_NAME_CHARS` = 500,
`MAX_CONTRIBUTORS_PER_ROLE` = 100, `MAX_VOCABULARY_TERM_CHARS` = 100, `MAX_VOCABULARY_TERMS_PER_FIELD` = 50,
`MAX_IDENTIFIERS_PER_LEVEL` = 64) before any database round trip that writes them.
