import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const languageSource = readFileSync(new URL('../src/utils/languages.ts', import.meta.url), 'utf8');
const tauriConfig = JSON.parse(
  readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
);
const rustSource = readFileSync(new URL('../src-tauri/src/lib.rs', import.meta.url), 'utf8');
const systemOpenSource = readFileSync(
  new URL('../src-tauri/src/system_open.rs', import.meta.url),
  'utf8',
);
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

function supportedExtensions() {
  const extensions = [];
  for (const match of languageSource.matchAll(/extensions:\s*\[([^\]]*)\]/g)) {
    for (const literal of match[1].matchAll(/['"](\.[^'"]+)['"]/g)) {
      extensions.push(literal[1].slice(1));
    }
  }
  return [...new Set(extensions)].sort();
}

test('macOS bundle associations stay synchronized with supported language extensions', () => {
  const associations = tauriConfig.bundle.fileAssociations;
  assert.equal(associations.length, 1);
  assert.equal(associations[0].role, 'Editor');
  assert.equal(associations[0].rank, 'Alternate');
  assert.deepEqual([...associations[0].ext].sort(), supportedExtensions());
});

test('Rust queues macOS open events and exposes an atomic frontend drain', () => {
  assert.match(rustSource, /mod system_open;/);
  assert.match(rustSource, /\.manage\(PendingOpenFiles::default\(\)\)/);
  assert.match(rustSource, /take_pending_open_files/);
  assert.match(rustSource, /\.build\(tauri::generate_context!\(\)\)/);
  assert.match(rustSource, /RunEvent::Opened \{ urls \}/);
  assert.match(rustSource, /handle_opened_urls\(app_handle, urls\)/);
});

test('React drains pending paths after listener registration and on later open events', () => {
  assert.match(appSource, /import \{ invoke \} from '@tauri-apps\/api\/core';/);
  assert.match(appSource, /openSystemFilePaths/);
  assert.match(appSource, /listen\('system-open-files'/);
  assert.match(appSource, /invoke<string\[\]>\('take_pending_open_files'\)/);
  assert.match(appSource, /active = false/);
  assert.match(appSource, /listeners\.dispose\(\)/);
});

test('cold-start system files wait until session restoration has finished', () => {
  assert.match(appSource, /const startupReady = useRef<Promise<void>>/);
  assert.match(
    appSource,
    /await startupReady\.current;[\s\S]*?invoke<string\[\]>\('take_pending_open_files'\)/,
  );
});

test('warm system opens restore the main window without bypassing the cold-start splash', () => {
  assert.match(systemOpenSource, /get_webview_window\("splash"\)\.is_none\(\)/);
  assert.match(systemOpenSource, /window\.unminimize\(\)/);
  assert.match(systemOpenSource, /window\.show\(\)/);
  assert.match(systemOpenSource, /window\.set_focus\(\)/);
});
