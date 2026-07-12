import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { codeFenceCompletion } from '../src/editor/markdownInput.ts';
import {
  loadLanguage,
  resolveMarkdownCodeLanguage,
} from '../src/utils/languages.ts';

const markdownInputSource = readFileSync(
  new URL('../src/editor/markdownInput.ts', import.meta.url),
  'utf8',
);
const languagesSource = readFileSync(
  new URL('../src/utils/languages.ts', import.meta.url),
  'utf8',
);

test('completes a language-tagged Markdown code fence and places the cursor inside', () => {
  assert.deepEqual(codeFenceCompletion('```java', 7), {
    from: 7,
    insert: '\n\n```',
    anchor: 8,
  });
});

test('preserves indentation and the opening fence length', () => {
  assert.deepEqual(codeFenceCompletion('  ````ts', 8), {
    from: 8,
    insert: '\n  \n  ````',
    anchor: 11,
  });
});

test('does not complete ordinary lines or a fence that is already closed', () => {
  assert.equal(codeFenceCompletion('plain text', 10), null);
  assert.equal(codeFenceCompletion('```java\n```', 7), null);
});

test('registers fence completion before the default Enter keymap', () => {
  assert.match(markdownInputSource, /Prec\.high\(keymap\.of\(/);
});

test('resolves common fenced-code language aliases for nested highlighting', () => {
  assert.equal(resolveMarkdownCodeLanguage('java'), 'java');
  assert.equal(resolveMarkdownCodeLanguage('js'), 'javascript');
  assert.equal(resolveMarkdownCodeLanguage('ts title="demo"'), 'typescript');
  assert.equal(resolveMarkdownCodeLanguage('py'), 'python');
  assert.equal(resolveMarkdownCodeLanguage('unknown-language'), null);
  assert.match(languagesSource, /markdown\(\{[\s\S]*?codeLanguages:\s*\(info\)/);
  assert.match(languagesSource, /getLanguageSupport\(languageId\)\?\.language/);
});

test('parses Java fenced-code content with the bundled Java grammar', async () => {
  await loadLanguage('java');
  const markdown = await loadLanguage('markdown');
  assert.ok(markdown);

  const fence = String.fromCharCode(96).repeat(3);
  const document = `${fence}java\nclass Demo { int value = 1; }\n${fence}`;
  const tree = markdown.language.parser.parse(document);
  const javaNode = tree.resolveInner(document.indexOf('class') + 2);

  assert.equal(javaNode.name, 'class');
  assert.equal(javaNode.parent?.name, 'ClassDeclaration');
});
