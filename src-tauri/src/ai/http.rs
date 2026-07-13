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

pub(crate) struct ReqwestTransport {
    client: reqwest::Client,
}

impl ReqwestTransport {
    pub(crate) fn new(timeout: Duration) -> Result<Self, AiError> {
        reqwest::Client::builder()
            .timeout(timeout)
            .build()
            .map(|client| Self { client })
            .map_err(|_| {
                AiError::new(
                    AiErrorCode::ServiceUnavailable,
                    "Unable to initialize the AI HTTP client",
                )
            })
    }
}

#[async_trait]
impl HttpTransport for ReqwestTransport {
    async fn post_json(&self, request: HttpRequest) -> Result<HttpResponse, AiError> {
        let response = self
            .client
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
