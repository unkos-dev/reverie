//! CRUD helpers for `field_locks`.
//!
//! A lock pins a specific (manifestation, `entity_type`, field) so the policy
//! engine's `decide` silently discards incoming observations for it.
//! The orchestrator pre-resolves locks before calling into `policy::decide`
//! so the policy module stays pure.

use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

/// Entity type string written into `field_locks.entity_type`.
/// `"work"` means the field lives on `works`; `"manifestation"` means
/// `manifestations`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntityType {
    /// The field belongs to the `works` table (e.g. `"title"`, `"language"`).
    Work,
    /// The field belongs to the `manifestations` table (e.g. `"isbn_13"`, `"publisher"`).
    Manifestation,
}

impl EntityType {
    /// Return the string value written to `field_locks.entity_type`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Work => "work",
            Self::Manifestation => "manifestation",
        }
    }

    /// The scope a lock on `field` is stored and enforced under.
    ///
    /// Work-level values, which every edition of the work shares, lock at work scope. Everything else,
    /// including the `genres`, `moods` and `tags` junctions, locks per edition.
    #[must_use]
    pub fn of_field(field: &str) -> Self {
        if matches!(field, "title" | "subtitle" | "description" | "language")
            || field.starts_with("contributors.")
            || field.starts_with("identifiers.work.")
        {
            Self::Work
        } else {
            Self::Manifestation
        }
    }
}

/// Check whether a specific `(manifestation_id, entity_type, field)` triple is locked.
///
/// Returns `true` if a matching row exists in `field_locks`; `false` otherwise.
///
/// # Errors
///
/// Returns a [`sqlx::Error`] if the query fails (connection error, pool timeout, etc.).
pub async fn is_locked(
    pool: &PgPool,
    manifestation_id: Uuid,
    entity_type: EntityType,
    field: &str,
) -> sqlx::Result<bool> {
    let hit = sqlx::query_scalar!(
        "SELECT 1 AS \"exists!\" FROM field_locks \
         WHERE manifestation_id = $1 AND entity_type = $2 AND field_name = $3",
        manifestation_id,
        entity_type.as_str(),
        field,
    )
    .fetch_optional(pool)
    .await?;
    Ok(hit.is_some())
}

/// Same as [`is_locked`] but reads within an open transaction.
///
/// # Errors
///
/// Returns a [`sqlx::Error`] if the query fails.
pub async fn is_locked_tx(
    conn: &mut PgConnection,
    manifestation_id: Uuid,
    entity_type: EntityType,
    field: &str,
) -> sqlx::Result<bool> {
    let hit = sqlx::query_scalar!(
        "SELECT 1 AS \"exists!\" FROM field_locks \
         WHERE manifestation_id = $1 AND entity_type = $2 AND field_name = $3",
        manifestation_id,
        entity_type.as_str(),
        field,
    )
    .fetch_optional(&mut *conn)
    .await?;
    Ok(hit.is_some())
}

/// Load matching edition locks for bounded sets of canonical field names.
///
/// # Errors
/// Returns database errors from the lookup.
pub async fn locked_fields_tx(
    conn: &mut PgConnection,
    manifestation_id: Uuid,
    work_fields: &[String],
    manifestation_fields: &[String],
) -> sqlx::Result<Vec<String>> {
    sqlx::query_scalar!(
        "SELECT field_name FROM field_locks WHERE manifestation_id = $1 \
         AND ((entity_type = 'work' AND field_name = ANY($2)) \
           OR (entity_type = 'manifestation' AND field_name = ANY($3))) \
         ORDER BY field_name",
        manifestation_id,
        work_fields,
        manifestation_fields,
    )
    .fetch_all(conn)
    .await
}

/// Insert a lock on the caller's connection; duplicate locks are ignored.
///
/// The caller owns the manifestation visibility check and transaction.
///
/// # Errors
///
/// Returns a [`sqlx::Error`] if the insert fails.
pub async fn lock_tx(
    conn: &mut PgConnection,
    manifestation_id: Uuid,
    entity_type: EntityType,
    field: &str,
    user_id: Uuid,
) -> sqlx::Result<()> {
    sqlx::query!(
        "INSERT INTO field_locks (manifestation_id, entity_type, field_name, locked_by) \
         VALUES ($1, $2, $3, $4) \
         ON CONFLICT (manifestation_id, entity_type, field_name) DO NOTHING",
        manifestation_id,
        entity_type.as_str(),
        field,
        user_id,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// Insert multiple locks on the caller's connection in one statement; duplicate locks are ignored.
///
/// The caller owns the manifestation visibility check and transaction.
///
/// # Errors
///
/// Returns a [`sqlx::Error`] if the insert fails.
pub async fn lock_many_tx(
    conn: &mut PgConnection,
    manifestation_id: Uuid,
    locks: &[(EntityType, &str)],
    user_id: Uuid,
) -> sqlx::Result<()> {
    if locks.is_empty() {
        return Ok(());
    }
    let entity_types: Vec<String> = locks
        .iter()
        .map(|(entity_type, _)| entity_type.as_str().to_owned())
        .collect();
    let fields: Vec<String> = locks.iter().map(|(_, field)| (*field).to_owned()).collect();
    sqlx::query!(
        "INSERT INTO field_locks (manifestation_id, entity_type, field_name, locked_by) \
         SELECT $1, u.entity_type, u.field_name, $4 \
         FROM UNNEST($2::text[], $3::text[]) AS u(entity_type, field_name) \
         ON CONFLICT (manifestation_id, entity_type, field_name) DO NOTHING",
        manifestation_id,
        &entity_types,
        &fields,
        user_id,
    )
    .execute(&mut *conn)
    .await?;
    Ok(())
}

/// Remove a lock on the caller's connection, returning whether a row was deleted.
///
/// The caller owns the manifestation visibility check and transaction.
///
/// # Errors
///
/// Returns a [`sqlx::Error`] if the delete query fails.
pub async fn unlock_tx(
    conn: &mut PgConnection,
    manifestation_id: Uuid,
    entity_type: EntityType,
    field: &str,
) -> sqlx::Result<bool> {
    let result = sqlx::query!(
        "DELETE FROM field_locks \
         WHERE manifestation_id = $1 AND entity_type = $2 AND field_name = $3",
        manifestation_id,
        entity_type.as_str(),
        field,
    )
    .execute(&mut *conn)
    .await?;
    Ok(result.rows_affected() > 0)
}
