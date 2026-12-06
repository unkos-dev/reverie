//! Per-job writeback orchestrator.
//!
//! Loads a typed library-relative snapshot, composes entry repairs with metadata
//! and cover changes, and publishes only an accepted candidate. Relocation and
//! forward recovery remain owned by the same claimed job.
//!
//! Blocking filesystem phases retain the concurrency permit. SQL stays async;
//! the queue owns terminal bookkeeping and events.
//!
//! ## `RLS` system-context invariant
//!
//! `run_once` MUST be called with a `PgPool` whose connections set the
//! Postgres `GUC` `app.system_context = 'writeback'` on `after_connect`.
//! The `manifestations_update_system` and `manifestations_select_system`
//! `RLS` policies match against this value; without it every
//! `UPDATE manifestations` write produces zero rows affected and the
//! `current_file_hash` update silently disappears.  The writeback pool is
//! created by `crate::test_support::db::writeback_pool_for` in tests and by
//! `db::init_writeback_pool`, instantiated in `lib.rs::run` at runtime.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use crate::models::library_path_claim;
use crate::models::storage_library::LibraryId;
use crate::services::files::{LibraryFiles, LibraryLocation, RelativeFilePath};
#[cfg(test)]
use sha2::{Digest, Sha256};
use sqlx::{Acquire, PgPool, Postgres, Transaction};
use tokio::sync::OwnedSemaphorePermit;
use uuid::Uuid;

use crate::config::Config;
use crate::models::manifestation_format::ManifestationFormat;
use crate::services::epub::{self, repack, zip_layer};
use crate::services::ingestion::path_template;

use super::cover_embed;
use super::error::WritebackError;
use super::opf_rewrite::{self, Target};
use super::path_rename;
use super::{AttemptPhase, JobReason};

/// Terminal outcome of a single `run_once` call.
///
/// Permanent relocation diagnoses retain their intent until queue finalisation.
#[derive(Debug)]
pub enum RunOutcome {
    /// Confirmed relocation loss or external change requiring atomic finalisation.
    RelocationTerminal {
        /// The manifestation whose evidence was checked.
        manifestation_id: Uuid,
        /// The claimed job's stored reason.
        reason: String,
        /// The exact pair to clear while retaining claim exclusion.
        intent: RelocationIntent,
        /// Diagnosis recorded with the skipped job.
        diagnosis: String,
    },
    /// Writeback completed cleanly.  `current_file_hash` is the new
    /// on-disk `SHA-256`; the queue emits `writeback_complete` with it.
    Success {
        /// The manifestation that was updated.
        manifestation_id: Uuid,
        /// The `writeback_jobs.reason` string (e.g. `"metadata"`, `"cover"`).
        reason: String,
        /// Hex-encoded `SHA-256` of the on-disk file after writeback.
        current_file_hash: String,
    },
    /// Retrying will not help (unsupported format or missing file).  Bypasses the retry path directly to
    /// `mark_skipped`.  `skip_reason` is the user-facing explanation.
    Skipped {
        /// The manifestation the job referenced.
        manifestation_id: Uuid,
        /// The `writeback_jobs.reason` string.
        reason: String,
        /// Human-readable explanation stored in `writeback_jobs.error`.
        skip_reason: String,
    },
    /// Writeback failed in a way that's potentially retryable (the
    /// queue's `finish` decides whether `attempt_count` has reached
    /// `max_attempts` and escalates to `skipped`).
    Failed {
        /// The manifestation the job referenced.
        manifestation_id: Uuid,
        /// The `writeback_jobs.reason` string.
        reason: String,
        /// Error description stored in `writeback_jobs.error`.
        error: String,
    },
}

/// Checked relocation names within a manifestation's owning library.
#[derive(Clone, Debug)]
pub struct RelocationIntent {
    /// Recorded source before relocation.
    pub source: RelativeFilePath,
    /// Exact selected destination.
    pub destination: RelativeFilePath,
}

struct PendingCover {
    library_id: LibraryId,
    suffix: RelativeFilePath,
}

impl PendingCover {
    const PREFIX: &str = "_covers/pending/";

    fn new(library_id: LibraryId, path: &str) -> Result<Self, WritebackError> {
        let suffix = path
            .strip_prefix(Self::PREFIX)
            .ok_or(crate::services::files::LibraryFileError::InvalidLocation)?
            .parse()?;
        Ok(Self { library_id, suffix })
    }

    fn source_path(&self) -> PathBuf {
        Path::new(Self::PREFIX).join(self.suffix.as_path())
    }
}

struct RewriteResult {
    publication: repack::Published,
    pending_cover: Option<PendingCover>,
}

struct JobSnapshot {
    manifestation_id: Uuid,
    reason: JobReason,
    field_name: Option<String>,
    file_path: RelativeFilePath,
    library_id: LibraryId,
    current_file_hash: String,
    file_size_bytes: i64,
    relocation: Option<RelocationIntent>,
    format: ManifestationFormat,
    cover_path: Option<String>,
    title: Option<String>,
    subtitle: Option<String>,
    description: Option<String>,
    language: Option<String>,
    publisher: Option<String>,
    pub_date: Option<String>,
    isbn_10: Option<String>,
    isbn_13: Option<String>,
    /// Primary author's `sort_name` (role = 'author', position 0).
    /// Used to render the path template; `None` falls back to `Unknown`.
    primary_author: Option<String>,
}

/// Run a claimed writeback with bounded blocking phases and async SQL ownership.
///
/// # Errors
/// Returns source, candidate, relocation, task and database failures.
pub async fn run_once(
    pool: &PgPool,
    config: &Config,
    files: &LibraryFiles,
    job_id: Uuid,
    permit: Arc<OwnedSemaphorePermit>,
) -> Result<RunOutcome, WritebackError> {
    let mut snap = Arc::new(load_snapshot(pool, job_id).await?);
    if let Some(outcome) = reconcile(pool, files, job_id, &snap, Arc::clone(&permit)).await? {
        return Ok(outcome);
    }
    if snap.relocation.is_some() {
        snap = Arc::new(load_snapshot(pool, job_id).await?);
    }
    let manifestation_id = snap.manifestation_id;
    let reason = snap.reason.as_str().to_owned();
    if snap.reason.attempt_phase(false) == AttemptPhase::Carrier {
        return Ok(RunOutcome::Success {
            manifestation_id,
            reason,
            current_file_hash: snap.current_file_hash.clone(),
        });
    }
    if snap.format != ManifestationFormat::Epub {
        return Ok(RunOutcome::Skipped {
            manifestation_id,
            reason,
            skip_reason: format!("format_unsupported: {}", snap.format),
        });
    }
    let phase_snap = Arc::clone(&snap);
    let phase_files = files.clone();
    let published = blocking_phase(Arc::clone(&permit), move || {
        rewrite(&phase_snap, &phase_files)
    })
    .await?;
    let Some(published) = published else {
        return Ok(RunOutcome::Skipped {
            manifestation_id,
            reason,
            skip_reason: format!("file_missing: {}", snap.file_path.as_str()),
        });
    };
    let RewriteResult {
        publication,
        pending_cover,
    } = published;
    let new_hash = publication.hash;
    let post_has_cover = publication.report.has_usable_embedded_cover;
    let size = i64::try_from(publication.size)
        .map_err(|error| WritebackError::Persist(error.to_string()))?;
    let mut tx = pool.begin().await?;
    let mut selection = tx.begin().await?;
    let destination =
        select_destination(&mut selection, &snap, config, files, Arc::clone(&permit)).await;
    if destination.is_ok() {
        selection.commit().await?;
    } else {
        selection.rollback().await?;
    }
    let selected = destination.as_ref().map_or(None, Option::as_ref);
    if let Err(error) = sqlx::query!(
        "UPDATE manifestations SET current_file_hash = $1, has_embedded_cover = $3, file_size_bytes = $4, relocation_source_path = $5, relocation_destination_path = $6 WHERE id = $2",
        new_hash, manifestation_id, post_has_cover, size,
        selected.map(|_| snap.file_path.as_str()), selected.map(RelativeFilePath::as_str),
    ).execute(&mut *tx).await {
        tracing::error!(error = %error, %manifestation_id, final_path = snap.file_path.as_str(), attempted_hash = %new_hash,
            "writeback hash UPDATE failed after publication; a retry must reconcile");
        return Err(error.into());
    }
    tx.commit().await?;
    let durability_error = if let Some(destination) = destination? {
        let intent = RelocationIntent {
            source: snap.file_path.clone(),
            destination,
        };
        relocate(pool, files, &snap, &intent, &new_hash, Arc::clone(&permit)).await?
    } else {
        None
    };
    if let Some(error) = durability_error {
        return Ok(RunOutcome::Failed {
            manifestation_id,
            reason,
            error: format!("relocation durability uncertain: {error}"),
        });
    }
    if let Some(pending) = pending_cover {
        let files = files.clone();
        if let Err(error) = blocking_phase(Arc::clone(&permit), move || {
            move_cover_sidecar(&files, &pending)
        })
        .await
        {
            tracing::warn!(error = %error, %manifestation_id, "cover sidecar move failed");
        }
    }
    Ok(RunOutcome::Success {
        manifestation_id,
        reason,
        current_file_hash: new_hash,
    })
}

pub(super) async fn blocking_phase<T: Send + 'static>(
    permit: Arc<OwnedSemaphorePermit>,
    operation: impl FnOnce() -> Result<T, WritebackError> + Send + 'static,
) -> Result<T, WritebackError> {
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        operation()
    })
    .await?
}

fn metadata_target(snap: &JobSnapshot) -> Target<'_> {
    if snap.reason != JobReason::Metadata {
        return Target::default();
    }
    let selected = |field| snap.field_name.as_deref() == Some(field);
    Target {
        title: selected("title").then_some(snap.title.as_deref()).flatten(),
        subtitle: selected("subtitle").then_some(snap.subtitle.as_deref()),
        description: selected("description").then_some(snap.description.as_deref()),
        language: selected("language")
            .then_some(snap.language.as_deref())
            .flatten(),
        publisher: selected("publisher").then_some(snap.publisher.as_deref()),
        pub_date: selected("pub_date").then_some(snap.pub_date.as_deref()),
        isbn_10: selected("isbn_10").then_some(snap.isbn_10.as_deref()),
        isbn_13: selected("isbn_13").then_some(snap.isbn_13.as_deref()),
        series: None,
    }
}

fn rewrite(
    snap: &JobSnapshot,
    files: &LibraryFiles,
) -> Result<Option<RewriteResult>, WritebackError> {
    let location = LibraryLocation {
        library_id: snap.library_id,
        path: snap.file_path.clone(),
    };
    let opened = match files.open_source(&location) {
        Ok(opened) => opened,
        Err(crate::services::files::LibraryFileError::Io(error))
            if error.kind() == std::io::ErrorKind::NotFound =>
        {
            return Ok(None);
        }
        Err(error) => return Err(error.into()),
    };
    let (handle, pre_report) = epub::inspect(opened.file)?;
    if pre_report.outcome == epub::ValidationOutcome::Quarantined {
        return Err(epub::EpubError::CandidateRejected(
            "source archive rejected".into(),
            pre_report.issues,
        )
        .into());
    }
    let opf_path = pre_report
        .opf_data
        .as_ref()
        .map(|opf| opf.opf_path.as_str())
        .ok_or(WritebackError::MissingOpf)?;
    let repairs = epub::repair::RepairPlan::from_report(&pre_report);
    let opf_bytes = match repairs.replacement(&handle, opf_path)? {
        Some(bytes) => bytes,
        None => zip_layer::read_entry(&handle, opf_path).ok_or(WritebackError::MissingOpf)?,
    };
    let target = metadata_target(snap);
    let new_opf = opf_rewrite::transform(&opf_bytes, &target)?;
    let (pending_cover, cover_plan) = if snap.reason == JobReason::Cover
        && let Some(path) = snap.cover_path.as_ref()
    {
        let pending = PendingCover::new(snap.library_id, path)?;
        // THREAT: Pending cover bytes are opened only in the manifestation's owning library.
        let bytes = files
            .library(pending.library_id)?
            .read(pending.source_path())?;
        let plan = cover_embed::plan_embed(&new_opf, &bytes)?;
        (Some(pending), Some(plan))
    } else {
        (None, None)
    };
    let final_opf = cover_plan
        .as_ref()
        .and_then(|plan| plan.opf_replacement.as_ref())
        .unwrap_or(&new_opf);
    let opf_dir = opf_path
        .rsplit_once('/')
        .map_or("", |(directory, _)| directory);
    let mut replacements = HashMap::new();
    let mut additions = Vec::new();
    if let Some(plan) = &cover_plan {
        for (href, bytes) in &plan.binary_replacements {
            replacements.insert(resolve_opf_relative(opf_dir, href)?, bytes.clone());
        }
        for (href, bytes, compression) in &plan.additions {
            additions.push((
                resolve_opf_relative(opf_dir, href)?,
                bytes.clone(),
                *compression,
            ));
        }
    }
    let (parent, basename) = path_rename::parent(files.library(snap.library_id)?, &snap.file_path)?;
    match repack::publish(&parent, &basename, &pre_report, |candidate| {
        repack::with_modifications(
            &handle,
            candidate,
            Some(opf_path),
            Some(final_opf),
            &replacements,
            &additions,
            &repairs,
        )
    }) {
        Ok(publication) => Ok(Some(RewriteResult {
            publication,
            pending_cover,
        })),
        Err(error @ epub::EpubError::PublicationUncertain { .. }) => {
            tracing::error!(%error, manifestation_id = %snap.manifestation_id, "writeback publication uncertain; no relocation or row-success update");
            Err(error.into())
        }
        Err(error) => Err(error.into()),
    }
}

async fn select_destination(
    tx: &mut Transaction<'_, Postgres>,
    snap: &JobSnapshot,
    config: &Config,
    files: &LibraryFiles,
    permit: Arc<OwnedSemaphorePermit>,
) -> Result<Option<RelativeFilePath>, WritebackError> {
    let current = LibraryLocation {
        library_id: snap.library_id,
        path: snap.file_path.clone(),
    };
    if library_path_claim::owner(tx, &current).await? != Some(snap.manifestation_id) {
        return Err(WritebackError::Persist(
            "recorded path ownership changed".into(),
        ));
    }
    let Some(candidate) =
        render_target_path(snap, config.library_path.as_str(), snap.file_path.as_path())?
    else {
        return Ok(None);
    };
    let candidate: RelativeFilePath = candidate
        .to_str()
        .ok_or_else(|| WritebackError::Persist("non-UTF8 template path".into()))?
        .parse()?;
    if owned_candidate(&snap.file_path, &candidate) {
        return Ok(None);
    }
    for suffix in 1..=999 {
        let path = path_template::collision_candidate(&candidate, suffix)?;
        let location = LibraryLocation {
            library_id: snap.library_id,
            path: path.clone(),
        };
        library_path_claim::exclude(tx, &location).await?;
        if library_path_claim::owner(tx, &location)
            .await?
            .is_some_and(|owner| owner != snap.manifestation_id)
        {
            continue;
        }
        let phase_files = files.clone();
        let phase_location = location.clone();
        let occupied = blocking_phase(Arc::clone(&permit), move || {
            match phase_files
                .library(phase_location.library_id)?
                .symlink_metadata(phase_location.path.as_path())
            {
                Ok(_) => Ok(true),
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
                Err(error) => Err(error.into()),
            }
        })
        .await?;
        if !occupied && library_path_claim::reserve(tx, &location, snap.manifestation_id).await? {
            return Ok(Some(path));
        }
    }
    Err(WritebackError::Persist("collision suffix exhausted".into()))
}

async fn relocate(
    pool: &PgPool,
    files: &LibraryFiles,
    snap: &JobSnapshot,
    intent: &RelocationIntent,
    hash: &str,
    permit: Arc<OwnedSemaphorePermit>,
) -> Result<Option<std::io::Error>, WritebackError> {
    let phase_files = files.clone();
    let phase_intent = intent.clone();
    let library_id = snap.library_id;
    let hash = hash.to_owned();
    let movement = blocking_phase(permit, move || {
        let root = phase_files.library(library_id)?;
        path_rename::prepare_destination(root, &phase_intent.destination)?;
        path_rename::move_existing(root, &phase_intent.source, &phase_intent.destination, &hash)
    })
    .await?;
    record_movement(pool, snap.manifestation_id, intent, movement).await
}

async fn record_movement(
    pool: &PgPool,
    manifestation_id: Uuid,
    intent: &RelocationIntent,
    movement: path_rename::MoveResult,
) -> Result<Option<std::io::Error>, WritebackError> {
    match movement {
        path_rename::MoveResult::Durable => {
            finalise_location(pool, manifestation_id, intent, &intent.destination).await?;
            Ok(None)
        }
        path_rename::MoveResult::VisibleUncertain(error) => {
            tracing::error!(%error, location = intent.destination.as_str(), "relocation visible with unconfirmed durability");
            let update = sqlx::query!(
                "UPDATE manifestations SET file_path = $1 WHERE id = $2 AND relocation_source_path = $3 AND relocation_destination_path = $1",
                intent.destination.as_str(), manifestation_id, intent.source.as_str(),
            ).execute(pool).await?;
            if update.rows_affected() != 1 {
                return Err(sqlx::Error::RowNotFound.into());
            }
            Ok(Some(error))
        }
    }
}

async fn finalise_location(
    pool: &PgPool,
    manifestation_id: Uuid,
    intent: &RelocationIntent,
    location: &RelativeFilePath,
) -> Result<(), WritebackError> {
    let mut tx = pool.begin().await?;
    finalise_location_in(&mut tx, manifestation_id, intent, location).await?;
    tx.commit().await?;
    Ok(())
}

async fn finalise_location_in(
    tx: &mut Transaction<'_, Postgres>,
    manifestation_id: Uuid,
    intent: &RelocationIntent,
    location: &RelativeFilePath,
) -> Result<(), WritebackError> {
    let update = sqlx::query!(
        "UPDATE manifestations SET file_path = $1, relocation_source_path = NULL, relocation_destination_path = NULL WHERE id = $2 AND relocation_source_path = $3 AND relocation_destination_path = $4",
        location.as_str(), manifestation_id, intent.source.as_str(), intent.destination.as_str(),
    ).execute(&mut **tx).await?;
    if update.rows_affected() != 1 {
        return Err(sqlx::Error::RowNotFound.into());
    }
    library_path_claim::release_obsolete(tx, manifestation_id).await?;
    Ok(())
}

async fn reconcile(
    pool: &PgPool,
    files: &LibraryFiles,
    job_id: Uuid,
    snap: &JobSnapshot,
    permit: Arc<OwnedSemaphorePermit>,
) -> Result<Option<RunOutcome>, WritebackError> {
    reconcile_with(pool, files, job_id, snap, permit, path_rename::recover).await
}

async fn reconcile_with(
    pool: &PgPool,
    files: &LibraryFiles,
    job_id: Uuid,
    snap: &JobSnapshot,
    permit: Arc<OwnedSemaphorePermit>,
    recover: impl FnOnce(
        &cap_std::fs::Dir,
        &RelativeFilePath,
        &RelativeFilePath,
        &str,
        i64,
    ) -> Result<path_rename::Recovery, WritebackError>
    + Send
    + 'static,
) -> Result<Option<RunOutcome>, WritebackError> {
    let Some(intent) = &snap.relocation else {
        return Ok(None);
    };
    let mut tx = pool.begin().await?;
    sqlx::query!(
        "SELECT m.id FROM manifestations m JOIN writeback_jobs wj ON wj.manifestation_id = m.id
         WHERE wj.id = $1 AND wj.status = 'in_progress' AND m.id = $2
         AND m.relocation_source_path = $3 AND m.relocation_destination_path = $4
         FOR UPDATE OF m, wj",
        job_id,
        snap.manifestation_id,
        intent.source.as_str(),
        intent.destination.as_str(),
    )
    .fetch_one(&mut *tx)
    .await?;
    for path in [&intent.source, &intent.destination] {
        let location = LibraryLocation {
            library_id: snap.library_id,
            path: path.clone(),
        };
        if library_path_claim::owner(&mut tx, &location).await? != Some(snap.manifestation_id) {
            return Err(WritebackError::Persist(
                "relocation path ownership changed".into(),
            ));
        }
    }
    tx.commit().await?;
    let phase_files = files.clone();
    let phase_intent = intent.clone();
    let hash = snap.current_file_hash.clone();
    let size = snap.file_size_bytes;
    let library_id = snap.library_id;
    let recovery = blocking_phase(permit, move || {
        recover(
            phase_files.library(library_id)?,
            &phase_intent.source,
            &phase_intent.destination,
            &hash,
            size,
        )
    })
    .await?;
    let mut tx = pool.begin().await?;
    sqlx::query!(
        "SELECT id FROM writeback_jobs WHERE id = $1 AND manifestation_id = $2 AND status = 'in_progress' FOR UPDATE",
        job_id,
        snap.manifestation_id,
    )
    .fetch_one(&mut *tx)
    .await?;
    match recovery {
        path_rename::Recovery::VisibleUncertain(error) => {
            let diagnosis = format!("relocation durability uncertain: {error}");
            let update = sqlx::query!(
                "UPDATE manifestations SET file_path = $1 WHERE id = $2 AND relocation_source_path = $3 AND relocation_destination_path = $1",
                intent.destination.as_str(),
                snap.manifestation_id,
                intent.source.as_str(),
            )
            .execute(&mut *tx)
            .await?;
            if update.rows_affected() != 1 {
                return Err(sqlx::Error::RowNotFound.into());
            }
            tx.commit().await?;
            Ok(Some(RunOutcome::Failed {
                manifestation_id: snap.manifestation_id,
                reason: snap.reason.as_str().to_owned(),
                error: diagnosis,
            }))
        }
        path_rename::Recovery::Destination => {
            finalise_recovery(&mut tx, job_id, snap, intent).await?;
            tx.commit().await?;
            Ok(None)
        }
        path_rename::Recovery::SourceOccupied => {
            finalise_location_in(&mut tx, snap.manifestation_id, intent, &intent.source).await?;
            tx.commit().await?;
            Ok(Some(RunOutcome::Failed {
                manifestation_id: snap.manifestation_id,
                reason: snap.reason.as_str().to_owned(),
                error: "relocation destination occupied; source restored".into(),
            }))
        }
        path_rename::Recovery::Terminal(diagnosis) => Ok(Some(RunOutcome::RelocationTerminal {
            manifestation_id: snap.manifestation_id,
            reason: snap.reason.as_str().to_owned(),
            intent: intent.clone(),
            diagnosis: diagnosis.into(),
        })),
    }
}

async fn finalise_recovery(
    tx: &mut Transaction<'_, Postgres>,
    job_id: Uuid,
    snap: &JobSnapshot,
    intent: &RelocationIntent,
) -> Result<(), WritebackError> {
    finalise_location_in(tx, snap.manifestation_id, intent, &intent.destination).await?;
    if snap.reason.attempt_phase(true) == AttemptPhase::Recovery {
        let counted = sqlx::query!(
            "UPDATE writeback_jobs SET attempt_count = attempt_count + 1 WHERE id = $1 AND status = 'in_progress'",
            job_id,
        )
        .execute(&mut **tx)
        .await?;
        if counted.rows_affected() != 1 {
            return Err(sqlx::Error::RowNotFound.into());
        }
    }
    Ok(())
}

fn owned_candidate(current: &RelativeFilePath, candidate: &RelativeFilePath) -> bool {
    let current = current.as_path();
    let candidate = candidate.as_path();
    if current.parent() != candidate.parent() || current.extension() != candidate.extension() {
        return false;
    }
    let Some(stem) = candidate.file_stem().and_then(|stem| stem.to_str()) else {
        return false;
    };
    let Some(current_stem) = current.file_stem().and_then(|stem| stem.to_str()) else {
        return false;
    };
    if current_stem == stem {
        return true;
    }
    current_stem
        .strip_prefix(stem)
        .and_then(|suffix| suffix.strip_prefix(" ("))
        .and_then(|suffix| suffix.strip_suffix(')'))
        .is_some_and(|number| {
            number != "1"
                && !number.is_empty()
                && !number.starts_with('0')
                && number.bytes().all(|digit| digit.is_ascii_digit())
        })
}

/// Pure helper: compute the rendered target path from the snapshot +
/// library root.  Returns `None` when path-rename should be skipped
/// (empty `library_path`, or rendered path equals current `src_path`).
fn render_target_path(
    snap: &JobSnapshot,
    library_path: &str,
    src_path: &Path,
) -> Result<Option<PathBuf>, WritebackError> {
    if library_path.is_empty() {
        return Ok(None);
    }
    let mut vars: HashMap<String, String> = HashMap::new();
    if let Some(t) = snap.title.as_deref() {
        vars.insert("Title".into(), t.to_string());
    }
    if let Some(a) = snap.primary_author.as_deref() {
        vars.insert("Author".into(), a.to_string());
    }
    let ext = src_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("epub")
        .to_string();
    vars.insert("ext".into(), ext);

    let relative = path_template::render(path_template::DEFAULT_TEMPLATE, &vars);
    let relative = path_rename::normalise_relative(&relative)?;
    let candidate = relative;

    if candidate == src_path {
        Ok(None)
    } else {
        Ok(Some(candidate))
    }
}

// ── Snapshot load ─────────────────────────────────────────────────────────

async fn load_snapshot(pool: &PgPool, job_id: Uuid) -> Result<JobSnapshot, WritebackError> {
    let row = sqlx::query!(
        r#"SELECT wj.manifestation_id, wj.reason AS "reason: JobReason", wj.field_name,
                  m.work_id, m.library_id, m.file_path, m.current_file_hash, m.file_size_bytes,
                  m.relocation_source_path, m.relocation_destination_path,
                  m.format AS "format: ManifestationFormat",
                  m.cover_path,
                  m.publisher, m.pub_date, m.isbn_10, m.isbn_13,
                  w.title, w.subtitle, w.description, w.language
             FROM writeback_jobs wj
             JOIN manifestations m ON m.id = wj.manifestation_id
             JOIN works w          ON w.id = m.work_id
            WHERE wj.id = $1"#,
        job_id,
    )
    .fetch_optional(pool)
    .await?
    .ok_or(WritebackError::JobNotFound(job_id))?;

    let primary_author: Option<String> = sqlx::query_scalar!(
        "SELECT a.sort_name \
           FROM work_authors wa \
           JOIN authors a ON a.id = wa.author_id \
          WHERE wa.work_id = $1 AND wa.role = 'author' \
          ORDER BY wa.position \
          LIMIT 1",
        row.work_id,
    )
    .fetch_optional(pool)
    .await?;

    Ok(JobSnapshot {
        manifestation_id: row.manifestation_id,
        reason: row.reason,
        field_name: row.field_name,
        file_path: row.file_path.parse()?,
        library_id: LibraryId::from_uuid(row.library_id),
        current_file_hash: row.current_file_hash,
        file_size_bytes: row.file_size_bytes,
        relocation: match (row.relocation_source_path, row.relocation_destination_path) {
            (Some(source), Some(destination)) => Some(RelocationIntent {
                source: source.parse()?,
                destination: destination.parse()?,
            }),
            (None, None) => None,
            _ => return Err(WritebackError::Persist("unpaired relocation intent".into())),
        },
        format: row.format,
        cover_path: row.cover_path,
        title: Some(row.title),
        subtitle: row.subtitle,
        description: row.description,
        language: row.language,
        publisher: row.publisher,
        pub_date: row.pub_date,
        isbn_10: row.isbn_10,
        isbn_13: row.isbn_13,
        primary_author,
    })
}

// ── OPF path + entry helpers ──────────────────────────────────────────────

/// Resolve an OPF-relative href against the OPF's directory, yielding a
/// ZIP-absolute path suitable for `repack::with_modifications`.
/// Collapses `./` and rejects any `..` segment — symmetric with
/// `path_rename::normalise_relative`. Pre-writeback validation should
/// already reject pathological hrefs; this is a belt-and-braces check
/// at the writeback boundary.
fn resolve_opf_relative(opf_dir: &str, href: &str) -> Result<String, WritebackError> {
    if href.split('/').any(|seg| seg == "..") {
        return Err(WritebackError::Persist(format!(
            "opf-relative href contains ..: {href}"
        )));
    }
    if opf_dir.is_empty() {
        return Ok(href.to_string());
    }
    let stripped = href.strip_prefix("./").unwrap_or(href);
    Ok(format!("{opf_dir}/{stripped}"))
}

fn move_cover_sidecar(files: &LibraryFiles, cover: &PendingCover) -> Result<(), WritebackError> {
    let library = files.library(cover.library_id)?;
    let pending = library.open_dir("_covers/pending")?;
    let (source, source_name) = path_rename::parent(&pending, &cover.suffix)?;
    library.create_dir_all("_covers/accepted")?;
    let accepted = library.open_dir("_covers/accepted")?;
    if let Some(parent) = cover
        .suffix
        .as_path()
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
    {
        accepted.create_dir_all(parent)?;
    }
    let (destination, destination_name) = path_rename::parent(&accepted, &cover.suffix)?;
    source.rename(source_name, &destination, destination_name)?;
    Ok(())
}

#[cfg(test)]
#[expect(
    clippy::let_underscore_must_use,
    reason = "test code: discarding fmt::Write result on String in test helper is intentional; fmt::Write on String is infallible"
)]
pub(super) mod tests {
    use super::*;

    #[test]
    fn isbn_writeback_target() {
        let mut snap = JobSnapshot {
            manifestation_id: Uuid::new_v4(),
            reason: JobReason::Metadata,
            field_name: Some("isbn_10".into()),
            file_path: "book.epub".parse().unwrap(),
            library_id: LibraryId::from_uuid(Uuid::new_v4()),
            current_file_hash: String::new(),
            file_size_bytes: 0,
            relocation: None,
            format: ManifestationFormat::Epub,
            cover_path: None,
            title: None,
            subtitle: None,
            description: None,
            language: None,
            publisher: None,
            pub_date: None,
            isbn_10: None,
            isbn_13: None,
            primary_author: None,
        };
        // Data corruption boundary: only the tagged format receives the latest value or clear.
        assert_eq!(metadata_target(&snap).isbn_10, Some(None));
        assert_eq!(metadata_target(&snap).isbn_13, None);
        snap.isbn_10 = Some("080442957X".into());
        assert_eq!(metadata_target(&snap).isbn_10, Some(Some("080442957X")));
        snap.field_name = Some("isbn_13".into());
        assert_eq!(metadata_target(&snap).isbn_13, Some(None));
        assert_eq!(metadata_target(&snap).isbn_10, None);
        snap.isbn_13 = Some("9791090636071".into());
        assert_eq!(metadata_target(&snap).isbn_13, Some(Some("9791090636071")));
        snap.field_name = Some("title".into());
        assert_eq!(
            (
                metadata_target(&snap).isbn_10,
                metadata_target(&snap).isbn_13
            ),
            (None, None)
        );
        snap.field_name = None;
        assert_eq!(
            (
                metadata_target(&snap).isbn_10,
                metadata_target(&snap).isbn_13
            ),
            (None, None)
        );
    }

    async fn run_fixture(
        pool: &PgPool,
        config: &Config,
        job_id: Uuid,
        root: &Path,
    ) -> Result<RunOutcome, WritebackError> {
        let id = crate::models::storage_library::default_library_id(pool).await?;
        let root = root.to_str().unwrap().parse().unwrap();
        let files = LibraryFiles::open([(id, root)], &config.ingestion_path).unwrap();
        let permit = Arc::new(
            Arc::new(tokio::sync::Semaphore::new(1))
                .acquire_owned()
                .await
                .unwrap(),
        );
        super::run_once(pool, config, &files, job_id, permit).await
    }

    async fn persisted_path(pool: &PgPool, id: Uuid, root: &Path) -> PathBuf {
        let path = sqlx::query_scalar!("SELECT file_path FROM manifestations WHERE id = $1", id)
            .fetch_one(pool)
            .await
            .unwrap();
        root.join(path)
    }

    use crate::config::{CoverConfig, EnrichmentConfig, WritebackConfig};
    use crate::models::manifestation_format::ManifestationFormat;

    use crate::test_support::db::{ingestion_pool_for, writeback_pool_for};

    pub(in crate::services::writeback) fn test_config(
        library: &Path,
    ) -> (Config, crate::services::files::LibraryFiles) {
        let (storage_config, files) = crate::test_support::test_storage_config(
            Some(library),
            crate::models::storage_library::LibraryId::from_uuid(uuid::Uuid::new_v4()),
        );
        let config = Config {
            port: 3000,
            database_url: String::new().into(),
            library_path: storage_config.library_path,
            ingestion_path: storage_config.ingestion_path,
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
                enabled: false,
                concurrency: 1,
                poll_idle_secs: 30,
                fetch_budget_secs: 15,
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
            writeback: WritebackConfig {
                enabled: true,
                concurrency: 1,
                poll_idle_secs: 1,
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
            hardcover_api_token: None,
            operator_contact: None,
            public_url: None,
            mail: crate::config::MailConfig::default(),
        };
        (config, files)
    }

    /// Build an EPUB fixture whose container.xml points at a NON-default
    /// OPF path (`OEBPS/package.opf` instead of `content.opf`).  Returns
    /// the on-disk path as an owned string; the [`tempfile::TempDir`] is
    /// held in the tuple so the file persists for the test lifetime.
    fn make_fixture_epub(title: &str) -> (tempfile::TempDir, std::path::PathBuf) {
        make_fixture_epub_with_metadata(title, "")
    }

    pub(in crate::services::writeback) fn make_fixture_epub_with_metadata(
        title: &str,
        metadata: &str,
    ) -> (tempfile::TempDir, std::path::PathBuf) {
        let container_xml = br#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>"#;
        let opf = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="pub-id" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
  <metadata>
    <dc:identifier id="pub-id">urn:uuid:fixture</dc:identifier>
    <dc:title>{title}</dc:title>
    <dc:language>en</dc:language>
    {metadata}
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  </manifest>
  <spine><itemref idref="nav"/></spine>
</package>"#
        );
        let nav = br#"<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>nav</title></head><body><nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><ol><li><a href="nav.xhtml">nav</a></li></ol></nav></body></html>"#;

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("fixture.epub");
        let entries: Vec<(&str, &[u8], rawzip::CompressionMethod)> = vec![
            (
                "mimetype",
                b"application/epub+zip",
                rawzip::CompressionMethod::STORE,
            ),
            (
                "META-INF/container.xml",
                container_xml,
                rawzip::CompressionMethod::DEFLATE,
            ),
            (
                "OEBPS/package.opf",
                opf.as_bytes(),
                rawzip::CompressionMethod::DEFLATE,
            ),
            ("OEBPS/nav.xhtml", nav, rawzip::CompressionMethod::DEFLATE),
        ];
        std::fs::write(&path, crate::test_support::zip_fixture(&entries)).unwrap();
        (dir, path)
    }

    pub(in crate::services::writeback) fn initial_hex_sha256(bytes: &[u8]) -> String {
        let d = Sha256::digest(bytes);
        let mut s = String::with_capacity(64);
        for b in d {
            use std::fmt::Write;
            let _ = write!(s, "{b:02x}");
        }
        s
    }

    pub(in crate::services::writeback) async fn insert_fixture(
        ing_pool: &PgPool,
        marker: &str,
        file_path: &str,
        ingestion_hash: &str,
    ) -> (Uuid, Uuid) {
        let file_path = std::path::Path::new(file_path)
            .file_name()
            .unwrap()
            .to_str()
            .unwrap();
        let title = format!("WbFixture-{marker}");
        let work_id = sqlx::query_scalar!(
            "INSERT INTO works (title, sort_title) VALUES ($1, $1) RETURNING id",
            title,
        )
        .fetch_one(ing_pool)
        .await
        .unwrap();
        let m_id = sqlx::query_scalar!(
            // Set enrichment_status = 'complete' so these fixtures don't
            // leak into the enrichment queue's claim_next under parallel
            // test execution (the column defaults to 'pending').
            "WITH inserted AS (INSERT INTO manifestations \
               (library_id, work_id, format, file_path, ingestion_file_hash, current_file_hash, \
                file_size_bytes, ingestion_status, validation_status, enrichment_status) \
             VALUES ((SELECT id FROM libraries WHERE configuration_key = 'default'), $1, 'epub'::manifestation_format, $2, $3, $3, 1000, \
                     'complete'::ingestion_status, 'clean'::validation_status, \
                     'complete'::enrichment_status) \
             RETURNING *), claimed AS (INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path, id FROM inserted) SELECT id AS \"id!\" FROM inserted",
            work_id,
            file_path,
            ingestion_hash,
        )
        .fetch_one(ing_pool)
        .await
        .unwrap();
        (work_id, m_id)
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn relocation_collision_stale_recovery_never_adopts_foreign_identical_bytes(
        pool: PgPool,
    ) {
        let wb = writeback_pool_for(&pool).await;
        let (dir, files, job, snap) = recovery_fixture(&pool, "metadata").await;
        let intent = snap.relocation.as_ref().unwrap();
        let original = dir.path().join(intent.source.as_path());
        let destination = dir.path().join(intent.destination.as_path());
        std::fs::copy(&original, &destination).unwrap();
        finalise_location(&wb, snap.manifestation_id, intent, &intent.source)
            .await
            .unwrap();
        let (_, foreign) = insert_fixture(
            &pool,
            "foreign-identical",
            "foreign.epub",
            "foreign-identical",
        )
        .await;
        let mut tx = wb.begin().await.unwrap();
        assert!(
            library_path_claim::reserve(
                &mut tx,
                &LibraryLocation {
                    library_id: snap.library_id,
                    path: intent.destination.clone()
                },
                foreign
            )
            .await
            .unwrap()
        );
        tx.commit().await.unwrap();
        assert!(
            reconcile(&wb, &files, job, &snap, fixture_permit().await)
                .await
                .is_err()
        );
        assert_eq!(
            std::fs::read(original).unwrap(),
            std::fs::read(destination).unwrap()
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn relocation_collision_simultaneous_ingestion_and_writeback_keep_distinct_owners(
        pool: PgPool,
    ) {
        let wb = writeback_pool_for(&pool).await;
        let ing = ingestion_pool_for(&pool).await;
        let (dir, path) = make_fixture_epub("Title");
        let (work, id) = insert_fixture(
            &ing,
            "simultaneous",
            path.to_str().unwrap(),
            "older-ingestion-hash",
        )
        .await;
        sqlx::query!(
            "UPDATE works SET title = 'Title', sort_title = 'title' WHERE id = $1",
            work
        )
        .execute(&pool)
        .await
        .unwrap();
        let input = tempfile::tempdir().unwrap();
        std::fs::copy(&path, input.path().join("Title.epub")).unwrap();
        let library_id = crate::models::storage_library::default_library_id(&pool)
            .await
            .unwrap();
        let (mut config, _files) = test_config(dir.path());
        config.library_path = dir.path().to_str().unwrap().parse().unwrap();
        config.ingestion_path = input.path().to_str().unwrap().parse().unwrap();

        let files = LibraryFiles::open(
            [(library_id, config.library_path.clone())],
            &config.ingestion_path,
        )
        .unwrap();
        let job = sqlx::query_scalar!("INSERT INTO writeback_jobs (manifestation_id, reason, field_name) VALUES ($1, 'metadata', 'title') RETURNING id", id).fetch_one(&pool).await.unwrap();
        assert_eq!(
            super::super::queue::claim_next(&wb)
                .await
                .unwrap()
                .unwrap()
                .0,
            job
        );
        let cancel = tokio_util::sync::CancellationToken::new();
        let (handle, commands) = crate::services::ingestion::coordinator_channel();
        let settings = crate::test_support::test_settings();
        settings.write().await.ingestion.cleanup_imported = false;
        let worker = tokio::spawn(crate::services::ingestion::run_watcher(
            config.clone(),
            ing.clone(),
            cancel.clone(),
            files.clone(),
            settings,
            commands,
        ));
        handle.scan().await.unwrap();
        assert!(matches!(
            run_once(&wb, &config, &files, job, fixture_permit().await)
                .await
                .unwrap(),
            RunOutcome::Success { .. }
        ));
        tokio::time::timeout(std::time::Duration::from_secs(20), async {
            loop {
                let inputs = crate::models::ingestion_input::current_page(&ing, None)
                    .await
                    .unwrap();
                if inputs.iter().any(|input| {
                    input.status == crate::models::ingestion_input::InputStatus::Imported
                }) {
                    break;
                }
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            }
        })
        .await
        .unwrap();
        cancel.cancel();
        worker.await.unwrap().unwrap();
        let rows = sqlx::query!("SELECT m.id, m.file_path, c.manifestation_id FROM manifestations m JOIN library_path_claims c ON c.library_id = m.library_id AND c.path = m.file_path WHERE m.library_id = $1 ORDER BY m.id LIMIT 3", library_id.as_uuid()).fetch_all(&pool).await.unwrap();
        assert_eq!(rows.len(), 2);
        assert_ne!(rows[0].file_path, rows[1].file_path);
        for row in rows {
            assert_eq!(row.id, row.manifestation_id);
            assert!(dir.path().join(row.file_path).is_file());
        }
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn cover_writeback_input_refusal_preserves_source_and_row(pool: PgPool) {
        let app = writeback_pool_for(&pool).await;
        let ing = ingestion_pool_for(&pool).await;
        let mut png = std::io::Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(1, 1)
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let (dir, path) = make_fixture_epub_with_cover("Original", &png.into_inner());
        let original = std::fs::read(&path).unwrap();
        let hash = initial_hex_sha256(&original);
        let (_, id) = insert_fixture(&ing, "reject", path.to_str().unwrap(), &hash).await;
        let pending = dir.path().join("_covers/pending/invalid.png");
        std::fs::create_dir_all(pending.parent().unwrap()).unwrap();
        std::fs::write(&pending, b"\x89PNG\r\n\x1a\ninvalid image").unwrap();
        sqlx::query!(
            "UPDATE manifestations SET cover_path = $1 WHERE id = $2",
            "_covers/pending/invalid.png",
            id
        )
        .execute(&ing)
        .await
        .unwrap();
        let job = sqlx::query_scalar!("INSERT INTO writeback_jobs (manifestation_id, reason) VALUES ($1, 'cover') RETURNING id", id).fetch_one(&ing).await.unwrap();
        let result = run_fixture(&app, &test_config(dir.path()).0, job, dir.path()).await;
        assert!(matches!(
            result,
            Err(WritebackError::ValidationRegressed(_))
        ));
        assert_eq!(std::fs::read(&path).unwrap(), original);
        let row = sqlx::query!("SELECT file_path, current_file_hash, ingestion_file_hash FROM manifestations WHERE id = $1", id).fetch_one(&app).await.unwrap();
        assert_eq!(row.file_path, "fixture.epub");
        assert_eq!(row.current_file_hash, hash);
        assert_eq!(row.ingestion_file_hash, hash);
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn cover_writeback_rejects_undecodable_replacement_on_degraded_source(pool: PgPool) {
        let app = writeback_pool_for(&pool).await;
        let ing = ingestion_pool_for(&pool).await;
        let mut png = std::io::Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(1, 1)
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let (dir, path) = make_fixture_epub_with_cover("Original", &png.into_inner());
        let handle =
            epub::zip_layer::validate(std::fs::File::open(&path).unwrap(), &mut Vec::new())
                .unwrap();
        let replacements = std::collections::HashMap::from([(
            "OEBPS/nav.xhtml".to_owned(),
            b"<html>\xff</html>".to_vec(),
        )]);
        let mut degraded = std::io::Cursor::new(Vec::new());
        epub::repack::with_modifications(
            &handle,
            &mut degraded,
            None,
            None,
            &replacements,
            &[],
            &epub::repair::RepairPlan::default(),
        )
        .unwrap();
        std::fs::write(&path, degraded.into_inner()).unwrap();
        let report = epub::validate(std::fs::File::open(&path).unwrap()).unwrap();
        assert!(report.has_usable_embedded_cover);
        assert!(
            report
                .issues
                .iter()
                .any(|issue| matches!(issue.kind, epub::IssueKind::AmbiguousEncoding { .. }))
        );
        let original = std::fs::read(&path).unwrap();
        let hash = initial_hex_sha256(&original);
        let (_, id) = insert_fixture(&ing, "degraded-cover", path.to_str().unwrap(), &hash).await;
        sqlx::query!(
            "UPDATE manifestations SET current_file_hash = $1, has_embedded_cover = $3, file_size_bytes = $4, relocation_source_path = $5, relocation_destination_path = $6 WHERE id = $2",
            hash,
            id,
            true,
            i64::try_from(original.len()).unwrap(),
            Option::<&str>::None,
            Option::<&str>::None,
        )
        .execute(&app)
        .await
        .unwrap();
        let pending = dir.path().join("_covers/pending/invalid.png");
        std::fs::create_dir_all(pending.parent().unwrap()).unwrap();
        let invalid = b"\x89PNG\r\n\x1a\ninvalid image";
        std::fs::write(&pending, invalid).unwrap();
        sqlx::query!(
            "UPDATE manifestations SET cover_path = $1 WHERE id = $2",
            "_covers/pending/invalid.png",
            id
        )
        .execute(&ing)
        .await
        .unwrap();
        let job = sqlx::query_scalar!("INSERT INTO writeback_jobs (manifestation_id, reason) VALUES ($1, 'cover') RETURNING id", id).fetch_one(&ing).await.unwrap();
        let before = sqlx::query_scalar!(
            "SELECT has_embedded_cover FROM manifestations WHERE id = $1",
            id
        )
        .fetch_one(&app)
        .await
        .unwrap();
        assert_eq!(before, Some(true));
        assert!(matches!(
            run_fixture(&app, &test_config(dir.path()).0, job, dir.path()).await,
            Err(WritebackError::ValidationRegressed(_))
        ));
        assert_eq!(std::fs::read(&path).unwrap(), original);
        assert_eq!(std::fs::read(&pending).unwrap(), invalid);
        let row = sqlx::query!("SELECT file_path, current_file_hash, ingestion_file_hash FROM manifestations WHERE id = $1", id).fetch_one(&app).await.unwrap();
        assert_eq!(row.file_path, "fixture.epub");
        assert_eq!(row.current_file_hash, hash);
        assert_eq!(row.ingestion_file_hash, hash);
        assert_eq!(
            sqlx::query_scalar!(
                "SELECT has_embedded_cover FROM manifestations WHERE id = $1",
                id
            )
            .fetch_one(&app)
            .await
            .unwrap(),
            before
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn bounded_writeback_two_library_relative_sources_and_unknown_identity(pool: PgPool) {
        let app = writeback_pool_for(&pool).await;
        let ing = ingestion_pool_for(&pool).await;
        let default = crate::models::storage_library::default_library_id(&ing)
            .await
            .unwrap();
        let other = sqlx::query_scalar!(
            "INSERT INTO libraries (configuration_key) VALUES ('other') RETURNING id"
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        let other = LibraryId::from_uuid(other);
        let (first, first_path) = make_fixture_epub("First");
        let (second, second_path) = make_fixture_epub("Second");
        let first_root = first.path().to_str().unwrap().parse().unwrap();
        let second_root: crate::config::AbsoluteRootPath =
            second.path().to_str().unwrap().parse().unwrap();
        let files = LibraryFiles::open(
            [(default, first_root), (other, second_root.clone())],
            &second_root,
        )
        .unwrap();
        let first_original = std::fs::read(&first_path).unwrap();
        let second_original = std::fs::read(&second_path).unwrap();
        let (_, id) = insert_fixture(
            &ing,
            "two",
            second_path.to_str().unwrap(),
            &initial_hex_sha256(&second_original),
        )
        .await;
        sqlx::query!(
            "WITH changed AS (UPDATE manifestations SET library_id = $1 WHERE id = $2 RETURNING *), removed AS (DELETE FROM library_path_claims c USING changed m WHERE c.manifestation_id = m.id AND c.library_id <> m.library_id) INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path AS path, id FROM changed UNION SELECT library_id, relocation_source_path, id FROM changed WHERE relocation_source_path IS NOT NULL UNION SELECT library_id, relocation_destination_path, id FROM changed WHERE relocation_destination_path IS NOT NULL ON CONFLICT (library_id, path) DO NOTHING",
            other.as_uuid(),
            id
        )
        .execute(&ing)
        .await
        .unwrap();
        let job = sqlx::query_scalar!("INSERT INTO writeback_jobs (manifestation_id, reason, field_name) VALUES ($1, 'metadata', 'title') RETURNING id", id).fetch_one(&ing).await.unwrap();
        let semaphore = Arc::new(tokio::sync::Semaphore::new(1));
        let outcome = super::run_once(
            &app,
            &test_config(second.path()).0,
            &files,
            job,
            Arc::new(Arc::clone(&semaphore).acquire_owned().await.unwrap()),
        )
        .await
        .unwrap();
        assert!(matches!(outcome, RunOutcome::Success { .. }));
        assert_eq!(std::fs::read(first_path).unwrap(), first_original);
        let row = sqlx::query!("SELECT library_id, file_path, current_file_hash, ingestion_file_hash, file_size_bytes FROM manifestations WHERE id = $1", id).fetch_one(&app).await.unwrap();
        assert_eq!(row.library_id, other.as_uuid());
        let final_bytes = std::fs::read(second.path().join(&row.file_path)).unwrap();
        assert_eq!(row.current_file_hash, initial_hex_sha256(&final_bytes));
        assert_eq!(
            row.ingestion_file_hash,
            initial_hex_sha256(&second_original)
        );
        assert_eq!(
            row.file_size_bytes,
            i64::try_from(final_bytes.len()).unwrap()
        );
        let files = crate::test_support::test_library_files_at(
            &first.path().to_str().unwrap().parse().unwrap(),
            default,
        );
        let result = super::run_once(
            &app,
            &test_config(second.path()).0,
            &files,
            job,
            Arc::new(Arc::clone(&semaphore).acquire_owned().await.unwrap()),
        )
        .await;
        assert!(matches!(
            result,
            Err(WritebackError::Library(
                crate::services::files::LibraryFileError::UnknownLibrary
            ))
        ));
        assert_eq!(
            std::fs::read(second.path().join(row.file_path)).unwrap(),
            final_bytes
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn bounded_writeback_location_sql_failure_retains_forward_intent(pool: PgPool) {
        let app = writeback_pool_for(&pool).await;
        let ing = ingestion_pool_for(&pool).await;
        let (dir, path) = make_fixture_epub("Original");
        let (_, id) = insert_fixture(&ing, "forward", path.to_str().unwrap(), "original").await;
        let job = sqlx::query_scalar!(
            "INSERT INTO writeback_jobs (manifestation_id, reason) VALUES ($1, $2) RETURNING id",
            id,
            "metadata"
        )
        .fetch_one(&ing)
        .await
        .unwrap();
        assert_eq!(
            super::super::queue::claim_next(&app).await.unwrap(),
            Some((job, 1))
        );
        let mut snap = load_snapshot(&app, job).await.unwrap();
        let root = dir.path().to_str().unwrap().parse().unwrap();
        let files = crate::test_support::test_library_files_at(&root, snap.library_id);
        let published = rewrite(&snap, &files).unwrap().unwrap().publication;
        let accepted_bytes = std::fs::read(&path).unwrap();
        let intent = RelocationIntent {
            source: snap.file_path.clone(),
            destination: "relocated.epub".parse().unwrap(),
        };
        sqlx::query!("WITH changed AS (UPDATE manifestations SET current_file_hash = $1, file_size_bytes = $2, relocation_source_path = $3, relocation_destination_path = $4 WHERE id = $5 RETURNING *), removed AS (DELETE FROM library_path_claims c USING changed m WHERE c.manifestation_id = m.id AND c.library_id <> m.library_id) INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path AS path, id FROM changed UNION SELECT library_id, relocation_source_path, id FROM changed WHERE relocation_source_path IS NOT NULL UNION SELECT library_id, relocation_destination_path, id FROM changed WHERE relocation_destination_path IS NOT NULL ON CONFLICT (library_id, path) DO NOTHING",
            published.hash, i64::try_from(published.size).unwrap(), intent.source.as_str(), intent.destination.as_str(), id).execute(&app).await.unwrap();
        snap = load_snapshot(&app, job).await.unwrap();
        app.close().await;
        let result = relocate(
            &app,
            &files,
            &snap,
            &intent,
            &published.hash,
            fixture_permit().await,
        )
        .await;
        assert!(matches!(
            result,
            Err(WritebackError::Db(sqlx::Error::PoolClosed))
        ));
        assert!(!path.exists());
        assert_eq!(
            std::fs::read(dir.path().join("relocated.epub")).unwrap(),
            accepted_bytes
        );
        let wb = writeback_pool_for(&pool).await;
        let row = sqlx::query!("SELECT file_path, relocation_source_path, relocation_destination_path FROM manifestations WHERE id = $1", id).fetch_one(&wb).await.unwrap();
        assert_eq!(row.file_path, "fixture.epub");
        assert_eq!(row.relocation_source_path.as_deref(), Some("fixture.epub"));
        assert_eq!(
            row.relocation_destination_path.as_deref(),
            Some("relocated.epub")
        );
        assert!(
            reconcile(&wb, &files, job, &snap, fixture_permit().await)
                .await
                .unwrap()
                .is_none()
        );
        let row = sqlx::query!("SELECT file_path, relocation_source_path, current_file_hash FROM manifestations WHERE id = $1", id).fetch_one(&wb).await.unwrap();
        assert_eq!(row.file_path, "relocated.epub");
        assert!(row.relocation_source_path.is_none());
        assert_eq!(row.current_file_hash, published.hash);
    }

    async fn fixture_permit() -> Arc<OwnedSemaphorePermit> {
        Arc::new(
            Arc::new(tokio::sync::Semaphore::new(1))
                .acquire_owned()
                .await
                .unwrap(),
        )
    }

    async fn recovery_fixture(
        pool: &PgPool,
        reason: &str,
    ) -> (tempfile::TempDir, LibraryFiles, Uuid, JobSnapshot) {
        let ing = ingestion_pool_for(pool).await;
        let wb = writeback_pool_for(pool).await;
        let (dir, path) = make_fixture_epub("Original");
        let bytes = std::fs::read(&path).unwrap();
        let hash = initial_hex_sha256(&bytes);
        let (_, id) = insert_fixture(&ing, "recovery", path.to_str().unwrap(), &hash).await;
        sqlx::query!("WITH changed AS (UPDATE manifestations SET file_size_bytes = $2, relocation_source_path = file_path, relocation_destination_path = $3 WHERE id = $1 RETURNING *), removed AS (DELETE FROM library_path_claims c USING changed m WHERE c.manifestation_id = m.id AND c.library_id <> m.library_id) INSERT INTO library_path_claims (library_id, path, manifestation_id) SELECT library_id, file_path AS path, id FROM changed UNION SELECT library_id, relocation_source_path, id FROM changed WHERE relocation_source_path IS NOT NULL UNION SELECT library_id, relocation_destination_path, id FROM changed WHERE relocation_destination_path IS NOT NULL ON CONFLICT (library_id, path) DO NOTHING", id, i64::try_from(bytes.len()).unwrap(), "recovered.epub").execute(&wb).await.unwrap();
        let job = sqlx::query_scalar!("INSERT INTO writeback_jobs (manifestation_id, reason, status) VALUES ($1, $2, $3::text::writeback_status) RETURNING id", id, reason, "in_progress").fetch_one(&ing).await.unwrap();
        let snap = load_snapshot(&wb, job).await.unwrap();
        let root = dir.path().to_str().unwrap().parse().unwrap();
        let files = crate::test_support::test_library_files_at(&root, snap.library_id);
        (dir, files, job, snap)
    }

    /// Task 16 + Task 24: full `run_once` on a fixture EPUB whose OPF lives
    /// at `OEBPS/package.opf` (not the default `content.opf`).  Verifies:
    /// - the non-default OPF is discovered via `META-INF/container.xml`
    /// - the rewritten OPF carries the new title
    /// - `current_file_hash` changes after writeback
    /// - `ingestion_file_hash` is immutable across the writeback
    #[sqlx::test(migrations = "./migrations")]
    async fn publication_date_writeback_job_replays_field_intent(pool: PgPool) {
        use axum::http::{
            StatusCode,
            header::{AUTHORIZATION, IF_MATCH},
        };
        let ing = ingestion_pool_for(&pool).await;
        let app = crate::test_support::db::app_pool_for(&pool).await;
        let wb = writeback_pool_for(&pool).await;
        let metadata = "<dc:date opf:event=\"creation\">1900</dc:date><dc:date>2000</dc:date><meta property=\"dcterms:modified\">2020-01-01T00:00:00Z</meta>";
        let (dir, path) = make_fixture_epub_with_metadata("Original", metadata);
        let original = std::fs::read(&path).unwrap();
        let (_, id) = insert_fixture(
            &ing,
            "publication-intent",
            path.to_str().unwrap(),
            &initial_hex_sha256(&original),
        )
        .await;
        let (_, basic) = crate::test_support::db::create_admin_and_basic_auth(&app).await;
        let server = crate::test_support::db::server_with_real_pools(&app, &ing);
        let resource = format!("/api/v1/books/{id}/metadata");
        // REV-REQ-0052 criteria 1, 3 and 5.
        let current = server
            .get(&resource)
            .add_header(AUTHORIZATION, basic.clone())
            .await;
        let queued = server
            .patch(&resource)
            .add_header(AUTHORIZATION, basic.clone())
            .add_header(IF_MATCH, current.headers().get("etag").unwrap().clone())
            .json(&serde_json::json!({"pub_date": "2024"}))
            .await;
        assert_eq!(queued.status_code(), StatusCode::OK);
        for (index, (patch, expected, field)) in [
            (
                serde_json::json!({"pub_date": "2024-06"}),
                Some("2024-06"),
                "pub_date",
            ),
            (
                serde_json::json!({"publisher": "Precision Press"}),
                Some("2024-06"),
                "publisher",
            ),
            (serde_json::json!({"pub_date": null}), None, "pub_date"),
        ]
        .into_iter()
        .enumerate()
        {
            let current = server
                .get(&resource)
                .add_header(AUTHORIZATION, basic.clone())
                .await;
            let etag = current.headers().get("etag").unwrap().clone();
            let response = server
                .patch(&resource)
                .add_header(AUTHORIZATION, basic.clone())
                .add_header(IF_MATCH, etag)
                .json(&patch)
                .await;
            assert_eq!(
                response.status_code(),
                StatusCode::OK,
                "{}",
                response.text()
            );
            let jobs = sqlx::query!("SELECT id, field_name FROM writeback_jobs WHERE manifestation_id = $1 ORDER BY created_at, id", id).fetch_all(&ing).await.unwrap();
            let job = if index == 0 {
                jobs.first().unwrap()
            } else {
                jobs.last().unwrap()
            };
            assert_eq!(job.field_name.as_deref(), Some(field));
            let canonical = sqlx::query!(
                "SELECT pub_date, pub_date_version_id FROM manifestations WHERE id = $1",
                id
            )
            .fetch_one(&ing)
            .await
            .unwrap();
            assert_eq!(canonical.pub_date.as_deref(), expected);
            assert_eq!(canonical.pub_date_version_id.is_some(), expected.is_some());
            if let Some(pointer) = canonical.pub_date_version_id {
                let value = sqlx::query_scalar!(
                    "SELECT new_value FROM metadata_versions WHERE id = $1",
                    pointer
                )
                .fetch_one(&ing)
                .await
                .unwrap();
                assert_eq!(value, serde_json::json!(expected.unwrap()));
            }
            assert!(matches!(
                run_fixture(&wb, &test_config(dir.path()).0, job.id, dir.path())
                    .await
                    .unwrap(),
                RunOutcome::Success { .. }
            ));
            let bytes = std::fs::read(persisted_path(&ing, id, dir.path()).await).unwrap();
            let opf = String::from_utf8(
                zip_layer::read_entry_from_bytes(&bytes, "OEBPS/package.opf").unwrap(),
            )
            .unwrap();
            assert!(opf.contains("opf:event=\"creation\">1900</dc:date>"));
            assert!(opf.contains("property=\"dcterms:modified\">2020-01-01T00:00:00Z</meta>"));
            if let Some(value) = expected {
                assert!(opf.contains(&format!("<dc:date>{value}</dc:date>")));
            } else {
                assert!(!opf.contains("<dc:date>"));
            }
            let identity = sqlx::query!(
                "SELECT current_file_hash, file_size_bytes FROM manifestations WHERE id = $1",
                id
            )
            .fetch_one(&ing)
            .await
            .unwrap();
            assert_eq!(identity.current_file_hash, initial_hex_sha256(&bytes));
            assert_eq!(
                identity.file_size_bytes,
                i64::try_from(bytes.len()).unwrap()
            );
        }
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn run_once_finds_non_default_opf_and_updates_hash(pool: PgPool) {
        let app_pool = writeback_pool_for(&pool).await;
        let ing_pool = ingestion_pool_for(&pool).await;
        let marker = Uuid::new_v4().simple().to_string();

        let (_dir, path) = make_fixture_epub("Old Title");
        let original_bytes = std::fs::read(&path).unwrap();
        let original_hash = initial_hex_sha256(&original_bytes);

        let (work_id, m_id) =
            insert_fixture(&ing_pool, &marker, path.to_str().unwrap(), &original_hash).await;

        // Set the works.title to the new value.  Simulates the canonical
        // pointer having moved — our job represents the writeback that
        // follows.
        let new_title = format!("New Title {marker}");
        sqlx::query!(
            "UPDATE works SET title = $1 WHERE id = $2",
            new_title,
            work_id
        )
        .execute(&ing_pool)
        .await
        .unwrap();

        let job_id = sqlx::query_scalar!(
            "INSERT INTO writeback_jobs (manifestation_id, reason, field_name) \
             VALUES ($1, 'metadata', 'title') RETURNING id",
            m_id,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();

        let outcome = run_fixture(
            &app_pool,
            &test_config(path.parent().unwrap()).0,
            job_id,
            path.parent().unwrap(),
        )
        .await
        .unwrap();
        assert!(
            matches!(outcome, RunOutcome::Success { .. }),
            "run_once should succeed: {outcome:?}"
        );

        // OPF at OEBPS/package.opf should contain the new title.
        let new_bytes =
            std::fs::read(persisted_path(&app_pool, m_id, path.parent().unwrap()).await).unwrap();
        let opf_bytes = zip_layer::read_entry_from_bytes(&new_bytes, "OEBPS/package.opf").unwrap();
        let opf_str = String::from_utf8(opf_bytes).unwrap();
        assert!(
            opf_str.contains(&format!("<dc:title>{new_title}</dc:title>")),
            "new title not present in OPF at OEBPS/package.opf: {opf_str}"
        );

        // Hash columns: current changed, ingestion unchanged.
        let row = sqlx::query!(
            "SELECT current_file_hash, ingestion_file_hash \
             FROM manifestations WHERE id = $1",
            m_id,
        )
        .fetch_one(&app_pool)
        .await
        .unwrap();
        assert_ne!(
            row.current_file_hash, original_hash,
            "current_file_hash must change"
        );
        assert_eq!(
            row.ingestion_file_hash, original_hash,
            "ingestion_file_hash must NOT change"
        );
    }

    /// Task 24 continuation: two successive writebacks on the same
    /// manifestation.  `ingestion_file_hash` must be constant across
    /// both; `current_file_hash` must change each time.
    #[sqlx::test(migrations = "./migrations")]
    async fn bounded_writeback_ingestion_file_hash_immutable_across_writeback_chain(pool: PgPool) {
        let app_pool = writeback_pool_for(&pool).await;
        let ing_pool = ingestion_pool_for(&pool).await;
        let marker = Uuid::new_v4().simple().to_string();

        let (_dir, path) = make_fixture_epub("Initial");
        let original_bytes = std::fs::read(&path).unwrap();
        let original_hash = initial_hex_sha256(&original_bytes);

        let (work_id, m_id) =
            insert_fixture(&ing_pool, &marker, path.to_str().unwrap(), &original_hash).await;

        // First writeback: set title to A.
        let title_a = format!("First {marker}");
        sqlx::query!(
            "UPDATE works SET title = $1 WHERE id = $2",
            title_a,
            work_id
        )
        .execute(&ing_pool)
        .await
        .unwrap();
        let j1 = sqlx::query_scalar!(
            "INSERT INTO writeback_jobs (manifestation_id, reason, field_name) VALUES ($1, 'metadata', 'title') RETURNING id",
            m_id,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();
        run_fixture(
            &app_pool,
            &test_config(path.parent().unwrap()).0,
            j1,
            path.parent().unwrap(),
        )
        .await
        .unwrap();

        let hash_after_first = sqlx::query_scalar!(
            "SELECT current_file_hash FROM manifestations WHERE id = $1",
            m_id
        )
        .fetch_one(&app_pool)
        .await
        .unwrap();
        assert_ne!(hash_after_first, original_hash);

        // Second writeback: set title to B.
        let title_b = format!("Second {marker}");
        sqlx::query!(
            "UPDATE works SET title = $1 WHERE id = $2",
            title_b,
            work_id
        )
        .execute(&ing_pool)
        .await
        .unwrap();
        let j2 = sqlx::query_scalar!(
            "INSERT INTO writeback_jobs (manifestation_id, reason, field_name) VALUES ($1, 'metadata', 'title') RETURNING id",
            m_id,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();
        run_fixture(
            &app_pool,
            &test_config(path.parent().unwrap()).0,
            j2,
            path.parent().unwrap(),
        )
        .await
        .unwrap();

        let row = sqlx::query!(
            "SELECT current_file_hash, ingestion_file_hash FROM manifestations WHERE id = $1",
            m_id,
        )
        .fetch_one(&app_pool)
        .await
        .unwrap();
        assert_ne!(
            row.current_file_hash, hash_after_first,
            "second writeback must change current_file_hash again"
        );
        assert_eq!(
            row.ingestion_file_hash, original_hash,
            "ingestion_file_hash must NEVER change"
        );
    }

    /// Path-rename E2E: when the rendered
    /// path differs from the on-disk file, `run_once` must move the file
    /// AND update `manifestations.file_path`.
    #[sqlx::test(migrations = "./migrations")]
    async fn run_once_renames_file_to_template_path(pool: PgPool) {
        let app_pool = writeback_pool_for(&pool).await;
        let ing_pool = ingestion_pool_for(&pool).await;
        let marker = Uuid::new_v4().simple().to_string();

        // Build the fixture inside a tempdir that doubles as library_root.
        let (lib_dir, src_path) = make_fixture_epub(&format!("Initial-{marker}"));
        let original_bytes = std::fs::read(&src_path).unwrap();
        let original_hash = initial_hex_sha256(&original_bytes);
        let library_root = lib_dir.path().to_str().unwrap().to_string();

        let (work_id, m_id) = insert_fixture(
            &ing_pool,
            &marker,
            src_path.to_str().unwrap(),
            &original_hash,
        )
        .await;

        // Bind an author so the template renders {Author}/{Title}.epub.
        let author_sort = format!("Author{marker}");
        let author_id = sqlx::query_scalar!(
            "INSERT INTO authors (name, sort_name) VALUES ($1, $1) RETURNING id",
            author_sort,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();
        sqlx::query!(
            "INSERT INTO work_authors (work_id, author_id, role, position) \
             VALUES ($1, $2, 'author', 0)",
            work_id,
            author_id,
        )
        .execute(&ing_pool)
        .await
        .unwrap();

        // Set works.title to a value that drives a rename (template
        // renders to a different path than the fixture's tempdir name).
        let new_title = format!("Renamed{marker}");
        sqlx::query!(
            "UPDATE works SET title = $1 WHERE id = $2",
            new_title,
            work_id
        )
        .execute(&ing_pool)
        .await
        .unwrap();

        let job_id = sqlx::query_scalar!(
            "INSERT INTO writeback_jobs (manifestation_id, reason, field_name) \
             VALUES ($1, 'metadata', 'title') RETURNING id",
            m_id,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();

        // Use a config with the lib_dir as library_path so path-rename engages.
        let (mut cfg, _files) = test_config(lib_dir.path());
        cfg.library_path = library_root.parse().unwrap();

        let outcome = run_fixture(&app_pool, &cfg, job_id, src_path.parent().unwrap())
            .await
            .unwrap();
        assert!(
            matches!(outcome, RunOutcome::Success { .. }),
            "run_once should succeed: {outcome:?}"
        );

        // The src_path should no longer exist; the new template path should.
        let expected_new = std::path::PathBuf::from(&library_root)
            .join(&author_sort)
            .join(format!("{new_title}.epub"));
        assert!(
            !src_path.exists(),
            "old src path must be unlinked: {}",
            src_path.display()
        );
        assert!(
            expected_new.exists(),
            "rendered path must exist: {}",
            expected_new.display()
        );

        // DB: file_path updated, current_file_hash matches new file.
        let row = sqlx::query!(
            "SELECT file_path, current_file_hash FROM manifestations WHERE id = $1",
            m_id,
        )
        .fetch_one(&app_pool)
        .await
        .unwrap();
        assert_eq!(
            row.file_path,
            expected_new
                .strip_prefix(&library_root)
                .unwrap()
                .to_str()
                .unwrap()
        );
        assert_ne!(row.current_file_hash, original_hash);
    }

    /// Build a fixture EPUB that already carries an EPUB 3
    /// `cover-image` manifest entry and the supplied PNG bytes. Enables
    /// the cover-reason writeback to take the *same-media* branch of
    /// `plan_embed` — a binary replacement on the existing manifest
    /// item with no OPF rewrite — so the post-validation doesn't
    /// register the OPF structural change as a regression.
    fn make_fixture_epub_with_cover(
        title: &str,
        cover_bytes: &[u8],
    ) -> (tempfile::TempDir, std::path::PathBuf) {
        let container_xml = br#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>"#;
        let opf = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="pub-id" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
  <metadata>
    <dc:identifier id="pub-id">urn:uuid:fixture</dc:identifier>
    <dc:title>{title}</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="cover-image" href="images/cover.png" media-type="image/png" properties="cover-image"/>
  </manifest>
  <spine><itemref idref="nav"/></spine>
</package>"#
        );
        let nav = br#"<?xml version="1.0"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>nav</title></head><body><nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><ol><li><a href="nav.xhtml">nav</a></li></ol></nav></body></html>"#;

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("fixture.epub");
        let entries: Vec<(&str, &[u8], rawzip::CompressionMethod)> = vec![
            (
                "mimetype",
                b"application/epub+zip",
                rawzip::CompressionMethod::STORE,
            ),
            (
                "META-INF/container.xml",
                container_xml,
                rawzip::CompressionMethod::DEFLATE,
            ),
            (
                "OEBPS/package.opf",
                opf.as_bytes(),
                rawzip::CompressionMethod::DEFLATE,
            ),
            ("OEBPS/nav.xhtml", nav, rawzip::CompressionMethod::DEFLATE),
            (
                "OEBPS/images/cover.png",
                cover_bytes,
                rawzip::CompressionMethod::DEFLATE,
            ),
        ];
        std::fs::write(&path, crate::test_support::zip_fixture(&entries)).unwrap();
        (dir, path)
    }

    /// Collision branch of `resolve_collision`: if the rendered target
    /// already exists, the writeback lands at `<stem> (2).<ext>` instead.
    /// Guards against regressions where the suffix logic silently
    /// overwrites an unrelated pre-existing file at the rendered path.
    #[sqlx::test(migrations = "./migrations")]
    async fn bounded_writeback_run_once_rename_resolves_collision_with_suffix(pool: PgPool) {
        let app_pool = writeback_pool_for(&pool).await;
        let ing_pool = ingestion_pool_for(&pool).await;
        let marker = Uuid::new_v4().simple().to_string();

        let (lib_dir, src_path) = make_fixture_epub(&format!("Initial-{marker}"));
        let original_bytes = std::fs::read(&src_path).unwrap();
        let original_hash = initial_hex_sha256(&original_bytes);
        let library_root = lib_dir.path().to_str().unwrap().to_string();

        let (work_id, m_id) = insert_fixture(
            &ing_pool,
            &marker,
            src_path.to_str().unwrap(),
            &original_hash,
        )
        .await;

        let author_sort = format!("Author{marker}");
        let author_id = sqlx::query_scalar!(
            "INSERT INTO authors (name, sort_name) VALUES ($1, $1) RETURNING id",
            author_sort,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();
        sqlx::query!(
            "INSERT INTO work_authors (work_id, author_id, role, position) \
             VALUES ($1, $2, 'author', 0)",
            work_id,
            author_id,
        )
        .execute(&ing_pool)
        .await
        .unwrap();

        let new_title = format!("Renamed{marker}");
        sqlx::query!(
            "UPDATE works SET title = $1 WHERE id = $2",
            new_title,
            work_id,
        )
        .execute(&ing_pool)
        .await
        .unwrap();

        // Pre-create the exact rendered target so `resolve_collision`
        // must add the " (2)" suffix.  Place it under the expected
        // `{Author}/{Title}.epub` layout.
        let pre_existing_dir = std::path::PathBuf::from(&library_root).join(&author_sort);
        std::fs::create_dir_all(&pre_existing_dir).unwrap();
        let pre_existing_path = pre_existing_dir.join(format!("{new_title}.epub"));
        std::fs::write(&pre_existing_path, b"pre-existing-sentinel").unwrap();

        let job_id = sqlx::query_scalar!(
            "INSERT INTO writeback_jobs (manifestation_id, reason, field_name) \
             VALUES ($1, 'metadata', 'title') RETURNING id",
            m_id,
        )
        .fetch_one(&ing_pool)
        .await
        .unwrap();

        let (mut cfg, _files) = test_config(lib_dir.path());
        cfg.library_path = library_root.parse().unwrap();
        let outcome = run_fixture(&app_pool, &cfg, job_id, src_path.parent().unwrap())
            .await
            .unwrap();
        assert!(
            matches!(outcome, RunOutcome::Success { .. }),
            "run_once should succeed: {outcome:?}"
        );

        // Pre-existing file must be untouched.
        assert!(
            pre_existing_path.exists(),
            "collision target must not be overwritten"
        );
        assert_eq!(
            std::fs::read(&pre_existing_path).unwrap(),
            b"pre-existing-sentinel",
            "collision target contents must not change"
        );

        // Writeback landed at `<Title> (2).epub` instead.
        let expected_collision_path = pre_existing_dir.join(format!("{new_title} (2).epub"));
        assert!(
            expected_collision_path.exists(),
            "collision-suffixed path must exist: {}",
            expected_collision_path.display()
        );

        let db_path =
            sqlx::query_scalar!("SELECT file_path FROM manifestations WHERE id = $1", m_id,)
                .fetch_one(&app_pool)
                .await
                .unwrap();
        assert_eq!(
            db_path,
            expected_collision_path
                .strip_prefix(&library_root)
                .unwrap()
                .to_str()
                .unwrap(),
            "DB file_path must record the collision-suffixed path"
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn capability_cover_sidecar_invalid_missing_and_outside_sources_preserve_epub(
        pool: PgPool,
    ) {
        let wb = writeback_pool_for(&pool).await;
        let ing = ingestion_pool_for(&pool).await;
        let (dir, path) = make_fixture_epub("Original");
        let original = std::fs::read(&path).unwrap();
        let hash = initial_hex_sha256(&original);
        let (_, id) = insert_fixture(&ing, "sidecar-rejected", path.to_str().unwrap(), &hash).await;
        let job = sqlx::query_scalar!("INSERT INTO writeback_jobs (manifestation_id, reason) VALUES ($1, 'cover') RETURNING id", id).fetch_one(&ing).await.unwrap();
        for value in [
            "/tmp/outside.png",
            "../outside.png",
            "ordinary.png",
            "_covers/accepted/cover.png",
            "_covers/pending/",
            "_covers/pending/nested/../cover.png",
            "_covers/pending/C:/cover.png",
            "_covers/pending/missing.png",
        ] {
            sqlx::query!(
                "UPDATE manifestations SET cover_path = $1 WHERE id = $2",
                value,
                id
            )
            .execute(&ing)
            .await
            .unwrap();
            assert!(
                run_fixture(&wb, &test_config(dir.path()).0, job, dir.path())
                    .await
                    .is_err()
            );
            assert_eq!(std::fs::read(&path).unwrap(), original);
            let row = sqlx::query!("SELECT file_path, current_file_hash, ingestion_file_hash FROM manifestations WHERE id = $1", id)
                .fetch_one(&wb).await.unwrap();
            assert_eq!(row.current_file_hash, hash);
            assert_eq!(row.ingestion_file_hash, hash);
        }
        let outside = tempfile::tempdir().unwrap();
        let outside_file = outside.path().join("cover.png");
        std::fs::write(&outside_file, b"outside bytes").unwrap();
        std::fs::create_dir_all(dir.path().join("_covers/pending")).unwrap();
        std::os::unix::fs::symlink(&outside_file, dir.path().join("_covers/pending/cover.png"))
            .unwrap();
        sqlx::query!(
            "UPDATE manifestations SET cover_path = $1 WHERE id = $2",
            "_covers/pending/cover.png",
            id
        )
        .execute(&ing)
        .await
        .unwrap();
        assert!(
            run_fixture(&wb, &test_config(dir.path()).0, job, dir.path())
                .await
                .is_err()
        );
        assert_eq!(std::fs::read(&path).unwrap(), original);
        assert_eq!(std::fs::read(&outside_file).unwrap(), b"outside bytes");
        let library = crate::models::storage_library::default_library_id(&pool)
            .await
            .unwrap();
        let files = crate::test_support::test_library_files_at(
            &dir.path().to_str().unwrap().parse().unwrap(),
            library,
        );
        std::fs::remove_file(dir.path().join("_covers/pending/cover.png")).unwrap();
        std::fs::write(dir.path().join("_covers/pending/cover.png"), b"owned").unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("_covers/accepted")).unwrap();
        assert!(
            move_cover_sidecar(
                &files,
                &PendingCover::new(library, "_covers/pending/cover.png").unwrap()
            )
            .is_err()
        );
        assert_eq!(
            std::fs::read(dir.path().join("_covers/pending/cover.png")).unwrap(),
            b"owned"
        );
        assert_eq!(std::fs::read(&outside_file).unwrap(), b"outside bytes");
        assert_eq!(std::fs::read_dir(outside.path()).unwrap().count(), 1);
        std::fs::remove_file(dir.path().join("_covers/accepted")).unwrap();
        std::fs::remove_file(dir.path().join("_covers/pending/cover.png")).unwrap();
        std::fs::remove_dir(dir.path().join("_covers/pending")).unwrap();
        std::os::unix::fs::symlink(outside.path(), dir.path().join("_covers/pending")).unwrap();
        assert!(
            move_cover_sidecar(
                &files,
                &PendingCover::new(library, "_covers/pending/cover.png").unwrap()
            )
            .is_err()
        );
        assert_eq!(std::fs::read(&outside_file).unwrap(), b"outside bytes");
    }
}
