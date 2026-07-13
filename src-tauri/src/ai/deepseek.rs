use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use serde::Deserialize;
use serde_json::{json, Value};

use super::provider::AiProvider;
use super::types::{
    AiError, AiErrorCode, AiModelDescriptor, AiProviderDescriptor, AiRequest, AiResponse,
    AiResponseFormat, AiUsage,
};

pub(crate) const DEEPSEEK_PROVIDER_ID: &str = "deepseek";
const DEEPSEEK_CONFIG: DeepSeekConfig = DeepSeekConfig {
    provider_id: DEEPSEEK_PROVIDER_ID,
    base_url: "https://api.deepseek.com",
    model_id: "deepseek-v4-flash",
    timeout: Duration::from_secs(15),
};

struct DeepSeekConfig {
    provider_id: &'static str,
    base_url: &'static str,
    model_id: &'static str,
    timeout: Duration,
}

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

struct ReqwestTransport {
    client: reqwest::Client,
}

impl ReqwestTransport {
    fn new() -> Result<Self, AiError> {
        reqwest::Client::builder()
            .timeout(DEEPSEEK_CONFIG.timeout)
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

pub(crate) struct DeepSeekProvider {
    transport: Arc<dyn HttpTransport + Send + Sync>,
    descriptor: AiProviderDescriptor,
}

impl DeepSeekProvider {
    pub(crate) fn new() -> Result<Self, AiError> {
        Ok(Self {
            transport: Arc::new(ReqwestTransport::new()?),
            descriptor: descriptor(),
        })
    }

    #[cfg(test)]
    fn with_transport<T>(transport: Arc<T>) -> Self
    where
        T: HttpTransport + Send + Sync + 'static,
    {
        Self {
            transport,
            descriptor: descriptor(),
        }
    }
}

fn descriptor() -> AiProviderDescriptor {
    AiProviderDescriptor {
        id: DEEPSEEK_CONFIG.provider_id.into(),
        name: "DeepSeek".into(),
        default_model_id: DEEPSEEK_CONFIG.model_id.into(),
        models: vec![AiModelDescriptor {
            id: DEEPSEEK_CONFIG.model_id.into(),
            name: "DeepSeek V4 Flash".into(),
        }],
    }
}

#[derive(Deserialize)]
struct DeepSeekResponse {
    choices: Vec<DeepSeekChoice>,
    usage: Option<DeepSeekUsage>,
}

#[derive(Deserialize)]
struct DeepSeekChoice {
    message: DeepSeekMessage,
}

#[derive(Deserialize)]
struct DeepSeekMessage {
    content: String,
}

#[derive(Deserialize)]
struct DeepSeekUsage {
    prompt_tokens: Option<u32>,
    completion_tokens: Option<u32>,
}

#[derive(Deserialize)]
struct DeepSeekErrorEnvelope {
    error: Option<DeepSeekErrorBody>,
}

#[derive(Deserialize)]
struct DeepSeekErrorBody {
    code: Option<String>,
}

#[async_trait]
impl AiProvider for DeepSeekProvider {
    fn descriptor(&self) -> &AiProviderDescriptor {
        &self.descriptor
    }

    async fn complete(
        &self,
        model_id: &str,
        request: &AiRequest,
        api_key: &str,
    ) -> Result<AiResponse, AiError> {
        let response_format = match request.response_format {
            AiResponseFormat::JsonObject => "json_object",
        };
        let response = self
            .transport
            .post_json(HttpRequest {
                url: format!("{}/chat/completions", DEEPSEEK_CONFIG.base_url),
                bearer_token: api_key.to_owned(),
                json: json!({
                    "model": model_id,
                    "messages": [
                        { "role": "system", "content": request.system_prompt },
                        { "role": "user", "content": request.user_content }
                    ],
                    "response_format": { "type": response_format },
                    "max_tokens": request.max_output_tokens,
                    "stream": false
                }),
            })
            .await?;

        if !(200..300).contains(&response.status) {
            return Err(map_provider_error(response.status, &response.body));
        }

        let parsed: DeepSeekResponse = serde_json::from_str(&response.body).map_err(|_| {
            AiError::new(
                AiErrorCode::InvalidResponse,
                "The AI service returned an invalid response",
            )
        })?;
        let content = parsed
            .choices
            .into_iter()
            .next()
            .map(|choice| choice.message.content)
            .filter(|content| !content.trim().is_empty())
            .ok_or_else(|| {
                AiError::new(
                    AiErrorCode::InvalidResponse,
                    "The AI service returned an empty response",
                )
            })?;

        Ok(AiResponse {
            content,
            provider_id: DEEPSEEK_CONFIG.provider_id.into(),
            model_id: model_id.into(),
            usage: parsed.usage.map(|usage| AiUsage {
                input_tokens: usage.prompt_tokens,
                output_tokens: usage.completion_tokens,
            }),
        })
    }
}

fn map_provider_error(status: u16, body: &str) -> AiError {
    let provider_code = serde_json::from_str::<DeepSeekErrorEnvelope>(body)
        .ok()
        .and_then(|envelope| envelope.error)
        .and_then(|error| error.code);
    let code = match (status, provider_code.as_deref()) {
        (_, Some("insufficient_balance")) | (402, _) => AiErrorCode::InsufficientBalance,
        (401 | 403, _) => AiErrorCode::AuthenticationFailed,
        (429, _) => AiErrorCode::RateLimited,
        (500..=599, _) => AiErrorCode::ServiceUnavailable,
        _ => AiErrorCode::InvalidResponse,
    };
    let message = match code {
        AiErrorCode::InsufficientBalance => "The AI account has insufficient balance",
        AiErrorCode::AuthenticationFailed => "AI provider authentication failed",
        AiErrorCode::RateLimited => "The AI provider rate limit was reached",
        AiErrorCode::ServiceUnavailable => "The AI service is unavailable",
        _ => "The AI provider rejected the request",
    };
    AiError::new(code, message)
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use async_trait::async_trait;

    use super::{DeepSeekProvider, HttpRequest, HttpResponse, HttpTransport, DEEPSEEK_CONFIG};
    use crate::ai::provider::AiProvider;
    use crate::ai::types::{AiCapability, AiError, AiErrorCode, AiRequest, AiResponseFormat};

    struct FakeTransport {
        response: HttpResponse,
        captured: Mutex<Option<HttpRequest>>,
    }

    struct TimeoutTransport;

    #[async_trait]
    impl HttpTransport for TimeoutTransport {
        async fn post_json(&self, _request: HttpRequest) -> Result<HttpResponse, AiError> {
            Err(AiError::new(
                AiErrorCode::Timeout,
                "The AI request timed out",
            ))
        }
    }

    #[async_trait]
    impl HttpTransport for FakeTransport {
        async fn post_json(&self, request: HttpRequest) -> Result<HttpResponse, AiError> {
            *self.captured.lock().unwrap() = Some(request);
            Ok(self.response.clone())
        }
    }

    fn request() -> AiRequest {
        AiRequest {
            capability: AiCapability::FilenameGeneration,
            system_prompt: "Return a filename".into(),
            user_content: "fn main() {}".into(),
            response_format: AiResponseFormat::JsonObject,
            max_output_tokens: 64,
        }
    }

    fn complete(
        status: u16,
        body: &str,
    ) -> (
        Result<crate::ai::types::AiResponse, AiError>,
        Arc<FakeTransport>,
    ) {
        let transport = Arc::new(FakeTransport {
            response: HttpResponse {
                status,
                body: body.into(),
            },
            captured: Mutex::new(None),
        });
        let provider = DeepSeekProvider::with_transport(transport.clone());
        let result = tauri::async_runtime::block_on(provider.complete(
            DEEPSEEK_CONFIG.model_id,
            &request(),
            "secret",
        ));
        (result, transport)
    }

    fn assert_error_is_redacted(error: &AiError) {
        let serialized = serde_json::to_string(error).unwrap();
        for forbidden in [
            "sentinel-account-service-api-key-diagnostic",
            "Authorization",
            "Bearer ",
            "request-body-marker",
            "raw-response-marker",
        ] {
            assert!(
                !serialized.contains(forbidden),
                "public error leaked forbidden diagnostic: {forbidden}"
            );
        }
    }

    #[test]
    fn maps_a_generic_request_and_parses_a_successful_response() {
        let (response, transport) = complete(
            200,
            r#"{"choices":[{"message":{"content":"{\"filename\":\"main\"}"}}],"usage":{"prompt_tokens":12,"completion_tokens":5}}"#,
        );

        let response = response.unwrap();
        assert_eq!(response.content, r#"{"filename":"main"}"#);
        assert_eq!(response.provider_id, "deepseek");
        assert_eq!(response.model_id, "deepseek-v4-flash");
        assert_eq!(response.usage.unwrap().input_tokens, Some(12));

        let captured = transport.captured.lock().unwrap();
        let captured = captured.as_ref().unwrap();
        assert_eq!(captured.url, "https://api.deepseek.com/chat/completions");
        assert_eq!(captured.bearer_token, "secret");
        assert_eq!(captured.json["stream"], false);
        assert_eq!(captured.json["response_format"]["type"], "json_object");
        assert_eq!(captured.json["max_tokens"], 64);
    }

    #[test]
    fn maps_authentication_failure_without_leaking_the_body() {
        let (result, _) = complete(
            401,
            r#"{"error":{"message":"raw-response-marker sentinel-account-service-api-key-diagnostic Authorization: Bearer request-body-marker"}}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::AuthenticationFailed);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn maps_rate_limiting() {
        let (result, _) = complete(
            429,
            r#"{"error":{"message":"raw-response-marker sentinel-account-service-api-key-diagnostic"}}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::RateLimited);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn maps_insufficient_balance_provider_errors() {
        let (result, _) = complete(
            402,
            r#"{"error":{"code":"insufficient_balance","message":"raw-response-marker sentinel-account-service-api-key-diagnostic"}}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::InsufficientBalance);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn rejects_empty_content() {
        let (result, _) = complete(200, r#"{"choices":[{"message":{"content":"  "}}]}"#);
        assert_eq!(result.unwrap_err().code, AiErrorCode::InvalidResponse);
    }

    #[test]
    fn rejects_malformed_json() {
        let (result, _) = complete(
            200,
            "raw-response-marker sentinel-account-service-api-key-diagnostic not-json",
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidResponse);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn maps_timeout_without_leaking_request_credentials_or_content() {
        let provider = DeepSeekProvider::with_transport(Arc::new(TimeoutTransport));
        let error = tauri::async_runtime::block_on(provider.complete(
            DEEPSEEK_CONFIG.model_id,
            &AiRequest {
                user_content: "request-body-marker".into(),
                ..request()
            },
            "sentinel-account-service-api-key-diagnostic",
        ))
        .unwrap_err();

        assert_eq!(error.code, AiErrorCode::Timeout);
        assert_error_is_redacted(&error);
    }
}
