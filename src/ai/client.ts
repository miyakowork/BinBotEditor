import { invoke } from '@tauri-apps/api/core';
import { BOOTSTRAP_AI_MODEL_BY_PROVIDER } from './providers.ts';
import type { AiProviderDescriptor, AiRequest, AiResponse } from './types';

export function getProviderCatalog(): Promise<AiProviderDescriptor[]> {
  return invoke<AiProviderDescriptor[]>('ai_provider_catalog');
}

export function completeAi(
  providerId: string,
  modelId: string,
  request: AiRequest,
): Promise<AiResponse>;
/** @deprecated Pass the selected model ID explicitly. */
export function completeAi(providerId: string, request: AiRequest): Promise<AiResponse>;
export function completeAi(
  providerId: string,
  modelIdOrRequest: string | AiRequest,
  maybeRequest?: AiRequest,
): Promise<AiResponse> {
  const modelId = typeof modelIdOrRequest === 'string'
    ? modelIdOrRequest
    : BOOTSTRAP_AI_MODEL_BY_PROVIDER[providerId];
  const request = typeof modelIdOrRequest === 'string' ? maybeRequest : modelIdOrRequest;
  return invoke<AiResponse>('ai_complete', { providerId, modelId, request });
}

export function setProviderSecret(providerId: string, apiKey: string): Promise<void> {
  return invoke<void>('ai_secret_set', { providerId, apiKey });
}

export function deleteProviderSecret(providerId: string): Promise<void> {
  return invoke<void>('ai_secret_delete', { providerId });
}

export function isProviderConfigured(providerId: string): Promise<boolean> {
  return invoke<boolean>('ai_secret_is_configured', { providerId });
}

export function validateProvider(providerId: string, modelId?: string): Promise<void> {
  return invoke<void>('ai_provider_validate', {
    providerId,
    modelId: modelId ?? BOOTSTRAP_AI_MODEL_BY_PROVIDER[providerId],
  });
}
