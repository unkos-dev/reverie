---
type: REQ
profile-version: 1
id: "REV-REQ-0021"
title: "A session-authenticated mutating request carries the session's CSRF token"
governed-by:
  - "REV-ADR-0011"
---

# A session-authenticated mutating request carries the session's CSRF token

## Statement

For a request with a browser session, Reverie MUST require a matching `X-CSRF-Token` on `/api/v1/*`, `/auth/*` and
`/opds/*` unless the method is `GET`, `HEAD`, `OPTIONS` or `TRACE`. On `POST /api/graphql`, Reverie MUST require a
matching token unless it can identify the selected operation as a query. This includes mutations, subscriptions,
document parse errors, unknown operation names and ambiguous operation selection. When the header or session token is
absent, Reverie MUST return `428` with problem type `csrf-missing`. When both tokens are present and differ, Reverie
MUST return `403` with problem type `csrf-mismatch`. Neither refusal may execute the operation.

## Rationale

[RFC 9110 §9.2.1](https://www.rfc-editor.org/rfc/rfc9110#section-9.2.1) defines the four safe HTTP methods.
[RFC 9457 §3.1.1](https://www.rfc-editor.org/rfc/rfc9457#section-3.1.1) requires clients to identify problem types by
their `type` URI. Distinct types let the client recognise a refusal before execution and request a fresh token.

[OWASP ASVS 5.0.0 V3.5.1 and V3.5.2](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md#v35-browser-origin-separation)
apply at Level 2. V3.5.1 requires origin validation for sensitive requests that do not rely on CORS preflight. V3.5.2
requires sensitive requests that rely on preflight to trigger it. The
[OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#synchronizer-token-pattern)
recommends synchronizer tokens for stateful applications.

Reverie carries every GraphQL operation over POST. The
[GraphQL over HTTP working draft §4.4](https://http-spec.graphql.org/draft/#sec-POST) requires UTF-8 JSON support for
POST and recommends rejecting POST without `Content-Type`. Reverie accepts `application/json` or `application/*+json`
and grants no cross-origin access. Together with `SameSite=Lax` session cookies, this permits a read-only query to
bootstrap the token that later mutations need.

## Acceptance criteria

- A session-authenticated HTTP `POST` with no token answers `428`, with a wrong token answers `403`, and with the
  session's own token passes the check. Checked by `local_login_session_is_csrf_enforced` in
  `backend/src/routes/auth.rs`.
- A `428` CSRF refusal uses problem type `csrf-missing`, and a `403` CSRF refusal uses problem type `csrf-mismatch`.
  Checked by `csrf_missing_returns_428_problem` and `csrf_mismatch_returns_403_problem` in `backend/src/error/mod.rs`.
- A session-authenticated HTTP request using `GET`, `HEAD`, `OPTIONS` or `TRACE` passes the CSRF check without a token.
  Verified by inspection of the method match in `csrf_required`.
- A read-only GraphQL query passes without a token. A mutation without a token or with a mismatched token receives the
  corresponding problem response and leaves the stored value intact. An ambiguous document requires a token, while a
  document with an explicitly selected query can execute without one. Checked by `graphql_request_boundary` in
  `backend/src/graphql/mod.rs`.
