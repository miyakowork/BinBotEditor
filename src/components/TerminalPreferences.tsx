import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  DEFAULT_TERMINAL_PREFERENCES, MAX_KEYWORD_LENGTH, MAX_KEYWORDS, normalizeTerminalPreferences,
  saveTerminalPreferences, terminalFontFamily, terminalTheme, useTerminalPreferences,
  type KeywordRule, type TerminalPreferences as Preferences,
} from '../terminal/appearance';
import { listSystemFonts } from '../utils/fileOps';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import CustomNumberInput from './ui/CustomNumberInput';
import CustomSelect from './ui/CustomSelect';
import CustomToggle from './ui/CustomToggle';
import FocusSafeButton from './ui/FocusSafeButton';

interface Props {
  open: boolean;
  onClose: () => void;
}

const inherit = { label: '跟随编辑器', value: 'inherit' };
const environments = [
  { label: '用户环境（默认）', value: 'user' },
  { label: '隔离环境', value: 'isolated' },
];
const sizes = [inherit, ...Array.from({ length: 23 }, (_, i) => ({ value: String(10 + i), label: `${10 + i} px` }))];
const cursors = [
  { label: '竖线', value: 'bar' }, { label: '方块', value: 'block' }, { label: '下划线', value: 'underline' },
];

export default function TerminalPreferences({ open, onClose }: Props) {
  if (!open) return null;
  return <PreferencesDialog onClose={onClose} />;
}

function PreferencesDialog({ onClose }: Pick<Props, 'onClose'>) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(useTerminalPreferences.getState);
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    void listSystemFonts().then(fonts => {
      if (!cancelled && Array.isArray(fonts)) setSystemFonts(fonts.filter(font => typeof font === 'string'));
    }).catch(() => { /* Bundled and previously selected fonts remain available. */ });
    return () => { cancelled = true; };
  }, []);

  const fonts = useMemo(() => {
    const families = new Set(['JetBrains Mono', ...systemFonts]);
    if (draft.fontFamily) families.add(draft.fontFamily.split('"')[1]);
    return [inherit, ...Array.from(families).flatMap(label => {
      const value = terminalFontFamily(label);
      return value ? [{ label, value }] : [];
    })];
  }, [draft.fontFamily, systemFonts]);
  const change = (values: Partial<Preferences>) => setDraft(current => ({ ...current, ...values }));
  const updateRule = (at: number, values: Partial<KeywordRule>) => change({
    rules: draft.rules.map((r, index) => index === at ? { ...r, ...values } : r),
  });
  const canSave = normalizeTerminalPreferences(draft).rules.length === draft.rules.length;
  const addRule = () => {
    const theme = terminalTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
    change({ rules: [...draft.rules, { keyword: '', color: theme.magenta, wholeWord: false, caseSensitive: false }] });
  };

  return (
    <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent data-terminal-dialog="" ref={dialogRef} initialFocus={dialogRef} className="flex w-[520px] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <DialogTitle className="text-[15px] font-semibold">终端设置</DialogTitle>
          <FocusSafeButton variant="ghost" size="icon" onClick={onClose} aria-label="关闭终端设置">
            <X size={16} />
          </FocusSafeButton>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 text-[13px]">
          <div className="border-b border-border py-3.5">
            <div className="flex items-center justify-between gap-4">
              <span>启动环境</span>
              <CustomSelect ariaLabel="启动环境" value={draft.isolated ? 'isolated' : 'user'} options={environments}
                onChange={v => change({ isolated: v === 'isolated' })} />
            </div>
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
              {draft.isolated ? '跳过用户启动脚本，保留内置终端功能。' : '加载用户的 Shell 配置、别名和插件。'}
              仅影响新建或重开的终端和分屏。
            </p>
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center justify-items-end gap-x-4 gap-y-3 py-4 [&>span]:justify-self-start">
            <span>终端字体</span>
            <CustomSelect ariaLabel="终端字体" value={draft.fontFamily ?? inherit.value} options={fonts} searchable
              onChange={v => change({ fontFamily: v === inherit.value ? null : v })} />
            <span>字号</span>
            <CustomSelect ariaLabel="终端字号" value={String(draft.fontSize ?? inherit.value)} options={sizes}
              onChange={v => change({ fontSize: v === inherit.value ? null : Number(v) })} />
            <span>行高</span>
            <CustomNumberInput ariaLabel="终端行高" min={1} max={2} step={0.05} value={draft.lineHeight}
              onChange={lineHeight => change({ lineHeight })} />
            <span>光标样式</span>
            <CustomSelect ariaLabel="光标样式" value={draft.cursorStyle} options={cursors}
              onChange={v => change({ cursorStyle: v as Preferences['cursorStyle'] })} />
            <span>光标闪烁</span>
            <CustomToggle accessibleLabel="光标闪烁" checked={draft.cursorBlink}
              onChange={cursorBlink => change({ cursorBlink })} />
            <span>内置日志高亮</span>
            <CustomToggle accessibleLabel="内置日志高亮" checked={draft.highlightLogs}
              onChange={highlightLogs => change({ highlightLogs })} />
          </div>
          <div className="border-t border-border py-3.5">
            <div className="flex items-center justify-between">
              <span className="font-medium">自定义关键词</span>
              <FocusSafeButton variant="ghost" size="sm" disabled={draft.rules.length >= MAX_KEYWORDS || !canSave}
                onClick={addRule}><Plus size={14} />添加关键词</FocusSafeButton>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              按顺序匹配纯文本，保留程序已有配色。最多 {MAX_KEYWORDS} 条。
            </DialogDescription>
            {draft.rules.map((rule, i) => (
              <div className="mt-2 flex flex-wrap items-center gap-2" key={i}>
                <Input aria-label={`关键词 ${i + 1}`} autoFocus={!rule.keyword} className="h-8 min-w-20 flex-1 px-2 text-xs"
                  placeholder="输入关键词" maxLength={MAX_KEYWORD_LENGTH} value={rule.keyword} spellCheck={false}
                  aria-invalid={!rule.keyword.trim()} autoComplete="off"
                  onChange={e => updateRule(i, { keyword: e.target.value })} />
                <input type="color" className="h-7 w-7 cursor-pointer rounded border border-input bg-transparent p-0.5"
                  aria-label={`关键词 ${i + 1} 颜色`} value={rule.color} onChange={e => updateRule(i, { color: e.target.value })} />
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={rule.wholeWord} onChange={e => updateRule(i, { wholeWord: e.target.checked })} />
                  全词
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={rule.caseSensitive} onChange={e => updateRule(i, { caseSensitive: e.target.checked })} />
                  区分大小写
                </label>
                <FocusSafeButton variant="ghost" size="icon" aria-label={`移除关键词 ${i + 1}`} className="hover:text-destructive"
                  onClick={() => change({ rules: draft.rules.filter((_, index) => index !== i) })}>
                  <Trash2 size={14} />
                </FocusSafeButton>
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <FocusSafeButton variant="ghost" size="sm" className="mr-auto" onClick={() => setDraft(DEFAULT_TERMINAL_PREFERENCES)}>恢复默认</FocusSafeButton>
          <FocusSafeButton variant="ghost" size="default" onClick={onClose}>取消</FocusSafeButton>
          <FocusSafeButton variant="default" size="default" disabled={!canSave}
            onClick={() => { saveTerminalPreferences(draft); onClose(); }}>应用</FocusSafeButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
