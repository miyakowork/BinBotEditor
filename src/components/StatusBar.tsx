import { useState, useRef, useMemo } from 'react';
import { FileWarning } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { getLanguageName, languages } from '../utils/languages';
import { getLanguageIcon } from '../utils/fileIcons';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';

function StatusBar() {
  const activeTab = useEditorStore((s) => s.getActiveTab());
  const setLanguage = useEditorStore((s) => s.setLanguage);
  const [langDialogOpen, setLangDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const closeLanguageDialog = () => { setLangDialogOpen(false); setSearchTerm(''); };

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
      <div className="flex items-center justify-between h-6 px-3 text-xs bg-sidebar text-muted-foreground border-t border-border transition-colors duration-200" />
    );
  }

  return (
    <>
      <div className="flex items-center justify-between h-6 px-3 text-xs bg-sidebar text-muted-foreground border-t border-border select-none transition-colors duration-200">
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

        {/* Right: 行:列 · 编码 · 语言 */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="tabular-nums transition-all duration-200">
            Ln {activeTab.cursorLine}, Col {activeTab.cursorCol}
          </span>
          <span>UTF-8</span>
          <FocusSafeButton
            type="button"
            onClick={() => setLangDialogOpen(true)}
            variant="ghost"
            aria-haspopup="dialog"
            className="-mx-1 rounded px-1.5 py-0.5"
          >
            {getLanguageName(activeTab.language)}
          </FocusSafeButton>
        </div>
      </div>

      {/* 语言选择居中弹窗 */}
      {langDialogOpen && (
        <Dialog open onOpenChange={(open) => { if (!open) closeLanguageDialog(); }}>
          <DialogContent initialFocus={inputRef} className="flex max-h-[min(420px,80vh)] w-[380px] flex-col overflow-hidden">
            <DialogTitle className="shrink-0 px-4 pb-3 pt-4 text-sm font-semibold">选择语言</DialogTitle>

            {/* 搜索框 */}
            <div className="shrink-0 px-4 pb-2">
              <Input
                ref={inputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (!e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229 && e.key === 'Enter' && filteredLanguages.length > 0) {
                    handleSelect(filteredLanguages[0].id);
                  }
                }}
                aria-label="搜索语言"
                placeholder="搜索语言…"
                className="w-full"
              />
            </div>

            {/* 语言列表 */}
            <ul className="flex-1 overflow-y-auto px-1 pb-2">
              {filteredLanguages.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted-foreground italic">无匹配语言</li>
              ) : (
                filteredLanguages.map((lang) => {
                  const { Icon, color } = getLanguageIcon(lang.id);
                  return (
                    <li key={lang.id}>
                      <FocusSafeButton
                        variant="ghost"
                        aria-current={lang.id === activeTab.language}
                        onClick={() => handleSelect(lang.id)}
                        className={`flex w-[calc(100%-0.5rem)] items-center justify-start gap-2 mx-1 px-3 py-1.5 text-left text-sm rounded cursor-pointer transition-colors duration-100 ${
                          lang.id === activeTab.language
                            ? 'bg-accent text-accent-foreground font-medium'
                            : 'text-foreground hover:bg-secondary'
                        }`}
                      >
                        <Icon size={16} className={`shrink-0 ${color}`} />
                        <span className="min-w-0 flex-1 text-left">{lang.name}</span>
                        {lang.id === activeTab.language && (
                          <span className="text-primary">✓</span>
                        )}
                      </FocusSafeButton>
                    </li>
                  );
                })
              )}
            </ul>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export default StatusBar;
