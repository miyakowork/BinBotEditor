import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cursorTargetForContextMenu,
  getContextMenuAvailability,
  isFormatResultCurrent,
  isAiFilenameResultCurrent,
  aiFilenameErrorMessage,
  formatErrorMessage,
  replacementForSelection,
} from '../src/editor/contextMenuActions.ts';

test('formatter failures map to safe user-visible messages', () => {
  assert.equal(formatErrorMessage({ code: 'unsupported' }), '当前语言暂不支持格式化');
  assert.equal(formatErrorMessage({ code: 'timeout' }), '格式化超时，请重试');
  assert.equal(formatErrorMessage({ code: 'parse' }), '内容存在语法错误，无法格式化');
  assert.equal(formatErrorMessage({ code: 'engine' }), '格式化引擎暂时不可用，请重试');
  assert.equal(
    formatErrorMessage('Java runtime not found (install Java 17+ and set JAVA_HOME or add java to PATH): No such file'),
    '未找到 Java 运行时，请安装 Java 17+ 并配置 JAVA_HOME',
  );
  assert.equal(formatErrorMessage(new Error('private source')), '格式化失败，请检查内容');
  assert.doesNotMatch(formatErrorMessage(new Error('private source')), /private source/);
});

test('menu availability follows language, selection, and busy state', () => {
  assert.deepEqual(
    getContextMenuAvailability('javascript', { from: 2, to: 5 }, false),
    { format: true, cut: true, copy: true, paste: true },
  );
  assert.deepEqual(
    getContextMenuAvailability('javascript', { from: 3, to: 3 }, false),
    { format: true, cut: false, copy: false, paste: false },
  );
  assert.deepEqual(
    getContextMenuAvailability('text', { from: 3, to: 3 }, false),
    { format: false, cut: false, copy: false, paste: false },
  );
  assert.equal(
    getContextMenuAvailability('javascript', { from: 2, to: 5 }, true).format,
    false,
  );
});

test('AI filename failures map to safe user-visible messages', () => {
  assert.equal(aiFilenameErrorMessage(new Error('Cannot generate a filename from empty content')), '文件内容为空，无法生成文件名');
  assert.equal(aiFilenameErrorMessage({ code: 'not_configured', message: 'sk-secret' }), '请先在设置中配置 AI 服务');
  assert.equal(aiFilenameErrorMessage({ code: 'authentication_failed', message: 'raw body' }), 'AI 服务认证失败，请检查设置');
  assert.equal(aiFilenameErrorMessage({ code: 'rate_limited', message: 'raw body' }), 'AI 请求过于频繁，请稍后重试');
  assert.equal(aiFilenameErrorMessage({ code: 'invalid_response', message: '{private body}' }), 'AI 返回的文件名无效，请重试');
  assert.equal(aiFilenameErrorMessage(new TypeError('Failed to fetch private-url')), '暂时无法连接 AI 服务，请稍后重试');
  assert.equal(aiFilenameErrorMessage({ code: 'timeout', message: 'private content' }), '暂时无法连接 AI 服务，请稍后重试');
  assert.doesNotMatch(aiFilenameErrorMessage({ code: 'unknown', message: 'sk-secret PRIVATE_BODY' }), /sk-secret|PRIVATE_BODY/);
});

test('AI filename results require the same request, tab, and path', () => {
  const start = { requestId: 1, tabId: 'a', path: '/a/untitled.ts' };
  assert.equal(isAiFilenameResultCurrent(start, start), true);
  assert.equal(isAiFilenameResultCurrent(start, { ...start, requestId: 2 }), false);
  assert.equal(isAiFilenameResultCurrent(start, { ...start, tabId: 'b' }), false);
  assert.equal(isAiFilenameResultCurrent(start, { ...start, path: '/a/renamed.ts' }), false);
  assert.equal(isAiFilenameResultCurrent(
    { requestId: 3, tabId: 'new', path: null },
    { requestId: 3, tabId: 'new', path: null },
  ), true);
});

test('right-click preserves a selection only when the position is inside it', () => {
  assert.equal(cursorTargetForContextMenu({ from: 2, to: 5 }, 4), null);
  assert.equal(cursorTargetForContextMenu({ from: 2, to: 5 }, 1), 1);
  assert.equal(cursorTargetForContextMenu({ from: 3, to: 3 }, 3), 3);
});

test('replacement plan replaces the selection and places the cursor after inserted text', () => {
  assert.deepEqual(replacementForSelection({ from: 2, to: 5 }, 'xy'), {
    changes: { from: 2, to: 5, insert: 'xy' },
    selection: { anchor: 4 },
  });
});

test('format results require the same request, tab, and document', () => {
  const start = { requestId: 7, tabId: 'tab-a', document: 'const x=1' };
  assert.equal(isFormatResultCurrent(start, start), true);
  assert.equal(isFormatResultCurrent(start, { ...start, requestId: 8 }), false);
  assert.equal(isFormatResultCurrent(start, { ...start, tabId: 'tab-b' }), false);
  assert.equal(isFormatResultCurrent(start, { ...start, document: 'changed' }), false);
});
