import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Braces,
  CalendarClock,
  Check,
  Clock3,
  Copy,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { DateTimePreset } from '../tools/timeTools';
import { formatDateTime, parseTimestamp } from '../tools/timeTools';
import { parseCurlCommand } from '../tools/curlParser';
import type { ToolKind, ToolTab } from '../types';
import { useEditorStore } from '../store/editorStore';
import { copyText } from '../utils/copyText';
import FocusSafeButton from './ui/FocusSafeButton';

interface CommonToolsPageProps {
  tab: ToolTab;
}

interface ResultRowProps {
  label: string;
  value: string;
  copyKey: string;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
  mono?: boolean;
}

const tools: Array<{ id: ToolKind; label: string; description: string; icon: typeof Clock3 }> = [
  { id: 'timestamp', label: '时间戳转换', description: '秒 / 毫秒自动识别', icon: Clock3 },
  { id: 'date-time', label: '时间格式化', description: '常用时间格式快速输出', icon: CalendarClock },
  { id: 'curl', label: 'cURL 解析', description: '只解析，不发送请求', icon: TerminalSquare },
];

const presets: Array<{ id: DateTimePreset; label: string }> = [
  { id: 'local-date-time', label: '日期时间' },
  { id: 'iso', label: 'ISO 8601' },
  { id: 'date', label: '仅日期' },
  { id: 'time', label: '仅时间' },
];

function ToolCard({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20">
      <div className="border-b border-gray-100 px-5 py-4 dark:border-white/[0.07]">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-100">{title}</h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{hint}</p>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function ResultRow({ label, value, copyKey, copiedKey, onCopy, mono = true }: ResultRowProps) {
  return (
    <div className="group grid min-w-0 grid-cols-[5rem_minmax(0,1fr)_2rem] items-center gap-2 border-b border-gray-100 px-3 py-2.5 last:border-b-0 dark:border-white/[0.06]">
      <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</span>
      <span className={`min-w-0 break-all text-sm text-gray-800 dark:text-gray-200 ${mono ? 'font-mono' : ''}`}>
        {value || '—'}
      </span>
      <FocusSafeButton
        type="button"
        aria-label={`复制${label}`}
        title={`复制${label}`}
        onClick={() => onCopy(copyKey, value)}
        disabled={!value}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-400 opacity-70 transition hover:bg-gray-100 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-20 dark:hover:bg-white/[0.07] dark:hover:text-violet-300"
      >
        {copiedKey === copyKey ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
      </FocusSafeButton>
    </div>
  );
}

function EmptyResult({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-36 items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50/70 px-6 text-center text-xs leading-5 text-gray-400 dark:border-white/10 dark:bg-black/10 dark:text-gray-500">
      {children}
    </div>
  );
}

function CommonToolsPage({ tab }: CommonToolsPageProps) {
  const updateToolTabState = useEditorStore((state) => state.updateToolTabState);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const deferredCurlInput = useDeferredValue(tab.state.curlInput);

  const timestampResult = useMemo(
    () => parseTimestamp(tab.state.timestampInput),
    [tab.state.timestampInput],
  );
  const dateTimeResult = useMemo(
    () => formatDateTime(tab.state.dateTimeInput, tab.state.dateTimePreset),
    [tab.state.dateTimeInput, tab.state.dateTimePreset],
  );
  const curlResult = useMemo(() => parseCurlCommand(deferredCurlInput), [deferredCurlInput]);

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

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-gray-50 text-gray-800 dark:bg-[#1e1e1e] dark:text-gray-200">
      <nav className="w-52 shrink-0 border-r border-gray-200 bg-white/80 p-3 dark:border-[#2d2d2d] dark:bg-[#202020]" aria-label="常用工具">
        <div className="mb-3 px-2 pt-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
            <Braces className="h-4 w-4 text-brand dark:text-violet-300" />
            常用工具
          </div>
          <p className="mt-1 pl-6 text-[11px] text-gray-400 dark:text-gray-500">所有处理均在本地完成</p>
        </div>
        <div className="space-y-1">
          {tools.map(({ id, label, description, icon: Icon }) => {
            const selected = tab.state.activeTool === id;
            return (
              <FocusSafeButton
                key={id}
                type="button"
                onClick={() => update({ activeTool: id })}
                className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${selected
                  ? 'bg-brand/10 text-brand dark:bg-violet-400/15 dark:text-violet-200'
                  : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200'
                }`}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium">{label}</span>
                  <span className={`mt-0.5 block truncate text-[10px] ${selected ? 'text-brand/70 dark:text-violet-300/65' : 'text-gray-400 dark:text-gray-500'}`}>
                    {description}
                  </span>
                </span>
              </FocusSafeButton>
            );
          })}
        </div>
      </nav>

      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl p-5 lg:p-7">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-white">
                {tools.find((tool) => tool.id === tab.state.activeTool)?.label}
              </h1>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                当前结果跟随本工具 Tab，关闭后立即清除。
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              仅本地处理
            </span>
          </div>

          {tab.state.activeTool === 'timestamp' && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <ToolCard title="输入时间戳" hint="自动区分秒级与毫秒级 Unix 时间戳">
                <label htmlFor={`${tab.id}-timestamp`} className="mb-2 block text-xs font-medium text-gray-600 dark:text-gray-300">
                  Unix 时间戳
                </label>
                <input
                  id={`${tab.id}-timestamp`}
                  value={tab.state.timestampInput}
                  onChange={(event) => update({ timestampInput: event.target.value })}
                  inputMode="numeric"
                  spellCheck={false}
                  placeholder="例如 1721620800"
                  className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 font-mono text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-[#1e1e1e] dark:text-gray-100 dark:focus:border-violet-400"
                />
                <p className="mt-3 text-[11px] leading-5 text-gray-400 dark:text-gray-500">
                  小于 1000 亿按秒处理，其余按毫秒处理。
                </p>
              </ToolCard>
              <ToolCard title="转换结果" hint="同时显示本地时间与 UTC 时间">
                {!timestampResult.ok ? (
                  <EmptyResult>{timestampResult.error}</EmptyResult>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-white/10">
                    <ResultRow label="单位" value={timestampResult.value.unit === 'seconds' ? '秒（s）' : '毫秒（ms）'} copyKey="timestamp-unit" copiedKey={copiedKey} onCopy={handleCopy} mono={false} />
                    <ResultRow label="本地时间" value={timestampResult.value.local} copyKey="timestamp-local" copiedKey={copiedKey} onCopy={handleCopy} />
                    <ResultRow label="UTC / ISO" value={timestampResult.value.iso} copyKey="timestamp-iso" copiedKey={copiedKey} onCopy={handleCopy} />
                  </div>
                )}
              </ToolCard>
            </div>
          )}

          {tab.state.activeTool === 'date-time' && (
            <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <ToolCard title="输入时间" hint="支持时间戳、ISO 8601 和本地日期时间">
                <label htmlFor={`${tab.id}-date-time`} className="mb-2 block text-xs font-medium text-gray-600 dark:text-gray-300">
                  原始时间
                </label>
                <input
                  id={`${tab.id}-date-time`}
                  value={tab.state.dateTimeInput}
                  onChange={(event) => update({ dateTimeInput: event.target.value })}
                  spellCheck={false}
                  placeholder="2026-07-22 14:30:00"
                  className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 font-mono text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-[#1e1e1e] dark:text-gray-100 dark:focus:border-violet-400"
                />
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {presets.map((preset) => (
                    <FocusSafeButton
                      key={preset.id}
                      type="button"
                      onClick={() => update({ dateTimePreset: preset.id })}
                      className={`rounded-md border px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${tab.state.dateTimePreset === preset.id
                        ? 'border-brand bg-brand/5 font-medium text-brand dark:border-violet-400/50 dark:bg-violet-400/10 dark:text-violet-200'
                        : 'border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-white/10 dark:text-gray-400 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {preset.label}
                    </FocusSafeButton>
                  ))}
                </div>
              </ToolCard>
              <ToolCard title="格式化结果" hint="按所选格式生成可复制文本">
                {!dateTimeResult.ok ? (
                  <EmptyResult>{dateTimeResult.error}</EmptyResult>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-white/10">
                    <ResultRow label="结果" value={dateTimeResult.value} copyKey="date-time-result" copiedKey={copiedKey} onCopy={handleCopy} />
                  </div>
                )}
              </ToolCard>
            </div>
          )}

          {tab.state.activeTool === 'curl' && (
            <div className="grid gap-4 xl:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.1fr)]">
              <ToolCard title="粘贴 cURL" hint="支持常用请求方法、请求头、查询参数与请求体">
                <label htmlFor={`${tab.id}-curl`} className="mb-2 block text-xs font-medium text-gray-600 dark:text-gray-300">
                  cURL 命令
                </label>
                <textarea
                  id={`${tab.id}-curl`}
                  value={tab.state.curlInput}
                  onChange={(event) => update({ curlInput: event.target.value })}
                  spellCheck={false}
                  placeholder={'curl https://api.example.com/users \\\n+  -H \'Authorization: Bearer token\''}
                  className="min-h-64 w-full resize-y rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 font-mono text-xs leading-5 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-[#1e1e1e] dark:text-gray-100 dark:focus:border-violet-400"
                />
                <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  仅在当前页面解析文本，不会执行命令或发送网络请求。
                </div>
              </ToolCard>
              <ToolCard title="解析结果" hint="以结构化方式查看请求信息">
                {!curlResult.ok ? (
                  <EmptyResult>{curlResult.error}</EmptyResult>
                ) : (
                  <div className="space-y-3">
                    <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-white/10">
                      <ResultRow label="Method" value={curlResult.value.method} copyKey="curl-method" copiedKey={copiedKey} onCopy={handleCopy} />
                      <ResultRow label="URL" value={curlResult.value.url} copyKey="curl-url" copiedKey={copiedKey} onCopy={handleCopy} />
                      <ResultRow label="Query" value={curlResult.value.query.length ? JSON.stringify(curlResult.value.query, null, 2) : ''} copyKey="curl-query" copiedKey={copiedKey} onCopy={handleCopy} />
                      <ResultRow label="Headers" value={curlResult.value.headers.length ? JSON.stringify(curlResult.value.headers, null, 2) : ''} copyKey="curl-headers" copiedKey={copiedKey} onCopy={handleCopy} />
                      <ResultRow label="Body" value={curlResult.value.body ?? ''} copyKey="curl-body" copiedKey={copiedKey} onCopy={handleCopy} />
                    </div>
                    <FocusSafeButton
                      type="button"
                      onClick={() => handleCopy('curl-json', JSON.stringify(curlResult.value, null, 2))}
                      className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-violet-400/40 dark:hover:text-violet-200"
                    >
                      {copiedKey === 'curl-json' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'curl-json' ? '已复制' : '复制完整 JSON'}
                    </FocusSafeButton>
                    {curlResult.value.warnings.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300">
                        <div className="mb-1 flex items-center gap-1.5 font-medium">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          解析提示
                        </div>
                        {curlResult.value.warnings.map((warning) => <div key={warning}>{warning}</div>)}
                      </div>
                    )}
                  </div>
                )}
              </ToolCard>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default CommonToolsPage;
