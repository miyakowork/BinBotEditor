export const DEFAULT_AI_PROVIDER_ID = 'deepseek';

export const BOOTSTRAP_AI_MODEL_BY_PROVIDER: Readonly<Record<string, string>> = {
  deepseek: 'deepseek-v4-flash',
  qwen: 'qwen3.6-flash',
};

// Kept temporarily for callers migrated in the following UI task.
export const DEEPSEEK_PROVIDER_ID = DEFAULT_AI_PROVIDER_ID;
