import { invoke } from '@tauri-apps/api/core';
import type { AiProviderDescriptor, AiRequest, AiResponse, AiVaultStatus } from './types';

export function getProviderCatalog(): Promise<AiProviderDescriptor[]> {
  return invoke<AiProviderDescriptor[]>('ai_provider_catalog');
}

export function completeAi(
  providerId: string,
  modelId: string,
  request: AiRequest,
): Promise<AiResponse> {
  return invoke<AiResponse>('ai_complete', { providerId, modelId, request });
}

export function setProviderSecret(providerId: string, apiKey: string): Promise<void> {
  return invoke<void>('ai_secret_set', { providerId, apiKey });
}

export function validateAndSetProviderSecret(
  providerId: string,
  modelId: string,
  apiKey: string,
): Promise<void> {
  return invoke<void>('ai_secret_validate_and_set', { providerId, modelId, apiKey });
}

export function deleteProviderSecret(providerId: string): Promise<void> {
  return invoke<void>('ai_secret_delete', { providerId });
}

export function validateProvider(providerId: string, modelId: string): Promise<void> {
  return invoke<void>('ai_provider_validate', {
    providerId,
    modelId,
  });
}

export function getAiVaultStatus(): Promise<AiVaultStatus> {
  return invoke<AiVaultStatus>('ai_vault_status');
}

export function initializeAiVault(password: string): Promise<void> {
  return invoke<void>('ai_vault_initialize', { password });
}

export function unlockAiVault(password: string): Promise<void> {
  return invoke<void>('ai_vault_unlock', { password });
}

export function lockAiVault(): Promise<void> {
  return invoke<void>('ai_vault_lock');
}

export function changeAiVaultPassword(password: string): Promise<void> {
  return invoke<void>('ai_vault_change_password', { password });
}

export function resetAiVault(): Promise<void> {
  return invoke<void>('ai_vault_reset');
}
