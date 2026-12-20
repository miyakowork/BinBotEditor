import { isFormatLanguage } from '../formatters/languages.ts';

export interface SelectionRange {
  from: number;
  to: number;
}

export interface FormatRequestSnapshot {
  requestId: number;
  tabId: string;
  document: string;
}

export interface AiFilenameRequestSnapshot {
  requestId: number;
  tabId: string;
  path: string | null;
}

export function getContextMenuAvailability(
  language: string | undefined,
  selection: SelectionRange,
  isFormatting: boolean,
) {
  const hasSelection = selection.from !== selection.to;
  return {
    format: Boolean(language && isFormatLanguage(language)) && !isFormatting,
    cut: hasSelection,
    copy: hasSelection,
    paste: hasSelection,
  };
}

export function cursorTargetForContextMenu(
  selection: SelectionRange,
  position: number,
): number | null {
  const hasSelection = selection.from !== selection.to;
  if (hasSelection && position >= selection.from && position <= selection.to) {
    return null;
  }
  return position;
}

export function replacementForSelection(selection: SelectionRange, insert: string) {
  return {
    changes: { from: selection.from, to: selection.to, insert },
    selection: { anchor: selection.from + insert.length },
  };
}

export function isFormatResultCurrent(
  start: FormatRequestSnapshot,
  current: FormatRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.tabId === current.tabId
    && start.document === current.document;
}

export function isAiFilenameResultCurrent(
  start: AiFilenameRequestSnapshot,
  current: AiFilenameRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.tabId === current.tabId
    && start.path === current.path;
}

export function aiFilenameErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';
  const message = error instanceof Error ? error.message : '';

  if (/empty content/i.test(message)) return '文件内容为空，无法生成文件名';
  if (code === 'vault_locked' || code === 'vault_not_initialized') return '请先解锁 AI 保险库';
  if (code === 'vault_unlock_failed') return 'AI 保险库解锁失败';
  if (code === 'not_configured') return '请先在设置中配置 AI 服务';
  if (code === 'authentication_failed') return 'AI 服务认证失败，请检查设置';
  if (code === 'rate_limited') return 'AI 请求过于频繁，请稍后重试';
  if (code === 'insufficient_balance') return 'AI 服务额度不足，请检查服务账户';
  if (code === 'invalid_response' || /filename response|invalid filename/i.test(message)) {
    return 'AI 返回的文件名无效，请重试';
  }
  if (
    code === 'timeout'
    || code === 'service_unavailable'
    || error instanceof TypeError
  ) {
    return '暂时无法连接 AI 服务，请稍后重试';
  }
  return '文件名生成失败，请稍后重试';
}

export function formatErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';
  const message = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : '';

  if (/java/i.test(message) && /(not found|unable to locate|JAVA_HOME|install java)/i.test(message)) {
    return '未找到 Java 运行时，请安装 Java 17+ 并配置 JAVA_HOME';
  }
  if (code === 'unsupported') return '当前语言暂不支持格式化';
  if (code === 'timeout') return '格式化超时，请重试';
  if (code === 'parse') return '内容存在语法错误，无法格式化';
  if (code === 'engine') return '格式化引擎暂时不可用，请重试';
  return '格式化失败，请检查内容';
}
