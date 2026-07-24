export type AiErrorCode =
  | 'not_configured'
  | 'authentication_failed'
  | 'rate_limited'
  | 'insufficient_balance'
  | 'timeout'
  | 'service_unavailable'
  | 'invalid_response'
  | 'provider_not_found'
  | 'model_not_found'
  | 'vault_locked'
  | 'vault_not_initialized'
  | 'vault_unlock_failed';

export type AiVaultStatus = 'uninitialized' | 'locked' | 'unlocked';

export type ModelNotFound = Extract<AiErrorCode, 'model_not_found'>;

export interface AiError {
  code: AiErrorCode;
  message: string;
}

export interface AiRequest {
  capability: 'filename_generation' | 'translation';
  systemPrompt: string;
  userContent: string;
  responseFormat: 'json_object';
  maxOutputTokens: number;
}

export interface AiUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface AiResponse {
  content: string;
  providerId: string;
  modelId: string;
  usage?: AiUsage;
}

export interface AiModelDescriptor {
  id: string;
  name: string;
}

export interface AiProviderDescriptor {
  id: string;
  name: string;
  defaultModelId: string;
  models: AiModelDescriptor[];
}
