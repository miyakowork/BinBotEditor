import { useState, useRef } from 'react';
import { X } from 'lucide-react';
import { languages, type LanguageConfig } from '../utils/languages';
import { getLanguageIcon } from '../utils/fileIcons';
import { pickFolder } from '../utils/fileOps';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput,
  ComboboxItem, ComboboxList, ComboboxTrigger, ComboboxValue,
} from './ui/combobox';
import FocusSafeButton from './ui/FocusSafeButton';

interface NewFileDialogProps {
  onConfirm: (name: string, language: string, dir: string | null) => Promise<void>;
  onCancel: () => void;
  /** 新文件的默认存放目录（已打开的文件夹，或设置中的默认工作目录） */
  defaultDir?: string | null;
  initialBaseName?: string;
  initialLanguage?: string;
}

/** 根据语言 id 获取默认扩展名（取 extensions 数组第一项，plaintext 无扩展名） */
function getDefaultExt(langId: string): string {
  if (langId === 'plaintext') return '';
  const lang = languages.find((l) => l.id === langId);
  return lang?.extensions[0] || '';
}

function NewFileDialog({
  onConfirm,
  onCancel,
  defaultDir = null,
  initialBaseName = 'untitled',
  initialLanguage = 'markdown',
}: NewFileDialogProps) {
  const [baseName, setBaseName] = useState(initialBaseName);
  const [selectedLang, setSelectedLang] = useState(initialLanguage);
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [targetDir, setTargetDir] = useState<string | null>(defaultDir);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  // 当前语言对应的扩展名（只读）
  const ext = getDefaultExt(selectedLang);

  const handleCancel = () => {
    if (!submitting) onCancel();
  };

  // 文件名输入框只允许输入名称（不允许包含 "."）
  const handleBaseNameChange = (value: string) => {
    // 过滤掉 "." 字符，防止用户手动输入扩展名
    setBaseName(value.replace(/\./g, ''));
    setSubmitError(null);
  };

  const handleSelectLang = (langId: string) => {
    setSelectedLang(langId);
    setSubmitError(null);
    nameInputRef.current?.focus();
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!targetDir) {
      setSubmitError('请选择文件的存放位置。');
      return;
    }

    const name = (baseName.trim() || 'untitled') + ext;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onConfirm(name, selectedLang, targetDir);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setSubmitError(message || '创建文件失败，请重试。');
    } finally {
      setSubmitting(false);
    }
  };

  // 选择新文件的存放目录
  const handlePickDir = async () => {
    const dir = await pickFolder();
    if (dir) {
      setTargetDir(dir);
      setSubmitError(null);
    }
  };

  const selectedLanguage = languages.find((language) => language.id === selectedLang);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) handleCancel(); }}>
      <DialogContent initialFocus={nameInputRef} className="w-[420px]">
        <div className="flex items-center justify-between px-5 pt-5">
          <DialogTitle className="text-[15px] font-semibold">新建文件</DialogTitle>
          <FocusSafeButton
            aria-label="关闭"
            disabled={submitting}
            onClick={handleCancel}
            variant="ghost"
            size="icon"
            className="-mr-2"
          >
            <X className="h-4 w-4" />
          </FocusSafeButton>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
        >
          <div className="space-y-4 px-5 pb-4 pt-3">
            {/* 文件名 */}
            <div>
              <label htmlFor="new-file-name" className="mb-1.5 block text-xs text-muted-foreground">文件名</label>
              <div className="flex overflow-hidden rounded border border-input bg-transparent transition-colors duration-[var(--motion-base)] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25">
                <Input
                  ref={nameInputRef}
                  id="new-file-name"
                  type="text"
                  value={baseName}
                  onChange={(e) => handleBaseNameChange(e.target.value)}
                  aria-describedby={submitError ? 'new-file-submit-error' : undefined}
                  placeholder="untitled"
                  className="min-w-0 flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:border-transparent focus-visible:ring-0"
                />
                {ext && (
                  <span className="flex shrink-0 select-none items-center pr-3 font-mono text-[13px] text-muted-foreground">
                    {ext}
                  </span>
                )}
              </div>
              {submitError && (
                <p
                  id="new-file-submit-error"
                  role="alert"
                  className="mt-1.5 rounded border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
                >
                  {submitError}
                </p>
              )}
            </div>

            {/* 语言类型 */}
            <div>
              <label htmlFor="new-file-language" className="mb-1.5 block text-xs text-muted-foreground">语言类型</label>
              <Combobox<LanguageConfig>
                items={languages}
                value={selectedLanguage ?? null}
                itemToStringLabel={(language) => language.name}
                itemToStringValue={(language) => language.id}
                filter={(language, query) => {
                  const term = query.toLowerCase();
                  return language.name.toLowerCase().includes(term) || language.id.toLowerCase().includes(term);
                }}
                autoHighlight
                open={langDropdownOpen}
                onOpenChange={setLangDropdownOpen}
                onValueChange={(language) => { if (language) handleSelectLang(language.id); }}
              >
                <ComboboxTrigger
                  id="new-file-language"
                  className="h-9 w-full text-sm"
                  onPointerDown={(event) => {
                    // WKWebView may consume the click after blurring the filename field.
                    if (event.button !== 0 || event.defaultPrevented) return;
                    event.preventDefault();
                    setLangDropdownOpen((open) => !open);
                  }}
                >
                  <ComboboxValue placeholder="Plain Text" />
                </ComboboxTrigger>
                <ComboboxContent aria-label="选择语言类型">
                  <ComboboxInput aria-label="搜索语言" placeholder="搜索语言…" />
                  <ComboboxEmpty className="text-center text-muted-foreground">
                    <div className="px-3 py-2">无匹配语言</div>
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(lang: LanguageConfig) => {
                      const { Icon } = getLanguageIcon(lang.id);
                      return (
                        <ComboboxItem key={lang.id} value={lang}>
                          <span className="flex items-center justify-start gap-2 text-left">
                            <Icon size={16} className="shrink-0" />
                            <span className="truncate">{lang.name}</span>
                          </span>
                        </ComboboxItem>
                      );
                    }}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </div>

            {/* 存放位置 */}
            <div>
              <p className="mb-1.5 text-xs text-muted-foreground">存放位置</p>
              <div className="flex overflow-hidden rounded border border-input bg-transparent">
                <span
                  title={targetDir || undefined}
                  className="min-w-0 flex-1 truncate px-3 py-2 text-left font-mono text-xs text-muted-foreground"
                  dir="ltr"
                >
                  {targetDir || '请选择存放位置'}
                </span>
                <FocusSafeButton
                  onClick={handlePickDir}
                  variant="ghost"
                  size="sm"
                  className="h-auto shrink-0 rounded-none border-l border-border px-3 text-xs"
                >
                  更改
                </FocusSafeButton>
              </div>
            </div>
          </div>

          {/* 操作按钮 */}
          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
            <FocusSafeButton
              disabled={submitting}
              onClick={handleCancel}
              variant="ghost"
              size="default"
            >
              取消
            </FocusSafeButton>
            <FocusSafeButton
              disabled={submitting}
              type="submit"
              variant="default"
              size="default"
            >
              {submitting ? '正在创建…' : '创建'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default NewFileDialog;
