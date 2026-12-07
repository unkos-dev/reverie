//! Per-manifestation enrichment flow.
//!
//! * Load canonical current state + enabled sources.
//! * Build a `LookupKey` (ISBN preferred, title+author fallback).
//! * Parallel fan-out to every enabled source, bounded by the fetch budget.
//! * Write each source's raw response to `api_cache`.
//! * Upsert one `metadata_versions` journal row per field result.
//! * Compute per-field quorum.  Call [`policy::decide`] with the lock + pending
//!   state already resolved.
//! * For any `Decision::Apply` on a scalar field: UPDATE canonical column +
//!   `*_version_id` pointer inside the transaction.  On ISBN changes call
//!   [`crate::models::work::rematch_on_isbn_change`] immediately.
//!
//! This orchestrator does not download covers; sources that report cover
//! URLs surface them as `cover_url` observations, and nothing fetches them
//! yet.

use secrecy::ExposeSecret;
use std::sync::Arc;
use std::time::Duration;

use anyhow::anyhow;
use futures::stream::{FuturesUnordered, StreamExt};
use sqlx::{Connection, PgConnection, PgPool, Postgres, Transaction};
use tokio::time::{Instant, sleep, timeout_at};
use tracing::{info, warn};
use uuid::Uuid;

use crate::config::Config;
use crate::models::enrichment_failure::FailureClass;
use crate::models::external_identifier::{
    IdentifierLevel, get_manifestation_identifier, get_work_identifier,
    upsert_manifestation_identifier, upsert_work_identifier,
};
use crate::models::external_rating;
use crate::models::work;
use crate::services::enrichment::cache::{self, ApiCacheKind, CacheTtls};
use crate::services::enrichment::confidence;
use crate::services::enrichment::field_lock::{self, EntityType};
use crate::services::enrichment::http::api_client;
use crate::services::enrichment::lookup_key;
use crate::services::enrichment::policy::{self, Decision, PolicyInputRow};
use crate::services::enrichment::sources::{
    LookupCtx, LookupKey, LookupOutcome, MetadataSource, SourceError, SourceResult,
    google_books::{self, GoogleBooks},
    hardcover::{self, Hardcover},
    is_fetchable_scheme,
    open_library::{self, OpenLibrary},
};
use crate::services::enrichment::value_hash;
use crate::services::metadata::external_id;

/// Outcome of a single [`run_once`] call.  Returned to the queue layer so it
/// can drive retry/skipped state transitions.
#[derive(Debug, Clone)]
pub struct RunOutcome {
    /// Manifestation that was enriched.
    pub manifestation_id: Uuid,
    /// Number of fields promoted to canonical in this run.
    pub applied: usize,
    /// Number of fields left as pending (awaiting review) in this run.
    pub staged: usize,
    /// Number of fields skipped because a user lock was active.
    pub skipped_locked: usize,
    /// Per-source error details for sources that did not return results.
    pub source_failures: Vec<SourceFailure>,
    /// Set to `true` when an `ISBN` change triggered a duplicate-work suspicion.
    pub duplicate_suspected: bool,
}

/// A source-level error captured during [`run_once`].
#[derive(Debug, Clone)]
pub struct SourceFailure {
    /// Source that failed (e.g. `"openlibrary"`).
    pub source_id: String,
    /// Human-readable error description.
    pub error: String,
    /// Populated when the source reported `HTTP 429`.  The queue uses this to
    /// schedule the next retry attempt.
    pub retry_after: Option<Duration>,
    /// `true` if the error was non-retryable (4xx other than 429).
    pub terminal: bool,
    /// Closed class persisted in place of the error text.
    pub class: FailureClass,
}

/// Snapshot of canonical field state + lookup key, shared between
/// [`run_once`] and [`crate::services::enrichment::dry_run`].
#[derive(Debug)]
pub struct Snapshot {
    /// Manifestation whose fields are being enriched.
    pub manifestation_id: Uuid,
    /// Parent work of the manifestation.
    pub work_id: Uuid,
    /// Every eligible lookup key in total priority order: ISBN first, then
    /// registry ids for the API-capable schemes (provider `base_priority`
    /// descending, fixed provider precedence on ties, manifestation-level
    /// before work-level, value-lexicographic last), then title/author.
    /// Empty when nothing usable exists.
    pub lookup_keys: Vec<LookupKey>,
    /// Current canonical field values loaded before the fan-out.
    pub canonical: CanonicalState,
}

/// Current canonical values for the fields managed by the enrichment pipeline.
///
/// Fields are `None` when the column is `NULL` and `Some("")` when the column
/// holds an empty string.  [`is_empty_for`](CanonicalState::is_empty_for) treats
/// both as "absent" to prevent auto-fill from writing over a blank placeholder.
#[derive(Debug, Default, Clone)]
pub struct CanonicalState {
    /// Work-level title (`works.title`).
    pub title: Option<String>,
    /// Work-level description (`works.description`).
    pub description: Option<String>,
    /// Work-level `BCP 47` language tag (`works.language`).
    pub language: Option<String>,
    /// Manifestation-level publisher string.
    pub publisher: Option<String>,
    /// Manifestation-level publication text at its supplied precision.
    pub pub_date: Option<String>,
    /// Manifestation-level `ISBN-10`.
    pub isbn_10: Option<String>,
    /// Manifestation-level `ISBN-13`.
    pub isbn_13: Option<String>,
    /// Work-level subtitle (`works.subtitle`).
    pub subtitle: Option<String>,
    /// Manifestation-level page count (`manifestations.pages`).
    pub pages: Option<i32>,
    /// Active external-identifier slots for the manifestation and its work,
    /// keyed by canonical field name (`identifiers.<level>.<scheme>` =>
    /// `external_id`). Loaded so `is_empty_for` reports a populated registry
    /// slot as non-empty; without it every identifier observation would
    /// `AutoFill` over an existing value instead of staging for review.
    pub identifiers: std::collections::HashMap<String, String>,
}

impl CanonicalState {
    /// Returns `true` when the canonical slot for `field` is absent or blank.
    ///
    /// Both `None` and `Some("")` are treated as empty so that stub titles
    /// (inserted as `""` by `work::create_stub`) do not block auto-fill.
    #[must_use]
    pub fn is_empty_for(&self, field: &str) -> bool {
        fn blank(v: Option<&str>) -> bool {
            v.unwrap_or("").is_empty()
        }
        match field {
            "title" => blank(self.title.as_deref()),
            "description" => blank(self.description.as_deref()),
            "language" => blank(self.language.as_deref()),
            "publisher" => blank(self.publisher.as_deref()),
            "pub_date" => blank(self.pub_date.as_deref()),
            "isbn_10" => blank(self.isbn_10.as_deref()),
            "isbn_13" => blank(self.isbn_13.as_deref()),
            "subtitle" => blank(self.subtitle.as_deref()),
            "pages" => self.pages.is_none(),
            f if f.starts_with("identifiers.") => !self.identifiers.contains_key(f),
            _ => true,
        }
    }
}

/// Build the dynamic source set from `config`.  Hardcover disables itself
/// when no token is configured.
pub fn build_sources(config: &Config) -> Vec<Arc<dyn MetadataSource>> {
    let mut v: Vec<Arc<dyn MetadataSource>> = vec![
        Arc::new(OpenLibrary::new(open_library::DEFAULT_BASE_URL)),
        Arc::new(GoogleBooks::new(
            google_books::DEFAULT_BASE_URL,
            config
                .googlebooks_api_key
                .as_ref()
                .map(|secret| secret.expose_secret().to_owned()),
        )),
    ];
    let hc = Hardcover::new(
        hardcover::DEFAULT_BASE_URL,
        config
            .hardcover_api_token
            .as_ref()
            .map(|secret| secret.expose_secret().to_owned()),
    );
    if hc.enabled() {
        v.push(Arc::new(hc));
    } else {
        info!("hardcover disabled: token not configured");
    }
    v
}

#[derive(Debug, thiserror::Error)]
#[error("enrichment run exceeded time budget")]
pub(super) struct RunTimeout;

#[derive(Debug, thiserror::Error)]
#[error("enrichment claim is no longer held by this attempt")]
pub(super) struct ClaimLost;

#[derive(Debug, thiserror::Error)]
#[error("enrichment transaction cleanup failed: {0}")]
pub(super) struct CleanupFailure(#[from] pub(super) sqlx::Error);

pub(super) fn statement_millis(remaining: Duration) -> i32 {
    i32::try_from(remaining.as_millis())
        .unwrap_or(i32::MAX)
        .max(1)
}

async fn limit_statement(
    tx: &mut Transaction<'_, Postgres>,
    remaining: Duration,
) -> sqlx::Result<()> {
    let millis = statement_millis(remaining).to_string();
    sqlx::query!("SELECT set_config('statement_timeout', $1, true)", millis)
        .fetch_one(&mut **tx)
        .await?;
    Ok(())
}

async fn rollback_owned(mut tx: Transaction<'_, Postgres>) -> Result<(), CleanupFailure> {
    loop {
        match tx.flush().await {
            Ok(()) => break,
            Err(sqlx::Error::Database(error)) => {
                warn!(sqlstate = ?error.code(), "enrichment: draining interrupted statement error");
            }
            Err(error) => return Err(CleanupFailure(error)),
        }
    }
    tx.rollback().await.map_err(CleanupFailure)
}

async fn resolve_work<T>(
    tx: Transaction<'_, Postgres>,
    result: Result<anyhow::Result<T>, tokio::time::error::Elapsed>,
    deadline: Instant,
) -> anyhow::Result<(Transaction<'_, Postgres>, T)> {
    match result {
        Ok(Ok(value)) if Instant::now() < deadline => Ok((tx, value)),
        other => {
            rollback_owned(tx).await?;
            match other {
                Ok(Err(error))
                    if Instant::now() < deadline
                        && !error.downcast_ref::<sqlx::Error>().is_some_and(|error| {
                            error
                                .as_database_error()
                                .is_some_and(|error| error.code().as_deref() == Some("57014"))
                        }) =>
                {
                    Err(error)
                }
                _ => Err(RunTimeout.into()),
            }
        }
    }
}

async fn commit_transaction(
    tx: Transaction<'_, Postgres>,
    deadline: Instant,
) -> anyhow::Result<()> {
    if Instant::now() >= deadline {
        rollback_owned(tx).await?;
        return Err(RunTimeout.into());
    }
    commit_owned(tx.commit(), deadline).await
}

async fn commit_owned(
    commit: impl std::future::Future<Output = sqlx::Result<()>>,
    deadline: Instant,
) -> anyhow::Result<()> {
    commit.await.map_err(CleanupFailure)?;
    if Instant::now() >= deadline {
        return Err(RunTimeout.into());
    }
    Ok(())
}

/// Queued enrichment under a shared deadline, with owned cache writes and an
/// atomic journal, canonical and writeback transaction.
///
/// Returns early with an empty [`RunOutcome`] (zero applied/staged) when no
/// lookup key can be derived.  Individual source failures are captured in
/// [`RunOutcome::source_failures`] rather than causing an error return.
///
/// # Errors
///
/// Returns an error if the database is unreachable, the manifestation does
/// not exist, the claim identified by `claim_seq` is no longer held, or the
/// transaction commit fails.
pub async fn run_once(
    pool: &PgPool,
    config: &Config,
    manifestation_id: Uuid,
    claim_seq: i64,
    deadline: Instant,
) -> anyhow::Result<RunOutcome> {
    let sources = build_sources(config);
    run_queued_with_sources(
        pool,
        config,
        &sources,
        manifestation_id,
        claim_seq,
        deadline,
    )
    .await
}

/// [`run_once`] body taking an explicit source set, so tests can substitute
/// mock-server-backed adapters without routing mock URLs through [`Config`].
#[cfg(test)]
async fn run_once_with_sources(
    pool: &PgPool,
    config: &Config,
    sources: &[Arc<dyn MetadataSource>],
    manifestation_id: Uuid,
) -> anyhow::Result<RunOutcome> {
    let deadline =
        Instant::now() + Duration::from_secs(u64::from(config.enrichment.run_timeout_secs));
    let claim_seq = sqlx::query_scalar!(
        "UPDATE manifestations SET enrichment_status = 'in_progress', \
         enrichment_claim_seq = enrichment_claim_seq + 1 WHERE id = $1 \
         RETURNING enrichment_claim_seq",
        manifestation_id,
    )
    .fetch_one(pool)
    .await?;
    run_queued_with_sources(pool, config, sources, manifestation_id, claim_seq, deadline).await
}

pub(super) async fn run_queued_with_sources(
    pool: &PgPool,
    config: &Config,
    sources: &[Arc<dyn MetadataSource>],
    manifestation_id: Uuid,
    claim_seq: i64,
    deadline: Instant,
) -> anyhow::Result<RunOutcome> {
    let mut tx = timeout_at(deadline, pool.begin())
        .await
        .map_err(|_| RunTimeout)??;
    let result = timeout_at(deadline, async {
        limit_statement(&mut tx, deadline.saturating_duration_since(Instant::now())).await?;
        load_snapshot_on(&mut tx, manifestation_id).await
    })
    .await;
    let (tx, snapshot) = resolve_work(tx, result, deadline).await?;
    rollback_owned(tx).await?;
    if Instant::now() >= deadline {
        return Err(RunTimeout.into());
    }
    if snapshot.lookup_keys.is_empty() {
        info!(
            %manifestation_id,
            "no lookup key (missing ISBN + native ids + title/author) — nothing to enrich"
        );
        return Ok(RunOutcome {
            manifestation_id,
            applied: 0,
            staged: 0,
            skipped_locked: 0,
            source_failures: Vec::new(),
            duplicate_suspected: false,
        });
    }

    let ua = config.user_agent();
    let http = api_client(&ua);

    let ttls = CacheTtls::from_config(&config.enrichment);
    let results = fan_out_with_deadline(
        pool,
        sources,
        &http,
        &snapshot.lookup_keys,
        Duration::from_secs(config.enrichment.fetch_budget_secs),
        &ttls,
        Some(deadline),
    )
    .await?;

    let mut tx = timeout_at(deadline, pool.begin())
        .await
        .map_err(|_| RunTimeout)??;
    let result = timeout_at(deadline, async {
        limit_statement(&mut tx, deadline.saturating_duration_since(Instant::now())).await?;
        // Held to commit, so the rescuer cannot reclaim the row mid-transaction.
        sqlx::query_scalar!(
            "SELECT id FROM manifestations WHERE id = $1 \
             AND enrichment_status = 'in_progress' AND enrichment_claim_seq = $2 FOR UPDATE",
            manifestation_id,
            claim_seq,
        )
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(ClaimLost)?;
        if results.iter().any(|run| {
            run.outcome.as_ref().is_ok_and(|outcome| {
                outcome
                    .fields
                    .iter()
                    .any(|field| EntityType::of_field(&field.field_name) == EntityType::Work)
            })
        }) {
            sqlx::query_scalar!(
                "SELECT id FROM works WHERE id = $1 FOR UPDATE",
                snapshot.work_id
            )
            .fetch_one(&mut *tx)
            .await?;
        }
        let (per_field, failures) =
            apply_journal_batch(&mut tx, manifestation_id, &results).await?;
        limit_statement(&mut tx, deadline.saturating_duration_since(Instant::now())).await?;
        let canonical = apply_canonical_batch(&mut tx, &snapshot, &per_field).await?;
        limit_statement(&mut tx, deadline.saturating_duration_since(Instant::now())).await?;
        upsert_ratings(&mut tx, manifestation_id, &results).await?;
        Ok((canonical, failures))
    })
    .await;
    let (tx, (canonical, failures)) = resolve_work(tx, result, deadline).await?;
    commit_transaction(tx, deadline).await?;

    Ok(RunOutcome {
        manifestation_id,
        applied: canonical.applied,
        staged: canonical.staged,
        skipped_locked: canonical.skipped_locked,
        source_failures: failures,
        duplicate_suspected: canonical.duplicate_suspected,
    })
}

/// Route rating signals straight into the `manifestation_external_ratings`
/// cache, bypassing the journal and the policy engine entirely: ratings are
/// per-source refreshable values with no canonical to reconcile, never
/// journaled, locked, or written back. A reported rating refreshes the row;
/// a rating-capable record that omits its rating, or reports one the ratings
/// cache's own invariant rejects, removes the cached row so the projection
/// cannot serve an obsolete score indefinitely; a path that carries no
/// rating data leaves the cache untouched. There is no runtime range guard
/// here: `RatingObservation` cannot be constructed out of range, so an
/// unusable value already arrives as [`RatingSignal::Unusable`] rather than
/// as a [`RatingSignal::Reported`] value that this function would need to
/// re-check.
async fn upsert_ratings(
    tx: &mut Transaction<'_, Postgres>,
    manifestation_id: Uuid,
    results: &[SourceRun],
) -> anyhow::Result<()> {
    use crate::services::enrichment::sources::RatingSignal;
    for run in results {
        let Ok(outcome) = &run.outcome else { continue };
        match &outcome.rating {
            RatingSignal::Unknown => {}
            RatingSignal::Absent => {
                let removed =
                    external_rating::delete_rating(&mut **tx, manifestation_id, &run.source_id)
                        .await?;
                if removed {
                    info!(
                        %manifestation_id, source = %run.source_id,
                        "enrichment: rating removed by provider; cache row cleared"
                    );
                }
            }
            RatingSignal::Reported(observation) => {
                external_rating::upsert_rating(
                    &mut **tx,
                    manifestation_id,
                    &run.source_id,
                    observation,
                )
                .await?;
            }
            RatingSignal::Unusable(err) => {
                // A value the cache's invariant rejects is no evidence that
                // the cached score still holds, so drop it instead of
                // serving it until the provider next reports something
                // usable.
                let removed =
                    external_rating::delete_rating(&mut **tx, manifestation_id, &run.source_id)
                        .await?;
                warn!(
                    %manifestation_id, source = %run.source_id, rating = err.rating,
                    scale = err.rating_scale, count = err.review_count, cleared = removed,
                    "enrichment: unusable provider rating; cache row cleared"
                );
            }
        }
    }
    Ok(())
}

#[derive(Default)]
struct CanonicalBatchOutcome {
    applied: usize,
    staged: usize,
    skipped_locked: usize,
    duplicate_suspected: bool,
}

type PerFieldRows = std::collections::HashMap<String, Vec<(String, PolicyInputRow)>>;

/// Upsert one `metadata_versions` row per source result and bucket the
/// resulting `(source_id, PolicyInputRow)` pairs by field.  Source-level
/// errors are summarised into `failures` (no journal row written).
async fn apply_journal_batch(
    tx: &mut Transaction<'_, Postgres>,
    manifestation_id: Uuid,
    results: &[SourceRun],
) -> sqlx::Result<(PerFieldRows, Vec<SourceFailure>)> {
    let mut per_field: PerFieldRows = std::collections::HashMap::new();
    let mut failures = Vec::new();

    for r in results {
        match &r.outcome {
            Ok(outcome) => {
                for sr in &outcome.fields {
                    let id = upsert_journal_row(tx, manifestation_id, &r.source_id, sr).await?;
                    per_field.entry(sr.field_name.clone()).or_default().push((
                        r.source_id.clone(),
                        PolicyInputRow {
                            id,
                            value_hash: value_hash::value_hash(&sr.field_name, &sr.raw_value),
                        },
                    ));
                }
            }
            Err(err) => failures.push(summarise_failure(&r.source_id, err)),
        }
    }

    Ok((per_field, failures))
}

async fn load_scalar_canonical_under_lock(
    tx: &mut Transaction<'_, Postgres>,
    snapshot: &Snapshot,
    per_field: &PerFieldRows,
) -> sqlx::Result<CanonicalState> {
    let row = sqlx::query!(
        "SELECT publisher, pub_date, pages, isbn_10, isbn_13 \
         FROM manifestations WHERE id = $1 FOR UPDATE",
        snapshot.manifestation_id,
    )
    .fetch_one(&mut **tx)
    .await?;
    let mut canonical = CanonicalState {
        publisher: row.publisher,
        pub_date: row.pub_date,
        pages: row.pages,
        isbn_10: row.isbn_10,
        isbn_13: row.isbn_13,
        ..CanonicalState::default()
    };
    if per_field
        .keys()
        .any(|field| EntityType::of_field(field) == EntityType::Work)
    {
        let row = sqlx::query!(
            "SELECT title, subtitle, description, language FROM works WHERE id = $1 FOR UPDATE",
            snapshot.work_id,
        )
        .fetch_one(&mut **tx)
        .await?;
        canonical.title = Some(row.title);
        canonical.subtitle = row.subtitle;
        canonical.description = row.description;
        canonical.language = row.language;
    }
    Ok(canonical)
}

/// The caller holds manifestation-before-work locks through the decision and apply.
async fn canonical_empty_under_lock(
    tx: &mut Transaction<'_, Postgres>,
    snapshot: &Snapshot,
    canonical: &CanonicalState,
    field: &str,
) -> anyhow::Result<bool> {
    match external_id::parse_canonical_field(field) {
        Ok((IdentifierLevel::Work, scheme)) => {
            Ok(get_work_identifier(&mut **tx, snapshot.work_id, scheme)
                .await?
                .is_none())
        }
        Ok((IdentifierLevel::Manifestation, scheme)) => {
            Ok(
                get_manifestation_identifier(&mut **tx, snapshot.manifestation_id, scheme)
                    .await?
                    .is_none(),
            )
        }
        Err(_) => Ok(canonical.is_empty_for(field)),
    }
}

/// For each field, compute confidence per upserted row, decide via
/// [`policy::decide`], apply canonical updates inside the same transaction,
/// and trigger ISBN rematch + writeback enqueue when applicable.
async fn apply_canonical_batch(
    tx: &mut Transaction<'_, Postgres>,
    snapshot: &Snapshot,
    per_field: &PerFieldRows,
) -> anyhow::Result<CanonicalBatchOutcome> {
    let manifestation_id = snapshot.manifestation_id;
    let mut outcome = CanonicalBatchOutcome::default();

    let canonical = load_scalar_canonical_under_lock(tx, snapshot, per_field).await?;

    for (field, rows) in per_field {
        let locked =
            field_lock::is_locked_tx(tx, manifestation_id, EntityType::of_field(field), field)
                .await?;

        let canonical_empty = canonical_empty_under_lock(tx, snapshot, &canonical, field).await?;

        // Existing pending rows from prior runs (other value_hashes),
        // loaded after the work-row lock so identifier disagreement is
        // also judged against committed concurrent state.
        let existing_pending = load_existing_pending(tx, manifestation_id, field).await?;

        // quorum counts distinct rows in *this* run with the same hash.
        for (source_id, incoming) in rows {
            let quorum = u32::try_from(
                rows.iter()
                    .filter(|(_, r)| r.value_hash == incoming.value_hash)
                    .count(),
            )
            .unwrap_or(u32::MAX);
            // Pull the authoritative match_type back from the row we just
            // upserted — it may be 'isbn', 'title_author_fuzzy', or 'title'
            // depending on the source path.
            let match_type = sqlx::query_scalar!(
                "SELECT match_type FROM metadata_versions WHERE id = $1",
                incoming.id,
            )
            .fetch_one(&mut **tx)
            .await?;
            let confidence_score = confidence::score(source_id, &match_type, quorum);
            sqlx::query!(
                "UPDATE metadata_versions SET confidence_score = $1 WHERE id = $2",
                confidence_score,
                incoming.id,
            )
            .execute(&mut **tx)
            .await?;
            tracing::debug!(
                %field, source_id, quorum, %match_type, confidence_score,
                "confidence computed"
            );

            // Combine pending from this run with stored pending rows.
            let mut pending_set: Vec<PolicyInputRow> = existing_pending.clone();
            for (_, other) in rows {
                if other.id != incoming.id {
                    pending_set.push(other.clone());
                }
            }

            let decision = policy::decide(field, canonical_empty, incoming, locked, &pending_set);

            match decision {
                Decision::Apply(version_id) => {
                    if !apply_field(tx, snapshot, field, version_id).await? {
                        continue;
                    }
                    outcome.applied += 1;
                    info!(
                        %manifestation_id, %field, %version_id, source_id,
                        "enrichment: metadata.applied"
                    );
                    if field == "isbn_10" || field == "isbn_13" {
                        let rematch = work::rematch_on_isbn_change(tx, manifestation_id).await?;
                        match rematch {
                            work::RematchOutcome::NoOp => {}
                            work::RematchOutcome::Suspected { .. } => {
                                outcome.duplicate_suspected = true;
                                warn!(
                                    %manifestation_id,
                                    "enrichment: work.duplicate_suspected"
                                );
                            }
                        }
                    }
                    // Enqueue writeback in the same tx so the pointer move
                    // and file-side reflection either both commit or both roll back.
                    // External identifiers are never written back to the
                    // source file, so their applies skip the enqueue.
                    if !field.starts_with("identifiers.") {
                        enqueue_writeback(tx, manifestation_id, field).await?;
                    }
                    // Avoid re-applying on the same run when two sources agree.
                    break;
                }
                Decision::Stage => {
                    outcome.staged += 1;
                    tracing::debug!(
                        %manifestation_id, %field, source_id,
                        "enrichment: metadata.staged"
                    );
                }
                Decision::NoOp => {
                    outcome.skipped_locked += 1;
                }
            }
        }
    }

    Ok(outcome)
}

/// Load the current canonical + lookup state for a manifestation.
///
/// # Errors
///
/// Returns an error if the manifestation does not exist or the query fails.
pub async fn load_snapshot(pool: &PgPool, manifestation_id: Uuid) -> anyhow::Result<Snapshot> {
    let mut connection = pool.acquire().await?;
    load_snapshot_on(&mut connection, manifestation_id).await
}

async fn load_snapshot_on(
    connection: &mut PgConnection,
    manifestation_id: Uuid,
) -> anyhow::Result<Snapshot> {
    // `first_author` must be the display-form `a.name`, not the denormalized
    // `first_author_sort_name` column: the lookup key feeds external source
    // queries (Hardcover ilike, Google Books inauthor:) that match display
    // names, and a sort-form "Surname, Given" string never matches there.
    // The role filter keeps an editor- or translator-only work from
    // masquerading as its "first author" for lookup-key purposes.
    let row = sqlx::query!(
        "SELECT m.work_id, m.isbn_10, m.isbn_13, m.publisher, m.pub_date, m.pages, \
                w.title, w.description, w.language, w.subtitle, \
                (SELECT a.name FROM work_authors wa \
                 JOIN authors a ON a.id = wa.author_id \
                 WHERE wa.work_id = w.id AND wa.role = 'author' \
                 ORDER BY wa.position \
                 LIMIT 1) AS first_author \
         FROM manifestations m \
         JOIN works w ON w.id = m.work_id \
         WHERE m.id = $1",
        manifestation_id,
    )
    .fetch_optional(&mut *connection)
    .await?;

    let row = row.ok_or_else(|| anyhow!("manifestation not found: {manifestation_id}"))?;

    // `w.title` is `TEXT NOT NULL` but `models::work::create_stub` writes an
    // empty string as a placeholder before metadata draft completes. Treat
    // empty as "absent" so canonical comparison + lookup-key derivation skip
    // the stub instead of matching against `""`.
    let title_opt = if row.title.is_empty() {
        None
    } else {
        Some(row.title)
    };

    // Active registry slots for the manifestation and its work, both for
    // `is_empty_for` (a populated slot must not AutoFill) and for deriving
    // native-id lookup keys.
    let mut identifiers: std::collections::HashMap<String, String> =
        std::collections::HashMap::new();
    let manif_ids = sqlx::query!(
        "SELECT scheme, external_id FROM manifestation_external_identifiers \
         WHERE manifestation_id = $1",
        manifestation_id,
    )
    .fetch_all(&mut *connection)
    .await?;
    for r in manif_ids {
        identifiers.insert(
            IdentifierLevel::Manifestation.canonical_field(&r.scheme),
            r.external_id,
        );
    }
    let work_ids = sqlx::query!(
        "SELECT scheme, external_id FROM work_external_identifiers WHERE work_id = $1",
        row.work_id,
    )
    .fetch_all(&mut *connection)
    .await?;
    for r in work_ids {
        identifiers.insert(
            IdentifierLevel::Work.canonical_field(&r.scheme),
            r.external_id,
        );
    }

    // Provider base priorities for the API-capable schemes; the scheme id
    // and the metadata_sources id coincide for exactly these three.
    let priorities: std::collections::HashMap<String, i32> = sqlx::query!(
        "SELECT id, base_priority FROM metadata_sources \
         WHERE id IN ('openlibrary', 'googlebooks', 'hardcover')",
    )
    .fetch_all(&mut *connection)
    .await?
    .into_iter()
    .map(|r| (r.id, r.base_priority))
    .collect();

    let lookup_keys = derive_lookup_keys(
        row.isbn_13.as_deref(),
        row.isbn_10.as_deref(),
        title_opt.as_deref(),
        row.first_author.as_deref(),
        &identifiers,
        &priorities,
    );

    let canonical = CanonicalState {
        title: title_opt,
        description: row.description,
        language: row.language,
        publisher: row.publisher,
        pub_date: row.pub_date,
        isbn_10: row.isbn_10,
        isbn_13: row.isbn_13,
        subtitle: row.subtitle,
        pages: row.pages,
        identifiers,
    };

    Ok(Snapshot {
        manifestation_id,
        work_id: row.work_id,
        lookup_keys,
        canonical,
    })
}

/// Fixed provider precedence used to break `base_priority` ties. Lower index
/// wins. `openlibrary` and `googlebooks` both seed at the same priority, so
/// this is the operative tie-break between them.
fn scheme_precedence(scheme: &str) -> usize {
    ["openlibrary", "googlebooks", "hardcover"]
        .iter()
        .position(|s| *s == scheme)
        .unwrap_or(usize::MAX)
}

/// Derive the total-ordered eligible lookup-key list.
///
/// Order: (1) the ISBN key; (2) registry ids for the API-capable schemes,
/// sorted by provider `base_priority` descending, then the fixed precedence
/// `[openlibrary, googlebooks, hardcover]`, then manifestation-level before
/// work-level (edition ids are more specific), then value-lexicographic;
/// (3) title/author last. Non-fetchable schemes (`goodreads`, `asin`, ...)
/// never become keys.
fn derive_lookup_keys(
    isbn_13: Option<&str>,
    isbn_10: Option<&str>,
    title: Option<&str>,
    author: Option<&str>,
    identifiers: &std::collections::HashMap<String, String>,
    priorities: &std::collections::HashMap<String, i32>,
) -> Vec<LookupKey> {
    let mut keys = Vec::new();

    if let Some(k) = isbn_13
        .and_then(lookup_key::isbn_key)
        .or_else(|| isbn_10.and_then(lookup_key::isbn_key))
    {
        keys.push(LookupKey::Isbn(k));
    }

    // (level_rank, scheme, value): manifestation-level ranks before work.
    let mut ids: Vec<(u8, &str, &str)> = identifiers
        .iter()
        .filter_map(|(field, value)| {
            let (level, scheme) = external_id::parse_canonical_field(field).ok()?;
            if !is_fetchable_scheme(scheme) {
                return None;
            }
            let level_rank = match level {
                IdentifierLevel::Manifestation => 0_u8,
                IdentifierLevel::Work => 1_u8,
            };
            Some((level_rank, scheme, value.as_str()))
        })
        .collect();
    ids.sort_by(|a, b| {
        let pa = priorities.get(a.1).copied().unwrap_or(0);
        let pb = priorities.get(b.1).copied().unwrap_or(0);
        pb.cmp(&pa)
            .then_with(|| scheme_precedence(a.1).cmp(&scheme_precedence(b.1)))
            .then_with(|| a.0.cmp(&b.0))
            .then_with(|| a.2.cmp(b.2))
    });
    keys.extend(
        ids.into_iter()
            .map(|(_, scheme, value)| LookupKey::ExternalId {
                scheme: scheme.to_string(),
                value: value.to_string(),
            }),
    );

    if let (Some(t), Some(a)) = (title, author)
        && !t.is_empty()
        && !a.is_empty()
    {
        keys.push(LookupKey::TitleAuthor {
            title: t.to_string(),
            author: a.to_string(),
        });
    }
    keys
}

/// One fan-out entry: the result of a single source lookup during [`fan_out`].
pub struct SourceRun {
    /// Source identifier (e.g. `"openlibrary"`, `"googlebooks"`).
    pub source_id: String,
    /// Field + rating results on success, or the first error on failure.
    pub outcome: Result<LookupOutcome, SourceError>,
}

/// Try each eligible key in priority order until one attempt produces data,
/// under a single wall-clock budget shared across attempts.
///
/// An [`LookupKey::ExternalId`] attempt dispatches only to the adapter whose
/// id matches the scheme; every other key fans out to all enabled sources.
/// A clean miss, an error, or a disabled/absent adapter falls through to the
/// next key. Every attempt caches its runs under that attempt's own
/// type-prefixed key, so a fallback result can never poison another key's
/// cache entry. Runs from every attempt are returned; missed attempts
/// contribute empty results and their failures.
async fn fan_out_with_deadline(
    pool: &PgPool,
    sources: &[Arc<dyn MetadataSource>],
    http: &reqwest::Client,
    keys: &[LookupKey],
    budget: Duration,
    ttls: &CacheTtls,
    run_deadline: Option<Instant>,
) -> anyhow::Result<Vec<SourceRun>> {
    let deadline = tokio::time::Instant::now() + budget;
    let mut all: Vec<SourceRun> = Vec::new();
    for key in keys {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            break;
        }
        let attempt: Vec<Arc<dyn MetadataSource>> = match key {
            LookupKey::ExternalId { scheme, .. } => sources
                .iter()
                .filter(|s| s.id() == scheme)
                .cloned()
                .collect(),
            LookupKey::Isbn(_) | LookupKey::TitleAuthor { .. } => sources.to_vec(),
        };
        if !attempt.iter().any(|s| s.enabled()) {
            continue;
        }
        let runs = if let Some(deadline) = run_deadline {
            timeout_at(deadline, fan_out(&attempt, http, key, remaining))
                .await
                .map_err(|_| RunTimeout)?
        } else {
            fan_out(&attempt, http, key, remaining).await
        };
        cache_all(pool, &runs, key, ttls, run_deadline).await?;
        let hit = runs
            .iter()
            .any(|r| matches!(&r.outcome, Ok(o) if !o.is_empty()));
        all.extend(runs);
        if hit {
            break;
        }
    }
    Ok(all)
}

/// Parallel lookup bounded by a wall-clock budget.
///
/// A slow provider cannot
/// starve the others: when the budget expires, every provider that has
/// already returned keeps its result; the rest are emitted as
/// `SourceError::Timeout` so [`finish`](super::queue) can mark the row
/// `failed` (eligible for retry) instead of silently completing it with no
/// work done.
pub async fn fan_out(
    sources: &[Arc<dyn MetadataSource>],
    http: &reqwest::Client,
    key: &LookupKey,
    budget: Duration,
) -> Vec<SourceRun> {
    let enabled_ids: Vec<String> = sources
        .iter()
        .filter(|s| s.enabled())
        .map(|s| s.id().to_string())
        .collect();

    let mut futs: FuturesUnordered<_> = sources
        .iter()
        .filter(|s| s.enabled())
        .map(|s| {
            let id = s.id().to_string();
            let s = s.clone();
            async move {
                let ctx = LookupCtx { http, cached: None };
                SourceRun {
                    source_id: id,
                    outcome: s.lookup(&ctx, key).await,
                }
            }
        })
        .collect();

    let mut done: Vec<SourceRun> = Vec::with_capacity(enabled_ids.len());
    let deadline = sleep(budget);
    tokio::pin!(deadline);

    loop {
        tokio::select! {
            biased;
            maybe_run = futs.next() => match maybe_run {
                Some(run) => done.push(run),
                None => break,
            },
            () = &mut deadline => {
                // Budget expired: synthesise a Timeout outcome for every
                // source that hasn't reported yet so the failure surfaces
                // to `finish`.  In-flight futures are dropped (cancelled).
                for id in &enabled_ids {
                    if !done.iter().any(|r| &r.source_id == id) {
                        done.push(SourceRun {
                            source_id: id.clone(),
                            outcome: Err(SourceError::Timeout),
                        });
                    }
                }
                warn!(
                    ?budget,
                    completed = done.iter().filter(|r| r.outcome.is_ok()).count(),
                    "enrichment fan-out exceeded fetch budget"
                );
                break;
            }
        }
    }

    done
}

async fn cache_all(
    pool: &PgPool,
    runs: &[SourceRun],
    key: &LookupKey,
    ttls: &CacheTtls,
    deadline: Option<Instant>,
) -> anyhow::Result<()> {
    let cache_key = key.cache_key();
    for run in runs {
        let (payload, kind, status) = match &run.outcome {
            Ok(outcome) if outcome.is_empty() => (serde_json::json!([]), ApiCacheKind::Miss, None),
            Ok(outcome) => (
                serde_json::to_value(
                    outcome
                        .fields
                        .iter()
                        .map(|r| &r.raw_value)
                        .collect::<Vec<_>>(),
                )
                .unwrap_or_else(|e| {
                    warn!(error = %e, source = %run.source_id, "cache: failed to serialise results; writing NULL");
                    serde_json::Value::Null
                }),
                ApiCacheKind::Hit,
                None,
            ),
            Err(SourceError::NotFound) => (serde_json::json!({}), ApiCacheKind::Miss, None),
            Err(SourceError::Http(code)) => (
                serde_json::json!({"http_status": code.as_u16()}),
                ApiCacheKind::Error,
                Some(i32::from(code.as_u16())),
            ),
            Err(SourceError::RateLimited { .. }) => (
                serde_json::json!({"status": 429}),
                ApiCacheKind::Error,
                Some(429),
            ),
            Err(SourceError::Timeout) => (
                serde_json::json!({"status": "timeout"}),
                ApiCacheKind::Error,
                None,
            ),
            Err(SourceError::Other(e)) => (
                serde_json::json!({"error": e.to_string()}),
                ApiCacheKind::Error,
                None,
            ),
        };
        let result = async {
            if let Some(deadline) = deadline {
                let mut tx = timeout_at(deadline, pool.begin())
                    .await
                    .map_err(|_| RunTimeout)??;
                let result = timeout_at(deadline, async {
                    limit_statement(&mut tx, deadline.saturating_duration_since(Instant::now()))
                        .await?;
                    cache::write(
                        &mut *tx,
                        &run.source_id,
                        &cache_key,
                        &payload,
                        kind,
                        status,
                        ttls,
                    )
                    .await?;
                    Ok(())
                })
                .await;
                match resolve_work(tx, result, deadline).await {
                    Ok((tx, ())) => commit_transaction(tx, deadline).await,
                    Err(error) => Err(error),
                }
            } else {
                cache::write(
                    pool,
                    &run.source_id,
                    &cache_key,
                    &payload,
                    kind,
                    status,
                    ttls,
                )
                .await
                .map_err(Into::into)
            }
        }
        .await;
        if let Err(error) = result {
            if error.is::<RunTimeout>() || error.is::<CleanupFailure>() {
                return Err(error);
            }
            warn!(%error, source = %run.source_id, "api_cache write failed");
        }
    }
    Ok(())
}

async fn upsert_journal_row(
    tx: &mut Transaction<'_, Postgres>,
    manifestation_id: Uuid,
    source_id: &str,
    sr: &SourceResult,
) -> sqlx::Result<Uuid> {
    let hash = value_hash::value_hash(&sr.field_name, &sr.raw_value);
    let score = confidence::score(source_id, &sr.match_type, 1);
    let id = sqlx::query_scalar!(
        "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, confidence_score) \
         VALUES ($1, $2, $3, $4, $5, $6, $7) \
         ON CONFLICT (manifestation_id, source, field_name, observation_key) \
         DO UPDATE SET last_seen_at = now(), \
                       observation_count = metadata_versions.observation_count + 1 \
         RETURNING id",
        manifestation_id,
        source_id,
        sr.field_name,
        sr.raw_value,
        hash,
        sr.match_type,
        score,
    )
    .fetch_one(&mut **tx)
    .await?;
    Ok(id)
}

async fn load_existing_pending(
    tx: &mut Transaction<'_, Postgres>,
    manifestation_id: Uuid,
    field: &str,
) -> sqlx::Result<Vec<PolicyInputRow>> {
    let rows = sqlx::query!(
        "SELECT id, value_hash FROM metadata_versions \
         WHERE manifestation_id = $1 AND field_name = $2 AND status = 'pending'",
        manifestation_id,
        field,
    )
    .fetch_all(&mut **tx)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| PolicyInputRow {
            id: r.id,
            value_hash: r.value_hash,
        })
        .collect())
}

fn is_cover_field(f: &str) -> bool {
    f == "cover" || f == "cover_url"
}

/// Enqueue a writeback job in the caller's transaction.  The pointer move
/// plus the job INSERT commit or roll back together, so the worker never
/// sees a pointer change that has no corresponding job.
async fn enqueue_writeback(
    tx: &mut Transaction<'_, Postgres>,
    manifestation_id: Uuid,
    field: &str,
) -> anyhow::Result<()> {
    let reason = if is_cover_field(field) {
        "cover"
    } else {
        "metadata"
    };
    sqlx::query!(
        "INSERT INTO writeback_jobs (manifestation_id, reason, field_name) VALUES ($1, $2, $3)",
        manifestation_id,
        reason,
        field,
    )
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Apply a scalar field to its canonical column + `*_version_id` pointer.
///
/// Returns `true` when the apply should count toward the run's `applied`
/// tally and trigger a writeback enqueue. Returns `false` when the journal
/// value is unusable (non-string JSON, malformed `pub_date`) so the caller
/// can try the next source instead of inflating counters and enqueuing a
/// writeback for a change that did not happen.
#[expect(
    clippy::too_many_lines,
    reason = "apply_field dispatches over 11 canonical axes each needing a typed UPDATE; the per-axis cases are mechanical and extracting them further would obscure the field→column mapping"
)]
async fn apply_field(
    tx: &mut Transaction<'_, Postgres>,
    snapshot: &Snapshot,
    field: &str,
    version_id: Uuid,
) -> sqlx::Result<bool> {
    // Pull canonical value from the journal row — serialised as JSON so we
    // have a single source of truth.
    let value = sqlx::query_scalar!(
        "SELECT new_value FROM metadata_versions WHERE id = $1",
        version_id,
    )
    .fetch_one(&mut **tx)
    .await?;

    if let Err(message) = crate::services::metadata::validate_required_text(field, &value) {
        tracing::warn!(%field, reason = message, "canonical admission refused; retaining observation");
        return Ok(false);
    }

    match field {
        "title" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            sqlx::query!(
                "UPDATE works SET title = $1, sort_title = lower($1), title_version_id = $2 \
                 WHERE id = $3",
                v,
                version_id,
                snapshot.work_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "description" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            sqlx::query!(
                "UPDATE works SET description = $1, description_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.work_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "language" => {
            let Some(v) = json_as_string(&value)
                .as_deref()
                .and_then(crate::services::metadata::normalise_language)
            else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            sqlx::query!(
                "UPDATE works SET language = $1, language_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.work_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "subtitle" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            sqlx::query!(
                "UPDATE works SET subtitle = $1, subtitle_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.work_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "pages" => {
            let Some(v) = value.as_i64().and_then(|n| i32::try_from(n).ok()) else {
                tracing::warn!(field = %field, raw = %value, "non-positive-integer canonical value; skipping apply");
                return Ok(false);
            };
            if v <= 0 {
                tracing::warn!(field = %field, raw = %value, "non-positive page count; skipping apply");
                return Ok(false);
            }
            sqlx::query!(
                "UPDATE manifestations SET pages = $1, pages_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.manifestation_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "publisher" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            sqlx::query!(
                "UPDATE manifestations SET publisher = $1, publisher_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.manifestation_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "pub_date" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            // Intentional divergence from services::metadata::editing::apply_version,
            // which returns AppError::Validation. In the pipeline a bad
            // pub_date comes from an external source; we keep the journal
            // row so a reviewer can still accept/reject it and skip the
            // canonical write.
            let Ok(Some(date)) = crate::services::metadata::publication_date::normalise(&v) else {
                tracing::debug!(
                    value = %v,
                    "publication text refused; skipping canonical apply"
                );
                return Ok(false);
            };
            sqlx::query!(
                "UPDATE manifestations SET pub_date = $1, pub_date_version_id = $2 WHERE id = $3",
                date,
                version_id,
                snapshot.manifestation_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "isbn_10" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            let v = match v.parse::<isbn::Isbn10>() {
                Ok(value) => value.to_string(),
                Err(error) => {
                    tracing::debug!(%error, "ISBN observation refused for canonical promotion");
                    return Ok(false);
                }
            };
            sqlx::query!(
                "UPDATE manifestations SET isbn_10 = $1, isbn_10_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.manifestation_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        "isbn_13" => {
            let Some(v) = json_as_string(&value) else {
                tracing::warn!(field = %field, raw = %value, "non-string canonical value; skipping apply");
                return Ok(false);
            };
            let v = match v.parse::<isbn::Isbn13>() {
                Ok(value) => value.to_string(),
                Err(error) => {
                    tracing::debug!(%error, "ISBN observation refused for canonical promotion");
                    return Ok(false);
                }
            };
            if !v.starts_with("978") && !v.starts_with("979") {
                tracing::debug!("non-ISBN EAN refused for canonical promotion");
                return Ok(false);
            }
            sqlx::query!(
                "UPDATE manifestations SET isbn_13 = $1, isbn_13_version_id = $2 WHERE id = $3",
                v,
                version_id,
                snapshot.manifestation_id,
            )
            .execute(&mut **tx)
            .await?;
            Ok(true)
        }
        f if f.starts_with("identifiers.") => {
            let Ok((level, scheme)) = external_id::parse_canonical_field(f) else {
                tracing::warn!(field = %f, "malformed identifier field name; skipping apply");
                return Ok(false);
            };
            let Some(raw) = value.as_str() else {
                tracing::warn!(field = %f, raw = %value, "non-string identifier value; skipping apply");
                return Ok(false);
            };
            // Provider-emitted ids are untrusted; the typed parser is the
            // gate before the registry (the DB CHECK is only a backstop).
            let Ok(canonical) = external_id::parse_external_id(level, scheme, raw) else {
                tracing::warn!(field = %f, raw = %raw, "identifier fails scheme format; skipping apply");
                return Ok(false);
            };
            match level {
                IdentifierLevel::Work => {
                    upsert_work_identifier(
                        &mut **tx,
                        snapshot.work_id,
                        scheme,
                        &canonical,
                        Some(version_id),
                    )
                    .await?;
                }
                IdentifierLevel::Manifestation => {
                    upsert_manifestation_identifier(
                        &mut **tx,
                        snapshot.manifestation_id,
                        scheme,
                        &canonical,
                        Some(version_id),
                    )
                    .await?;
                }
            }
            Ok(true)
        }
        // Cover fields and any other recognised non-canonical fields rely on
        // the writeback worker for the actual change, so the
        // caller still enqueues a writeback and counts the apply.
        other if is_cover_field(other) => Ok(true),
        other => {
            tracing::debug!(field = %other, "no auto-apply handler; staying staged");
            Ok(false)
        }
    }
}

/// Coerce a JSON journal value into the scalar string that canonical
/// columns expect. `Array` and `Object` are rejected — stringifying them
/// produces raw JSON (e.g. `["Dune"]`) which would corrupt text columns
/// like `title`. `Null` is also rejected.
fn json_as_string(v: &serde_json::Value) -> Option<String> {
    match v {
        serde_json::Value::String(s) => Some(s.clone()),
        serde_json::Value::Number(n) => Some(n.to_string()),
        serde_json::Value::Bool(b) => Some(b.to_string()),
        serde_json::Value::Null | serde_json::Value::Array(_) | serde_json::Value::Object(_) => {
            None
        }
    }
}

const fn failure_class(err: &SourceError) -> FailureClass {
    match err {
        SourceError::NotFound => FailureClass::NotFound,
        SourceError::RateLimited { .. } => FailureClass::RateLimited,
        SourceError::Http(_) => FailureClass::SourceError,
        SourceError::Timeout => FailureClass::Timeout,
        SourceError::Other(_) => FailureClass::Unreachable,
    }
}

fn summarise_failure(source_id: &str, err: &SourceError) -> SourceFailure {
    let (retry_after, terminal) = match err {
        SourceError::RateLimited { retry_after } => (*retry_after, false),
        SourceError::Http(status) => {
            let code = status.as_u16();
            let is_4xx = (400..500).contains(&code);
            (None, is_4xx && code != 429)
        }
        _ => (None, false),
    };
    SourceFailure {
        source_id: source_id.to_string(),
        // {err:#} activates anyhow's chain formatter on
        // SourceError::Other (transparent over anyhow::Error), preserving
        // the full context chain. Other variants are simple `#[error("…")]`
        // strings — same output as `{err}`.
        error: format!("{err:#}"),
        retry_after,
        terminal,
        class: failure_class(err),
    }
}

/// Helper used by `dry_run::preview` — same fan-out + cache but no journal
/// writes and no canonical updates. Takes an explicit source set so tests can
/// substitute mock-server-backed adapters without routing mock URLs through
/// [`Config`].
///
/// # Errors
///
/// Returns an error if the manifestation does not exist or a database query fails.
pub(crate) async fn fan_out_for_dry_run_with_sources(
    pool: &PgPool,
    config: &Config,
    sources: &[Arc<dyn MetadataSource>],
    manifestation_id: Uuid,
) -> anyhow::Result<(Snapshot, Vec<SourceRun>)> {
    let snapshot = load_snapshot(pool, manifestation_id).await?;
    if snapshot.lookup_keys.is_empty() {
        return Ok((snapshot, Vec::new()));
    }
    let ua = config.user_agent();
    let http = api_client(&ua);
    let ttls = CacheTtls::from_config(&config.enrichment);
    let results = fan_out_with_deadline(
        pool,
        sources,
        &http,
        &snapshot.lookup_keys,
        Duration::from_secs(config.enrichment.fetch_budget_secs),
        &ttls,
        None,
    )
    .await?;
    Ok((snapshot, results))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{CoverConfig, EnrichmentConfig};
    use crate::models::manifestation_format::ManifestationFormat;
    use serde_json::json;
    use wiremock::matchers::{method, path};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    // Tests run against `reverie_ingestion`: that role holds the
    // `manifestations_ingestion_full_access` RLS policy which lets the
    // test fixture INSERT manifestations with `RETURNING id` without
    // setting up an `app.current_user_id` session variable. The companion
    // migration `20260417000002_grant_field_locks_select_ingestion` adds
    // the missing `SELECT` grant so the orchestrator's
    // `field_lock::is_locked_tx` call succeeds under this role.
    use crate::test_support::db::{app_pool_for, ingestion_pool_for};

    /// Build the enabled adapters against mock-server URIs directly, bypassing
    /// [`build_sources`] and [`Config`]: the production endpoints are fixed
    /// constants, so a test config has nothing to route mock URLs through.
    fn mock_sources(
        ol_uri: &str,
        gb_uri: &str,
        hc_uri: &str,
        hc_token: &str,
    ) -> Vec<Arc<dyn MetadataSource>> {
        vec![
            Arc::new(OpenLibrary::new(ol_uri)),
            Arc::new(GoogleBooks::new(gb_uri, None)),
            Arc::new(Hardcover::new(hc_uri, Some(hc_token.to_string()))),
        ]
    }

    fn config_with_mock_sources() -> Config {
        Config {
            port: 3000,
            database_url: String::new().into(),
            library_path: crate::config::Config::default().library_path,
            ingestion_path: crate::config::Config::default().ingestion_path,
            log_level: "info".into(),
            db_max_connections: 5,
            oidc_issuer_url: String::new(),
            oidc_client_id: String::new(),
            oidc_client_secret: String::new().into(),
            oidc_redirect_uri: String::new(),
            local_auth_enabled: true,
            login_rate_per_min: 10,
            auth_hash_concurrency: 1,
            password_min_length: 8,
            password_max_length: 256,
            password_min_zxcvbn_score: 2,
            password_breach_check_enabled: true,
            self_registration_enabled: false,
            trusted_client_ip_header: None,
            migration_database_url: None,
            auto_migrate: false,
            ingestion_database_url: String::new().into(),
            accepted_formats: vec![ManifestationFormat::Epub],
            cleanup_imported: false,
            cleanup_duplicates: false,
            enrichment: EnrichmentConfig {
                enabled: true,
                concurrency: 1,
                poll_idle_secs: 30,
                fetch_budget_secs: 30,
                run_timeout_secs: 120,
                http_timeout_secs: 10,
                max_attempts: 3,
                cache_ttl_hit_days: 1,
                cache_ttl_miss_days: 1,
                cache_ttl_error_mins: 1,
            },
            cover: CoverConfig {
                max_bytes: 10_485_760,
                download_timeout_secs: 30,
                min_long_edge_px: 1000,
                redirect_limit: 3,
            },
            writeback: crate::config::WritebackConfig {
                enabled: false,
                concurrency: 1,
                poll_idle_secs: 5,
                max_attempts: 3,
            },
            opds: crate::config::OpdsConfig {
                enabled: false,
                page_size: 50,
                realm: "Reverie OPDS".into(),
            },
            security: crate::config::SecurityConfig {
                behind_https: false,
                hsts_include_subdomains: false,
                hsts_preload: false,
                csp_report_endpoint: None,
                frontend_dist_path: None,
                csp_html_header: None,
                csp_api_header: None,
            },
            googlebooks_api_key: None,
            hardcover_api_token: Some("test-token".into()),
            operator_contact: None,
            public_url: None,
            mail: crate::config::MailConfig::default(),
        }
    }

    /// Insert (work + manifestation) with the given ISBN-13 and return both IDs.
    /// Canonical fields start empty so `AutoFill` is exercised.
    async fn insert_enrich_fixture(pool: &PgPool, isbn_13: &str, marker: &str) -> (Uuid, Uuid) {
        let work_id = sqlx::query_scalar!(
            "INSERT INTO works (title, sort_title) VALUES ('', '') RETURNING id",
        )
        .fetch_one(pool)
        .await
        .unwrap();
        let path = format!("fixtures/orch-{marker}.epub");
        let hash = format!("orch-hash-{marker}");
        let manifestation_id = sqlx::query_scalar!(
            "WITH inserted AS (INSERT INTO manifestations \
               (library_id, work_id, isbn_13, format, file_path, ingestion_file_hash, current_file_hash, \
                file_size_bytes, ingestion_status, validation_status) \
             VALUES ((SELECT id FROM libraries WHERE configuration_key = 'default'), $1, $2, 'epub'::manifestation_format, $3, $4, $4, 1000, \
                     'complete'::ingestion_status, 'clean'::validation_status) \
             RETURNING *), claimed AS (INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path, id FROM inserted) SELECT id AS \"id!\" FROM inserted",
            work_id,
            isbn_13,
            path,
            hash,
        )
        .fetch_one(pool)
        .await
        .unwrap();
        (work_id, manifestation_id)
    }

    /// Build an `/api/books?bibkeys=ISBN:X&jscmd=data` mock response.
    ///
    /// Existing callers still pass the old `{title, publishers: [...]}`
    /// shape — wrap it under the `ISBN:{isbn}` bibkey, lift string
    /// publishers into `{name}` objects, and surface authors inline.  This
    /// keeps the per-test bodies compact while matching the humanised
    /// response shape the adapter now consumes.
    async fn mock_openlibrary_isbn(server: &MockServer, isbn: &str, body: serde_json::Value) {
        let entry = normalise_api_books_entry(body);
        let wrapped = serde_json::json!({ format!("ISBN:{isbn}"): entry });
        Mock::given(method("GET"))
            .and(path("/api/books"))
            .respond_with(ResponseTemplate::new(200).set_body_json(wrapped))
            .mount(server)
            .await;
    }

    /// Translate the legacy `/isbn/{isbn}.json` body shape into the
    /// `/api/books?jscmd=data` entry shape the adapter now expects.
    fn normalise_api_books_entry(mut body: serde_json::Value) -> serde_json::Value {
        if let Some(obj) = body.as_object_mut()
            && let Some(pubs) = obj.get("publishers").cloned()
            && let Some(arr) = pubs.as_array()
        {
            let lifted: Vec<serde_json::Value> = arr
                .iter()
                .map(|p| match p {
                    serde_json::Value::String(s) => serde_json::json!({"name": s}),
                    other => other.clone(),
                })
                .collect();
            obj.insert("publishers".into(), serde_json::Value::Array(lifted));
        }
        body
    }

    async fn mock_googlebooks_isbn(server: &MockServer, body: serde_json::Value) {
        Mock::given(method("GET"))
            .and(path("/volumes"))
            .respond_with(ResponseTemplate::new(200).set_body_json(body))
            .mount(server)
            .await;
    }

    async fn mock_hardcover(server: &MockServer, body: serde_json::Value) {
        Mock::given(method("POST"))
            .respond_with(ResponseTemplate::new(200).set_body_json(body))
            .mount(server)
            .await;
    }

    #[tokio::test(start_paused = true)]
    async fn enrichment_timeout_waits_for_commit() {
        // REV-REQ-0078, criterion 5; catalogue corruption boundary.
        let semaphore = Arc::new(tokio::sync::Semaphore::new(1));
        let permit = semaphore.clone().acquire_owned().await.unwrap();
        let (commit_send, commit_receive) = tokio::sync::oneshot::channel();
        let (recover_send, recover_receive) = tokio::sync::oneshot::channel();
        let committed = Arc::new(tokio::sync::Notify::new());
        let deadline = Instant::now() + Duration::from_secs(1);
        let task = tokio::spawn({
            let committed = committed.clone();
            async move {
                let _permit = permit;
                let result = commit_owned(async { commit_receive.await.unwrap() }, deadline).await;
                committed.notify_one();
                recover_receive.await.unwrap();
                result
            }
        });
        tokio::task::yield_now().await;
        tokio::time::advance(Duration::from_secs(2)).await;
        tokio::task::yield_now().await;
        assert!(!commit_send.is_closed());
        assert!(!task.is_finished());
        assert!(semaphore.clone().try_acquire_owned().is_err());
        commit_send.send(Ok(())).unwrap();
        committed.notified().await;
        assert!(!task.is_finished());
        assert!(semaphore.clone().try_acquire_owned().is_err());
        recover_send.send(()).unwrap();
        assert!(task.await.unwrap().unwrap_err().is::<RunTimeout>());
        assert!(semaphore.try_acquire_owned().is_ok());
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn enrichment_timeout_rolls_back_owned_writes(owner: PgPool) {
        // REV-REQ-0052; REV-REQ-0078, criterion 4; catalogue corruption boundary.
        use crate::services::enrichment::sources::{RatingObservation, RatingSignal};
        use tracing::instrument::WithSubscriber;
        struct RatingSource(PausedScalarSource);
        #[async_trait::async_trait]
        impl MetadataSource for RatingSource {
            fn id(&self) -> &'static str {
                "googlebooks"
            }
            fn enabled(&self) -> bool {
                true
            }
            async fn lookup(
                &self,
                ctx: &LookupCtx<'_>,
                key: &LookupKey,
            ) -> Result<LookupOutcome, SourceError> {
                let mut outcome = self.0.lookup(ctx, key).await?;
                outcome
                    .fields
                    .retain(|field| field.field_name == "publisher");
                outcome.rating =
                    RatingSignal::Reported(RatingObservation::new(4.0, 5.0, 10).unwrap());
                Ok(outcome)
            }
        }
        #[derive(Clone)]
        struct LogBuffer(Arc<std::sync::Mutex<Vec<u8>>>);
        impl std::io::Write for LogBuffer {
            fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
                self.0.lock().unwrap().extend_from_slice(bytes);
                Ok(bytes.len())
            }
            fn flush(&mut self) -> std::io::Result<()> {
                Ok(())
            }
        }
        let pool = ingestion_pool_for(&owner).await;
        let marker = Uuid::new_v4().simple().to_string();
        let (_, id) = insert_enrich_fixture(&pool, "9780451524935", &marker).await;
        let observed = SourceResult {
            field_name: "publisher".into(),
            raw_value: json!("Provider publisher"),
            match_type: "isbn".into(),
        };
        let mut seed = pool.begin().await.unwrap();
        let journal = upsert_journal_row(&mut seed, id, "googlebooks", &observed)
            .await
            .unwrap();
        seed.commit().await.unwrap();
        let rating = RatingObservation::new(2.0, 5.0, 3).unwrap();
        external_rating::upsert_rating(&pool, id, "googlebooks", &rating)
            .await
            .unwrap();
        let before = sqlx::query!("SELECT observation_count, confidence_score, status::text AS status, new_value FROM metadata_versions WHERE id = $1", journal)
            .fetch_one(&owner).await.unwrap();
        let mut blocker = owner.begin().await.unwrap();
        sqlx::query!("SELECT manifestation_id FROM manifestation_external_ratings WHERE manifestation_id = $1 AND source = 'googlebooks' FOR UPDATE", id)
            .fetch_one(&mut *blocker).await.unwrap();
        let blocker_pid = sqlx::query_scalar!(r#"SELECT pg_backend_pid() AS "pid!""#)
            .fetch_one(&mut *blocker)
            .await
            .unwrap();
        let started = Arc::new(tokio::sync::Notify::new());
        let resume = Arc::new(tokio::sync::Notify::new());
        let source: Arc<dyn MetadataSource> = Arc::new(RatingSource(PausedScalarSource {
            started: started.clone(),
            resume: resume.clone(),
        }));
        let buffer = LogBuffer(Arc::new(std::sync::Mutex::new(Vec::new())));
        let writer = buffer.clone();
        let subscriber = tracing_subscriber::fmt()
            .with_ansi(false)
            .without_time()
            .with_writer(move || writer.clone())
            .finish();
        let mut config = config_with_mock_sources();
        config.enrichment.run_timeout_secs = 2;
        let run_pool = pool.clone();
        let semaphore = Arc::new(tokio::sync::Semaphore::new(1));
        let permit = semaphore.clone().acquire_owned().await.unwrap();
        let claim_seq = sqlx::query_scalar!(
            "UPDATE manifestations SET enrichment_status = 'in_progress', \
             enrichment_claim_seq = enrichment_claim_seq + 1 WHERE id = $1 \
             RETURNING enrichment_claim_seq",
            id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        let deadline = Instant::now() + Duration::from_secs(2);
        let task = tokio::spawn(
            async move {
                let _permit = permit;
                run_queued_with_sources(&run_pool, &config, &[source], id, claim_seq, deadline)
                    .await
            }
            .with_subscriber(subscriber),
        );
        started.notified().await;
        resume.notify_one();
        let pid = tokio::time::timeout(Duration::from_secs(1), async {
            loop {
                if let Some(pid) = sqlx::query_scalar!("SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND $1 = ANY(pg_blocking_pids(pid)) AND query LIKE '%INSERT INTO manifestation_external_ratings%'", blocker_pid)
                    .fetch_optional(&owner).await.unwrap() { break pid; }
                tokio::task::yield_now().await;
            }
        }).await.unwrap();
        assert!(semaphore.clone().try_acquire_owned().is_err());
        tokio::time::pause();
        let keep_clock = tokio::spawn(async {
            loop {
                tokio::task::yield_now().await;
            }
        });
        tokio::time::advance(Duration::from_secs(3)).await;
        let error = task.await.unwrap().unwrap_err();
        keep_clock.abort();
        tokio::time::resume();
        assert!(error.is::<RunTimeout>(), "{error:#}");
        assert!(semaphore.try_acquire_owned().is_ok());
        let logs = String::from_utf8(buffer.0.lock().unwrap().clone()).unwrap();
        assert!(logs.contains("57014"), "{logs}");
        let active = sqlx::query!(
            "SELECT state, backend_xid::text AS xid FROM pg_stat_activity WHERE pid = $1",
            pid
        )
        .fetch_one(&owner)
        .await
        .unwrap();
        assert_ne!(
            active.state.as_deref(),
            Some("idle in transaction (aborted)")
        );
        assert!(active.xid.is_none());
        let canonical = sqlx::query!(
            "SELECT publisher, publisher_version_id FROM manifestations WHERE id = $1",
            id
        )
        .fetch_one(&owner)
        .await
        .unwrap();
        assert!(canonical.publisher.is_none());
        assert!(canonical.publisher_version_id.is_none());
        let after = sqlx::query!("SELECT observation_count, confidence_score, status::text AS status, new_value FROM metadata_versions WHERE id = $1", journal)
            .fetch_one(&owner).await.unwrap();
        assert_eq!(
            (
                after.observation_count,
                after.confidence_score,
                after.status,
                after.new_value
            ),
            (
                before.observation_count,
                before.confidence_score,
                before.status,
                before.new_value
            )
        );
        let counts = sqlx::query!("SELECT (SELECT count(*) FROM metadata_versions WHERE manifestation_id = $1) AS journal, (SELECT count(*) FROM writeback_jobs WHERE manifestation_id = $1) AS jobs", id)
            .fetch_one(&owner).await.unwrap();
        assert_eq!(counts.journal, Some(1));
        assert_eq!(counts.jobs, Some(0));
        let stored = sqlx::query!("SELECT rating, rating_scale, review_count FROM manifestation_external_ratings WHERE manifestation_id = $1 AND source = 'googlebooks'", id)
            .fetch_one(&owner).await.unwrap();
        assert_eq!(
            (stored.rating, stored.rating_scale, stored.review_count),
            (2.0, 5.0, 3)
        );
        blocker.rollback().await.unwrap();
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn orchestrator_autofill_applies_when_canonical_empty(pool: PgPool) {
        let pool = ingestion_pool_for(&pool).await;
        let (ol, gb, hc) = (
            MockServer::start().await,
            MockServer::start().await,
            MockServer::start().await,
        );
        let isbn = "9780061120084";
        let marker = Uuid::new_v4().simple().to_string();
        let publisher_name = format!("HarperCollins {marker}");

        mock_openlibrary_isbn(&ol, isbn, json!({"publishers": [publisher_name.clone()]})).await;
        // GoogleBooks + Hardcover return 'miss' (no items / empty books)
        mock_googlebooks_isbn(&gb, json!({"items": []})).await;
        mock_hardcover(&hc, json!({"data": {"books": []}})).await;

        let (_work_id, m_id) = insert_enrich_fixture(&pool, isbn, &marker).await;
        let cfg = config_with_mock_sources();
        let sources = mock_sources(&ol.uri(), &gb.uri(), &hc.uri(), "test-token");

        let _ = run_once_with_sources(&pool, &cfg, &sources, m_id)
            .await
            .unwrap();

        let row = sqlx::query!(
            "SELECT publisher, publisher_version_id FROM manifestations WHERE id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(
            row.publisher.as_deref(),
            Some(publisher_name.as_str()),
            "AutoFill on empty canonical should apply publisher"
        );
        assert!(
            row.publisher_version_id.is_some(),
            "publisher_version_id must be wired"
        );

        // Apply path must emit a writeback_jobs row in the same tx.
        let job_count = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(
            job_count, 1,
            "enrichment Apply must emit exactly one writeback_jobs row; got {job_count}"
        );
    }

    /// When the `title` field is locked, the journal row is still written
    /// (so admins can see what the source proposed) but canonical and
    /// `title_version_id` are NOT updated.
    #[sqlx::test(migrations = "./migrations")]
    async fn orchestrator_locked_field_writes_journal_but_not_canonical(pool: PgPool) {
        let app_pool = app_pool_for(&pool).await;
        let pool = ingestion_pool_for(&pool).await;
        let (ol, gb, hc) = (
            MockServer::start().await,
            MockServer::start().await,
            MockServer::start().await,
        );
        let isbn = "9780547928227";
        let marker = Uuid::new_v4().simple().to_string();
        let proposed_title = format!("Proposed New Title {marker}");

        mock_openlibrary_isbn(&ol, isbn, json!({"title": proposed_title})).await;
        mock_googlebooks_isbn(&gb, json!({"items": []})).await;
        mock_hardcover(&hc, json!({"data": {"books": []}})).await;

        let (_work_id, m_id) = insert_enrich_fixture(&pool, isbn, &marker).await;
        // Lock the title field on the work side.  field_locks writes require
        // reverie_app (reverie_ingestion has SELECT only) — use a separate pool.
        sqlx::query!(
            "INSERT INTO field_locks (manifestation_id, entity_type, field_name) \
             VALUES ($1, 'work', 'title')",
            m_id,
        )
        .execute(&app_pool)
        .await
        .unwrap();

        let cfg = config_with_mock_sources();
        let sources = mock_sources(&ol.uri(), &gb.uri(), &hc.uri(), "test-token");
        let _ = run_once_with_sources(&pool, &cfg, &sources, m_id)
            .await
            .unwrap();

        // Journal row for the proposed title WAS written.
        let title_rows = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM metadata_versions \
             WHERE manifestation_id = $1 AND field_name = 'title'",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert!(
            title_rows >= 1,
            "journal row must be written even when locked, got {title_rows}"
        );

        // Canonical title_version_id stays NULL.
        let title_ptr = sqlx::query_scalar!(
            "SELECT w.title_version_id FROM works w \
             JOIN manifestations m ON m.work_id = w.id WHERE m.id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert!(
            title_ptr.is_none(),
            "locked field must NOT set canonical pointer"
        );
        let canon_title = sqlx::query_scalar!(
            "SELECT w.title FROM works w \
             JOIN manifestations m ON m.work_id = w.id WHERE m.id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert!(canon_title.is_empty(), "canonical title must stay empty");
    }

    /// A `contributors.editor` lock (entity `work`) isolates that role: the
    /// locked role is skipped while `contributors.author` in the same batch
    /// still stages. Enrichment never applies contributors (no apply arm), so
    /// this exercises `apply_canonical_batch` directly against synthetic
    /// per-field rows — no live source ever emits an editor observation.
    #[sqlx::test(migrations = "./migrations")]
    async fn orchestrator_per_role_contributor_lock_isolates_role(pool: PgPool) {
        let app_pool = app_pool_for(&pool).await;
        let pool = ingestion_pool_for(&pool).await;
        let marker = Uuid::new_v4().simple().to_string();
        let isbn = format!("978{}", &marker[..10]);
        let (_work_id, m_id) = insert_enrich_fixture(&pool, &isbn, &marker).await;

        sqlx::query!(
            "INSERT INTO field_locks (manifestation_id, entity_type, field_name) \
             VALUES ($1, 'work', 'contributors.editor')",
            m_id,
        )
        .execute(&app_pool)
        .await
        .unwrap();

        let author_value = json!(["Role Isolation Author"]);
        let editor_value = json!(["Role Isolation Editor"]);
        let author_row_id =
            insert_pending_journal_row(&pool, m_id, "contributors.author", &author_value).await;
        let editor_row_id =
            insert_pending_journal_row(&pool, m_id, "contributors.editor", &editor_value).await;

        let snapshot = load_snapshot(&pool, m_id).await.unwrap();
        let mut per_field: PerFieldRows = std::collections::HashMap::new();
        per_field.insert(
            "contributors.author".into(),
            vec![(
                "opf".into(),
                PolicyInputRow {
                    id: author_row_id,
                    value_hash: value_hash::value_hash("contributors.author", &author_value),
                },
            )],
        );
        per_field.insert(
            "contributors.editor".into(),
            vec![(
                "opf".into(),
                PolicyInputRow {
                    id: editor_row_id,
                    value_hash: value_hash::value_hash("contributors.editor", &editor_value),
                },
            )],
        );

        let mut tx = pool.begin().await.unwrap();
        let outcome = apply_canonical_batch(&mut tx, &snapshot, &per_field)
            .await
            .unwrap();
        tx.commit().await.unwrap();

        assert_eq!(
            outcome.skipped_locked, 1,
            "locked contributors.editor must be skipped"
        );
        assert_eq!(
            outcome.staged, 1,
            "unlocked contributors.author must still stage"
        );
        assert_eq!(outcome.applied, 0, "contributors.* never auto-applies");
    }

    /// Insert a `pending` journal row directly (bypassing the fan-out) with a
    /// real `value_hash`, for use as an `apply_canonical_batch` input.
    async fn insert_pending_journal_row(
        pool: &PgPool,
        manifestation_id: Uuid,
        field_name: &str,
        raw_value: &serde_json::Value,
    ) -> Uuid {
        let hash = value_hash::value_hash(field_name, raw_value);
        sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
                 (manifestation_id, source, field_name, new_value, value_hash, \
                  match_type, confidence_score) \
             VALUES ($1, 'opf', $2, $3, $4, 'title', 0.5) \
             RETURNING id",
            manifestation_id,
            field_name,
            raw_value,
            hash,
        )
        .fetch_one(pool)
        .await
        .unwrap()
    }

    // ── Phase-direct tests ────────────────────────────
    //
    // The phase decomposition makes it cheap to exercise tail-of-distribution
    // scenarios that would otherwise need three configured wiremock servers
    // and a full `run_once` integration call.

    /// Two sources agree on a hash → first Apply fires, the inner loop
    /// `break`s, no second Apply, exactly one writeback enqueue.
    #[sqlx::test(migrations = "./migrations")]
    async fn apply_canonical_batch_breaks_after_first_apply_on_agreement(pool: PgPool) {
        let pool = ingestion_pool_for(&pool).await;
        let isbn = "9780553283686";
        let marker = Uuid::new_v4().simple().to_string();
        let (work_id, m_id) = insert_enrich_fixture(&pool, isbn, &marker).await;

        let agreed = SourceResult {
            field_name: "publisher".into(),
            raw_value: serde_json::json!(format!("Agreed Publisher {marker}")),
            match_type: "isbn".into(),
        };

        let mut tx = pool.begin().await.unwrap();
        let id_ol = upsert_journal_row(&mut tx, m_id, "openlibrary", &agreed)
            .await
            .unwrap();
        let id_gb = upsert_journal_row(&mut tx, m_id, "googlebooks", &agreed)
            .await
            .unwrap();
        let hash = value_hash::value_hash(&agreed.field_name, &agreed.raw_value);
        let mut per_field: PerFieldRows = std::collections::HashMap::new();
        per_field.insert(
            "publisher".into(),
            vec![
                (
                    "openlibrary".into(),
                    PolicyInputRow {
                        id: id_ol,
                        value_hash: hash.clone(),
                    },
                ),
                (
                    "googlebooks".into(),
                    PolicyInputRow {
                        id: id_gb,
                        value_hash: hash.clone(),
                    },
                ),
            ],
        );

        let snapshot = Snapshot {
            manifestation_id: m_id,
            work_id,
            lookup_keys: Vec::new(),
            canonical: CanonicalState::default(),
        };

        let outcome = apply_canonical_batch(&mut tx, &snapshot, &per_field)
            .await
            .unwrap();
        tx.commit().await.unwrap();

        assert_eq!(
            outcome.applied, 1,
            "agreement should Apply once; break must prevent the second source from re-applying"
        );
        assert_eq!(outcome.staged, 0);
        assert_eq!(outcome.skipped_locked, 0);

        let writeback_rows = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(
            writeback_rows, 1,
            "exactly one writeback row expected; got {writeback_rows}"
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn apply_canonical_batch_required_text_admission(pool: PgPool) {
        // REV-REQ-0102 criteria 2, 4 and 5; REV-REQ-0052 criterion 1.
        let ing = ingestion_pool_for(&pool).await;
        for (index, (field, raw, expected)) in [
            ("title", json!(" \t\n\u{000c}\r"), None),
            ("language", json!("en_US"), None),
            ("language", json!(17), None),
            ("language", json!("English"), Some("english")),
            ("language", json!("en-au"), Some("en-AU")),
        ]
        .into_iter()
        .enumerate()
        {
            let (work_id, mid) =
                insert_enrich_fixture(&ing, "9780812550702", &format!("admission-{index}")).await;
            let mut tx = ing.begin().await.unwrap();
            let result = SourceResult {
                field_name: field.into(),
                raw_value: raw.clone(),
                match_type: "isbn".into(),
            };
            let version = upsert_journal_row(&mut tx, mid, "openlibrary", &result)
                .await
                .unwrap();
            let mut fields = PerFieldRows::new();
            fields.insert(
                field.into(),
                vec![(
                    "openlibrary".into(),
                    PolicyInputRow {
                        id: version,
                        value_hash: value_hash::value_hash(field, &raw),
                    },
                )],
            );
            let snapshot = Snapshot {
                manifestation_id: mid,
                work_id,
                lookup_keys: Vec::new(),
                canonical: CanonicalState::default(),
            };
            let outcome = apply_canonical_batch(&mut tx, &snapshot, &fields)
                .await
                .unwrap();
            tx.commit().await.unwrap();
            let admitted = expected.is_some();
            assert_eq!(outcome.applied, usize::from(admitted));
            let canonical = sqlx::query!("SELECT title, title_version_id, language, language_version_id FROM works WHERE id = $1", work_id).fetch_one(&ing).await.unwrap();
            assert_eq!(canonical.title, "");
            assert!(canonical.title_version_id.is_none());
            assert_eq!(canonical.language.as_deref(), expected);
            assert_eq!(canonical.language_version_id, admitted.then_some(version));
            let recorded = sqlx::query_scalar!(
                "SELECT new_value FROM metadata_versions WHERE id = $1",
                version
            )
            .fetch_one(&ing)
            .await
            .unwrap();
            assert_eq!(recorded, raw);
            let jobs = sqlx::query!(
                "SELECT field_name FROM writeback_jobs WHERE manifestation_id = $1",
                mid
            )
            .fetch_all(&ing)
            .await
            .unwrap();
            if admitted {
                assert!(
                    jobs.iter()
                        .any(|job| job.field_name.as_deref() == Some(field))
                );
            } else {
                assert!(jobs.is_empty());
            }
        }
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn apply_canonical_batch_skips_malformed_pub_date(pool: PgPool) {
        let pool = ingestion_pool_for(&pool).await;
        let isbn = "9780812550702";
        let marker = Uuid::new_v4().simple().to_string();
        let (work_id, m_id) = insert_enrich_fixture(&pool, isbn, &marker).await;

        let bad = SourceResult {
            field_name: "pub_date".into(),
            raw_value: serde_json::json!("not-an-iso-date"),
            match_type: "isbn".into(),
        };

        let mut tx = pool.begin().await.unwrap();
        let id_bad = upsert_journal_row(&mut tx, m_id, "openlibrary", &bad)
            .await
            .unwrap();
        let hash = value_hash::value_hash(&bad.field_name, &bad.raw_value);
        let mut per_field: PerFieldRows = std::collections::HashMap::new();
        per_field.insert(
            "pub_date".into(),
            vec![(
                "openlibrary".into(),
                PolicyInputRow {
                    id: id_bad,
                    value_hash: hash,
                },
            )],
        );

        let snapshot = Snapshot {
            manifestation_id: m_id,
            work_id,
            lookup_keys: Vec::new(),
            canonical: CanonicalState::default(),
        };

        let outcome = apply_canonical_batch(&mut tx, &snapshot, &per_field)
            .await
            .unwrap();
        tx.commit().await.unwrap();

        assert_eq!(
            outcome.applied, 0,
            "malformed pub_date must not count as applied"
        );
        assert_eq!(outcome.staged, 0);
        assert_eq!(outcome.skipped_locked, 0);

        let pub_date =
            sqlx::query_scalar!("SELECT pub_date FROM manifestations WHERE id = $1", m_id,)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert!(pub_date.is_none(), "canonical pub_date must remain unset");

        let writeback_rows = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(
            writeback_rows, 0,
            "no writeback should be enqueued for a skipped apply"
        );
    }

    // REV-REQ-0072 AC2-4.
    #[sqlx::test(migrations = "./migrations")]
    async fn isbn_contract_invalid_provider(pool: PgPool) {
        let pool = ingestion_pool_for(&pool).await;
        for (field, raw) in [
            ("isbn_13", "4006381333931"),
            ("isbn_10", "0306406153"),
            ("isbn_13", "9780306406150"),
        ] {
            let marker = Uuid::new_v4().simple().to_string();
            let (work_id, m_id) = insert_isbnless_fixture(&pool, &marker).await;
            let bad = SourceResult {
                field_name: field.into(),
                raw_value: serde_json::json!(raw),
                match_type: "isbn".into(),
            };

            let mut tx = pool.begin().await.unwrap();
            let id_bad = upsert_journal_row(&mut tx, m_id, "openlibrary", &bad)
                .await
                .unwrap();
            let hash = value_hash::value_hash(&bad.field_name, &bad.raw_value);
            let mut per_field: PerFieldRows = std::collections::HashMap::new();
            per_field.insert(
                field.into(),
                vec![(
                    "openlibrary".into(),
                    PolicyInputRow {
                        id: id_bad,
                        value_hash: hash,
                    },
                )],
            );

            let snapshot = Snapshot {
                manifestation_id: m_id,
                work_id,
                lookup_keys: Vec::new(),
                canonical: CanonicalState::default(),
            };

            let outcome = apply_canonical_batch(&mut tx, &snapshot, &per_field)
                .await
                .unwrap();
            tx.commit().await.unwrap();

            assert_eq!(
                outcome.applied, 0,
                "invalid observation must not count as applied"
            );
            assert_eq!(outcome.staged, 0);
            assert_eq!(outcome.skipped_locked, 0);

            let row = sqlx::query!(
                "SELECT isbn_10, isbn_10_version_id, isbn_13, isbn_13_version_id FROM manifestations WHERE id = $1",
                m_id
            )
            .fetch_one(&pool)
            .await
            .unwrap();
            assert!(row.isbn_10.is_none() && row.isbn_10_version_id.is_none());
            assert!(row.isbn_13.is_none() && row.isbn_13_version_id.is_none());
            let journal = sqlx::query_scalar!(
                "SELECT new_value FROM metadata_versions WHERE id = $1",
                id_bad
            )
            .fetch_one(&pool)
            .await
            .unwrap();
            assert_eq!(journal, bad.raw_value);

            let writeback_rows = sqlx::query_scalar!(
                "SELECT COUNT(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
                m_id,
            )
            .fetch_one(&pool)
            .await
            .unwrap();
            assert_eq!(
                writeback_rows, 0,
                "no writeback should be enqueued for a skipped apply"
            );
        }
    }

    // ── external identifiers + ratings (native-id enrichment) ────────────

    /// ISBN-less fixture: no isbn column and an empty stub title, so lookup
    /// keys can only come from the identifier registry.
    async fn insert_isbnless_fixture(pool: &PgPool, marker: &str) -> (Uuid, Uuid) {
        let work_id = sqlx::query_scalar!(
            "INSERT INTO works (title, sort_title) VALUES ('', '') RETURNING id",
        )
        .fetch_one(pool)
        .await
        .unwrap();
        let path = format!("fixtures/orch-extid-{marker}.epub");
        let hash = format!("orch-extid-hash-{marker}");
        let manifestation_id = sqlx::query_scalar!(
            "WITH inserted AS (INSERT INTO manifestations \
               (library_id, work_id, format, file_path, ingestion_file_hash, current_file_hash, \
                file_size_bytes, ingestion_status, validation_status) \
             VALUES ((SELECT id FROM libraries WHERE configuration_key = 'default'), $1, 'epub'::manifestation_format, $2, $3, $3, 1000, \
                     'complete'::ingestion_status, 'clean'::validation_status) \
             RETURNING *), claimed AS (INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path, id FROM inserted) SELECT id AS \"id!\" FROM inserted",
            work_id,
            path,
            hash,
        )
        .fetch_one(pool)
        .await
        .unwrap();
        (work_id, manifestation_id)
    }

    async fn mock_ol_edition(server: &MockServer, olid: &str, body: serde_json::Value) {
        Mock::given(method("GET"))
            .and(path(format!("/books/{olid}.json")))
            .respond_with(ResponseTemplate::new(200).set_body_json(body))
            .mount(server)
            .await;
    }

    /// A populated work-level slot with a different value must Stage, not be
    /// overwritten: single-slot replacement stays an explicit human accept.
    #[sqlx::test(migrations = "./migrations")]
    async fn run_once_stages_when_registry_slot_populated_with_different_value(pool: PgPool) {
        let pool = ingestion_pool_for(&pool).await;
        let (ol, gb, hc) = (
            MockServer::start().await,
            MockServer::start().await,
            MockServer::start().await,
        );
        let marker = Uuid::new_v4().simple().to_string();
        let (work_id, m_id) = insert_isbnless_fixture(&pool, &marker).await;
        upsert_manifestation_identifier(&pool, m_id, "openlibrary", "OL7353617M", None)
            .await
            .unwrap();
        upsert_work_identifier(&pool, work_id, "openlibrary", "OL999W", None)
            .await
            .unwrap();

        mock_ol_edition(
            &ol,
            "OL7353617M",
            json!({"works": [{"key": "/works/OL45804W"}]}),
        )
        .await;

        let cfg = config_with_mock_sources();
        let sources = mock_sources(&ol.uri(), &gb.uri(), &hc.uri(), "test-token");
        let outcome = run_once_with_sources(&pool, &cfg, &sources, m_id)
            .await
            .unwrap();
        assert_eq!(outcome.applied, 0);
        assert_eq!(outcome.staged, 1, "disagreeing observation must Stage");

        let resident: String = sqlx::query_scalar!(
            "SELECT external_id FROM work_external_identifiers \
             WHERE work_id = $1 AND scheme = 'openlibrary'",
            work_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(resident, "OL999W", "populated slot must not be overwritten");

        let pending: i64 = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM metadata_versions \
             WHERE manifestation_id = $1 \
               AND field_name = 'identifiers.work.openlibrary' \
               AND status = 'pending'",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(pending, 1, "the observation stays pending for review");
    }

    /// Two sibling manifestations concurrently observing disagreeing
    /// work-level ids must not clobber: the work row is locked FOR UPDATE
    /// before the Apply-vs-Stage decision and the slot re-read under the
    /// lock, so the loser Stages against the winner's committed value.
    #[sqlx::test(migrations = "./migrations")]
    async fn run_once_concurrent_work_identifier_disagreement_stages(pool: PgPool) {
        let pool = ingestion_pool_for(&pool).await;
        let (ol, gb, hc) = (
            MockServer::start().await,
            MockServer::start().await,
            MockServer::start().await,
        );
        let marker = Uuid::new_v4().simple().to_string();
        let (work_id, m1) = insert_isbnless_fixture(&pool, &marker).await;
        let path2 = format!("fixtures/orch-conc-{marker}.epub");
        let hash2 = format!("orch-conc-hash-{marker}");
        let m2: Uuid = sqlx::query_scalar!(
            "WITH inserted AS (INSERT INTO manifestations \
               (library_id, work_id, format, file_path, ingestion_file_hash, current_file_hash, \
                file_size_bytes, ingestion_status, validation_status) \
             VALUES ((SELECT id FROM libraries WHERE configuration_key = 'default'), $1, 'epub'::manifestation_format, $2, $3, $3, 1000, \
                     'complete'::ingestion_status, 'clean'::validation_status) \
             RETURNING *), claimed AS (INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path, id FROM inserted) SELECT id AS \"id!\" FROM inserted",
            work_id,
            path2,
            hash2,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        upsert_manifestation_identifier(&pool, m1, "openlibrary", "OL111M", None)
            .await
            .unwrap();
        upsert_manifestation_identifier(&pool, m2, "openlibrary", "OL222M", None)
            .await
            .unwrap();

        mock_ol_edition(&ol, "OL111M", json!({"works": [{"key": "/works/OL111W"}]})).await;
        mock_ol_edition(&ol, "OL222M", json!({"works": [{"key": "/works/OL222W"}]})).await;

        let cfg = config_with_mock_sources();
        let sources = mock_sources(&ol.uri(), &gb.uri(), &hc.uri(), "test-token");
        let (a, b) = tokio::join!(
            run_once_with_sources(&pool, &cfg, &sources, m1),
            run_once_with_sources(&pool, &cfg, &sources, m2)
        );
        let (a, b) = (a.unwrap(), b.unwrap());
        assert_eq!(
            a.applied + b.applied,
            1,
            "exactly one run wins the empty slot"
        );
        assert_eq!(
            a.staged + b.staged,
            1,
            "the other run stages against the committed value"
        );

        let rows = sqlx::query!(
            "SELECT external_id FROM work_external_identifiers \
             WHERE work_id = $1 AND scheme = 'openlibrary'",
            work_id,
        )
        .fetch_all(&pool)
        .await
        .unwrap();
        assert_eq!(rows.len(), 1, "single slot survives the race");
        let resident = rows[0].external_id.clone();
        assert!(["OL111W", "OL222W"].contains(&resident.as_str()));

        let loser = if resident == "OL111W" {
            "OL222W"
        } else {
            "OL111W"
        };
        let pending: i64 = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM metadata_versions \
             WHERE field_name = 'identifiers.work.openlibrary' \
               AND new_value = to_jsonb($1::text) \
               AND status = 'pending' \
               AND manifestation_id IN ($2, $3)",
            loser,
            m1,
            m2,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(pending, 1, "the losing value stays pending for review");
    }

    /// A manifestation-level identifier entered manually while enrichment is
    /// mid-run must not be clobbered. The editor transaction holds the
    /// manifestation row FOR UPDATE (as the PATCH handler does at entry) and
    /// has written the slot but not yet committed when the enrichment batch
    /// starts; the batch must serialise behind the editor at its own
    /// manifestation-row lock, re-read the slot after the editor commits,
    /// and stage its disagreeing observation instead of overwriting the
    /// operator's value.
    ///
    /// The journal row is committed up front, modelling a repeat observation:
    /// on that path the journal upsert takes its DO UPDATE arm, which locks
    /// no parent row, so the batch-entry lock is the only thing standing
    /// between the emptiness decision and the concurrent edit (a fresh
    /// observation's INSERT would incidentally serialise through the FK
    /// check's KEY SHARE on the manifestation row and mask a missing lock).
    /// The test releases the editor only once the batch is provably blocked
    /// (an ungranted lock appears in `pg_locks`), so the decision window
    /// genuinely overlaps the edit.
    #[sqlx::test(migrations = "./migrations")]
    async fn manual_manifestation_identifier_edit_mid_run_is_not_clobbered(pool: PgPool) {
        let ing = ingestion_pool_for(&pool).await;
        let marker = Uuid::new_v4().simple().to_string();
        let isbn = format!("978{}", &marker[..10]);
        let (_work_id, m_id) = insert_enrich_fixture(&ing, &isbn, &marker).await;

        let field = "identifiers.manifestation.googlebooks";
        let provider_value = json!("volPROVIDER2");
        let provider_hash = value_hash::value_hash(field, &provider_value);
        let row_id = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
                 (manifestation_id, source, field_name, new_value, value_hash, \
                  match_type, confidence_score) \
             VALUES ($1, 'googlebooks', $2, $3, $4, 'isbn', 0.9) \
             RETURNING id",
            m_id,
            field,
            provider_value,
            provider_hash,
        )
        .fetch_one(&ing)
        .await
        .unwrap();

        // Editor: manifestation row locked, slot written, commit withheld.
        let mut editor_tx = ing.begin().await.unwrap();
        sqlx::query!(
            "SELECT id FROM manifestations WHERE id = $1 FOR UPDATE",
            m_id,
        )
        .fetch_optional(&mut *editor_tx)
        .await
        .unwrap();
        upsert_manifestation_identifier(&mut *editor_tx, m_id, "googlebooks", "volOPERATOR1", None)
            .await
            .unwrap();

        // Enrichment: canonical batch over the pre-journaled observation, in
        // its own transaction.
        let run = {
            let ing = ing.clone();
            async move {
                let snapshot = load_snapshot(&ing, m_id).await.unwrap();
                let mut tx = ing.begin().await.unwrap();
                let mut per_field: PerFieldRows = std::collections::HashMap::new();
                per_field.insert(
                    field.into(),
                    vec![(
                        "googlebooks".into(),
                        PolicyInputRow {
                            id: row_id,
                            value_hash: provider_hash,
                        },
                    )],
                );
                let outcome = apply_canonical_batch(&mut tx, &snapshot, &per_field)
                    .await
                    .unwrap();
                tx.commit().await.unwrap();
                outcome
            }
        };
        let batch = tokio::spawn(run);

        // Release the editor only once the batch is provably waiting on it.
        let mut waited_ms = 0;
        loop {
            let blocked: i64 = sqlx::query_scalar!(
                "SELECT count(*) AS \"count!\" FROM pg_locks WHERE NOT granted",
            )
            .fetch_one(&pool)
            .await
            .unwrap();
            if blocked > 0 {
                break;
            }
            assert!(
                waited_ms < 5000,
                "enrichment batch never blocked behind the editor transaction"
            );
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
            waited_ms += 10;
        }
        editor_tx.commit().await.unwrap();

        let outcome = batch.await.unwrap();
        assert_eq!(
            outcome.applied, 0,
            "the operator's mid-run edit owns the slot; enrichment must not apply"
        );
        assert_eq!(
            outcome.staged, 1,
            "the provider observation stages as a disagreement"
        );

        let resident: String = sqlx::query_scalar!(
            "SELECT external_id FROM manifestation_external_identifiers \
             WHERE manifestation_id = $1 AND scheme = 'googlebooks'",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(
            resident, "volOPERATOR1",
            "the operator value survives the race"
        );

        let pending: i64 = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM metadata_versions \
             WHERE field_name = 'identifiers.manifestation.googlebooks' \
               AND new_value = to_jsonb('volPROVIDER2'::text) \
               AND status = 'pending' \
               AND manifestation_id = $1",
            m_id,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(pending, 1, "the provider value stays pending for review");
    }

    struct PausedScalarSource {
        started: Arc<tokio::sync::Notify>,
        resume: Arc<tokio::sync::Notify>,
    }

    #[async_trait::async_trait]
    impl MetadataSource for PausedScalarSource {
        fn id(&self) -> &'static str {
            "googlebooks"
        }
        fn enabled(&self) -> bool {
            true
        }
        async fn lookup(
            &self,
            _ctx: &LookupCtx<'_>,
            _key: &LookupKey,
        ) -> Result<LookupOutcome, SourceError> {
            self.started.notify_one();
            self.resume.notified().await;
            Ok(LookupOutcome {
                fields: [
                    ("title", json!("Provider title")),
                    ("subtitle", json!("Provider subtitle")),
                    ("description", json!("Provider description")),
                    ("language", json!("en")),
                    ("publisher", json!("Provider publisher")),
                    ("pub_date", json!("2026-01")),
                    ("pages", json!(200)),
                    ("isbn_10", json!("0 8044-2957-X")),
                    ("isbn_13", json!("979 10-90636-07-1")),
                ]
                .into_iter()
                .map(|(field, raw_value)| SourceResult {
                    field_name: field.into(),
                    raw_value,
                    match_type: "isbn".into(),
                })
                .collect(),
                ..LookupOutcome::default()
            })
        }
    }

    async fn scalar_run_with_intervening_edit(pool: &PgPool, edit: bool) {
        let ing = ingestion_pool_for(pool).await;
        let marker = Uuid::new_v4().simple().to_string();
        let (work_id, m_id) = insert_enrich_fixture(&ing, "9780451524935", &marker).await;
        sqlx::query!(
            "UPDATE manifestations SET isbn_13 = NULL WHERE id = $1",
            m_id
        )
        .execute(&ing)
        .await
        .unwrap();
        upsert_manifestation_identifier(
            &mut *ing.acquire().await.unwrap(),
            m_id,
            "googlebooks",
            "fixtureVolume",
            None,
        )
        .await
        .unwrap();
        let started = Arc::new(tokio::sync::Notify::new());
        let resume = Arc::new(tokio::sync::Notify::new());
        let source: Arc<dyn MetadataSource> = Arc::new(PausedScalarSource {
            started: Arc::clone(&started),
            resume: Arc::clone(&resume),
        });
        let run_pool = ing.clone();
        let run = tokio::spawn(async move {
            run_once_with_sources(&run_pool, &config_with_mock_sources(), &[source], m_id)
                .await
                .unwrap()
        });
        tokio::time::timeout(Duration::from_secs(5), started.notified())
            .await
            .unwrap();
        if edit {
            let mut tx = ing.begin().await.unwrap();
            sqlx::query!(
                "SELECT id FROM manifestations WHERE id = $1 FOR UPDATE",
                m_id
            )
            .fetch_one(&mut *tx)
            .await
            .unwrap();
            sqlx::query!(
                "UPDATE works SET title = 'Operator title', subtitle = 'Operator subtitle', \
                 description = 'Operator description', language = 'fr' WHERE id = $1",
                work_id,
            )
            .execute(&mut *tx)
            .await
            .unwrap();
            sqlx::query!(
                "UPDATE manifestations SET publisher = 'Operator publisher', \
                 pub_date = '2025-01-01', pages = 300, isbn_10 = '0306406152', \
                 isbn_13 = '9780306406157' WHERE id = $1",
                m_id,
            )
            .execute(&mut *tx)
            .await
            .unwrap();
            tx.commit().await.unwrap();
        }
        resume.notify_one();
        let outcome = run.await.unwrap();
        assert_eq!(outcome.applied, if edit { 0 } else { 8 });
        assert_eq!(outcome.staged, if edit { 9 } else { 1 });
        assert_scalar_run_state(&ing, m_id, edit).await;
    }

    async fn assert_scalar_run_state(ing: &PgPool, m_id: Uuid, edit: bool) {
        let current = load_snapshot(ing, m_id).await.unwrap().canonical;
        assert_eq!(
            current.title.as_deref(),
            Some(if edit {
                "Operator title"
            } else {
                "Provider title"
            })
        );
        assert_eq!(
            current.subtitle.as_deref(),
            Some(if edit {
                "Operator subtitle"
            } else {
                "Provider subtitle"
            })
        );
        assert_eq!(
            current.language.as_deref(),
            Some(if edit { "fr" } else { "en" })
        );
        assert_eq!(
            current.description.as_deref(),
            if edit {
                Some("Operator description")
            } else {
                None
            }
        );
        assert_eq!(
            current.publisher.as_deref(),
            Some(if edit {
                "Operator publisher"
            } else {
                "Provider publisher"
            })
        );
        assert_eq!(
            current.pub_date.as_deref(),
            Some(if edit { "2025-01-01" } else { "2026-01" })
        );
        assert_eq!(current.pages, Some(if edit { 300 } else { 200 }));
        assert_eq!(
            current.isbn_10.as_deref(),
            Some(if edit { "0306406152" } else { "080442957X" })
        );
        assert_eq!(
            current.isbn_13.as_deref(),
            Some(if edit {
                "9780306406157"
            } else {
                "9791090636071"
            })
        );
        let rows = sqlx::query!(
            "SELECT mv.field_name, mv.new_value, mv.status::text AS \"status!\", \
             (mv.id IN (w.title_version_id, w.subtitle_version_id, w.description_version_id, \
              w.language_version_id, m.publisher_version_id, m.pub_date_version_id, \
              m.pages_version_id, m.isbn_10_version_id, m.isbn_13_version_id)) AS canonical \
             FROM metadata_versions mv JOIN manifestations m ON m.id = mv.manifestation_id \
             JOIN works w ON w.id = m.work_id WHERE m.id = $1",
            m_id,
        )
        .fetch_all(ing)
        .await
        .unwrap();
        assert_eq!(rows.len(), 9);
        for row in rows {
            assert_eq!(row.status, "pending");
            assert_eq!(
                row.canonical.unwrap_or(false),
                !edit && row.field_name != "description"
            );
        }
        let jobs = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            m_id,
        )
        .fetch_one(ing)
        .await
        .unwrap();
        assert_eq!(jobs, if edit { 0 } else { 8 });
    }

    // REV-REQ-0051 AC6; REV-REQ-0072 AC1,4; REV-REQ-0073 AC2-4.
    #[sqlx::test(migrations = "./migrations")]
    async fn scalar_empty_fields_fill_after_provider_round_trip(pool: PgPool) {
        scalar_run_with_intervening_edit(&pool, false).await;
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn scalar_edits_during_provider_round_trip_survive_and_stage(pool: PgPool) {
        scalar_run_with_intervening_edit(&pool, true).await;
    }
}
