import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { FileInfo, DirEntry } from '../types';
import type { SearchPage } from './globalSearch';
import { detectLanguage } from './languages';

/**
 * Open a file dialog and return the selected file path
 */
export async function pickFileToOpen(): Promise<string | null> {
  const result = await open({
    multiple: false,
    filters: [
      {
        name: 'All Supported Files',
        extensions: ['md', 'json', 'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'html', 'htm', 'css', 'scss', 'txt', 'log', 'xml', 'yaml', 'yml', 'toml', 'rs', 'go', 'c', 'cpp', 'h', 'hpp'],
      },
      {
        name: 'All Files',
        extensions: ['*'],
      },
    ],
  });
  if (typeof result === 'string') return result;
  return null;
}

/**
 * Open a save dialog and return the selected file path
 */
export async function pickFileToSave(defaultName?: string): Promise<string | null> {
  const result = await save({
    defaultPath: defaultName,
    filters: [
      {
        name: 'All Files',
        extensions: ['*'],
      },
    ],
  });
  return result || null;
}

/**
 * Read file content from disk via Tauri command
 */
export async function readFile(path: string): Promise<string> {
  return await invoke<string>('file_read', { path });
}

export function readSaveTarget(path: string, openPaths: string[]): Promise<string | null> {
  return invoke('read_save_target', { path, openPaths });
}

/**
 * Save file content to disk via Tauri command
 */
export async function saveFile(path: string, content: string, expectedContent: string): Promise<void> {
  await invoke<void>('file_save', { path, content, expectedContent });
}

/**
 * 在指定路径创建新文件（若已存在则报错）。父目录不存在时自动创建。
 */
export async function createFile(path: string, content: string = ''): Promise<void> {
  await invoke<void>('create_file', { path, content });
}

/**
 * 在系统文件管理器（访达/资源管理器）中显示指定文件
 */
export async function revealInFileManager(path: string): Promise<void> {
  await invoke<void>('reveal_in_file_manager', { path });
}

/** Permanently delete a file or recursively delete a directory. */
export async function deletePath(path: string): Promise<void> {
  await invoke<void>('delete_path', { path });
}

/** Rename a file or directory within its current parent directory. */
export async function renamePath(path: string, newName: string): Promise<string> {
  return await invoke<string>('rename_path', { path, newName });
}

/**
 * Get file metadata
 */
export async function getFileInfo(path: string): Promise<FileInfo> {
  return await invoke<FileInfo>('file_get_info', { path });
}

/**
 * Check whether a file path still exists on disk.
 */
export async function fileExists(path: string): Promise<boolean> {
  return await invoke<boolean>('file_exists', { path });
}

/**
 * Open a file and return its data ready for a new tab
 */
export async function openFile(path: string) {
  const content = await readFile(path);
  const language = detectLanguage(path, content);
  const name = path.split(/[\\/]/).pop() || 'untitled';
  return { name, path, content, language };
}

/**
 * Open a folder picker dialog and return the selected folder path
 */
export async function pickFolder(): Promise<string | null> {
  const result = await open({
    directory: true,
    multiple: false,
  });
  if (typeof result === 'string') return result;
  return null;
}

/**
 * List directory tree structure via Tauri command
 */
export async function listDirectory(path: string): Promise<DirEntry[]> {
  return await invoke<DirEntry[]>('list_directory', { path });
}

/**
 * 确保默认工作目录（用户主目录下的 binbot_editor）存在并返回其绝对路径。
 * 目录不存在时会自动创建。
 */
export async function ensureDefaultFolder(): Promise<string> {
  return await invoke<string>('ensure_default_folder');
}

/**
 * List all available system fonts via Tauri command
 */
export async function listSystemFonts(): Promise<string[]> {
  return await invoke<string[]>('list_system_fonts');
}

/**
 * Search files recursively in a folder for text content
 */
export async function searchFiles(
  rootPath: string,
  query: string,
  caseSensitive = false,
): Promise<SearchPage> {
  return await invoke<SearchPage>('search_files', {
    rootPath,
    query,
    caseSensitive,
  });
}
