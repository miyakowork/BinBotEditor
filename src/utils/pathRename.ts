import { joinPath, relativeToFolder, samePath } from './filePath.ts';

export function validatePathName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return '名称不能为空';
  if (trimmed === '.' || trimmed === '..') return '名称不能是 . 或 ..';
  if (name.includes('/') || name.includes('\\')) return '名称不能包含路径分隔符';
  return null;
}

export function migrateRenamedPath(
  candidatePath: string,
  oldPath: string,
  newPath: string,
  renamedDirectory: boolean,
): string | null {
  if (samePath(candidatePath, oldPath)) return newPath;
  if (!renamedDirectory) return null;
  const suffix = relativeToFolder(candidatePath, oldPath);
  return suffix ? joinPath(newPath, suffix) : null;
}
