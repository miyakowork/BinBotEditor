import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { useEditorStore } from '../src/store/editorStore.ts';
import {
  groupByFile, MAX_SEARCH_RESULTS, previewFiles, scheduleSearch, searchOpenTabs, visitSearchResult,
} from '../src/utils/globalSearch.ts';

const current = useEditorStore.getState;
const noRead = async () => assert.fail('an open buffer must not be read from disk');
const hit = (path, line = 1) => ({
  file_path: path, file_name: path.split(/[\\/]/).at(-1), line_number: line, line_content: 'hit',
});

function add(name, content, path = null) {
  current().addTab({ name, path, content, language: 'plaintext' });
  return current().activeTabId;
}

test.beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  current().openGlobalSearch();
});

test('同名未命名标签分组独立，中文名和带后缀的英文名都按原始 ID 跳转', async () => {
  for (const name of ['未命名20261224130000', '未命名20261224130000.py', 'untitled.json']) {
    const first = add(name, '');
    current().updateContent(first, 'line 1\r\n  Hit');
    add(name, 'hit');
    const { results } = searchOpenTabs(current().tabs, 'hit', false);
    assert.equal(groupByFile(results).size, 2);
    assert.equal(results[0].file_path, '');
    assert.equal(results[0].line_content, 'Hit');
    assert.equal(searchOpenTabs(current().tabs, 'hit', true).results.length, 1);
    await visitSearchResult(results[0], noRead, () => true);
    assert.equal(current().globalSearchOpen, false);
    assert.equal(current().tabs.length, 2);
    assert.equal(current().activeTabId, first);
    assert.equal(current().getActiveTab().isDirty, true);
    assert.equal(current().pendingGoToLine, 2);
    assert.equal(current().pendingGoToTabId, first);
    current().setPendingGoToLine(null);
    assert.equal(current().pendingGoToTabId, null);
    useEditorStore.setState(useEditorStore.getInitialState(), true);
    current().openGlobalSearch();
  }
});

test('已关闭的标签命中不会改跳到同名文件或创建新标签', async () => {
  const first = add('未命名', 'hit');
  const [result] = searchOpenTabs(current().tabs, 'hit', false).results;
  const remaining = add('未命名', 'other');
  current().closeTab(first);
  await assert.rejects(visitSearchResult(result, noRead, () => true), /标签已关闭/);
  assert.equal(current().activeTabId, remaining);
  assert.equal(current().tabs.length, 1);
  assert.equal(current().pendingGoToLine, null);
});

test('文件夹结果复用路径等价的已打开标签，保留未保存的正文', async () => {
  const target = add('draft.kt', 'from disk', 'C:\\project/draft.kt');
  current().updateContent(target, 'unsaved');
  add('other', '');
  await visitSearchResult(hit('c:\\project\\draft.kt'), noRead, () => true);
  assert.equal(current().activeTabId, target);
  assert.equal(current().getActiveTab().content, 'unsaved');
  assert.equal(current().tabs.length, 2);
});

test('从欢迎页打开搜索结果时只读一次，立即将待跳转行绑定到新标签', async () => {
  const result = hit('/project/settings.jsonc', 2);
  let reads = 0;
  await visitSearchResult(result, async (path) => {
    reads++;
    assert.equal(path, result.file_path);
    return { path, name: result.file_name, content: 'line\nhit', language: 'json' };
  }, () => true);
  assert.equal(reads, 1);
  assert.equal(current().tabs.length, 1);
  assert.equal(current().pendingGoToLine, 2);
  assert.equal(current().pendingGoToTabId, current().activeTabId);
});

test('打开文件期间切换标签或取消后，过期读盘不会抢走焦点', async () => {
  const result = hit('/other.swift');
  for (const cancelled of [true, false]) {
    const file = { path: result.file_path, name: result.file_name, content: 'hit', language: 'swift' };
    const visit = visitSearchResult(result, async () => file, () => !cancelled);
    if (!cancelled) add('draft', 'edit');
    const target = current().activeTabId;
    await visit;
    assert.equal(current().activeTabId, target);
    assert.equal(current().pendingGoToLine, null);
    assert.ok(!current().tabs.some((tab) => tab.path === result.file_path));
  }
});

test('标签搜索超过 2000 条才标为截断，可跨标签探测多出的匹配', () => {
  assert.equal(MAX_SEARCH_RESULTS, 2000);
  add('a', 'hit\n'.repeat(MAX_SEARCH_RESULTS) + 'other');
  assert.equal(searchOpenTabs(current().tabs, 'hit', true).truncated, false);
  add('b', 'hit');
  const page = searchOpenTabs(current().tabs, 'hit', true);
  assert.equal(page.truncated, true);
  assert.equal(page.results.length, MAX_SEARCH_RESULTS);
  assert.equal(page.results.at(-1).line_number, MAX_SEARCH_RESULTS);
});

test('命令面板预览按规范化路径去重，并标明文件数或行数限额', () => {
  const page = { results: [hit('C:\\src\\a.kt'), hit('c:/src/a.kt')], truncated: false };
  assert.equal(previewFiles(page).files.length, 1);
  assert.equal(previewFiles(page).limited, false);
  assert.equal(previewFiles({ ...page, truncated: true }).limited, true);
  for (let i = 0; i < 6; i++) page.results.push(hit('/project/' + i + '.swift'));
  assert.equal(previewFiles(page).files.length, 6);
  assert.equal(previewFiles(page).limited, true);
});

test('新搜索、关闭弹窗或切换范围后，旧搜索晚到的结果和错误均被丢弃', async () => {
  const delivered = [];
  const receive = (value) => delivered.push(value);
  const cancelled = scheduleSearch(0, () => 'not started', receive, receive);
  cancelled();
  for (const fail of [true, false]) {
    let finish;
    let cancel;
    await new Promise((started) => {
      cancel = scheduleSearch(0, () => new Promise((resolve, reject) => {
        finish = fail ? reject : resolve;
        started();
      }), receive, receive);
    });
    cancel();
    finish('stale result');
  }
  await new Promise((done) => {
    scheduleSearch(0, () => 'current', (page) => { receive(page); done(); }, receive);
  });
  assert.deepEqual(delivered, ['current']);
});
