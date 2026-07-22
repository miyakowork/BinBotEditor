export const MIN_TOOL_TABS = 1;
export const MAX_TOOL_TABS = 20;
export const DEFAULT_MAX_TOOL_TABS = 5;

export function normalizeMaxToolTabs(value: unknown): number {
  if (value === null || value === undefined || value === '') return DEFAULT_MAX_TOOL_TABS;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_MAX_TOOL_TABS;
  return Math.min(MAX_TOOL_TABS, Math.max(MIN_TOOL_TABS, Math.floor(numeric)));
}
