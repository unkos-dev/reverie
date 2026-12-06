//! Shared outbound OIDC transport and startup provider discovery.
//!
//! Discovery, signing-key retrieval and token exchange share one bounded
//! HTTPS client. Operator-selected private HTTPS providers remain supported.
//! TLS uses the platform trust store; there is no certificate override.
//!
//! THREAT: the operator-selected issuer controls trusted signing keys.
//! THREAT: disabled redirects prevent an endpoint from forwarding credentials or key resolution.
//! THREAT: timeouts bound stalled provider requests, including signing-key retrieval.
//! THREAT: the response cap bounds provider-controlled response bodies.
//! THREAT: fixed discovery outcomes exclude provider-controlled errors and endpoint values from events.

use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use huskarl::core::client_auth::ClientSecret;
use huskarl::core::secrets::{ProvidedSecret, SecretString};
use huskarl::core::server_metadata::AuthorizationServerMetadata;
use huskarl::grant::authorization_code::AuthorizationCodeGrant;
use secrecy::ExposeSecret;
use tokio::sync::RwLock;
use tracing::instrument::WithSubscriber;

use crate::config::Config;

const OIDC_CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const OIDC_REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// Endpoint kinds select the URL components permitted by OIDC and OAuth.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OidcEndpoint {
    /// HTTPS issuer identifier without a query or fragment.
    Issuer,
    /// HTTPS authorization endpoint; queries are permitted, fragments are not.
    Authorization,
    /// HTTPS token endpoint; queries are permitted, fragments are not.
    Token,
    /// HTTPS signing-key endpoint; queries are permitted, fragments are not.
    Jwks,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum SchemePolicy {
    HttpsOnly,
    #[cfg(test)]
    PermitLoopbackHttp,
}

impl SchemePolicy {
    fn permits(self, url: &url::Url) -> bool {
        if url.scheme() == "https" {
            return true;
        }
        match self {
            Self::HttpsOnly => false,
            #[cfg(test)]
            Self::PermitLoopbackHttp => {
                let loopback = match url.host() {
                    Some(url::Host::Ipv4(ip)) => ip.is_loopback(),
                    Some(url::Host::Ipv6(ip)) => ip.is_loopback(),
                    Some(url::Host::Domain(name)) => name.eq_ignore_ascii_case("localhost"),
                    None => false,
                };
                url.scheme() == "http" && loopback
            }
        }
    }
}

/// One connection pool for interactive OIDC sign-in.
///
/// Clones share the underlying pool and transport policy.
#[derive(Clone, Debug)]
pub struct OidcTransport {
    http: reqwest::Client,
    scheme_policy: SchemePolicy,
}

impl OidcTransport {
    /// Build an HTTPS-only client with 5-second connect and 10-second total timeouts.
    ///
    /// # Errors
    ///
    /// Returns an error if the HTTP client cannot be initialised.
    pub fn new() -> Result<Self> {
        Self::build(
            SchemePolicy::HttpsOnly,
            OIDC_CONNECT_TIMEOUT,
            OIDC_REQUEST_TIMEOUT,
        )
    }

    #[cfg(test)]
    pub(crate) fn for_tests() -> Self {
        Self::for_tests_with_timeouts(OIDC_CONNECT_TIMEOUT, OIDC_REQUEST_TIMEOUT)
    }

    #[cfg(test)]
    pub(crate) fn for_tests_with_timeouts(connect: Duration, request: Duration) -> Self {
        Self::build(SchemePolicy::PermitLoopbackHttp, connect, request)
            .expect("build test OIDC transport")
    }

    fn build(scheme_policy: SchemePolicy, connect: Duration, request: Duration) -> Result<Self> {
        // THREAT: an empty User-Agent caused startup discovery to fail behind a WAF.
        #[expect(
            clippy::disallowed_methods,
            reason = "sanctioned constructor sets the project User-Agent"
        )]
        let http = reqwest::ClientBuilder::new()
            .user_agent(concat!("reverie/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(connect)
            .timeout(request)
            .redirect(reqwest::redirect::Policy::none())
            .https_only(scheme_policy == SchemePolicy::HttpsOnly)
            .build()
            .context("failed to build OIDC HTTP client")?;
        Ok(Self {
            http,
            scheme_policy,
        })
    }

    pub(crate) fn http_client(&self) -> huskarl_reqwest::ReqwestClient {
        huskarl_reqwest::ReqwestClient::from(self.http.clone())
    }

    #[cfg(test)]
    pub(crate) fn raw_client(&self) -> reqwest::Client {
        self.http.clone()
    }

    /// Validate an endpoint and name its configuration or discovery source on failure.
    ///
    /// # Errors
    ///
    /// Rejects cleartext URLs, all fragments, and queries on issuer identifiers.
    pub(crate) fn check_endpoint(
        &self,
        endpoint: OidcEndpoint,
        source: &'static str,
        url: &url::Url,
    ) -> Result<()> {
        if !self.scheme_policy.permits(url) {
            bail!("{source} must use https, got {}", url.scheme());
        }
        if endpoint == OidcEndpoint::Issuer && url.query().is_some() {
            bail!("{source} must not contain a query component");
        }
        if url.fragment().is_some() {
            bail!("{source} must not contain a fragment");
        }
        Ok(())
    }
}

/// Whether interactive OIDC sign-in needs the transport.
#[must_use]
pub fn transport_required(config: &Config) -> bool {
    config.oidc_configured()
}

#[derive(Clone, Copy, Debug)]
enum DiscoveryFailure {
    Fetch,
    Endpoint(&'static str),
    Pkce,
}

impl DiscoveryFailure {
    const fn outcome(self) -> &'static str {
        match self {
            Self::Fetch => "discovery_failed",
            Self::Endpoint(_) => "endpoint_rejected",
            Self::Pkce => "pkce_rejected",
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("{error}")]
struct OidcDiscoveryError {
    failure: DiscoveryFailure,
    #[source]
    error: anyhow::Error,
}

#[derive(Clone, Debug)]
pub(crate) struct OidcConfiguration {
    issuer: String,
    redirect: String,
    client_id: String,
    client_secret: secrecy::SecretString,
}

impl OidcConfiguration {
    pub(crate) fn parse(config: &Config, transport: &OidcTransport) -> Result<Self> {
        let issuer = url::Url::parse(&config.oidc_issuer_url).context("invalid OIDC_ISSUER_URL")?;
        transport.check_endpoint(OidcEndpoint::Issuer, "OIDC_ISSUER_URL", &issuer)?;
        url::Url::parse(&config.oidc_redirect_uri).context("invalid OIDC_REDIRECT_URI")?;
        Ok(Self {
            issuer: config.oidc_issuer_url.clone(),
            redirect: config.oidc_redirect_uri.clone(),
            client_id: config.oidc_client_id.clone(),
            client_secret: config.oidc_client_secret.clone(),
        })
    }

    async fn discover(
        &self,
        transport: &OidcTransport,
        #[cfg(test)] time: Option<huskarl::core::time::ManualTime>,
    ) -> Result<OidcSnapshot, OidcDiscoveryError> {
        let fetch_error = |error| OidcDiscoveryError {
            failure: DiscoveryFailure::Fetch,
            error: anyhow::Error::new(error),
        };
        let http = transport.http_client();
        let metadata = AuthorizationServerMetadata::oidc_fetch()
            .issuer(&self.issuer)
            .http_client(&http)
            .call()
            .await
            .map_err(fetch_error)?;
        for (kind, source, endpoint) in [
            (
                OidcEndpoint::Authorization,
                "authorization_endpoint",
                metadata.authorization_endpoint.as_ref(),
            ),
            (
                OidcEndpoint::Token,
                "token_endpoint",
                Some(&metadata.token_endpoint),
            ),
            (OidcEndpoint::Jwks, "jwks_uri", metadata.jwks_uri.as_ref()),
        ] {
            if let Some(endpoint) = endpoint {
                let source_name = match kind {
                    OidcEndpoint::Authorization => "discovery document authorization_endpoint",
                    OidcEndpoint::Token => "discovery document token_endpoint",
                    OidcEndpoint::Jwks => "discovery document jwks_uri",
                    OidcEndpoint::Issuer => "OIDC_ISSUER_URL",
                };
                let url =
                    url::Url::parse(&endpoint.to_string()).map_err(|error| OidcDiscoveryError {
                        failure: DiscoveryFailure::Endpoint(source),
                        error: error.into(),
                    })?;
                transport
                    .check_endpoint(kind, source_name, &url)
                    .map_err(|error| OidcDiscoveryError {
                        failure: DiscoveryFailure::Endpoint(source),
                        error,
                    })?;
            }
        }
        if !metadata.code_challenge_methods_supported.is_empty()
            && !metadata
                .code_challenge_methods_supported
                .iter()
                .any(|method| method == "S256")
        {
            return Err(OidcDiscoveryError {
                failure: DiscoveryFailure::Pkce,
                error: anyhow::anyhow!("OIDC provider does not support S256"),
            });
        }
        if metadata.require_pushed_authorization_requests {
            return Err(OidcDiscoveryError {
                failure: DiscoveryFailure::Fetch,
                error: anyhow::anyhow!("OIDC provider requires PAR"),
            });
        }
        let response_issuer = metadata
            .authorization_response_iss_parameter_supported
            .then(|| metadata.issuer.clone());
        let builder = AuthorizationCodeGrant::builder_from_metadata(&metadata)
            .map_err(fetch_error)?
            .client_id(&self.client_id)
            .client_auth(
                ClientSecret::builder()
                    .client_secret(ProvidedSecret::new(SecretString::new(
                        self.client_secret.expose_secret(),
                    )))
                    .prefer_basic_auth(true)
                    .build(),
            )
            .http_client(http)
            .redirect_uri(&self.redirect)
            .oidc(true)
            .prefer_pushed_authorization_requests(false);
        #[cfg(test)]
        let builder = {
            use huskarl::core::time::{Clock, PlatformClock, PlatformTimer, Timer};
            let (clock, timer): (Arc<dyn Clock>, Arc<dyn Timer>) = time.map_or_else(
                || -> (Arc<dyn Clock>, Arc<dyn Timer>) {
                    (Arc::new(PlatformClock), Arc::new(PlatformTimer))
                },
                |time| (Arc::new(time.clone()), Arc::new(time)),
            );
            builder.clock(clock).timer(timer)
        };
        let grant = builder.build().await.map_err(fetch_error)?;
        Ok(OidcSnapshot {
            grant,
            response_issuer,
        })
    }
}

pub(crate) struct OidcSnapshot {
    pub(crate) grant: AuthorizationCodeGrant,
    pub(crate) response_issuer: Option<String>,
}

impl std::fmt::Debug for OidcSnapshot {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("OidcSnapshot").finish_non_exhaustive()
    }
}

/// Optional discovered provider grant and its shared bounded transport.
#[derive(Debug)]
pub struct OidcRuntime {
    configuration: OidcConfiguration,
    snapshot: RwLock<Option<Arc<OidcSnapshot>>>,
    transport: OidcTransport,
}

impl OidcRuntime {
    pub(crate) fn configured(config: &Config, transport: OidcTransport) -> Result<Self> {
        Ok(Self {
            configuration: OidcConfiguration::parse(config, &transport)?,
            snapshot: RwLock::new(None),
            transport,
        })
    }

    #[cfg(test)]
    pub(crate) async fn for_tests(
        config: &Config,
        transport: OidcTransport,
        time: huskarl::core::time::ManualTime,
    ) -> Result<Self> {
        let runtime = Self::configured(config, transport)?;
        let snapshot = runtime
            .configuration
            .discover(&runtime.transport, Some(time))
            .await?;
        runtime.publish(snapshot).await;
        Ok(runtime)
    }

    pub(crate) async fn run_discovery(
        self: Arc<Self>,
        cancel: tokio_util::sync::CancellationToken,
    ) -> Result<()> {
        let mut delay = Duration::from_secs(1);
        while self.snapshot().await.is_none() && !cancel.is_cancelled() {
            let runtime = Arc::clone(&self);
            let mut fetch = tokio::spawn(
                async move { runtime.discover_once().await }.with_current_subscriber(),
            );
            let result = tokio::select! {
                result = &mut fetch => result,
                () = cancel.cancelled() => (&mut fetch).await,
            }
            .context("OIDC discovery task failed")?;
            match result {
                Ok(()) => break,
                Err(error) => {
                    let outcome = error.failure.outcome();
                    match error.failure {
                        DiscoveryFailure::Endpoint(source) => {
                            tracing::error!(outcome, source, "OIDC discovery failed");
                        }
                        DiscoveryFailure::Fetch | DiscoveryFailure::Pkce => {
                            tracing::error!(outcome, "OIDC discovery failed");
                        }
                    }
                }
            }
            tokio::select! {
                () = cancel.cancelled() => break,
                () = tokio::time::sleep(delay) => {}
            }
            delay = (delay * 2).min(Duration::from_secs(60));
        }
        cancel.cancelled().await;
        Ok(())
    }

    async fn discover_once(&self) -> Result<(), OidcDiscoveryError> {
        let snapshot = self
            .configuration
            .discover(
                &self.transport,
                #[cfg(test)]
                None,
            )
            .await?;
        self.publish(snapshot).await;
        tracing::info!(outcome = "success", "OIDC discovery completed");
        Ok(())
    }

    pub(crate) async fn snapshot(&self) -> Option<Arc<OidcSnapshot>> {
        self.snapshot.read().await.clone()
    }

    async fn publish(&self, snapshot: OidcSnapshot) {
        *self.snapshot.write().await = Some(Arc::new(snapshot));
    }

    #[cfg(test)]
    pub(crate) async fn clear_snapshot_for_tests(&self) {
        *self.snapshot.write().await = None;
    }
}

#[cfg(test)]
mod tests {
    use axum::http;
    use huskarl::core::http::{HttpClient, Idempotency};
    use wiremock::matchers::{header, method};
    use wiremock::{Mock, MockServer, ResponseTemplate};

    use super::*;
    use crate::test_support::oidc_mock::MockOidcProvider;

    fn production() -> OidcTransport {
        OidcTransport::new().expect("production transport")
    }

    fn config(issuer: &str) -> Config {
        let mut config = crate::test_support::test_config();
        config.oidc_issuer_url = issuer.to_owned();
        config.oidc_client_id = "test".to_owned();
        config.oidc_client_secret = "secret".into();
        config.oidc_redirect_uri = "http://localhost:3000/auth/callback".to_owned();
        config
    }

    #[test]
    fn oidc_key_config_diagnostics_omit_credentials() {
        let mut invalid = config("not-a-url");
        invalid.oidc_client_secret = "credential-marker".into();
        let error = OidcConfiguration::parse(&invalid, &production()).unwrap_err();
        assert!(error.to_string().contains("OIDC_ISSUER_URL"));
        assert!(!format!("{error:?}").contains("credential-marker"));
        invalid.oidc_issuer_url = "https://example.com".into();
        assert!(
            !format!(
                "{:?}",
                OidcConfiguration::parse(&invalid, &production()).unwrap()
            )
            .contains("credential-marker")
        );
    }

    #[test]
    fn endpoints_enforce_scheme_and_components() {
        let transport = production();
        for endpoint in [
            OidcEndpoint::Issuer,
            OidcEndpoint::Authorization,
            OidcEndpoint::Token,
            OidcEndpoint::Jwks,
        ] {
            for allowed in [
                "https://auth.example.com/realm",
                "https://10.1.2.3:8443/realm",
            ] {
                transport
                    .check_endpoint(endpoint, "source", &url::Url::parse(allowed).unwrap())
                    .unwrap();
            }
            for rejected in [
                "http://auth.example.com/realm",
                "https://auth.example.com/realm#fragment",
            ] {
                assert!(
                    transport
                        .check_endpoint(endpoint, "source", &url::Url::parse(rejected).unwrap())
                        .is_err(),
                    "{endpoint:?}: {rejected}"
                );
            }
            let query = url::Url::parse("https://auth.example.com/realm?tenant=a").unwrap();
            assert_eq!(
                transport.check_endpoint(endpoint, "source", &query).is_ok(),
                endpoint != OidcEndpoint::Issuer
            );
        }
    }

    #[tokio::test]
    async fn adapter_preserves_user_agent_and_refuses_redirects() {
        let target = MockServer::start().await;
        Mock::given(method("POST"))
            .respond_with(ResponseTemplate::new(200))
            .expect(0)
            .mount(&target)
            .await;
        let server = MockServer::start().await;
        Mock::given(method("POST"))
            .and(header(
                "user-agent",
                concat!("reverie/", env!("CARGO_PKG_VERSION")),
            ))
            .respond_with(
                ResponseTemplate::new(307).insert_header("location", target.uri().as_str()),
            )
            .expect(1)
            .mount(&server)
            .await;
        let request = http::Request::builder()
            .method("POST")
            .uri(server.uri())
            .body(b"code=test".as_slice().into())
            .unwrap();
        let response = OidcTransport::for_tests()
            .http_client()
            .execute(request, Idempotency::Unknown)
            .await
            .unwrap();
        assert_eq!(response.status, 307);
    }

    #[tokio::test]
    async fn production_adapter_refuses_cleartext_before_sending() {
        let server = MockServer::start().await;
        Mock::given(method("GET"))
            .respond_with(ResponseTemplate::new(200))
            .expect(1)
            .mount(&server)
            .await;
        let request = || {
            http::Request::builder()
                .uri(server.uri())
                .body(Vec::new().into())
                .unwrap()
        };
        assert_eq!(
            OidcTransport::for_tests()
                .http_client()
                .execute(request(), Idempotency::Idempotent)
                .await
                .unwrap()
                .status,
            200
        );
        assert!(
            production()
                .http_client()
                .execute(request(), Idempotency::Idempotent)
                .await
                .is_err()
        );
        assert!(
            production()
                .raw_client()
                .get(server.uri())
                .send()
                .await
                .is_err()
        );
    }

    #[tokio::test]
    async fn discovery_rejects_a_cleartext_token_endpoint() {
        let mock = MockOidcProvider::start("test").await;
        mock.mount_discovery_with_token_endpoint("http://remote.example.com/token")
            .await;
        let transport = OidcTransport::for_tests();
        let configuration = OidcConfiguration::parse(&config(mock.issuer()), &transport).unwrap();
        let err = configuration.discover(&transport, None).await.unwrap_err();
        assert!(
            err.to_string()
                .contains("discovery document token_endpoint")
        );
    }
    #[tokio::test]
    async fn discovery_rejects_a_plain_only_pkce_provider() {
        let mock = MockOidcProvider::start("test").await;
        mock.mount_discovery_with_pkce_methods(&["plain"]).await;
        let transport = OidcTransport::for_tests();
        let configuration = OidcConfiguration::parse(&config(mock.issuer()), &transport).unwrap();
        let error = configuration.discover(&transport, None).await.unwrap_err();
        assert_eq!(error.failure.outcome(), "pkce_rejected");
    }
}
