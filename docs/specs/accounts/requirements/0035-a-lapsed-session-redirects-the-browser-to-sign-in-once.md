---
type: REQ
profile-version: 1
id: "REV-REQ-0035"
title: "A lapsed session redirects the browser to sign-in once"
governed-by:
  - "REV-ADR-0015"
---

# A lapsed session redirects the browser to sign-in once

## Statement

WHEN a request for a protected view returns an authoritative `401 Unauthorized`, the browser client MUST clear
authenticated client data and start exactly one sign-in flow for that session lapse. Concurrent failures and failures
that arrive before the protected view mounts MUST join the same flow.

## Rationale

[RFC 9110 §§15.5.2 and 15.5.4](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.2) distinguish missing valid
authentication credentials from refusal to fulfil a request. A forbidden response alone does not establish a session
lapse.
[OWASP ASVS 5.0.0 V14.3.1](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md#v143-client-side-data-protection)
applies at Level 2 and requires removal of authenticated client data when a session ends. One flow avoids competing
navigations when multiple requests discover the lapse together.

## Acceptance criteria

- An authoritative `401` from the account query clears the previous account's Relay records, token cache and
  authenticated HTTP query and mutation caches, then navigates to sign-in once. Checked by
  `an unauthenticated Viewer clears private caches and navigates once` in
  `frontend/tests/browser/lib/query/client.test.tsx`.
- Concurrent `401` responses before the protected view mounts lead to one document navigation to sign-in. Checked by
  `concurrent identity and account-query 401s produce one document navigation` in
  `frontend/tests/journeys/auth-session.spec.ts`.
- A `403`, `500` or network failure during account confirmation does not trigger sign-in. Checked by the route-error
  cases in `frontend/tests/browser/lib/query/client.test.tsx`.
