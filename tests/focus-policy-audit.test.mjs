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

test('ordinary component buttons use focus-safe primitives or line-level exceptions', () => {
  const offenders = componentFiles().flatMap((file) => {
    if (file.endsWith('/ui/FocusSafeButton.tsx')) return [];
    const source = readFileSync(file, 'utf8');
    return [...source.matchAll(/<button\b[^>]*>/gs)].flatMap((match) => {
      const openingTag = match[0];
      const precedingLine = source.slice(0, match.index).split('\n').at(-2)?.trim() ?? '';
      const hasNarrowException = /\bdata-focus-policy-exception="[a-z-]+"/.test(openingTag)
        && precedingLine.includes('focus-policy:');
      return hasNarrowException
        ? []
        : [`${relative('.', file)}:${lineNumberAt(source, match.index)}`];
    });
  });

  assert.deepEqual(offenders, []);
});

test('direct EditorView focusing stays on named approved focus-policy paths', () => {
  const file = 'src/components/Editor.tsx';
  const source = readFileSync(file, 'utf8');
  const lines = source.split('\n');
  const scope = (name, startMarker, endMarker, policyPath) => {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.notEqual(start, -1, `missing approved focus scope: ${name}`);
    assert.notEqual(end, -1, `missing end of approved focus scope: ${name}`);
    return { name, start, end: end + endMarker.length, policyPath };
  };
  const approvedScopes = [
    scope('handleEditorPointerDownCapture', 'const handleEditorPointerDownCapture =', '\n  };', 'editor-pointer-capture'),
    scope('active-tab editor lifecycle effect', '// Create / recreate the editor', '}, [activeTabId]);', 'coordinator-fallback-registration'),
    scope('pending line-jump effect', '// 搜索结果点击后跳转到指定行', '}, [pendingGoToLine, setPendingGoToLine]);', 'explicit-line-jump'),
    scope('replaceWholeDocument', 'const replaceWholeDocument =', '\n  };', 'transform-cursor-restoration'),
    scope('handleCompactCopy', 'const handleCompactCopy =', '\n  };', 'transform-cursor-restoration'),
    scope('handleCopy', 'const handleCopy =', '\n  };', 'transform-cursor-restoration'),
    scope('handleCut', 'const handleCut =', '\n  };', 'transform-cursor-restoration'),
    scope('handlePaste', 'const handlePaste =', '\n  };', 'transform-cursor-restoration'),
    scope('handleFormat', 'const handleFormat =', '\n  };', 'transform-cursor-restoration'),
  ];
  const offenders = [];

  for (const match of source.matchAll(/\b(?:view|current)\.focus\(\)/g)) {
    const lineNumber = lineNumberAt(source, match.index);
    const precedingLine = lines[lineNumber - 2]?.trim() ?? '';
    const policyPath = precedingLine.match(/^\/\/ focus-policy: ([a-z-]+)\b/)?.[1];
    const approvedScope = approvedScopes.find(({ start, end }) => start <= match.index && match.index < end);
    if (!approvedScope || policyPath !== approvedScope.policyPath) {
      offenders.push(`${file}:${lineNumber}`);
    }
  }

  assert.deepEqual(offenders, []);
});
