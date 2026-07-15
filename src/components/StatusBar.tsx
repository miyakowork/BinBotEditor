import { useState, useRef, useMemo } from 'react';
import { Eye, EyeOff, FileWarning } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { getLanguageName, languages } from '../utils/languages';
import { getLanguageIcon } from '../utils/fileIcons';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';

function StatusBar() {
  const activeTab = useEditorStore((s) => s.getActiveTab());
  const setLanguage = useEditorStore((s) => s.setLanguage);
  const mdLivePreview = useSettingsStore((s) => s.settings.markdownLivePreview);
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const [langDialogOpen, setLangDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeLanguageDialog = () => { setLangDialogOpen(false); setSearchTerm(''); };
  useTemporaryFocus({ active: langDialogOpen, containerRef: dialogRef, initialFocusRef: inputRef, onEscape: closeLanguageDialog });

  const filteredLanguages = useMemo(() => {
    if (!searchTerm) return languages;
    const term = searchTerm.toLowerCase();
    return languages.filter(
      (l) => l.name.toLowerCase().includes(term) || l.id.toLowerCase().includes(term)
    );
  }, [searchTerm]);

  const handleSelect = (langId: string) => {
    if (activeTab) {
      setLanguage(activeTab.id, langId);
    }
    setLangDialogOpen(false);
    setSearchTerm('');
  };

  if (!activeTab) {
    return (
      <div className="flex items-center justify-between h-6 px-3 text-xs bg-gray-100 dark:bg-[#007acc] dark:bg-opacity-0 text-gray-500 dark:text-gray-400 border-t border-gray-200 dark:border-[#2d2d2d] transition-colors duration-200" />
    );
  }

  return (
    <>
      <div className="flex items-center justify-between h-6 px-3 text-xs bg-gray-100 dark:bg-[#252526] text-gray-600 dark:text-gray-400 border-t border-gray-200 dark:border-[#2d2d2d] select-none transition-colors duration-200">
        {/* Left: 当前文件名 */}
        <div className="flex items-center min-w-0 gap-2">
          {activeTab.isMissing && (
            <span
              className="shrink-0 flex items-center gap-1 text-amber-600 dark:text-amber-400"
              title={activeTab.path || activeTab.name}
            >
              <FileWarning className="w-3.5 h-3.5" />
              文件已删除
            </span>
          )}
          <span className="truncate" title={activeTab.path || activeTab.name}>
            {activeTab.name}
          </span>
        </div>

        {/* Right: 实时预览 · 行:列 · 编码 · 语言 */}
        <div className="flex items-center gap-3 shrink-0">
          {activeTab.language === 'markdown' && (
            <FocusSafeButton
              type="button"
              restoreFocus="editor"
              onClick={() => updateSetting('markdownLivePreview', !mdLivePreview)}
              title={mdLivePreview ? '实时预览：开（点击关闭）' : '实时预览：关（点击开启）'}
              className={`flex items-center gap-1 px-1.5 py-0.5 -mx-1 rounded cursor-pointer transition-all duration-200 outline-none hover:bg-gray-200 dark:hover:bg-[#37373d] ${
                mdLivePreview
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-gray-500 dark:text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              {mdLivePreview ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>实时预览</span>
            </FocusSafeButton>
          )}
          <span className="tabular-nums transition-all duration-200">
            Ln {activeTab.cursorLine}, Col {activeTab.cursorCol}
          </span>
          <span>UTF-8</span>
          <FocusSafeButton
            type="button"
            onClick={() => setLangDialogOpen(true)}
            className="px-1.5 py-0.5 -mx-1 rounded cursor-pointer transition-all duration-200 animate-fade-in hover:bg-gray-200 dark:hover:bg-[#37373d] hover:text-gray-800 dark:hover:text-gray-200 outline-none"
          >
            {getLanguageName(activeTab.language)}
          </FocusSafeButton>
        </div>
      </div>

      {/* 语言选择居中弹窗 */}
      {langDialogOpen && (
        <FocusSafeBackdrop
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 dark:bg-black/40 animate-fade-in pb-[20vh]"
          onDismiss={closeLanguageDialog}
        >
          <div ref={dialogRef} role="dialog" aria-modal="true" className="w-[380px] max-h-[420px] bg-white dark:bg-[#252526] rounded-lg shadow-2xl border border-gray-200 dark:border-[#3c3c3c] flex flex-col overflow-hidden">
            {/* 标题 */}
            <div className="shrink-0 px-4 pt-4 pb-2">
              <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Language</h2>
            </div>

            {/* 搜索框 */}
            <div className="shrink-0 px-4 pb-2">
              <input
                ref={inputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredLanguages.length > 0) {
                    handleSelect(filteredLanguages[0].id);
                  }
                }}
                placeholder="Select language"
                className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#3c3c3c] rounded-md outline-none text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:border-blue-400 dark:focus:border-blue-500 transition-colors"
              />
            </div>

            {/* 语言列表 */}
            <ul className="flex-1 overflow-y-auto px-1 pb-2">
              {filteredLanguages.length === 0 ? (
                <li className="px-3 py-2 text-sm text-gray-400 dark:text-gray-500 italic">无匹配语言</li>
              ) : (
                filteredLanguages.map((lang) => {
                  const { Icon, color } = getLanguageIcon(lang.id);
                  return (
                  <li key={lang.id}>
                  <FocusSafeButton
                    onClick={() => handleSelect(lang.id)}
                    className={`flex w-[calc(100%-0.5rem)] items-center justify-start gap-2 mx-1 px-3 py-1.5 text-left text-sm rounded cursor-pointer transition-colors duration-100 ${
                      lang.id === activeTab.language
                        ? 'bg-blue-50 dark:bg-[#094771] text-blue-600 dark:text-blue-300 font-medium'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#2a2d2e]'
                    }`}
                  >
                    <Icon size={16} className={`shrink-0 ${color}`} />
                    <span className="min-w-0 flex-1 text-left">{lang.name}</span>
                    {lang.id === activeTab.language && (
                      <span className="text-blue-400 dark:text-blue-500">✓</span>
                    )}
                  </FocusSafeButton>
                  </li>
                  );
                })
              )}
            </ul>
          </div>
        </FocusSafeBackdrop>
      )}
    </>
  );
}

export default StatusBar;
