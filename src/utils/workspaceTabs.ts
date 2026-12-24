import type { FileTab } from '../types.ts';

export const toolNames = {
  json: 'JSON 格式化',
  diff: '文本对比',
  timestamp: '时间戳转换',
  url: 'URL 编解码',
  base64: 'Base64 编解码',
  regex: '正则测试',
  uuid: 'UUID 生成',
  color: '颜色转换',
} as const;
export type ToolId = keyof typeof toolNames;
export type TerminalStatus = 'starting' | 'running' | 'exited' | 'error';
export type WorkspaceTarget = 'launcher' | 'terminal' | ToolId;

type UtilityTab = { id: string; name: string; path: null } & (
  | { kind: 'launcher' }
  | { kind: 'terminal'; directory: string | null; status: TerminalStatus }
  | { kind: 'tool'; tool: ToolId }
);

export type WorkspaceTab = FileTab | UtilityTab;

export function isFileTab(tab?: WorkspaceTab): tab is FileTab {
  return tab != null && (tab.kind === undefined || tab.kind === 'file');
}

export function hasLiveShell(tab: WorkspaceTab) {
  return tab.kind === 'terminal' && (tab.status === 'starting' || tab.status === 'running');
}

// The user may have confirmed several sessions at once. Never extend that
// decision to a shell that started while the dialog was open.
export function hasUnreviewedShell(current: WorkspaceTab[], reviewed: WorkspaceTab[]) {
  const ids = new Set(reviewed.filter(hasLiveShell).map(tab => tab.id));
  return current.some(tab => hasLiveShell(tab) && !ids.has(tab.id));
}

export const shellName = typeof navigator !== 'undefined' && /^Win/i.test(navigator.platform)
  ? 'PowerShell' : 'zsh';
