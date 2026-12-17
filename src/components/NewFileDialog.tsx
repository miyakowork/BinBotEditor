import { useState, useRef, useEffect } from 'react';
import { Loader2, Undo2, X } from 'lucide-react';
import { languages, type LanguageConfig } from '../utils/languages';
import { getLanguageIcon } from '../utils/fileIcons';
import { pickFolder } from '../utils/fileOps';
import { splitFileName } from '../ai/filename';
import {
  generateFilenameSuggestion,
  isNewFileFilenameRequestCurrent,
} from '../ai/generateFilename';
import type { NewFileFilenameRequestSnapshot } from '../ai/generateFilename';
import { useAiCatalogStore } from '../ai/catalogStore';
import { useSettingsStore } from '../store/settingsStore';
import { aiFilenameErrorMessage } from '../editor/contextMenuActions';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput,
  ComboboxItem, ComboboxList, ComboboxTrigger, ComboboxValue,
} from './ui/combobox';
import FocusSafeButton from './ui/FocusSafeButton';
import { ensureAiVaultUnlocked } from '../ai/vaultStore';

interface NewFileDialogProps {
  onConfirm: (name: string, language: string, dir: string | null) => Promise<void>;
  onCancel: () => void;
  onConfigureAi: () => void;
  sourceContent: string;
  /** 新文件的默认存放目录（已打开的文件夹，或设置中的默认工作目录） */
  defaultDir?: string | null;
  initialBaseName?: string;
  initialLanguage?: string;
}

type AiAvailability = 'checking' | 'ready' | 'unconfigured' | 'error';
type AiMessage = { tone: 'status' | 'success' | 'error'; text: string };

/** 根据语言 id 获取默认扩展名（取 extensions 数组第一项，plaintext 无扩展名） */
function getDefaultExt(langId: string): string {
  if (langId === 'plaintext') return '';
  const lang = languages.find((l) => l.id === langId);
  return lang?.extensions[0] || '';
}

function NewFileDialog({
  onConfirm,
  onCancel,
  onConfigureAi,
  sourceContent,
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
  const [aiAvailability, setAiAvailability] = useState<AiAvailability>('checking');
  const [aiMessage, setAiMessage] = useState<AiMessage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiUndoBaseName, setAiUndoBaseName] = useState<string | null>(null);

  const catalogStatus = useAiCatalogStore((s) => s.status);
  const loadAiCatalog = useAiCatalogStore((s) => s.load);
  const aiProviderId = useSettingsStore((s) => s.settings.aiProviderId);
  const aiModelId = useSettingsStore(
    (s) => s.settings.aiModelByProvider[s.settings.aiProviderId] ?? '',
  );
  const aiFilenameMaxChars = useSettingsStore((s) => s.settings.aiFilenameMaxChars);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const aiRequestId = useRef(0);
  const selectedLanguageRef = useRef(selectedLang);
  selectedLanguageRef.current = selectedLang;

  // 当前语言对应的扩展名（只读）
  const ext = getDefaultExt(selectedLang);

  const handleCancel = () => {
    if (!submitting) onCancel();
  };

  useEffect(() => () => {
    aiRequestId.current += 1;
  }, []);

  useEffect(() => {
    if (catalogStatus === 'idle') {
      setAiAvailability('checking');
      setAiMessage({ tone: 'status', text: '正在检查 AI 配置…' });
      void loadAiCatalog();
      return;
    }
    if (catalogStatus === 'loading') {
      setAiAvailability('checking');
      setAiMessage({ tone: 'status', text: '正在检查 AI 配置…' });
      return;
    }
    if (catalogStatus === 'error') {
      setAiAvailability('error');
      setAiMessage({ tone: 'error', text: 'AI 服务目录暂时不可用，请重试。' });
      return;
    }

    setAiAvailability('ready');
    setAiMessage(null);
  }, [aiProviderId, catalogStatus, loadAiCatalog]);

  // 文件名输入框只允许输入名称（不允许包含 "."）
  const handleBaseNameChange = (value: string) => {
    // 过滤掉 "." 字符，防止用户手动输入扩展名
    setBaseName(value.replace(/\./g, ''));
    setSubmitError(null);
  };

  const invalidateAiGeneration = (message?: string) => {
    if (!isGenerating) return;
    aiRequestId.current += 1;
    setIsGenerating(false);
    if (message) setAiMessage({ tone: 'status', text: message });
  };

  const handleSelectLang = (langId: string) => {
    invalidateAiGeneration('语言已更改，请重新生成');
    setSelectedLang(langId);
    setSubmitError(null);
    nameInputRef.current?.focus();
  };

  const currentAiRequest = (): NewFileFilenameRequestSnapshot => {
    const settings = useSettingsStore.getState().settings;
    return {
      requestId: aiRequestId.current,
      language: selectedLanguageRef.current,
      providerId: settings.aiProviderId,
      modelId: settings.aiModelByProvider[settings.aiProviderId] ?? '',
    };
  };

  const handleGenerateAiName = async () => {
    if (aiAvailability === 'checking' || aiAvailability === 'unconfigured' || isGenerating || !aiModelId) return;

    setIsGenerating(true);
    setSubmitError(null);
    setAiMessage({ tone: 'status', text: '正在解锁 AI 保险库…' });
    if (!await ensureAiVaultUnlocked()) {
      setIsGenerating(false);
      setAiMessage(null);
      return;
    }

    const requestId = ++aiRequestId.current;
    const start: NewFileFilenameRequestSnapshot = {
      requestId,
      language: selectedLang,
      providerId: aiProviderId,
      modelId: aiModelId,
    };
    const previousBaseName = baseName;
    setAiMessage({ tone: 'status', text: 'AI 正在分析文件内容并生成名称…' });

    try {
      const suggestion = await generateFilenameSuggestion({
        providerId: start.providerId,
        modelId: start.modelId,
        language: start.language,
        currentName: `${previousBaseName.trim() || 'untitled'}${getDefaultExt(start.language)}`,
        content: sourceContent,
        maxChars: aiFilenameMaxChars,
      });
      const current = currentAiRequest();
      if (!isNewFileFilenameRequestCurrent(start, current)) return;
      setAiUndoBaseName(previousBaseName);
      setBaseName(splitFileName(suggestion).base);
      setAiMessage({ tone: 'success', text: 'AI 名称已生成，可在创建前继续调整。' });
    } catch (error) {
      const current = currentAiRequest();
      if (!isNewFileFilenameRequestCurrent(start, current)) return;
      const notConfigured = (error as { code?: string } | null)?.code === 'not_configured';
      if (notConfigured) setAiAvailability('unconfigured');
      setAiMessage({ tone: 'error', text: aiFilenameErrorMessage(error) });
    } finally {
      if (aiRequestId.current === requestId) setIsGenerating(false);
    }
  };

  const handleAiAction = () => {
    if (aiAvailability === 'unconfigured') {
      onConfigureAi();
    } else if (aiAvailability === 'error') {
      if (catalogStatus === 'error') {
        void loadAiCatalog();
      } else {
        void handleGenerateAiName();
      }
    } else if (aiAvailability === 'ready') {
      void handleGenerateAiName();
    }
  };

  const handleUndoAiName = () => {
    if (aiUndoBaseName === null || isGenerating) return;
    setBaseName(aiUndoBaseName);
    setAiUndoBaseName(null);
    setAiMessage({ tone: 'status', text: '已撤回 AI 命名。' });
    setSubmitError(null);
    nameInputRef.current?.focus();
  };

  const handleSubmit = async () => {
    if (submitting || isGenerating) return;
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
  const aiActionLabel = isGenerating
    ? '正在生成…'
    : aiAvailability === 'checking'
      ? '检查配置…'
      : aiAvailability === 'unconfigured'
        ? '配置 AI'
        : aiAvailability === 'error'
          ? '重试'
          : 'AI 命名';
  const aiActionDisabled = isGenerating || aiAvailability === 'checking';
  const aiActionClass = aiAvailability === 'ready'
    ? 'text-foreground'
    : 'text-muted-foreground';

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
                  disabled={isGenerating}
                  aria-busy={isGenerating}
                  aria-describedby={[
                    aiMessage ? 'new-file-ai-status' : null,
                    submitError ? 'new-file-submit-error' : null,
                  ].filter(Boolean).join(' ') || undefined}
                  placeholder="untitled"
                  className="min-w-0 flex-1 rounded-none border-0 bg-transparent shadow-none focus-visible:border-transparent focus-visible:ring-0 disabled:cursor-wait"
                />
                {ext && (
                  <span className="flex shrink-0 select-none items-center px-1 font-mono text-[13px] text-muted-foreground">
                    {ext}
                  </span>
                )}
                <FocusSafeButton
                  aria-label={aiActionLabel}
                  disabled={aiActionDisabled}
                  onClick={handleAiAction}
                  variant="ghost"
                  size="sm"
                  className={`h-auto min-w-[76px] shrink-0 rounded-none px-2.5 text-xs font-medium ${aiActionClass}`}
                >
                  {(isGenerating || aiAvailability === 'checking') && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>{aiActionLabel}</span>
                </FocusSafeButton>
              </div>
              {(aiMessage || aiUndoBaseName !== null) && (
                <div className="mt-1.5 flex min-h-6 items-start justify-between gap-2">
                  {aiMessage?.tone === 'error' ? (
                    <p
                      id="new-file-ai-status"
                      role="alert"
                      className="min-w-0 flex-1 rounded border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
                    >
                      {aiMessage.text}
                    </p>
                  ) : aiMessage ? (
                    <p
                      id="new-file-ai-status"
                      role="status"
                      aria-live="polite"
                      className={`min-w-0 flex-1 px-0.5 py-1 text-xs ${
                        aiMessage.tone === 'success'
                          ? 'text-foreground'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {aiMessage.text}
                    </p>
                  ) : <span className="flex-1" />}
                  {aiUndoBaseName !== null && (
                    <FocusSafeButton
                      aria-label="撤回 AI 命名"
                      disabled={isGenerating}
                      onClick={handleUndoAiName}
                      variant="ghost"
                      size="sm"
                      className="h-6 shrink-0 gap-1 px-2 text-foreground"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      撤回
                    </FocusSafeButton>
                  )}
                </div>
              )}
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
                      const { Icon, color } = getLanguageIcon(lang.id);
                      return (
                        <ComboboxItem key={lang.id} value={lang}>
                          <span className="flex items-center justify-start gap-2 text-left">
                            <Icon size={16} className={`shrink-0 ${color}`} />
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
              disabled={submitting || isGenerating}
              type="submit"
              variant="default"
              size="default"
            >
              {submitting ? '正在创建…' : isGenerating ? '等待 AI 命名…' : '创建'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default NewFileDialog;
