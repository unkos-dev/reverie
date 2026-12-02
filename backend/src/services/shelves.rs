//! Owner-scoped shelf and membership changes.
//!
//! THREAT: shelf tables lack RLS; every target lookup retains an explicit owner predicate.

use crate::auth::{middleware::CurrentUser, scope::Scope};
use crate::models::shelf::Shelf;
use crate::{error::AppError, state::AppState};
use uuid::Uuid;

/// Return bounded pages of the caller's manual shelves for visible manifestations.
///
/// # Errors
/// Returns an access refusal for a caller without read scope or a child account.
/// Returns an internal error if the database read fails.
pub async fn manual_shelves(
    user: &CurrentUser,
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    payload: &serde_json::Value,
) -> Result<Vec<super::reader::RelationRow>, AppError> {
    user.require_scope(Scope::Read)?;
    user.require_not_child()?;
    // THREAT: constrain the shelves to this owner and the manifestation to the caller's RLS visibility.
    sqlx::query_as!(
        super::reader::RelationRow,
        r#"WITH inputs AS (
          SELECT * FROM jsonb_to_recordset($1::jsonb) AS input(
            request integer, parent uuid, first integer, has_after boolean, after_id uuid)
        )
        SELECT q.request AS "request!", COALESCE(item.present, FALSE) AS "present!",
          item.id AS "id?: Uuid", NULL::text AS "name?: String", NULL::text AS "value?: String",
          NULL::author_role AS "role?: crate::models::contributor_role::ContributorRole",
          NULL::float8 AS "position?: f64", NULL::integer AS "ordinal?: i32",
          NULL::integer AS "position_index?: i32", NULL::timestamptz AS "created_at?",
          NULL::integer AS "level?: i32", NULL::float8 AS "rating?: f64",
          NULL::float8 AS "scale?: f64", NULL::integer AS "reviews?: i32",
          (q.has_after AND EXISTS (
            SELECT 1 FROM shelves s JOIN shelf_items si ON si.shelf_id = s.id
            WHERE s.user_id = $2 AND NOT s.is_system AND si.manifestation_id = q.parent
              AND s.id <= q.after_id LIMIT 1
          )) AS "previous!"
        FROM inputs q
        LEFT JOIN LATERAL (
          SELECT TRUE AS present, s.id
          FROM shelves s JOIN shelf_items si ON si.shelf_id = s.id
          WHERE s.user_id = $2 AND NOT s.is_system AND si.manifestation_id = q.parent
            AND (NOT q.has_after OR s.id > q.after_id)
          ORDER BY s.id LIMIT (q.first + 1)
        ) item ON TRUE
        WHERE EXISTS (SELECT 1 FROM manifestations m WHERE m.id = q.parent)
        ORDER BY q.request, item.id"#,
        payload,
        user.user_id,
    )
    .fetch_all(&mut **tx)
    .await
    .map_err(|error| AppError::Internal(error.into()))
}

fn shelf_write_error(error: sqlx::Error) -> AppError {
    if matches!(
        &error,
        sqlx::Error::Database(db)
            if db.is_unique_violation() && db.constraint() == Some("idx_shelves_user_name_folded")
    ) {
        AppError::ShelfNameTaken
    } else {
        AppError::Internal(error.into())
    }
}

pub async fn create_shelf(
    current_user: &CurrentUser,
    state: &AppState,
    name: &str,
) -> Result<Shelf, AppError> {
    current_user.require_scope(Scope::Write)?;
    current_user.require_not_child()?;
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("shelf name must not be empty".into()));
    }

    let row = sqlx::query!(
        r#"
        INSERT INTO shelves (user_id, name)
        VALUES ($1, $2)
        RETURNING id           AS "id!",
                  name         AS "name!",
                  is_system    AS "is_system!",
                  created_at   AS "created_at!",
                  updated_at   AS "updated_at!"
        "#,
        current_user.user_id,
        name,
    )
    .fetch_one(&state.pool)
    .await
    .map_err(shelf_write_error)?;

    let shelf = Shelf {
        id: row.id,
        name: row.name,
        is_system: row.is_system,
        created_at: row.created_at.to_jiff(),
        updated_at: row.updated_at.to_jiff(),
        item_count: 0,
    };

    Ok(shelf)
}

pub async fn rename_shelf(
    current_user: &CurrentUser,
    state: &AppState,
    id: Uuid,
    name: &str,
) -> Result<Shelf, AppError> {
    current_user.require_scope(Scope::Write)?;
    current_user.require_not_child()?;
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("shelf name must not be empty".into()));
    }

    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    let existing = sqlx::query!(
        r#"SELECT is_system AS "is_system!" FROM shelves
           WHERE id = $1 AND user_id = $2 FOR UPDATE"#,
        id,
        current_user.user_id,
    )
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?
    .ok_or(AppError::NotFound)?;
    if existing.is_system {
        return Err(AppError::SystemShelfImmutable);
    }
    let row = sqlx::query!(
        r#"
        UPDATE shelves SET name = $1
        WHERE id = $2 AND user_id = $3
        RETURNING id           AS "id!",
                  name         AS "name!",
                  is_system    AS "is_system!",
                  created_at   AS "created_at!",
                  updated_at   AS "updated_at!"
        "#,
        name,
        id,
        current_user.user_id,
    )
    .fetch_one(&mut *tx)
    .await
    .map_err(shelf_write_error)?;
    let item_count: i64 = sqlx::query_scalar!(
        r#"SELECT COUNT(*) AS "n!" FROM shelf_items WHERE shelf_id = $1"#,
        id,
    )
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    let shelf = Shelf {
        id: row.id,
        name: row.name,
        is_system: row.is_system,
        created_at: row.created_at.to_jiff(),
        updated_at: row.updated_at.to_jiff(),
        item_count,
    };
    Ok(shelf)
}

pub async fn delete_shelf(
    current_user: &CurrentUser,
    state: &AppState,
    id: Uuid,
) -> Result<(), AppError> {
    current_user.require_scope(Scope::Write)?;
    current_user.require_not_child()?;
    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    let row = sqlx::query!(
        r#"SELECT is_system AS "is_system!" FROM shelves
           WHERE id = $1 AND user_id = $2 FOR UPDATE"#,
        id,
        current_user.user_id,
    )
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?
    .ok_or(AppError::NotFound)?;
    if row.is_system {
        return Err(AppError::SystemShelfImmutable);
    }
    sqlx::query!("DELETE FROM shelves WHERE id = $1", id)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    Ok(())
}

pub async fn add_shelf_item(
    current_user: &CurrentUser,
    state: &AppState,
    id: Uuid,
    manifestation_id: Uuid,
) -> Result<jiff::Timestamp, AppError> {
    current_user.require_scope(Scope::Write)?;

    // RLS-scoped probe: confirm the caller can see the target
    // manifestation. Without this an attacker could brute-force the
    // manifestation-id space by feeding random UUIDs and watching for
    // a 200 vs a 404.
    {
        let mut rls_tx = crate::db::acquire_with_rls(&state.pool, current_user.user_id)
            .await
            .map_err(|e| AppError::Internal(e.into()))?;
        let visible: Option<Uuid> = sqlx::query_scalar!(
            "SELECT id FROM manifestations WHERE id = $1",
            manifestation_id,
        )
        .fetch_optional(&mut *rls_tx)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
        if visible.is_none() {
            return Err(AppError::NotFound);
        }
    }

    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    let owned = sqlx::query_scalar!(
        "SELECT id FROM shelves WHERE id = $1 AND user_id = $2 FOR UPDATE",
        id,
        current_user.user_id,
    )
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    if owned.is_none() {
        return Err(AppError::NotFound);
    }
    sqlx::query!(
        "INSERT INTO shelf_items (shelf_id, manifestation_id) \
         VALUES ($1, $2) \
         ON CONFLICT (shelf_id, manifestation_id) DO NOTHING",
        id,
        manifestation_id,
    )
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    let added_at = sqlx::query_scalar!(
        "SELECT added_at FROM shelf_items WHERE shelf_id = $1 AND manifestation_id = $2",
        id,
        manifestation_id,
    )
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    sqlx::query!("UPDATE shelves SET updated_at = now() WHERE id = $1", id)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    Ok(added_at.to_jiff())
}

pub async fn remove_shelf_item(
    current_user: &CurrentUser,
    state: &AppState,
    shelf_id: Uuid,
    manifestation_id: Uuid,
) -> Result<(), AppError> {
    current_user.require_scope(Scope::Write)?;
    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    let owned = sqlx::query_scalar!(
        "SELECT id FROM shelves WHERE id = $1 AND user_id = $2 FOR UPDATE",
        shelf_id,
        current_user.user_id,
    )
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    if owned.is_none() {
        return Err(AppError::NotFound);
    }
    let deleted = sqlx::query!(
        "DELETE FROM shelf_items WHERE shelf_id = $1 AND manifestation_id = $2",
        shelf_id,
        manifestation_id,
    )
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    if deleted.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    sqlx::query!(
        "UPDATE shelves SET updated_at = now() WHERE id = $1",
        shelf_id
    )
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    Ok(())
}
