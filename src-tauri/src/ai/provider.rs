use std::collections::HashMap;
use std::sync::Arc;

use async_trait::async_trait;

use super::types::{AiError, AiErrorCode, AiProviderDescriptor, AiRequest, AiResponse};

#[async_trait]
pub(crate) trait AiProvider: Send + Sync {
    fn descriptor(&self) -> &AiProviderDescriptor;

    async fn complete(
        &self,
        model_id: &str,
        request: &AiRequest,
        api_key: &str,
    ) -> Result<AiResponse, AiError>;
}

pub(crate) struct AiService {
    providers: HashMap<String, Arc<dyn AiProvider + Send + Sync>>,
    provider_order: Vec<String>,
}

impl AiService {
    pub(crate) fn builder() -> AiServiceBuilder {
        AiServiceBuilder::default()
    }

    pub(crate) async fn complete_with_key(
        &self,
        provider_id: &str,
        model_id: &str,
        request: &AiRequest,
        api_key: &str,
    ) -> Result<AiResponse, AiError> {
        self.ensure_model(provider_id, model_id)?;
        let provider = self.providers.get(provider_id).ok_or_else(|| {
            AiError::new(
                AiErrorCode::ProviderNotFound,
                format!("AI provider '{provider_id}' is not registered"),
            )
        })?;
        provider.complete(model_id, request, api_key).await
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
        self.provider_order.iter().map(String::as_str)
    }

    pub(crate) fn catalog(&self) -> Vec<AiProviderDescriptor> {
        self.provider_order
            .iter()
            .filter_map(|provider_id| self.providers.get(provider_id))
            .map(|provider| provider.descriptor().clone())
            .collect()
    }

    pub(crate) fn ensure_model(&self, provider_id: &str, model_id: &str) -> Result<(), AiError> {
        self.ensure_provider(provider_id)?;
        let provider = self
            .providers
            .get(provider_id)
            .expect("ensured provider must be registered");
        provider
            .descriptor()
            .models
            .iter()
            .any(|model| model.id == model_id)
            .then_some(())
            .ok_or_else(|| AiError::new(AiErrorCode::ModelNotFound, "AI model is not available"))
    }
}

#[derive(Default)]
pub(crate) struct AiServiceBuilder {
    providers: Vec<Arc<dyn AiProvider + Send + Sync>>,
}

impl AiServiceBuilder {
    pub(crate) fn register<P>(mut self, provider: Arc<P>) -> Self
    where
        P: AiProvider + Send + Sync + 'static,
    {
        self.providers.push(provider);
        self
    }

    pub(crate) fn build(self) -> Result<AiService, AiError> {
        let mut providers = HashMap::with_capacity(self.providers.len());
        let mut provider_order = Vec::with_capacity(self.providers.len());
        for provider in self.providers {
            let provider_id = provider.descriptor().id.clone();
            if providers.contains_key(&provider_id) {
                return Err(AiError::new(
                    AiErrorCode::InvalidResponse,
                    format!("AI provider '{provider_id}' is registered more than once"),
                ));
            }
            provider_order.push(provider_id.clone());
            providers.insert(provider_id, provider);
        }
        Ok(AiService {
            providers,
            provider_order,
        })
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Arc, Mutex};

    use async_trait::async_trait;

    use super::{AiProvider, AiService};
    use crate::ai::types::{
        AiCapability, AiError, AiErrorCode, AiModelDescriptor, AiProviderDescriptor, AiRequest,
        AiResponse, AiResponseFormat,
    };

    struct FakeProvider {
        descriptor: AiProviderDescriptor,
        captured_capability: Mutex<Option<AiCapability>>,
        captured_model_id: Mutex<Option<String>>,
        calls: AtomicUsize,
    }

    impl FakeProvider {
        fn new(id: &str, default_model_id: &str, model_ids: &[&str]) -> Self {
            Self {
                descriptor: AiProviderDescriptor {
                    id: id.into(),
                    name: format!("{id} provider"),
                    default_model_id: default_model_id.into(),
                    models: model_ids
                        .iter()
                        .map(|model_id| AiModelDescriptor {
                            id: (*model_id).into(),
                            name: format!("{model_id} model"),
                        })
                        .collect(),
                },
                captured_capability: Mutex::new(None),
                captured_model_id: Mutex::new(None),
                calls: AtomicUsize::new(0),
            }
        }
    }

    #[async_trait]
    impl AiProvider for FakeProvider {
        fn descriptor(&self) -> &AiProviderDescriptor {
            &self.descriptor
        }

        async fn complete(
            &self,
            model_id: &str,
            request: &AiRequest,
            _api_key: &str,
        ) -> Result<AiResponse, AiError> {
            self.calls.fetch_add(1, Ordering::SeqCst);
            *self.captured_model_id.lock().unwrap() = Some(model_id.into());
            *self.captured_capability.lock().unwrap() = Some(request.capability.clone());
            Ok(AiResponse {
                content: "fixture".into(),
                provider_id: "fake".into(),
                model_id: model_id.into(),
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
    fn exposes_a_deterministic_catalog_and_validates_exact_model_ids() {
        let fake = Arc::new(FakeProvider::new(
            "fake",
            "fake-fast",
            &["fake-fast", "fake-pro"],
        ));
        let another = Arc::new(FakeProvider::new(
            "another",
            "another-fast",
            &["another-fast"],
        ));
        let service = AiService::builder()
            .register(fake)
            .register(another)
            .build()
            .unwrap();

        let catalog = service.catalog();
        assert_eq!(catalog[0].id, "fake");
        assert_eq!(catalog[0].default_model_id, "fake-fast");
        assert_eq!(catalog[1].id, "another");
        assert!(service.ensure_model("fake", "fake-pro").is_ok());
        assert_eq!(
            service
                .ensure_model("fake", "deepseek-v4-pro")
                .unwrap_err()
                .code,
            AiErrorCode::ModelNotFound,
        );
    }

    #[test]
    fn routes_the_selected_model_and_rejects_invalid_models_before_provider_access() {
        let provider = Arc::new(FakeProvider::new(
            "fake",
            "fake-fast",
            &["fake-fast", "fake-pro"],
        ));
        let service = AiService::builder()
            .register(provider.clone())
            .build()
            .unwrap();

        let response = tauri::async_runtime::block_on(service.complete_with_key(
            "fake",
            "fake-pro",
            &request(),
            "secret",
        ))
        .unwrap();

        assert_eq!(response.provider_id, "fake");
        assert_eq!(response.model_id, "fake-pro");
        assert_eq!(
            *provider.captured_capability.lock().unwrap(),
            Some(AiCapability::FilenameGeneration)
        );
        assert_eq!(
            provider.captured_model_id.lock().unwrap().as_deref(),
            Some("fake-pro")
        );

        let error = tauri::async_runtime::block_on(service.complete_with_key(
            "fake",
            "deepseek-v4-pro",
            &request(),
            "secret",
        ))
        .unwrap_err();
        assert_eq!(error.code, AiErrorCode::ModelNotFound);
        assert_eq!(provider.calls.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn rejects_an_unknown_provider() {
        let service = AiService::builder().build().unwrap();
        let error = tauri::async_runtime::block_on(service.complete_with_key(
            "missing",
            "missing-model",
            &request(),
            "secret",
        ))
        .unwrap_err();

        assert_eq!(error.code, AiErrorCode::ProviderNotFound);
    }

    #[test]
    fn rejects_duplicate_provider_descriptor_ids() {
        let error = AiService::builder()
            .register(Arc::new(FakeProvider::new(
                "fake",
                "fake-fast",
                &["fake-fast"],
            )))
            .register(Arc::new(FakeProvider::new(
                "fake",
                "fake-pro",
                &["fake-pro"],
            )))
            .build()
            .err()
            .expect("duplicate provider IDs must fail the build");

        assert_eq!(error.code, AiErrorCode::InvalidResponse);
    }
}
