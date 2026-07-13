mod deepseek;
mod http;
mod provider;
mod qwen;
pub(crate) mod secrets;
mod types;

pub(crate) use provider::AiService;
pub(crate) use secrets::AiState;

pub(crate) fn build_ai_service() -> Result<AiService, types::AiError> {
    let deepseek = std::sync::Arc::new(deepseek::DeepSeekProvider::new()?);
    let qwen = std::sync::Arc::new(qwen::QwenProvider::new()?);
    AiService::builder()
        .register(deepseek)
        .register(qwen)
        .build()
}

#[cfg(test)]
mod catalog_tests {
    use super::build_ai_service;

    #[test]
    fn registers_the_complete_provider_and_model_catalog_in_order() {
        let catalog = build_ai_service().unwrap().catalog();
        assert_eq!(
            catalog
                .iter()
                .map(|provider| provider.id.as_str())
                .collect::<Vec<_>>(),
            ["deepseek", "qwen"]
        );
        assert_eq!(catalog[0].default_model_id, "deepseek-v4-flash");
        assert_eq!(catalog[1].default_model_id, "qwen3.6-flash");
        assert_eq!(
            catalog
                .iter()
                .flat_map(|provider| provider.models.iter())
                .map(|model| model.id.as_str())
                .collect::<Vec<_>>(),
            [
                "deepseek-v4-flash",
                "deepseek-v4-pro",
                "qwen3.6-flash",
                "qwen3.7-plus",
                "qwen3.7-max",
            ]
        );
    }
}

#[cfg(test)]
mod secret_tests {
    use std::collections::HashMap;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Arc, Mutex};

    use async_trait::async_trait;

    use super::provider::{AiProvider, AiService};
    use super::secrets::{AiState, SecretStore};
    use super::types::{
        AiCapability, AiError, AiErrorCode, AiModelDescriptor, AiProviderDescriptor, AiRequest,
        AiResponse, AiResponseFormat,
    };

    #[derive(Default)]
    struct FakeSecretStore {
        secrets: Mutex<HashMap<String, String>>,
        get_calls: AtomicUsize,
    }

    impl SecretStore for FakeSecretStore {
        fn set(&self, provider_id: &str, api_key: &str) -> Result<(), AiError> {
            self.secrets
                .lock()
                .unwrap()
                .insert(provider_id.to_owned(), api_key.to_owned());
            Ok(())
        }

        fn delete(&self, provider_id: &str) -> Result<(), AiError> {
            self.secrets.lock().unwrap().remove(provider_id);
            Ok(())
        }

        fn is_configured(&self, provider_id: &str) -> Result<bool, AiError> {
            Ok(self.secrets.lock().unwrap().contains_key(provider_id))
        }

        fn get_for_provider(&self, provider_id: &str) -> Result<String, AiError> {
            self.get_calls.fetch_add(1, Ordering::SeqCst);
            self.secrets
                .lock()
                .unwrap()
                .get(provider_id)
                .cloned()
                .ok_or_else(|| AiError::new(AiErrorCode::NotConfigured, "not configured"))
        }
    }

    struct CapturingProvider {
        descriptor: AiProviderDescriptor,
        api_key: Mutex<Option<String>>,
        calls: AtomicUsize,
    }

    impl CapturingProvider {
        fn new(id: &str, name: &str, model_id: &str, model_name: &str) -> Self {
            Self {
                descriptor: AiProviderDescriptor {
                    id: id.into(),
                    name: name.into(),
                    default_model_id: model_id.into(),
                    models: vec![AiModelDescriptor {
                        id: model_id.into(),
                        name: model_name.into(),
                    }],
                },
                api_key: Mutex::new(None),
                calls: AtomicUsize::new(0),
            }
        }

        fn deepseek() -> Self {
            Self::new(
                "deepseek",
                "DeepSeek",
                "deepseek-v4-flash",
                "DeepSeek V4 Flash",
            )
        }

        fn qwen() -> Self {
            Self::new("qwen", "Qwen", "qwen3.6-flash", "Qwen 3.6 Flash")
        }
    }

    #[async_trait]
    impl AiProvider for CapturingProvider {
        fn descriptor(&self) -> &AiProviderDescriptor {
            &self.descriptor
        }

        async fn complete(
            &self,
            model_id: &str,
            _request: &AiRequest,
            api_key: &str,
        ) -> Result<AiResponse, AiError> {
            self.calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            *self.api_key.lock().unwrap() = Some(api_key.to_owned());
            Ok(AiResponse {
                content: "ok".into(),
                provider_id: self.descriptor.id.clone(),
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
            max_output_tokens: 32,
        }
    }

    #[test]
    fn fake_store_isolates_providers_and_tracks_delete_status() {
        let store = FakeSecretStore::default();
        store.set("deepseek", "deepseek-fixture").unwrap();
        store.set("another", "another-fixture").unwrap();

        assert!(store.is_configured("deepseek").unwrap());
        assert_eq!(
            store.get_for_provider("deepseek").unwrap(),
            "deepseek-fixture"
        );
        assert_eq!(
            store.get_for_provider("another").unwrap(),
            "another-fixture"
        );

        store.delete("deepseek").unwrap();
        assert!(!store.is_configured("deepseek").unwrap());
        assert!(store.is_configured("another").unwrap());
    }

    #[test]
    fn completion_obtains_provider_secret_from_store() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "stored-fixture").unwrap();
        let provider = Arc::new(CapturingProvider::deepseek());
        let service = AiService::builder()
            .register(provider.clone())
            .build()
            .unwrap();
        let state = AiState::new(service, store);

        tauri::async_runtime::block_on(state.complete("deepseek", "deepseek-v4-flash", &request()))
            .unwrap();

        assert_eq!(
            provider.api_key.lock().unwrap().as_deref(),
            Some("stored-fixture")
        );
    }

    #[test]
    fn rejects_oversized_public_requests_before_provider_access() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "stored-fixture").unwrap();
        let provider = Arc::new(CapturingProvider::deepseek());
        let service = AiService::builder()
            .register(provider.clone())
            .build()
            .unwrap();
        let state = AiState::new(service, store);
        let mut oversized = request();
        oversized.user_content = "界".repeat(16_385);

        let error = tauri::async_runtime::block_on(state.complete(
            "deepseek",
            "deepseek-v4-flash",
            &oversized,
        ))
        .unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidResponse);
        assert_eq!(provider.calls.load(std::sync::atomic::Ordering::SeqCst), 0);
    }

    #[test]
    fn rejects_prompt_and_token_bounds_before_provider_access() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "stored-fixture").unwrap();
        let provider = Arc::new(CapturingProvider::deepseek());
        let service = AiService::builder()
            .register(provider.clone())
            .build()
            .unwrap();
        let state = AiState::new(service, store);
        for invalid in [
            AiRequest {
                system_prompt: "s".repeat(4_097),
                ..request()
            },
            AiRequest {
                max_output_tokens: 129,
                ..request()
            },
            AiRequest {
                max_output_tokens: 0,
                ..request()
            },
        ] {
            assert_eq!(
                tauri::async_runtime::block_on(state.complete(
                    "deepseek",
                    "deepseek-v4-flash",
                    &invalid
                ))
                .unwrap_err()
                .code,
                AiErrorCode::InvalidResponse
            );
        }
        assert_eq!(provider.calls.load(std::sync::atomic::Ordering::SeqCst), 0);
    }

    #[test]
    fn rejects_a_cross_provider_model_before_secret_lookup() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "stored-fixture").unwrap();
        let deepseek = Arc::new(CapturingProvider::deepseek());
        let qwen = Arc::new(CapturingProvider::qwen());
        let service = AiService::builder()
            .register(deepseek.clone())
            .register(qwen.clone())
            .build()
            .unwrap();
        assert!(service.ensure_model("qwen", "qwen3.6-flash").is_ok());
        let state = AiState::new(service, store.clone());

        let error =
            tauri::async_runtime::block_on(state.complete("deepseek", "qwen3.6-flash", &request()))
                .unwrap_err();

        assert_eq!(error.code, AiErrorCode::ModelNotFound);
        assert_eq!(store.get_calls.load(Ordering::SeqCst), 0);
        assert_eq!(deepseek.calls.load(Ordering::SeqCst), 0);
        assert_eq!(qwen.calls.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn public_ai_values_never_serialize_an_api_key_field() {
        let request_json = serde_json::to_value(request()).unwrap();
        let response_json = serde_json::to_value(AiResponse {
            content: "ok".into(),
            provider_id: "deepseek".into(),
            model_id: "fake".into(),
            usage: None,
        })
        .unwrap();
        let error_json =
            serde_json::to_value(AiError::new(AiErrorCode::NotConfigured, "not configured"))
                .unwrap();

        for value in [request_json, response_json, error_json] {
            assert!(value.get("api_key").is_none());
            assert!(value.get("apiKey").is_none());
        }
    }
}
