import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock3,
  Copy,
  Eraser,
  FileJson2,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { convertTime, getTimeShortcutValue } from '../tools/timeTools';
import type { TimeShortcut } from '../tools/timeTools';
import { parseCurlCommand } from '../tools/curlParser';
import { prepareJsonPresentation } from '../tools/jsonPresentation';
import type { JsonPresentation, JsonTokenKind } from '../tools/jsonPresentation';
import type { ToolTab } from '../types';
import { useEditorStore } from '../store/editorStore';
import { copyText } from '../utils/copyText';
import FocusSafeButton from './ui/FocusSafeButton';
import CommonToolsToolbar, { COMMON_TOOLS } from './CommonToolsToolbar';
import TranslationTool from './TranslationTool';
import HttpRequestTool from './HttpRequestTool';
import CryptoTool from './CryptoTool';

interface CommonToolsPageProps {
  tab: ToolTab;
}

interface CopyControlProps {
  label: string;
  value: string;
  copyKey: string;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
}

type CurlSection = 'query' | 'headers' | 'body';

const CURL_SECTIONS: Array<{ id: CurlSection; label: string; title: string }> = [
  { id: 'query', label: 'Query', title: '查询参数' },
  { id: 'headers', label: 'Headers', title: '请求头' },
  { id: 'body', label: 'Body', title: '请求体' },
];

const TIME_SHORTCUTS: Array<{ id: TimeShortcut; label: string }> = [
  { id: 'today-start', label: '今天开始' },
  { id: 'today-end', label: '今天结束' },
  { id: 'yesterday-start', label: '昨天开始' },
  { id: 'yesterday-end', label: '昨天结束' },
  { id: 'week-start', label: '本周开始' },
  { id: 'week-end', label: '本周结束' },
  { id: 'month-start', label: '本月开始' },
  { id: 'month-end', label: '本月结束' },
];

const JSON_TOKEN_CLASSES: Record<JsonTokenKind, string> = {
  plain: 'text-slate-300',
  key: 'text-sky-300',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  boolean: 'text-fuchsia-300',
  null: 'text-rose-300',
  punctuation: 'text-slate-500',
};

function CopyControl({ label, value, copyKey, copiedKey, onCopy }: CopyControlProps) {
  return (
    <FocusSafeButton
      type="button"
      aria-label={`复制${label}`}
      title={`复制${label}`}
      onClick={() => onCopy(copyKey, value)}
      disabled={!value}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 transition hover:bg-gray-100 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-20 dark:hover:bg-white/[0.07] dark:hover:text-violet-300"
    >
      {copiedKey === copyKey
        ? <Check className="h-3.5 w-3.5 text-emerald-500" />
        : <Copy className="h-3.5 w-3.5" />}
    </FocusSafeButton>
  );
}

function ResultRow({ label, value, copyKey, copiedKey, onCopy }: CopyControlProps) {
  return (
    <div className="grid min-w-0 grid-cols-[5rem_minmax(0,1fr)_2rem] items-center gap-3 border-b border-gray-100 px-3 py-3 last:border-b-0 dark:border-white/[0.06]">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">{label}</span>
      <span className="min-w-0 break-all font-mono text-xs leading-5 text-gray-800 dark:text-gray-200">{value || '—'}</span>
      <CopyControl label={label} value={value} copyKey={copyKey} copiedKey={copiedKey} onCopy={onCopy} />
    </div>
  );
}

function ResultTile({ label, value, copyKey, copiedKey, onCopy }: CopyControlProps) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500">{label}</span>
        <CopyControl label={label} value={value} copyKey={copyKey} copiedKey={copiedKey} onCopy={onCopy} />
      </div>
      <p className="break-all font-mono text-sm leading-6 text-gray-800 dark:text-gray-100">{value}</p>
    </div>
  );
}

function Surface({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20 ${className}`}>
      {children}
    </section>
  );
}

function JsonCodeBlock({ presentation, emptyLabel }: { presentation: JsonPresentation; emptyLabel: string }) {
  if (!presentation.display) {
    return (
      <div className="grid min-h-44 place-items-center px-5 text-center text-xs text-slate-500">
        {emptyLabel}
      </div>
    );
  }

  return (
    <pre className="max-h-[28rem] min-h-44 overflow-auto p-5 font-mono text-xs leading-6 selection:bg-violet-400/30">
      <code>
        {presentation.tokens.map((token, index) => (
          <span key={`${index}-${token.kind}`} className={JSON_TOKEN_CLASSES[token.kind]}>{token.value}</span>
        ))}
      </code>
    </pre>
  );
}

function CommonToolsPage({ tab }: CommonToolsPageProps) {
  const updateToolTabState = useEditorStore((state) => state.updateToolTabState);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [curlSection, setCurlSection] = useState<CurlSection>('body');
  const deferredCurlInput = useDeferredValue(tab.state.curlInput);

  const timeResult = useMemo(() => convertTime(tab.state.timeInput), [tab.state.timeInput]);
  const curlResult = useMemo(() => parseCurlCommand(deferredCurlInput), [deferredCurlInput]);
  const curlPresentations = useMemo(() => {
    if (!curlResult.ok) return null;
    return {
      query: prepareJsonPresentation(JSON.stringify(curlResult.value.query)),
      headers: prepareJsonPresentation(JSON.stringify(curlResult.value.headers)),
      body: prepareJsonPresentation(curlResult.value.body ?? ''),
    } satisfies Record<CurlSection, JsonPresentation>;
  }, [curlResult]);

  useEffect(() => {
    if (!copiedKey) return undefined;
    const timer = window.setTimeout(() => setCopiedKey(null), 1400);
    return () => window.clearTimeout(timer);
  }, [copiedKey]);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    const copied = await copyText(value);
    setCopiedKey(copied ? key : null);
  };

  const update = (patch: Parameters<typeof updateToolTabState>[1]) => {
    updateToolTabState(tab.id, patch);
  };

  const pageLabel = COMMON_TOOLS.find((tool) => tool.id === tab.state.activeTool)?.label;
  const isNetworkTool = tab.state.activeTool === 'translation' || tab.state.activeTool === 'http';
  const activeCurlSection = CURL_SECTIONS.find((section) => section.id === curlSection) ?? CURL_SECTIONS[0];
  const activeCurlPresentation = curlPresentations?.[curlSection];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-gray-50 text-gray-800 dark:bg-[#1e1e1e] dark:text-gray-200">
      <CommonToolsToolbar
        activeTool={tab.state.activeTool}
        onToolChange={(activeTool) => update({ activeTool })}
      />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl p-5 lg:p-7">
          <header className="mb-5 flex items-start justify-between gap-5">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-brand dark:text-violet-300">{isNetworkTool ? 'NETWORK WORKSPACE' : 'LOCAL WORKSPACE'}</p>
              <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{pageLabel}</h1>
              <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">当前结果跟随本工具 Tab，关闭后立即清除。</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              输入不落盘
            </span>
          </header>

          {tab.state.activeTool === 'time' && (
            <div className="space-y-4">
              <Surface>
                <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4 dark:border-white/[0.07]">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand dark:bg-brand/20 dark:text-violet-200">
                    <Clock3 className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-white">一次输入，完成全部转换</h2>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">支持 Unix 秒、Unix 毫秒、ISO 8601 和 yyyy-MM-dd HH:mm:ss</p>
                  </div>
                  {timeResult.ok && (
                    <span className="ml-auto shrink-0 rounded-full bg-brand/10 px-2.5 py-1 text-[10px] font-semibold text-brand dark:bg-brand/20 dark:text-violet-200">
                      已识别：{timeResult.value.source}
                    </span>
                  )}
                </div>
                <div className="p-5">
                  <label htmlFor={`${tab.id}-time`} className="mb-2 block text-xs font-medium text-gray-600 dark:text-gray-300">时间或时间戳</label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id={`${tab.id}-time`}
                      value={tab.state.timeInput}
                      onChange={(event) => update({ timeInput: event.target.value })}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="例如 1721620800 或 2026-07-22 14:30:00"
                      className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-2.5 font-mono text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-[#1e1e1e] dark:text-gray-100 dark:focus:border-violet-400"
                    />
                    <FocusSafeButton
                      type="button"
                      onClick={() => update({ timeInput: String(Date.now()) })}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand px-3.5 text-xs font-semibold text-white transition hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      使用当前时间
                    </FocusSafeButton>
                    <FocusSafeButton
                      type="button"
                      aria-label="清空时间输入"
                      title="清空"
                      onClick={() => update({ timeInput: '' })}
                      disabled={!tab.state.timeInput}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-400 transition hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-30 dark:border-white/10 dark:hover:text-violet-200"
                    >
                      <Eraser className="h-4 w-4" />
                    </FocusSafeButton>
                  </div>
                  <div className="mt-4 border-t border-gray-100 pt-4 dark:border-white/[0.07]">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">快捷时间</span>
                      <span className="text-[10px] text-gray-400 dark:text-gray-500">按设备本地时间，周一为每周开始</span>
                    </div>
                    <div role="group" aria-label="快捷时间" className="flex flex-wrap gap-2">
                      {TIME_SHORTCUTS.map((shortcut) => (
                        <FocusSafeButton
                          key={shortcut.id}
                          type="button"
                          onClick={() => update({ timeInput: getTimeShortcutValue(shortcut.id) })}
                          className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-[11px] font-medium text-gray-600 transition hover:border-brand/30 hover:bg-brand/5 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-violet-400/30 dark:hover:bg-brand/15 dark:hover:text-violet-200"
                        >
                          {shortcut.label}
                        </FocusSafeButton>
                      ))}
                    </div>
                  </div>
                </div>
              </Surface>

              {!timeResult.ok ? (
                <div className="flex min-h-56 items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white/50 px-6 text-center dark:border-white/10 dark:bg-white/[0.02]">
                  <div>
                    <Clock3 className="mx-auto mb-3 h-7 w-7 text-gray-300 dark:text-gray-600" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{timeResult.error}</p>
                    <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">输入后会同时生成时间戳与常用日期格式。</p>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="md:col-span-2 rounded-2xl border border-brand/20 bg-gradient-to-br from-brand/10 via-white to-cyan-50 p-5 dark:border-brand/25 dark:from-brand/20 dark:via-[#252526] dark:to-cyan-950/20">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-brand dark:text-violet-300">格式化时间</span>
                        <code className="rounded-md border border-brand/15 bg-white/70 px-2 py-1 font-mono text-[10px] text-gray-500 dark:border-white/10 dark:bg-black/15 dark:text-gray-400">yyyy-MM-dd HH:mm:ss</code>
                      </div>
                      <CopyControl label="格式化时间" value={timeResult.value.local} copyKey="time-local" copiedKey={copiedKey} onCopy={handleCopy} />
                    </div>
                    <p className="break-all font-mono text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{timeResult.value.local}</p>
                    <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500">按设备本地时间输出</p>
                  </div>
                  <ResultTile label="Unix 秒" value={timeResult.value.unixSeconds} copyKey="time-seconds" copiedKey={copiedKey} onCopy={handleCopy} />
                  <ResultTile label="Unix 毫秒" value={timeResult.value.unixMilliseconds} copyKey="time-milliseconds" copiedKey={copiedKey} onCopy={handleCopy} />
                  <ResultTile label="UTC / ISO" value={timeResult.value.iso} copyKey="time-iso" copiedKey={copiedKey} onCopy={handleCopy} />
                  <ResultTile label="日期 / 时间" value={`${timeResult.value.date}  ·  ${timeResult.value.time}`} copyKey="time-date-time" copiedKey={copiedKey} onCopy={handleCopy} />
                </div>
              )}
            </div>
          )}

          {tab.state.activeTool === 'curl' && (
            <div className="space-y-4">
              <Surface>
                <div className="flex items-center gap-3 border-b border-gray-100 bg-white px-5 py-4 text-gray-900 dark:border-white/10 dark:bg-[#17161d] dark:text-white">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand dark:bg-violet-400/15 dark:text-violet-300">
                    <TerminalSquare className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold">Command Deck</h2>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">粘贴 cURL，立即拆解请求结构</p>
                  </div>
                  <span className="ml-auto flex items-center gap-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    不发送请求
                  </span>
                </div>
                <div className="bg-white dark:bg-[#17161d] p-4 sm:p-5">
                  <label htmlFor={`${tab.id}-curl`} className="sr-only">cURL 命令</label>
                  <textarea
                    id={`${tab.id}-curl`}
                    value={tab.state.curlInput}
                    onChange={(event) => update({ curlInput: event.target.value })}
                    spellCheck={false}
                    placeholder={'curl https://api.example.com/users \\\n  -H \'Authorization: Bearer token\''}
                    className="min-h-52 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-4 py-4 font-mono text-xs leading-6 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600 dark:focus:border-violet-400/60 dark:focus:ring-violet-400/10"
                  />
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <p className="text-[10px] leading-4 text-gray-500 dark:text-gray-500">
                      支持 method、headers、query 与 body
                      <span className="ml-2 text-gray-400 dark:text-gray-600">{tab.state.curlInput.length} chars</span>
                    </p>
                    <FocusSafeButton
                      type="button"
                      onClick={() => update({ curlInput: '' })}
                      disabled={!tab.state.curlInput}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[10px] font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-white dark:focus-visible:ring-violet-400/50"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      清空
                    </FocusSafeButton>
                  </div>
                </div>
              </Surface>

              {!curlResult.ok ? (
                <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white/50 px-6 text-center dark:border-white/10 dark:bg-white/[0.02]">
                  <div>
                    <FileJson2 className="mx-auto mb-3 h-8 w-8 text-gray-300 dark:text-gray-600" />
                    <p className="text-sm text-gray-500 dark:text-gray-400">{curlResult.error}</p>
                    <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">解析后可在 Query、Headers 和 Body 之间快速切换。</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <Surface>
                    <div className="flex flex-col gap-4 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center dark:border-white/[0.07]">
                      <div className="min-w-0 flex-1">
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.13em] text-brand dark:text-violet-300">请求概览</p>
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="shrink-0 rounded-md bg-brand px-2 py-1 font-mono text-[10px] font-bold text-white">{curlResult.value.method}</span>
                          <p className="min-w-0 break-all font-mono text-xs leading-5 text-gray-800 dark:text-gray-200">{curlResult.value.url}</p>
                        </div>
                      </div>
                      <FocusSafeButton
                        type="button"
                        onClick={() => handleCopy('curl-json', JSON.stringify(curlResult.value, null, 2))}
                        className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-gray-200 px-3 text-[10px] font-semibold text-gray-600 transition hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-white/10 dark:text-gray-300 dark:hover:text-violet-200"
                      >
                        {copiedKey === 'curl-json' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedKey === 'curl-json' ? '已复制' : '复制完整 JSON'}
                      </FocusSafeButton>
                    </div>
                    <div className="grid md:grid-cols-2">
                      <ResultRow label="Method" value={curlResult.value.method} copyKey="curl-method" copiedKey={copiedKey} onCopy={handleCopy} />
                      <ResultRow label="URL" value={curlResult.value.url} copyKey="curl-url" copiedKey={copiedKey} onCopy={handleCopy} />
                    </div>
                  </Surface>

                  <Surface>
                    <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.07]">
                      <div role="tablist" aria-label="cURL 解析结果分区" className="inline-flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1 dark:bg-black/20">
                        {CURL_SECTIONS.map((section) => {
                          const count = section.id === 'query'
                            ? curlResult.value.query.length
                            : section.id === 'headers'
                              ? curlResult.value.headers.length
                              : Number(Boolean(curlResult.value.body));
                          const active = curlSection === section.id;
                          return (
                            <FocusSafeButton
                              key={section.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setCurlSection(section.id)}
                              className={`inline-flex h-8 shrink-0 items-center gap-2 rounded-lg px-3 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${active ? 'bg-white text-brand shadow-sm dark:bg-white/10 dark:text-violet-200' : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'}`}
                            >
                              {section.label}
                              <span className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${active ? 'bg-brand/10 text-brand dark:bg-violet-400/15 dark:text-violet-200' : 'bg-gray-200/70 text-gray-400 dark:bg-white/[0.06] dark:text-gray-500'}`}>{count}</span>
                            </FocusSafeButton>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500">选择分区查看解析内容</p>
                    </div>
                    {activeCurlPresentation && (
                      <div role="tabpanel" className="m-4 overflow-hidden rounded-xl border border-slate-800 bg-[#111827] shadow-inner shadow-black/20">
                        <div className="flex min-h-11 items-center justify-between gap-3 border-b border-white/[0.07] px-4">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="text-xs font-semibold text-slate-100">{activeCurlSection.title}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${activeCurlPresentation.isJson ? 'bg-emerald-400/10 text-emerald-300' : 'bg-white/[0.06] text-slate-400'}`}>
                              {activeCurlPresentation.isJson ? 'JSON · 已格式化' : '原始文本'}
                            </span>
                          </div>
                          <CopyControl
                            label={activeCurlSection.title}
                            value={activeCurlPresentation.display}
                            copyKey={`curl-${curlSection}`}
                            copiedKey={copiedKey}
                            onCopy={handleCopy}
                          />
                        </div>
                        <JsonCodeBlock
                          presentation={activeCurlPresentation}
                          emptyLabel={`${activeCurlSection.title}为空`}
                        />
                      </div>
                    )}
                  </Surface>

                  {curlResult.value.warnings.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300">
                      <div className="mb-1 flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        解析提示
                      </div>
                      {curlResult.value.warnings.map((warning) => <div key={warning}>{warning}</div>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab.state.activeTool === 'http' && (
            <HttpRequestTool tab={tab} update={update} />
          )}

          {tab.state.activeTool === 'crypto' && (
            <CryptoTool tab={tab} update={update} />
          )}

          {tab.state.activeTool === 'translation' && (
            <TranslationTool tab={tab} update={update} />
          )}
        </div>
      </main>
    </div>
  );
}

export default CommonToolsPage;
