use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::State;
use zeroize::Zeroize;

use super::provider::AiService;
use super::types::{
    AiCapability, AiError, AiErrorCode, AiProviderDescriptor, AiRequest, AiResponse,
    AiResponseFormat,
};
use super::vault::{VaultStatus, VaultStore};

pub(crate) trait SecretStore: Send + Sync {
    fn set(&self, provider_id: &str, api_key: &str) -> Result<(), AiError>;
    fn delete(&self, provider_id: &str) -> Result<(), AiError>;
    fn is_configured(&self, provider_id: &str) -> Result<bool, AiError>;
    fn get_for_provider(&self, provider_id: &str) -> Result<String, AiError>;
}

pub(crate) struct EncryptedSecretStore {
    provider_ids: HashSet<String>,
    vault: Mutex<VaultStore>,
}

impl EncryptedSecretStore {
    pub(crate) fn new<'a>(provider_ids: impl IntoIterator<Item = &'a str>, path: PathBuf) -> Self {
        Self {
            provider_ids: provider_ids.into_iter().map(str::to_owned).collect(),
            vault: Mutex::new(VaultStore::new(path)),
        }
    }

    fn ensure_provider(&self, provider_id: &str) -> Result<(), AiError> {
        if !self.provider_ids.contains(provider_id) {
            return Err(provider_not_found(provider_id));
        }
        Ok(())
    }

    fn vault(&self) -> Result<std::sync::MutexGuard<'_, VaultStore>, AiError> {
        self.vault.lock().map_err(|_| {
            AiError::new(
                AiErrorCode::ServiceUnavailable,
                "AI vault storage is unavailable",
            )
        })
    }
}

impl SecretStore for EncryptedSecretStore {
    fn set(&self, provider_id: &str, api_key: &str) -> Result<(), AiError> {
        self.ensure_provider(provider_id)?;
        self.vault()?.set(provider_id, api_key)
    }

    fn delete(&self, provider_id: &str) -> Result<(), AiError> {
        self.ensure_provider(provider_id)?;
        self.vault()?.delete(provider_id)
    }

    fn is_configured(&self, provider_id: &str) -> Result<bool, AiError> {
        self.ensure_provider(provider_id)?;
        self.vault()?.is_configured(provider_id)
    }

    fn get_for_provider(&self, provider_id: &str) -> Result<String, AiError> {
        self.ensure_provider(provider_id)?;
        self.vault()?.get(provider_id)
    }
}

pub(crate) struct AiState {
    service: AiService,
    secrets: Arc<dyn SecretStore>,
    vault: Option<Arc<EncryptedSecretStore>>,
}

impl AiState {
    #[cfg(test)]
    pub(crate) fn new(service: AiService, secrets: Arc<dyn SecretStore>) -> Self {
        Self {
            service,
            secrets,
            vault: None,
        }
    }

    pub(crate) fn vault(service: AiService, path: PathBuf) -> Self {
        let vault = Arc::new(EncryptedSecretStore::new(service.provider_ids(), path));
        Self {
            service,
            secrets: vault.clone(),
            vault: Some(vault),
        }
    }

    fn encrypted_vault(&self) -> Result<&EncryptedSecretStore, AiError> {
        self.vault.as_deref().ok_or_else(|| {
            AiError::new(
                AiErrorCode::ServiceUnavailable,
                "AI vault storage is unavailable",
            )
        })
    }

    pub(crate) fn vault_status(&self) -> Result<VaultStatus, AiError> {
        Ok(self.encrypted_vault()?.vault()?.status())
    }

    pub(crate) fn vault_initialize(&self, password: &str) -> Result<(), AiError> {
        self.encrypted_vault()?.vault()?.initialize(password)
    }

    pub(crate) fn vault_unlock(&self, password: &str) -> Result<(), AiError> {
        self.encrypted_vault()?.vault()?.unlock(password)
    }

    pub(crate) fn vault_lock(&self) -> Result<(), AiError> {
        self.encrypted_vault()?.vault()?.lock();
        Ok(())
    }

    pub(crate) fn vault_change_password(&self, password: &str) -> Result<(), AiError> {
        self.encrypted_vault()?.vault()?.change_password(password)
    }

    pub(crate) fn vault_reset(&self) -> Result<(), AiError> {
        self.encrypted_vault()?.vault()?.reset()
    }

    fn ensure_provider(&self, provider_id: &str) -> Result<(), AiError> {
        self.service.ensure_provider(provider_id)
    }

    pub(crate) fn set_secret(&self, provider_id: &str, api_key: &str) -> Result<(), AiError> {
        self.ensure_provider(provider_id)?;
        if api_key.trim().is_empty() {
            return Err(AiError::new(
                AiErrorCode::NotConfigured,
                "AI provider key cannot be blank",
            ));
        }
        self.secrets.set(provider_id, api_key)
    }

    pub(crate) fn delete_secret(&self, provider_id: &str) -> Result<(), AiError> {
        self.ensure_provider(provider_id)?;
        self.secrets.delete(provider_id)
    }

    pub(crate) fn is_configured(&self, provider_id: &str) -> Result<bool, AiError> {
        self.ensure_provider(provider_id)?;
        self.secrets.is_configured(provider_id)
    }

    pub(crate) async fn complete(
        &self,
        provider_id: &str,
        model_id: &str,
        request: &AiRequest,
    ) -> Result<AiResponse, AiError> {
        self.service.ensure_model(provider_id, model_id)?;
        validate_public_request(request)?;
        let api_key = zeroize::Zeroizing::new(self.secrets.get_for_provider(provider_id)?);
        self.service
            .complete_with_key(provider_id, model_id, request, &api_key)
            .await
    }

    pub(crate) async fn validate_and_set_secret(
        &self,
        provider_id: &str,
        model_id: &str,
        api_key: &str,
    ) -> Result<(), AiError> {
        self.service.ensure_model(provider_id, model_id)?;
        if api_key.trim().is_empty() {
            return Err(AiError::new(
                AiErrorCode::NotConfigured,
                "AI provider key cannot be blank",
            ));
        }
        let request = provider_validation_request();
        self.service
            .complete_with_key(provider_id, model_id, &request, api_key)
            .await?;
        self.secrets.set(provider_id, api_key)
    }

    pub(crate) fn catalog(&self) -> Vec<AiProviderDescriptor> {
        self.service.catalog()
    }
}

const MAX_FILENAME_CONTENT_CHARS: usize = 16_384;
const MAX_FILENAME_SYSTEM_PROMPT_CHARS: usize = 4_096;
const MAX_FILENAME_OUTPUT_TOKENS: u32 = 128;
const MAX_TRANSLATION_CONTENT_CHARS: usize = 12_000;
const MAX_TRANSLATION_SYSTEM_PROMPT_CHARS: usize = 4_096;
const MAX_TRANSLATION_OUTPUT_TOKENS: u32 = 8_192;

fn validate_public_request(request: &AiRequest) -> Result<(), AiError> {
    let valid = match request.capability {
        AiCapability::FilenameGeneration => {
            request.user_content.chars().count() <= MAX_FILENAME_CONTENT_CHARS
                && request.system_prompt.chars().count() <= MAX_FILENAME_SYSTEM_PROMPT_CHARS
                && !request.system_prompt.trim().is_empty()
                && (1..=MAX_FILENAME_OUTPUT_TOKENS).contains(&request.max_output_tokens)
                && request.response_format == AiResponseFormat::JsonObject
        }
        AiCapability::Translation => {
            !request.user_content.trim().is_empty()
                && request.user_content.chars().count() <= MAX_TRANSLATION_CONTENT_CHARS
                && request.system_prompt.chars().count() <= MAX_TRANSLATION_SYSTEM_PROMPT_CHARS
                && !request.system_prompt.trim().is_empty()
                && (1..=MAX_TRANSLATION_OUTPUT_TOKENS).contains(&request.max_output_tokens)
                && request.response_format == AiResponseFormat::JsonObject
        }
    };
    if valid {
        Ok(())
    } else {
        Err(AiError::new(
            AiErrorCode::InvalidResponse,
            "Invalid AI request",
        ))
    }
}

fn provider_not_found(provider_id: &str) -> AiError {
    AiError::new(
        AiErrorCode::ProviderNotFound,
        format!("AI provider '{provider_id}' is not registered"),
    )
}

fn provider_validation_request() -> AiRequest {
    AiRequest {
        capability: AiCapability::FilenameGeneration,
        system_prompt: r#"Return exactly this JSON object and nothing else: {"ok":true}"#.into(),
        user_content: "Validate access to the selected AI model.".into(),
        response_format: AiResponseFormat::JsonObject,
        max_output_tokens: 32,
    }
}

#[tauri::command]
pub(crate) async fn ai_secret_set(
    provider_id: String,
    mut api_key: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let result = state.set_secret(&provider_id, &api_key);
    api_key.zeroize();
    result
}

#[tauri::command]
pub(crate) async fn ai_secret_validate_and_set(
    provider_id: String,
    model_id: String,
    mut api_key: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let result = state
        .validate_and_set_secret(&provider_id, &model_id, &api_key)
        .await;
    api_key.zeroize();
    result
}

#[tauri::command]
pub(crate) async fn ai_secret_delete(
    provider_id: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    state.delete_secret(&provider_id)
}

#[tauri::command]
pub(crate) async fn ai_secret_is_configured(
    provider_id: String,
    state: State<'_, AiState>,
) -> Result<bool, AiError> {
    state.is_configured(&provider_id)
}

#[tauri::command]
pub(crate) async fn ai_vault_status(state: State<'_, AiState>) -> Result<VaultStatus, AiError> {
    state.vault_status()
}

#[tauri::command]
pub(crate) async fn ai_vault_initialize(
    mut password: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let result = state.vault_initialize(&password);
    password.zeroize();
    result
}

#[tauri::command]
pub(crate) async fn ai_vault_unlock(
    mut password: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let result = state.vault_unlock(&password);
    password.zeroize();
    result
}

#[tauri::command]
pub(crate) async fn ai_vault_lock(state: State<'_, AiState>) -> Result<(), AiError> {
    state.vault_lock()
}

#[tauri::command]
pub(crate) async fn ai_vault_change_password(
    mut password: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let result = state.vault_change_password(&password);
    password.zeroize();
    result
}

#[tauri::command]
pub(crate) async fn ai_vault_reset(state: State<'_, AiState>) -> Result<(), AiError> {
    state.vault_reset()
}

#[tauri::command]
pub(crate) async fn ai_provider_validate(
    provider_id: String,
    model_id: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let request = provider_validation_request();
    state
        .complete(&provider_id, &model_id, &request)
        .await
        .map(|_| ())
}

#[tauri::command]
pub(crate) async fn ai_complete(
    provider_id: String,
    model_id: String,
    request: AiRequest,
    state: State<'_, AiState>,
) -> Result<AiResponse, AiError> {
    state.complete(&provider_id, &model_id, &request).await
}

#[tauri::command]
pub(crate) fn ai_provider_catalog(state: State<'_, AiState>) -> Vec<AiProviderDescriptor> {
    state.catalog()
}

#[cfg(test)]
mod tests {
    use super::provider_validation_request;
    use crate::ai::types::{AiCapability, AiResponseFormat};

    #[test]
    fn provider_validation_request_uses_a_complete_json_contract() {
        let request = provider_validation_request();

        assert_eq!(request.capability, AiCapability::FilenameGeneration);
        assert_eq!(
            request.system_prompt,
            r#"Return exactly this JSON object and nothing else: {"ok":true}"#
        );
        assert_eq!(
            request.user_content,
            "Validate access to the selected AI model."
        );
        assert_eq!(request.response_format, AiResponseFormat::JsonObject);
        assert_eq!(request.max_output_tokens, 32);
    }
}
