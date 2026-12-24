import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('native Command+, menu action opens the existing settings dialog', () => {
  const rust = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');

  const itemStart = rust.indexOf('let settings = MenuItem::with_id(');
  const itemEnd = rust.indexOf(';', itemStart);
  const item = rust.slice(itemStart, itemEnd);
  assert.ok(itemStart >= 0, 'native settings menu item must exist');
  assert.match(item, /"settings"/);
  assert.match(item, /"设置…"/);
  assert.match(item, /Some\("CmdOrCtrl\+,"\)/);

  const appMenuStart = rust.indexOf('let app_menu = Submenu::with_items');
  const appMenuEnd = rust.indexOf(');', appMenuStart);
  assert.match(rust.slice(appMenuStart, appMenuEnd), /&settings/);

  const menuHandlerStart = rust.indexOf('app.on_menu_event');
  const menuHandlerEnd = rust.indexOf('Ok(())', menuHandlerStart);
  const menuHandler = rust.slice(menuHandlerStart, menuHandlerEnd);
  assert.match(menuHandler, /"settings"\s*=>/);
  assert.match(menuHandler, /emit\("menu-settings", \(\)\)/);

  assert.match(
    app,
    /listen\('menu-settings', \(\) => \{ if \(!busy\(\)\) useSettingsStore\.getState\(\)\.openSettings\(\); \}\)/,
  );
});
