import { completeAi } from './client.ts';
import { sameTabPath } from '../utils/filePath.ts';
import {
  buildGeneratedFileName,
  clampFilenameMaxChars,
  normalizeGeneratedBaseName,
  sampleFilenameContent,
  splitFileName,
} from './filename.ts';
import type { AiResponse } from './types.ts';

export interface GenerateFilenameInput {
  providerId: string;
  modelId: string;
  language: string;
  currentName: string;
  content: string;
  maxChars: number;
}

export interface ManualFilenameRequestSnapshot {
  requestId: number;
  tabId: string;
  path: string | null;
  providerId: string;
  modelId: string;
}

export interface NewFileFilenameRequestSnapshot {
  requestId: number;
  language: string;
  providerId: string;
  modelId: string;
}

export function isManualFilenameRequestCurrent(
  start: ManualFilenameRequestSnapshot,
  current: ManualFilenameRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.tabId === current.tabId
    && sameTabPath(start.path, current.path)
    && start.providerId === current.providerId
    && start.modelId === current.modelId;
}

export function isNewFileFilenameRequestCurrent(
  start: NewFileFilenameRequestSnapshot,
  current: NewFileFilenameRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.language === current.language
    && start.providerId === current.providerId
    && start.modelId === current.modelId;
}

type CompleteFilenameRequest = typeof completeAi;

export async function generateFilenameSuggestion(
  input: GenerateFilenameInput,
  complete: CompleteFilenameRequest = completeAi,
): Promise<string> {
  const maxChars = clampFilenameMaxChars(input.maxChars);
  const sample = sampleFilenameContent(input.content, maxChars);
  if (!sample.trim()) throw new Error('Cannot generate a filename from empty content');

  const extension = splitFileName(input.currentName).extension || '(none)';
  const response: AiResponse = await complete(input.providerId, input.modelId, {
    capability: 'filename_generation',
    systemPrompt: [
      'Suggest a concise filename for the provided file content.',
      `Language: ${input.language}.`,
      `Current extension: ${extension}.`,
      'Return only a JSON object matching this schema: { "filename": "..." }.',
    ].join(' '),
    userContent: sample,
    responseFormat: 'json_object',
    maxOutputTokens: 64,
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.content);
  } catch {
    throw new Error('AI filename response is not valid JSON');
  }
  const raw = parsed && typeof parsed === 'object'
    ? (parsed as Record<string, unknown>).filename
    : undefined;
  if (typeof raw !== 'string') throw new Error('AI filename response is missing filename');
  const normalized = normalizeGeneratedBaseName(raw, input.language);
  if (!normalized) throw new Error('AI filename response contains an invalid filename');
  return buildGeneratedFileName(normalized, input.currentName);
}
