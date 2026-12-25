import { invoke } from '@tauri-apps/api/core';

/**
 * 快捷键注册表与工具函数。
 *
 * 设计要点：
 * - 使用与 Tauri 加速键一致的字符串格式（如 "CmdOrCtrl+Shift+F"），
 *   这样菜单绑定的快捷键可直接发送给 Rust 重建菜单。
 * - `owner` 决定该快捷键由谁处理：
 *   - 'menu'     —— 由原生菜单加速键（Rust）处理，可通过重建菜单动态更新；
 *   - 'frontend' —— 由前端 keydown 处理（如标签导航）；
 *   - 'global'   —— 由原生层向操作系统注册，窗口失焦时也能响应。
 */

export type ShortcutOwner = 'menu' | 'frontend' | 'global';

export interface ShortcutDef {
  id: string;
  label: string;
  group: string;
  owner: ShortcutOwner;
  defaultAccel: string;
}

/** 可自定义的快捷键定义。 */
export const SHORTCUT_DEFS: ShortcutDef[] = [
  { id: 'toggle-window', label: '呼出 / 隐藏编辑器', group: '全局快捷键', owner: 'global', defaultAccel: '' },
  { id: 'new-tab', label: '新建标签页', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+T' },
  { id: 'new-terminal', label: '新建终端', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+Shift+T' },
  { id: 'new-file', label: '新建文件', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+N' },
  { id: 'open-file', label: '打开文件', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+O' },
  { id: 'open-folder', label: '打开文件夹', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+Shift+O' },
  { id: 'save-file', label: '保存', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+S' },
  { id: 'save-as', label: '另存为', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+Shift+S' },
  { id: 'close-tab', label: '关闭标签', group: '文件操作', owner: 'menu', defaultAccel: 'CmdOrCtrl+W' },
  { id: 'terminal-find', label: '当前终端查找', group: '搜索', owner: 'frontend', defaultAccel: 'CmdOrCtrl+Alt+F' },
  { id: 'find-in-files', label: '在文件中查找', group: '搜索', owner: 'menu', defaultAccel: 'CmdOrCtrl+Shift+F' },
  { id: 'command-palette', label: '命令面板', group: '搜索', owner: 'frontend', defaultAccel: 'CmdOrCtrl+K' },
  { id: 'next-tab', label: '下一个标签', group: '导航', owner: 'frontend', defaultAccel: 'Ctrl+Tab' },
  { id: 'prev-tab', label: '上一个标签', group: '导航', owner: 'frontend', defaultAccel: 'Ctrl+Shift+Tab' },
];

/** 编辑器内置（由 CodeMirror 处理）、不可自定义，仅供展示。 */
export const EDITOR_BUILTIN_SHORTCUTS: { label: string; accel: string }[] = [
  { label: '当前文件查找', accel: 'CmdOrCtrl+F' },
  { label: '替换', accel: 'CmdOrCtrl+H' },
];

const platform =
  typeof navigator !== 'undefined' ? navigator.platform || navigator.userAgent || '' : '';

export const isMac = /Mac/i.test(platform);

/** 返回全部快捷键的默认绑定映射（id -> 加速键字符串）。 */
export function defaultShortcuts(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const d of SHORTCUT_DEFS) map[d.id] = d.defaultAccel;
  return map;
}

/** 通过 id 查找定义。 */
export function shortcutDef(id: string): ShortcutDef | undefined {
  return SHORTCUT_DEFS.find((d) => d.id === id);
}

interface ParsedAccel {
  cmdOrCtrl: boolean;
  ctrl: boolean; // 字面 Control（macOS 上的 ⌃）
  alt: boolean;
  shift: boolean;
  meta: boolean; // Super / Win
  key: string;
}

/** 键名归一化：单字符大写；命名键统一为简洁形式。 */
const KEY_MAP: Record<string, string> = {
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Escape: 'Esc',
  ' ': 'Space',
};

const KEY_SYMBOL: Record<string, string> = {
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Enter: '↵',
  Tab: '⇥',
  Space: '␣',
  Backspace: '⌫',
  Delete: '⌦',
  Esc: 'Esc',
};

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'ContextMenu']);

function normalizeKey(k: string): string {
  if (!k) return '';
  if (KEY_MAP[k]) return KEY_MAP[k];
  if (k.length === 1) return k.toUpperCase();
  return k;
}

/** 解析加速键字符串为结构化修饰符 + 主键。 */
export function parseAccel(accel: string): ParsedAccel {
  const parts = accel.split('+').map((p) => p.trim()).filter(Boolean);
  const p: ParsedAccel = {
    cmdOrCtrl: false,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    key: '',
  };
  for (const token of parts) {
    switch (token) {
      case 'CmdOrCtrl':
      case 'CommandOrControl':
        p.cmdOrCtrl = true;
        break;
      case 'Cmd':
      case 'Command':
      case 'Super':
      case 'Meta':
        p.meta = true;
        break;
      case 'Ctrl':
      case 'Control':
        p.ctrl = true;
        break;
      case 'Alt':
      case 'Option':
        p.alt = true;
        break;
      case 'Shift':
        p.shift = true;
        break;
      default:
        p.key = normalizeKey(token);
    }
  }
  return p;
}

/** 将解析后的加速键换算为具体平台上需要的原生修饰符状态。 */
function requiredRawMods(p: ParsedAccel): {
  meta: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
} {
  let meta = false;
  let ctrl = false;
  if (p.cmdOrCtrl) {
    if (isMac) meta = true;
    else ctrl = true;
  }
  if (p.ctrl) ctrl = true;
  if (p.meta) meta = true;
  return { meta, ctrl, alt: p.alt, shift: p.shift };
}

/** 比较真实按键，例如 Windows 上的 CmdOrCtrl 与 Ctrl 是同一个键。 */
export function shortcutError(id: string, accel: string, shortcuts: Record<string, string>): string | null {
  if (!accel) return null;
  const parsed = parseAccel(accel);
  const mods = requiredRawMods(parsed);
  const matches = (other: string) => {
    const candidate = parseAccel(other);
    const required = requiredRawMods(candidate);
    return parsed.key === candidate.key && mods.meta === required.meta && mods.ctrl === required.ctrl
      && mods.alt === required.alt && mods.shift === required.shift;
  };
  const conflict = SHORTCUT_DEFS.find((d) => d.id !== id && matches(shortcuts[d.id] ?? d.defaultAccel));
  if (conflict) return `与「${conflict.label}」冲突`;
  if (shortcutDef(id)?.owner !== 'global') return null;

  if (!mods.ctrl && !mods.alt && !(isMac && mods.meta)) {
    return isMac ? '请同时按下 ⌘、⌥ 或 ⌃' : '请同时按下 Ctrl 或 Alt';
  }
  const builtin = EDITOR_BUILTIN_SHORTCUTS.find((d) => matches(d.accel));
  if (builtin) return `与「${builtin.label}」冲突`;
  const reserved = [
    'CmdOrCtrl+A', 'CmdOrCtrl+C', 'CmdOrCtrl+V', 'CmdOrCtrl+X', 'CmdOrCtrl+Y', 'CmdOrCtrl+Z',
    'CmdOrCtrl+Shift+Z', 'CmdOrCtrl+Shift+V', 'CmdOrCtrl+Q', 'CmdOrCtrl+,', 'Ctrl+C',
    ...(isMac ? ['Cmd+Tab', 'Cmd+Space', 'Cmd+M'] : ['Alt+Tab', 'Alt+F4', 'Alt+Space']),
  ];
  if (reserved.some(matches)) return '请避开系统和编辑常用快捷键';
  if (!/^([A-Z0-9]|F[1-9]|F1[0-9]|Space|Tab|Enter|Up|Down|Left|Right)$/.test(parsed.key)) {
    return '请用字母、数字、功能键、空格、方向键、Tab 或回车';
  }
  return null;
}

/** 判断一次 keydown 事件是否匹配给定加速键。 */
export function eventMatchesAccel(e: KeyboardEvent, accel: string): boolean {
  if (!accel) return false;
  const p = parseAccel(accel);
  if (!p.key) return false;
  const req = requiredRawMods(p);
  if (e.metaKey !== req.meta) return false;
  if (e.ctrlKey !== req.ctrl) return false;
  if (e.altKey !== req.alt) return false;
  if (e.shiftKey !== req.shift) return false;
  return normalizeKey(e.key) === p.key;
}

/**
 * 将一次 keydown 事件转换为规范化的加速键字符串。
 * 若只按下修饰键（无主键），返回 null 表示尚未构成完整快捷键。
 */
export function eventToAccel(e: KeyboardEvent, global = false): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  // 全局注册使用物理键，避免把 ⌥+J 录成 ∆ 或 Shift+1 录成 !。
  const physical = global && /^(?:Key([A-Z])|Digit([0-9]))$/.exec(e.code);
  const key = physical ? physical[1] ?? physical[2] : normalizeKey(e.key);
  if (!key) return null;

  const tokens: string[] = [];
  // 固定 token 顺序，确保同一组合始终生成同一字符串（便于冲突比较）。
  if (isMac) {
    if (e.metaKey) tokens.push('CmdOrCtrl');
    if (e.ctrlKey) tokens.push('Ctrl');
  } else {
    if (e.ctrlKey) tokens.push('CmdOrCtrl');
    if (e.metaKey) tokens.push('Super');
  }
  if (e.altKey) tokens.push('Alt');
  if (e.shiftKey) tokens.push('Shift');
  tokens.push(key);
  return tokens.join('+');
}

/** 主键的展示文本（尽量用符号）。 */
function displayKey(key: string): string {
  return KEY_SYMBOL[key] ?? key;
}

/** 将加速键字符串格式化为用户可读文本（macOS 用符号，其它用 + 连接）。 */
export function formatAccel(accel: string): string {
  if (!accel) return '未设置';
  const p = parseAccel(accel);
  if (isMac) {
    const parts: string[] = [];
    if (p.ctrl) parts.push('⌃');
    if (p.alt) parts.push('⌥');
    if (p.shift) parts.push('⇧');
    if (p.cmdOrCtrl || p.meta) parts.push('⌘');
    parts.push(displayKey(p.key));
    return parts.join('');
  }
  const parts: string[] = [];
  if (p.cmdOrCtrl || p.ctrl) parts.push('Ctrl');
  if (p.meta) parts.push('Win');
  if (p.alt) parts.push('Alt');
  if (p.shift) parts.push('Shift');
  parts.push(displayKey(p.key));
  return parts.join('+');
}

/**
 * 将当前所有“菜单类”快捷键同步到原生菜单（触发 Rust 重建菜单）。
 * 前端处理的快捷键（如标签导航）不参与，因此不会发送。
 */
export async function syncMenuShortcuts(shortcuts: Record<string, string>, reserveControlKeys = false): Promise<void> {
  const menuMap: Record<string, string> = {};
  for (const d of SHORTCUT_DEFS) {
    if (d.owner === 'menu') {
      menuMap[d.id] = shortcuts[d.id] ?? d.defaultAccel;
    }
  }
  if (reserveControlKeys) {
    // The Windows accelerators run before WebView keydown. Leave control
    // characters (including Ctrl+C, Ctrl+W, Ctrl+S) to the foreground shell.
    menuMap['terminal-focus'] = 'true';
    for (const [id, binding] of Object.entries(menuMap)) {
      if (/^(?:CmdOrCtrl|Ctrl)\+[A-Z]$/i.test(binding)) menuMap[id] = '';
    }
  }
  try {
    await invoke('apply_shortcuts', { shortcuts: menuMap });
  } catch (err) {
    console.error('Failed to apply menu shortcuts:', err);
  }
}
