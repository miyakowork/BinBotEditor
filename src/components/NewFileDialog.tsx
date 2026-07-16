import { useState, useRef, useEffect, useMemo } from 'react';
import { FolderOpen, Loader2, RefreshCw, SlidersHorizontal, Sparkles, Undo2 } from 'lucide-react';
import { languages } from '../utils/languages';
import { getLanguageIcon } from '../utils/fileIcons';
import { pickFolder } from '../utils/fileOps';
import { splitFileName } from '../ai/filename';
import {
  generateFilenameSuggestion,
  isNewFileFilenameRequestCurrent,
} from '../ai/generateFilename';
import type { NewFileFilenameRequestSnapshot } from '../ai/generateFilename';
import { isProviderConfigured } from '../ai/client';
import { useAiCatalogStore } from '../ai/catalogStore';
import { useSettingsStore } from '../store/settingsStore';
import { aiFilenameErrorMessage } from '../editor/contextMenuActions';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';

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
  const [searchTerm, setSearchTerm] = useState('');
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [targetDir, setTargetDir] = useState<string | null>(defaultDir);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiAvailability, setAiAvailability] = useState<AiAvailability>('checking');
  const [aiMessage, setAiMessage] = useState<AiMessage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiUndoBaseName, setAiUndoBaseName] = useState<string | null>(null);
  const [credentialCheckNonce, setCredentialCheckNonce] = useState(0);

  const catalogStatus = useAiCatalogStore((s) => s.status);
  const loadAiCatalog = useAiCatalogStore((s) => s.load);
  const aiProviderId = useSettingsStore((s) => s.settings.aiProviderId);
  const aiModelId = useSettingsStore(
    (s) => s.settings.aiModelByProvider[s.settings.aiProviderId] ?? '',
  );
  const aiFilenameMaxChars = useSettingsStore((s) => s.settings.aiFilenameMaxChars);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);
  const langSearchRef = useRef<HTMLInputElement>(null);
  const aiRequestId = useRef(0);
  const selectedLanguageRef = useRef(selectedLang);
  selectedLanguageRef.current = selectedLang;

  // 当前语言对应的扩展名（只读）
  const ext = getDefaultExt(selectedLang);

  const handleCancel = () => {
    if (!submitting) onCancel();
  };

  useTemporaryFocus({ active: true, containerRef: dialogRef, initialFocusRef: nameInputRef, onEscape: handleCancel });
  useTemporaryFocus({ active: langDropdownOpen, containerRef: langDropdownRef, initialFocusRef: langSearchRef, onEscape: () => { setLangDropdownOpen(false); setSearchTerm(''); } });

  useEffect(() => () => {
    aiRequestId.current += 1;
  }, []);

  useEffect(() => {
    let active = true;
    if (catalogStatus === 'idle') {
      setAiAvailability('checking');
      setAiMessage({ tone: 'status', text: '正在检查 AI 配置…' });
      void loadAiCatalog();
      return () => { active = false; };
    }
    if (catalogStatus === 'loading') {
      setAiAvailability('checking');
      setAiMessage({ tone: 'status', text: '正在检查 AI 配置…' });
      return () => { active = false; };
    }
    if (catalogStatus === 'error') {
      setAiAvailability('error');
      setAiMessage({ tone: 'error', text: 'AI 服务目录暂时不可用，请重试。' });
      return () => { active = false; };
    }

    setAiAvailability('checking');
    setAiMessage({ tone: 'status', text: '正在检查 AI 配置…' });
    void isProviderConfigured(aiProviderId)
      .then((configured) => {
        if (!active) return;
        setAiAvailability(configured ? 'ready' : 'unconfigured');
        setAiMessage(configured ? null : { tone: 'status', text: '配置 AI 后即可根据文件内容生成名称。' });
      })
      .catch(() => {
        if (!active) return;
        setAiAvailability('error');
        setAiMessage({ tone: 'error', text: '暂时无法检查 AI 配置，请重试。' });
      });

    return () => { active = false; };
  }, [aiProviderId, catalogStatus, credentialCheckNonce, loadAiCatalog]);

  // 点击外部关闭语言下拉
  useEffect(() => {
    if (!langDropdownOpen) return;
    const handler = (e: MouseEvent) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setLangDropdownOpen(false);
        setSearchTerm('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [langDropdownOpen]);

  const filteredLanguages = useMemo(() => {
    if (!searchTerm) return languages;
    const term = searchTerm.toLowerCase();
    return languages.filter(
      (l) => l.name.toLowerCase().includes(term) || l.id.toLowerCase().includes(term)
    );
  }, [searchTerm]);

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
    setLangDropdownOpen(false);
    setSearchTerm('');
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
    if (aiAvailability !== 'ready' || isGenerating || !aiModelId) return;

    const requestId = ++aiRequestId.current;
    const start: NewFileFilenameRequestSnapshot = {
      requestId,
      language: selectedLang,
      providerId: aiProviderId,
      modelId: aiModelId,
    };
    const previousBaseName = baseName;
    setIsGenerating(true);
    setSubmitError(null);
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

  const handleRetryAiAvailability = () => {
    setAiMessage(null);
    if (catalogStatus === 'error') {
      void loadAiCatalog();
      return;
    }
    setCredentialCheckNonce((value) => value + 1);
  };

  const handleAiAction = () => {
    if (aiAvailability === 'unconfigured') {
      onConfigureAi();
    } else if (aiAvailability === 'error') {
      handleRetryAiAvailability();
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === nameInputRef.current) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const selectedLangName = languages.find((l) => l.id === selectedLang)?.name || 'Plain Text';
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
    ? 'text-blue-600 dark:text-blue-300 bg-blue-50/80 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20'
    : 'text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-[#2a2a2b] hover:bg-gray-200 dark:hover:bg-[#333]';

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/50 backdrop-blur-sm animate-fade-in"
      onDismiss={handleCancel}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        className="w-[400px] bg-white dark:bg-[#252526] rounded-lg shadow-2xl border border-gray-200 dark:border-[#3c3c3c]"
        onKeyDown={handleKeyDown}
      >
        {/* 标题 */}
        <div className="px-5 pt-5 pb-3 rounded-t-lg overflow-hidden">
          <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">新建文件</h2>
        </div>

        {/* 表单 */}
        <div className="px-5 pb-4 space-y-4">
          {/* 文件名 */}
          <div>
            <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1.5">文件名</label>
            <div className="flex items-stretch w-full rounded-md border border-gray-200 dark:border-[#3c3c3c] bg-gray-50 dark:bg-[#1e1e1e] overflow-hidden focus-within:border-blue-400 dark:focus-within:border-blue-500 transition-colors">
              <input
                ref={nameInputRef}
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
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent outline-none text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 disabled:cursor-wait disabled:text-gray-400 dark:disabled:text-gray-500"
              />
              {ext && (
                <span className="shrink-0 flex items-center px-3 py-2 text-sm text-gray-400 dark:text-gray-500 border-l border-gray-200 dark:border-[#3c3c3c] bg-gray-100 dark:bg-[#2a2a2b] select-none">
                  {ext}
                </span>
              )}
              <FocusSafeButton
                aria-label={aiActionLabel}
                disabled={aiActionDisabled}
                onClick={handleAiAction}
                className={`shrink-0 flex min-w-[92px] items-center justify-center gap-1.5 border-l border-gray-200 px-2.5 py-2 text-xs font-medium transition-colors dark:border-[#3c3c3c] disabled:cursor-wait disabled:opacity-70 ${aiActionClass}`}
              >
                {isGenerating || aiAvailability === 'checking' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : aiAvailability === 'unconfigured' ? (
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                ) : aiAvailability === 'error' ? (
                  <RefreshCw className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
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
                    className="min-w-0 flex-1 rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300"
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
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-gray-500 dark:text-gray-400'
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
                    className="shrink-0 flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10 disabled:opacity-50"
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
                className="mt-1.5 rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300"
              >
                {submitError}
              </p>
            )}
          </div>

          {/* 语言类型 */}
          <div>
            <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1.5">语言类型</label>
            <div className="relative" ref={langDropdownRef}>
              <FocusSafeButton
                onClick={() => setLangDropdownOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-sm bg-gray-50 dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#3c3c3c] rounded-md outline-none text-gray-800 dark:text-gray-200 hover:border-gray-300 dark:hover:border-[#555] focus:border-blue-400 dark:focus:border-blue-500 transition-colors"
              >
                <span>{selectedLangName}</span>
                <svg
                  className={`w-4 h-4 text-gray-400 transition-transform duration-150 ${langDropdownOpen ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </FocusSafeButton>

              {langDropdownOpen && (
                <div ref={langDropdownRef} className="absolute top-full left-0 right-0 mt-1 max-h-52 bg-white dark:bg-[#1e1e1e] border border-gray-200 dark:border-[#3c3c3c] rounded-md shadow-lg z-10 flex flex-col overflow-hidden">
                  <div className="px-2 py-1.5 border-b border-gray-200 dark:border-[#3c3c3c]">
                    <input
                      ref={langSearchRef}
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setLangDropdownOpen(false);
                          setSearchTerm('');
                        } else if (e.key === 'Enter' && filteredLanguages.length > 0) {
                          handleSelectLang(filteredLanguages[0].id);
                        }
                      }}
                      placeholder="搜索语言…"
                      className="w-full px-2 py-1 text-xs bg-gray-50 dark:bg-[#2d2d2d] border border-gray-200 dark:border-[#555] rounded outline-none text-gray-700 dark:text-gray-300 placeholder-gray-400 dark:placeholder-gray-500 focus:border-blue-400 dark:focus:border-blue-500"
                    />
                  </div>
                  <ul className="overflow-y-auto flex-1 py-1">
                    {filteredLanguages.length === 0 ? (
                      <li className="px-3 py-1.5 text-xs text-gray-400 dark:text-gray-500 italic">无匹配语言</li>
                    ) : (
                      filteredLanguages.map((lang) => {
                      const { Icon, color } = getLanguageIcon(lang.id);
                      return (
                        <li key={lang.id}>
                        <FocusSafeButton
                          onClick={() => handleSelectLang(lang.id)}
                          className={`flex w-full items-center justify-start gap-2 px-3 py-1.5 text-left text-sm cursor-pointer transition-colors duration-100 ${
                            lang.id === selectedLang
                              ? 'bg-blue-50 dark:bg-[#094771] text-blue-600 dark:text-blue-300 font-medium'
                              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#2a2d2e]'
                          }`}
                        >
                          <Icon size={16} className={`shrink-0 ${color}`} />
                          <span className="min-w-0 flex-1 text-left">{lang.name}</span>
                          {lang.id === selectedLang && (
                            <span className="text-blue-400 dark:text-blue-500">✓</span>
                          )}
                        </FocusSafeButton>
                        </li>
                      );
                    })
                    )}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* 存放位置 */}
          <div>
            <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1.5">存放位置</label>
            <div className="flex items-stretch w-full rounded-md border border-gray-200 dark:border-[#3c3c3c] bg-gray-50 dark:bg-[#1e1e1e] overflow-hidden">
              <span
                title={targetDir || undefined}
                className="flex-1 min-w-0 truncate px-3 py-2 text-left text-sm text-gray-700 dark:text-gray-300"
                dir="ltr"
              >
                {targetDir || '未选择（将作为未保存文件创建）'}
              </span>
              <FocusSafeButton
                onClick={handlePickDir}
                className="shrink-0 flex items-center gap-1 px-3 py-2 text-sm text-gray-500 dark:text-gray-400 border-l border-gray-200 dark:border-[#3c3c3c] bg-gray-100 dark:bg-[#2a2a2b] hover:bg-gray-200 dark:hover:bg-[#333] transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                更改
              </FocusSafeButton>
            </div>
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-gray-50 dark:bg-[#1e1e1e] border-t border-gray-200 dark:border-[#3c3c3c] rounded-b-lg overflow-hidden">
          <FocusSafeButton
            disabled={submitting}
            onClick={handleCancel}
            className="px-4 py-1.5 text-sm rounded-md text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#2d2d2d] transition-colors disabled:opacity-50"
          >
            取消
          </FocusSafeButton>
          <FocusSafeButton
            disabled={submitting || isGenerating}
            onClick={() => { void handleSubmit(); }}
            className="px-4 py-1.5 text-sm rounded-md bg-blue-500 hover:bg-blue-600 text-white font-medium transition-colors disabled:cursor-wait disabled:opacity-60"
          >
            {submitting ? '正在创建…' : isGenerating ? '等待 AI 命名…' : '创建'}
          </FocusSafeButton>
        </div>
      </div>
    </FocusSafeBackdrop>
  );
}

export default NewFileDialog;
