import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const settingsSource = readFileSync(
  new URL('../src/components/Settings.tsx', import.meta.url),
  'utf8',
);
const toggleSource = readFileSync(
  new URL('../src/components/ui/CustomToggle.tsx', import.meta.url),
  'utf8',
);
const switchSource = readFileSync(
  new URL('../src/components/ui/switch.tsx', import.meta.url),
  'utf8',
);
const selectSource = readFileSync(
  new URL('../src/components/ui/CustomSelect.tsx', import.meta.url),
  'utf8',
);

test('settings categories no longer expose provider or credential controls', () => {
  assert.doesNotMatch(settingsSource, /'ai'|API Key|保险库|type="password"|\.\.\/ai\//);
  assert.match(settingsSource, /useState<Category>\('editor'\)/);
  assert.match(settingsSource, /label="自动保存"/);
});

test('plain and searchable settings choices forward their accessible names and disabled state', () => {
  assert.match(selectSource, /ariaLabel\?: string/);
  assert.match(selectSource, /disabled\?: boolean/);
  assert.match(selectSource, /<SelectTrigger aria-label=\{ariaLabel\}/);
  assert.match(selectSource, /<ComboboxTrigger aria-label=\{ariaLabel\}/);
  assert.match(selectSource, /<Select<string>[^>]*disabled=\{disabled\}/);
  assert.match(selectSource, /<Combobox<Option>[^>]*disabled=\{disabled\}/);
  assert.match(selectSource, /!disabled && next !== null && next !== value/);
  assert.match(selectSource, /filter=\{fuzzyMatch\}/);
});

test('shared toggle exposes switch semantics without breaking existing callers', () => {
  assert.match(toggleSource, /accessibleLabel\?: string/);
  assert.match(switchSource, /import \{ Switch as Primitive \} from '@base-ui\/react\/switch'/);
  assert.match(switchSource, /<Primitive\.Root[\s\S]*?nativeButton[\s\S]*?render=\{<FocusSafeButton \/>\}/);
  assert.match(toggleSource, /<Switch\s+checked=\{checked\}/);
  assert.match(toggleSource, /onCheckedChange=\{onChange\}/);
  assert.match(toggleSource, /disabled=\{disabled\}/);
  assert.match(toggleSource, /aria-label=\{accessibleLabel\}/);
});
