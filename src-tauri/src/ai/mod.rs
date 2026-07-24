mod deepseek;
mod http;
mod provider;
mod qwen;
pub(crate) mod secrets;
mod types;
mod vault;

pub(crate) use provider::AiService;
pub(crate) use secrets::AiState;

pub(crate) fn build_ai_service() -> Result<AiService, types::AiError> {
    let deepseek = std::sync::Arc::new(deepseek::DeepSeekProvider::new());
    let qwen = std::sync::Arc::new(qwen::QwenProvider::new());
    AiService::builder()
        .register(deepseek)
        .register(qwen)
        .build()
}

#[cfg(test)]
mod catalog_tests {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;
    use std::time::Duration;

    use super::build_ai_service;
    use super::deepseek::DeepSeekProvider;
    use super::http::{HttpClientFactory, ReqwestTransport};
    use super::provider::AiService;
    use super::qwen::QwenProvider;
    use super::types::{AiCapability, AiError, AiErrorCode, AiRequest, AiResponseFormat};

    struct FailingClientFactory {
        calls: AtomicUsize,
    }

    impl HttpClientFactory for FailingClientFactory {
        fn build(&self, _timeout: Duration) -> Result<reqwest::Client, AiError> {
            self.calls.fetch_add(1, Ordering::SeqCst);
            Err(AiError::new(
                AiErrorCode::InvalidResponse,
                "sentinel-client-builder-diagnostic",
            ))
        }
    }

    fn request() -> AiRequest {
        AiRequest {
            capability: AiCapability::FilenameGeneration,
            system_prompt: "system".into(),
            user_content: "request-body-marker".into(),
            response_format: AiResponseFormat::JsonObject,
            max_output_tokens: 32,
        }
    }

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

        let serialized = serde_json::to_string(&catalog).unwrap();
        assert!(!serialized.contains("sentinel-deepseek-api-key"));
        assert!(!serialized.contains("sentinel-qwen-api-key"));
        assert!(!serialized.contains("apiKey"));
        assert!(!serialized.contains("api_key"));
    }

    #[test]
    fn lazy_http_client_failure_does_not_block_service_or_catalog_construction() {
        fn assert_infallible_deepseek(_: DeepSeekProvider) {}
        fn assert_infallible_qwen(_: QwenProvider) {}
        assert_infallible_deepseek(DeepSeekProvider::new());
        assert_infallible_qwen(QwenProvider::new());

        let factory = Arc::new(FailingClientFactory {
            calls: AtomicUsize::new(0),
        });
        let deepseek = Arc::new(DeepSeekProvider::with_transport(Arc::new(
            ReqwestTransport::with_factory(Duration::from_secs(15), factory.clone()),
        )));
        let qwen = Arc::new(QwenProvider::with_transport(Arc::new(
            ReqwestTransport::with_factory(Duration::from_secs(15), factory.clone()),
        )));
        let service = AiService::builder()
            .register(deepseek)
            .register(qwen)
            .build()
            .unwrap();

        assert_eq!(factory.calls.load(Ordering::SeqCst), 0);
        assert_eq!(service.catalog().len(), 2);

        let error = tauri::async_runtime::block_on(service.complete_with_key(
            "deepseek",
            "deepseek-v4-flash",
            &request(),
            "sentinel-api-key",
        ))
        .unwrap_err();
        assert_eq!(error.code, AiErrorCode::ServiceUnavailable);
        assert_eq!(error.message, "Unable to initialize the AI HTTP client");
        assert!(!error.message.contains("sentinel"));
        assert_eq!(factory.calls.load(Ordering::SeqCst), 1);
    }
}

#[cfg(test)]
mod secret_tests {
    use std::collections::HashMap;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Arc, Mutex};

    use async_trait::async_trait;

    use super::deepseek::DeepSeekProvider;
    use super::http::{HttpRequest, HttpResponse, HttpTransport};
    use super::provider::{AiProvider, AiService};
    use super::qwen::QwenProvider;
    use super::secrets::{AiState, SecretStore};
    use super::types::{
        AiCapability, AiError, AiErrorCode, AiModelDescriptor, AiProviderDescriptor, AiRequest,
        AiResponse, AiResponseFormat,
    };
    use super::vault::VaultStatus;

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
        calls: AtomicUsize,
    }

    struct RejectingProvider {
        descriptor: AiProviderDescriptor,
    }

    struct FakeTransport {
        requests: Mutex<Vec<HttpRequest>>,
    }

    #[async_trait]
    impl HttpTransport for FakeTransport {
        async fn post_json(&self, request: HttpRequest) -> Result<HttpResponse, AiError> {
            self.requests.lock().unwrap().push(request);
            Ok(HttpResponse {
                status: 200,
                body: r#"{"choices":[{"message":{"content":"{\"filename\":\"fixture\"}"}}]}"#
                    .into(),
            })
        }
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
            _api_key: &str,
        ) -> Result<AiResponse, AiError> {
            self.calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            Ok(AiResponse {
                content: "ok".into(),
                provider_id: self.descriptor.id.clone(),
                model_id: model_id.into(),
                usage: None,
            })
        }
    }

    #[async_trait]
    impl AiProvider for RejectingProvider {
        fn descriptor(&self) -> &AiProviderDescriptor {
            &self.descriptor
        }

        async fn complete(
            &self,
            _model_id: &str,
            _request: &AiRequest,
            _api_key: &str,
        ) -> Result<AiResponse, AiError> {
            Err(AiError::new(
                AiErrorCode::AuthenticationFailed,
                "invalid key",
            ))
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
    fn ai_state_uses_the_encrypted_vault_without_keychain_access() {
        let directory = tempfile::tempdir().unwrap();
        let provider = Arc::new(CapturingProvider::deepseek());
        let service = AiService::builder()
            .register(provider.clone())
            .build()
            .unwrap();
        let state = AiState::vault(service, directory.path().join("ai-secrets.v1.json"));

        assert_eq!(state.vault_status().unwrap(), VaultStatus::Uninitialized);
        let error = tauri::async_runtime::block_on(state.complete(
            "deepseek",
            "deepseek-v4-flash",
            &request(),
        ))
        .unwrap_err();
        assert_eq!(error.code, AiErrorCode::VaultNotInitialized);

        state
            .vault_initialize("correct horse battery staple")
            .unwrap();
        state
            .set_secret("deepseek", "sentinel-deepseek-key")
            .unwrap();
        assert_eq!(state.vault_status().unwrap(), VaultStatus::Unlocked);
        tauri::async_runtime::block_on(state.complete("deepseek", "deepseek-v4-flash", &request()))
            .unwrap();
        assert_eq!(provider.calls.load(Ordering::SeqCst), 1);

        state.vault_lock().unwrap();
        let error = tauri::async_runtime::block_on(state.complete(
            "deepseek",
            "deepseek-v4-flash",
            &request(),
        ))
        .unwrap_err();
        assert_eq!(error.code, AiErrorCode::VaultLocked);
        assert_eq!(
            state.vault_unlock("wrong password").unwrap_err().code,
            AiErrorCode::VaultUnlockFailed
        );
        state.vault_unlock("correct horse battery staple").unwrap();
        assert!(state.is_configured("deepseek").unwrap());
    }

    #[test]
    fn validate_and_set_secret_persists_only_after_provider_success() {
        let store = Arc::new(FakeSecretStore::default());
        let service = AiService::builder()
            .register(Arc::new(CapturingProvider::deepseek()))
            .build()
            .unwrap();
        let state = AiState::new(service, store.clone());

        tauri::async_runtime::block_on(state.validate_and_set_secret(
            "deepseek",
            "deepseek-v4-flash",
            "new-valid-key",
        ))
        .unwrap();

        assert_eq!(
            store.get_for_provider("deepseek").unwrap(),
            "new-valid-key"
        );
    }

    #[test]
    fn validate_and_set_secret_failure_preserves_the_previous_secret() {
        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", "existing-key").unwrap();
        let provider = RejectingProvider {
            descriptor: CapturingProvider::deepseek().descriptor,
        };
        let service = AiService::builder()
            .register(Arc::new(provider))
            .build()
            .unwrap();
        let state = AiState::new(service, store.clone());

        let error = tauri::async_runtime::block_on(state.validate_and_set_secret(
            "deepseek",
            "deepseek-v4-flash",
            "invalid-new-key",
        ))
        .unwrap_err();

        assert_eq!(error.code, AiErrorCode::AuthenticationFailed);
        assert_eq!(
            store.get_for_provider("deepseek").unwrap(),
            "existing-key"
        );
    }

    #[test]
    fn service_routes_all_models_with_provider_isolated_secrets_and_transports() {
        const DEEPSEEK_KEY: &str = "sentinel-deepseek-api-key";
        const QWEN_KEY: &str = "sentinel-qwen-api-key";

        let store = Arc::new(FakeSecretStore::default());
        store.set("deepseek", DEEPSEEK_KEY).unwrap();
        store.set("qwen", QWEN_KEY).unwrap();
        let deepseek_transport = Arc::new(FakeTransport {
            requests: Mutex::new(Vec::new()),
        });
        let qwen_transport = Arc::new(FakeTransport {
            requests: Mutex::new(Vec::new()),
        });
        let service = AiService::builder()
            .register(Arc::new(DeepSeekProvider::with_transport(
                deepseek_transport.clone(),
            )))
            .register(Arc::new(QwenProvider::with_transport(
                qwen_transport.clone(),
            )))
            .build()
            .unwrap();
        let state = AiState::new(service, store.clone());

        for (provider_id, model_id) in [
            ("deepseek", "deepseek-v4-flash"),
            ("deepseek", "deepseek-v4-pro"),
            ("qwen", "qwen3.6-flash"),
            ("qwen", "qwen3.7-plus"),
            ("qwen", "qwen3.7-max"),
        ] {
            let response =
                tauri::async_runtime::block_on(state.complete(provider_id, model_id, &request()))
                    .unwrap();
            assert_eq!(response.provider_id, provider_id);
            assert_eq!(response.model_id, model_id);
        }

        let deepseek_requests = deepseek_transport.requests.lock().unwrap();
        assert_eq!(deepseek_requests.len(), 2);
        assert!(deepseek_requests
            .iter()
            .all(|request| request.bearer_token == DEEPSEEK_KEY));
        assert!(deepseek_requests
            .iter()
            .all(|request| request.bearer_token != QWEN_KEY));
        drop(deepseek_requests);

        let qwen_requests = qwen_transport.requests.lock().unwrap();
        assert_eq!(qwen_requests.len(), 3);
        assert!(qwen_requests
            .iter()
            .all(|request| request.bearer_token == QWEN_KEY));
        assert!(qwen_requests
            .iter()
            .all(|request| request.bearer_token != DEEPSEEK_KEY));
        drop(qwen_requests);

        let reads_before_invalid = store.get_calls.load(Ordering::SeqCst);
        for (provider_id, model_id) in [("deepseek", "qwen3.7-plus"), ("qwen", "deepseek-v4-pro")] {
            let error =
                tauri::async_runtime::block_on(state.complete(provider_id, model_id, &request()))
                    .unwrap_err();
            assert_eq!(error.code, AiErrorCode::ModelNotFound);
        }
        assert_eq!(store.get_calls.load(Ordering::SeqCst), reads_before_invalid);
        assert_eq!(deepseek_transport.requests.lock().unwrap().len(), 2);
        assert_eq!(qwen_transport.requests.lock().unwrap().len(), 3);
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
    fn translation_requires_a_configured_key_and_enforces_its_own_bounds() {
        let store = Arc::new(FakeSecretStore::default());
        let provider = Arc::new(CapturingProvider::deepseek());
        let service = AiService::builder()
            .register(provider.clone())
            .build()
            .unwrap();
        let state = AiState::new(service, store.clone());
        let translation = AiRequest {
            capability: AiCapability::Translation,
            system_prompt: "Translate to English and return JSON.".into(),
            user_content: "你好".into(),
            response_format: AiResponseFormat::JsonObject,
            max_output_tokens: 8_192,
        };

        let missing_key = tauri::async_runtime::block_on(state.complete(
            "deepseek",
            "deepseek-v4-flash",
            &translation,
        ))
        .unwrap_err();
        assert_eq!(missing_key.code, AiErrorCode::NotConfigured);
        assert_eq!(provider.calls.load(Ordering::SeqCst), 0);

        store.set("deepseek", "stored-fixture").unwrap();
        tauri::async_runtime::block_on(state.complete(
            "deepseek",
            "deepseek-v4-flash",
            &translation,
        ))
        .unwrap();
        assert_eq!(provider.calls.load(Ordering::SeqCst), 1);

        let oversized = AiRequest {
            user_content: "界".repeat(12_001),
            ..translation
        };
        let invalid = tauri::async_runtime::block_on(state.complete(
            "deepseek",
            "deepseek-v4-flash",
            &oversized,
        ))
        .unwrap_err();
        assert_eq!(invalid.code, AiErrorCode::InvalidResponse);
        assert_eq!(provider.calls.load(Ordering::SeqCst), 1);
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
