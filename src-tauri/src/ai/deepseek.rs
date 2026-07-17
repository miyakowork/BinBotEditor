use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use serde::Deserialize;
use serde_json::json;

use super::http::{HttpRequest, HttpTransport, ReqwestTransport};
use super::provider::AiProvider;
use super::types::{
    AiError, AiErrorCode, AiModelDescriptor, AiProviderDescriptor, AiRequest, AiResponse,
    AiResponseFormat, AiUsage,
};

pub(crate) const DEEPSEEK_PROVIDER_ID: &str = "deepseek";
const DEEPSEEK_CONFIG: DeepSeekConfig = DeepSeekConfig {
    base_url: "https://api.deepseek.com",
    timeout: Duration::from_secs(15),
};

struct DeepSeekConfig {
    base_url: &'static str,
    timeout: Duration,
}

pub(crate) struct DeepSeekProvider {
    transport: Arc<dyn HttpTransport + Send + Sync>,
    descriptor: AiProviderDescriptor,
}

impl DeepSeekProvider {
    pub(crate) fn new() -> Self {
        Self {
            transport: Arc::new(ReqwestTransport::new(DEEPSEEK_CONFIG.timeout)),
            descriptor: descriptor(),
        }
    }

    #[cfg(test)]
    pub(super) fn with_transport<T>(transport: Arc<T>) -> Self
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
        id: DEEPSEEK_PROVIDER_ID.into(),
        name: "DeepSeek".into(),
        default_model_id: "deepseek-v4-flash".into(),
        models: vec![
            AiModelDescriptor {
                id: "deepseek-v4-flash".into(),
                name: "DeepSeek V4 Flash".into(),
            },
            AiModelDescriptor {
                id: "deepseek-v4-pro".into(),
                name: "DeepSeek V4 Pro".into(),
            },
        ],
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
    content: Option<String>,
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
                    "thinking": { "type": "disabled" },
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
            .and_then(|choice| choice.message.content)
            .filter(|content| !content.trim().is_empty())
            .ok_or_else(|| {
                AiError::new(
                    AiErrorCode::InvalidResponse,
                    "The AI service returned an empty response",
                )
            })?;

        Ok(AiResponse {
            content,
            provider_id: DEEPSEEK_PROVIDER_ID.into(),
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

    use super::DeepSeekProvider;
    use crate::ai::http::{HttpRequest, HttpResponse, HttpTransport};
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
            "deepseek-v4-flash",
            &request(),
            "secret",
        ));
        (result, transport)
    }

    fn complete_model(
        model_id: &str,
    ) -> (
        Result<crate::ai::types::AiResponse, AiError>,
        Arc<FakeTransport>,
    ) {
        let transport = Arc::new(FakeTransport {
            response: HttpResponse {
                status: 200,
                body: r#"{"choices":[{"message":{"content":"{\"filename\":\"main\"}"}}]}"#.into(),
            },
            captured: Mutex::new(None),
        });
        let provider = DeepSeekProvider::with_transport(transport.clone());
        let result =
            tauri::async_runtime::block_on(provider.complete(model_id, &request(), "secret"));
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
        assert_eq!(captured.json["thinking"]["type"], "disabled");
        assert_eq!(captured.json["response_format"]["type"], "json_object");
        assert_eq!(captured.json["max_tokens"], 64);
    }

    #[test]
    fn exposes_and_maps_both_deepseek_models() {
        let provider = DeepSeekProvider::with_transport(Arc::new(FakeTransport {
            response: HttpResponse {
                status: 200,
                body: String::new(),
            },
            captured: Mutex::new(None),
        }));
        let descriptor = provider.descriptor();
        assert_eq!(descriptor.default_model_id, "deepseek-v4-flash");
        assert_eq!(
            descriptor
                .models
                .iter()
                .map(|model| model.id.as_str())
                .collect::<Vec<_>>(),
            ["deepseek-v4-flash", "deepseek-v4-pro"]
        );

        for model_id in ["deepseek-v4-flash", "deepseek-v4-pro"] {
            let (response, transport) = complete_model(model_id);
            assert_eq!(response.unwrap().model_id, model_id);
            assert_eq!(
                transport.captured.lock().unwrap().as_ref().unwrap().json["model"],
                model_id
            );
        }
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
    fn rejects_null_content_as_an_empty_response() {
        let (result, _) = complete(
            200,
            r#"{"choices":[{"message":{"content":null,"reasoning_content":"hidden"}}]}"#,
        );
        let error = result.unwrap_err();

        assert_eq!(error.code, AiErrorCode::InvalidResponse);
        assert_eq!(error.message, "The AI service returned an empty response");
        assert_error_is_redacted(&error);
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
            "deepseek-v4-flash",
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
