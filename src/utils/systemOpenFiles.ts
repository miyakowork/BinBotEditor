import { pathKey } from './filePath.ts';

export type SystemOpenPathKind = 'file' | 'directory';

export interface SystemOpenPathDependencies<FileData> {
  getPathKind: (path: string) => Promise<SystemOpenPathKind>;
  openFile: (path: string) => Promise<FileData>;
  addTab: (file: FileData) => void;
  openFolder: (path: string) => Promise<void>;
  onError?: (path: string, error: unknown) => void;
}

export async function openSystemPaths<FileData>(
  paths: string[],
  dependencies: SystemOpenPathDependencies<FileData>,
): Promise<void> {
  const seen = new Set<string>();

  for (const path of paths) {
    if (!path) continue;
    const key = pathKey(path);
    if (seen.has(key)) continue;
    seen.add(key);

    try {
      const kind = await dependencies.getPathKind(path);
      if (kind === 'directory') {
        await dependencies.openFolder(path);
        continue;
      }
      const file = await dependencies.openFile(path);
      dependencies.addTab(file);
    } catch (error) {
      dependencies.onError?.(path, error);
    }
  }
}
