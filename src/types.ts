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

export type ToolKind = 'time' | 'curl' | 'translation';

export interface ToolTabState {
  activeTool: ToolKind;
  timeInput: string;
  curlInput: string;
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
