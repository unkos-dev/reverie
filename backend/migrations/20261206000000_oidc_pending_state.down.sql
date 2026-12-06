DELETE FROM public.oidc_sign_in_attempts;

ALTER TABLE public.oidc_sign_in_attempts
    DROP COLUMN pending_state,
    ADD COLUMN pkce_verifier text NOT NULL,
    ADD COLUMN nonce text NOT NULL;
