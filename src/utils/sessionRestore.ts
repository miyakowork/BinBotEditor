import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { readFile, listDirectory } from './fileOps';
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

/**
 * 从 localStorage 恢复上次的会话：文件夹树、标签页、活动标签。
 * 所有磁盘操作都做容错处理，文件或文件夹可能已被删除/移动。
 */
export async function restoreSession() {
  const raw = localStorage.getItem('editorSession');
  if (!raw) return;

  let session: SavedSession;
  try {
    session = JSON.parse(raw);
  } catch {
    // JSON 解析失败，忽略
    return;
  }

  const store = useEditorStore.getState();

  // 恢复文件夹
  if (session.folderPath) {
    try {
      const showHidden = useSettingsStore.getState().settings.showHidden;
      const tree = await listDirectory(session.folderPath, showHidden);
      store.openFolder(session.folderPath, tree);
    } catch {
      // 文件夹可能已被删除，忽略
    }
  }

  // 恢复标签页
  if (Array.isArray(session.tabs)) {
    for (const tab of session.tabs) {
      if (tab.path) {
        try {
          const content = await readFile(tab.path);
          store.addTab({
            name: tab.name,
            path: tab.path,
            content,
            language: tab.language || detectLanguage(tab.path, content),
          });
          // 恢复光标位置（针对刚添加的标签）
          const currentTabs = useEditorStore.getState().tabs;
          const addedTab = currentTabs[currentTabs.length - 1];
          if (addedTab) {
            store.updateCursor(addedTab.id, tab.cursorLine || 1, tab.cursorCol || 1);
          }
        } catch {
          // 文件可能已被删除，跳过
        }
      } else if (tab.content !== undefined) {
        // untitled 文件，恢复内容
        store.addTab({
          name: tab.name || 'untitled',
          path: null,
          content: tab.content,
          language: tab.language || 'plaintext',
        });
      }
    }
  }

  // 恢复活动标签（用索引而非 id，因为 id 是运行时生成的）
  if (typeof session.activeTabIndex === 'number' && session.activeTabIndex >= 0) {
    const currentTabs = useEditorStore.getState().tabs;
    if (session.activeTabIndex < currentTabs.length) {
      store.setActiveTab(currentTabs[session.activeTabIndex].id);
    }
  }
}
