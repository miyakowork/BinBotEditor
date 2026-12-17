import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);
const previewSource = readFileSync(
  new URL('../src/utils/markdownLivePreview.ts', import.meta.url),
  'utf8',
);

test('Markdown live-preview headings suppress CodeMirror default underlines', () => {
  assert.match(
    css,
    /\.cm-md-h1 span,\s*\.cm-md-h2 span,\s*\.cm-md-h3 span,\s*\.cm-md-h4 span,\s*\.cm-md-h5 span,\s*\.cm-md-h6 span\s*\{[^}]*text-decoration:\s*none;/,
  );
});

test('raw Markdown headings use the brand highlight palette without their underline', () => {
  assert.match(
    editorSource,
    /const brandHighlightStyle = HighlightStyle\.define\(\[[\s\S]*?tags\.heading[\s\S]*?textDecoration: 'none'/,
  );
  assert.match(
    editorSource,
    /syntaxHighlighting\(brandHighlightStyle\)/,
  );
  assert.match(editorSource, /from '@lezer\/highlight'/);
  assert.match(editorSource, /rgb\(var\(--syn-kw\)\)/);
});

test('live preview replaces both fences with click-safe boundary widgets', () => {
  assert.match(previewSource, /class CodeBoundaryWidget extends WidgetType/);
  assert.match(previewSource, /node\.node\.getChildren\('CodeMark'\)/);
  assert.match(previewSource, /new CodeBoundaryWidget\(language \|\| 'text', firstCodeLine\.from, 'language'\)/);
  assert.match(previewSource, /new CodeBoundaryWidget\('', lastCodeLine\.to, 'footer'\)/);
  assert.match(
    previewSource,
    /addEventListener\('mousedown',[\s\S]*?event\.preventDefault\(\);[\s\S]*?selection: \{ anchor: this\.targetPos \}/,
  );
});

test('block replacements remove fence lines from CodeMirror selection geometry', () => {
  assert.match(previewSource, /Decoration\.replace\(\{ widget, block: true \}\)/);
  assert.match(previewSource, /StateField\.define<BuildResult>/);
  assert.match(previewSource, /EditorView\.decorations\.from\(field/);
  assert.doesNotMatch(previewSource, /ViewPlugin\.fromClass/);
  assert.match(
    previewSource,
    /replaceBlockWith\(\s*openingLine\.from,\s*firstCodeLine\.from/,
  );
  assert.match(
    previewSource,
    /replaceBlockWith\(\s*lastCodeLine\.to,\s*closingLine\.to/,
  );
  assert.match(
    previewSource,
    /for \(let ln = firstCodeLine\.number; ln <= lastCodeLine\.number; ln\+\+\)/,
  );
  assert.doesNotMatch(css, /\.cm-md-code-fence\s*\{/);
});

test('live-preview code blocks have continuous Typora-style chrome', () => {
  assert.match(css, /\.cm-md-code-header-shell\s*\{[^}]*padding:\s*10px 12px 0;/);
  assert.match(css, /\.cm-md-code-header\s*\{[^}]*border-radius:[^;}]*;[^}]*text-align:\s*right;/);
  assert.match(css, /\.cm-md-code-footer-shell\s*\{[^}]*padding:\s*0 12px 10px;/);
  assert.match(css, /\.cm-md-code-footer\s*\{[^}]*border-radius:[^;}]*;/);
  assert.match(css, /\.cm-md-code-block\s*\{[^}]*margin-inline:\s*12px;[^}]*padding-inline:\s*12px;/);
});
