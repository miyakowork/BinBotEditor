import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const COMPONENT_ROOT = 'src/components';

function componentFiles(directory = COMPONENT_ROOT) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return componentFiles(path);
    return /\.(?:tsx|jsx)$/.test(entry.name) ? [path] : [];
  });
}

function lineNumberAt(source, offset) {
  return source.slice(0, offset).split('\n').length;
}

function rawButtonOffenders(source, file = 'fixture.tsx') {
  return [...source.matchAll(/<button\b[^>]*>/gs)].flatMap((match) => {
    const openingTag = match[0];
    const precedingLine = source.slice(0, match.index).split('\n').at(-2)?.trim() ?? '';
    const exceptionName = openingTag.match(/\bdata-focus-policy-exception="([^"]*)"/)?.[1];
    const policyComment = precedingLine.match(
      /^\{\/\* focus-policy: ([a-z][a-z0-9]*(?:-[a-z0-9]+)+) - (\S(?:.*\S)?) \*\/\}$/,
    );
    const genericNames = new Set(['focus-exception', 'policy-exception', 'raw-control']);
    const hasNarrowException = exceptionName !== undefined
      && /^[a-z][a-z0-9]+(?:-[a-z0-9]{2,})+$/.test(exceptionName)
      && !genericNames.has(exceptionName)
      && policyComment?.[1] === exceptionName
      && policyComment[2].length > 0;
    return hasNarrowException ? [] : [`${file}:${lineNumberAt(source, match.index)}`];
  });
}

function editorFocusOffenders(source, approvedScopes, file = 'fixture.tsx') {
  const lines = source.split('\n');
  const offenders = [];
  // Enumerate every focus call conservatively, including bracket-derived receivers.
  for (const match of source.matchAll(/\.focus\s*\(/g)) {
    const lineNumber = lineNumberAt(source, match.index);
    const precedingLine = lines[lineNumber - 2]?.trim() ?? '';
    const policyPath = precedingLine.match(/^\/\/ focus-policy: ([a-z-]+)\b/)?.[1];
    const approvedScope = approvedScopes.find(({ start, end }) => start <= match.index && match.index < end);
    if (!approvedScope || policyPath !== approvedScope.policyPath) offenders.push(`${file}:${lineNumber}`);
  }
  return offenders;
}

function clickableElementOffenders(source, file = 'fixture.tsx') {
  return [...source.matchAll(/<(div|span)\b[^>]*\b(?:onClick|onPointerDown)\s*=\s*\{[^>]*>/gs)].flatMap((match) => {
    const tag = match[0];
    const precedingLine = source.slice(0, match.index).split('\n').at(-2)?.trim() ?? '';
    const semanticRole = /\brole="(?:button|tab|menuitem|treeitem|option|link)"/.test(tag);
    const keyboardBehavior = /\bonKeyDown\s*=/.test(tag) && /\btabIndex\s*=/.test(tag);
    const exceptionName = tag.match(/\bdata-focus-policy-exception="([a-z][a-z0-9]+(?:-[a-z0-9]{2,})+)"/)?.[1];
    const policyComment = precedingLine.match(/^\{\/\* focus-policy: ([a-z][a-z0-9-]+) - (\S(?:.*\S)?) \*\/\}$/);
    const namedException = exceptionName !== undefined && policyComment?.[1] === exceptionName;
    return (semanticRole && keyboardBehavior) || namedException ? [] : [`${file}:${lineNumberAt(source, match.index)}`];
  });
}

test('raw-control exceptions require a meaningful matching identifier and reason', () => {
  const invalidFixtures = new Map([
    ['empty identifier', '{/* focus-policy: drag-handle - drag control */}\n<button data-focus-policy-exception="" />'],
    ['one-character identifier', '{/* focus-policy: a - drag control */}\n<button data-focus-policy-exception="a" />'],
    ['generic identifier', '{/* focus-policy: focus-exception - drag control */}\n<button data-focus-policy-exception="focus-exception" />'],
    ['mismatched identifier', '{/* focus-policy: drag-handle - drag control */}\n<button data-focus-policy-exception="range-input" />'],
    ['missing reason', '{/* focus-policy: drag-handle */}\n<button data-focus-policy-exception="drag-handle" />'],
    ['empty reason', '{/* focus-policy: drag-handle - */}\n<button data-focus-policy-exception="drag-handle" />'],
    ['missing comment', '<button data-focus-policy-exception="drag-handle" />'],
  ]);
  for (const [name, fixture] of invalidFixtures) {
    assert.equal(rawButtonOffenders(fixture).length, 1, name);
  }

  const valid = '{/* focus-policy: drag-handle - pointer movement owns activation */}\n<button data-focus-policy-exception="drag-handle" />';
  assert.deepEqual(rawButtonOffenders(valid), []);
});

test('editor focus enumeration rejects alternate identifiers without approved comments', () => {
  for (const call of ['editorView.focus()', 'editor.focus({ preventScroll: true })', "viewRef['current'].focus(\n    { preventScroll: true },\n  )"]) {
    const source = `const fixture = () => {\n  ${call};\n};`;
    const scopes = [{ start: 0, end: source.length, policyPath: 'editor-pointer-capture' }];
    assert.deepEqual(editorFocusOffenders(source, scopes), ['fixture.tsx:2']);
  }
});

test('clickable divs and spans require semantic keyboard behavior or a named exception', () => {
  assert.deepEqual(clickableElementOffenders('<div onClick={() => act()} />'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('<span\n onPointerDown={act}\n/>'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('<div role="button" onClick={act} />'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('<div role="tab" onClick={act} />'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('<div role="tab" tabIndex={0} onClick={act} />'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('<div tabIndex={0} onKeyDown={keys} onClick={act} />'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('<div role="button" tabIndex={0} onKeyDown={keys} onClick={act} />'), []);
  assert.deepEqual(clickableElementOffenders('<div role="tab" tabIndex={0} onKeyDown={keys} onClick={act} />'), []);
  assert.deepEqual(clickableElementOffenders('<div data-focus-policy-exception="modal-backdrop-dismiss" onPointerDown={act} />'), ['fixture.tsx:1']);
  assert.deepEqual(clickableElementOffenders('{/* focus-policy: modal-backdrop-dismiss - only the backdrop itself dismisses */}\n<div data-focus-policy-exception="modal-backdrop-dismiss" onPointerDown={act} />'), []);
});

test('ordinary component buttons use focus-safe primitives or line-level exceptions', () => {
  const offenders = componentFiles().flatMap((file) => {
    if (file.endsWith('/ui/FocusSafeButton.tsx')) return [];
    const source = readFileSync(file, 'utf8');
    return rawButtonOffenders(source, relative('.', file));
  });

  assert.deepEqual(offenders, []);
});

test('clickable divs and spans expose interaction semantics', () => {
  const offenders = componentFiles().flatMap((file) => clickableElementOffenders(
    readFileSync(file, 'utf8'),
    relative('.', file),
  ));
  assert.deepEqual(offenders, []);
});

test('direct EditorView focusing stays on named approved focus-policy paths', () => {
  const file = 'src/components/Editor.tsx';
  const source = readFileSync(file, 'utf8');
  const scope = (name, startMarker, endMarker, policyPath) => {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.notEqual(start, -1, `missing approved focus scope: ${name}`);
    assert.notEqual(end, -1, `missing end of approved focus scope: ${name}`);
    return { name, start, end: end + endMarker.length, policyPath };
  };
  const approvedScopes = [
    scope('handleEditorPointerDownCapture', 'const handleEditorPointerDownCapture =', '\n  };', 'editor-pointer-capture'),
    scope('active-tab editor lifecycle effect', '// Create / recreate the editor', '}, [activeTabId, mainWindowShown]);', 'coordinator-fallback-registration'),
    scope('pending line-jump effect', '// 搜索结果点击后跳转到指定行', '}, [pendingGoToLine, setPendingGoToLine]);', 'explicit-line-jump'),
    scope('replaceWholeDocument', 'const replaceWholeDocument =', '\n  };', 'transform-cursor-restoration'),
    scope('handleCompactCopy', 'const handleCompactCopy =', '\n  };', 'transform-cursor-restoration'),
    scope('handleCopy', 'const handleCopy =', '\n  };', 'transform-cursor-restoration'),
    scope('handleCut', 'const handleCut =', '\n  };', 'transform-cursor-restoration'),
    scope('handlePaste', 'const handlePaste =', '\n  };', 'transform-cursor-restoration'),
    scope('handleFormat', 'const handleFormat =', '\n  };', 'transform-cursor-restoration'),
  ];
  const offenders = editorFocusOffenders(source, approvedScopes, file);

  assert.deepEqual(offenders, []);
});
