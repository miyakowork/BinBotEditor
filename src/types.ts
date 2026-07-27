export interface BaseTab {
  id: string;
  name: string;         // 文件名（如 main.ts）
  kind: 'file' | 'tools';
}

export interface FileTab extends BaseTab {
  kind: 'file';
  path: string | null;  // 完整路径，null 表示新建未保存的文件
  content: string;      // 文件内容
  language: string;     // 语言标识（如 'javascript', 'python'）
  isDirty: boolean;     // 是否有未保存修改
  isMissing: boolean;   // 对应的磁盘文件是否已被外部删除
  cursorLine: number;   // 光标行号
  cursorCol: number;    // 光标列号
}

export type ToolKind = 'time' | 'curl' | 'http' | 'crypto' | 'translation';

export type CryptoWorkspace = 'encoding' | 'digest' | 'aes';
export type CryptoTransformDirection = 'encode' | 'decode';
export type CryptoEncoding = 'base64' | 'base64url' | 'hex' | 'url';
export type CryptoDigestAlgorithm = 'SHA-256' | 'SHA-384' | 'SHA-512';
export type CryptoAesDirection = 'encrypt' | 'decrypt';
export type CryptoStatus = 'idle' | 'loading' | 'success' | 'error';

export type HttpBodyKind = 'none' | 'json' | 'text' | 'form';
export type HttpRequestStatus = 'idle' | 'loading' | 'success' | 'error';

export interface HttpKeyValue {
  id: string;
  name: string;
  value: string;
  enabled: boolean;
}

export interface HttpRequestDraft {
  method: string;
  url: string;
  query: HttpKeyValue[];
  headers: HttpKeyValue[];
  bodyKind: HttpBodyKind;
  body: string;
  followRedirects: boolean;
}

export interface HttpResponseData {
  status: number;
  url: string;
  durationMs: number;
  size: number;
  truncated: boolean;
  contentType: string | null;
  bodyKind: 'text' | 'binary';
  body: string | null;
  headers: Array<{ name: string; value: string }>;
}

export interface HttpRequestState {
  draft: HttpRequestDraft;
  curlInput: string;
  importOpen: boolean;
  status: HttpRequestStatus;
  requestId: number;
  error: string;
  response: HttpResponseData | null;
}

export interface CryptoState {
  workspace: CryptoWorkspace;
  transformDirection: CryptoTransformDirection;
  encoding: CryptoEncoding;
  digestAlgorithm: CryptoDigestAlgorithm;
  aesDirection: CryptoAesDirection;
  input: string;
  password: string;
  output: string;
  status: CryptoStatus;
  requestId: number;
  error: string;
}

export interface ToolTabState {
  activeTool: ToolKind;
  timeInput: string;
  curlInput: string;
  http: HttpRequestState;
  crypto: CryptoState;
  translationInput: string;
  translationOutput: string;
  translationSourceLanguage: string;
  translationTargetLanguage: string;
}

export interface ToolTab extends BaseTab {
  kind: 'tools';
  toolNumber: number;
  state: ToolTabState;
}

export type Tab = FileTab | ToolTab;
export type TabWorkspace = 'files' | 'tools';

export const isFileTab = (tab: Tab | undefined): tab is FileTab => tab?.kind === 'file';
export const isToolTab = (tab: Tab | undefined): tab is ToolTab => tab?.kind === 'tools';
export const getTabWorkspace = (tab: Tab): TabWorkspace => (
  tab.kind === 'file' ? 'files' : 'tools'
);

export interface FileInfo {
  name: string;
  path: string;
  size: number;
  extension: string;
  lastModified: number;
  is_dir: boolean;
}

export type ThemeMode = 'light' | 'dark';

export interface DirEntry {
  name: string;
  path: string;
  is_dir: boolean;
  children?: DirEntry[];
  compact_name?: string;  // 紧凑包显示名，如 "com.example.project"
  deep_path?: string;     // 紧凑链最深层目录路径，展开时加载此路径
}
