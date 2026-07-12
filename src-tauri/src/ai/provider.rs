use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;

use super::types::{AiError, AiErrorCode, AiRequest, AiResponse};

#[async_trait]
pub(crate) trait AiProvider: Send + Sync {
    async fn complete(&self, request: &AiRequest, api_key: &str) -> Result<AiResponse, AiError>;
}

pub(crate) struct AiService {
    providers: HashMap<String, Arc<dyn AiProvider + Send + Sync>>,
}

impl AiService {
    pub(crate) fn builder() -> AiServiceBuilder {
        AiServiceBuilder::default()
    }

    pub(crate) async fn complete_with_key(
        &self,
        provider_id: &str,
        request: &AiRequest,
        api_key: &str,
    ) -> Result<AiResponse, AiError> {
        let provider = self.providers.get(provider_id).ok_or_else(|| {
            AiError::new(
                AiErrorCode::ProviderNotFound,
                format!("AI provider '{provider_id}' is not registered"),
            )
        })?;
        provider.complete(request, api_key).await
    }

    pub(crate) fn ensure_provider(&self, provider_id: &str) -> Result<(), AiError> {
        if self.providers.contains_key(provider_id) {
            Ok(())
        } else {
            Err(AiError::new(
                AiErrorCode::ProviderNotFound,
                format!("AI provider '{provider_id}' is not registered"),
            ))
        }
    }

    pub(crate) fn provider_ids(&self) -> impl Iterator<Item = &str> {
        self.providers.keys().map(String::as_str)
    }
}

#[derive(Default)]
pub(crate) struct AiServiceBuilder {
    providers: HashMap<String, Arc<dyn AiProvider + Send + Sync>>,
}

impl AiServiceBuilder {
    pub(crate) fn register<P>(mut self, provider_id: impl Into<String>, provider: Arc<P>) -> Self
    where
        P: AiProvider + Send + Sync + 'static,
    {
        self.providers.insert(provider_id.into(), provider);
        self
    }

    pub(crate) fn build(self) -> AiService {
        AiService {
            providers: self.providers,
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use async_trait::async_trait;

    use super::{AiProvider, AiService};
    use crate::ai::types::{
        AiCapability, AiError, AiErrorCode, AiRequest, AiResponse, AiResponseFormat,
    };

    struct FakeProvider {
        captured_capability: Mutex<Option<AiCapability>>,
    }

    #[async_trait]
    impl AiProvider for FakeProvider {
        async fn complete(
            &self,
            request: &AiRequest,
            _api_key: &str,
        ) -> Result<AiResponse, AiError> {
            *self.captured_capability.lock().unwrap() = Some(request.capability.clone());
            Ok(AiResponse {
                content: "fixture".into(),
                provider_id: "fake".into(),
                model_id: "fake-model".into(),
                usage: None,
            })
        }
    }

    fn request() -> AiRequest {
        AiRequest {
            capability: AiCapability::FilenameGeneration,
            system_prompt: "system".into(),
            user_content: "content".into(),
            response_format: AiResponseFormat::JsonObject,
            max_output_tokens: 64,
        }
    }

    #[test]
    fn routes_to_the_requested_provider_and_preserves_capability() {
        let provider = Arc::new(FakeProvider {
            captured_capability: Mutex::new(None),
        });
        let service = AiService::builder()
            .register("fake", provider.clone())
            .build();

        let response =
            tauri::async_runtime::block_on(service.complete_with_key("fake", &request(), "secret"))
                .unwrap();

        assert_eq!(response.provider_id, "fake");
        assert_eq!(
            *provider.captured_capability.lock().unwrap(),
            Some(AiCapability::FilenameGeneration)
        );
    }

    #[test]
    fn rejects_an_unknown_provider() {
        let error = tauri::async_runtime::block_on(AiService::builder().build().complete_with_key(
            "missing",
            &request(),
            "secret",
        ))
        .unwrap_err();

        assert_eq!(error.code, AiErrorCode::ProviderNotFound);
    }
}
