export interface SystemOpenFileDependencies<FileData> {
  openFile: (path: string) => Promise<FileData>;
  addTab: (file: FileData) => void;
  onError?: (path: string, error: unknown) => void;
}

export async function openSystemFilePaths<FileData>(
  paths: string[],
  dependencies: SystemOpenFileDependencies<FileData>,
): Promise<void> {
  const seen = new Set<string>();

  for (const path of paths) {
    if (!path || seen.has(path)) continue;
    seen.add(path);

    try {
      const file = await dependencies.openFile(path);
      dependencies.addTab(file);
    } catch (error) {
      dependencies.onError?.(path, error);
    }
  }
}
