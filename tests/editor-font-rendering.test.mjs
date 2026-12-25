import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);
const appSource = readFileSync(
  new URL('../src/App.tsx', import.meta.url),
  'utf8',
);
const tauriConfig = JSON.parse(
  readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
);

test('CodeMirror inherits one set of geometry metrics from its scroller', () => {
  assert.match(
    editorSource,
    /'\.cm-scroller': \{\s*overflow: 'auto',\s*fontFamily,\s*fontSize: `\$\{fontSize\}px`,\s*lineHeight: String\(lineHeight\),\s*\}/,
  );
  assert.match(editorSource, /'\.cm-content': \{ paddingLeft: '4px' \}/);
  assert.doesNotMatch(editorSource, /'\.cm-gutters': \{/);
  assert.doesNotMatch(editorSource, /const fontRendering = \{/);
});

test('the fold gutter follows line numbers and remains available when numbers are disabled', () => {
  assert.match(
    editorSource,
    /lineNumbersComp\.current\.of\(s\.lineNumbers \? \[lineNumbers\(\)\] : \[\]\),\s*editorFoldGutter\(\),/,
  );
});

test('the editor is constructed only after the native main window becomes visible', () => {
  assert.match(editorSource, /const \[mainWindowShown, setMainWindowShown\] = useState\(false\)/);
  assert.match(editorSource, /listen\('main-window-shown', markMainWindowShown\)/);
  assert.match(editorSource, /await getCurrentWindow\(\)\.isVisible\(\)/);
  assert.match(
    editorSource,
    /if \(!mainWindowShown\) \{[\s\S]*?return;[\s\S]*?new EditorView\(/,
  );
  assert.match(
    editorSource,
    /}\s*, \[activeTabId, mainWindowShown\]\);/,
  );
});

test('font loading does not trigger a partial manual measurement', () => {
  assert.doesNotMatch(editorSource, /document\.fonts\s*\.load\(/);
  assert.doesNotMatch(editorSource, /\.requestMeasure\(\)/);
});

test('the editor text surface is not composited through an opacity transition', () => {
  const hostIndex = editorSource.indexOf('ref={hostRef}');
  const host = editorSource.slice(hostIndex, hostIndex + 400);

  assert.ok(hostIndex >= 0);
  assert.doesNotMatch(host, /transition-opacity|opacity-0|opacity-100/);
});

test('the CodeMirror workspace has no transformed entrance-animation ancestor', () => {
  assert.match(
    appSource,
    /<div className="flex-1 min-h-0 flex flex-col">\s*\{activeTab && <Editor/,
  );
  assert.doesNotMatch(
    appSource,
    /className="flex-1 min-h-0 flex flex-col animate-fade-in"/,
  );
});

test('production CSP keeps CodeMirror runtime style modules executable', () => {
  const security = tauriConfig.app.security;

  assert.deepEqual(
    security.dangerousDisableAssetCspModification,
    ['style-src'],
    'only style-src may opt out of Tauri asset CSP rewriting',
  );
  assert.match(
    security.csp,
    /style-src[^;]*'unsafe-inline'/,
    'CodeMirror style-mod injects its layout and theme rules at runtime',
  );
});
