---
type: DESIGN
profile-version: 1
id: "REV-DESIGN-0008"
title: "CSRF protection"
satisfies:
  - "REV-REQ-0021"
  - "REV-REQ-0022"
  - "REV-REQ-0023"
  - "REV-REQ-0024"
governed-by:
  - "REV-ADR-0011"
---

# CSRF protection

## Purpose and boundaries

The synchronizer token binds an authenticated browser's mutations to its session. This subject owns token issuance,
request validation, and the browser token cache and replay rules. The session store, caller authentication, and response
security headers are owned by the Designs for those subjects.

## Structure

- `local_login` and the OIDC callback in `backend/src/routes/auth.rs` generate a token from 32 random bytes encoded as
  base64url without padding and insert it in the session after sign-in. The OIDC callback explicitly saves the session
  before returning.
- `verify_session_csrf` in `backend/src/security/csrf.rs` checks the session's `user_id` first. Anonymous requests and
  Basic or Bearer requests without a session naming a user pass. A session naming a user needs a token even when the
  request also includes an Authorization header.
- `csrf_required` wraps the HTTP routes under `/api/v1/*`, `/auth/*` and `/opds/*`. It exempts `GET`, `HEAD`, `OPTIONS`
  and `TRACE`. `graphql::execute` applies the same check inside the GraphQL handler.
- `frontend/src/api/csrf.ts` fetches the compiled `csrfTokenQuery` directly to avoid re-entering `apiFetch`.
  `frontend/src/api/fetch.ts` owns header injection and the single replay. `graphqlNetwork` disables both for queries by
  passing `csrf: false`.

## Interfaces and dependencies

The request header is `X-CSRF-Token`. The GraphQL token read returns `Viewer.csrfToken` through `POST /api/graphql` with
`Cache-Control: no-store`. The field returns null for non-browser credentials. The retained HTTP `GET /auth/me` response
includes `csrf_token` from the session.

The server returns Problem Details with `428` and `https://reverie.example/probs/csrf-missing` when either token is
absent, or `403` and `https://reverie.example/probs/csrf-mismatch` when both are present and differ.
[RFC 9457 §3.1.1](https://www.rfc-editor.org/rfc/rfc9457#section-3.1.1) requires consumers to use the type URI as the
primary identifier.

The HTTP method exemption follows [RFC 9110 §9.2.1](https://www.rfc-editor.org/rfc/rfc9110#section-9.2.1), which defines
`GET`, `HEAD`, `OPTIONS` and `TRACE` as safe. The
[GraphQL over HTTP working draft §4.4](https://http-spec.graphql.org/draft/#sec-POST) requires JSON POST support and
says the server "SHOULD reject the request using the appropriate `4xx` status code" when POST lacks a `Content-Type`.
Reverie's `ApiJson` accepts `application/json` and `application/*+json` and returns `415` for a missing or unsupported
content type.

## Data and state

The server token lives at `csrf_token` in `tower_sessions.session`. The session rotation and deletion rules determine
its lifetime. Sign-in mints a new value. Session loss removes access to the previous value.

The browser's `cachedToken` lives in module memory outside Relay records. `refreshCsrfTokenWithStatus` caches a
non-empty token from a successful response. `clearCsrfToken` resets the cache and advances `csrfGeneration` when the
confirmed account changes or the client disposes of it. Refreshes from earlier generations cannot update the cache or
report a stale `401` to a caller. The test seeding helper also advances the generation.

## Runtime behaviour

1. A mutating request uses its cached token if present. With an empty cache, `apiFetch` waits for one refresh. An empty
   or failed response leaves the request without an injected header. `loginLocal` also refreshes after sign-in.
2. On the server, `graphql::execute` classifies the selected operation using the parsed document cached on the request.
   A proven query passes without CSRF. Mutation, subscription, parse failure, unknown name and ambiguous selection cases
   require validation. HTTP routes use the safe-method exemption.
3. For a gated request naming a session user, `verify_session_csrf` compares the supplied and stored values in constant
   time. The handler or GraphQL executor runs after the check passes.
4. After a refusal, `apiFetch` refreshes and replays only for the two registered status and type pairs. A replay uses
   the new non-empty token. [RFC 9110 §9.2.2](https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2) advises against
   retrying non-idempotent requests without evidence that the original was never applied, and against retrying failed
   automatic retries. [RFC 9110 §15.5.4](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.4) permits a repeat with
   new credentials after `403`.

## Failure and recovery

Missing tokens return `428`, and a mismatch returns `403`, before execution. A session-store failure returns `500` and
skips execution. HTTP refusals originate outside the API CSP layer. GraphQL refusals originate inside it.

A `401` during retry refresh reaches the caller as a session failure. Any other refresh without a token surfaces the
original refusal. When a replay runs, its response reaches the caller even if it is another CSRF refusal.

## Security and operations

[OWASP ASVS 5.0.0 V3.5.1 and V3.5.2](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md#v35-browser-origin-separation)
apply at Level 2. V3.5.1 calls for verifying that sensitive requests "originate from the application itself" if the
application does not rely on preflight. V3.5.2 requires requests to "trigger a CORS-preflight request" if the
application relies on preflight. The
[OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#transmitting-csrf-tokens-in-synchronized-patterns)
states that a token "must not be leaked in the server logs or in the URL". Reverie uses JSON responses and a custom
request header. It does not log tokens.

[NIST SP 800-63B-4 §5.1](https://pages.nist.gov/800-63-4/sp800-63b.html#session-bind) requires a verified session
identifier in authenticated POST or PUT content for CSRF protection. The read-only GraphQL POST exception uses the ASVS
preflight model. The accepted JSON media types require a CORS preflight for cross-origin requests and Reverie grants no
cross-origin access. The session cookie uses `SameSite=Lax`, and every mutation still needs the synchronizer token. A
same-origin script compromise can make authenticated reads and obtain a token. The preflight check does not address that
case.

Some mutating HTTP routes take no JSON body, including logout. The session cookie policy and token validation protect
those routes independently of the JSON extractor. Browsers only resend cached Basic credentials within their protection
space by default ([RFC 7617 §2.2](https://www.rfc-editor.org/rfc/rfc7617#section-2.2)). Reverie issues a Basic challenge
only on the read-only OPDS routes. No instance setting changes CSRF admission.

## More information

[Sessions](../../accounts/design/0011-sessions.md) describes session rotation, deletion and the choice of
`SameSite=Lax`. [Response security headers and CSP](0005-response-security-headers-and-csp.md) describes the layer
order.
