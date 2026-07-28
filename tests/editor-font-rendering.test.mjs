import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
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

test('the editor rebuilds geometry after the native main window becomes visible', () => {
  assert.match(editorSource, /listen\('main-window-shown', refreshVisibleGeometry\)/);
  assert.match(
    editorSource,
    /scheduleFrame\(\(\) => \{\s*scheduleFrame\(\(\) => \{/,
  );
  assert.match(
    editorSource,
    /settingsThemeComp\.current\.reconfigure\(\s*buildSettingsTheme\(/,
  );
});

test('font loading does not trigger a partial manual measurement before reveal', () => {
  assert.doesNotMatch(editorSource, /document\.fonts\s*\.load\(/);
  assert.doesNotMatch(editorSource, /\.requestMeasure\(\)/);
});

test('the editor text surface is not composited through an opacity transition', () => {
  const hostIndex = editorSource.indexOf('ref={hostRef}');
  const host = editorSource.slice(hostIndex, hostIndex + 400);

  assert.ok(hostIndex >= 0);
  assert.doesNotMatch(host, /transition-opacity|opacity-0|opacity-100/);
});
