import { Channel, invoke } from '@tauri-apps/api/core';
import { create } from 'zustand';
import { useSettingsStore } from '../store/settingsStore.ts';
import { shortcutError } from './shortcuts.ts';

// A failed startup registration should be visible in Settings without erasing
// the user's preference (another running app may own the combination today).
export const useWindowShortcutError = create<string | null>(() => null);

export async function setWindowShortcut(accel: string): Promise<string | null> {
  try {
    await invoke('set_window_shortcut', { accel });
    useWindowShortcutError.setState(null);
    return null;
  } catch (error) {
    return typeof error === 'string' ? error : '无法设置全局快捷键，请重试。';
  }
}

export async function restoreWindowShortcut(shortcuts: Record<string, string>): Promise<void> {
  const accel = shortcuts['toggle-window'];
  if (!accel) return;
  const error = shortcutError('toggle-window', accel, shortcuts) ?? await setWindowShortcut(accel);
  if (error) useWindowShortcutError.setState(`全局快捷键未生效。${error}`);
}

const fixedMenuKeys: Record<string, string> = {
  'quit-editor': 'CmdOrCtrl+Q',
  settings: 'CmdOrCtrl+,',
  find: 'CmdOrCtrl+F',
  replace: 'CmdOrCtrl+H',
};

/** Route native accelerators into the active recorder instead of executing the action. */
export function watchRecordedShortcut(onAccel: (accel: string) => void): () => void {
  if (!('__TAURI_INTERNALS__' in window)) return () => {};
  const recorder = new Channel<string>((id) => {
    const accel = useSettingsStore.getState().settings.shortcuts[id] ?? fixedMenuKeys[id];
    if (accel) onAccel(accel);
  });
  void invoke('record_window_shortcut', { recorder }).catch(console.error);
  return () => {
    recorder.onmessage = () => {};
    void invoke('record_window_shortcut', { recorder: null }).catch(console.error);
  };
}
