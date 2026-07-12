mod deepseek;
mod provider;
mod types;

pub(crate) use provider::AiService;

pub(crate) fn build_ai_service() -> Result<AiService, types::AiError> {
    let deepseek = std::sync::Arc::new(deepseek::DeepSeekProvider::new()?);
    Ok(AiService::builder().register("deepseek", deepseek).build())
}
