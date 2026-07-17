import { create } from 'zustand';
import {
  changeAiVaultPassword,
  getAiVaultStatus,
  initializeAiVault,
  lockAiVault,
  resetAiVault,
  unlockAiVault,
} from './client.ts';
import type { AiVaultStatus } from './types.ts';

type VaultUiStatus = AiVaultStatus | 'unknown';

interface AiVaultState {
  status: VaultUiStatus;
  promptOpen: boolean;
  busy: boolean;
  error: string | null;
  loadStatus(): Promise<AiVaultStatus | null>;
  submitPassword(password: string): Promise<boolean>;
  lock(): Promise<void>;
  changePassword(password: string): Promise<void>;
  reset(): Promise<void>;
}

const unlockWaiters: Array<(unlocked: boolean) => void> = [];

function vaultErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'vault_unlock_failed') return '密码错误，或保险库文件已损坏。';
  if (code === 'vault_not_initialized') return 'AI 保险库尚未创建。';
  return 'AI 保险库暂时不可用，请稍后重试。';
}

export const useAiVaultStore = create<AiVaultState>((set, get) => ({
  status: 'unknown',
  promptOpen: false,
  busy: false,
  error: null,

  async loadStatus() {
    try {
      const status = await getAiVaultStatus();
      set({ status, error: null });
      return status;
    } catch (error) {
      set({ error: vaultErrorMessage(error) });
      return null;
    }
  },

  async submitPassword(password) {
    const status = get().status;
    set({ busy: true, error: null });
    try {
      if (status === 'uninitialized') {
        await initializeAiVault(password);
      } else {
        await unlockAiVault(password);
      }
      set({ status: 'unlocked', busy: false, error: null });
      resolveUnlockPrompt(true);
      return true;
    } catch (error) {
      set({ busy: false, error: vaultErrorMessage(error) });
      return false;
    }
  },

  async lock() {
    await lockAiVault();
    set({ status: 'locked', error: null });
  },

  async changePassword(password) {
    set({ busy: true, error: null });
    try {
      await changeAiVaultPassword(password);
      set({ busy: false, error: null });
    } catch (error) {
      set({ busy: false, error: vaultErrorMessage(error) });
      throw error;
    }
  },

  async reset() {
    set({ busy: true, error: null });
    try {
      await resetAiVault();
      set({ status: 'uninitialized', busy: false, error: null });
    } catch (error) {
      set({ busy: false, error: vaultErrorMessage(error) });
      throw error;
    }
  },
}));

export async function loadAiVaultStatus(): Promise<AiVaultStatus | null> {
  return useAiVaultStore.getState().loadStatus();
}

export async function ensureAiVaultUnlocked(): Promise<boolean> {
  let status = useAiVaultStore.getState().status;
  if (status === 'unknown') {
    status = await useAiVaultStore.getState().loadStatus() ?? 'unknown';
  }
  if (status === 'unlocked') return true;
  if (status === 'unknown') return false;
  useAiVaultStore.setState({ promptOpen: true, error: null });
  return new Promise<boolean>((resolve) => {
    unlockWaiters.push(resolve);
  });
}

export function resolveUnlockPrompt(unlocked: boolean): void {
  useAiVaultStore.setState({ promptOpen: false, busy: false, error: null });
  const pending = unlockWaiters.splice(0);
  pending.forEach((resolve) => resolve(unlocked));
}
