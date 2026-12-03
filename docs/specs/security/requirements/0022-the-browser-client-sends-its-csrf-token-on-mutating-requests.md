---
type: REQ
profile-version: 1
id: "REV-REQ-0022"
title: "The browser client sends its CSRF token on every mutating request and never an empty one"
governed-by:
  - "REV-ADR-0011"
---

# The browser client sends its CSRF token on every mutating request and never an empty one

## Statement

WHEN the browser issues a mutating HTTP `POST`, `PUT`, `PATCH` or `DELETE`, or a GraphQL mutation, it MUST send
`X-CSRF-Token` with its cached token. When it holds none, it MUST first request a token through the trusted GraphQL
`Viewer` query on `POST /api/graphql` and omit the header if the `Cache-Control: no-store` response supplies no
non-empty token. Read-only application GraphQL queries MUST run without token hydration or header injection.

## Rationale

The
[OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#transmitting-csrf-tokens-in-synchronized-patterns)
recommends delivering the token in the response payload, returning it in a custom header, and keeping it out of URLs and
logs. Reverie uses a JSON response with `Cache-Control: no-store`, as required for sensitive responses by
[OWASP ASVS 5.0.0 V14.3.2, Level 2](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md#v143-client-side-data-protection).
Omitting an empty token lets the server distinguish an absent token from a mismatch.

## Acceptance criteria

- A mutating HTTP request carries the cached token for each method. Checked by
  `%s injects X-CSRF-Token when token is cached` in `frontend/tests/browser/api/fetch.test.tsx`.
- On a cold cache, one trusted GraphQL request precedes the mutation. If the response omits the token or supplies a null
  or empty value, the mutation omits the header. Checked by `cold hydration omits the header for token %j` in
  `frontend/tests/browser/api/fetch.test.tsx`.
- A cold read-only GraphQL query sends no token and requires no token request. A cold GraphQL mutation fetches and sends
  the token. Checked by `GraphQL network preserves failures, CSRF recovery and account isolation` in
  `frontend/tests/browser/api/graphql.test.tsx`.
- The session's token arrives in the body of a trusted GraphQL query response with `Cache-Control: no-store`. Checked by
  `graphql_request_boundary` in `backend/src/graphql/mod.rs`.
