import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const windowSource = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');

test('main macOS webview accepts the first click while the window is inactive', () => {
  const mainBuilderStart = windowSource.indexOf(
    'WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))',
  );
  const mainBuilderEnd = windowSource.indexOf('.build()?;', mainBuilderStart);

  assert.ok(mainBuilderStart >= 0, 'main webview builder must exist');
  assert.ok(mainBuilderEnd > mainBuilderStart, 'main webview builder must finish building');

  const mainBuilder = windowSource.slice(mainBuilderStart, mainBuilderEnd);
  assert.match(
    mainBuilder,
    /\.accept_first_mouse\(true\)/,
    'inactive-window clicks must reach the main webview on the first attempt',
  );
});
