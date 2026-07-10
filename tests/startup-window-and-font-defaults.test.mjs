import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('main window restores size without position and centers before display', () => {
  const source = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');
  const flagsStart = source.indexOf('.with_state_flags(');
  const flagsEnd = source.indexOf('.build(),', flagsStart);
  const flags = source.slice(flagsStart, flagsEnd);

  assert.ok(flagsStart >= 0, 'window-state flags must be configured');
  assert.match(flags, /!StateFlags::VISIBLE/);
  assert.match(flags, /!StateFlags::POSITION/);

  const bindingIndex = source.indexOf('let main_window =');
  const buildIndex = source.indexOf('WebviewWindowBuilder::new(app, "main"', bindingIndex);
  const centerIndex = source.indexOf('main_window.center().ok();', buildIndex);
  const readyIndex = source.indexOf('app.listen_any("app-ready"', buildIndex);

  assert.ok(bindingIndex >= 0, 'main window builder result must be bound');
  assert.ok(buildIndex > bindingIndex, 'main window builder must produce the bound handle');
  assert.ok(centerIndex > buildIndex, 'main window must be centered after it is built');
  assert.ok(readyIndex > centerIndex, 'main window must be centered before it can be shown');
});
