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

pub(crate) const QWEN_PROVIDER_ID: &str = "qwen";
pub(crate) const QWEN_CHAT_COMPLETIONS_URL: &str =
    "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const QWEN_TIMEOUT: Duration = Duration::from_secs(15);

pub(crate) struct QwenProvider {
    transport: Arc<dyn HttpTransport + Send + Sync>,
    descriptor: AiProviderDescriptor,
}

impl QwenProvider {
    pub(crate) fn new() -> Result<Self, AiError> {
        Ok(Self {
            transport: Arc::new(ReqwestTransport::new(QWEN_TIMEOUT)?),
            descriptor: descriptor(),
        })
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
        id: QWEN_PROVIDER_ID.into(),
        name: "Qwen".into(),
        default_model_id: "qwen3.6-flash".into(),
        models: vec![
            AiModelDescriptor {
                id: "qwen3.6-flash".into(),
                name: "Qwen 3.6 Flash".into(),
            },
            AiModelDescriptor {
                id: "qwen3.7-plus".into(),
                name: "Qwen 3.7 Plus".into(),
            },
            AiModelDescriptor {
                id: "qwen3.7-max".into(),
                name: "Qwen 3.7 Max".into(),
            },
        ],
    }
}

#[derive(Deserialize)]
struct QwenResponse {
    choices: Vec<QwenChoice>,
    usage: Option<QwenUsage>,
}

#[derive(Deserialize)]
struct QwenChoice {
    message: QwenMessage,
}

#[derive(Deserialize)]
struct QwenMessage {
    content: String,
}

#[derive(Deserialize)]
struct QwenUsage {
    prompt_tokens: Option<u32>,
    completion_tokens: Option<u32>,
}

#[derive(Deserialize)]
struct QwenErrorEnvelope {
    error: Option<QwenErrorBody>,
    code: Option<String>,
}

#[derive(Deserialize)]
struct QwenErrorBody {
    code: Option<String>,
}

#[async_trait]
impl AiProvider for QwenProvider {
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
                url: QWEN_CHAT_COMPLETIONS_URL.into(),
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

        let parsed: QwenResponse = serde_json::from_str(&response.body).map_err(|_| {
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
            provider_id: QWEN_PROVIDER_ID.into(),
            model_id: model_id.into(),
            usage: parsed.usage.map(|usage| AiUsage {
                input_tokens: usage.prompt_tokens,
                output_tokens: usage.completion_tokens,
            }),
        })
    }
}

fn map_provider_error(status: u16, body: &str) -> AiError {
    let provider_code = serde_json::from_str::<QwenErrorEnvelope>(body)
        .ok()
        .and_then(|envelope| {
            envelope
                .error
                .and_then(|error| error.code)
                .or(envelope.code)
        });
    let normalized_code = provider_code.as_deref().map(str::to_ascii_lowercase);
    let code = match (status, normalized_code.as_deref()) {
        (_, Some("arrearage" | "insufficientbalance" | "insufficient_balance")) | (402, _) => {
            AiErrorCode::InsufficientBalance
        }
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

    use super::{QwenProvider, QWEN_CHAT_COMPLETIONS_URL};
    use crate::ai::http::{HttpRequest, HttpResponse, HttpTransport};
    use crate::ai::provider::AiProvider;
    use crate::ai::types::{AiCapability, AiError, AiErrorCode, AiRequest, AiResponseFormat};

    struct FakeTransport {
        response: HttpResponse,
        captured: Mutex<Option<HttpRequest>>,
    }

    struct TimeoutTransport;

    #[async_trait]
    impl HttpTransport for FakeTransport {
        async fn post_json(&self, request: HttpRequest) -> Result<HttpResponse, AiError> {
            *self.captured.lock().unwrap() = Some(request);
            Ok(self.response.clone())
        }
    }

    #[async_trait]
    impl HttpTransport for TimeoutTransport {
        async fn post_json(&self, _request: HttpRequest) -> Result<HttpResponse, AiError> {
            Err(AiError::new(
                AiErrorCode::Timeout,
                "The AI request timed out",
            ))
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
        model_id: &str,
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
        let provider = QwenProvider::with_transport(transport.clone());
        let result = tauri::async_runtime::block_on(provider.complete(
            model_id,
            &request(),
            "sentinel-account-service-api-key-diagnostic",
        ));
        (result, transport)
    }

    fn assert_error_is_redacted(error: &AiError) {
        for forbidden in [
            "sentinel-account-service-api-key-diagnostic",
            "Authorization",
            "Bearer ",
            "request-body-marker",
            "raw-response-marker",
            "sentinel-provider-content",
        ] {
            assert!(
                !error.message.contains(forbidden),
                "public error leaked forbidden diagnostic: {forbidden}"
            );
        }
    }

    #[test]
    fn exposes_and_maps_all_qwen_models_to_the_fixed_beijing_endpoint() {
        let provider = QwenProvider::with_transport(Arc::new(FakeTransport {
            response: HttpResponse {
                status: 200,
                body: String::new(),
            },
            captured: Mutex::new(None),
        }));
        let descriptor = provider.descriptor();
        assert_eq!(descriptor.default_model_id, "qwen3.6-flash");
        assert_eq!(
            descriptor
                .models
                .iter()
                .map(|model| model.id.as_str())
                .collect::<Vec<_>>(),
            ["qwen3.6-flash", "qwen3.7-plus", "qwen3.7-max"]
        );

        for model_id in ["qwen3.6-flash", "qwen3.7-plus", "qwen3.7-max"] {
            let (response, transport) = complete(
                model_id,
                200,
                r#"{"choices":[{"message":{"content":"{\"filename\":\"main\"}"}}],"usage":{"prompt_tokens":9,"completion_tokens":4}}"#,
            );
            assert_eq!(response.unwrap().model_id, model_id);
            let captured = transport.captured.lock().unwrap();
            let captured = captured.as_ref().unwrap();
            assert_eq!(captured.url, QWEN_CHAT_COMPLETIONS_URL);
            assert_eq!(
                captured.bearer_token,
                "sentinel-account-service-api-key-diagnostic"
            );
            assert_eq!(captured.json["model"], model_id);
            assert_eq!(captured.json["response_format"]["type"], "json_object");
            assert_eq!(captured.json["max_tokens"], 64);
            assert_eq!(captured.json["stream"], false);
        }
    }

    #[test]
    fn maps_authentication_failure_without_leaking_provider_data() {
        let (result, _) = complete(
            "qwen3.6-flash",
            401,
            r#"{"error":{"code":"InvalidApiKey","message":"raw-response-marker sentinel-provider-content Authorization: Bearer sentinel-account-service-api-key-diagnostic request-body-marker"}}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::AuthenticationFailed);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn maps_rate_limiting_without_leaking_provider_data() {
        let (result, _) = complete(
            "qwen3.6-flash",
            429,
            r#"{"error":{"code":"Throttling","message":"raw-response-marker sentinel-provider-content"}}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::RateLimited);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn maps_insufficient_balance_without_leaking_provider_data() {
        let (result, _) = complete(
            "qwen3.6-flash",
            400,
            r#"{"error":{"code":"Arrearage","message":"raw-response-marker sentinel-provider-content"}}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::InsufficientBalance);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn maps_timeout_without_leaking_request_credentials_or_content() {
        let provider = QwenProvider::with_transport(Arc::new(TimeoutTransport));
        let error = tauri::async_runtime::block_on(provider.complete(
            "qwen3.6-flash",
            &AiRequest {
                user_content: "request-body-marker sentinel-provider-content".into(),
                ..request()
            },
            "sentinel-account-service-api-key-diagnostic",
        ))
        .unwrap_err();

        assert_eq!(error.code, AiErrorCode::Timeout);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn rejects_empty_content_without_leaking_it() {
        let (result, _) = complete(
            "qwen3.6-flash",
            200,
            r#"{"choices":[{"message":{"content":"   "}}],"diagnostic":"sentinel-provider-content"}"#,
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidResponse);
        assert_error_is_redacted(&error);
    }

    #[test]
    fn rejects_malformed_json_without_leaking_it() {
        let (result, _) = complete(
            "qwen3.6-flash",
            200,
            "raw-response-marker sentinel-provider-content not-json",
        );
        let error = result.unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidResponse);
        assert_error_is_redacted(&error);
    }
}
