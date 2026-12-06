DELETE FROM public.oidc_sign_in_attempts;

ALTER TABLE public.oidc_sign_in_attempts
    DROP COLUMN pkce_verifier,
    DROP COLUMN nonce,
    ADD COLUMN pending_state jsonb NOT NULL;
