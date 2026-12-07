---
type: DESIGN
profile-version: 1
id: "REV-DESIGN-0013"
title: "Ingestion pipeline"
satisfies:
  - "REV-REQ-0043"
  - "REV-REQ-0072"
  - "REV-REQ-0073"
  - "REV-REQ-0102"
governed-by:
  - "REV-ADR-0020"
  - "REV-ADR-0052"
---

# Ingestion pipeline

## Purpose and boundaries

Ingestion turns accepted files beneath opened ingestion authority into manifestations beneath an opened library. One
coordinator owns observation, readiness, an attempt, retry scheduling and source cleanup. EPUB validation owns archive
inspection and repair; metadata services own drafts and work matching; the shared path-claim primitive owns destination
exclusion. Input-management and retention interfaces are outside this pipeline.

## Structure

`CoordinatorHandle` in `AppState` sends typed Scan and Retry commands to `run_watcher`. Startup, watcher notifications,
manual scans and deadlines feed the same owner. The owner maintains current input snapshots, a `DelayQueue`, its keys, a
ready queue with a membership set and one active future. Blocking closures return results and never schedule work
themselves.

The copier walks source parents without following symlinks, opens a regular source and streams it into independently
owned staging beneath the library root. EPUB validation operates on that candidate. Publication moves it directly on the
same filesystem; a filesystem boundary requires independently verified staging on the actual destination filesystem.
Final publication uses the delivered contained no-overwrite primitive. Metadata naming and suffix selection consume
shared path exclusion; final registration reserves the manifestation's path claim in its transaction.

OPF parsing retains the package-identity role of each identifier and ISBN declarations from EPUB 2 schemes, EPUB 3
identifier-type refinements and ISBN URN forms. Extraction admits only identifiers explicitly declared as ISBNs by a
scheme, identifier-type refinement, or `urn:isbn:` prefix. Numeric refinement values `02` and `15` require the
`onix:codelist5` scheme; the literal `isbn` also declares an ISBN. Unlabelled and other-system identifiers do not supply
canonical ISBNs merely because their numbers pass ISBN validation. Extraction selects ISBN-10 and ISBN-13 independently,
preferring bibliographic entries over the package identifier and preserving document order within each class. The `isbn`
crate parses and normalises each value; ISBN-13 also requires a `978` or `979` prefix. Missing formats stay absent.
Drafts and initial canonical pointers refer only to the valid supplied values.

Before title/author matching, ingestion checks both formats and their comparison-only equivalents for an ISBN candidate.
A candidate causes a separate work to be created and records `suspected_duplicate_work_id`; the same call skips fuzzy
grouping. Without an ISBN candidate, title/author matching retains its existing behaviour.

## Interfaces and dependencies

`POST /api/v1/ingestion/scan` requires the existing admin scope, role and browser CSRF boundary. It returns HTTP 202
after discovery, with queued, deferred and suppressed counts and `/api/v1/dashboard/activity` as the monitor. The
response describes discovery, without promising a separately attributable batch or completed imports.

`POST /api/v1/ingestion/inputs/retries` requires admin scope, administrator role and browser CSRF protection. Its body
selects `needs_change` or `retries_exhausted`. The scheduling owner locks at most 500 current inputs in ID order through
`ingestion_input_classes`, resets their retry markers in one transaction and schedules only those snapshots.
Fingerprints, generation, observation time, attempt history and publication evidence are preserved. Readiness,
unresolved-publication exclusion and administrator/dependency admission still apply. HTTP 202 reports `queued` durable
resets and `remaining` class members, including zero counts. Queued work may still be waiting.

Retry command admission and reply share a five-second budget. A timeout or interrupted reply produces the generic
internal error response. Accepted commands finish under the owner even after the caller stops waiting; a failed response
does not establish that nothing changed. Scan retains its discovery response and wait behaviour. Both command types use
the same bounded receiver, retained across supervised coordinator runs.

`GET /api/v1/ingestion/status` requires both admin scope and administrator role. Its `blockers` list contains tagged
objects with `kind`: `paused_by_admin` has no timestamp; `dependency` carries a closed `reason` and UTC `since`;
`restarting` reflects the supervisor's coordinator restart backoff. All applicable blockers appear independently. An
empty list means no known blocker, including before the first probe completes, and makes no claim about active imports.
The handler reads the current settings cache and dependency observation and asks the supervisor for lifecycle status. It
sends no coordinator command and performs no ingestion database or filesystem work. Authentication retains its
application database dependency.

`GET /api/v1/ingestion/inputs` lists the inputs that need attention and `GET /api/v1/ingestion/inputs/counts` counts
them, both under the same admin scope and role. Each input appears once, under a primary reason class: the most severe
recorded rejection class (`unsafe_contents`, `damaged`, `invalid_structure`, `over_limits`, `unspecified`),
`needs_change` for an operational failure whose latest attempt outcome is needs-change, `retries_exhausted` for an
operational failure whose latest outcome is transient and whose recorded retry budget is spent, `format_not_accepted`
for ignored files and `duplicate` for inputs skipped because their content matches a manifestation already in the
library. An operational failure still waiting for an automatic retry is in none of these and is not listed. Secondary
rejection classes are returned in `reasons`, primary first, and never counted. Without a `reason` filter the list holds
every class except `format_not_accepted` and `duplicate`; `reason` selects exactly the inputs whose primary class it
names, so it also selects the input status. The list is ordered by id with a cursor bound to the filter, a limit clamped
to 1 through 100 and a `Link` header; the counts read ignores cursor, limit and filter and reports `attention_total` as
the sum without `format_not_accepted` and `duplicate`. Items carry the ingestion-relative path, with non-UTF-8 bytes
escaped, and the latest attempt outcome. A `duplicate` item also carries `matched`: the matched manifestation, its
current work and the work's title, read in the caller's row-level-security transaction. `matched` is null for other
classes and once the manifestation no longer exists. Stored `reason` text never leaves the server.

`LibraryFiles` supplies immutable ingestion and library directory capabilities. The ingestion database pool reads
current inputs and linked attempts and writes works, manifestations, metadata drafts and claims. Settings use the
existing singleton row, API and monotonic live cache. Tokio supplies cancellation, clock control and the deadline queue;
cap-tempfile owns independent candidates.

Normal application startup requires `DATABASE_URL_INGESTION` for the dedicated `reverie_ingestion` role. A missing,
empty or whitespace-only value fails before database pools, workers or serving, with an error naming the variable. The
application-role DSN is never substituted. One-shot administrative commands retain their own credential requirements.

## Data and state

OPF observations use the shared exact observation identity. A repeat with identical value, array order and match method
reuses its row and increments observation bookkeeping. The normalised `value_hash` remains available for cross-source
enrichment comparisons. Runtime writes preserve each observation's semantic columns even after current canonical
pointers move away, so journal entries continue to describe their original observations.

Work and manifestation inserts initialise metadata revisions at zero. Stub upgrades, canonical source pointer wiring,
contributors and identifier writes advance the affected identities through the data-model triggers in the same
registration transaction. Draft insertion alone does not advance a revision. Ingestion input observations, publication
evidence, path claims and job bookkeeping remain outside metadata identity.

`ingestion_inputs` stores a byte-preserving ingestion-relative path, full source fingerprint, generation, current
status, reason, rejection classes, optional work link, the manifestation a duplicate matched, observation and
retry-reset times, the time its retries were exhausted, completion time and removal cause. The rejection classes are a
closed list written with a rejection, most severe first, from the irrecoverable validator issues or the validator error;
a rejection recorded without them reads as `unspecified`. The `ingestion_input_classes` view maps status, latest attempt
outcome on the current generation and the exhaustion time to the single class the inputs list and counts report, and
holds only inputs that have one. The view classifies a duplicate input as `duplicate`. A duplicate's terminal write
records the matched manifestation; every other terminal write and a new generation clear it, and deleting the
manifestation sets it to null. A partial unique index permits one present input per path; a removed input keeps its
identity and history while a later arrival gets a new record. Fingerprints include device, `inode`, size, modification
time and change time.

New `ingestion_jobs` link the captured input and generation and carry a typed attempt outcome separately from the shared
job status. Old unlinked history remains readable. Terminal attempt and corresponding input updates share one
transaction, guarded by captured generation and removal state. Imported outcomes share the manifestation, work, metadata
and claim transaction. A stale attempt cannot overwrite a newer generation.

Linked attempts also carry unresolved publication evidence: library identity, exact relative name, candidate device and
`inode`, accepted SHA-256 and non-negative size. These five fields are present together, with optional paired failure
class and reason. An acknowledged evidence transaction precedes visibility. Registration clears evidence in the same
transaction as the imported outcome. A partial keyset index supports 100-row recovery pages; unresolved inputs are
excluded from new attempts.

The accepted-format set permits only EPUB, defaults to EPUB and is never empty: a database constraint, the settings
validation (422) and configuration parsing each refuse an empty set. Imported cleanup defaults to enabled and duplicate
cleanup to disabled. Other extensions, including sidecars, are independent not-accepted inputs. Rejection and
non-acceptance have no deletion option. Changes to accepted formats are observed from the existing live settings cache.
Before serving or worker startup, the settings service conditionally seeds these three fields from validated
configuration. The internal `ingestion_seeded` marker prevents restart overwrite; supplying formats or either cleanup
setting marks the row as saved, including default values. Other settings saves leave an unseeded row eligible at any
revision. The marker defaults to false regardless of existing revision. The seed advances revision and returns the
winning row from one transaction; failure stops startup.

`ingestion_enabled` is a live, persisted boolean with a database default of true. It has no environment or `Config`
field and does not participate in `ingestion_seeded`. Saving only this setting leaves the three seeded fields eligible
for their existing configuration seed. It uses the settings API's row lock, ETag precondition and monotonic cache.

The coordinator is the sole writer of a dependency observation published through a Tokio `watch` channel. The handle
retains its receiver across runs. The observation holds only `DependencyReason` and `since`, with no raw error or path.
Reasons are `database_unavailable`, `ingestion_folder_unavailable`, `library_folder_unavailable`, `library_full`,
`another_instance` and `unspecified`. Database failures use SQLx variants and outage SQLSTATE classes; folder probes
retain their ingestion or library stage, library ENOSPC identifies full storage, and advisory-lock refusal has a typed
cause. A shared failure that retains only stored text publishes `unspecified` until a typed probe refines it.

## Runtime behaviour

`work::upgrade_stub` validates title and language before canonical promotion. It refuses ASCII-blank supplied titles;
the absent-title fallback stores `Unknown` without promoting a blank observation. Language uses the shared metadata
admission parser, `oxilangtag` 0.1.6 `LanguageTag::parse_and_normalize`, for RFC 5646 syntax without registry validation
and stores admitted tags in RFC 5646 conventional case via `normalise_language`, while the `opf` journal observation
retains the raw value. A malformed observed language remains in the raw journal while the canonical language and its
version pointer remain absent. No replacement language is invented, and absent file metadata remains a conformance
defect.

Selected non-empty EPUB publication text reaches the existing `opf` journal observation before conversion. In
`commit_ingest_outcome`, the shared pure publication-date validator runs locally before the initial manifestation
canonical UPDATE. Only accepted text receives a canonical value and version pointer. Refused observations stay pending
and reviewable, with no canonical pointer; missing or blank input creates no date observation. This initial population
shares the fresh manifestation transaction, requires no provider request and enqueues no writeback. Subsequent automatic
or manual changes retain their existing atomic enqueue contract.

`Coordinator::start_attempt` reads `ingestion_enabled` from the live cache before removing a ready entry or beginning a
database attempt. A successful enabled check admits that attempt; the settings lock is released before I/O. An attempt
admitted before a concurrent disable may begin after the save. Disabling preserves ready entries, deadlines, input
state, retry budgets and pending results. Discovery, scans, readiness, finalisation, publication recovery and dependency
probes continue. Enabling does not clear a dependency pause or reset its probe backoff. The switch is not a filesystem
maintenance lock.

The first observed dependency failure records `since`. Repeated failures, retry backoff and reason refinement preserve
that timestamp and do not change admission policy. Successful recovery clears the observation. A failed run leaves its
last observation available during supervisor backoff; the replacement run resets it before its startup probe. Startup
has no checking state. Status reads can return while the owner is blocked in probing, discovery or recovery.

Discovery enumerates through ingestion capabilities and ignores names beginning with a dot and exactly `Thumbs.db`.
Directories and source parents are opened without following symlinks. Startup and admin scans enumerate the full tree;
watcher signals inspect affected names and expand affected directory trees. Finalisation refreshes only its input, and
live acceptance changes reclassify persisted inputs without another filesystem scan. Queries and observation writes use
bounded batches; unchanged observations perform no update. Only confirmed absence marks an input removed; a partial or
unreadable discovery does not infer absence. Rename creates a new input identity and retains the old record and attempt
history. Cancellation, completion and watchdog ticks are serviced ahead of queued watcher traffic.

An input needs ten seconds of observed unchanged size and modification time. Repeated signals coalesce; an admin scan
does not bypass readiness. A changed fingerprint creates a new generation and invalidates suppression. Source changes
during acquisition discard the candidate and schedule another check without waiting for another notification. Unchanged
rejected generations remain suppressed across restart.

An attempt hashes and streams the same opened source object in 64 KiB chunks, verifies the captured fingerprint and
streamed digest, and validates independent candidate bytes. Content duplication uses the immutable ingestion hash, links
the existing work and records the matching manifestation. A path collision chooses a suffix and never establishes
content equality. Validation precedes final publication. The recorded final library identity and relative path, accepted
hash and length describe the bytes actually published; the ingestion hash remains immutable. Unchanged validation reuses
acquisition evidence; repair reuses its finalised hash and size. Uncertain repair, independent destination copies and
recovery verify actual bytes. Cover warming opens that recorded location and passes the accepted handle, recorded
library identity and shared `LibraryFiles` into the detached thumbnail task. Cache authority follows that identity.
Final-name probes use the opened actual parent before evidence persistence.

Cleanup reads the current settings snapshot and rechecks the current generation and source fingerprint. A successful
source deletion records automatic cleanup and preserves attempt history. Local deletion failure preserves the completed
outcome and releases ordinary attempt ownership. A successful deletion whose database update fails retains its live
receipt for recommit. Absence without that receipt records `unattributed_disappearance`, including after restart;
absence alone cannot identify who removed a source. Historical causes remain readable. Upward pruning starts at that
deletion's parent and stops at the root. Every remaining entry must be a regular `.DS_Store` or `Thumbs.db` file before
pruning; other hidden files, sidecars, symlinks and directories preserve the directory. Ordinary empty-directory removal
preserves entries arriving during pruning. Unrelated empty directories are untouched.

## Failure and recovery

An irrecoverable EPUB discards the candidate, preserves the original and records rejection without a manifestation or
quarantine copy. An EPUB is irrecoverable when its archive is unreadable or fails a CRC-32 or size check, or when no
package document can be located and parsed: an empty archive, an archive with no `container.xml` and no `.opf` file, a
`container.xml` that names no package document, and a package document that is absent or cannot be parsed. A readable
archive with a parseable package document is not irrecoverable however many recoverable findings it carries; it
registers as `repaired` or `degraded`. A validator error that is a verdict on the file, such as a refused repair
candidate or a failed required repair, is rejected the same way, with a fixed reason that names no archive content and a
class taken from the error: a ZIP error that is not an I/O error is `damaged`, an XML or required-repair error is
`invalid_structure`, and a refused candidate takes the classes of its own irrecoverable issues, or `invalid_structure`
when it has none. A validator error that is a fault in Reverie's own storage, an I/O error or an uncertain publication,
is not a verdict on the file: the candidate is discarded, nothing is imported, and the attempt records a transient
failure under the retry schedule below.

Each attempt has a child of the worker's shutdown token, a progress counter and typed streaming, validation and
publication phases. Source hashing and streaming check cancellation between chunks and increment progress after each
one. Phase transitions reset idle observation. There is no total-duration deadline. After 120 seconds without progress
in streaming, the owner requests cancellation. Validation and publication are protected from idle cancellation; neither
clears a previous cancellation request. Shutdown remains effective between phases. The candidate remains owned until its
blocking closure returns, then cancellation preserves the source and disposes of candidate bytes. Stall warnings begin
after five minutes without progress and repeat every five minutes until return. A kernel-blocked read cannot observe
cancellation.

Operational failures are classified before retry:

- Shared dependency means database unavailability or a failed opened-root probe, including EIO, ENOTCONN, ESTALE,
  EHOSTDOWN and destination-root ENOSPC. New attempts pause. Probes run after 30 seconds, one minute, two minutes and
  then every five minutes until healthy. Observation and readiness continue where ingestion authority permits. Completed
  results survive failed outcome commits and are recommitted on that schedule. Pause and resume each log once; shared
  failures consume no input budget.
- With healthy roots, input EIO, idle cancellation, panic, unchanged-source hash mismatch and otherwise unlisted I/O
  failures are transient. Hash mismatch first rechecks the source fingerprint; source change takes the scheduled-check
  path without a failure. Unlisted errors record their kind. Five retries after the initial attempt wait five minutes,
  30 minutes, two hours, eight hours and 24 hours, without `jitter`. The sixth transient failure exhausts the generation
  without a deadline.
- Source EACCES or EPERM, ENAMETOOLONG, non-regular files, ELOOP and unrepresentable paths need change and have no
  automatic retry. Exhausted suffix selection and confirmed database constraint or protocol errors also need change;
  serialization and deadlock errors are transient.

Retry counts use linked history since the persisted reset marker, excluding shared and interrupted outcomes. The
terminal write that records the transient outcome reaching the limit also records the exhaustion time on the input, in
the same transaction, and the scheduler suppresses an input that carries it. New generation, startup reconstruction and
admin scans reset exhausted and needs-change inputs, subject to readiness, and every reset of the marker clears the
exhaustion time; unchanged rejection suppression is preserved. These timings and budgets are internal constants.

Startup reconciles unresolved publication evidence under the session advisory lock before reclaiming interrupted
attempts. It first checks this exact attempt's imported outcome, preserving committed files even after writeback changes
their location or bytes. Otherwise, under path exclusion, confirmed absence clears evidence; an unclaimed name matching
identity, hash and size is removed and its parent synced before evidence clears. Foreign content or another owner is
preserved and records needs-change. Unavailable ownership, read, removal or required sync retains evidence and its
diagnostic without a failed terminal outcome. Healthy unrelated inputs continue; the affected input is reconsidered on
startup, admin scan, dependency resumption or a relevant signal. Shared failures use the global probe schedule, and a
fresh shared failure during recommit keeps the pause.

Shutdown records no new terminal outcome. The shared 30-second drain budget does not impose an attempt duration deadline
or cancel a kernel read. Acknowledged evidence survives close/sync errors, cancellation, panic and ambiguous
registration. Live recovery may register retained accepted metadata; startup disposes of a verified unregistered file
and reclaims its attempt without consuming transient budget. Evidence is resolved before a replacement name is selected.

Disposal removes destination parents created by the attempt only while their identity matches, they remain empty and no
committed owner requires them. Opened-parent removal stops at retained entries, filesystem boundaries and the library
root. Pre-existing directories and library metadata files are preserved.

## Security and operations

Library and ingestion capabilities are acquired before serving; no quarantine authority exists. Source acquisition
refuses symlink parents and non-regular files. Independent staging prevents repair from mutating a source shared through
a hardlink. Shared path exclusion protects publication, registration and cleanup across ingestion and writeback.

Bulk retry commands carry the requesting user UUID, a server-generated request UUID and sanitised client metadata.
Immediately after the reset transaction commits, the owner emits a structured `bulk_retry` event with
`outcome=committed`, target, reason class and queued/remaining counts. This event survives a caller timeout or a later
scheduling failure. Client IP resolution uses the configured trusted-header boundary; user-agent text has control
characters removed and is capped at 256 characters. Credentials, session identifiers, input paths and failure text are
excluded.

The coordinator logs pause, resume, failures and stalled attempts. The activity endpoint exposes attempt history. The
inputs list names retained originals by ingestion-relative path to administrators only, and exposes failure reasons as
closed classes. Operators manage retained originals on disk and request another scan after correction. An outage can
strand eligible inputs until probes succeed; a blocked read can delay process shutdown. Abrupt termination can leave
temporary directories, and no scavenging is supplied. Local tests do not establish NAS server durability.
