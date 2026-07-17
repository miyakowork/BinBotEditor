use std::collections::HashSet;
use std::sync::Arc;

use tauri::State;

use super::provider::AiService;
use super::types::{
    AiCapability, AiError, AiErrorCode, AiProviderDescriptor, AiRequest, AiResponse,
    AiResponseFormat,
};

const KEYRING_SERVICE: &str = "BinBotEditor";

pub(crate) trait SecretStore: Send + Sync {
    fn set(&self, provider_id: &str, api_key: &str) -> Result<(), AiError>;
    fn delete(&self, provider_id: &str) -> Result<(), AiError>;
    fn is_configured(&self, provider_id: &str) -> Result<bool, AiError>;
    fn get_for_provider(&self, provider_id: &str) -> Result<String, AiError>;
}

pub(crate) struct KeyringSecretStore {
    provider_ids: HashSet<String>,
}

impl KeyringSecretStore {
    pub(crate) fn new<'a>(provider_ids: impl IntoIterator<Item = &'a str>) -> Self {
        Self {
            provider_ids: provider_ids.into_iter().map(str::to_owned).collect(),
        }
    }

    fn entry(&self, provider_id: &str) -> Result<keyring::Entry, AiError> {
        if !self.provider_ids.contains(provider_id) {
            return Err(provider_not_found(provider_id));
        }
        keyring::Entry::new(
            KEYRING_SERVICE,
            &format!("ai-provider/{provider_id}/api-key"),
        )
        .map_err(keyring_error)
    }
}

impl SecretStore for KeyringSecretStore {
    fn set(&self, provider_id: &str, api_key: &str) -> Result<(), AiError> {
        if api_key.trim().is_empty() {
            return Err(AiError::new(
                AiErrorCode::NotConfigured,
                "AI provider key cannot be blank",
            ));
        }
        self.entry(provider_id)?
            .set_password(api_key)
            .map_err(keyring_error)
    }

    fn delete(&self, provider_id: &str) -> Result<(), AiError> {
        match self.entry(provider_id)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(keyring_error(error)),
        }
    }

    fn is_configured(&self, provider_id: &str) -> Result<bool, AiError> {
        match self.entry(provider_id)?.get_password() {
            Ok(_) => Ok(true),
            Err(keyring::Error::NoEntry) => Ok(false),
            Err(error) => Err(keyring_error(error)),
        }
    }

    fn get_for_provider(&self, provider_id: &str) -> Result<String, AiError> {
        match self.entry(provider_id)?.get_password() {
            Ok(api_key) => Ok(api_key),
            Err(keyring::Error::NoEntry) => Err(AiError::new(
                AiErrorCode::NotConfigured,
                format!("AI provider '{provider_id}' is not configured"),
            )),
            Err(error) => Err(keyring_error(error)),
        }
    }
}

pub(crate) struct AiState {
    service: AiService,
    secrets: Arc<dyn SecretStore>,
}

impl AiState {
    pub(crate) fn new(service: AiService, secrets: Arc<dyn SecretStore>) -> Self {
        Self { service, secrets }
    }

    pub(crate) fn keyring(service: AiService) -> Self {
        let secrets = Arc::new(KeyringSecretStore::new(service.provider_ids()));
        Self::new(service, secrets)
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
        let api_key = self.secrets.get_for_provider(provider_id)?;
        self.service
            .complete_with_key(provider_id, model_id, request, &api_key)
            .await
    }

    pub(crate) fn catalog(&self) -> Vec<AiProviderDescriptor> {
        self.service.catalog()
    }
}

const MAX_FILENAME_CONTENT_CHARS: usize = 16_384;
const MAX_FILENAME_SYSTEM_PROMPT_CHARS: usize = 4_096;
const MAX_FILENAME_OUTPUT_TOKENS: u32 = 128;

fn validate_public_request(request: &AiRequest) -> Result<(), AiError> {
    let valid = match request.capability {
        AiCapability::FilenameGeneration => {
            request.user_content.chars().count() <= MAX_FILENAME_CONTENT_CHARS
                && request.system_prompt.chars().count() <= MAX_FILENAME_SYSTEM_PROMPT_CHARS
                && !request.system_prompt.trim().is_empty()
                && (1..=MAX_FILENAME_OUTPUT_TOKENS).contains(&request.max_output_tokens)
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

fn keyring_error(_error: keyring::Error) -> AiError {
    AiError::new(
        AiErrorCode::ServiceUnavailable,
        "Secure credential storage is unavailable",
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
    api_key: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    state.set_secret(&provider_id, &api_key)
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
    use super::{keyring_error, provider_validation_request};
    use crate::ai::types::{AiCapability, AiResponseFormat};

    #[test]
    fn keyring_errors_do_not_expose_platform_diagnostics() {
        const SENTINEL: &str = "sentinel-account-service-api-key-diagnostic";
        let platform_error = std::io::Error::new(std::io::ErrorKind::Other, SENTINEL);

        let error = keyring_error(keyring::Error::PlatformFailure(Box::new(platform_error)));

        assert_eq!(error.message, "Secure credential storage is unavailable");
        assert!(!error.message.contains(SENTINEL));
    }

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
