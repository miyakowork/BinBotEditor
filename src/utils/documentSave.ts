import type { FileTab } from '../types.ts';
import { useEditorStore } from '../store/editorStore.ts';
import { pathMutationCoordinator } from '../ai/pathMutationCoordinator.ts';
import { samePath, sameTabPath } from './filePath.ts';

interface Disk {
  saveFile(path: string, content: string, expectedContent: string): Promise<void>;
  createFile(path: string, content: string): Promise<void>;
  readSaveTarget(path: string, openPaths: string[]): Promise<string | null>;
}

type Destination = { kind: 'create' | 'saveAs'; path: string };
const state = useEditorStore.getState;
const findTab = (id: string) => state().getFileTab(id);

function checkDestination(id: string, path: string) {
  if (state().tabs.some(tab => tab.id !== id && samePath(tab.path, path))) {
    throw new Error('该文件已在其他标签中打开，请选择其他文件名。');
  }
}

// Check the baseline and commit the receipt inside the shared disk queue. A
// second queued write must see the bytes actually committed by the first.
export function createDocumentSaver(disk: Disk) {
  const pending = new Set<Promise<FileTab | undefined>>();

  async function write(tab: FileTab, destination?: Destination) {
    const path = destination?.path ?? tab.path;
    if (!path) throw new Error('尚未选择保存路径。');
    checkDestination(tab.id, path);
    const moving = !samePath(tab.path, path);

    const commit = async (target: string, expected?: string) => {
      checkDestination(tab.id, target);
      const current = findTab(tab.id);
      // The queue can resolve a rename before its caller updates the tab.
      const stillCurrent = (live: FileTab) => sameTabPath(live.path, tab.path)
        || (!moving && samePath(live.path, target));
      if (!current || !stillCurrent(current)) {
        throw new Error('保存目标已变化，请重新保存。');
      }
      if (moving && expected === undefined) {
        await disk.createFile(target, tab.content);
      } else {
        const baseline = moving ? expected : current.diskContent;
        if (baseline === undefined) throw new Error('无法确认文件版本，请另存为其他文件。');
        await disk.saveFile(target, tab.content, baseline);
      }
      const live = findTab(tab.id);
      if (!live || !stillCurrent(live)) return;
      checkDestination(tab.id, target);
      state().markSaved(tab.id, tab.content, moving ? target : undefined);
      const saved = findTab(tab.id);
      // A newer edit still needs saving. Never close or AI-rename this tab.
      return saved && !saved.isDirty && saved.content === tab.content ? saved : undefined;
    };

    if (moving && destination?.kind === 'create') {
      return pathMutationCoordinator.create(path, target => commit(target));
    }
    if (moving && destination?.kind === 'saveAs') {
      // Only the native Save As dialog can authorize replacing another file.
      // Capture its version before entering the write queue.
      const openPaths = state().tabs.flatMap(t => t.path ? [t.path] : []);
      const expected = await disk.readSaveTarget(path, openPaths);
      if (expected === null) {
        return pathMutationCoordinator.create(path, target => commit(target));
      }
      return pathMutationCoordinator.write(path, tab.content, target => commit(target, expected));
    }
    return pathMutationCoordinator.write(path, tab.content, target => commit(target));
  }

  return {
    save(tab: FileTab, destination?: Destination) {
      const task = write(tab, destination).catch(error => {
        if (!destination && samePath(findTab(tab.id)?.path, tab.path)) {
          state().setSaveError(tab.id, error instanceof Error ? error.message : String(error));
        }
        throw error;
      });
      pending.add(task);
      const done = () => pending.delete(task);
      task.then(done, done);
      return task;
    },
    async waitForSaves() {
      while (pending.size) await Promise.allSettled([...pending]);
    },
  };
}

// Timers belong to documents, not the active view. Cursor moves, reordering
// and changes to other tabs must not postpone an edit's deadline.
export function createAutoSaveScheduler(save: (tab: FileTab) => void) {
  const timers = new Map<string, {
    tab: FileTab;
    delay: number;
    timer: ReturnType<typeof setTimeout>;
  }>();

  function sync(tabs: FileTab[], delay: number) {
    const eligible = new Set<string>();
    for (const tab of tabs) {
      if (!delay || !tab.isDirty || !tab.path || tab.isMissing || tab.saveError) continue;
      eligible.add(tab.id);
      const previous = timers.get(tab.id);
      if (previous?.delay === delay && samePath(previous.tab.path, tab.path)
        && previous.tab.content === tab.content) continue;
      if (previous) clearTimeout(previous.timer);
      const timer = setTimeout(() => {
        timers.delete(tab.id);
        const current = findTab(tab.id);
        if (current?.isDirty && !current.isMissing && !current.saveError
          && samePath(current.path, tab.path) && current.content === tab.content) save(current);
      }, delay);
      timers.set(tab.id, { tab, delay, timer });
    }
    for (const [id, entry] of timers) {
      if (eligible.has(id)) continue;
      clearTimeout(entry.timer);
      timers.delete(id);
    }
  }

  return { sync, clear: () => sync([], 0) };
}

// Scratch buffers are already recoverable from a successfully persisted session.
// Discard applies only to the precise version the user reviewed.
export function nextExitTab(tabs: FileTab[], discarded: Map<string, FileTab>, sessionSaved: boolean) {
  return tabs.find(tab => {
    const previous = discarded.get(tab.id);
    if (previous && previous.content === tab.content && sameTabPath(previous.path, tab.path)) return false;
    return tab.path ? tab.isDirty : !sessionSaved;
  });
}
