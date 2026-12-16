import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const tailwindSource = read('tailwind.config.js');
const tabSource = read('src/components/TabBar.tsx');
const fileTreeSource = read('src/components/FileTree.tsx');
const editorSource = read('src/components/Editor.tsx');
const markdownToolbarSource = read('src/components/MarkdownToolbar.tsx');

test('official website violet is the shared interaction palette', () => {
  assert.match(tailwindSource, /brand:\s*\{[\s\S]*?DEFAULT:\s*['"]#7047E8['"]/);
  assert.match(tailwindSource, /strong:\s*['"]#6038D9['"]/);
});

test('tabs and file tree use violet active and dirty states', () => {
  assert.match(tabSource, /after:bg-primary/);
  assert.match(tabSource, /bg-primary[^\n]*animate-pulse-dot/);
  assert.match(fileTreeSource, /isActive[\s\S]*?'bg-accent text-accent-foreground/);
});

test('CodeMirror active line has explicit light and dark violet tints', () => {
  assert.match(editorSource, /function buildBrandTheme\(dark: boolean\)/);
  assert.match(editorSource, /['"]\.cm-activeLine['"]/);
  assert.match(editorSource, /rgba\(112, 71, 232, 0\.08\)/);
  assert.match(editorSource, /rgba\(112, 71, 232, 0\.16\)/);
  assert.match(editorSource, /themeComp\.current\.of\([\s\S]*?buildBrandTheme/);
  assert.match(editorSource, /themeComp\.current\.reconfigure\([\s\S]*?buildBrandTheme/);
});

test('Markdown toolbar uses brand violet instead of its old sky palette', () => {
  assert.match(markdownToolbarSource, /bg-primary/);
  assert.doesNotMatch(markdownToolbarSource, /(?:sky|blue)-/);
});

test('Base UI controls and editor surfaces use the shared violet tokens', () => {
  const css = read('src/index.css');
  assert.match(css, /:root\s*\{[^}]*--primary: 112 71 232;/);
  assert.match(css, /\.dark\s*\{[^}]*--primary: 167 144 255;/);
  const surfaces = {
    'src/App.tsx': /hover:bg-primary/,
    'src/components/WelcomeScreen.tsx': /text-primary/,
    'src/components/Settings.tsx': /bg-accent/,
    'src/components/GlobalSearch.tsx': /border-ring/,
    'src/components/StatusBar.tsx': /text-accent-foreground/,
    'src/components/ui/ShortcutRecorder.tsx': /border-ring/,
    'src/components/ui/FocusSafeMenuItem.tsx': /bg-accent/,
    'src/components/ui/button.tsx': /bg-primary text-primary-foreground/,
    'src/components/ui/input.tsx': /focus-visible:border-ring/,
    'src/components/ui/select.tsx': /bg-accent/,
    'src/components/ui/switch.tsx': /bg-primary/,
    'src/components/ui/slider.tsx': /bg-primary/,
    'src/components/ui/radio-group.tsx': /text-primary/,
  };
  for (const [path, expected] of Object.entries(surfaces)) {
    const source = read(path);
    assert.match(source, expected, path);
    assert.doesNotMatch(source, /sky-/, path);
  }
  for (const name of ['DefaultFolder', 'NewFile', 'RenamePath', 'SaveChanges']) {
    assert.match(read(`src/components/${name}Dialog.tsx`), /variant="default"/, name);
  }
});
