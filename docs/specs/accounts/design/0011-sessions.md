---
type: DESIGN
profile-version: 1
id: "REV-DESIGN-0011"
title: "Sessions"
satisfies:
  - "REV-REQ-0034"
  - "REV-REQ-0035"
  - "REV-REQ-0037"
  - "REV-REQ-0038"
  - "REV-REQ-0101"
governed-by:
  - "REV-ADR-0015"
---

# Sessions

This Design covers the first-party session mechanism that carries a browser's authenticated identity across requests:
the Postgres-backed store, the cookie policy, the 24-hour idle-expiry window and 30-day absolute lifetime, the id
rotation and identity claims written at sign-in, the hourly expiry sweep, and session confirmation and recovery in the
browser.

## Purpose and boundaries

This subject owns: the `tower_sessions::SessionStore` implementation over `tower_sessions.session`
(`backend/src/auth/store.rs`); the cookie attributes and expiry policy the session layer is constructed with
(`build_router_with_session_store` in `backend/src/lib.rs`); the login and logout helpers that rotate the session id and
write or clear the identity claims a session carries (`backend/src/auth/session.rs`); the hourly expired-row sweep
(`backend/src/services/session_sweep.rs`); the `GET /auth/me` profile endpoint and the `POST /auth/logout` handler
(`backend/src/routes/auth.rs`). The browser confirms the account through the GraphQL `activeUserQuery` and scopes Relay
to that account. `active-user.ts`, `AuthenticatedBoundary`, `useSessionRecovery` and the shared query client coordinate
account disposal and recovery on a lapse.

It does not own how a session's identity claims are read back and turned into a `CurrentUser`, the disabled-account and
stale-`session_version` checks that decide whether a rehydrated session is still valid, or the Basic/Bearer credential
paths a request falls back to when no session claims an identity, all of which belong to the Design "Request
authentication". It does not own minting or validating the CSRF synchronizer token the session also carries (session key
`csrf_token`), which is the Design "CSRF protection"; the session carries that value for the retained HTTP profile and
the GraphQL token read. `POST /auth/logout` is a session-authenticated mutating request like any other and sits under
that Design's gate: a caller with no `X-CSRF-Token` header receives `428`, and a caller whose header does not match the
session's token receives `403`, before this subject's `logout` handler runs; the handler's own doc comment records both
outcomes. It does not own the row-level-security exemption or the role grants on `tower_sessions.session`, which are the
Design "Row-level security and database context". It does not own the local password or OIDC credential flows that call
into this subject's `login` helper once a credential has already been verified, those being the Design "Local password
sign-in" and the Design "OIDC sign-in" (`backend/src/routes/auth.rs::callback`). It does not own the response security
headers a session-layer failure response lacks, only the fact that it lacks them; that is the Design "Response security
headers and CSP".

Depends on: the `users` table's `session_version` and `disabled_at` columns, which `CurrentUser` reads to decide whether
a session's claims are still valid; the CSRF token minted into the session at the end of a successful sign-in; the
cached `GET /auth/setup/status` response the client reads to choose a redirect target for a lapsed session.

Depended on by: every request whose identity resolution reaches the session-cookie leg of `CurrentUser`; the local and
OIDC sign-in handlers, which call this subject's `login` helper once a credential is verified; the authenticated
boundary (`frontend/src/components/AuthenticatedBoundary.tsx`), which mounts the 401-recovery funnel above every route
that requires a session, and the app shell (`frontend/src/App.tsx`, `frontend/src/components/shell/AppShell.tsx` and
everything it renders), which reads the signed-in identity from the Relay Viewer record.

## Structure

### State-writer census

| State item | Where it lives | Single owner |
| ---------- | -------------- | ------------ |
| Session row (`id`, `data`, `expiry_date`) | `tower_sessions.session` | `PostgresStore`, via `SessionManagerLayer` |
| `user_id` / `session_version` claims | Same row, in `data` | `auth::session::login`; write-only here |
| `signed_in_at` claim | Same row, in `data` | `auth::session::login`; sole writer |
| `csrf_token` claim | Same row, in `data` | The Design "CSRF protection" (read by `me` and `Viewer.csrfToken`) |
| Session cookie (`__Host-id` on HTTPS, `id` on HTTP) | Browser cookie jar | `SessionManagerLayer`; final removal correction |
| `sign_in_started` marker | Session `data` | OIDC start |
| Cohort and `won_at` | `sign_in_cohorts` | `models::sign_in`; session deletion cascade |
| Pending OIDC attempt | `oidc_sign_in_attempts` | `models::sign_in`; cohort deletion cascade |
| 401-funnel handler + guard | `client.ts` module state | `setUnauthenticatedHandler` / `invokeUnauthenticatedHandler` |
| Account state, identity epoch and in-flight confirmation | `active-user.ts` | Confirmation, refresh, lapse and disposal |
| Account Relay environment, records and retained query | `relay/environment.ts` | `setRelayAccount` and `seedConfirmedViewerQuery` |
| Authenticated HTTP query and mutation caches | `query/client.ts` | `queryClient`; `clearAuthenticatedQueryCache` evicts them |
| CSRF token and generation | `api/csrf.ts` | CSRF refresh and `clearCsrfToken` |

`auth::session::signed_in_user` reads `user_id`, `signed_in_at` and `session_version` for `CurrentUser` and the three
sign-in entry points. Before the user lookup it refuses a missing sign-in time or an age of 30 days or more. It flushes
that session, or a disabled, deleted or stale identity, logging a failed flush at warning level. It returns
`SignedIn(User)`, `Disabled` or `NotSignedIn`. `CurrentUser` refuses `Disabled` without credential fallthrough, while
the sign-in handlers treat it as signed out. The Design "Request authentication" owns the validity rule.

The session layer and its cookie manager own cookie creation, renewal and removal. The response middleware
`auth::session::secure_host_cookie_removal` runs outside that layer and only adds Secure to an emitted `__Host-id`
removal with an empty value and zero Max-Age. It preserves the other attributes and separate Set-Cookie headers,
including preference cookies. No client-side or delayed writer sets the session cookie.

Call sites that dispatch to those owners:

- Identity claims are written by the two `auth::session::login` call sites, in the OIDC callback and `local_login`. OIDC
  start writes the anonymous marker. Logout, `signed_in_user` and post-win failure handling clear the claims and delete
  the row through the session API. The worker deletes expired rows. Other requests re-save through
  `with_always_save(true)`, renewing `expiry_date` without changing `data`.
- `unauthenticatedHandler`: replaced once, by the mount effect in `AuthenticatedBoundary`
  (`frontend/src/components/AuthenticatedBoundary.tsx`), and reset to a no-op on unmount. `redirecting` is reset by the
  same call (`setUnauthenticatedHandler`) and flipped exactly once per lapse by `invokeUnauthenticatedHandler`.
- `QueryCache.onError`, `MutationCache.onError`, the Relay network, the direct mutation path and `refreshViewerAccount`
  call `invokeUnauthenticatedHandler` on HTTP `401`. `useSessionRecovery` calls it when the account state is
  `unauthenticated`, including a lapse that predates mount.
- `confirmActiveAccount` publishes the confirmed account, selects its environment and seeds the retained Viewer query.
  `refreshViewerAccount` checks the identity epoch and returned Viewer ID before publishing. A matching ID updates the
  retained Relay record. A different ID disposes of the previous account's environment, CSRF token and authenticated
  HTTP caches before seeding the new environment. Route loaders read role and child status from the retained record.
- `markSessionLapsed` sets `unauthenticated`. Sign-out and successful password change use `forgetActiveUser`, which sets
  `disposed`. Both clear the previous account's client data.

The session store owns row persistence and deletion. The sign-in model owns cohort and attempt mutations for both
providers: `join_pending` and `start_oidc_attempt` create cohorts, `start_oidc_attempt` replaces the pending attempt,
`claim_oidc_attempt` consumes it, and `claim_win` conditionally sets `won_at`. Both local sign-in and the OIDC callback
call `claim_win`; its one conditional database update is the shared ownership rule. A loser cannot provision identity or
log in. The asynchronous session worker calls `delete_expired_attempts` in batches, and foreign-key cascades remove
cohorts and attempts when rotation, logout, invalid-identity flushing or expiry sweeping deletes a session row.

OIDC start writes `sign_in_started = true` and explicitly saves before creating its attempt. This keeps the anonymous
session non-empty and gives the cohort a persisted parent. The CSRF subject owns `csrf_token`; OIDC secrets live in the
attempt table. After a win, a handler error before `session::login` succeeds also calls `session.flush()`. These calls
all use the same session-store deletion owner.

### Component relationships

- `backend/src/auth/store.rs::PostgresStore` is the only `SessionStore` implementation this subject builds. `create`
  inserts atomically (`ON CONFLICT (id) DO NOTHING RETURNING id`) and, on a `NULL` return (an id collision), draws a
  fresh `Id` and retries in a loop rather than falling back to an unconditional upsert; `save` always upserts
  (`ON CONFLICT (id) DO UPDATE`); `load` filters `WHERE expiry_date > now()`; `delete` removes the row by id. The same
  type implements `ExpiredDeletion::delete_expired` (`DELETE ... WHERE expiry_date < now()`), which
  `backend/src/services/session_sweep.rs` drives on a timer.
- `backend/src/lib.rs::build_router_with_session_store` constructs the one `SessionManagerLayer` the whole composite
  router shares: `with_name` selects `__Host-id` when `behind_https` is true and `id` otherwise, followed by
  `with_http_only(true)`, `with_secure(state.config.security.behind_https)`, `with_same_site(SameSite::Lax)`,
  `with_expiry(Expiry::OnInactivity(24h))`, and `with_always_save(true)`. It is added to the router after the
  `security_headers` layer, so it wraps outside that layer (see Failure and recovery). The final removal correction
  wraps outside the session layer and its cookie manager.
- `backend/src/auth/session.rs` is the write side of a session's identity claims: `login(session, user)` calls
  `Session::cycle_id` before inserting `SESSION_KEY_USER_ID`, `SESSION_KEY_SESSION_VERSION` and
  `SESSION_KEY_SIGNED_IN_AT`; `logout(session)` calls `Session::flush`. All three key constants are `pub(crate)` and
  shared by `login` and `signed_in_user`, which resolves identity for `backend/src/auth/middleware.rs`. The Design
  "Request authentication" owns that validity rule.
- `backend/src/routes/auth.rs::me` and `::logout` are this subject's two HTTP entry points once a session already
  exists: `me` requires a `CurrentUser` (so an unauthenticated or invalid session never reaches it) and echoes the
  session's `csrf_token` claim alongside the caller's profile; `logout` requires only a `Session` extractor, so it is
  idempotent for a caller with no session to destroy, and sits under the CSRF gate described in Purpose and boundaries
  for a caller that does have one.
- `frontend/src/lib/active-user.ts` confirms the account with `activeUserQuery` over `POST /api/graphql`.
  `AuthenticatedBoundary` mounts `RelayEnvironmentProvider` above the app shell and both account routes.
  `useSessionRecovery` observes the account state after the boundary wires the redirect handler.
  `frontend/src/lib/query/client.ts` owns the once-guarded funnel.

## Interfaces and dependencies

- `tower_sessions::SessionStore` and `tower_sessions::session_store::ExpiredDeletion`, the two traits `PostgresStore`
  implements; `tower_sessions::Session`, the per-request extractor every handler that touches a session (including `me`,
  `logout`, and the two `login` call sites) takes as a parameter.
- `auth::session::login(session: &Session, user: &User) -> Result<(), tower_sessions::session::Error>` and
  `auth::session::logout(session: &Session) -> Result<(), tower_sessions::session::Error>`, called by the sign-in and
  sign-out handlers respectively.
- `GET /auth/me` (`MeResponse`: `id`, `display_name`, `email`, `role`, `is_child`, `has_local_password`,
  `theme_preference`, `csrf_token`) and `POST /auth/logout` (`204 No Content`), documented in the OpenAPI spec generated
  from `backend/src/routes/auth.rs`.
- The GraphQL `activeUserQuery` returns `Viewer.id`, `role`, `isChild` and fragment data used by the shell and
  authenticated pages. `useAccountState` exposes the current account state to the boundary and session recovery.
- `setUnauthenticatedHandler` wires the redirect, and `invokeUnauthenticatedHandler` starts the once-guarded sign-in
  flow. `clearAuthenticatedQueryCache` retains only the public setup-status query and clears the mutation cache.
- The operator-facing cookie table in `docs/deployment/content-security-policy.md` documents the session cookie's wire
  names (`__Host-id` on HTTPS, `id` on HTTP), path (`/`), and observed `Max-Age` (24 hours, renewed on each request) as
  the canonical reference for self-hosters; this Design does not restate it as a second source.

The profile's `has_local_password` predicate uses a credential-existence query without reading the password hash,
independently of external identities. The shell shows "Change password" for local and dual-capability accounts and hides
it for OIDC-only accounts. The password-change service rejects an account without a local credential. The shell reads
the capability through `Viewer.hasLocalPassword`.

## Data and state

The confirmed-account lifecycle selects one Relay environment per account. Replacement or disposal aborts requests,
clears records, and releases the retained Viewer query. It also evicts authenticated HTTP data and clears the CSRF
token. The identity epoch prevents a late confirmation from re-establishing a disposed account. TanStack Query owns the
remaining HTTP workflows.

- **The session row.** `tower_sessions.session` (`id text`, `data bytea`, `expiry_date timestamptz`), created by the
  initial schema migration, with a check constraint bounding `expiry_date` to the range a `timestamptz` can decode
  (`session_expiry_date_ts_decode_range`, `'0001-01-01 00:00:00+00' <= expiry_date < '10000-01-01 00:00:00+00'`). `data`
  holds the whole `tower_sessions::session::Record` (id, claims map, expiry) MessagePack-encoded; the `id` and
  `expiry_date` columns are kept alongside for lookup and the load-time filter. `reverie_app` holds
  `SELECT, INSERT, DELETE, UPDATE` on the table; `reverie_readonly` holds a column-scoped `SELECT (expiry_date)` only,
  because the `id` column is the credential the session cookie carries. The table is row-level-security-exempt, and both
  the exemption and these grants belong to the Design "Row-level security and database context", not this one.
- **Session lifetime.** `Expiry::OnInactivity(24h)` is the session layer's expiry mode. The separate 30-day absolute
  lifetime measures age from the recorded sign-in time. Neither limit is configurable, and both apply to every account,
  administrators included. One `SessionManagerLayer` wraps the composite router. `with_always_save(true)` recomputes
  `expiry_date` from the most recent request. This renewal never moves `signed_in_at`: inactivity expires a session 24
  hours after its last request, and the absolute lifetime refuses it on the first authentication request at least 30
  days after sign-in, however recently it was used.
- **The cookie.** Wire name `__Host-id` with `Secure` when `state.config.security.behind_https` is true; `id` without
  Secure otherwise. Both modes use Path `/`, no Domain, HttpOnly and SameSite Lax. The flag is operator-set, never
  detected automatically. The browser judges Secure against its own connection to the edge, so a TLS-terminating proxy
  qualifies even when its backend hop is plain HTTP. The cookie is unsigned: its value is a cryptographically random
  session id, and the claims it names live server-side.
- **The session id.** 128 bits, drawn from the `rand` crate's default CSPRNG (`rand::rng().random()` inside
  `tower_sessions::session::Id::default`), giving a session-fixation attacker no practical way to guess a live id.
- **Identity claims.** `SESSION_KEY_USER_ID` (a `Uuid`), `SESSION_KEY_SESSION_VERSION` (an `i32` snapshot of
  `users.session_version` at login) and `SESSION_KEY_SIGNED_IN_AT` (a `jiff::Timestamp`) are the three keys `login`
  writes. A session without a user id is anonymous, including an OIDC flow before `/auth/callback` completes. An
  identity without a recorded sign-in time is refused and flushed.
- **Confirmed-account module state.** `confirmedAccount` and `identityEpoch` in `frontend/src/lib/active-user.ts` live
  in memory for the JS realm's lifetime. The account state distinguishes idle, loading, confirmed, unauthenticated,
  disposed and operational error states.
- **The 401 funnel's guard state.** `unauthenticatedHandler` and `redirecting` are plain module-level variables in
  `frontend/src/lib/query/client.ts`, living for the JS realm's lifetime; a full-page navigation (which every path that
  sets `redirecting` ends in) discards them along with everything else in that realm.

## Runtime behaviour

**Establishing a session at sign-in**, after any live anonymous cohort has been won, for either of the two call sites
(`local_login` or the OIDC callback in `backend/src/routes/auth.rs`), once the credential has already been verified:

1. The handler calls `auth::session::login(&session, &user)`.
2. `login` calls `session.cycle_id()`. If the request arrived with an existing (pre-auth) session id, this replaces it
   before any identity claim is attached. Deleting the old row cascades `sign_in_cohorts` and its attempt, so a slower
   contender's conditional winner update matches nothing. A pre-authentication id never becomes authenticated.
3. `login` inserts `SESSION_KEY_USER_ID`, `SESSION_KEY_SESSION_VERSION` and `SESSION_KEY_SIGNED_IN_AT` into the
   session's in-memory claims map. The sign-in time is `jiff::Timestamp::now()` and never changes on a later request.
4. The OIDC callback inserts its CSRF token and explicitly saves before returning success. The local handler relies on
   response-time persistence. `SessionManagerLayer`'s `with_always_save(true)` also triggers a store write for a
   populated session. Because the id was just cycled, this is a fresh id from the store's point of view:
   `PostgresStore::create` runs its atomic `ON CONFLICT (id) DO NOTHING RETURNING id` insert; on the cryptographically
   improbable case of a collision with a live row, `create` draws a new `Id` and retries the same insert rather than
   falling back to an overwrite, so a concurrent creator can never clobber a session that already exists under that id.
5. The response carries a `Set-Cookie` for `__Host-id` on HTTPS or `id` on HTTP, with the attributes fixed in
   `build_router_with_session_store`.

Arbitration covers only requests that load the session before a winner rotates it; a request carrying an already retired
id loads without a session and is treated as a request without a cookie, still needs its own valid credentials to sign
in, and is refused by the OIDC callback.

**Every subsequent request on that session**, whether it touches session data or not:

1. The session-cookie leg of `CurrentUser` (owned by the Design "Request authentication") loads the session via
   `PostgresStore::load`, which filters `WHERE expiry_date > now()`: a row whose expiry has already passed is never
   returned, so an expired cookie can never resolve to a live session regardless of what `CurrentUser` does next.
2. At response time, `with_always_save(true)` triggers a store write via `PostgresStore::save` (an upsert), which
   recomputes `expiry_date` to 24 hours from now. A read-only request such as `GET /auth/me` renews the window exactly
   the same way a mutation does, because the save is unconditional on the layer, not on whether the handler wrote to
   `session`.

**Confirming the account.** Protected loaders share one in-flight `activeUserQuery`. An aborted loader stops waiting
without aborting the shared request. A matching identity epoch allows confirmation to seed the account's Relay
environment and retain one store-only query reference. A response with HTTP `401` settles as unauthenticated. A `403`,
server error or network failure reaches the route error boundary.

**Reacting to a lapsed session.** The boundary wires the handler before `useSessionRecovery` observes an unauthenticated
account. The first trigger clears authenticated data and starts one provider-aware document navigation. A lapse before
mount remains in account state and the recovery effect starts the flow once the boundary mounts. The handler uses the
OIDC initiator when setup status enables OIDC and `/login` otherwise. It checks the identity epoch and mount lifetime
again after resolving the destination.

Explicit sign-out or password change sets the account to disposed and releases its data before navigation. A boundary
that remains mounted during that navigation renders no protected content and does not start the generic recovery flow.
Pre-authentication routes sit outside this boundary.

**The hourly sweep**, driven from `run` alongside the other background workers: `run_sweep` ticks on a fixed one-hour
interval and skips its first tick. It reclaims each authentication source map through governor's `retain_recent`, then
runs `ExpiredDeletion::delete_expired` once. It deletes expired OIDC attempts in batches of 1,000 and reclaims inactive
account-throttle rows through the [local password admission model](0012-local-password-sign-in.md). Session deletion
cascades cohort rows; live attempts remain. Cancellation is checked ahead of the timer and between database batches.
Each cleanup failure logs and retries on a later tick; source-map reclamation precedes database work.

## Failure and recovery

The session library removes the configured cookie when an incoming cookie names an empty or stale session. This shared
response path covers logout, invalidated identities and sign-in failure cleanup. For `__Host-id`, the final response
correction adds Secure without changing Path `/`, expiry or the absence of Domain. It creates no cookie from request
state and leaves live session cookies and HTTP `id` removal unchanged. Header parsing or conversion failures return an
internal error through `AppError` without logging cookie values.

- **A session id collision at creation.** Handled inline in the runtime walkthrough above: `create` regenerates and
  retries rather than surfacing an error to the caller. A real collision is cryptographically improbable (128-bit ids),
  so the loop is a correctness guarantee, not a path expected to iterate in practice.
- **A stale or invalid identity claim.** `signed_in_user` flushes sessions past their 30-day absolute lifetime,
  identities without a recorded sign-in time, and disabled, deleted or stale-version identities. `CurrentUser` rejects a
  disabled account with 401; the other refusals permit Basic or Bearer fallthrough. Sign-in handlers treat these
  refusals as anonymous. In OIDC start, if an incoming id disappears during that read, `cycle_id()` rotates the cached
  record before the marker is inserted and saved. `flush()` retains that cached record id, so rotation prevents its
  deleted id from being recreated. Rotation errors propagate as internal errors.
- **An error after winning.** A callback failure through identity attachment, CSRF insertion or explicit persistence
  attempts session flush before redirecting to the fixed login outcome. Local sign-in flushes a failure before
  `session::login` succeeds. A successful flush removes the cookie and cascades the cohort. A failed flush logs a
  warning; any surviving cohort stays won and cannot authorise another sign-in before session expiry. If old-session
  deletion fails during rotation, `cycle_id` has already cleared its current id. The later flush cannot remove the
  original row, even if it returns success. The rotation error is logged at warning level as failed old-session removal.
  The anonymous session row and its won cohort remain until idle expiry or the sweep. The row carries no identity and
  the cohort is terminal, so it cannot authenticate or win again. The callback redirects to `unavailable` with its
  cookie cleared; no explicit original-session cleanup occurs.
- **A failed session-store save.** `SessionManagerLayer` is registered after (and so wraps outside) the
  `security_headers` layer in `build_router_with_session_store`. When a request carries a non-empty session, the
  response is not already a server error, and the store write triggered by `with_always_save(true)` fails, the session
  layer discards the handler's response and substitutes an empty `500` built from `Response::default()`. Because that
  substitution happens outside `security_headers`, the response carries none of the uniform security headers or a CSP,
  the consequence for response headers belongs to the Design "Response security headers and CSP"; this subject's part is
  that the save can fail (store I/O error) and that the layer's own response on that path bypasses every layer nested
  inside it, this store included.
- **A missed or failed sweep tick.** `sweep_once` returns its error and `run_sweep` logs it at `warn` and carries on;
  the next tick retries. This is availability hardening only: `PostgresStore::load`'s `expiry_date > now()` filter is
  what keeps an expired session from authenticating. Attempt claims independently require `expires_at > now()`. A failed
  attempt batch is also logged at warning level and retried on the next tick; backlog affects table size.
- **The `/auth/setup/status` lookup failing during redirect resolution.** `resolveLoginRedirect`
  (`AuthenticatedBoundary.tsx`) wraps the cached query in a `try`/`catch` and falls back to `/login` on any failure, so
  a lapsed session's redirect never strands the caller on a broken provider-detection request; it degrades to the
  always-valid local login form.
- **Sign-out whose `/auth/logout` request fails.** The sign-out handler inside `UserChip` in
  `frontend/src/components/shell/UserMenu.tsx` logs the error to the console and still calls `forgetActiveUser()` and
  navigates to `/login`: the client-visible outcome of sign-out does not depend on the request having reached the
  server, because the session's own 24-hour idle expiry is the backstop for a row the request failed to delete.

## Security and operations

The HTTPS name follows
[RFC 6265bis section 4.1.3](https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-rfc6265bis#section-4.1.3). The
`__Host-` prefix binds the cookie to a secure origin with Secure, Path `/` and no Domain. The
[OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html),
Cookie Name Prefixes and Session ID Name Fingerprinting, supports host-bound cookies with generic session names.
[ASVS 5.0 requirements 3.3.1 and 3.3.3](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x12-V3-Web-Frontend-Security.md)
cover Secure and prefixed names. Direct LAN HTTP retains `id` because a browser rejects a host-prefixed cookie from an
insecure origin. That mode does not meet ASVS 3.3.1.

The cookie policy departs from stricter defaults in two documented ways:

- `Secure` follows `behind_https` rather than always being set, because a browser never sends a `Secure` cookie over
  plain HTTP and an always-set flag would prevent a direct LAN HTTP deployment from holding a session. Compensating
  controls are `HttpOnly`, `SameSite=Lax`, and 128-bit CSPRNG session IDs; operator documentation treats a publicly
  reachable HTTP-only deployment as a misconfiguration and directs it behind TLS with `REVERIE_BEHIND_HTTPS=true`.
- `SameSite=Lax` replaces `SameSite=Strict`, because the OIDC authorisation-code redirect from an identity provider is a
  cross-site navigation that `Strict` semantics would block. Compensating controls are synchronizer-token CSRF
  protection (the Design "CSRF protection"), PKCE and state validation on the OIDC flow, and session ID rotation on
  authentication.

The 24-hour idle window (`Expiry::OnInactivity`, renewed by `with_always_save` on every request) reflects Reverie's
personal-library reading sessions, where shorter inactivity windows would force repeated re-authentication during a
normal reading session. It applies identically to every account, including administrators, with no separate shorter
policy for privileged sessions. Session ID rotation on sign-in and immediate server-side invalidation on logout or a
`session_version` bump compensate for the longer idle window; short of either, a session in regular use is still refused
and destroyed on its first authentication request 30 days or more after sign-in.

[NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) sections 2.1.3 and 5.2 set a definite overall AAL1
timeout, recommend no more than 30 days, and require termination when either timeout expires. AAL1 permits an inactivity
timeout without requiring one.
[OWASP ASVS 5.0 requirements 7.1.1 and 7.3.2](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x16-V7-Session-Management.md)
cover documented lifetimes, justification of NIST departures, and an absolute maximum. The
[OWASP Session Management Cheat Sheet, Absolute Timeout](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#absolute-timeout)
calls for a maximum regardless of activity. These AAL1 bounds justify the 24-hour idle window and 30-day cap for this
personal-library application.

Operationally, this subject introduces no configuration surface of its own beyond `behind_https` (owned by the
configuration-loading subject). The sweep cadence is fixed at one hour and is not a setting: a single-instance
deployment has no need to tune it.

## More information

- [Content Security Policy reference](../../../deployment/content-security-policy.md), "Cookies": the session cookie's
  wire name, path, and observed `Max-Age`, as the canonical operator-facing reference.
