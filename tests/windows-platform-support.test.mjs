import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(repoRoot, path), 'utf8');

test('bundle configuration enables Windows installers and keeps cross-platform icons', () => {
  const config = JSON.parse(read('src-tauri/tauri.conf.json'));

  assert.equal(config.bundle.targets, 'all');
  assert.ok(config.bundle.icon.some((icon) => icon.endsWith('.ico')));
  assert.ok(config.bundle.fileAssociations.length >= 1);
});

test('macOS-only window styling is conditionally compiled for Windows', () => {
  const source = read('src-tauri/src/lib.rs');

  assert.match(source, /\.transparent\(cfg!\(target_os = "macos"\)\)/);
  const macBlockIndex = source.indexOf('#[cfg(target_os = "macos")]\n            let main_builder = main_builder');
  assert.ok(macBlockIndex >= 0, 'macOS overlay title bar setup must be cfg-gated');
  const handleIndex = source.indexOf('let main_window = main_builder.build()?;', macBlockIndex);
  const macBlock = source.slice(macBlockIndex, handleIndex);
  assert.match(macBlock, /\.title_bar_style\(TitleBarStyle::Overlay\)/);
  assert.match(macBlock, /\.traffic_light_position\(/);
  assert.match(macBlock, /\.accept_first_mouse\(true\)/);
  assert.match(macBlock, /\.hidden_title\(true\)/);
  assert.match(
    source,
    /#\[cfg\(target_os = "windows"\)\]\s*let main_builder = main_builder\.disable_drag_drop_handler\(\);/,
    'Windows must let the webview handle HTML5 file drag and drop',
  );
  assert.match(
    source,
    /#\[cfg\(not\(target_os = "macos"\)\)\][\s\S]*?PendingOpenFiles[\s\S]*?\.enqueue\(/,
    'Windows file-association launches arrive as CLI arguments',
  );
});

test('Windows formatter and system fonts resolve platform-specific resources', () => {
  const formatter = read('src-tauri/src/format_kotlin.rs');
  const commands = read('src-tauri/src/commands.rs');
  const prepare = read('scripts/prepare-ktfmt.mjs');

  assert.match(
    formatter,
    /#\[cfg\(target_os = "windows"\)\]\s*const JAVA_RELATIVE_PATH: &str = "formatters\/ktfmt\/jre\/bin\/java\.exe";/,
  );
  assert.match(formatter, /#\[cfg\(not\(target_os = "windows"\)\)\]\s*const JAVA_RELATIVE_PATH: &str = "formatters\/ktfmt\/jre\/bin\/java";/);
  assert.match(commands, /#\[cfg\(target_os = "windows"\)\][\s\S]*?WINDIR[\s\S]*?Fonts/);
  assert.match(commands, /LOCALAPPDATA[\s\S]*?Microsoft\/Windows\/Fonts/);
  assert.match(commands, /format!\("\/select,\{\}", path\)/);
  assert.match(prepare, /process\.platform === 'win32'/);
});

test('shortcut labels and toolbar chrome adapt to non-macOS platforms', () => {
  const toolbar = read('src/components/Toolbar.tsx');
  const palette = read('src/components/CommandPalette.tsx');
  const editor = read('src/components/Editor.tsx');
  const tabBar = read('src/components/TabBar.tsx');
  const welcome = read('src/components/WelcomeScreen.tsx');

  assert.match(toolbar, /\$\{isMac \? 'w-\[80px\]' : 'w-3'\}/);
  assert.match(toolbar, /formatAccel\('CmdOrCtrl\+K'\)/);

  for (const [name, source] of [
    ['CommandPalette', palette],
    ['Editor', editor],
    ['TabBar', tabBar],
  ]) {
    assert.match(source, /formatAccel/, `${name} must format shortcut labels per platform`);
    assert.doesNotMatch(source, /(?:meta|shortcut):\s*'[^']*[⌘⇧⌥⌃]/, `${name} must not hardcode macOS shortcut symbols`);
  }
  assert.doesNotMatch(welcome, /keys: \['[⌘⇧⌥⌃]'/);
  assert.match(welcome, /const modKey = isMac \? '⌘' : 'Ctrl';/);
});

test('frontend path parsing accepts Windows separators', () => {
  for (const path of [
    'src/utils/fileOps.ts',
    'src/utils/languages.ts',
    'src/components/FileTree.tsx',
    'src/components/GlobalSearch.tsx',
    'src/components/Toolbar.tsx',
  ]) {
    const source = read(path);
    assert.doesNotMatch(source, /\.split\('\/'\)\.(?:pop|join|filter)/, `${path} must accept backslash paths`);
  }
});
