import { conflictCandidate, splitFileName } from './filename.ts';
import { createPathMutationCoordinator, pathMutationCoordinator } from './pathMutationCoordinator.ts';

export interface AutoFilenameSnapshot {
  tabId: string;
  path: string | null;
  name: string;
  content: string;
  language: string;
}

export interface AutoFilenameSettings {
  enabled: boolean;
  providerId: string;
  modelId: string;
  maxChars: number;
}

interface CurrentTab {
  id: string;
  path: string | null;
  name: string;
}

export interface AutoFilenameDependencies<Tree = unknown> {
  pathMutations?: ReturnType<typeof createPathMutationCoordinator>;
  getSettings(): AutoFilenameSettings;
  isSelectionCurrent(providerId: string, modelId: string): boolean;
  getTab(tabId: string): CurrentTab | undefined;
  generateFilenameSuggestion(input: {
    providerId: string;
    modelId: string;
    language: string;
    currentName: string;
    content: string;
    maxChars: number;
  }): Promise<string>;
  fileExists(path: string): Promise<boolean>;
  renamePath(path: string, newName: string): Promise<string>;
  renameOpenPaths(oldPath: string, newPath: string, renamedDirectory: boolean): void;
  getOpenedFolder(): string | null;
  getShowHidden(): boolean;
  listDirectory(path: string, showHidden: boolean): Promise<Tree>;
  refreshFolderTree(tree: Tree): void;
  notify(message: string, error?: unknown): void;
}

function directoryOf(path: string): string {
  const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return separator < 0 ? '' : path.slice(0, separator);
}

function joinPath(directory: string, name: string): string {
  const separator = directory.includes('\\') && !directory.includes('/') ? '\\' : '/';
  return directory ? `${directory}${separator}${name}` : name;
}

function belongsToFolder(path: string, folder: string): boolean {
  const normalizedFolder = folder.replace(/[\\/]+$/, '');
  return path === normalizedFolder || path.startsWith(`${normalizedFolder}/`) || path.startsWith(`${normalizedFolder}\\`);
}

function isUntitledName(name: string): boolean {
  const base = splitFileName(name).base;
  return base === 'untitled' || base === '未命名' || /^未命名\d{14}$/.test(base);
}

export function createAutoFilenameCoordinator<Tree = unknown>(dependencies: AutoFilenameDependencies<Tree>) {
  const inFlight = new Map<string, symbol>();
  const pathMutations = dependencies.pathMutations ?? pathMutationCoordinator;

  const isCurrent = (
    snapshot: AutoFilenameSnapshot,
    token: symbol,
    selection?: Pick<AutoFilenameSettings, 'providerId' | 'modelId'> | null,
  ): boolean => {
    if (!snapshot.path || inFlight.get(`${snapshot.tabId}:${snapshot.path}`) !== token) return false;
    if (selection && !dependencies.isSelectionCurrent(selection.providerId, selection.modelId)) {
      return false;
    }
    const tab = dependencies.getTab(snapshot.tabId);
    return Boolean(
      tab
      && tab.id === snapshot.tabId
      && tab.path === snapshot.path
      && isUntitledName(tab.name)
    );
  };

  return {
    async afterSuccessfulSave(snapshot: AutoFilenameSnapshot): Promise<void> {
      if (!snapshot.path || !isUntitledName(snapshot.name)) return;

      const key = `${snapshot.tabId}:${snapshot.path}`;
      if (inFlight.has(key)) return;
      const token = Symbol(key);
      inFlight.set(key, token);
      let renamed = false;
      let settings: AutoFilenameSettings | null = null;

      try {
        settings = dependencies.getSettings();
        if (!settings.enabled) return;
        const currentSettings = dependencies.getSettings();
        if (
          currentSettings.providerId !== settings.providerId
          || currentSettings.modelId !== settings.modelId
        ) return;
        settings = currentSettings;
        if (!settings.enabled || !isCurrent(snapshot, token, settings)) return;
        const suggestedName = await dependencies.generateFilenameSuggestion({
          providerId: settings.providerId,
          modelId: settings.modelId,
          language: snapshot.language,
          currentName: snapshot.name,
          content: snapshot.content,
          maxChars: settings.maxChars,
        });
        if (!isCurrent(snapshot, token, settings)) return;

        const directory = directoryOf(snapshot.path);
        let attempt = 1;
        let candidate = conflictCandidate(suggestedName, attempt);
        while (await dependencies.fileExists(joinPath(directory, candidate))) {
          if (!isCurrent(snapshot, token, settings)) return;
          candidate = conflictCandidate(suggestedName, ++attempt);
        }
        if (!isCurrent(snapshot, token, settings)) return;

        const destinationPath = joinPath(directory, candidate);
        const newPath = await pathMutations.rename(
          snapshot.path,
          destinationPath,
          (currentPath) => isCurrent(snapshot, token, settings)
            ? dependencies.renamePath(currentPath, candidate)
            : Promise.resolve(null),
        );
        if (newPath === null) return;
        renamed = true;
        dependencies.renameOpenPaths(snapshot.path, newPath, false);

        const folder = dependencies.getOpenedFolder();
        if (folder && belongsToFolder(newPath, folder)) {
          const tree = await dependencies.listDirectory(folder, dependencies.getShowHidden());
          dependencies.refreshFolderTree(tree);
        }
      } catch (error) {
        const code = (error as { code?: string } | null)?.code;
        if (renamed) {
          dependencies.notify('文件已自动重命名，但文件树刷新失败', error);
        } else if (
          (code === 'vault_locked' || code === 'vault_not_initialized')
          && isCurrent(snapshot, token, settings)
        ) {
          dependencies.notify('AI 保险库未解锁，已跳过自动命名');
        } else if (
          code !== 'not_configured'
          && isCurrent(snapshot, token, settings)
        ) {
          dependencies.notify('自动生成文件名失败', error);
        }
      } finally {
        if (inFlight.get(key) === token) inFlight.delete(key);
      }
    },
  };
}
