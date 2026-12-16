import { FormEvent, useEffect, useRef, useState } from 'react';
import { FilePenLine, Loader2, Sparkles } from 'lucide-react';
import { generateFilenameSuggestion } from '../ai/generateFilename';
import { useAiCatalogStore } from '../ai/catalogStore';
import { ensureAiVaultUnlocked } from '../ai/vaultStore';
import { useSettingsStore } from '../store/settingsStore';
import { aiFilenameErrorMessage } from '../editor/contextMenuActions';
import { validatePathName } from '../utils/pathRename';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';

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
  const selectOnFirstFocus = useRef(true);
  const aiRequestId = useRef(0);
  const catalogStatus = useAiCatalogStore((state) => state.status);
  const openSettings = useSettingsStore((state) => state.openSettings);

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

  const visibleError = validationError || error;

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !renaming) onCancel(); }}>
      <DialogContent initialFocus={inputRef} className="w-[460px]">
        <form onSubmit={handleSubmit}>
          <div className="flex items-center gap-3 px-5 pt-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <FilePenLine className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold">重命名</DialogTitle>
              <DialogDescription className="mt-0.5 truncate text-xs text-muted-foreground" title={parentPath}>{parentPath}</DialogDescription>
            </div>
          </div>

          <div className="px-5 pt-4">
            <label htmlFor="rename-path-input" className="mb-1.5 block text-xs font-medium text-muted-foreground">
              新名称
            </label>
            <Input
              className="w-full"
              ref={inputRef}
              id="rename-path-input"
              onFocus={(event) => {
                if (!selectOnFirstFocus.current) return;
                selectOnFirstFocus.current = false;
                event.currentTarget.select();
              }}
              value={name}
              disabled={busy}
              onChange={(event) => {
                setName(event.target.value);
                setValidationError(null);
              }}
            />
            {visibleError && <p role="alert" className="mt-2 text-xs text-destructive">{visibleError}</p>}
            {aiMessage && (
              <div
                role={aiMessage.tone === 'error' ? 'alert' : 'status'}
                className={`mt-2 flex items-center justify-between gap-3 text-xs ${
                  aiMessage.tone === 'error'
                    ? 'text-destructive'
                    : aiMessage.tone === 'success'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-muted-foreground'
                }`}
              >
                <span>{aiMessage.text}</span>
                {aiMessage.configure && (
                  <FocusSafeButton
                    onClick={() => openSettings('ai')}
                    variant="link"
                    size="plain"
                    className="shrink-0"
                  >
                    前往 AI 设置
                  </FocusSafeButton>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-4">
            {aiSource && (
              <FocusSafeButton
                disabled={busy || catalogStatus !== 'ready'}
                onClick={() => void handleGenerateAiTitle()}
                variant="outline"
                size="default"
                className="mr-auto"
              >
                {isGeneratingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>AI 标题</span>
              </FocusSafeButton>
            )}
            <FocusSafeButton
              disabled={renaming}
              onClick={onCancel}
              variant="ghost"
              size="default"
            >
              取消
            </FocusSafeButton>
            <FocusSafeButton
              disabled={busy}
              type="submit"
              variant="default"
              size="default"
            >
              {renaming ? '正在重命名…' : isGeneratingAi ? '正在生成…' : '重命名'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default RenamePathDialog;
