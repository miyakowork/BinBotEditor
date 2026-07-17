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
  assert.match(tabSource, /after:bg-brand/);
  assert.match(tabSource, /bg-brand[^\n]*animate-pulse-dot/);
  assert.match(fileTreeSource, /isActive[\s\S]*?'bg-brand\/10 dark:bg-brand\/20/);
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
  assert.match(markdownToolbarSource, /bg-brand/);
  assert.doesNotMatch(markdownToolbarSource, /(?:sky|blue)-/);
});

test('application interaction surfaces consume the shared brand palette', () => {
  const interactionFiles = [
    'src/App.tsx',
    'src/components/ContextMenu.tsx',
    'src/components/DefaultFolderDialog.tsx',
    'src/components/GlobalSearch.tsx',
    'src/components/NewFileDialog.tsx',
    'src/components/RenamePathDialog.tsx',
    'src/components/SaveChangesDialog.tsx',
    'src/components/Settings.tsx',
    'src/components/StatusBar.tsx',
    'src/components/WelcomeScreen.tsx',
    'src/components/ui/CustomNumberInput.tsx',
    'src/components/ui/CustomSelect.tsx',
    'src/components/ui/CustomSlider.tsx',
    'src/components/ui/CustomToggle.tsx',
    'src/components/ui/ShortcutRecorder.tsx',
  ];

  for (const path of interactionFiles) {
    const source = read(path);
    assert.match(source, /brand(?:-|\/|\b)/, `${path} should use the shared brand palette`);
    assert.doesNotMatch(source, /sky-/, `${path} should not retain the old sky interaction palette`);
  }
});
