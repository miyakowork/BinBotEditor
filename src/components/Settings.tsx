import { useState, useEffect, useRef } from 'react';
import {
  X,
  Type,
  Palette,
  FileText,
  PanelLeft,
  Monitor,
  Loader2,
  Keyboard,
  FolderOpen,
  SlidersHorizontal,
  Info,
  Bot,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
} from 'lucide-react';
import { useSettingsStore, EditorSettings } from '../store/settingsStore';
import { useEditorStore } from '../store/editorStore';
import { listSystemFonts, pickFolder, listDirectory } from '../utils/fileOps';
import CustomSelect from './ui/CustomSelect';
import CustomSlider from './ui/CustomSlider';
import CustomNumberInput from './ui/CustomNumberInput';
import CustomToggle from './ui/CustomToggle';
import Tooltip from './ui/Tooltip';
import ShortcutRecorder from './ui/ShortcutRecorder';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';
import {
  deleteProviderSecret,
  validateAndSetProviderSecret,
} from '../ai/client';
import {
  deleteProviderCredential,
  saveValidatedProviderCredential,
} from '../ai/providerCredential';
import type { AiError, AiErrorCode } from '../ai/types';
import { useAiCatalogStore } from '../ai/catalogStore';
import { ensureAiVaultUnlocked, useAiVaultStore } from '../ai/vaultStore';
import {
  SHORTCUT_DEFS,
  EDITOR_BUILTIN_SHORTCUTS,
  defaultShortcuts,
  shortcutDef,
  formatAccel,
  syncMenuShortcuts,
} from '../utils/shortcuts';

type Category = 'editor' | 'sidebar' | 'ui' | 'appearance' | 'files' | 'ai' | 'shortcuts' | 'about';
type CredentialStatus = 'unknown' | 'configured' | 'unconfigured';
type CredentialBusy = 'saving-and-validating' | 'deleting' | null;
type CredentialMessageTone = 'success' | 'error' | null;

const CATEGORIES: { id: Category; label: string; icon: React.ReactNode }[] = [
  { id: 'editor', label: '编辑器', icon: <Type className="w-4 h-4" /> },
  { id: 'sidebar', label: '侧边栏', icon: <PanelLeft className="w-4 h-4" /> },
  { id: 'ui', label: '界面', icon: <Monitor className="w-4 h-4" /> },
  { id: 'appearance', label: '外观', icon: <Palette className="w-4 h-4" /> },
  { id: 'files', label: '文件', icon: <FileText className="w-4 h-4" /> },
  { id: 'ai', label: 'AI', icon: <Bot className="w-4 h-4" /> },
  { id: 'shortcuts', label: '快捷键', icon: <Keyboard className="w-4 h-4" /> },
  { id: 'about', label: '关于', icon: <Info className="w-4 h-4" /> },
];

const APP_ICON_URL = new URL('../../icon-source.svg', import.meta.url).href;

// 快捷键分组顺序（取自注册表定义顺序）。
const SHORTCUT_GROUPS: string[] = SHORTCUT_DEFS.reduce<string[]>((groups, d) => {
  if (!groups.includes(d.group)) groups.push(d.group);
  return groups;
}, []);

const EDITOR_DEFAULT_FONT = {
  label: '系统默认 (SFMono/Menlo)',
  value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
};

const SIDEBAR_DEFAULT_FONT = {
  label: '系统默认',
  value: '-apple-system, BlinkMacSystemFont, sans-serif',
};

const UI_DEFAULT_FONT = {
  label: '系统默认',
  value: '-apple-system, BlinkMacSystemFont, sans-serif',
};

const AI_ERROR_MESSAGES: Record<AiErrorCode, string> = {
  not_configured: '请先保存 API Key',
  authentication_failed: 'API Key 无效',
  rate_limited: '请求过于频繁，请稍后重试',
  insufficient_balance: '账户余额不足',
  timeout: '请求超时，请稍后重试',
  service_unavailable: 'AI 服务暂不可用',
  invalid_response: 'AI 返回内容无效',
  provider_not_found: '未找到 AI 提供商',
  model_not_found: '未找到 AI 模型',
  vault_locked: '请先解锁 AI 保险库',
  vault_not_initialized: '请先创建 AI 保险库',
  vault_unlock_failed: '保险库密码错误或文件已损坏',
};

function aiErrorMessage(error: unknown): string {
  const code = (error as Partial<AiError> | null)?.code;
  return code && code in AI_ERROR_MESSAGES
    ? AI_ERROR_MESSAGES[code as AiErrorCode]
    : '操作失败，请稍后重试';
}

/** Build font options from system font names, with a default option prepended */
function buildFontOptions(
  systemFonts: string[],
  defaultOption: { label: string; value: string },
): { label: string; value: string }[] {
  const dynamic = systemFonts.map((name) => ({
    label: name,
    value: `"${name}", monospace`,
  }));
  return [defaultOption, ...dynamic];
}

/** 单个设置行：标签 + 描述 + 控件（右侧） */
function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-border">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-foreground">{label}</div>
        {description && (
          <div className="text-xs text-muted-foreground mt-1 leading-relaxed break-words">{description}</div>
        )}
      </div>
      <div className="shrink-0 flex items-center pt-0.5">{children}</div>
    </div>
  );
}

/** 下拉选择（数字值，内部做字符串转换） */
function NumberSelect({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string;
  value: number;
  options: { label: string; value: number }[];
  onChange: (v: number) => void;
}) {
  const stringOptions = options.map((o) => ({ label: o.label, value: String(o.value) }));
  return (
    <CustomSelect
      ariaLabel={ariaLabel}
      value={String(value)}
      options={stringOptions}
      onChange={(v) => {
        const matched = options.find((o) => String(o.value) === v);
        if (matched) onChange(matched.value);
      }}
    />
  );
}

/** 分组标题 */
function SectionTitle({ title }: { title: string }) {
  return (
    <div className="pt-5 pb-1.5 first:pt-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
    </div>
  );
}

function SettingField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-2 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="[&>button]:w-full">{children}</div>
    </div>
  );
}

function Settings() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const updateShortcut = useSettingsStore((s) => s.updateShortcut);
  const resetShortcut = useSettingsStore((s) => s.resetShortcut);
  const resetAllShortcuts = useSettingsStore((s) => s.resetAllShortcuts);
  const setAiProvider = useSettingsStore((s) => s.setAiProvider);
  const setAiModel = useSettingsStore((s) => s.setAiModel);
  const closeSettings = useSettingsStore((s) => s.closeSettings);
  const initialCategory = useSettingsStore((s) => s.initialCategory);
  const theme = useEditorStore((s) => s.theme);
  const toggleTheme = useEditorStore((s) => s.toggleTheme);
  const openFolder = useEditorStore((s) => s.openFolder);
  const catalogStatus = useAiCatalogStore((s) => s.status);
  const providers = useAiCatalogStore((s) => s.providers);
  const loadAiCatalog = useAiCatalogStore((s) => s.load);
  const vaultStatus = useAiVaultStore((s) => s.status);
  const vaultBusy = useAiVaultStore((s) => s.busy);
  const vaultError = useAiVaultStore((s) => s.error);
  const lockVault = useAiVaultStore((s) => s.lock);
  const changeVaultPassword = useAiVaultStore((s) => s.changePassword);
  const resetVault = useAiVaultStore((s) => s.reset);

  const [category, setCategory] = useState<Category>(initialCategory ?? 'editor');
  const [aiView, setAiView] = useState<'main' | 'security'>('main');
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [fontsLoading, setFontsLoading] = useState(true);
  const [credentialStatus, setCredentialStatus] = useState<CredentialStatus>('unknown');
  const [credentialBusy, setCredentialBusy] = useState<CredentialBusy>(null);
  const [secretInput, setSecretInput] = useState('');
  const [credentialMessage, setCredentialMessage] = useState<string | null>(null);
  const [credentialMessageTone, setCredentialMessageTone] = useState<CredentialMessageTone>(null);
  const [vaultPasswordInput, setVaultPasswordInput] = useState('');
  const [vaultPasswordConfirmation, setVaultPasswordConfirmation] = useState('');
  const [vaultMessage, setVaultMessage] = useState<string | null>(null);
  const [vaultResetArmed, setVaultResetArmed] = useState(false);
  const credentialOperationRef = useRef(0);
  const credentialBusyRef = useRef<CredentialBusy>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setFontsLoading(true);
    listSystemFonts()
      .then((fonts) => {
        if (!cancelled) setSystemFonts(fonts);
      })
      .catch((err) => {
        console.error('Failed to load system fonts:', err);
      })
      .finally(() => {
        if (!cancelled) setFontsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentProvider = providers.find(({ id }) => id === settings.aiProviderId);
  const currentModelId = currentProvider
    ? settings.aiModelByProvider[currentProvider.id] ?? currentProvider.defaultModelId
    : '';
  const aiControlsDisabled = catalogStatus !== 'ready';
  const vaultStatusLabel = vaultStatus === 'unlocked'
    ? '已解锁'
    : vaultStatus === 'locked'
      ? '已锁定'
      : vaultStatus === 'uninitialized'
        ? '未创建'
        : '检查中';
  const vaultStatusDescription = vaultStatus === 'unlocked'
    ? 'AI 凭据已安全存储。'
    : vaultStatus === 'locked'
      ? '凭据已加密；使用时将请求保险库密码。'
      : vaultStatus === 'uninitialized'
        ? '首次保存 API Key 时将创建加密保险库。'
        : '正在检查本机保险库状态。';

  const editorFontOptions = buildFontOptions(systemFonts, EDITOR_DEFAULT_FONT);
  const sidebarFontOptions = buildFontOptions(systemFonts, SIDEBAR_DEFAULT_FONT);
  const uiFontOptions = buildFontOptions(systemFonts, UI_DEFAULT_FONT);

  const set = <K extends keyof EditorSettings>(key: K, value: EditorSettings[K]) =>
    updateSetting(key, value);

  // 选择并保存默认工作目录（同时立即打开）。
  const handlePickDefaultFolder = async () => {
    const path = await pickFolder();
    if (!path) return;
    set('defaultFolder', path);
    try {
      const tree = await listDirectory(path, settings.showHidden);
      openFolder(path, tree);
    } catch (err) {
      console.error('Failed to open default folder:', err);
    }
  };

  // 修改单个快捷键：先做冲突检测，通过后写入并同步至原生菜单。
  // 返回非空字符串表示错误信息（供录制控件展示）。
  const handleShortcutChange = (id: string, accel: string): string | null => {
    if (accel) {
      const conflict = SHORTCUT_DEFS.find(
        (d) => d.id !== id && (settings.shortcuts[d.id] ?? d.defaultAccel) === accel,
      );
      if (conflict) return `与「${conflict.label}」冲突`;
    }
    const nextShortcuts = { ...settings.shortcuts, [id]: accel };
    updateShortcut(id, accel);
    syncMenuShortcuts(nextShortcuts);
    return null;
  };

  // 单个快捷键恢复默认。
  const handleShortcutReset = (id: string) => {
    const def = shortcutDef(id);
    if (!def) return;
    const nextShortcuts = { ...settings.shortcuts, [id]: def.defaultAccel };
    resetShortcut(id);
    syncMenuShortcuts(nextShortcuts);
  };

  // 全部恢复默认。
  const handleShortcutResetAll = () => {
    const defaults = defaultShortcuts();
    resetAllShortcuts();
    syncMenuShortcuts(defaults);
  };

  const handleSecretSaveAndValidate = async () => {
    if (!currentProvider || !currentModelId || aiControlsDisabled || !secretInput.trim()) return;
    if (credentialBusy !== null || credentialBusyRef.current !== null) return;
    const operationId = ++credentialOperationRef.current;
    credentialBusyRef.current = 'saving-and-validating';
    setCredentialBusy('saving-and-validating');
    setCredentialMessage(null);
    setCredentialMessageTone(null);
    try {
      const result = await saveValidatedProviderCredential(
        {
          providerId: currentProvider.id,
          modelId: currentModelId,
          apiKey: secretInput.trim(),
        },
        {
          ensureUnlocked: ensureAiVaultUnlocked,
          validateAndSet: validateAndSetProviderSecret,
        },
      );
      if (result === 'cancelled') return;
      if (operationId !== credentialOperationRef.current) return;
      setSecretInput('');
      setCredentialStatus('configured');
      setCredentialMessage('API Key 已保存并验证');
      setCredentialMessageTone('success');
    } catch (error) {
      if (operationId === credentialOperationRef.current) {
        setCredentialMessage(aiErrorMessage(error));
        setCredentialMessageTone('error');
      }
    } finally {
      if (operationId === credentialOperationRef.current) {
        credentialBusyRef.current = null;
        setCredentialBusy(null);
      }
    }
  };

  const handleSecretDelete = async () => {
    if (!currentProvider || aiControlsDisabled || credentialBusy !== null || credentialBusyRef.current !== null) return;
    const operationId = ++credentialOperationRef.current;
    credentialBusyRef.current = 'deleting';
    setCredentialBusy('deleting');
    setCredentialMessage(null);
    setCredentialMessageTone(null);
    try {
      if (!await ensureAiVaultUnlocked()) return;
      await deleteProviderCredential(currentProvider.id, { deleteSecret: deleteProviderSecret });
      if (operationId !== credentialOperationRef.current) return;
      setCredentialStatus('unconfigured');
      setCredentialMessage('API Key 已删除');
      setCredentialMessageTone('success');
    } catch (error) {
      if (operationId === credentialOperationRef.current) {
        setCredentialMessage(aiErrorMessage(error));
        setCredentialMessageTone('error');
      }
    } finally {
      if (operationId === credentialOperationRef.current) {
        credentialBusyRef.current = null;
        setSecretInput('');
        setCredentialBusy(null);
      }
    }
  };

  const handleVaultAction = async () => {
    setVaultMessage(null);
    try {
      if (vaultStatus === 'unlocked') {
        await lockVault();
        setCredentialStatus('unknown');
        setVaultMessage('AI 保险库已锁定');
      } else {
        await ensureAiVaultUnlocked();
      }
    } catch {
      setVaultMessage('AI 保险库操作失败');
    }
  };

  const handleVaultPasswordChange = async () => {
    if (vaultPasswordInput.length < 8) {
      setVaultMessage('新密码至少 8 个字符');
      return;
    }
    if (vaultPasswordInput !== vaultPasswordConfirmation) {
      setVaultMessage('两次输入的新密码不一致');
      return;
    }
    try {
      await changeVaultPassword(vaultPasswordInput);
      setVaultPasswordInput('');
      setVaultPasswordConfirmation('');
      setVaultMessage('保险库密码已修改');
    } catch {
      setVaultMessage('修改保险库密码失败');
    }
  };

  const handleVaultReset = async () => {
    if (!vaultResetArmed) {
      setVaultResetArmed(true);
      setVaultMessage('再次点击“确认重置”将删除所有已保存的 API Key');
      return;
    }
    try {
      await resetVault();
      setVaultResetArmed(false);
      setCredentialStatus('unknown');
      setVaultPasswordInput('');
      setVaultPasswordConfirmation('');
      setVaultMessage('AI 保险库已重置，请重新创建并填写 API Key');
    } catch {
      setVaultMessage('重置 AI 保险库失败');
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) closeSettings(); }}>
      <DialogContent
        ref={dialogRef}
        initialFocus={dialogRef}
        className="flex h-[600px] max-h-[86vh] w-[780px] max-w-[92vw] flex-col overflow-hidden"
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between h-12 shrink-0 px-5 border-b border-border">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-primary" />
            <DialogTitle className="text-[15px] font-semibold">设置</DialogTitle>
          </div>
          <Tooltip content="关闭 (Esc)">
            <FocusSafeButton
              aria-label="关闭设置"
              variant="ghost"
              size="icon"
              onClick={closeSettings}
            >
              <X className="w-4 h-4" />
            </FocusSafeButton>
          </Tooltip>
        </div>

        <div className="flex-1 min-h-0 flex">
          {/* 左侧分类导航 */}
          <div className="shrink-0 w-40 overflow-y-auto border-r border-border bg-sidebar py-3 px-2">
            {CATEGORIES.map((c) => (
              <FocusSafeButton
                key={c.id}
                variant="ghost"
                aria-current={category === c.id ? 'page' : undefined}
                onClick={() => {
                  setCategory(c.id);
                  setAiView('main');
                }}
                className="mb-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-sidebar-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-accent-foreground"
              >
                {c.icon}
                <span>{c.label}</span>
              </FocusSafeButton>
            ))}
          </div>

          {/* 右侧设置项 */}
          <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden scrollbar-thin px-7 py-4">
            <div key={category} className="animate-fade-in">
          {category === 'editor' && (
            <>
              <SectionTitle title="字体" />

              <SettingRow label="编辑器字体" description={fontsLoading ? '正在加载系统字体…' : `共 ${systemFonts.length} 个系统字体`}>
                <div className="flex items-center gap-1.5">
                  {fontsLoading && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
                  <CustomSelect
                    ariaLabel="编辑器字体"
                    value={settings.fontFamily}
                    options={editorFontOptions}
                    onChange={(v) => set('fontFamily', v)}
                    searchable
                  />
                </div>
              </SettingRow>

              <SettingRow label="编辑器字号" description={`当前 ${settings.fontSize}px（12–24）`}>
                <CustomNumberInput
                  ariaLabel="编辑器字号"
                  min={12}
                  max={24}
                  step={1}
                  value={settings.fontSize}
                  onChange={(v) => set('fontSize', v)}
                  unit="px"
                />
              </SettingRow>

              <SettingRow label="编辑器行间距" description={`当前 ${settings.editorLineHeight.toFixed(1)}（1.0–2.0）`}>
                <CustomSlider
                  label="编辑器行间距"
                  min={1.0}
                  max={2.0}
                  step={0.1}
                  value={settings.editorLineHeight}
                  onChange={(v) => set('editorLineHeight', v)}
                />
              </SettingRow>

              <SectionTitle title="编辑行为" />

              <SettingRow label="Tab 宽度" description="一个制表符对应的空格数">
                <NumberSelect
                  ariaLabel="Tab 宽度"
                  value={settings.tabSize}
                  options={[
                    { label: '2', value: 2 },
                    { label: '4', value: 4 },
                    { label: '8', value: 8 },
                  ]}
                  onChange={(v) => set('tabSize', v)}
                />
              </SettingRow>

              <SettingRow label="自动换行" description="超出宽度时自动折行显示">
                <CustomToggle accessibleLabel="自动换行" checked={settings.wordWrap} onChange={(v) => set('wordWrap', v)} />
              </SettingRow>

              <SettingRow label="行号显示" description="在左侧显示行号">
                <CustomToggle accessibleLabel="行号显示" checked={settings.lineNumbers} onChange={(v) => set('lineNumbers', v)} />
              </SettingRow>

              <SettingRow label="括号匹配高亮" description="高亮匹配的括号对">
                <CustomToggle
                  accessibleLabel="括号匹配高亮"
                  checked={settings.bracketMatching}
                  onChange={(v) => set('bracketMatching', v)}
                />
              </SettingRow>
            </>
          )}

          {category === 'sidebar' && (
            <>
              <SectionTitle title="字体" />

              <SettingRow label="侧边栏字体" description={fontsLoading ? '正在加载系统字体…' : `共 ${systemFonts.length} 个系统字体`}>
                <div className="flex items-center gap-1.5">
                  {fontsLoading && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
                  <CustomSelect
                    ariaLabel="侧边栏字体"
                    value={settings.sidebarFontFamily}
                    options={sidebarFontOptions}
                    onChange={(v) => set('sidebarFontFamily', v)}
                    searchable
                  />
                </div>
              </SettingRow>

              <SettingRow label="侧边栏字号" description={`当前 ${settings.sidebarFontSize}px（10–24）`}>
                <CustomNumberInput
                  ariaLabel="侧边栏字号"
                  min={10}
                  max={24}
                  step={1}
                  value={settings.sidebarFontSize}
                  onChange={(v) => set('sidebarFontSize', v)}
                  unit="px"
                />
              </SettingRow>

              <SettingRow label="侧边栏行间距" description={`当前 ${settings.sidebarLineHeight.toFixed(1)}（1.0–2.0）`}>
                <CustomSlider
                  label="侧边栏行间距"
                  min={1.0}
                  max={2.0}
                  step={0.1}
                  value={settings.sidebarLineHeight}
                  onChange={(v) => set('sidebarLineHeight', v)}
                />
              </SettingRow>

              <SectionTitle title="布局" />

              <SettingRow label="缩进像素" description={`每层缩进 ${settings.sidebarIndent}px（8–24）`}>
                <CustomSlider
                  label="缩进像素"
                  min={8}
                  max={24}
                  step={1}
                  value={settings.sidebarIndent}
                  onChange={(v) => set('sidebarIndent', v)}
                  unit="px"
                />
              </SettingRow>
            </>
          )}

          {category === 'ui' && (
            <>
              <SectionTitle title="字体" />

              <SettingRow label="界面字体" description={fontsLoading ? '正在加载系统字体…' : `共 ${systemFonts.length} 个系统字体`}>
                <div className="flex items-center gap-1.5">
                  {fontsLoading && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
                  <CustomSelect
                    ariaLabel="界面字体"
                    value={settings.uiFontFamily}
                    options={uiFontOptions}
                    onChange={(v) => set('uiFontFamily', v)}
                    searchable
                  />
                </div>
              </SettingRow>

              <SettingRow label="界面字号" description={`当前 ${settings.uiFontSize}px（10–18）`}>
                <CustomNumberInput
                  ariaLabel="界面字号"
                  min={10}
                  max={18}
                  step={1}
                  value={settings.uiFontSize}
                  onChange={(v) => set('uiFontSize', v)}
                  unit="px"
                />
              </SettingRow>

              <div className="mt-3 text-xs text-muted-foreground leading-relaxed">
                此设置影响工具栏、标签栏、状态栏、右键菜单、欢迎页等界面组件的字体，不影响编辑器和侧边栏。
              </div>
            </>
          )}

          {category === 'appearance' && (
            <SettingRow label="主题" description="界面与编辑器的整体配色">
              <RadioGroup
                aria-label="主题"
                value={theme}
                onValueChange={(value) => { if (value !== theme) toggleTheme(); }}
                className="inline-flex rounded-lg bg-muted p-1"
              >
                <RadioGroupItem value="light">浅色</RadioGroupItem>
                <RadioGroupItem value="dark">深色</RadioGroupItem>
              </RadioGroup>
            </SettingRow>
          )}

          {category === 'files' && (
            <>
              <SettingRow label="自动保存" description="编辑后自动写入磁盘的时机">
                <CustomSelect
                  ariaLabel="自动保存"
                  value={settings.autoSave}
                  options={[
                    { label: '关闭', value: 'off' },
                    { label: '延迟 1 秒', value: '1s' },
                    { label: '延迟 5 秒', value: '5s' },
                  ]}
                  onChange={(v) => set('autoSave', v as 'off' | '1s' | '5s')}
                />
              </SettingRow>

              <SettingRow
                label="默认工作目录"
                description={
                  settings.defaultFolder
                    ? settings.defaultFolder
                    : '未设置；启动时若无上次会话会引导设置'
                }
              >
                <div className="flex items-center gap-1.5">
                  <FocusSafeButton
                    onClick={handlePickDefaultFolder}
                    variant="default" size="sm"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {settings.defaultFolder ? '更改' : '选择'}
                  </FocusSafeButton>
                  {settings.defaultFolder && (
                    <FocusSafeButton
                      onClick={() => set('defaultFolder', null)}
                      variant="outline" size="sm"
                    >
                      清除
                    </FocusSafeButton>
                  )}
                </div>
              </SettingRow>
            </>
          )}

          {category === 'ai' && (
            aiView === 'security' ? (
              <>
                <FocusSafeButton
                  onClick={() => setAiView('main')}
                  variant="link" className="mb-4 inline-flex items-center gap-1 text-xs font-medium"
                >
                  <ChevronLeft className="h-4 w-4" />
                  返回 AI 设置
                </FocusSafeButton>
                <h2 className="text-lg font-semibold text-foreground">AI 保险库</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  管理本机加密保险库。API Key 不会在设置页中回显。
                </p>
                <div className="mt-4">
                  <SettingRow label="保险库状态" description={vaultStatusDescription}>
                    <FocusSafeButton
                      onClick={() => void handleVaultAction()}
                      disabled={vaultBusy || vaultStatus === 'unknown'}
                      variant="outline" size="sm"
                    >
                      {vaultStatus === 'unlocked'
                        ? '锁定保险库'
                        : vaultStatus === 'uninitialized'
                          ? '创建保险库'
                          : '解锁保险库'}
                    </FocusSafeButton>
                  </SettingRow>
                  {vaultStatus === 'unlocked' && (
                    <SettingRow label="修改保险库密码" description="修改后会立即重新加密所有服务商的 API Key">
                      <div className="flex items-center gap-1.5">
                        <Input
                          aria-label="新保险库密码"
                          type="password"
                          autoComplete="new-password"
                          value={vaultPasswordInput}
                          disabled={vaultBusy}
                          placeholder="新密码"
                          onChange={(event) => setVaultPasswordInput(event.target.value)}
                          className="h-8 w-28 px-2 text-xs"
                        />
                        <Input
                          aria-label="确认新保险库密码"
                          type="password"
                          autoComplete="new-password"
                          value={vaultPasswordConfirmation}
                          disabled={vaultBusy}
                          placeholder="确认密码"
                          onChange={(event) => setVaultPasswordConfirmation(event.target.value)}
                          className="h-8 w-28 px-2 text-xs"
                        />
                        <FocusSafeButton
                          onClick={() => void handleVaultPasswordChange()}
                          disabled={vaultBusy || !vaultPasswordInput || !vaultPasswordConfirmation}
                          variant="default" size="sm"
                        >
                          修改
                        </FocusSafeButton>
                      </div>
                    </SettingRow>
                  )}
                  {(vaultStatus === 'locked' || vaultStatus === 'unlocked') && (
                    <SettingRow label="重置保险库" description="忘记密码时使用；此操作会永久删除所有已保存的 API Key">
                      <FocusSafeButton
                        onClick={() => void handleVaultReset()}
                        disabled={vaultBusy}
                        variant="destructive" size="sm"
                      >
                        {vaultResetArmed ? '确认重置' : '重置保险库'}
                      </FocusSafeButton>
                    </SettingRow>
                  )}
                  {(vaultMessage || vaultError) && (
                    <p role="status" className="py-3 text-xs text-muted-foreground">
                      {vaultMessage || vaultError}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-foreground">AI</h2>
                {(catalogStatus === 'error' || catalogStatus === 'loading') && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2">
                    {catalogStatus === 'error' ? (
                      <p role="alert" className="text-xs text-destructive">AI 服务商目录暂时不可用</p>
                    ) : (
                      <p role="status" className="text-xs text-muted-foreground">AI 服务商目录加载中…</p>
                    )}
                    <FocusSafeButton
                      onClick={() => void loadAiCatalog()}
                      disabled={catalogStatus === 'loading'}
                      variant="outline" size="sm"
                    >
                      {catalogStatus === 'loading' ? '重试中…' : '重试'}
                    </FocusSafeButton>
                  </div>
                )}

                <fieldset disabled={aiControlsDisabled} className={aiControlsDisabled ? 'opacity-60' : ''}>
                  <div className="border-b border-border pb-5">
                    <h3 className="mb-4 mt-5 text-sm font-semibold text-foreground">服务商与模型</h3>
                    <div className="grid grid-cols-2 gap-6">
                      <SettingField label="AI 服务商">
                        <CustomSelect
                          ariaLabel="AI 服务商"
                          disabled={aiControlsDisabled || credentialBusy !== null}
                          value={settings.aiProviderId}
                          options={providers.map(({ id, name }) => ({ value: id, label: name }))}
                          onChange={(providerId) => {
                            if (providerId === settings.aiProviderId) return;
                            credentialOperationRef.current += 1;
                            credentialBusyRef.current = null;
                            setCredentialBusy(null);
                            setAiProvider(providerId);
                            setSecretInput('');
                            setCredentialMessage(null);
                            setCredentialMessageTone(null);
                            setCredentialStatus('unknown');
                          }}
                        />
                      </SettingField>
                      <SettingField label="AI 模型">
                        <CustomSelect
                          ariaLabel="AI 模型"
                          disabled={aiControlsDisabled || !currentProvider || credentialBusy !== null}
                          value={currentModelId}
                          options={currentProvider
                            ? currentProvider.models.map(({ id, name }) => ({ value: id, label: name }))
                            : []}
                          onChange={(modelId) => {
                            if (currentProvider) setAiModel(currentProvider.id, modelId);
                          }}
                        />
                      </SettingField>
                    </div>
                  </div>

                  {currentProvider && (
                    <div className="border-b border-border pb-5">
                      <h3 className="mb-4 mt-5 text-sm font-semibold text-foreground">凭据</h3>
                      <label
                        htmlFor={`ai-provider-${currentProvider.id}-api-key`}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        API Key
                      </label>
                      <div className="mt-2 flex items-center gap-3">
                        <Input
                          id={`ai-provider-${currentProvider.id}-api-key`}
                          aria-label={`${currentProvider.name} API Key`}
                          type="password"
                          value={secretInput}
                          disabled={aiControlsDisabled || credentialBusy !== null}
                          autoComplete="new-password"
                          placeholder={credentialStatus === 'configured'
                            ? `输入新的 ${currentProvider.name} API Key 以替换`
                            : `输入 ${currentProvider.name} API Key`}
                          onChange={(event) => setSecretInput(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') void handleSecretSaveAndValidate();
                          }}
                          className="flex-1"
                        />
                        <FocusSafeButton
                          onClick={() => void handleSecretSaveAndValidate()}
                          disabled={aiControlsDisabled || credentialBusy !== null || !secretInput.trim()}
                          variant="default" size="default" className="min-w-[112px]"
                        >
                          {credentialBusy === 'saving-and-validating' && <Loader2 className="h-4 w-4 animate-spin" />}
                          {credentialBusy === 'saving-and-validating' ? '正在验证…' : '保存并验证'}
                        </FocusSafeButton>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        首次保存或保险库被锁定时，将请求保险库密码。验证通过后，API Key 会加密保存在本机，供 AI 文件命名使用。
                      </p>
                      <div className="mt-2 flex min-h-5 items-center justify-between gap-3">
                        {credentialMessage && (
                          <p role="status" className={credentialMessageTone === 'success'
                            ? 'text-xs text-emerald-600 dark:text-emerald-400'
                            : 'text-xs text-destructive'}>
                            {credentialMessage}
                          </p>
                        )}
                        {credentialStatus === 'configured' && (
                          <FocusSafeButton
                            onClick={() => void handleSecretDelete()}
                            disabled={credentialBusy !== null}
                            variant="destructive" size="sm" className="ml-auto"
                          >
                            {credentialBusy === 'deleting' ? '删除中…' : '删除已保存的 Key'}
                          </FocusSafeButton>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="border-b border-border pb-2">
                    <h3 className="mb-1 mt-5 text-sm font-semibold text-foreground">自动命名</h3>
                    <SettingRow label="保存“未命名”文件时自动生成文件名" description="仅发送文件开头的内容；保险库未解锁时会跳过自动命名">
                      <CustomToggle
                        disabled={aiControlsDisabled}
                        checked={settings.aiAutoFilename}
                        onChange={(value) => set('aiAutoFilename', value)}
                        accessibleLabel="保存“未命名”文件时自动生成文件名"
                      />
                    </SettingRow>
                    <SettingRow label="最大发送字符数" description="限制仅发送文件开头的字符数量（128–16384）">
                      <CustomNumberInput
                        inputId="ai-filename-max-chars"
                        ariaLabel="最大发送字符数"
                        min={128}
                        max={16384}
                        step={128}
                        value={settings.aiFilenameMaxChars}
                        onChange={(value) => set('aiFilenameMaxChars', value)}
                      />
                    </SettingRow>
                  </div>
                </fieldset>

                <FocusSafeButton
                  onClick={() => setAiView('security')}
                  disabled={credentialBusy !== null}
                  className="mt-4 flex w-full items-center justify-between rounded-lg px-1 py-2 text-left transition-colors hover:bg-muted disabled:opacity-50"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <LockKeyhole className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span>
                      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                        保险库状态
                        <span className={`rounded px-2 py-0.5 text-[11px] ${vaultStatus === 'unlocked'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                          : 'bg-muted text-muted-foreground'}`}>
                          {vaultStatusLabel}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">{vaultStatusDescription}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-xs font-medium text-primary">
                    管理安全设置
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </FocusSafeButton>
              </>
            )
          )}

          {category === 'shortcuts' && (
            <>
              <div className="flex items-start justify-between gap-3 pt-1 pb-1">
                <p className="text-xs text-muted-foreground leading-relaxed flex-1">
                  点击快捷键进行录制，直接按下新组合键；Esc 取消，删除键清除绑定。
                </p>
                <FocusSafeButton
                  onClick={handleShortcutResetAll}
                  variant="outline" size="sm" className="shrink-0"
                >
                  全部恢复默认
                </FocusSafeButton>
              </div>

              {SHORTCUT_GROUPS.map((group) => (
                <div key={group}>
                  <SectionTitle title={group} />
                  {SHORTCUT_DEFS.filter((d) => d.group === group).map((d) => {
                    const current = settings.shortcuts[d.id] ?? d.defaultAccel;
                    return (
                      <div
                        key={d.id}
                        className="flex items-center justify-between gap-4 py-2 border-b border-border"
                      >
                        <span className="text-sm text-foreground">{d.label}</span>
                        <ShortcutRecorder
                          value={current}
                          isModified={current !== d.defaultAccel}
                          onChange={(accel) => handleShortcutChange(d.id, accel)}
                          onReset={() => handleShortcutReset(d.id)}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}

              <SectionTitle title="编辑器内置（不可修改）" />
              {EDITOR_BUILTIN_SHORTCUTS.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between py-2 border-b border-border"
                >
                  <span className="text-sm text-foreground">{item.label}</span>
                  <kbd className="px-2 py-0.5 text-xs font-mono bg-secondary border border-border rounded text-muted-foreground">
                    {formatAccel(item.accel)}
                  </kbd>
                </div>
              ))}
            </>
          )}

          {category === 'about' && (
            <section
              className="flex min-h-[500px] flex-col items-center justify-center px-8 pb-8 text-center"
              aria-labelledby="about-title"
            >
              <div className="relative mb-5">
                <div
                  className="absolute inset-3 rounded-[22px] bg-primary/20 blur-2xl"
                  aria-hidden="true"
                />
                <img
                  src={APP_ICON_URL}
                  alt="BinBot Editor 图标"
                  className="relative h-24 w-24 drop-shadow-[0_12px_20px_rgba(15,23,42,0.20)] dark:drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
                />
              </div>

              <h2
                id="about-title"
                className="text-xl font-semibold tracking-tight text-foreground"
              >BinBot Editor</h2>
              <p className="mt-1.5 text-xs font-medium tracking-wide text-primary">版本 0.10.6</p>
              <p className="mt-5 max-w-sm text-sm leading-6 text-muted-foreground">
                一款支持语法高亮与多标签页的现代代码编辑器
              </p>

              <div className="mt-8 flex w-full max-w-xs items-center justify-between border-t border-border px-1 pt-4 text-xs">
                <span className="text-muted-foreground">作者</span>
                <span className="font-medium text-foreground">BinBot</span>
              </div>
            </section>
          )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default Settings;
