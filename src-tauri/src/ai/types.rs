use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiModelDescriptor {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiProviderDescriptor {
    pub id: String,
    pub name: String,
    pub default_model_id: String,
    pub models: Vec<AiModelDescriptor>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AiCapability {
    FilenameGeneration,
    Translation,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AiResponseFormat {
    JsonObject,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiRequest {
    pub capability: AiCapability,
    pub system_prompt: String,
    pub user_content: String,
    pub response_format: AiResponseFormat,
    pub max_output_tokens: u32,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiUsage {
    pub input_tokens: Option<u32>,
    pub output_tokens: Option<u32>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiResponse {
    pub content: String,
    pub provider_id: String,
    pub model_id: String,
    pub usage: Option<AiUsage>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub(crate) enum AiErrorCode {
    NotConfigured,
    AuthenticationFailed,
    RateLimited,
    InsufficientBalance,
    Timeout,
    ServiceUnavailable,
    InvalidResponse,
    ProviderNotFound,
    ModelNotFound,
    VaultLocked,
    VaultNotInitialized,
    VaultUnlockFailed,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
pub(crate) struct AiError {
    pub code: AiErrorCode,
    pub message: String,
}

impl AiError {
    pub(crate) fn new(code: AiErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}
