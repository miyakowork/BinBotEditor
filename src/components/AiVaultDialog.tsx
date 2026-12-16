import { useEffect, useRef, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { resolveUnlockPrompt, useAiVaultStore } from '../ai/vaultStore';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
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
  const passwordRef = useRef<HTMLInputElement>(null);
  const initializing = status === 'uninitialized';

  useEffect(() => {
    if (!open) {
      setPassword('');
      setConfirmation('');
      setLocalError(null);
    }
  }, [open]);

  if (!open || (status !== 'locked' && status !== 'uninitialized')) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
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
    <Dialog open onOpenChange={(open) => { if (!open && !busy) resolveUnlockPrompt(false); }}>
      <DialogContent initialFocus={passwordRef} className="w-[380px] p-5">
        <form onSubmit={handleSubmit}>
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">
                {initializing ? '创建 AI 保险库' : '解锁 AI 保险库'}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                {initializing ? 'API Key 将加密保存在本机 App 数据中。' : '解锁后，本次运行期间不再询问。'}
              </DialogDescription>
            </div>
          </div>

          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="ai-vault-password">
            保险库密码
          </label>
          <Input
            className="w-full"
            ref={passwordRef}
            id="ai-vault-password"
            type="password"
            autoComplete={initializing ? 'new-password' : 'current-password'}
            value={password}
            disabled={busy}
            onChange={(event) => setPassword(event.target.value)}
          />

          {initializing && (
            <>
              <label className="mb-1 mt-3 block text-xs text-muted-foreground" htmlFor="ai-vault-confirmation">
                确认密码
              </label>
              <Input
                className="w-full"
                id="ai-vault-confirmation"
                type="password"
                autoComplete="new-password"
                value={confirmation}
                disabled={busy}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </>
          )}

          <p className="mt-2 text-[11px] text-muted-foreground">
            至少 8 个字符。密码无法找回，请妥善保存。
          </p>
          {(localError || error) && (
            <p role="alert" className="mt-2 rounded-md bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
              {localError || error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <FocusSafeButton
              disabled={busy}
              onClick={() => resolveUnlockPrompt(false)}
              variant="ghost"
              size="default"
            >
              取消
            </FocusSafeButton>
            <FocusSafeButton
              disabled={busy || !password}
              type="submit"
              variant="default"
              size="default"
              className="min-w-[84px]"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {initializing ? '创建并解锁' : '解锁'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
