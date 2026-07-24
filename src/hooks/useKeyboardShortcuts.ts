import { useEffect } from 'react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { eventMatchesAccel } from '../utils/shortcuts';

/**
 * 处理未被原生 Tauri 菜单覆盖的前端快捷键（标签导航）。
 *
 * 文件/保存/关闭标签/搜索/切换主题等由原生菜单加速键处理（见 src-tauri），
 * 其绑定可在设置中修改并通过重建菜单生效；此处仅处理没有菜单项的命令：
 *  - 下一个标签（默认 Ctrl+Tab）
 *  - 上一个标签（默认 Ctrl+Shift+Tab）
 *
 * 绑定统一从设置中的快捷键注册表读取，用户可自定义。
 */
export function useKeyboardShortcuts() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const { tabs, activeTabId, activeWorkspace, setActiveTab } = useEditorStore.getState();
      const workspaceTabs = tabs.filter((tab) => (
        activeWorkspace === 'files' ? tab.kind === 'file' : tab.kind === 'tools'
      ));
      if (workspaceTabs.length < 2) return;

      const idx = workspaceTabs.findIndex((t) => t.id === activeTabId);
      if (idx === -1) return;

      const shortcuts = useSettingsStore.getState().settings.shortcuts;
      const nextAccel = shortcuts['next-tab'];
      const prevAccel = shortcuts['prev-tab'];

      // 先匹配“上一个”（含 Shift），避免与“下一个”产生歧义。
      if (prevAccel && eventMatchesAccel(e, prevAccel)) {
        e.preventDefault();
        setActiveTab(workspaceTabs[(idx - 1 + workspaceTabs.length) % workspaceTabs.length].id);
        return;
      }
      if (nextAccel && eventMatchesAccel(e, nextAccel)) {
        e.preventDefault();
        setActiveTab(workspaceTabs[(idx + 1) % workspaceTabs.length].id);
        return;
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
