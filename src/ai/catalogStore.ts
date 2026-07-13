import { create } from 'zustand';
import { useSettingsStore } from '../store/settingsStore.ts';
import { getProviderCatalog } from './client.ts';
import type { AiModelDescriptor, AiProviderDescriptor } from './types.ts';

export type AiCatalogStatus = 'idle' | 'loading' | 'ready' | 'error';
export type AiCatalogErrorCode = 'catalog_unavailable';

export interface AiCatalogState {
  status: AiCatalogStatus;
  providers: AiProviderDescriptor[];
  errorCode?: AiCatalogErrorCode;
  load: () => Promise<void>;
  getProvider: (providerId: string) => AiProviderDescriptor | undefined;
  getModel: (providerId: string, modelId: string) => AiModelDescriptor | undefined;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateCatalog(value: unknown): AiProviderDescriptor[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error('Invalid AI catalog');

  const providerIds = new Set<string>();
  for (const provider of value) {
    if (!provider || typeof provider !== 'object') throw new Error('Invalid AI Provider');
    const candidate = provider as Partial<AiProviderDescriptor>;
    if (
      !isNonEmptyString(candidate.id)
      || !isNonEmptyString(candidate.name)
      || !isNonEmptyString(candidate.defaultModelId)
      || !Array.isArray(candidate.models)
      || candidate.models.length === 0
      || providerIds.has(candidate.id)
    ) {
      throw new Error('Invalid AI Provider');
    }
    providerIds.add(candidate.id);

    const modelIds = new Set<string>();
    for (const model of candidate.models) {
      if (
        !model
        || typeof model !== 'object'
        || !isNonEmptyString(model.id)
        || !isNonEmptyString(model.name)
        || modelIds.has(model.id)
      ) {
        throw new Error('Invalid AI model');
      }
      modelIds.add(model.id);
    }
    if (!modelIds.has(candidate.defaultModelId)) throw new Error('Invalid default AI model');
  }

  return value as AiProviderDescriptor[];
}

export const createAiCatalogStore = (
  loadCatalog: () => Promise<AiProviderDescriptor[]> = getProviderCatalog,
) => {
  let inFlight: Promise<void> | null = null;
  return create<AiCatalogState>((set, get) => ({
    status: 'idle',
    providers: [],
    load: () => {
      if (get().status === 'ready') return Promise.resolve();
      if (inFlight) return inFlight;

      set({ status: 'loading', errorCode: undefined });
      inFlight = Promise.resolve()
        .then(loadCatalog)
        .then(validateCatalog)
        .then((providers) => {
          useSettingsStore.getState().reconcileAiSelection(providers);
          set({ status: 'ready', providers, errorCode: undefined });
        })
        .catch(() => {
          set({ status: 'error', providers: [], errorCode: 'catalog_unavailable' });
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
    getProvider: (providerId) => get().providers.find(({ id }) => id === providerId),
    getModel: (providerId, modelId) => get().getProvider(providerId)?.models.find(
      ({ id }) => id === modelId,
    ),
  }));
};

export const useAiCatalogStore = createAiCatalogStore();
