//! One-shot sign-in attempts and single-winner cohorts.
//!
//! # Tier 2: security-critical
//!
//! THREAT: atomic consumption prevents callback replay across replicas.
//! THREAT: only a cohort winner may replace an anonymous session with an identity.

use huskarl::grant::authorization_code::PendingState;
use sha2::{Digest, Sha256};
use sqlx::PgPool;

/// Whether a browser's sign-in cohort can still acquire a winner.
#[derive(Debug, PartialEq, Eq)]
pub enum CohortState {
    /// No sign-in has won.
    Pending,
    /// A sign-in has acquired the cohort.
    Won,
}

/// Join the session's cohort without reopening a winner.
///
/// # Errors
/// Returns database errors from inserting or reading the cohort.
pub async fn join_pending(pool: &PgPool, session_id: &str) -> Result<CohortState, sqlx::Error> {
    sqlx::query!(
        "INSERT INTO sign_in_cohorts (session_id) VALUES ($1) ON CONFLICT (session_id) DO NOTHING",
        session_id
    )
    .execute(pool)
    .await?;
    let won_at = sqlx::query_scalar!(
        "SELECT won_at FROM sign_in_cohorts WHERE session_id = $1",
        session_id
    )
    .fetch_one(pool)
    .await?;
    Ok(if won_at.is_some() {
        CohortState::Won
    } else {
        CohortState::Pending
    })
}

/// Replace the session's pending OIDC attempt with a fixed fifteen-minute lifetime.
///
/// # Errors
/// Returns database errors; the cohort and attempt commit together.
pub async fn start_oidc_attempt(
    pool: &PgPool,
    session_id: &str,
    pending: &PendingState,
) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;
    sqlx::query!(
        "INSERT INTO sign_in_cohorts (session_id) VALUES ($1) ON CONFLICT (session_id) DO NOTHING",
        session_id
    )
    .execute(&mut *tx)
    .await?;
    let digest = Sha256::digest(pending.state.as_bytes());
    sqlx::query!("INSERT INTO oidc_sign_in_attempts (session_id, state_digest, pending_state, expires_at) VALUES ($1, $2, $3, now() + interval '15 minutes') ON CONFLICT (session_id) DO UPDATE SET state_digest = EXCLUDED.state_digest, pending_state = EXCLUDED.pending_state, expires_at = EXCLUDED.expires_at", session_id, digest.as_slice(), sqlx::types::Json(pending) as _)
        .execute(&mut *tx).await?;
    tx.commit().await
}

/// Consume matching live state before any provider request.
///
/// # Errors
/// Returns database errors from the atomic delete.
pub async fn claim_oidc_attempt(
    pool: &PgPool,
    session_id: &str,
    state: &str,
) -> Result<Option<PendingState>, sqlx::Error> {
    let digest = Sha256::digest(state.as_bytes());
    let row = sqlx::query!(r#"DELETE FROM oidc_sign_in_attempts WHERE session_id = $1 AND state_digest = $2 AND expires_at > now() RETURNING pending_state AS "pending_state: sqlx::types::Json<PendingState>""#, session_id, digest.as_slice())
        .fetch_optional(pool).await?;
    Ok(row.map(|row| row.pending_state.0))
}

/// Acquire the sole authority to establish an authenticated session.
///
/// # Errors
/// Returns database errors from the conditional update.
pub async fn claim_win(
    executor: impl sqlx::PgExecutor<'_>,
    session_id: &str,
) -> Result<bool, sqlx::Error> {
    Ok(sqlx::query!(
        "UPDATE sign_in_cohorts SET won_at = now() WHERE session_id = $1 AND won_at IS NULL",
        session_id
    )
    .execute(executor)
    .await?
    .rows_affected()
        == 1)
}

/// Remove at most `batch` expired attempts, retaining live attempts.
///
/// # Errors
/// Returns database errors from the bounded delete.
pub async fn delete_expired_attempts(pool: &PgPool, batch: i64) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query!("DELETE FROM oidc_sign_in_attempts WHERE session_id IN (SELECT session_id FROM oidc_sign_in_attempts WHERE expires_at <= now() ORDER BY expires_at LIMIT $1)", batch)
        .execute(pool).await?.rows_affected())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pending(state: &str, verifier: &str, nonce: &str) -> PendingState {
        serde_json::from_value(serde_json::json!({
            "redirect_uri": "http://localhost/auth/callback",
            "pkce_verifier": verifier,
            "state": state,
            "nonce": nonce,
            "dpop_jkt": null,
            "openid_requested": true,
            "response_mode": null,
        }))
        .unwrap()
    }

    async fn start(pool: &PgPool, id: &str, state: &str) -> PendingState {
        sqlx::query!("INSERT INTO tower_sessions.session (id, data, expiry_date) VALUES ($1, $2, now() + interval '1 hour') ON CONFLICT (id) DO NOTHING", id, &b"payload"[..])
            .execute(pool).await.unwrap();
        let pending = pending(state, "verifier", "nonce");
        start_oidc_attempt(pool, id, &pending).await.unwrap();
        pending
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn sign_in_attempt_claim_is_one_shot(pool: PgPool) {
        let pending = start(&pool, "one", "state").await;
        let claimed = claim_oidc_attempt(&pool, "one", "state")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(
            serde_json::to_value(claimed).unwrap(),
            serde_json::to_value(pending).unwrap()
        );
        assert!(
            claim_oidc_attempt(&pool, "one", "state")
                .await
                .unwrap()
                .is_none()
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn sign_in_attempt_claim_rejects_expired(pool: PgPool) {
        start(&pool, "one", "state").await;
        sqlx::query!("UPDATE oidc_sign_in_attempts SET expires_at = now() - interval '1 second'")
            .execute(&pool)
            .await
            .unwrap();
        assert!(
            claim_oidc_attempt(&pool, "one", "state")
                .await
                .unwrap()
                .is_none()
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn sign_in_attempt_claim_rejects_wrong_state_or_session(pool: PgPool) {
        start(&pool, "one", "state").await;
        assert!(
            claim_oidc_attempt(&pool, "one", "wrong")
                .await
                .unwrap()
                .is_none()
        );
        assert!(
            claim_oidc_attempt(&pool, "other", "state")
                .await
                .unwrap()
                .is_none()
        );
        assert!(
            claim_oidc_attempt(&pool, "one", "state")
                .await
                .unwrap()
                .is_some()
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn sign_in_cohort_win_is_exclusive(pool: PgPool) {
        start(&pool, "one", "state").await;
        assert_eq!(
            join_pending(&pool, "one").await.unwrap(),
            CohortState::Pending
        );
        let (first, second) = tokio::join!(claim_win(&pool, "one"), claim_win(&pool, "one"));
        assert_ne!(first.unwrap(), second.unwrap());
        assert_eq!(join_pending(&pool, "one").await.unwrap(), CohortState::Won);
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn sign_in_attempt_start_replaces_previous(pool: PgPool) {
        start(&pool, "one", "first").await;
        let pending = pending("second", "replacement", "new-nonce");
        start_oidc_attempt(&pool, "one", &pending).await.unwrap();
        assert!(
            claim_oidc_attempt(&pool, "one", "first")
                .await
                .unwrap()
                .is_none()
        );
        let attempt = claim_oidc_attempt(&pool, "one", "second")
            .await
            .unwrap()
            .unwrap();
        assert_eq!(
            serde_json::to_value(attempt).unwrap(),
            serde_json::to_value(pending).unwrap()
        );
    }
}
