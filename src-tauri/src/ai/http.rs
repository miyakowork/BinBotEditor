use std::sync::{Arc, OnceLock};
use std::time::Duration;

use async_trait::async_trait;
use serde_json::Value;

use super::types::{AiError, AiErrorCode};

#[derive(Clone)]
pub(crate) struct HttpRequest {
    pub url: String,
    pub bearer_token: String,
    pub json: Value,
}

#[derive(Clone)]
pub(crate) struct HttpResponse {
    pub status: u16,
    pub body: String,
}

#[async_trait]
pub(crate) trait HttpTransport: Send + Sync {
    async fn post_json(&self, request: HttpRequest) -> Result<HttpResponse, AiError>;
}

pub(crate) trait HttpClientFactory: Send + Sync {
    fn build(&self, timeout: Duration) -> Result<reqwest::Client, AiError>;
}

struct ReqwestClientFactory;

impl HttpClientFactory for ReqwestClientFactory {
    fn build(&self, timeout: Duration) -> Result<reqwest::Client, AiError> {
        reqwest::Client::builder()
            .timeout(timeout)
            .build()
            .map_err(|_| client_initialization_error())
    }
}

pub(crate) struct ReqwestTransport {
    timeout: Duration,
    client: OnceLock<Result<reqwest::Client, AiError>>,
    factory: Arc<dyn HttpClientFactory + Send + Sync>,
}

impl ReqwestTransport {
    pub(crate) fn new(timeout: Duration) -> Self {
        Self {
            timeout,
            client: OnceLock::new(),
            factory: Arc::new(ReqwestClientFactory),
        }
    }

    #[cfg(test)]
    pub(super) fn with_factory<F>(timeout: Duration, factory: Arc<F>) -> Self
    where
        F: HttpClientFactory + Send + Sync + 'static,
    {
        Self {
            timeout,
            client: OnceLock::new(),
            factory,
        }
    }

    fn client(&self) -> Result<reqwest::Client, AiError> {
        self.client
            .get_or_init(|| {
                self.factory
                    .build(self.timeout)
                    .map_err(|_| client_initialization_error())
            })
            .clone()
    }
}

#[async_trait]
impl HttpTransport for ReqwestTransport {
    async fn post_json(&self, request: HttpRequest) -> Result<HttpResponse, AiError> {
        let response = self
            .client()?
            .post(request.url)
            .bearer_auth(request.bearer_token)
            .json(&request.json)
            .send()
            .await
            .map_err(map_transport_error)?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(map_transport_error)?;
        Ok(HttpResponse { status, body })
    }
}

fn client_initialization_error() -> AiError {
    AiError::new(
        AiErrorCode::ServiceUnavailable,
        "Unable to initialize the AI HTTP client",
    )
}

fn map_transport_error(error: reqwest::Error) -> AiError {
    if error.is_timeout() {
        AiError::new(AiErrorCode::Timeout, "The AI request timed out")
    } else {
        AiError::new(
            AiErrorCode::ServiceUnavailable,
            "The AI service is unavailable",
        )
    }
}
