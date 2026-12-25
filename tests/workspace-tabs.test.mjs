import assert from 'node:assert/strict';
import test from 'node:test';
import { saveSession, useEditorStore } from '../src/store/editorStore.ts';
import { useSettingsStore } from '../src/store/settingsStore.ts';
import { searchOpenTabs } from '../src/utils/globalSearch.ts';
import { hasLiveShell, hasUnreviewedShell, isFileTab, toolNames } from '../src/utils/workspaceTabs.ts';
import { createDocumentSaver } from '../src/utils/documentSave.ts';
import { defaultShortcuts, syncMenuShortcuts } from '../src/utils/shortcuts.ts';
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';

const state = useEditorStore.getState;
const active = () => state().tabs.find(tab => tab.id === state().activeTabId);
function open(target = 'launcher') {
  state().openWorkspaceTab(target);
  return active().id;
}
let session;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  setItem(key, text) { if (key === 'editorSession') session = JSON.parse(text); },
} });

test.beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  session = undefined;
});

test('新标签只在选择后变为文件，并保留位置与 ID，迟到的第二次选择无效', () => {
  const launcher = open();
  const other = open('diff');
  state().startTextTab(launcher, 'stale');
  state().openWorkspaceTab('terminal', launcher);
  assert.equal(active().id, other);
  assert.equal(state().tabs[0].kind, 'launcher');
  state().setActiveTab(launcher);
  state().startTextTab(launcher);
  state().startTextTab(launcher, 'duplicate');
  state().openWorkspaceTab('url', launcher);
  assert.deepEqual(state().tabs.map(t => t.id), [launcher, other]);
  assert.equal(state().getActiveTab().language, 'plaintext');
  assert.equal(active().isDirty, false);
  assert.equal(active().content, '');
  assert.match(active().name, /^未命名\d{14}$/);
  state().closeTab(launcher);
  state().openWorkspaceTab('terminal', launcher);
  assert.equal(active().id, other);
  assert.equal(state().tabs.length, 1);
});

test('直接输入与纯文本粘贴保留中文、表情、换行和光标，首次保存前为未保存状态', () => {
  for (const paste of [false, true]) {
    const id = open();
    const text = '中文\r\n第二行\n🚀';
    state().startTextTab(id, text, paste);
    const file = state().getActiveTab();
    assert.equal(file.content, text);
    assert.equal(file.language, 'plaintext');
    assert.equal(file.isDirty, true);
    assert.equal(file.cursorLine, 3);
    assert.equal(file.cursorCol, 3);
    assert.equal(session.tabs.at(-1).content, text);
  }
});

test('新建页粘贴 JSON 按当前缩进格式化，光标和草稿从左上角开始，首次保存不丢数字精度或重复键', async () => {
  const id = open();
  const raw = '{"id":9007199254740993,"id":1.2300e+03,"nested":"{\\"ok\\":true}","items":[1,2]}';
  const expected = [
    '{', '    "id": 9007199254740993,', '    "id": 1.2300e+03,',
    '    "nested": "{\\"ok\\":true}",', '    "items": [', '        1,', '        2', '    ]', '}', '',
  ].join('\n');
  state().startTextTab(id, raw, true);
  const file = active();
  assert.equal(file.id, id);
  assert.equal(file.language, 'json');
  assert.match(file.name, /\.json$/);
  assert.equal(file.isDirty, true);
  assert.equal(file.path, null);
  for (const tab of [file, session.tabs[0]]) {
    assert.equal(tab.content, expected);
    assert.deepEqual([tab.cursorLine, tab.cursorCol], [1, 1]);
  }
  const writes = [];
  const docs = createDocumentSaver({ createFile: async (...args) => writes.push(args) });
  await docs.save(file, { kind: 'create', path: '/qa/formatted.json' });
  assert.deepEqual(writes, [['/qa/formatted.json', expected]]);
  assert.equal(active().isDirty, false);
});

test('带 BOM 的长 JSON 数组使用修改后的缩进，重新激活时保留用户后续移动的光标', () => {
  const previous = useSettingsStore.getState().settings;
  try {
    useSettingsStore.setState({ settings: { ...previous, tabSize: 2 } });
    const id = open();
    const long = 'x'.repeat(4096);
    state().startTextTab(id, '\uFEFF  ["' + long + '",false]\r\n', true);
    assert.deepEqual([active().cursorLine, active().cursorCol], [1, 1]);
    assert.equal(active().content, '[\n  "' + long + '",\n  false\n]\n');
    state().updateCursor(id, 2, 8);
    open('terminal');
    state().setActiveTab(id);
    assert.deepEqual([active().cursorLine, active().cursorCol], [2, 8]);
  } finally {
    useSettingsStore.setState({ settings: previous });
  }
});

test('直接输入、残缺 JSON 和 JSON 标量保持原文与原有光标行为', () => {
  for (const [text, paste] of [['{"a":1}', false], ['{"a":', true], ['[1,,2]', true], ['123', true]]) {
    state().startTextTab(open(), text, paste);
    assert.notEqual(active().language, 'json');
    assert.equal(active().content, text);
    assert.deepEqual([active().cursorLine, active().cursorCol], [1, text.length + 1]);
  }
});

test('粘贴 JSONC 识别语言且不改动原文，仍可安全首次保存', async () => {
  const id = open();
  const text = '{\n // 备注\n "id": 9007199254740993,\n}';
  state().startTextTab(id, text, true);
  assert.equal(active().language, 'json');
  assert.match(active().name, /\.json$/);
  const writes = [];
  const docs = createDocumentSaver({ createFile: async (...args) => writes.push(args) });
  await docs.save(active(), { kind: 'create', path: '/qa/example.json' });
  assert.deepEqual(writes, [['/qa/example.json', text]]);
  assert.equal(active().isDirty, false);
  assert.equal(active().diskContent, text);
  assert.equal('content' in session.tabs[0], false);
});

test('终端绑定创建时的项目，每个标签有独立状态，启动和运行阶段均需要关闭确认', () => {
  state().openFolder('/one', []);
  const a = open();
  state().openWorkspaceTab('terminal', a);
  assert.equal(active().directory, '/one');
  assert.equal(hasLiveShell(active()), true);
  state().openFolder('/two', []);
  const b = open('terminal');
  state().setTerminalStatus(a, 'running');
  state().setTerminalStatus(b, 'exited');
  assert.equal(hasLiveShell(active()), false);
  assert.equal(active().directory, '/two');
  assert.notEqual(state().tabs[0].name, active().name);
  state().setTerminalStatus(b, 'starting');
  assert.equal(hasLiveShell(active()), true);
  state().setTerminalStatus(b, 'error');
  assert.equal(hasLiveShell(active()), false);
  state().closeTab(b);
  state().setTerminalStatus(b, 'running');
  assert.equal(active().id, a);
  assert.equal(active().directory, '/one');
  assert.equal(hasLiveShell(active()), true);
  assert.equal(state().getActiveTab(), undefined);
});

test('终端按所选分屏的实际 Shell 更新默认名称，重命名或关闭后不再改动', () => {
  const id = open('terminal');
  const number = active().autoNumber;
  assert.match(active().name, /^终端 · \d+$/);
  state().setTerminalShell(id, 'pwsh');
  assert.equal(active().name, `pwsh · ${number}`);
  state().setTerminalShell(id, 'PowerShell');
  assert.equal(active().name, `PowerShell · ${number}`);
  state().renameTerminalTab(id, 'zsh · 2');
  state().setTerminalShell(id, 'bash');
  assert.equal(active().name, 'zsh · 2');
  state().closeTab(id);
  const before = state().tabs;
  state().setTerminalShell(id, 'fish');
  assert.equal(state().tabs, before);
});

test('终端名称仅改当前会话的目标标签，保留目录和进程，不写文件会话', () => {
  state().openFolder('/project', []);
  const id = open('terminal');
  state().setTerminalStatus(id, 'running');
  const before = active();
  const other = open('terminal');
  const tool = open('diff');
  const file = open();
  state().startTextTab(file, '保持文档内容');
  const unchanged = state().tabs.slice(1);
  const diskState = session;
  state().renameTerminalTab(id, ' 项目 / 测试 🧪 ');
  assert.deepEqual(state().tabs[0], { ...before, name: '项目 / 测试 🧪', autoNumber: undefined });
  assert.equal(session, diskState);
  assert.equal(active().id, file);
  state().renameTerminalTab(id, '   ');
  state().renameTerminalTab(file, '改名');
  state().renameTerminalTab(tool, '改名');
  assert.equal(state().tabs[0].name, '项目 / 测试 🧪');
  assert.deepEqual(state().tabs.slice(1), unchanged);
  state().setTerminalStatus(id, 'exited');
  assert.equal(state().tabs[0].name, '项目 / 测试 🧪');
  state().closeTab(other);
  const remaining = state().tabs;
  state().renameTerminalTab(other, '已关闭');
  assert.equal(state().tabs, remaining);
  saveSession(state());
  assert.equal(session.tabs.length, 1);
  assert.equal(session.tabs[0].content, '保持文档内容');
});

test('从新建页原地打开终端或直接新建终端都收起侧栏，切回文件恢复原偏好', () => {
  state().openFolder('/project', [{ path: '/project/main.ts', name: 'main.ts', is_dir: false }]);
  const file = open();
  state().startTextTab(file);
  const launcher = open();
  state().openWorkspaceTab('terminal', launcher);
  assert.equal(active().id, launcher);
  assert.equal(state().terminalSidebarVisible, false);
  state().toggleSidebar();
  assert.equal(state().terminalSidebarVisible, true);
  assert.equal(state().sidebarVisible, true);

  const second = open('terminal');
  assert.equal(state().terminalSidebarVisible, false);
  state().toggleSidebar();
  state().closeTab(second);
  assert.equal(active().id, launcher);
  assert.equal(state().terminalSidebarVisible, false);
  state().setActiveTab(file);
  assert.equal(state().sidebarVisible, true);

  state().toggleSidebar();
  state().setActiveTab(launcher);
  assert.equal(state().terminalSidebarVisible, false);
  state().toggleSidebar();
  assert.equal(state().terminalSidebarVisible, true);
  state().closeTab(launcher);
  assert.equal(active().id, file);
  assert.equal(state().sidebarVisible, false);
});

test('终端临时展开仅在离开后重置，后台关闭、刷新、重复选中和进程变化不干扰', () => {
  const other = open('json');
  const terminal = open('terminal');
  state().restoreFolder('/project', []);
  assert.equal(state().terminalSidebarVisible, false);
  state().openFolder('/project', []);
  assert.equal(state().terminalSidebarVisible, true);
  state().toggleSidebar();
  assert.equal(state().terminalSidebarVisible, false);
  state().toggleSidebar();
  state().setActiveTab(terminal);
  state().setTerminalStatus(terminal, 'running');
  state().refreshFolderTree([]);
  state().closeTab(other);
  assert.equal(state().terminalSidebarVisible, true);
  const tool = open('diff');
  assert.equal(state().sidebarVisible, true);
  state().setActiveTab(terminal);
  assert.equal(state().terminalSidebarVisible, false);
  state().toggleSidebar();
  state().setActiveTab(tool);
  state().closeTab(tool);
  assert.equal(active().id, terminal);
  assert.equal(state().terminalSidebarVisible, false);
});

test('工具、终端和启动页不响应文件修改、重命名、保存结果与丢失事件，不能进入会话或搜索', () => {
  assert.equal(Object.keys(toolNames).length, 8);
  for (const type of ['launcher', 'terminal', ...Object.keys(toolNames)]) {
    const id = open(type);
    const before = active();
    state().updateContent(id, 'tool-input');
    state().markSaved(id, 'tool-input', '/qa/secret');
    state().setSaveError(id, 'error');
    state().setLanguage(id, 'json');
    state().renameUnsavedTab(id, 'draft');
    state().updateCursor(id, 77, 77);
    state().setMissingFiles([{ id, isMissing: true }]);
    assert.equal(active(), before);
    assert.equal(isFileTab(active()), false);
    assert.equal(state().getActiveTab(), undefined);
  }
  assert.equal(saveSession(state()), true);
  assert.deepEqual(session.tabs, []);
  assert.equal(session.activeTabIndex, -1);
  assert.deepEqual(searchOpenTabs(state().tabs, 'tool', false).results, []);
});

test('混合标签排序、切换与恢复索引仅计入文档，全局查找只命中文档', () => {
  open('terminal');
  const a = open();
  state().startTextTab(a, 'first contents');
  const tool = open('json');
  const b = open();
  state().startTextTab(b, 'second contents');
  assert.equal(session.activeTabIndex, 1);
  state().reorderTab(b, a, 'before');
  assert.equal(session.activeTabIndex, 0);
  assert.deepEqual(session.tabs.map(t => t.content), ['second contents','first contents']);
  assert.deepEqual(searchOpenTabs(state().tabs, 'contents', false).results.map(r => r.tabId), [b,a]);
  state().closeTab(b);
  assert.equal(active().id, a);
  state().setActiveTab(tool);
  assert.equal(session.activeTabIndex, 0);
  assert.equal(session.tabs.length, 1);
});

test('原生菜单区分新建标签、新建文件和终端，终端焦点只暂时让出控制键', async () => {
  const defaults = defaultShortcuts();
  assert.equal(defaults['new-tab'], 'CmdOrCtrl+T');
  assert.equal(defaults['new-file'], 'CmdOrCtrl+N');
  assert.equal(defaults['new-terminal'], 'CmdOrCtrl+Shift+T');
  const applied = [];
  globalThis.window = {};
  mockIPC((cmd, args) => { if (cmd === 'apply_shortcuts') applied.push(args.shortcuts); });
  try {
    await syncMenuShortcuts(defaults, true);
    await syncMenuShortcuts(defaults, false);
    assert.equal(applied[0]['close-tab'], '');
    assert.equal(applied[0]['save-file'], '');
    assert.equal(applied[0]['new-terminal'], 'CmdOrCtrl+Shift+T');
    assert.equal(applied[1]['close-tab'], 'CmdOrCtrl+W');
    assert.equal(applied[1]['save-file'], 'CmdOrCtrl+S');
  } finally {
    clearMocks();
    delete globalThis.window;
  }
});

test('离开草稿去终端前先暂存最后一次编辑，不保存终端', () => {
  const file = open();
  state().startTextTab(file, 'a');
  state().updateContent(file, 'a完整草稿');
  open('terminal');
  assert.deepEqual(session.tabs.map(t => t.content), ['a完整草稿']);
  assert.equal(session.activeTabIndex, 0);
});

test('批量关闭只确认已展示的会话，不能影响弹窗期间新增或重启的终端', () => {
  const a = open('terminal');
  const b = open('terminal');
  state().setTerminalStatus(b, 'exited');
  const reviewed = state().tabs;
  state().setTerminalStatus(a, 'running');
  assert.equal(hasUnreviewedShell(state().tabs, reviewed), false);
  state().setTerminalStatus(b, 'starting');
  assert.equal(hasUnreviewedShell(state().tabs, reviewed), true);
  state().closeTab(b);
  open('terminal');
  assert.equal(hasUnreviewedShell(state().tabs, reviewed), true);
});

test('工具列数由编辑区宽度统一控制，构建后的全局样式不能覆盖窄窗布局', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/components/NewTabPage.tsx', 'utf8');
  const css = readFileSync('src/components/NewTabPage.css', 'utf8');
  assert.doesNotMatch(source, /new-tab-tools[^"]*grid-cols-/);
  assert.match(css, /\.new-tab-tools \{\s+grid-template-columns: repeat\(2,/);
  assert.match(css, /@container \(max-width: 560px\)[\s\S]*?\.new-tab-tools \{ grid-template-columns: 1fr;/);
});
