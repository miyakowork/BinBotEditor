import { useState, useEffect, useRef } from 'react';
import { X, Loader2 } from 'lucide-react';
import { useSettingsStore, EditorSettings } from '../store/settingsStore';
import { useEditorStore } from '../store/editorStore';
import { COLOR_TOKENS, LIGHT_COLOR_TOKENS, type ThemeMode } from '../theme/tokens';
import { listSystemFonts, pickFolder, listDirectory } from '../utils/fileOps';
import CustomSelect from './ui/CustomSelect';
import CustomSlider from './ui/CustomSlider';
import CustomNumberInput from './ui/CustomNumberInput';
import CustomToggle from './ui/CustomToggle';
import Tooltip from './ui/Tooltip';
import ShortcutRecorder from './ui/ShortcutRecorder';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import FocusSafeButton from './ui/FocusSafeButton';
import {
  SHORTCUT_DEFS,
  EDITOR_BUILTIN_SHORTCUTS,
  defaultShortcuts,
  shortcutDef,
  formatAccel,
  syncMenuShortcuts,
} from '../utils/shortcuts';

type Category = 'editor' | 'sidebar' | 'ui' | 'appearance' | 'files' | 'shortcuts' | 'about';

const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'editor', label: '编辑器' },
  { id: 'sidebar', label: '侧边栏' },
  { id: 'ui', label: '界面' },
  { id: 'appearance', label: '外观' },
  { id: 'files', label: '文件' },
  { id: 'shortcuts', label: '快捷键' },
  { id: 'about', label: '关于' },
];

const APP_ICON_URL = new URL('../../icon-source.svg', import.meta.url).href;

// 快捷键分组顺序（取自注册表定义顺序）。
const SHORTCUT_GROUPS: string[] = SHORTCUT_DEFS.reduce<string[]>((groups, d) => {
  if (!groups.includes(d.group)) groups.push(d.group);
  return groups;
}, []);

const EDITOR_DEFAULT_FONT = {
  label: 'JetBrains Mono（默认）',
  value: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
};

const SIDEBAR_DEFAULT_FONT = {
  label: 'Inter（默认）',
  value: 'Inter, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
};

const UI_DEFAULT_FONT = {
  label: 'Inter（默认）',
  value: 'Inter, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
};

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

/** 单个设置行：标签 + 说明 + 控件（右侧），行与行之间只靠 1px 发丝线。 */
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
    <div className="flex items-start justify-between gap-4 border-b border-border py-3">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-foreground">{label}</div>
        {description && (
          <div className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">{description}</div>
        )}
      </div>
      <div className="flex shrink-0 items-center pt-0.5">{children}</div>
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

/** 分组标题：普通字重标题，不做全大写小标签。 */
function SectionTitle({ title }: { title: string }) {
  return (
    <h3 className="pb-2 pt-5 text-[13px] font-semibold text-foreground first:pt-0">
      {title}
    </h3>
  );
}

/** 外观页的配色角色说明行（只读）。 */
function ColorRoleRow({
  label,
  description,
  value,
  color,
}: {
  label: string;
  description: string;
  value: string;
  color?: string;
}) {
  return (
    <SettingRow label={label} description={description}>
      <span className="inline-flex items-center gap-2 text-[13px] text-foreground">
        {color && (
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: color }}
          />
        )}
        {value}
      </span>
    </SettingRow>
  );
}

function Settings({ theme = 'dark' }: { theme?: ThemeMode }) {
  const settings = useSettingsStore((s) => s.settings);
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const updateShortcut = useSettingsStore((s) => s.updateShortcut);
  const resetShortcut = useSettingsStore((s) => s.resetShortcut);
  const resetAllShortcuts = useSettingsStore((s) => s.resetAllShortcuts);
  const closeSettings = useSettingsStore((s) => s.closeSettings);
  const openFolder = useEditorStore((s) => s.openFolder);
  const palette = theme === 'light' ? LIGHT_COLOR_TOKENS : COLOR_TOKENS;

  const [category, setCategory] = useState<Category>('editor');
  const [systemFonts, setSystemFonts] = useState<string[]>([]);
  const [fontsLoading, setFontsLoading] = useState(true);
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
      const tree = await listDirectory(path);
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

  return (
    <Dialog open onOpenChange={(open) => { if (!open) closeSettings(); }}>
      <DialogContent
        ref={dialogRef}
        initialFocus={dialogRef}
        className="flex h-[600px] max-h-[86vh] w-[780px] max-w-[92vw] flex-col overflow-hidden p-0"
      >
        {/* 顶部标题栏：15px 标题 + 关闭键 */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-5">
          <DialogTitle className="text-[15px] font-semibold text-foreground">设置</DialogTitle>
          <Tooltip content="关闭 (Esc)">
            <FocusSafeButton
              aria-label="关闭设置"
              variant="ghost"
              size="icon"
              onClick={closeSettings}
            >
              <X className="h-4 w-4" />
            </FocusSafeButton>
          </Tooltip>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* 左侧分类导航：当前 = 选中底 + 2px 绿左条 */}
          <div className="w-[150px] shrink-0 overflow-y-auto border-r border-border bg-card px-2 py-3">
            {CATEGORIES.map((c) => (
              <FocusSafeButton
                key={c.id}
                variant="plain"
                size="plain"
                aria-current={category === c.id ? 'page' : undefined}
                onClick={() => setCategory(c.id)}
                className="relative mb-0.5 flex w-full items-center rounded px-3 py-1.5 text-left text-[13px] text-muted-foreground transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] hover:bg-muted hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:before:absolute aria-[current=page]:before:left-0 aria-[current=page]:before:top-2 aria-[current=page]:before:bottom-2 aria-[current=page]:before:w-0.5 aria-[current=page]:before:bg-primary"
              >
                {c.label}
              </FocusSafeButton>
            ))}
          </div>

          {/* 右侧设置项 */}
          <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin px-7 py-5">
            <div key={category} className="animate-fade-in">
          {category === 'editor' && (
            <>
              <SectionTitle title="字体" />

              <SettingRow label="编辑器字体" description={fontsLoading ? '正在加载系统字体…' : `共 ${systemFonts.length} 个系统字体`}>
                <div className="flex items-center gap-1.5">
                  {fontsLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                  <CustomSelect
                    ariaLabel="编辑器字体"
                    value={settings.fontFamily}
                    options={editorFontOptions}
                    onChange={(v) => set('fontFamily', v)}
                    searchable
                  />
                </div>
              </SettingRow>

              <SettingRow label="编辑器字号" description="12 – 24 px">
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

              <SettingRow label="编辑器行间距" description="1.0 – 2.0">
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
                  {fontsLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                  <CustomSelect
                    ariaLabel="侧边栏字体"
                    value={settings.sidebarFontFamily}
                    options={sidebarFontOptions}
                    onChange={(v) => set('sidebarFontFamily', v)}
                    searchable
                  />
                </div>
              </SettingRow>

              <SettingRow label="侧边栏字号" description="10 – 24 px">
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

              <SettingRow label="侧边栏行间距" description="1.0 – 2.0">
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

              <SettingRow label="缩进像素" description="每层缩进 8 – 24 px">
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
                  {fontsLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                  <CustomSelect
                    ariaLabel="界面字体"
                    value={settings.uiFontFamily}
                    options={uiFontOptions}
                    onChange={(v) => set('uiFontFamily', v)}
                    searchable
                  />
                </div>
              </SettingRow>

              <SettingRow label="界面字号" description="10 – 18 px">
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

              <div className="mt-5 text-[13px] text-foreground">界面字体预览 · 设置 · 资源管理器</div>
              <div className="mt-1.5 font-mono text-[13px] text-muted-foreground">const view = new EditorView({'{'}</div>
            </>
          )}

          {category === 'appearance' && (
            <>
              <ColorRoleRow
                label="主题"
                description="顶栏按钮切换深色 / 亮色"
                value={theme === 'light' ? '浅色 · 日光' : '深色 · OLED'}
              />
              <ColorRoleRow
                label="强调色"
                description="当前、主按钮、状态点"
                value={`信号绿 ${palette.primary}`}
                color={palette.primary}
              />
              <ColorRoleRow
                label="焦点色"
                description="焦点环、选区、搜索命中"
                value={`蓝 ${palette.ring}`}
                color={palette.ring}
              />
              <ColorRoleRow
                label="破坏性操作"
                description="仅删除等不可撤销动作"
                value={`红 ${palette.destructive}`}
                color={palette.destructive}
              />
            </>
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
                  {settings.defaultFolder && (
                    <FocusSafeButton
                      onClick={() => set('defaultFolder', null)}
                      variant="ghost" size="sm"
                    >
                      清除
                    </FocusSafeButton>
                  )}
                  <FocusSafeButton
                    onClick={handlePickDefaultFolder}
                    variant="secondary" size="sm"
                  >
                    {settings.defaultFolder ? '更改' : '选择'}
                  </FocusSafeButton>
                </div>
              </SettingRow>
            </>
          )}

          {category === 'shortcuts' && (
            <>
              <div className="flex items-start justify-between gap-3 pb-2">
                <p className="flex-1 text-xs leading-relaxed text-muted-foreground">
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
                        className="flex items-center justify-between gap-4 border-b border-border py-2.5"
                      >
                        <span className="text-[13px] text-foreground">{d.label}</span>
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
                  className="flex items-center justify-between border-b border-border py-2.5"
                >
                  <span className="text-[13px] text-foreground">{item.label}</span>
                  <kbd className="rounded-[3px] border border-input px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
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
              <div className="mb-5">
                <img
                  src={APP_ICON_URL}
                  alt="BinBot Editor 图标"
                  className="h-20 w-20"
                />
              </div>

              <h2
                id="about-title"
                className="text-[15px] font-semibold tracking-[-0.1px] text-foreground"
              >BinBot Editor</h2>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">版本 0.23.0</p>
              <p className="mt-5 max-w-sm text-[13px] leading-6 text-muted-foreground">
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
