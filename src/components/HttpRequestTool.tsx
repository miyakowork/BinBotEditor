import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  ChevronRight,
  Clock3,
  Code2,
  Copy,
  FileJson2,
  Globe2,
  LoaderCircle,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { HttpKeyValue, HttpRequestDraft, ToolTab, ToolTabState } from '../types.ts';
import { parseCurlCommand } from '../tools/curlParser.ts';
import { sendHttpRequest } from '../tools/httpClient.ts';
import {
  buildHttpRequestPayload,
  createHttpDraftFromCurl,
  hasHttpDraftContent,
} from '../tools/httpRequest.ts';
import { prepareJsonPresentation } from '../tools/jsonPresentation.ts';
import { createHttpKeyValue } from '../tools/toolTabs.ts';
import { useEditorStore } from '../store/editorStore.ts';
import { copyText } from '../utils/copyText.ts';
import FocusSafeButton from './ui/FocusSafeButton.tsx';

interface HttpRequestToolProps {
  tab: ToolTab;
  update: (patch: Partial<ToolTabState>) => void;
}

type RequestSection = 'params' | 'headers' | 'body';
type ResponseSection = 'body' | 'headers';

const METHOD_OPTIONS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const BODY_OPTIONS: Array<{ value: HttpRequestDraft['bodyKind']; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'json', label: 'JSON' },
  { value: 'text', label: 'Text' },
  { value: 'form', label: 'Form URL Encoded' },
];

const JSON_TOKEN_CLASSES = {
  plain: 'text-slate-300',
  key: 'text-sky-300',
  string: 'text-emerald-300',
  number: 'text-amber-300',
  boolean: 'text-fuchsia-300',
  null: 'text-rose-300',
  punctuation: 'text-slate-500',
} as const;

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function errorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  const messages: Record<string, string> = {
    invalid_request: '请求参数无效，请检查 URL、方法和 Headers。',
    timeout: '请求超时（30 秒）。',
    connection_failed: '无法连接到目标服务。',
    request_failed: '请求未能完成，请稍后重试。',
    response_read_failed: '响应读取失败。',
  };
  if (code && messages[code]) return messages[code];
  return '请求未能完成，请检查网络和服务状态。';
}

function SectionButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <FocusSafeButton
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
        active
          ? 'bg-white text-brand shadow-sm dark:bg-white/10 dark:text-violet-200'
          : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
      }`}
    >
      {children}
    </FocusSafeButton>
  );
}

function KeyValueEditor({
  label,
  rows,
  valueLabel,
  onChange,
  readOnly = false,
}: {
  label: string;
  rows: HttpKeyValue[];
  valueLabel: string;
  onChange: (rows: HttpKeyValue[]) => void;
  readOnly?: boolean;
}) {
  const updateRow = (id: string, patch: Partial<HttpKeyValue>) => {
    onChange(rows.map((row) => row.id === id ? { ...row, ...patch } : row));
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-white/10">
      <div className="grid grid-cols-[2rem_minmax(8rem,0.8fr)_minmax(10rem,1.2fr)_3rem] gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.1em] text-gray-400 dark:border-white/[0.07] dark:bg-black/10 dark:text-gray-500">
        <span className="sr-only">启用</span>
        <span>{label}</span>
        <span>{valueLabel}</span>
        <span className="sr-only">操作</span>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-white/[0.07]">
        {rows.length === 0 && (
          <div className="px-4 py-7 text-center text-xs text-gray-400 dark:text-gray-500">
            暂无{label}。可添加一行，或从 cURL 直接导入。
          </div>
        )}
        {rows.map((row) => (
          <div key={row.id} className="grid grid-cols-[2rem_minmax(8rem,0.8fr)_minmax(10rem,1.2fr)_3rem] items-center gap-2 px-3 py-2">
            <input
              aria-label={`启用 ${row.name || label}`}
              type="checkbox"
              checked={row.enabled}
              disabled={readOnly}
              onChange={(event) => updateRow(row.id, { enabled: event.target.checked })}
              className="h-3.5 w-3.5 rounded border-gray-300 text-brand focus:ring-brand/30 dark:border-white/20 dark:bg-black/20"
            />
            <input
              aria-label={`${label}名称`}
              value={row.name}
              readOnly={readOnly}
              onChange={(event) => updateRow(row.id, { name: event.target.value })}
              spellCheck={false}
              placeholder={label === '参数' ? 'page' : 'Authorization'}
              className="min-w-0 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 font-mono text-xs text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600"
            />
            <input
              aria-label={`${label}值`}
              value={row.value}
              readOnly={readOnly}
              onChange={(event) => updateRow(row.id, { value: event.target.value })}
              spellCheck={false}
              placeholder={label === '参数' ? '1' : 'Bearer token'}
              className="min-w-0 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 font-mono text-xs text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600"
            />
            {readOnly ? <span /> : (
              <FocusSafeButton
                type="button"
                aria-label={`删除${label}`}
                title="删除"
                onClick={() => onChange(rows.filter((candidate) => candidate.id !== row.id))}
                className="grid h-7 w-7 place-items-center rounded-md text-gray-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 dark:hover:bg-rose-400/10 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </FocusSafeButton>
            )}
          </div>
        ))}
      </div>
      {!readOnly && (
        <div className="border-t border-gray-100 bg-gray-50/70 px-3 py-2 dark:border-white/[0.07] dark:bg-black/10">
          <FocusSafeButton
            type="button"
            onClick={() => onChange([...rows, createHttpKeyValue()])}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-semibold text-gray-500 transition hover:bg-white hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:text-gray-400 dark:hover:bg-white/[0.07] dark:hover:text-violet-200"
          >
            <Plus className="h-3.5 w-3.5" />
            添加{label}
          </FocusSafeButton>
        </div>
      )}
    </div>
  );
}

function JsonCodeBlock({ body }: { body: string }) {
  const presentation = useMemo(() => prepareJsonPresentation(body), [body]);
  return (
    <pre className="max-h-[34rem] min-h-64 overflow-auto p-4 font-mono text-xs leading-6 selection:bg-violet-400/30">
      <code>
        {presentation.tokens.map((token, index) => (
          <span key={`${token.kind}-${index}`} className={JSON_TOKEN_CLASSES[token.kind]}>{token.value}</span>
        ))}
      </code>
    </pre>
  );
}

function HttpRequestTool({ tab, update }: HttpRequestToolProps) {
  const http = tab.state.http;
  const [requestSection, setRequestSection] = useState<RequestSection>('params');
  const [responseSection, setResponseSection] = useState<ResponseSection>('body');
  const [needsImportConfirm, setNeedsImportConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const parsedCurl = useMemo(() => parseCurlCommand(http.curlInput), [http.curlInput]);

  useEffect(() => {
    setNeedsImportConfirm(false);
    setRequestSection('params');
    setResponseSection('body');
  }, [tab.id]);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const updateHttp = (patch: Partial<typeof http>) => {
    update({ http: { ...http, ...patch } });
  };

  const updateDraft = (patch: Partial<HttpRequestDraft>) => {
    updateHttp({ draft: { ...http.draft, ...patch } });
  };

  const applyCurlImport = () => {
    if (!parsedCurl.ok) return;
    update({
      http: {
        ...http,
        draft: createHttpDraftFromCurl(parsedCurl.value),
        curlInput: '',
        importOpen: false,
        status: 'idle',
        error: '',
        response: null,
      },
    });
    setNeedsImportConfirm(false);
  };

  const handleImport = () => {
    if (!parsedCurl.ok) return;
    if (hasHttpDraftContent(http.draft) && !needsImportConfirm) {
      setNeedsImportConfirm(true);
      return;
    }
    applyCurlImport();
  };

  const updateCurrentRequest = (patch: Partial<typeof http>) => {
    const current = useEditorStore.getState().tabs.find((candidate) => candidate.id === tab.id);
    if (!current || current.kind !== 'tools') return;
    useEditorStore.getState().updateToolTabState(tab.id, {
      http: { ...current.state.http, ...patch },
    });
  };

  const handleSend = async () => {
    if (http.status === 'loading') return;
    const built = buildHttpRequestPayload(http.draft);
    if (!built.ok) {
      updateHttp({ status: 'error', error: built.error, response: null });
      return;
    }

    const requestId = http.requestId + 1;
    updateHttp({ status: 'loading', requestId, error: '', response: null });
    try {
      const response = await sendHttpRequest(built.value);
      const current = useEditorStore.getState().tabs.find((candidate) => candidate.id === tab.id);
      if (current?.kind !== 'tools' || current.state.http.requestId !== requestId) return;
      updateCurrentRequest({ status: 'success', error: '', response });
    } catch (error) {
      const current = useEditorStore.getState().tabs.find((candidate) => candidate.id === tab.id);
      if (current?.kind !== 'tools' || current.state.http.requestId !== requestId) return;
      updateCurrentRequest({ status: 'error', error: errorMessage(error), response: null });
    }
  };

  const handleCopyResponse = async () => {
    const body = http.response?.body;
    if (!body) return;
    setCopied(await copyText(body));
  };

  const responseBody = http.response?.body ?? '';
  const responsePresentation = useMemo(() => prepareJsonPresentation(responseBody), [responseBody]);

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20">
        <div className="flex flex-col gap-4 border-b border-gray-100 bg-white px-5 py-4 dark:border-white/[0.07] dark:bg-[#17161d] sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-cyan-500/10 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300">
              <Globe2 className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Request Deck</h2>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">构建、导入并显式发送 HTTP 请求</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[10px] font-semibold text-cyan-700 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              输入不落盘
            </span>
            <FocusSafeButton
              type="button"
              disabled={http.status === 'loading'}
              onClick={() => {
                updateHttp({ importOpen: !http.importOpen, curlInput: http.importOpen ? '' : http.curlInput });
                setNeedsImportConfirm(false);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-[11px] font-semibold text-gray-600 transition hover:border-cyan-300 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/50 disabled:opacity-40 dark:border-white/10 dark:text-gray-300 dark:hover:border-cyan-300/40 dark:hover:text-cyan-200"
            >
              <Upload className="h-3.5 w-3.5" />
              导入 cURL
            </FocusSafeButton>
          </div>
        </div>

        {http.importOpen && (
          <div className="border-b border-cyan-100 bg-cyan-50/50 p-4 dark:border-cyan-300/10 dark:bg-cyan-950/15 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor={`${tab.id}-http-curl`} className="text-xs font-semibold text-gray-700 dark:text-gray-200">粘贴 cURL 命令</label>
              <span className="font-mono text-[10px] text-gray-400 dark:text-gray-500">不会自动发送</span>
            </div>
            <textarea
              id={`${tab.id}-http-curl`}
              value={http.curlInput}
              onChange={(event) => updateHttp({ curlInput: event.target.value })}
              spellCheck={false}
              placeholder={'curl https://api.example.com/users \\\n+  -H \'Authorization: Bearer token\''}
              className="min-h-32 w-full resize-y rounded-xl border border-cyan-100 bg-white px-3.5 py-3 font-mono text-xs leading-6 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 dark:border-cyan-300/15 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600 dark:focus:border-cyan-300"
            />
            {!parsedCurl.ok && http.curlInput.trim() && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-300"><AlertCircle className="h-3.5 w-3.5" />{parsedCurl.error}</p>
            )}
            {parsedCurl.ok && http.curlInput.trim() && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-cyan-800 dark:text-cyan-200">
                <span className="font-mono font-semibold">{parsedCurl.value.method}</span>
                <ChevronRight className="h-3 w-3 text-cyan-500" />
                <span className="max-w-full truncate font-mono">{parsedCurl.value.url}</span>
              </div>
            )}
            {parsedCurl.ok && parsedCurl.value.warnings.length > 0 && (
              <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-700 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
                {parsedCurl.value.warnings.map((warning) => <div key={warning}>{warning}；该项不会自动生效。</div>)}
              </div>
            )}
            {needsImportConfirm && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-700 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>导入将覆盖当前请求内容。</span>
                <FocusSafeButton type="button" onClick={applyCurlImport} className="rounded-md bg-amber-600 px-2 py-1 font-semibold text-white transition hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">确认覆盖</FocusSafeButton>
                <FocusSafeButton type="button" onClick={() => setNeedsImportConfirm(false)} className="rounded-md px-2 py-1 font-semibold transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 dark:hover:bg-white/10">取消</FocusSafeButton>
              </div>
            )}
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-[10px] text-gray-400 dark:text-gray-500">支持 method、URL、Query、Headers 与常见 data 选项。</p>
              <FocusSafeButton
                type="button"
                disabled={!parsedCurl.ok || !http.curlInput.trim()}
                onClick={handleImport}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-[11px] font-semibold text-white transition hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-40"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                应用导入
              </FocusSafeButton>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor={`${tab.id}-http-method`}>请求方法</label>
            <select
              id={`${tab.id}-http-method`}
              value={http.draft.method}
              disabled={http.status === 'loading'}
              onChange={(event) => updateDraft({ method: event.target.value })}
              className="h-11 shrink-0 rounded-xl border border-gray-200 bg-gray-50 px-3 font-mono text-xs font-bold text-cyan-700 outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 disabled:opacity-60 dark:border-white/10 dark:bg-black/20 dark:text-cyan-300"
            >
              {METHOD_OPTIONS.map((method) => <option key={method} value={method}>{method}</option>)}
            </select>
            <label className="sr-only" htmlFor={`${tab.id}-http-url`}>请求 URL</label>
            <input
              id={`${tab.id}-http-url`}
              value={http.draft.url}
              disabled={http.status === 'loading'}
              onChange={(event) => updateDraft({ url: event.target.value })}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  void handleSend();
                }
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder="https://api.example.com/v1/users"
              className="min-w-0 flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 font-mono text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 disabled:opacity-60 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600 dark:focus:border-cyan-300"
            />
            <FocusSafeButton
              type="button"
              disabled={!http.draft.url.trim() || http.status === 'loading'}
              onClick={() => void handleSend()}
              className="inline-flex h-11 min-w-28 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {http.status === 'loading' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {http.status === 'loading' ? '发送中' : '发送'}
            </FocusSafeButton>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-gray-400 dark:text-gray-500">
            <span>⌘ / Ctrl + Enter 发送</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={http.draft.followRedirects}
                disabled={http.status === 'loading'}
                onChange={(event) => updateDraft({ followRedirects: event.target.checked })}
                className="h-3.5 w-3.5 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500/30 dark:border-white/20 dark:bg-black/20"
              />
              跟随重定向（最多 5 次）
            </label>
            <span>超时 30 秒 · 响应预览最多 5 MB</span>
          </div>
        </div>

        <div className="border-t border-gray-100 dark:border-white/[0.07]">
          <div role="tablist" aria-label="HTTP 请求配置" className="flex gap-1 overflow-x-auto bg-gray-50 px-4 py-2 dark:bg-black/10 sm:px-5">
            <SectionButton active={requestSection === 'params'} onClick={() => setRequestSection('params')}>Params <span className="rounded bg-gray-200/70 px-1.5 py-0.5 font-mono text-[9px] text-gray-500 dark:bg-white/[0.07] dark:text-gray-400">{http.draft.query.length}</span></SectionButton>
            <SectionButton active={requestSection === 'headers'} onClick={() => setRequestSection('headers')}>Headers <span className="rounded bg-gray-200/70 px-1.5 py-0.5 font-mono text-[9px] text-gray-500 dark:bg-white/[0.07] dark:text-gray-400">{http.draft.headers.length}</span></SectionButton>
            <SectionButton active={requestSection === 'body'} onClick={() => setRequestSection('body')}>Body</SectionButton>
          </div>
          <div className="p-4 sm:p-5">
            {requestSection === 'params' && <KeyValueEditor label="参数" valueLabel="值" rows={http.draft.query} onChange={(query) => updateDraft({ query })} />}
            {requestSection === 'headers' && <KeyValueEditor label="Header" valueLabel="值" rows={http.draft.headers} onChange={(headers) => updateDraft({ headers })} />}
            {requestSection === 'body' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {BODY_OPTIONS.map((option) => (
                    <FocusSafeButton
                      key={option.value}
                      type="button"
                      aria-pressed={http.draft.bodyKind === option.value}
                      disabled={http.status === 'loading'}
                      onClick={() => updateDraft({ bodyKind: option.value })}
                      className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-40 ${
                        http.draft.bodyKind === option.value
                          ? 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-300/30 dark:bg-cyan-300/10 dark:text-cyan-200'
                          : 'border-gray-200 text-gray-500 hover:border-cyan-200 hover:text-cyan-700 dark:border-white/10 dark:text-gray-400 dark:hover:text-cyan-200'
                      }`}
                    >{option.label}</FocusSafeButton>
                  ))}
                </div>
                {http.draft.bodyKind === 'none' ? (
                  <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-gray-200 bg-gray-50/50 px-5 text-center text-xs text-gray-400 dark:border-white/10 dark:bg-black/10 dark:text-gray-500">此请求不发送 Body。</div>
                ) : (
                  <textarea
                    aria-label="请求 Body"
                    value={http.draft.body}
                    disabled={http.status === 'loading'}
                    onChange={(event) => updateDraft({ body: event.target.value })}
                    onKeyDown={(event) => {
                      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                        event.preventDefault();
                        void handleSend();
                      }
                    }}
                    spellCheck={false}
                    placeholder={http.draft.bodyKind === 'json' ? '{\n  "name": "BinBot"\n}' : '输入请求内容…'}
                    className="min-h-52 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 font-mono text-xs leading-6 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/10 disabled:opacity-60 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600 dark:focus:border-cyan-300"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {http.status === 'error' && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-300/20 dark:bg-rose-300/10 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {http.error}
        </div>
      )}

      {http.response && (
        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20">
          <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 dark:border-white/[0.07] sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span className={`rounded-md px-2 py-1 font-mono text-[10px] font-bold ${http.response.status >= 200 && http.response.status < 400 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300'}`}>{http.response.status}</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400"><Clock3 className="h-3.5 w-3.5" />{http.response.durationMs} ms</span>
              <span className="text-[11px] text-gray-500 dark:text-gray-400">{formatBytes(http.response.size)}{http.response.truncated ? ' · 已截断' : ''}</span>
              {http.response.contentType && <span className="max-w-full truncate rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[9px] text-gray-500 dark:bg-white/[0.06] dark:text-gray-400">{http.response.contentType}</span>}
            </div>
            <span className="max-w-full truncate font-mono text-[10px] text-gray-400 dark:text-gray-500">{http.response.url}</span>
          </div>
          <div role="tablist" aria-label="HTTP 响应内容" className="flex items-center justify-between gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2 dark:border-white/[0.07] dark:bg-black/10 sm:px-5">
            <div className="flex gap-1 overflow-x-auto">
              <SectionButton active={responseSection === 'body'} onClick={() => setResponseSection('body')}>Body</SectionButton>
              <SectionButton active={responseSection === 'headers'} onClick={() => setResponseSection('headers')}>Headers <span className="rounded bg-gray-200/70 px-1.5 py-0.5 font-mono text-[9px] text-gray-500 dark:bg-white/[0.07] dark:text-gray-400">{http.response.headers.length}</span></SectionButton>
            </div>
            {responseSection === 'body' && http.response.body && (
              <FocusSafeButton type="button" onClick={() => void handleCopyResponse()} className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[10px] font-semibold text-gray-500 transition hover:bg-white hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 dark:text-gray-400 dark:hover:bg-white/[0.07] dark:hover:text-cyan-200">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}{copied ? '已复制' : '复制'}
              </FocusSafeButton>
            )}
          </div>
          {responseSection === 'body' && (
            http.response.bodyKind === 'binary'
              ? <div className="grid min-h-64 place-items-center px-5 text-center"><div><FileJson2 className="mx-auto mb-3 h-7 w-7 text-gray-300 dark:text-gray-600" /><p className="text-sm text-gray-500 dark:text-gray-400">这是二进制响应，当前版本不预览内容。</p><p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">已接收 {formatBytes(http.response.size)}。</p></div></div>
              : <div className="overflow-hidden bg-[#111827]"><div className="flex items-center gap-2 border-b border-white/[0.07] px-4 py-2 text-[10px] text-slate-400"><Code2 className="h-3.5 w-3.5" />{responsePresentation.isJson ? 'JSON · 已格式化' : '原始文本'}</div><JsonCodeBlock body={responseBody} /></div>
          )}
          {responseSection === 'headers' && <KeyValueEditor label="Header" valueLabel="值" rows={http.response.headers.map((header, index) => ({ ...header, id: `response-${index}`, enabled: true }))} onChange={() => undefined} readOnly />}
        </section>
      )}

      {!http.response && http.status !== 'error' && (
        <div className="flex min-h-44 items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white/50 px-6 text-center dark:border-white/10 dark:bg-white/[0.02]">
          <div>
            <Send className="mx-auto mb-3 h-7 w-7 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">填好请求后显式发送。</p>
            <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">请求、凭据和响应仅保留在当前工具 Tab 内存中。</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default HttpRequestTool;
