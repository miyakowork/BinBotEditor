export type AiErrorCode =
  | 'not_configured'
  | 'authentication_failed'
  | 'rate_limited'
  | 'insufficient_balance'
  | 'timeout'
  | 'service_unavailable'
  | 'invalid_response'
  | 'provider_not_found';

export interface AiError {
  code: AiErrorCode;
  message: string;
}

export interface AiRequest {
  capability: 'filename_generation';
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
