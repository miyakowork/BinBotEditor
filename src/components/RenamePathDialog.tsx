import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { FilePenLine, Loader2, Sparkles } from 'lucide-react';
import { generateFilenameSuggestion } from '../ai/generateFilename';
import { useAiCatalogStore } from '../ai/catalogStore';
import { ensureAiVaultUnlocked } from '../ai/vaultStore';
import { useSettingsStore } from '../store/settingsStore';
import { aiFilenameErrorMessage } from '../editor/contextMenuActions';
import { validatePathName } from '../utils/pathRename';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';

export interface RenamePathAiSource {
  load: () => Promise<{ content: string; language: string }>;
}

interface RenamePathDialogProps {
  currentName: string;
  suggestion?: string;
  aiSource?: RenamePathAiSource;
  parentPath: string;
  renaming: boolean;
  error: string | null;
  onConfirm: (newName: string) => void;
  onCancel: () => void;
}

function RenamePathDialog({
  currentName,
  suggestion,
  aiSource,
  parentPath,
  renaming,
  error,
  onConfirm,
  onCancel,
}: RenamePathDialogProps) {
  const [name, setName] = useState(suggestion ?? currentName);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiMessage, setAiMessage] = useState<{
    tone: 'status' | 'success' | 'error';
    text: string;
    configure?: boolean;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  const aiRequestId = useRef(0);
  const catalogStatus = useAiCatalogStore((state) => state.status);
  const openSettings = useSettingsStore((state) => state.openSettings);
  useTemporaryFocus({ active: true, containerRef: dialogRef, initialFocusRef: inputRef, onEscape: () => { if (!renaming) onCancel(); } });

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  useEffect(() => () => {
    aiRequestId.current += 1;
  }, []);

  const busy = renaming || isGeneratingAi;

  const submit = () => {
    if (busy) return;
    const problem = validatePathName(name);
    setValidationError(problem);
    if (!problem) onConfirm(name);
  };

  const handleGenerateAiTitle = async () => {
    if (!aiSource || catalogStatus !== 'ready' || isGeneratingAi) return;

    const requestId = ++aiRequestId.current;
    setIsGeneratingAi(true);
    setAiMessage({ tone: 'status', text: '正在解锁 AI 保险库…' });
    if (!await ensureAiVaultUnlocked()) {
      if (aiRequestId.current === requestId) {
        setIsGeneratingAi(false);
        setAiMessage(null);
      }
      return;
    }
    if (aiRequestId.current !== requestId) return;

    const settings = useSettingsStore.getState().settings;
    setAiMessage({ tone: 'status', text: 'AI 正在分析文件内容并生成标题…' });
    try {
      const source = await aiSource.load();
      const suggestion = await generateFilenameSuggestion({
        providerId: settings.aiProviderId,
        modelId: settings.aiModelByProvider[settings.aiProviderId],
        language: source.language,
        currentName: name,
        content: source.content,
        maxChars: settings.aiFilenameMaxChars,
      });
      if (aiRequestId.current !== requestId) return;
      setName(suggestion);
      setValidationError(null);
      setAiMessage({ tone: 'success', text: 'AI 标题已生成，可继续调整。' });
    } catch (generationError) {
      if (aiRequestId.current !== requestId) return;
      const notConfigured = (generationError as { code?: string } | null)?.code === 'not_configured';
      setAiMessage({
        tone: 'error',
        text: aiFilenameErrorMessage(generationError),
        configure: notConfigured,
      });
    } finally {
      if (aiRequestId.current === requestId) setIsGeneratingAi(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape' && !renaming) {
      event.preventDefault();
      onCancel();
    }
  };

  const visibleError = validationError || error;

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-6"
      onDismiss={() => { if (!renaming) onCancel(); }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-path-title"
        onSubmit={handleSubmit}
        className="w-[460px] max-w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl dark:border-[#3c3c3c] dark:bg-[#252526]"
      >
        <div className="flex items-center gap-3 px-5 pt-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/5 dark:bg-brand/15">
            <FilePenLine className="h-5 w-5 text-brand dark:text-violet-300" />
          </div>
          <div>
            <h2 id="rename-path-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">重命名</h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{parentPath}</p>
          </div>
        </div>

        <div className="px-5 pt-4">
          <label htmlFor="rename-path-input" className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-300">
            新名称
          </label>
          <input
            ref={inputRef}
            id="rename-path-input"
            autoFocus
            value={name}
            disabled={busy}
            onChange={(event) => {
              setName(event.target.value);
              setValidationError(null);
            }}
            onKeyDown={handleKeyDown}
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60 dark:border-[#4b4b4b] dark:bg-[#1e1e1e] dark:text-gray-100"
          />
          {visibleError && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{visibleError}</p>}
          {aiMessage && (
            <div
              role={aiMessage.tone === 'error' ? 'alert' : 'status'}
              className={`mt-2 flex items-center justify-between gap-3 text-xs ${
                aiMessage.tone === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : aiMessage.tone === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <span>{aiMessage.text}</span>
              {aiMessage.configure && (
                <FocusSafeButton
                  onClick={() => openSettings('ai')}
                  className="shrink-0 font-medium text-brand hover:underline dark:text-violet-300"
                >
                  前往 AI 设置
                </FocusSafeButton>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-gray-200 px-5 py-4 dark:border-[#3c3c3c]">
          {aiSource && (
            <FocusSafeButton
              disabled={busy || catalogStatus !== 'ready'}
              onClick={() => void handleGenerateAiTitle()}
              className="mr-auto inline-flex items-center gap-1.5 rounded-md border border-brand/25 px-3 py-1.5 text-sm font-medium text-brand transition-colors hover:bg-brand/5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-violet-400/30 dark:text-violet-300 dark:hover:bg-violet-400/10"
            >
              {isGeneratingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>AI 标题</span>
            </FocusSafeButton>
          )}
          <FocusSafeButton
            disabled={renaming}
            onClick={onCancel}
            className="rounded-md px-4 py-1.5 text-sm text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#333]"
          >
            取消
          </FocusSafeButton>
          <FocusSafeButton
            disabled={busy}
            onClick={submit}
            className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-brand-strong disabled:cursor-wait disabled:opacity-60"
          >
            {renaming ? '正在重命名…' : isGeneratingAi ? '正在生成…' : '重命名'}
          </FocusSafeButton>
        </div>
      </form>
    </FocusSafeBackdrop>
  );
}

export default RenamePathDialog;
