import { useEffect, useRef, useState, useMemo } from 'react';
import { FileWarning } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { getLanguageName, languages } from '../utils/languages';
import { getLanguageIcon } from '../utils/fileIcons';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';

function formatSavedTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function StatusBar() {
  const workspace = useEditorStore(s => s.tabs.find(tab => tab.id === s.activeTabId));
  const activeTab = useEditorStore((s) => s.getActiveTab());
  const setLanguage = useEditorStore((s) => s.setLanguage);
  const [langDialogOpen, setLangDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [expired, setExpired] = useState<number>();
  const savedAt = activeTab?.savedAt;
  const inputRef = useRef<HTMLInputElement>(null);
  const closeLanguageDialog = () => { setLangDialogOpen(false); setSearchTerm(''); };

  // 只有当前文档的写入回执可以触发提示，切换标签或继续输入不会触发。
  useEffect(() => {
    if (!savedAt) return;
    const timer = setTimeout(() => setExpired(savedAt), Math.max(0, savedAt + 2000 - Date.now()));
    return () => clearTimeout(timer);
  }, [savedAt]);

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
    const status = workspace?.kind === 'terminal' ? workspace.status : undefined;
    const label = status ? { starting: '正在启动', running: '运行中', exited: '已退出', error: '终端异常' }[status] : '就绪';
    return (
      <div className="flex items-center justify-between h-7 px-3 text-[11.5px] bg-card text-muted-foreground border-t border-border select-none">
        {workspace && (
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <i className={`h-[7px] w-[7px] rounded-full ${status === 'error' ? 'bg-destructive' : status === 'exited' ? 'bg-muted-foreground' : 'bg-primary'}`} />
            {label}
          </span>
        )}
      </div>
    );
  }

  const stateNode = activeTab.isMissing ? (
    <span className="inline-flex items-center gap-1.5 text-destructive">
      <FileWarning className="w-3.5 h-3.5" />
      文件已删除
    </span>
  ) : activeTab.saveError ? (
    <span className="inline-flex items-center gap-1.5 text-destructive" title={activeTab.saveError}>
      <FileWarning className="h-3 w-3" />
      保存失败
    </span>
  ) : !activeTab.isDirty && savedAt && savedAt !== expired && Date.now() - savedAt < 2000 ? (
    <span className="inline-flex items-center gap-1.5 text-foreground">
      <i className="h-[7px] w-[7px] rounded-full bg-primary shadow-[var(--glow)] animate-save-pulse" />
      已保存 {formatSavedTime(savedAt)}
    </span>
  ) : activeTab.isDirty ? (
    <span className="inline-flex items-center gap-1.5 text-foreground">
      <i className="h-[7px] w-[7px] rounded-full border-[1.5px] border-current" />
      未保存
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-foreground">
      <i className="h-[7px] w-[7px] rounded-full bg-primary shadow-[var(--glow)]" />
      就绪
    </span>
  );

  return (
    <>
      <div className="flex items-center justify-between h-7 px-3 text-[11.5px] bg-card text-muted-foreground border-t border-border select-none">
        {/* Left: 状态读数（三项之一） */}
        <div className="flex items-center min-w-0 gap-2" title={activeTab.path || activeTab.name}>
          {stateNode}
        </div>

        {/* Right: 行:列 · 语言 */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="tabular-nums text-muted-foreground">
            行 {activeTab.cursorLine}，列 {activeTab.cursorCol}
          </span>
          <FocusSafeButton
            type="button"
            onClick={() => setLangDialogOpen(true)}
            variant="ghost"
            aria-haspopup="dialog"
            className="-mx-1 h-5 rounded px-1.5 py-0 text-[11.5px] text-foreground hover:bg-muted hover:text-foreground"
          >
            {getLanguageName(activeTab.language)}
          </FocusSafeButton>
        </div>
      </div>

      {/* 语言选择居中弹窗 */}
      {langDialogOpen && (
        <Dialog open onOpenChange={(open) => { if (!open) closeLanguageDialog(); }}>
          <DialogContent initialFocus={inputRef} className="flex max-h-[min(420px,80vh)] w-[380px] flex-col overflow-hidden p-0">
            <DialogTitle className="shrink-0 px-4 pb-3 pt-4 text-[15px] font-semibold">选择语言</DialogTitle>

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
            <ul className="flex-1 overflow-y-auto px-1.5 pb-2">
              {filteredLanguages.length === 0 ? (
                <li className="px-3 py-2 text-sm text-muted-foreground italic">无匹配语言</li>
              ) : (
                filteredLanguages.map((lang) => {
                  const { Icon } = getLanguageIcon(lang.id);
                  return (
                    <li key={lang.id}>
                      <FocusSafeButton
                        variant="ghost"
                        aria-current={lang.id === activeTab.language}
                        onClick={() => handleSelect(lang.id)}
                        className={`flex w-full items-center justify-start gap-2 px-2.5 py-1.5 text-left text-[13px] rounded cursor-pointer transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] ${
                          lang.id === activeTab.language
                            ? 'bg-secondary text-foreground font-medium'
                            : 'text-foreground hover:bg-muted'
                        }`}
                      >
                        <Icon size={16} className="shrink-0" />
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
