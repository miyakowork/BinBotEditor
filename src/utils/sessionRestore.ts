import { useEditorStore, saveSession } from '../store/editorStore';
import { readFile } from './fileOps';
import { detectLanguage } from './languages';

interface SavedTab {
  name: string;
  path: string | null;
  language: string;
  cursorLine: number;
  cursorCol: number;
  content?: string;
}

interface SavedSession {
  tabs: SavedTab[];
  activeTabIndex: number;
  folderPath: string | null;
}

export interface CriticalSessionRestore {
  session: SavedSession | null;
  activeLanguage: string | null;
  activeRestored: boolean;
  folderPath: string | null;
}

function readSavedSession(): SavedSession | null {
  const raw = localStorage.getItem('editorSession');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SavedSession;
    return Array.isArray(parsed.tabs) ? parsed : null;
  } catch {
    return null;
  }
}

async function restoreTab(tab: SavedTab, index: number, activate: boolean): Promise<boolean> {
  try {
    const content = tab.path
      ? await readFile(tab.path)
      : tab.content;
    if (content === undefined) return false;

    useEditorStore.getState().insertRestoredTab(index, {
      name: tab.name || 'untitled',
      path: tab.path,
      content,
      language: tab.language || (tab.path ? detectLanguage(tab.path, content) : 'plaintext'),
      cursorLine: tab.cursorLine || 1,
      cursorCol: tab.cursorCol || 1,
    }, activate);
    return true;
  } catch {
    return false;
  }
}

/** Restore only the active tab so startup is not blocked by every open file. */
export async function restoreCriticalSession(): Promise<CriticalSessionRestore> {
  const session = readSavedSession();
  if (!session) {
    return { session: null, activeLanguage: null, activeRestored: false, folderPath: null };
  }

  const activeIndex = session.activeTabIndex;
  const activeTab = activeIndex >= 0 ? session.tabs[activeIndex] : undefined;
  const activeRestored = activeTab
    ? await restoreTab(activeTab, activeIndex, true)
    : false;

  return {
    session,
    activeLanguage: activeRestored
      ? useEditorStore.getState().getActiveFileTab()?.language ?? null
      : null,
    activeRestored,
    folderPath: session.folderPath,
  };
}

/** Restore non-critical tabs after the main window has already been revealed. */
export async function restoreRemainingSession(restore: CriticalSessionRestore): Promise<void> {
  const { session } = restore;
  if (!session) return;

  for (let index = 0; index < session.tabs.length; index += 1) {
    if (restore.activeRestored && index === session.activeTabIndex) continue;
    await restoreTab(session.tabs[index], index, false);
  }
  saveSession(useEditorStore.getState());
}
