import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';

const id = 'toggle-window';
type Shortcuts = typeof import('../src/utils/shortcuts.ts');

async function forPlatform(platform: string): Promise<Shortcuts> {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { platform } });
  try {
    return await import(`../src/utils/shortcuts.ts?platform=${platform}`);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
}

const mac = await forPlatform('MacIntel');
const win = await forPlatform('Win32');

test('全局快捷键默认未绑定，不参与菜单和终端快捷键同步', async () => {
  assert.equal(mac.SHORTCUT_DEFS[0].id, id);
  assert.equal(mac.shortcutDef(id)?.owner, 'global');
  assert.equal(mac.defaultShortcuts()[id], '');
  const updates: Record<string, string>[] = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  mockIPC((cmd, args) => {
    if (cmd === 'apply_shortcuts') updates.push((args as { shortcuts: Record<string, string> }).shortcuts);
  });
  try {
    for (const terminal of [true, false]) {
      await win.syncMenuShortcuts({ ...win.defaultShortcuts(), [id]: 'CmdOrCtrl+Shift+J' }, terminal);
    }
    assert.equal(updates.length, 2);
    assert.ok(updates.every((shortcuts) => !(id in shortcuts)));
  } finally {
    clearMocks();
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('全局绑定按真实按键录制，保留普通快捷键按字符录制的行为', () => {
  const optionJ = { key: '∆', code: 'KeyJ', altKey: true } as KeyboardEvent;
  assert.equal(mac.eventToAccel(optionJ, true), 'Alt+J');
  assert.equal(mac.eventToAccel(optionJ), 'Alt+∆');
  const digit = { key: '!', code: 'Digit1', ctrlKey: true, shiftKey: true } as KeyboardEvent;
  assert.equal(win.eventToAccel(digit, true), 'CmdOrCtrl+Shift+1');
  assert.equal(win.eventToAccel({ key: 'Control', ctrlKey: true } as KeyboardEvent, true), null);
  assert.equal(mac.formatAccel('CmdOrCtrl+Shift+J'), '⇧⌘J');
  assert.equal(win.formatAccel('CmdOrCtrl+Shift+J'), 'Ctrl+Shift+J');
});

test('全局键和本地键双向检查冲突，区分 macOS 的 Command 和 Control', () => {
  const bindings = { ...mac.defaultShortcuts(), [id]: 'CmdOrCtrl+Shift+J' };
  assert.match(win.shortcutError(id, 'Ctrl+S', bindings)!, /保存/);
  assert.equal(mac.shortcutError(id, 'Ctrl+S', bindings), null);
  assert.match(mac.shortcutError(id, 'Cmd+Shift+F', bindings)!, /在文件中查找/);
  assert.match(win.shortcutError(id, 'CmdOrCtrl+Tab', bindings)!, /下一个标签/);
  assert.match(mac.shortcutError('save-as', 'Shift+Cmd+J', bindings)!, /呼出/);
  assert.match(win.shortcutError('next-tab', 'Ctrl+Shift+J', bindings)!, /呼出/);
  assert.equal(mac.shortcutError('next-tab', 'Ctrl+Shift+J', bindings), null);
  assert.equal(win.shortcutError(id, 'Ctrl+Shift+J', bindings), null);
});

test('允许清除和修饰键组合，拒绝普通输入、系统编辑键和不支持的主键', () => {
  for (const platform of [mac, win]) {
    for (const key of ['', 'CmdOrCtrl+Shift+J', 'Alt+F8', 'Ctrl+Alt+Space', 'Ctrl+Alt+Right']) {
      assert.equal(platform.shortcutError(id, key, {}), null, key);
    }
    for (const key of ['J', 'Shift+7', 'Space', 'Ctrl+C', 'CmdOrCtrl+V', 'CmdOrCtrl+F', 'Ctrl+F20', 'Ctrl+Dead']) {
      assert.ok(platform.shortcutError(id, key, {}), key);
    }
  }
  assert.ok(mac.shortcutError(id, 'Cmd+Space', {}));
  assert.ok(win.shortcutError(id, 'Alt+F4', {}));
});

test('更换、清除和恢复默认都要先完成系统注册，录制结束会移除原生监听', () => {
  const settings = readFileSync(new URL('../src/components/Settings.tsx', import.meta.url), 'utf8');
  const recorder = readFileSync(new URL('../src/components/ui/ShortcutRecorder.tsx', import.meta.url), 'utf8');
  assert.match(settings, /await applyWindowShortcut\(accel\);\s*if \(error\) return error;\s*}\s*updateShortcut\(/);
  assert.match(settings, /await applyWindowShortcut\(''\);\s*if \(error\) \{[^}]*return;\s*}\s*}\s*resetAllShortcuts\(/);
  assert.match(recorder, /submit\(defaultValue\)/);
  assert.match(recorder, /watchRecordedShortcut\([\s\S]*?unwatch\(\)/);
  assert.match(recorder, /e\.repeat/);
});

test('启动只恢复有效组合，系统拒绝时保留偏好，重试成功后清除提示', async () => {
  const { restoreWindowShortcut, useWindowShortcutError } = await import('../src/utils/windowShortcut.ts');
  const calls: string[] = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  let occupied = true;
  mockIPC((cmd, args) => {
    assert.equal(cmd, 'set_window_shortcut');
    calls.push((args as { accel: string }).accel);
    if (occupied) throw '组合键已被占用';
  });
  try {
    await restoreWindowShortcut({});
    await restoreWindowShortcut({ [id]: 'J' });
    assert.ok(useWindowShortcutError.getState());
    assert.deepEqual(calls, []);
    const saved = { [id]: 'CmdOrCtrl+Shift+J' };
    await restoreWindowShortcut(saved);
    assert.match(useWindowShortcutError.getState()!, /占用/);
    occupied = false;
    await restoreWindowShortcut(saved);
    assert.equal(useWindowShortcutError.getState(), null);
    assert.deepEqual(calls, ['CmdOrCtrl+Shift+J', 'CmdOrCtrl+Shift+J']);
  } finally {
    clearMocks();
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('录制时原生快捷键和菜单操作均走冲突检查，停止后不再接收', async () => {
  const { watchRecordedShortcut } = await import('../src/utils/windowShortcut.ts');
  const { useSettingsStore } = await import('../src/store/settingsStore.ts');
  useSettingsStore.getState().updateShortcut(id, 'CmdOrCtrl+Shift+J');
  const recordings: string[] = [];
  const channels: Array<{ onmessage: (key: string) => void } | null> = [];
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { crypto: globalThis.crypto } });
  mockIPC((cmd, args) => {
    assert.equal(cmd, 'record_window_shortcut');
    channels.push((args as { recorder: typeof channels[number] }).recorder);
  });
  try {
    const stop = watchRecordedShortcut((key) => recordings.push(key));
    const channel = channels[0]!;
    for (const key of [id, 'save-file', 'close-tab', 'quit-editor']) channel.onmessage(key);
    stop();
    channel.onmessage(id);
    assert.deepEqual(recordings, ['CmdOrCtrl+Shift+J', 'CmdOrCtrl+S', 'CmdOrCtrl+W', 'CmdOrCtrl+Q']);
    assert.equal(channels[1], null);
  } finally {
    clearMocks();
    Reflect.deleteProperty(globalThis, 'window');
  }
});
