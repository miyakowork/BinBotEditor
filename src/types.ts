export interface FileTab {
  kind?: 'file';
  id: string;
  name: string;         // 文件名（如 main.ts）
  path: string | null;  // 完整路径，null 表示新建未保存的文件
  content: string;      // 文件内容
  language: string;     // 语言标识（如 'javascript', 'python'）
  isDirty: boolean;     // 是否有未保存修改
  diskContent?: string; // 上一次成功读取或写入的原文，仅保留在内存中
  savedAt?: number;
  saveError?: string;
  isMissing: boolean;   // 对应的磁盘文件是否已被外部删除
  cursorLine: number;   // 光标行号
  cursorCol: number;    // 光标列号
}

export interface FileInfo {
  name: string;
  path: string;
  size: number;
  extension: string;
  lastModified: number;
  is_dir: boolean;
}


export interface DirEntry {
  name: string;
  path: string;
  is_dir: boolean;
  children?: DirEntry[];
  compact_name?: string;  // 紧凑包显示名，如 "com.example.project"
  deep_path?: string;     // 紧凑链最深层目录路径，展开时加载此路径
}
