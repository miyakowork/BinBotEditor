import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));

test('formatter engines, resources and dependencies are removed', () => {
  for (const path of [
    'src/formatters',
    'src/components/FormatterStatus.tsx',
    'scripts/prepare-ktfmt.mjs',
    'src-tauri/resources/formatters',
    'src-tauri/src/format_kotlin.rs',
  ]) {
    assert.equal(exists(path), false, `${path} should be removed`);
  }

  const pkg = JSON.parse(read('package.json'));
  for (const dep of [
    'prettier',
    '@prettier/plugin-php',
    'prettier-plugin-java',
    'prettier-plugin-sh',
    '@astral-sh/ruff-wasm-web',
  ]) {
    assert.equal(dep in (pkg.dependencies ?? {}), false, `${dep} must be removed`);
  }
  assert.equal('@astral-sh/ruff-wasm-nodejs' in (pkg.devDependencies ?? {}), false);
  assert.equal(pkg.scripts['prepare:ktfmt'], undefined);
  assert.equal(pkg.scripts['test:formatters'], undefined);
});

test('editor keeps syntax highlighting and JSON tools without formatting entry points', () => {
  const editor = read('src/components/Editor.tsx');
  const jsonToolbar = read('src/components/JsonToolbar.tsx');
  const config = JSON.parse(read('src-tauri/tauri.conf.json'));

  assert.match(editor, /brandHighlightStyle/);
  assert.match(editor, /showJsonToolbar/);
  assert.doesNotMatch(editor, /formatSource|format_kotlin|FormatterStatus|handleFormat|Alt\+Shift\+F/);
  assert.match(jsonToolbar, />格式化</);
  assert.match(jsonToolbar, /onFormat/);
  assert.doesNotMatch(jsonToolbar, /formatting|正在格式化/);
  assert.equal(config.build.beforeDevCommand, 'npm run dev:fe');
  assert.equal(config.build.beforeBuildCommand, 'npm run build:fe');
  assert.equal(config.bundle.resources, undefined);
});

test('Rust no longer registers formatter commands or unused shell/fs plugins', () => {
  const lib = read('src-tauri/src/lib.rs');
  const capabilities = JSON.parse(read('src-tauri/capabilities/default.json'));

  assert.doesNotMatch(lib, /format_kotlin|tauri_plugin_shell|tauri_plugin_fs/);
  const permissions = capabilities.permissions.join(' ');
  assert.doesNotMatch(permissions, /(?:^|\s)fs:|shell:/);
});

test('diff is only used inside the lazy-loaded local text comparison tool', () => {
  assert.match(read('src/tools/diff.ts'), /import \{ diffArrays \} from 'diff'/);
  assert.match(read('src/App.tsx'), /lazy\(\(\) => import\('\.\/tools\/ToolPane'\)\)/);
  for (const path of ['src/App.tsx', 'src/components/Editor.tsx', 'src/editor/jsonTools.ts']) {
    assert.doesNotMatch(read(path), /from ['"]diff['"]/);
  }
});
