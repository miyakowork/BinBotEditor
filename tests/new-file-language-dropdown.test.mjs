import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../src/components/NewFileDialog.tsx', import.meta.url),
  'utf8',
);

const sharedDialog = readFileSync(
  new URL('../src/components/ui/dialog.tsx', import.meta.url),
  'utf8',
);

test('language dropdown opens on pointer down before the filename input blur consumes the click', () => {
  const trigger = source.match(/<ComboboxTrigger[\s\S]*?<\/ComboboxTrigger>/)?.[0] ?? '';
  assert.match(trigger, /onPointerDown=[\s\S]*?event\.button !== 0 \|\| event\.defaultPrevented/);
  assert.match(trigger, /event\.preventDefault\(\);\s*setLangDropdownOpen\(\(open\) => !open\)/);
  assert.doesNotMatch(trigger, /onClick=/);
  assert.match(source, /open=\{langDropdownOpen\}\s*onOpenChange=\{setLangDropdownOpen\}/);
});

test('language search matches names and ids and highlights the first match for Enter', () => {
  assert.match(source, /<Combobox<LanguageConfig>[\s\S]*?items=\{languages\}/);
  assert.match(source, /language\.name\.toLowerCase\(\)\.includes\(term\) \|\| language\.id\.toLowerCase\(\)\.includes\(term\)/);
  assert.match(source, /autoHighlight/);
  assert.match(source, /<ComboboxInput aria-label="搜索语言"/);
  assert.match(source, /onValueChange=[^\n]*?handleSelectLang\(language\.id\)/);
});

test('language options keep each icon next to its left-aligned label', () => {
  const option = source.match(/<ComboboxItem[\s\S]*?<\/ComboboxItem>/)?.[0] ?? '';
  assert.match(option, /className="[^"]*\bjustify-start\b[^"]*\btext-left\b[^"]*"/);
  assert.match(option, /<Icon size=\{16\} className="shrink-0" \/>/);
  assert.match(option, /<span className="truncate">\{lang\.name\}<\/span>/);
});

test('new-file backdrop closes safely without interrupting an in-flight create', () => {
  assert.match(source, /const handleCancel = \(\) => \{\s*if \(!submitting\) onCancel\(\);\s*\};/);
  assert.match(source, /<Dialog open onOpenChange=[^\n]*if \(!open\) handleCancel\(\)/);
  assert.match(source, /<DialogContent initialFocus=\{nameInputRef\}/);
});

test('dialogs share a flat dim backdrop without blur', () => {
  assert.match(sharedDialog, /<DialogPrimitive\.Backdrop[\s\S]*?className="fixed inset-0[^"]*\bbg-\[var\(--scrim\)\][^"]*"/);
  assert.doesNotMatch(sharedDialog, /backdrop-blur/);
});

test('new-file dialog accepts initial filename and language while preserving defaults', () => {
  assert.match(source, /initialBaseName\?: string/);
  assert.match(source, /initialLanguage\?: string/);
  assert.match(source, /initialBaseName = 'untitled'/);
  assert.match(source, /initialLanguage = 'markdown'/);
  assert.match(source, /useState\(initialBaseName\)/);
  assert.match(source, /useState\(initialLanguage\)/);
});
