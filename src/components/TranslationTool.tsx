import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  Bot,
  Check,
  Copy,
  Eraser,
  KeyRound,
  Languages,
  LoaderCircle,
  Settings2,
  Sparkles,
} from 'lucide-react';
import type { ToolTab, ToolTabState } from '../types';
import {
  TRANSLATION_LANGUAGES,
  translateWithAi,
} from '../tools/aiTranslation';
import type {
  TranslationLanguage,
} from '../tools/aiTranslation';
import { useAiCatalogStore } from '../ai/catalogStore';
import { ensureAiVaultUnlocked } from '../ai/vaultStore';
import { useSettingsStore } from '../store/settingsStore';
import { copyText } from '../utils/copyText';
import CustomSelect from './ui/CustomSelect';
import FocusSafeButton from './ui/FocusSafeButton';

interface TranslationToolProps {
  tab: ToolTab;
  update: (patch: Partial<ToolTabState>) => void;
}

const preferredFallbackTargets = ['en', 'zh-Hans', 'ja', 'ko'];

function messageFromError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  const messages: Record<string, string> = {
    not_configured: '请先为当前 AI 服务商配置并验证 API Key。',
    authentication_failed: 'API Key 验证失败，请检查后重新配置。',
    rate_limited: 'AI 服务请求过于频繁，请稍后重试。',
    insufficient_balance: '当前 API Key 的额度不足。',
    timeout: 'AI 翻译请求超时，请稍后重试。',
    service_unavailable: 'AI 服务暂不可用，请稍后重试。',
    invalid_response: 'AI 返回的翻译结果无效，请重试。',
    provider_not_found: '当前 AI 服务商不可用，请重新选择。',
    model_not_found: '当前 AI 模型不可用，请重新选择。',
    vault_locked: '请先解锁 AI 保险库。',
    vault_not_initialized: '请先创建 AI 保险库并配置 API Key。',
  };
  if (code && messages[code]) return messages[code];
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return '翻译失败，请稍后重试。';
}

function languageLabel(languages: readonly TranslationLanguage[], id: string): string {
  return languages.find((language) => language.id === id)?.name ?? id;
}

function TranslationTool({ tab, update }: TranslationToolProps) {
  const catalogStatus = useAiCatalogStore((state) => state.status);
  const providers = useAiCatalogStore((state) => state.providers);
  const selectedProviderId = useSettingsStore((state) => state.settings.aiProviderId);
  const selectedModelId = useSettingsStore(
    (state) => state.settings.aiModelByProvider[state.settings.aiProviderId] ?? '',
  );
  const [error, setError] = useState('');
  const [needsConfiguration, setNeedsConfiguration] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [detectedSourceLanguage, setDetectedSourceLanguage] = useState('');
  const languages = TRANSLATION_LANGUAGES;
  const selectedProvider = providers.find(({ id }) => id === selectedProviderId);
  const selectedModel = selectedProvider?.models.find(({ id }) => id === selectedModelId);
  const aiSelectionReady = catalogStatus === 'ready' && Boolean(selectedProvider && selectedModel);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (languages.length === 0) return;
    const targetExists = languages.some(
      (language) => language.id === tab.state.translationTargetLanguage,
    );
    if (targetExists) return;
    const fallback = preferredFallbackTargets.find((id) => (
      languages.some((language) => language.id === id)
    )) ?? languages[0]?.id;
    if (fallback) update({ translationTargetLanguage: fallback });
  }, [languages, tab.state.translationTargetLanguage, update]);

  const sourceOptions = useMemo(() => [
    { value: '', label: '自动检测' },
    ...languages
      .filter((language) => language.id !== tab.state.translationTargetLanguage)
      .map((language) => ({ value: language.id, label: language.name })),
  ], [languages, tab.state.translationTargetLanguage]);

  const targetOptions = useMemo(() => languages
    .filter((language) => language.id !== tab.state.translationSourceLanguage)
    .map((language) => ({ value: language.id, label: language.name })),
  [languages, tab.state.translationSourceLanguage]);

  const handleTranslate = async () => {
    if (
      !tab.state.translationInput.trim()
      || !tab.state.translationTargetLanguage
      || !aiSelectionReady
    ) return;
    setIsTranslating(true);
    setError('');
    setNeedsConfiguration(false);
    try {
      if (!await ensureAiVaultUnlocked()) return;
      const settings = useSettingsStore.getState().settings;
      const providerId = settings.aiProviderId;
      const modelId = settings.aiModelByProvider[providerId];
      if (!modelId) throw new Error('当前 AI 模型不可用，请重新选择。');
      const result = await translateWithAi({
        providerId,
        modelId,
        text: tab.state.translationInput,
        sourceLanguage: tab.state.translationSourceLanguage,
        targetLanguage: tab.state.translationTargetLanguage,
      });
      setDetectedSourceLanguage(result.sourceLanguage);
      update({ translationOutput: result.text });
    } catch (nextError) {
      setNeedsConfiguration(
        (nextError as { code?: string } | null)?.code === 'not_configured',
      );
      setError(messageFromError(nextError));
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSwap = () => {
    const nextTarget = tab.state.translationSourceLanguage || detectedSourceLanguage;
    if (!nextTarget) return;
    update({
      translationSourceLanguage: tab.state.translationTargetLanguage,
      translationTargetLanguage: nextTarget,
      translationInput: tab.state.translationOutput || tab.state.translationInput,
      translationOutput: tab.state.translationOutput ? tab.state.translationInput : '',
    });
    setDetectedSourceLanguage('');
    setError('');
    setNeedsConfiguration(false);
  };

  const handleCopy = async () => {
    const didCopy = await copyText(tab.state.translationOutput);
    setCopied(didCopy);
  };

  const canSwap = Boolean(
    tab.state.translationSourceLanguage || detectedSourceLanguage,
  );
  const sourceStatus = tab.state.translationSourceLanguage
    ? languageLabel(languages, tab.state.translationSourceLanguage)
    : detectedSourceLanguage
      ? `已识别：${languageLabel(languages, detectedSourceLanguage)}`
      : '自动识别源语言';

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20">
        <div className="flex flex-col gap-4 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center dark:border-white/[0.07]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand dark:bg-brand/20 dark:text-violet-200">
              <Languages className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">双语工作台</h2>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                使用当前 AI 服务商和模型完成翻译
              </p>
            </div>
          </div>
          <div className="sm:ml-auto flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/20 bg-brand/[0.06] px-2.5 py-1 text-[10px] font-semibold text-brand dark:border-violet-300/20 dark:bg-violet-300/10 dark:text-violet-200">
              <Bot className="h-3.5 w-3.5" />
              {selectedProvider?.name ?? 'AI 服务商'}
              {selectedModel ? ` · ${selectedModel.name}` : ''}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[10px] font-medium text-gray-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-400">
              <KeyRound className="h-3.5 w-3.5" />
              自备 API Key
            </span>
            <FocusSafeButton
              type="button"
              onClick={() => useSettingsStore.getState().openSettings('ai')}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-[10px] font-medium text-gray-500 transition hover:bg-gray-100 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-violet-200"
            >
              <Settings2 className="h-3.5 w-3.5" />
              AI 设置
            </FocusSafeButton>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-gray-100 bg-gray-50/70 px-5 py-3 sm:flex-row sm:items-center dark:border-white/[0.07] dark:bg-black/10">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <CustomSelect
              options={sourceOptions}
              value={tab.state.translationSourceLanguage}
              onChange={(translationSourceLanguage) => {
                update({ translationSourceLanguage });
                setDetectedSourceLanguage('');
                setError('');
                setNeedsConfiguration(false);
              }}
              ariaLabel="源语言"
              searchable
              disabled={isTranslating}
            />
            <FocusSafeButton
              type="button"
              aria-label="交换源语言和目标语言"
              title={canSwap ? '交换语言与内容' : '首次翻译后可交换自动识别的语言'}
              disabled={!canSwap || isTranslating}
              onClick={handleSwap}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-gray-200 bg-white text-gray-400 transition hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-30 dark:border-white/10 dark:bg-white/[0.04] dark:hover:text-violet-200"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
            </FocusSafeButton>
            <CustomSelect
              options={targetOptions}
              value={tab.state.translationTargetLanguage}
              onChange={(translationTargetLanguage) => {
                update({ translationTargetLanguage });
                setError('');
                setNeedsConfiguration(false);
              }}
              ariaLabel="目标语言"
              searchable
              disabled={isTranslating}
            />
          </div>
          <p className="shrink-0 text-[10px] text-gray-400 dark:text-gray-500">
            {sourceStatus}
            <ArrowRight className="mx-1 inline h-3 w-3" />
            {languageLabel(languages, tab.state.translationTargetLanguage)}
          </p>
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-gray-100 p-4 sm:p-5 lg:border-b-0 lg:border-r dark:border-white/[0.07]">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <label htmlFor={`${tab.id}-translation-input`} className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                原文
              </label>
              <span className="font-mono text-[10px] text-gray-400 dark:text-gray-500">{tab.state.translationInput.length} chars</span>
            </div>
            <textarea
              id={`${tab.id}-translation-input`}
              value={tab.state.translationInput}
              onChange={(event) => {
                update({ translationInput: event.target.value });
                setError('');
                setNeedsConfiguration(false);
              }}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  void handleTranslate();
                }
              }}
              disabled={isTranslating}
              spellCheck
              placeholder="输入或粘贴需要翻译的内容…"
              className="min-h-64 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm leading-7 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 disabled:opacity-70 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600 dark:focus:border-violet-400/60"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <FocusSafeButton
                type="button"
                onClick={() => {
                  update({ translationInput: '', translationOutput: '' });
                  setDetectedSourceLanguage('');
                  setError('');
                  setNeedsConfiguration(false);
                }}
                disabled={!tab.state.translationInput && !tab.state.translationOutput}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <Eraser className="h-3.5 w-3.5" />
                清空
              </FocusSafeButton>
              <FocusSafeButton
                type="button"
                onClick={() => void handleTranslate()}
                disabled={!tab.state.translationInput.trim() || isTranslating || !aiSelectionReady}
                className="inline-flex h-9 min-w-28 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-xs font-semibold text-white transition hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {isTranslating
                  ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  : <Sparkles className="h-3.5 w-3.5" />}
                {isTranslating ? '正在翻译' : '开始翻译'}
              </FocusSafeButton>
            </div>
          </div>

          <div className="bg-gradient-to-br from-brand/[0.035] via-white to-cyan-50/50 p-4 sm:p-5 dark:from-brand/10 dark:via-[#252526] dark:to-cyan-950/10">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">译文</span>
              <FocusSafeButton
                type="button"
                aria-label="复制译文"
                title="复制译文"
                onClick={() => void handleCopy()}
                disabled={!tab.state.translationOutput}
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[10px] font-medium text-gray-500 transition hover:bg-white hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-25 dark:text-gray-400 dark:hover:bg-white/[0.07] dark:hover:text-violet-200"
              >
                {copied
                  ? <Check className="h-3.5 w-3.5 text-emerald-500" />
                  : <Copy className="h-3.5 w-3.5" />}
                {copied ? '已复制' : '复制'}
              </FocusSafeButton>
            </div>
            <div
              aria-live="polite"
              className="min-h-64 whitespace-pre-wrap rounded-xl border border-brand/10 bg-white/80 px-4 py-3 text-sm leading-7 text-gray-800 shadow-inner shadow-brand/[0.02] dark:border-white/10 dark:bg-black/15 dark:text-gray-100"
            >
              {tab.state.translationOutput || (
                <span className="text-gray-400 dark:text-gray-600">翻译结果会显示在这里。</span>
              )}
            </div>
            <p className="mt-3 text-[10px] leading-4 text-gray-400 dark:text-gray-500">
              内容将发送给 {selectedProvider?.name ?? '当前 AI 服务商'}；文本只在当前工具 Tab
              内存中保存，API Key 由加密保险库管理。
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          {needsConfiguration && (
            <FocusSafeButton
              type="button"
              onClick={() => useSettingsStore.getState().openSettings('ai')}
              className="shrink-0 rounded-md px-2 py-1 font-semibold text-amber-800 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 dark:text-amber-200 dark:hover:bg-amber-300/10"
            >
              前往 AI 设置
            </FocusSafeButton>
          )}
        </div>
      )}
    </div>
  );
}

export default TranslationTool;
