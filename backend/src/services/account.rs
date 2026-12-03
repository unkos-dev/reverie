use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::middleware::CurrentUser;
use crate::auth::scope::Scope;
use crate::error::AppError;
use crate::models::account_email_proof::{self, ProofPurpose};
use crate::models::role::Role;
use crate::models::theme_preference::ThemePreference;
use crate::services::mail::dispatch::{Outbox, Requested};
use crate::services::mail::render::Notice;
use crate::state::AppState;

/// The caller's account profile and local sign-in status.
pub struct AccountProfile {
    /// The account's display name.
    pub display_name: String,
    /// The current address, when the account has one.
    pub email: Option<String>,
    /// Whether the current address has been verified.
    pub email_verified: bool,
    /// The account's authorisation role.
    pub role: Role,
    /// Whether child content restrictions apply.
    pub is_child: bool,
    /// Whether the account can sign in with a local password.
    pub has_local_password: bool,
    /// The saved appearance preference.
    pub theme_preference: ThemePreference,
}

/// Read the account profile and local credential status together.
///
/// # Errors
/// Returns `Unauthorized` when the account is missing or `Internal` on a database failure.
pub async fn get_profile(pool: &PgPool, user_id: Uuid) -> Result<AccountProfile, AppError> {
    let row = sqlx::query!(
        r#"SELECT display_name, email, email_verified_at IS NOT NULL AS "email_verified!",
                  role AS "role: Role", is_child, theme_preference AS "theme_preference: ThemePreference",
                  EXISTS (SELECT 1 FROM local_credentials WHERE user_id = users.id) AS "has_local_password!"
           FROM users
           WHERE id = $1"#,
        user_id,
    )
    .fetch_optional(pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?
    .ok_or(AppError::Unauthorized)?;
    Ok(AccountProfile {
        display_name: row.display_name,
        email: row.email,
        email_verified: row.email_verified,
        role: row.role,
        is_child: row.is_child,
        has_local_password: row.has_local_password,
        theme_preference: row.theme_preference,
    })
}

/// Persist the account's UI theme preference.
///
/// # Errors
/// Returns `Internal` on a database failure.
pub async fn update_theme_preference(
    pool: &PgPool,
    user_id: Uuid,
    value: ThemePreference,
) -> Result<ThemePreference, AppError> {
    sqlx::query!(
        "UPDATE users SET theme_preference = $1, updated_at = now() WHERE id = $2",
        value as ThemePreference,
        user_id,
    )
    .execute(pool)
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    Ok(value)
}

pub(crate) fn outbox(state: &AppState) -> Result<Option<Outbox>, AppError> {
    Outbox::new(state.mail.as_ref(), state.config.public_url.as_ref())
        .map_err(|e| AppError::Internal(e.into()))
}

/// Queue or reuse a verification email for the caller's current address.
///
/// # Errors
/// Returns an error if the caller lacks a writable browser session, mail is unavailable,
/// the account has no address to verify, or the operation fails.
pub async fn request_email_verification(
    state: &AppState,
    current_user: &CurrentUser,
) -> Result<(), AppError> {
    current_user.require_scope(Scope::Write)?;
    current_user.require_browser_session()?;
    let outbox = outbox(state)?.ok_or(AppError::MailUnavailable)?;
    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    let account = account_email_proof::lock_account(&mut tx, current_user.user_id)
        .await
        .map_err(|e| AppError::Internal(e.into()))?
        .ok_or(AppError::Unauthorized)?;
    if account.disabled {
        return Err(AppError::Unauthorized);
    }
    let address = account
        .email
        .as_deref()
        .ok_or_else(|| AppError::Validation("the account has no email address".into()))?;
    if account.email_verified_at.is_some() {
        return Err(AppError::Validation(
            "the email address is already verified".into(),
        ));
    }
    let outcome = outbox
        .request_proof(
            &mut tx,
            current_user.user_id,
            ProofPurpose::Verification,
            address,
        )
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    if let Requested::Queued(job_id) = outcome {
        tracing::info!(
            action = "email_verification_queued",
            user_id = %current_user.user_id,
            job_id = %job_id,
            "email verification queued"
        );
    }
    Ok(())
}

/// Enforce the configured password policy (length bounds, zxcvbn floor, HIBP
/// breach check) against a candidate, mapping a rejection to a 422. The breach
/// client is built per call from the configured user-agent and carries the SSRF
/// resolver, so the operator-overridable HIBP URL cannot be aimed at an internal
/// address.
async fn enforce_password_policy(
    state: &AppState,
    password: &str,
    user_inputs: &[&str],
) -> Result<(), AppError> {
    crate::auth::password_policy::enforce_from_config(&state.config, password, user_inputs)
        .await
        .map_err(|e| AppError::Validation(e.to_string()))
}

/// Change the caller's password and invalidate all of their sessions.
///
/// # Errors
/// Returns an error if the caller lacks write scope, the credential check or password policy
/// refuses the change, authentication is busy, or the operation fails.
pub async fn change_own_password(
    state: &AppState,
    current_user: &CurrentUser,
    current_password: String,
    new_password: String,
) -> Result<(), AppError> {
    // THREAT: Derive the target account from the authenticated identity to prevent cross-account writes.
    current_user.require_scope(Scope::Write)?;
    let user_id = current_user.user_id;

    crate::auth::password_policy::enforce_max_length(
        &current_password,
        crate::auth::password_policy::MAX_PASSWORD_LENGTH,
    )
    .map_err(|e| AppError::Validation(e.to_string()))?;
    crate::auth::password_policy::enforce_max_length(
        &new_password,
        state.config.password_max_length,
    )
    .map_err(|e| AppError::Validation(e.to_string()))?;

    let credential = crate::models::local_credentials::find_by_user_id(&state.pool, user_id)
        .await
        .map_err(|e| AppError::Internal(e.into()))?
        .ok_or_else(|| {
            AppError::Validation(
                "this account has no password to change; it signs in through an identity provider"
                    .to_owned(),
            )
        })?;

    let verified = {
        let permit = state.hash_limiter.acquire().await?;
        permit
            .verify(current_password, credential.password_hash.clone())
            .await
            .map_err(|e| AppError::Internal(e.into()))?
    };
    if !verified {
        return Err(AppError::Validation(
            "current password is incorrect".to_owned(),
        ));
    }

    // Same context-word treatment as the other credential-setting paths: the
    // caller's own email and display name penalize a password that echoes them.
    let me = crate::models::user::find_by_id(&state.pool, user_id)
        .await
        .map_err(|e| AppError::Internal(e.into()))?
        .ok_or(AppError::Unauthorized)?;
    let mut context: Vec<&str> = vec![me.display_name.as_str()];
    if let Some(email) = me.email.as_deref() {
        context.push(email);
    }
    enforce_password_policy(state, &new_password, &context).await?;
    let phc = state
        .hash_limiter
        .hash(new_password)
        .await?
        .map_err(|e| AppError::Internal(anyhow::anyhow!("password hash failed: {e}")))?;

    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    // THREAT: user-before-credential locking prevents inversion with recovery writers.
    let account = crate::models::account_email_proof::lock_account(&mut tx, user_id)
        .await
        .map_err(|e| AppError::Internal(e.into()))?
        .ok_or(AppError::Unauthorized)?;
    let replaced = crate::models::local_credentials::replace_verified_password(
        &mut *tx,
        user_id,
        &credential.password_hash,
        &phc,
    )
    .await
    .map_err(|e| AppError::Internal(e.into()))?;
    if !replaced {
        return Err(AppError::Validation(
            "password changed while this request was in progress; sign in again before retrying"
                .to_owned(),
        ));
    }
    crate::models::user::increment_session_version(&mut *tx, user_id)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    if let Some(outbox) = outbox(state)? {
        outbox
            .notice_to_verified_address(&mut tx, user_id, &account, Notice::PasswordChanged)
            .await
            .map_err(|e| AppError::Internal(e.into()))?;
    }
    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.into()))?;

    Ok(())
}
