---
type: REQ
profile-version: 1
id: "REV-REQ-0023"
title: "The browser client retries a CSRF-rejected mutation once with a refreshed token"
governed-by:
  - "REV-ADR-0011"
---

# The browser client retries a CSRF-rejected mutation once with a refreshed token

## Statement

WHEN a mutation receives `403` with type `https://reverie.example/probs/csrf-mismatch` or `428` with type
`https://reverie.example/probs/csrf-missing`, the browser client MUST request a fresh token using the trusted GraphQL
`Viewer` query over `POST /api/graphql`. These pairs identify refusals before the write executes. The client MUST replay
the mutation once if refresh returns a non-empty token and MUST surface the replay's outcome. If refresh returns `401`,
the client MUST surface that failure. If refresh supplies no token for any other reason, the client MUST surface the
original refusal. It MUST NOT replay a mutation for any other status and type pair or retry a failed replay.

## Rationale

[RFC 9110 §9.2.2](https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2) advises against automatically retrying a
non-idempotent request unless the client can establish it was never applied, and advises against retrying a failed
automatic retry. [RFC 9110 §15.5.4](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.4) permits repeating a `403`
request with new credentials. [RFC 9457 §3.1.1](https://www.rfc-editor.org/rfc/rfc9457#section-3.1.1) requires the
client to identify a problem by its type URI. Reverie pairs that URI with the registered HTTP status to identify
refusals before execution. A fresh token lets a tab recover after another tab signs in and rotates it.

## Acceptance criteria

- Each registered status and type pair triggers one refresh query. A non-empty result is sent on one replay. Checked by
  `a %i %s rejection refreshes once and retries with the new token` in `frontend/tests/browser/api/fetch.test.tsx` and
  the GraphQL mutation case in `frontend/tests/browser/api/graphql.test.tsx`.
- A non-CSRF `403` or `428` reaches the caller as an error without a replay. Checked by the non-CSRF `403` and `428`
  cases in `frontend/tests/browser/api/fetch.test.tsx`.
- A successful replay with status `204` reaches the caller without a response body. Checked by
  `204 on csrf-mismatch retry path returns undefined (does not call .json())` in
  `frontend/tests/browser/api/fetch.test.tsx`.
- A second CSRF refusal reaches the caller without a third mutation attempt. Checked by
  `a second CSRF refusal is surfaced without another replay` in `frontend/tests/browser/api/fetch.test.tsx`.
- A null or empty refresh surfaces the original refusal. A `401` refresh surfaces the `401`. Neither replays the
  mutation. Checked by the empty-token and `401` refresh cases in `frontend/tests/browser/api/fetch.test.tsx`.

## More information

Once the client replays a mutation, it reports the replay's response. Without a replay, it reports the original `403` or
`428`, except when refresh reports a `401`. The error formats follow
[REV-REQ-0016](../../api/requirements/0016-the-browser-client-surfaces-every-non-2xx-response-as-an-error-w.md) for
`/api/v1` and
[REV-REQ-0090](../../api/requirements/0090-the-browser-graphql-client-surfaces-every-non-2xx-response-as-an-error-with-its-status.md)
for GraphQL application operations.
