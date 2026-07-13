export const DEFAULT_AI_PROVIDER_ID = 'deepseek';

export const BOOTSTRAP_AI_MODEL_BY_PROVIDER: Readonly<Record<string, string>> = {
  deepseek: 'deepseek-v4-flash',
  qwen: 'qwen3.6-flash',
};
