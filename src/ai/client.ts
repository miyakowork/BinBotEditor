import { invoke } from '@tauri-apps/api/core';
import type { AiRequest, AiResponse } from './types';

export function completeAi(providerId: string, request: AiRequest): Promise<AiResponse> {
  return invoke<AiResponse>('ai_complete', { providerId, request });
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

export function validateProvider(providerId: string): Promise<void> {
  return invoke<void>('ai_provider_validate', { providerId });
}
