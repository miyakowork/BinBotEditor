import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('the app boots inside the main window without a separate splash window', () => {
  const source = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');

  assert.doesNotMatch(source, /"splash"/);
  assert.doesNotMatch(source, /splash\.html/);
  assert.match(source, /\.visible\(false\)/);

  const bootStart = source.indexOf('app.listen_any("boot-painted"');
  const readyStart = source.indexOf('app.listen_any("app-ready"');
  assert.ok(bootStart >= 0, 'main window must be revealed once the inline boot layer paints');
  assert.ok(readyStart > bootStart, 'boot reveal must be registered before app-ready');

  const bootReveal = source.slice(bootStart, readyStart);
  assert.ok(bootReveal.indexOf('.show()') > 0);
  assert.ok(bootReveal.indexOf('.show()') < bootReveal.indexOf('emit("main-window-shown"'));
});

test('main window restores a valid saved position and otherwise starts centered', () => {
  const source = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');
  const flagsStart = source.indexOf('.with_state_flags(');
  const flagsEnd = source.indexOf('.build(),', flagsStart);
  const flags = source.slice(flagsStart, flagsEnd);

  assert.ok(flagsStart >= 0, 'window-state flags must be configured');
  assert.match(flags, /StateFlags::all\(\)/);
  assert.match(flags, /!StateFlags::VISIBLE/);
  assert.doesNotMatch(flags, /!StateFlags::POSITION/);

  const bindingIndex = source.indexOf('let main_builder =');
  const buildIndex = source.indexOf('WebviewWindowBuilder::new(app, "main"', bindingIndex);
  const handleIndex = source.indexOf('let main_window = main_builder.build()?;', buildIndex);
  const mainBuilder = source.slice(buildIndex, handleIndex);
  const readyIndex = source.indexOf('app.listen_any("boot-painted"', handleIndex);

  assert.ok(bindingIndex >= 0, 'main window builder must be bound before platform tweaks');
  assert.ok(buildIndex > bindingIndex, 'main window builder must be created from WebviewWindowBuilder');
  assert.ok(handleIndex > buildIndex, 'main window builder must build the bound handle');
  assert.match(mainBuilder, /\.center\(\)/, 'main window must default to centered placement');
  assert.doesNotMatch(
    source.slice(handleIndex, readyIndex),
    /main_window\.center\(\)/,
    'restored placement must not be overwritten after the window is built',
  );
  assert.ok(readyIndex > handleIndex, 'main window placement must finish before it can be shown');
});

test('both startup reveal paths notify the editor after the native window is visible', () => {
  const source = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');
  const notifications = source.match(/emit\("main-window-shown", \(\)\)/g) ?? [];
  const bootReveal = source.slice(
    source.indexOf('app.listen_any("boot-painted"'),
    source.indexOf('app.listen_any("app-ready"'),
  );
  const readyReveal = source.slice(
    source.indexOf('app.listen_any("app-ready"'),
    source.indexOf('// Safety net:'),
  );
  const fallbackReveal = source.slice(source.indexOf('let win_fallback ='));

  assert.equal(notifications.length, 3);
  assert.ok(bootReveal.indexOf('.show()') < bootReveal.indexOf('emit("main-window-shown"'));
  assert.ok(readyReveal.indexOf('.show()') < readyReveal.indexOf('emit("main-window-shown"'));
  assert.ok(fallbackReveal.indexOf('.show()') < fallbackReveal.indexOf('emit("main-window-shown"'));
});

function numericDefault(source, key) {
  const match = source.match(new RegExp(`\\b${key}:\\s*(\\d+),`));
  return match ? Number(match[1]) : undefined;
}

test('new users receive 16px editor, sidebar, and interface defaults', () => {
  const settings = readFileSync(resolve(repoRoot, 'src/store/settingsStore.ts'), 'utf8');
  const css = readFileSync(resolve(repoRoot, 'src/index.css'), 'utf8');

  assert.equal(numericDefault(settings, 'fontSize'), 16);
  assert.equal(numericDefault(settings, 'sidebarFontSize'), 16);
  assert.equal(numericDefault(settings, 'uiFontSize'), 16);
  assert.match(css, /:root\s*\{[\s\S]*?--ui-font-size:\s*16px;/);
});

test('saved settings continue to override new defaults', () => {
  const settings = readFileSync(resolve(repoRoot, 'src/store/settingsStore.ts'), 'utf8');
  const defaultsIndex = settings.indexOf('...DEFAULT_SETTINGS');
  const persistedIndex = settings.indexOf('...safeParsed', defaultsIndex);

  assert.ok(defaultsIndex >= 0, 'loadSettings must start with defaults');
  assert.ok(persistedIndex > defaultsIndex, 'persisted settings must be merged after defaults');
});
