import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  detectPastedFile,
  isEditablePasteTarget,
  planBlankUntitledPaste,
  pastedUntitledName,
} from '../src/utils/pasteToFile.ts';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const editorSource = readFileSync(new URL('../src/components/Editor.tsx', import.meta.url), 'utf8');

test('detects strict JSON objects and arrays', () => {
  assert.deepEqual(detectPastedFile('{"ok":true,"items":[1,2]}'), {
    language: 'json',
    defaultName: 'untitled.json',
  });
  assert.deepEqual(detectPastedFile('[{"id":1},{"id":2}]'), {
    language: 'json',
    defaultName: 'untitled.json',
  });
});

test('recognizes JSONC with leading comments in both paste entry points', () => {
  const tab = { path: null, name: '未命名20261222120000', language: 'plaintext' };
  for (const input of [
    '\uFEFF  // settings\r\n{"id":9007199254740993,}',
    '/* first */\n// second\n[1, /* last */ 2,]',
    '/* header */{"url":"https://example.org"} // end',
  ]) {
    assert.deepEqual(detectPastedFile(input), { language: 'json', defaultName: 'untitled.json' });
    assert.deepEqual(planBlankUntitledPaste(tab, '', input), {
      language: 'json', name: '未命名20261222120000.json',
    });
  }
});

test('leading comments cannot turn code, malformed documents or scalars into pasted JSON', () => {
  for (const input of [
    '// {"a": 1}',
    '/* comment */ true',
    '// note\n"hello"',
    '/* note */ [1,,2]',
    '/* note */ {"x": 1} more',
    '// note\n{a: 1}',
    '/* unclosed \n [1, 2]',
  ]) {
    assert.notEqual(detectPastedFile(input)?.language, 'json', input);
  }
  assert.equal(detectPastedFile('// header\nexport const answer = () => 42;')?.language, 'javascript');
  assert.equal(detectPastedFile('/* header */\nexport type Demo = { value: number };')?.language, 'typescript');
});

test('detects high-confidence Java source', () => {
  assert.deepEqual(
    detectPastedFile('package demo;\n\npublic class Demo {\n  public static void main(String[] args) {}\n}'),
    { language: 'java', defaultName: 'untitled.java' },
  );
  assert.deepEqual(
    detectPastedFile('public record User(String name, int age) {}'),
    { language: 'java', defaultName: 'untitled.java' },
  );
});

test('detects high-confidence JavaScript source', () => {
  assert.deepEqual(detectPastedFile('export const answer = () => 42;'), {
    language: 'javascript',
    defaultName: 'untitled.js',
  });
  assert.deepEqual(
    detectPastedFile("const fs = require('node:fs');\nmodule.exports = { fs };"),
    { language: 'javascript', defaultName: 'untitled.js' },
  );
});

test('detects structured Markdown', () => {
  assert.deepEqual(detectPastedFile('# Release notes\n\n- Added one\n- Fixed two'), {
    language: 'markdown',
    defaultName: 'untitled.md',
  });
  assert.deepEqual(
    detectPastedFile('## Usage\n\n```js\nconsole.log("ok");\n```'),
    { language: 'markdown', defaultName: 'untitled.md' },
  );
});

test('detects complete cURL commands as Shell source', () => {
  assert.deepEqual(
    detectPastedFile("curl -X POST 'https://api.example.com/users' -H 'Content-Type: application/json' -d '{\"name\":\"Ada\"}'"),
    { language: 'shell', defaultName: 'untitled.sh' },
  );
  assert.deepEqual(
    detectPastedFile(String.raw`$ curl --request PUT \
  --url 'http://localhost:8080/items/1' \
  --header 'Accept: application/json'`),
    { language: 'shell', defaultName: 'untitled.sh' },
  );
  assert.deepEqual(
    detectPastedFile('curl.exe https://example.com/health'),
    { language: 'shell', defaultName: 'untitled.sh' },
  );
});

test('does not treat curl prose or an incomplete executable name as a command', () => {
  for (const text of [
    'curl',
    'curl is a command-line HTTP client.',
    'Run curl https://example.com to test the endpoint.',
    'curling is not a cURL command https://example.com',
  ]) {
    assert.equal(detectPastedFile(text), null, JSON.stringify(text));
  }
});

test('rejects empty, scalar, prose, and ambiguous text', () => {
  for (const text of [
    '',
    '  \n',
    'true',
    '42',
    '"hello"',
    'This is an ordinary sentence.',
    'foo(bar);',
    'className = "button";',
    '- a single list item',
  ]) {
    assert.equal(detectPastedFile(text), null, JSON.stringify(text));
  }
});

test('keeps normal paste behavior for editable targets', () => {
  const editableSelectors = ['input', 'textarea', 'select', '[contenteditable="true"]', '.cm-content'];
  for (const editableSelector of editableSelectors) {
    const target = {
      closest: (selector: string) => selector.includes(editableSelector) ? {} : null,
    } as unknown as EventTarget;
    assert.equal(isEditablePasteTarget(target), true, editableSelector);
  }
});

test('allows paste-to-file handling for non-editable or missing targets', () => {
  const nonEditableTarget = { closest: () => null } as unknown as EventTarget;
  assert.equal(isEditablePasteTarget(nonEditableTarget), false);
  assert.equal(isEditablePasteTarget({} as EventTarget), false);
  assert.equal(isEditablePasteTarget(null), false);
});

test('App opens supported plain-text paste as an untitled tab with the detected extension', () => {
  const pasteHandler = appSource.match(
    /const handlePaste = [\s\S]*?window\.addEventListener\('paste', handlePaste\)/,
  )?.[0] ?? '';

  assert.match(appSource, /detectPastedFile/);
  assert.match(appSource, /isEditablePasteTarget/);
  assert.match(appSource, /window\.addEventListener\('paste',\s*handlePaste\)/);
  assert.match(appSource, /window\.removeEventListener\('paste',\s*handlePaste\)/);
  assert.match(appSource, /event\.clipboardData\?\.getData\('text\/plain'\)/);
  assert.doesNotMatch(pasteHandler, /pickFileToSave/);
  assert.match(
    pasteHandler,
    /addTab\(\{ name: pastedUntitledName\(createUntitledName\(\), detected\.language\), path: null, content: text, language: detected\.language \}\)/,
  );
  assert.doesNotMatch(pasteHandler, /setPendingPastedFile|setNewFileOpen|prepareDefaultFolder/);
});

test('extends detection to common programming, markup, config, and prose languages', () => {
  const samples: Array<[string, string, string]> = [
    ['TypeScript', 'interface User {\n  name: string;\n}\nconst u: User = { name: "a" };', 'typescript'],
    ['Python', 'def greet(name):\n    print(f"Hello {name}")\n\nif __name__ == "__main__":\n    greet("Ada")', 'python'],
    ['HTML', '<div class="app">\n  <h1>Hello</h1>\n</div>', 'html'],
    ['CSS', 'body {\n  color: red;\n  background: #fff;\n}', 'css'],
    ['SCSS', '$primary: #0e855c;\n.btn {\n  color: $primary;\n  &:hover { color: blue; }\n}', 'scss'],
    ['Less', '@base: #f938ab;\n.box { color: @base; }', 'less'],
    ['C/C++', '#include <iostream>\nusing namespace std;\nint main() { cout << "hi"; }', 'cpp'],
    ['Rust', 'fn main() {\n    let mut x = 1;\n    println!("{}", x);\n}', 'rust'],
    ['PHP', '<?php\n$name = "Ada";\necho $name;', 'php'],
    ['SQL', 'SELECT id, name FROM users WHERE active = 1;', 'sql'],
    ['XML', '<?xml version="1.0"?>\n<root><item>1</item></root>', 'xml'],
    ['YAML', 'name: demo\nversion: 1.0\nitems:\n  - one\n  - two', 'yaml'],
    ['TOML', '[package]\nname = "demo"\nversion = "0.1.0"', 'toml'],
    ['Properties', 'APP_NAME=binbot\nPORT=3000\nDEBUG=true', 'properties'],
    ['Go', 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("hi")\n}', 'go'],
    ['Ruby', 'def greet(name)\n  puts "Hello #{name}"\nend', 'ruby'],
    ['Swift', 'import Foundation\n\nstruct User {\n  let name: String\n}', 'swift'],
    ['Kotlin', 'data class User(val name: String, val age: Int)\nfun main() { println("hi") }', 'kotlin'],
    ['Nginx', 'server {\n  listen 80;\n  location / {\n    proxy_pass http://localhost:3000;\n  }\n}', 'nginx'],
    ['Dockerfile', 'FROM node:20-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci', 'dockerfile'],
    ['Makefile', 'build:\n\tgcc main.c -o app\n\nclean:\n\trm -f app', 'makefile'],
    ['Diff', 'diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-old\n+new', 'diff'],
    ['Shell commands', 'cd project\nnpm install\nnpm run dev', 'shell'],
  ];

  for (const [label, sample, language] of samples) {
    assert.equal(detectPastedFile(sample)?.language, language, label);
  }
  assert.equal(detectPastedFile('{\n  // comment\n  "a": 1,\n}')?.language, 'json');
});

test('rejects prose and ambiguous config-like text in the expanded detectors', () => {
  for (const text of [
    'Select an option from the menu.',
    'Update the docs and select an option from the menu',
    'name: string\nage: number',
    'a = 1\nb = 2',
    '# just a single comment',
    "const x = { color: 'red' };",
  ]) {
    assert.equal(detectPastedFile(text), null, JSON.stringify(text));
  }
});

test('plans language and filename suffix updates only for blank untitled plaintext tabs', () => {
  const baseTab = { path: null, name: '未命名20261222120000', language: 'plaintext' };

  assert.deepEqual(planBlankUntitledPaste(baseTab, '', 'export const answer = () => 42;'), {
    language: 'javascript',
    name: '未命名20261222120000.js',
  });
  assert.deepEqual(planBlankUntitledPaste(baseTab, '  \n', '{\n  "ok": true\n}'), {
    language: 'json',
    name: '未命名20261222120000.json',
  });
  assert.equal(pastedUntitledName('未命名20261222120000', 'markdown'), '未命名20261222120000.md');
  assert.equal(pastedUntitledName('untitled', 'makefile'), 'untitled');

  const plainProse = 'This is an ordinary sentence.';
  assert.equal(planBlankUntitledPaste(baseTab, '', plainProse), null);
  assert.equal(
    planBlankUntitledPaste({ ...baseTab, language: 'javascript' }, '', 'const a = 1;'),
    null,
  );
  assert.equal(
    planBlankUntitledPaste({ ...baseTab, path: '/tmp/a.js', name: 'a.js' }, '', 'const a = 1;'),
    null,
  );
  assert.equal(
    planBlankUntitledPaste({ ...baseTab, name: 'notes' }, '', 'const a = 1;'),
    null,
  );
  assert.equal(planBlankUntitledPaste(baseTab, 'existing', 'const a = 1;'), null);
  assert.equal(planBlankUntitledPaste(baseTab, '', 'plain prose'), null);
});

test('Editor applies the language and filename plan on paste', () => {
  assert.match(editorSource, /planBlankUntitledPaste/);
  assert.match(editorSource, /tr\.isUserEvent\('input\.paste'\)/);
  assert.match(editorSource, /planBlankUntitledPaste\(tab, update\.startState\.doc\.toString\(\), nextContent\)/);
  assert.match(editorSource, /setLanguage\(currentId, plan\.language\)/);
  assert.match(editorSource, /renameUnsavedTab\(currentId, plan\.name\)/);
});
