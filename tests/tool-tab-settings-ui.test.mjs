import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const readSource = (path) => {
  const url = new URL(`../${path}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
};

const storeSource = readSource('src/store/settingsStore.ts');
const settingsSource = readSource('src/components/Settings.tsx');
const numberInputSource = readSource('src/components/ui/CustomNumberInput.tsx');
const dialogSource = readSource('src/components/ToolTabLimitDialog.tsx');

test('settings persist a normalized default-five tool tab limit', () => {
  assert.match(storeSource, /maxToolTabs: number/);
  assert.match(storeSource, /maxToolTabs: DEFAULT_MAX_TOOL_TABS/);
  assert.match(storeSource, /maxToolTabs: normalizeMaxToolTabs\(parsed\.maxToolTabs\)/);
  assert.match(storeSource, /key === 'maxToolTabs' \? normalizeMaxToolTabs\(value\)/);
});

test('openSettings can target and focus the tool-tab limit in Interface settings', () => {
  assert.match(storeSource, /initialCategory: 'ai' \| 'ui' \| null/);
  assert.match(storeSource, /initialTarget: 'max-tool-tabs' \| null/);
  assert.match(storeSource, /openSettings: \(category\?: 'ai' \| 'ui', target\?: 'max-tool-tabs'\) => void/);
  assert.match(settingsSource, /const initialTarget = useSettingsStore\(\(s\) => s\.initialTarget\)/);
  assert.match(settingsSource, /const maxToolTabsInputRef = useRef<HTMLInputElement>\(null\)/);
  assert.match(settingsSource, /initialTarget === 'max-tool-tabs' \? maxToolTabsInputRef : dialogRef/);
  assert.match(settingsSource, /maxToolTabsInputRef\.current\?\.scrollIntoView/);
  assert.match(settingsSource, /label="工具 Tab 数量上限"/);
  assert.match(settingsSource, /inputId="max-tool-tabs"/);
  assert.match(settingsSource, /min=\{MIN_TOOL_TABS\}/);
  assert.match(settingsSource, /max=\{MAX_TOOL_TABS\}/);
  assert.match(settingsSource, /value=\{settings\.maxToolTabs\}/);
  assert.match(settingsSource, /onChange=\{\(v\) => set\('maxToolTabs', v\)\}/);
  assert.match(numberInputSource, /inputRef\?: Ref<HTMLInputElement>/);
  assert.match(numberInputSource, /ref=\{inputRef\}/);
});

test('limit dialog presents exact count, safe focus, and all three choices', () => {
  assert.match(dialogSource, /useTemporaryFocus/);
  assert.match(dialogSource, /FocusSafeBackdrop/);
  assert.match(dialogSource, /role="dialog"/);
  assert.match(dialogSource, /aria-modal="true"/);
  assert.match(dialogSource, />工具 Tab 已达到上限</);
  assert.match(dialogSource, /当前已有 \{count\} 个工具 Tab，设置上限为 \{limit\} 个。/);
  assert.match(dialogSource, />取消</);
  assert.match(dialogSource, />强制新增</);
  assert.match(dialogSource, />前往设置</);
  assert.match(dialogSource, /onClick=\{onForceCreate\}/);
  assert.match(dialogSource, /onClick=\{onOpenSettings\}/);
});
