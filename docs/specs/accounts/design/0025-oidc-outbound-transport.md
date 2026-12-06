---
type: DESIGN
profile-version: 1
id: "REV-DESIGN-0025"
title: "OIDC outbound transport"
governed-by:
  - "REV-ADR-0007"
---

# OIDC outbound transport

The interactive OIDC client uses one HTTP connection pool for provider discovery, callback token exchange and
signing-key retrieval. This Design describes the transport policy and its interfaces.

## Purpose and boundaries

This subject owns `OidcTransport`, its endpoint policy, and `OidcRuntime` configuration, discovery and snapshot
publication. It depends on `Config` for configured URLs and credentials, `reqwest` for HTTP and TLS, `huskarl-reqwest`
for the library's HTTP interface, and `huskarl` for metadata discovery and the authorization-code grant. The library
owns key caching and refresh. The interactive callback consumes the published grant.

[Application runtime](../../operations/design/0024-application-runtime-startup-workers-and-shutdown.md) owns
construction order and whether OIDC sign-in is enabled. This subject does not own attempt storage, callback outcomes,
account provisioning or sessions. [OIDC sign-in](0026-oidc-sign-in.md) owns those application decisions and calls the
grant for PKCE and ID-token validation. This subject does not own outbound enrichment clients.

## Structure

- `OidcTransport` holds a `reqwest::Client` and an endpoint scheme policy in `backend/src/auth/oidc.rs`.
- `OidcConfiguration` holds the issuer string, callback URI, client id and a `secrecy::SecretString` client secret.
- `OidcRuntime` retains that configuration, the transport and an optional published snapshot. `AppState.oidc` shares it
  behind an `Arc`.
- `OidcSnapshot` holds an `AuthorizationCodeGrant` and the exact metadata issuer when response-issuer identification is
  advertised.
- The grant's default `JwksSource` supplies the verifier and owns its retained keys, refresh timing and shared fetches.

Client clones share the connection pool. `huskarl_reqwest::ReqwestClient::from` wraps a clone of Reverie's client, so
metadata, signing-key and token requests share the same transport configuration.

## Interfaces and dependencies

[`OidcTransport`](../../../../backend/src/auth/oidc.rs) offers `http_client()` to the library. Its test-only
`raw_client()` supports transport tests. `check_endpoint()` takes an endpoint kind, its configuration or discovery
source, and a parsed URL; failures identify that source.

| Endpoint kind              | Scheme | Query     | Fragment |
| -------------------------- | ------ | --------- | -------- |
| Issuer                     | HTTPS  | Rejected  | Rejected |
| Authorization, token, JWKS | HTTPS  | Permitted | Rejected |

The authorization URL is a browser destination. Endpoint checks run before the grant can use discovered URLs, including
before its initial JWKS request. The callback URI is parsed separately and is not subject to the provider endpoint
policy. The library's endpoint type also rejects unsupported schemes, fragments and userinfo during metadata parsing.

The dependency constraints are `huskarl 0.11.11` and `huskarl-reqwest 0.9.4`, with their `tracing` features enabled.
Both are pre-1.0 and use caret constraints. The library's OpenID certification covers version 0.11.3.

## Data and state

The snapshot starts absent. Discovery publishes the first complete grant through an `RwLock<Option<Arc<OidcSnapshot>>>`;
readers clone the `Arc` before releasing the lock. Provider I/O never holds the snapshot lock. The discovery worker is
the sole production snapshot writer and stops discovering after publication. Request handlers do not publish snapshots.

Signing-key state belongs to the library. Its default source has a one-hour TTL, a 100-key limit, a 60-second minimum
refresh interval and a 30-second failure backoff. Reads after the TTL request a refresh. An unknown key triggers one
refresh-and-verification retry, subject to those intervals. A failed refresh retains the previous keys, which can still
verify a token. The TTL does not delete retained keys.

Every provider request has a five-second connect timeout and a ten-second total timeout through response-body
completion, no redirects, and `reverie/<package-version>` as its User-Agent. Production clients enforce HTTPS at the
HTTP layer. The library adapter caps each response body at 1 MiB. Test-only constructors permit loopback HTTP and
adjustable timeouts; production builds omit them.

## Runtime behaviour

Synchronous construction parses and checks `OIDC_ISSUER_URL`, then parses `OIDC_REDIRECT_URI`, without provider I/O. The
discovery worker calls `AuthorizationServerMetadata::oidc_fetch` through the shared transport. Discovery requires an
exact string match between the configured issuer and the metadata issuer. Reverie preserves the issuer string rather
than URL-normalising a root-path issuer with a trailing slash.

Reverie checks the discovered authorization, token and JWKS URLs against its endpoint policy. A non-empty
`code_challenge_methods_supported` list without `S256` is rejected. Omitted and empty lists pass, and the grant sends
S256. This follows the method recommendation in
[RFC 9700 section 2.1.1](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.1.1).

Discovery rejects providers requiring PAR. The grant sets `prefer_pushed_authorization_requests(false)`, so advertising
an optional PAR endpoint does not enable PAR. No JAR, JARM, DPoP, refresh-token or UserInfo operation is configured.

`AuthorizationCodeGrant::builder_from_metadata` supplies the endpoints, issuer and supported signing algorithms. The
builder adds the client id, shared transport, redirect URI, `oidc(true)` and a `ClientSecret` backed by the externally
supplied secret. `prefer_basic_auth(true)` selects Basic when both secret methods are supported and preserves the
`client_secret_basic` default of
[OpenID Connect Discovery 1.0 section 3](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata).

Building the grant loads its initial signing keys. Explicit OIDC makes a failed initial key fetch fail construction, so
no snapshot is published until metadata, endpoint checks and the initial keys all succeed. Callback token exchange and
validation then use that same grant. Signing-key rotation follows
[OpenID Connect Core 1.0 section 10.1.1](https://openid.net/specs/openid-connect-core-1_0.html#RotateSigKeys), with
refresh timing owned by the library rather than specified by that standard.

## Failure and recovery

Invalid configured URLs and HTTP-client construction failures prevent startup. Expected discovery failures leave local
service running and the snapshot absent. The application runtime owns the retry cadence. Reverie emits an error-level
`OIDC discovery failed` event with a fixed outcome:

| Failure | Outcome | Additional field |
| ------- | ------- | ---------------- |
| Metadata fetch or parse, grant construction, initial key fetch, required PAR | `discovery_failed` | None |
| Reverie's discovered-endpoint policy | `endpoint_rejected` | Static `source` naming the metadata field |
| Non-empty advertised PKCE list without S256 | `pkce_rejected` | None |

Discovery success emits `OIDC discovery completed` with `outcome="success"`. No event formats the underlying error.
After publication, the library retries key refresh according to its minimum interval and failure backoff. Failed
refreshes retain keys. The sign-in subject maps completion errors to the fixed browser outcomes, without repeating a
code exchange for key recovery.

Redirect responses return to the library without following their destination. Timeouts terminate stalled HTTP requests,
and oversized responses fail at the adapter's byte limit. On cancellation, the discovery worker awaits its bounded
discovery operation, which includes initial key loading.

## Security and operations

The configured issuer is an operator trust input. Private HTTPS providers are supported. TLS verification uses the
platform trust store through `rustls-platform-verifier`; a private CA lives in the host or container trust store. There
is no certificate-validation override. Provider endpoints are final URLs because redirects are disabled.

The library's [diagnostics guide](https://docs.rs/huskarl-core/0.10.11/huskarl_core/_docs/guide/diagnostics/index.html)
states: "Key IDs, metric wrapper names, hostnames, and grant-type identifiers may appear verbatim." Application and
library tracing use the application's subscriber. Reverie never logs provider bodies, raw error chains, keys, tokens,
codes, state, nonce, the PKCE verifier or client secrets in discovery or callback handling. The library owns signing-key
refresh diagnostics.
