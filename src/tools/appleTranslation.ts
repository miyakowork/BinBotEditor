import { invoke } from '@tauri-apps/api/core';

export interface TranslationCapability {
  available: boolean;
  minimumSystemVersion: string;
  systemVersion: string;
  message?: string;
}

export interface TranslationLanguage {
  id: string;
  name: string;
}

export interface AppleTranslationResult {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
}

export async function getTranslationCapability(): Promise<TranslationCapability> {
  return invoke<TranslationCapability>('translation_capability');
}

export async function getTranslationLanguages(): Promise<TranslationLanguage[]> {
  return invoke<TranslationLanguage[]>('translation_languages');
}

export async function translateWithApple(input: {
  text: string;
  sourceLanguage?: string;
  targetLanguage: string;
}): Promise<AppleTranslationResult> {
  return invoke<AppleTranslationResult>('translation_translate', {
    text: input.text,
    sourceLanguage: input.sourceLanguage || null,
    targetLanguage: input.targetLanguage,
  });
}
