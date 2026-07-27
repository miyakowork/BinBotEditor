import type { CryptoState, HttpKeyValue, Tab, ToolTab, ToolTabState } from '../types.ts';

let nextToolId = 1;
let nextHttpRowId = 1;

export function createHttpKeyValue(name = '', value = '', enabled = true): HttpKeyValue {
  return {
    id: `http-row-${nextHttpRowId++}`,
    name,
    value,
    enabled,
  };
}

export function createHttpRequestState(): ToolTabState['http'] {
  return {
    draft: {
      method: 'GET',
      url: '',
      query: [],
      headers: [],
      bodyKind: 'none',
      body: '',
      followRedirects: true,
    },
    curlInput: '',
    importOpen: false,
    status: 'idle',
    requestId: 0,
    error: '',
    response: null,
  };
}

export function createCryptoState(): CryptoState {
  return {
    workspace: 'encoding',
    transformDirection: 'encode',
    encoding: 'base64',
    digestAlgorithm: 'SHA-256',
    aesDirection: 'encrypt',
    input: '',
    password: '',
    output: '',
    status: 'idle',
    requestId: 0,
    error: '',
  };
}

function createToolTabState(): ToolTabState {
  return {
    activeTool: 'time',
    timeInput: '',
    curlInput: '',
    http: createHttpRequestState(),
    crypto: createCryptoState(),
    translationInput: '',
    translationOutput: '',
    translationSourceLanguage: '',
    translationTargetLanguage: 'en',
  };
}

function lowestAvailableToolNumber(tabs: Tab[]): number {
  const used = new Set(
    tabs.flatMap((tab) => tab.kind === 'tools' ? [tab.toolNumber] : []),
  );
  let candidate = 1;
  while (used.has(candidate)) candidate += 1;
  return candidate;
}

export function createToolTab(tabs: Tab[]): ToolTab {
  const toolNumber = lowestAvailableToolNumber(tabs);
  return {
    kind: 'tools',
    id: `tool-${nextToolId++}-${Date.now()}`,
    name: `常用工具 ${toolNumber}`,
    toolNumber,
    state: createToolTabState(),
  };
}

export function updateToolTab(
  tabs: Tab[],
  id: string,
  patch: Partial<ToolTabState>,
): Tab[] {
  const index = tabs.findIndex((tab) => tab.id === id && tab.kind === 'tools');
  if (index < 0) return tabs;
  const current = tabs[index] as ToolTab;
  const next = [...tabs];
  next[index] = { ...current, state: { ...current.state, ...patch } };
  return next;
}
