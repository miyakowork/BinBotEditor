import { useEffect, useRef, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { resolveUnlockPrompt, useAiVaultStore } from '../ai/vaultStore';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';

export default function AiVaultDialog() {
  const status = useAiVaultStore((state) => state.status);
  const open = useAiVaultStore((state) => state.promptOpen);
  const busy = useAiVaultStore((state) => state.busy);
  const error = useAiVaultStore((state) => state.error);
  const submitPassword = useAiVaultStore((state) => state.submitPassword);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const initializing = status === 'uninitialized';

  useTemporaryFocus({
    active: open,
    containerRef: dialogRef,
    initialFocusRef: passwordRef,
    onEscape: () => {
      if (!busy) resolveUnlockPrompt(false);
    },
  });

  useEffect(() => {
    if (!open) {
      setPassword('');
      setConfirmation('');
      setLocalError(null);
    }
  }, [open]);

  if (!open || (status !== 'locked' && status !== 'uninitialized')) return null;

  const handleSubmit = async () => {
    if (busy) return;
    if (password.length < 8) {
      setLocalError('密码至少 8 个字符。');
      return;
    }
    if (initializing && password !== confirmation) {
      setLocalError('两次输入的密码不一致。');
      return;
    }
    setLocalError(null);
    await submitPassword(password);
  };

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 backdrop-blur-sm"
      onDismiss={() => {
        if (!busy) resolveUnlockPrompt(false);
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-vault-title"
        className="w-[380px] rounded-xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-[#3c3c3c] dark:bg-[#252526]"
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void handleSubmit();
          }
        }}
      >
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand dark:text-violet-300">
            <KeyRound className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 id="ai-vault-title" className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {initializing ? '创建 AI 保险库' : '解锁 AI 保险库'}
            </h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {initializing ? 'API Key 将加密保存在本机 App 数据中。' : '解锁后，本次运行期间不再询问。'}
            </p>
          </div>
        </div>

        <label className="mb-1 block text-xs text-gray-600 dark:text-gray-300" htmlFor="ai-vault-password">
          保险库密码
        </label>
        <input
          ref={passwordRef}
          id="ai-vault-password"
          type="password"
          autoComplete={initializing ? 'new-password' : 'current-password'}
          value={password}
          disabled={busy}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand dark:border-[#4a4a4a] dark:bg-[#1e1e1e] dark:text-gray-100"
        />

        {initializing && (
          <>
            <label className="mb-1 mt-3 block text-xs text-gray-600 dark:text-gray-300" htmlFor="ai-vault-confirmation">
              确认密码
            </label>
            <input
              id="ai-vault-confirmation"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              disabled={busy}
              onChange={(event) => setConfirmation(event.target.value)}
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand dark:border-[#4a4a4a] dark:bg-[#1e1e1e] dark:text-gray-100"
            />
          </>
        )}

        <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
          至少 8 个字符。密码无法找回，请妥善保存。
        </p>
        {(localError || error) && (
          <p role="alert" className="mt-2 rounded-md bg-red-50 px-2.5 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {localError || error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <FocusSafeButton
            disabled={busy}
            onClick={() => resolveUnlockPrompt(false)}
            className="rounded-md px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#333]"
          >
            取消
          </FocusSafeButton>
          <FocusSafeButton
            disabled={busy || !password}
            onClick={() => void handleSubmit()}
            className="flex min-w-[84px] items-center justify-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {initializing ? '创建并解锁' : '解锁'}
          </FocusSafeButton>
        </div>
      </div>
    </FocusSafeBackdrop>
  );
}
