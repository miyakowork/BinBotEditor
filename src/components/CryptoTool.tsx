import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eraser,
  FileKey2,
  Hash,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';
import type {
  CryptoAesDirection,
  CryptoDigestAlgorithm,
  CryptoEncoding,
  CryptoTransformDirection,
  CryptoWorkspace,
  ToolTab,
  ToolTabState,
} from '../types.ts';
import { useEditorStore } from '../store/editorStore.ts';
import { copyText } from '../utils/copyText.ts';
import { decryptText, digestText, encryptText, transformText } from '../tools/cryptoTools.ts';
import { createCryptoState } from '../tools/toolTabs.ts';
import FocusSafeButton from './ui/FocusSafeButton.tsx';

interface CryptoToolProps {
  tab: ToolTab;
  update: (patch: Partial<ToolTabState>) => void;
}

const WORKSPACES: Array<{ id: CryptoWorkspace; label: string; description: string }> = [
  { id: 'encoding', label: '编码', description: 'Base64、Hex 与 URL 编解码' },
  { id: 'digest', label: '摘要', description: '不可逆的 SHA-2 摘要' },
  { id: 'aes', label: 'AES-GCM', description: '密码派生密钥的本地加解密' },
];

const ENCODINGS: Array<{ id: CryptoEncoding; label: string }> = [
  { id: 'base64', label: 'Base64' },
  { id: 'base64url', label: 'Base64URL' },
  { id: 'hex', label: 'Hex' },
  { id: 'url', label: 'URL 编码' },
];

const DIGESTS: CryptoDigestAlgorithm[] = ['SHA-256', 'SHA-384', 'SHA-512'];

function SegmentButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <FocusSafeButton
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 ${
        active
          ? 'bg-white text-violet-700 shadow-sm dark:bg-white/10 dark:text-violet-200'
          : 'text-gray-500 hover:text-violet-700 dark:text-gray-400 dark:hover:text-violet-200'
      }`}
    >
      {children}
    </FocusSafeButton>
  );
}

function CryptoTool({ tab, update }: CryptoToolProps) {
  const crypto = tab.state.crypto;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [tab.id]);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const updateCrypto = (patch: Partial<typeof crypto>) => {
    update({ crypto: { ...crypto, ...patch } });
  };

  const editCrypto = (patch: Partial<typeof crypto>) => {
    updateCrypto({
      ...patch,
      status: 'idle',
      error: '',
      requestId: crypto.requestId + 1,
    });
  };

  const updateCurrentCrypto = (patch: Partial<typeof crypto>) => {
    const current = useEditorStore.getState().tabs.find((candidate) => candidate.id === tab.id);
    if (current?.kind !== 'tools') return;
    useEditorStore.getState().updateToolTabState(tab.id, {
      crypto: { ...current.state.crypto, ...patch },
    });
  };

  const run = async () => {
    if (crypto.status === 'loading') return;
    const requestId = crypto.requestId + 1;
    const snapshot = { ...crypto };
    updateCrypto({ status: 'loading', requestId, error: '' });
    try {
      let output: string;
      if (snapshot.workspace === 'encoding') {
        output = transformText(snapshot.input, snapshot.transformDirection, snapshot.encoding);
      } else if (snapshot.workspace === 'digest') {
        output = await digestText(snapshot.input, snapshot.digestAlgorithm);
      } else if (snapshot.aesDirection === 'encrypt') {
        output = await encryptText(snapshot.input, snapshot.password);
      } else {
        output = await decryptText(snapshot.input, snapshot.password);
      }

      const current = useEditorStore.getState().tabs.find((candidate) => candidate.id === tab.id);
      if (current?.kind !== 'tools' || current.state.crypto.requestId !== requestId) return;
      updateCurrentCrypto({ output, status: 'success', error: '' });
    } catch (error) {
      const current = useEditorStore.getState().tabs.find((candidate) => candidate.id === tab.id);
      if (current?.kind !== 'tools' || current.state.crypto.requestId !== requestId) return;
      const message = error instanceof Error ? error.message : '处理失败，请检查输入。';
      updateCurrentCrypto({ status: 'error', error: message });
    }
  };

  const copyOutput = async () => {
    if (!crypto.output) return;
    setCopied(await copyText(crypto.output));
  };

  const inputLabel = crypto.workspace === 'aes'
    ? crypto.aesDirection === 'encrypt' ? '待加密文本' : '密文 JSON 信封'
    : crypto.workspace === 'digest' ? '待计算文本' : crypto.transformDirection === 'encode' ? '原始文本' : '待解码内容';
  const inputPlaceholder = crypto.workspace === 'aes' && crypto.aesDirection === 'decrypt'
    ? '{\n  "v": 1,\n  "alg": "AES-GCM-256",\n  ...\n}'
    : crypto.workspace === 'digest' ? '输入任意文本，生成不可逆摘要…' : '输入要处理的内容…';
  const runLabel = crypto.workspace === 'aes'
    ? crypto.aesDirection === 'encrypt' ? '加密' : '解密'
    : crypto.workspace === 'digest' ? '计算摘要' : crypto.transformDirection === 'encode' ? '编码' : '解码';

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#252526] dark:shadow-black/20">
        <div className="flex flex-col gap-4 border-b border-gray-100 bg-white px-5 py-4 dark:border-white/[0.07] dark:bg-[#17161d] sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-700 dark:bg-violet-400/15 dark:text-violet-200">
              <KeyRound className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">编码与加密</h2>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">完全本地处理；密码、明文和结果不写入文件或会话</p>
            </div>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300 sm:ml-auto">
            <ShieldCheck className="h-3.5 w-3.5" />
            仅本地处理
          </span>
        </div>

        <div className="border-b border-gray-100 bg-gray-50 px-4 py-2 dark:border-white/[0.07] dark:bg-black/10 sm:px-5">
          <div role="tablist" aria-label="编码与加密模式" className="flex gap-1 overflow-x-auto rounded-xl bg-violet-500/5 p-1 dark:bg-violet-300/5">
            {WORKSPACES.map((workspace) => (
              <SegmentButton
                key={workspace.id}
                active={crypto.workspace === workspace.id}
                onClick={() => editCrypto({ workspace: workspace.id })}
              >
                {workspace.label}
              </SegmentButton>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500">
            {WORKSPACES.find((workspace) => workspace.id === crypto.workspace)?.description}
          </p>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {crypto.workspace === 'encoding' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-violet-500/5 p-1 dark:bg-violet-300/5">
                {(['encode', 'decode'] as CryptoTransformDirection[]).map((direction) => (
                  <SegmentButton key={direction} active={crypto.transformDirection === direction} onClick={() => editCrypto({ transformDirection: direction })}>
                    {direction === 'encode' ? '编码' : '解码'}
                  </SegmentButton>
                ))}
              </div>
              <label className="sr-only" htmlFor={`${tab.id}-crypto-encoding`}>编码格式</label>
              <select
                id={`${tab.id}-crypto-encoding`}
                value={crypto.encoding}
                onChange={(event) => editCrypto({ encoding: event.target.value as CryptoEncoding })}
                className="h-9 rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 dark:border-white/10 dark:bg-black/20 dark:text-gray-200"
              >
                {ENCODINGS.map((encoding) => <option key={encoding.id} value={encoding.id}>{encoding.label}</option>)}
              </select>
            </div>
          )}

          {crypto.workspace === 'digest' && (
            <div className="flex flex-wrap items-center gap-2">
              <Hash className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              <div className="flex rounded-xl bg-violet-500/5 p-1 dark:bg-violet-300/5">
                {DIGESTS.map((algorithm) => (
                  <SegmentButton key={algorithm} active={crypto.digestAlgorithm === algorithm} onClick={() => editCrypto({ digestAlgorithm: algorithm })}>
                    {algorithm}
                  </SegmentButton>
                ))}
              </div>
              <span className="text-[10px] text-amber-700 dark:text-amber-300">摘要不可解密，也不适合作为密码存储方案。</span>
            </div>
          )}

          {crypto.workspace === 'aes' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-violet-500/5 p-1 dark:bg-violet-300/5">
                  {(['encrypt', 'decrypt'] as CryptoAesDirection[]).map((direction) => (
                    <SegmentButton key={direction} active={crypto.aesDirection === direction} onClick={() => editCrypto({ aesDirection: direction })}>
                      {direction === 'encrypt' ? '加密' : '解密'}
                    </SegmentButton>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] text-gray-500 dark:text-gray-400"><LockKeyhole className="h-3.5 w-3.5" />AES-GCM-256 · PBKDF2-HMAC-SHA-256</span>
              </div>
              <label className="block max-w-xl">
                <span className="mb-1.5 block text-xs font-semibold text-gray-600 dark:text-gray-300">密码</span>
                <input
                  aria-label="加解密密码"
                  type="password"
                  value={crypto.password}
                  onChange={(event) => editCrypto({ password: event.target.value })}
                  autoComplete="new-password"
                  spellCheck={false}
                  placeholder="仅保留在当前工具页内存中"
                  className="h-10 w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 font-mono text-xs text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600"
                />
              </label>
              <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-5 text-amber-800 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
                <FileKey2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                仅用于开发调试；本工具不保存密码，关闭工具 Tab 后不可恢复。请勿把它当作密码管理器。
              </p>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1.5 flex h-7 items-center text-xs font-semibold text-gray-600 dark:text-gray-300">{inputLabel}</span>
              <textarea
                aria-label={inputLabel}
                value={crypto.input}
                onChange={(event) => editCrypto({ input: event.target.value })}
                spellCheck={false}
                placeholder={inputPlaceholder}
                className="min-h-64 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 font-mono text-xs leading-6 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 dark:border-white/10 dark:bg-black/20 dark:text-gray-100 dark:placeholder:text-gray-600"
              />
            </label>
            <div className="min-w-0">
              <div className="mb-1.5 flex h-7 items-center justify-between gap-3">
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">结果</span>
                <FocusSafeButton
                  type="button"
                  aria-label="复制结果"
                  title="复制结果"
                  disabled={!crypto.output}
                  onClick={() => void copyOutput()}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[10px] font-semibold text-gray-500 transition hover:bg-violet-50 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 disabled:opacity-30 dark:text-gray-400 dark:hover:bg-violet-400/10 dark:hover:text-violet-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? '已复制' : '复制'}
                </FocusSafeButton>
              </div>
              <textarea
                aria-label="处理结果"
                value={crypto.output}
                readOnly
                spellCheck={false}
                placeholder="执行后在此显示结果"
                className="min-h-64 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 font-mono text-xs leading-6 text-gray-900 outline-none placeholder:text-gray-400 dark:border-white/10 dark:bg-[#111827] dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          {crypto.error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-300/20 dark:bg-rose-300/10 dark:text-rose-200">{crypto.error}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-white/[0.07]">
            <p className="text-[10px] leading-5 text-gray-400 dark:text-gray-500">AES 结果包含版本、算法、迭代次数、salt、IV 和密文；只有相同密码才能解密。</p>
            <div className="flex shrink-0 items-center gap-2">
              <FocusSafeButton
                type="button"
                aria-label="清空编码与加密内容"
                title="清空全部内容"
                onClick={() => update({ crypto: createCryptoState() })}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-[11px] font-semibold text-gray-500 transition hover:border-rose-200 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 dark:border-white/10 dark:text-gray-400 dark:hover:border-rose-300/30 dark:hover:text-rose-200"
              >
                <Eraser className="h-3.5 w-3.5" />
                清空
              </FocusSafeButton>
              <FocusSafeButton
                type="button"
                disabled={crypto.status === 'loading'}
                onClick={() => void run()}
                className="inline-flex h-9 min-w-24 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-[11px] font-bold text-white transition hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 disabled:opacity-45"
              >
                {crypto.status === 'loading' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                {crypto.status === 'loading' ? '处理中' : runLabel}
              </FocusSafeButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default CryptoTool;
