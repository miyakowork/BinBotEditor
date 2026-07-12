mod deepseek;
mod provider;
pub(crate) mod secrets;
mod types;

pub(crate) use provider::AiService;
pub(crate) use secrets::AiState;

pub(crate) fn build_ai_service() -> Result<AiService, types::AiError> {
    let deepseek = std::sync::Arc::new(deepseek::DeepSeekProvider::new()?);
    Ok(AiService::builder()
        .register(deepseek::DEEPSEEK_PROVIDER_ID, deepseek)
        .build())
}

#[cfg(test)]
mod secret_tests {
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    use async_trait::async_trait;

    use super::provider::{AiProvider, AiService};
    use super::secrets::{AiState, SecretStore};
    use super::types::{
        AiCapability, AiError, AiErrorCode, AiRequest, AiResponse, AiResponseFormat,
    };

    #[derive(Default)]
    struct FakeSecretStore {
        secrets: Mutex<HashMap<String, String>>,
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
            self.secrets
                .lock()
                .unwrap()
                .get(provider_id)
                .cloned()
                .ok_or_else(|| AiError::new(AiErrorCode::NotConfigured, "not configured"))
        }
    }

    struct CapturingProvider {
        api_key: Mutex<Option<String>>,
        calls: std::sync::atomic::AtomicUsize,
    }

    #[async_trait]
    impl AiProvider for CapturingProvider {
        async fn complete(
            &self,
            _request: &AiRequest,
            api_key: &str,
        ) -> Result<AiResponse, AiError> {
            self.calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            *self.api_key.lock().unwrap() = Some(api_key.to_owned());
            Ok(AiResponse {
                content: "ok".into(),
                provider_id: "deepseek".into(),
                model_id: "fake".into(),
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
        let provider = Arc::new(CapturingProvider {
            api_key: Mutex::new(None),
            calls: std::sync::atomic::AtomicUsize::new(0),
        });
        let service = AiService::builder()
            .register("deepseek", provider.clone())
            .build();
        let state = AiState::new(service, store);

        tauri::async_runtime::block_on(state.complete("deepseek", &request())).unwrap();

        assert_eq!(
            provider.api_key.lock().unwrap().as_deref(),
            Some("stored-fixture")
        );
    }

    #[test]
    fn rejects_oversized_public_requests_before_provider_access() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "stored-fixture").unwrap();
        let provider = Arc::new(CapturingProvider {
            api_key: Mutex::new(None),
            calls: std::sync::atomic::AtomicUsize::new(0),
        });
        let service = AiService::builder().register("deepseek", provider.clone()).build();
        let state = AiState::new(service, store);
        let mut oversized = request();
        oversized.user_content = "界".repeat(16_385);

        let error = tauri::async_runtime::block_on(state.complete("deepseek", &oversized)).unwrap_err();
        assert_eq!(error.code, AiErrorCode::InvalidResponse);
        assert_eq!(provider.calls.load(std::sync::atomic::Ordering::SeqCst), 0);
    }

    #[test]
    fn rejects_prompt_and_token_bounds_before_provider_access() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "stored-fixture").unwrap();
        let provider = Arc::new(CapturingProvider {
            api_key: Mutex::new(None),
            calls: std::sync::atomic::AtomicUsize::new(0),
        });
        let service = AiService::builder().register("deepseek", provider.clone()).build();
        let state = AiState::new(service, store);
        for invalid in [
            AiRequest { system_prompt: "s".repeat(4_097), ..request() },
            AiRequest { max_output_tokens: 129, ..request() },
            AiRequest { max_output_tokens: 0, ..request() },
        ] {
            assert_eq!(tauri::async_runtime::block_on(state.complete("deepseek", &invalid)).unwrap_err().code, AiErrorCode::InvalidResponse);
        }
        assert_eq!(provider.calls.load(std::sync::atomic::Ordering::SeqCst), 0);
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
