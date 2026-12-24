import assert from 'node:assert/strict';
import test from 'node:test';
import xterm from '@xterm/xterm';
import {
  DEFAULT_TERMINAL_PREFERENCES as defaults, MAX_KEYWORDS, normalizeTerminalPreferences,
  saveTerminalPreferences, terminalFontFamily, terminalTheme, useTerminalPreferences,
} from '../src/terminal/appearance.ts';
import { createLogMatcher, installHighlights } from '../src/terminal/highlights.ts';

const rule = { keyword: 'API', color: '#8245f0', wholeWord: true, caseSensitive: true };

test('两个主题各有独立的 16 个 ANSI 色位，光标和选区跟随主题', () => {
  const slots = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
  const names = [...slots, ...slots.map(s => 'bright' + s[0].toUpperCase() + s.slice(1))];
  for (const mode of ['dark', 'light']) {
    const theme = terminalTheme(mode);
    assert.equal(new Set(names.map(key => theme[key])).size, 16);
    for (const name of names) assert.match(theme[name], /^#[0-9a-f]{6}$/i);
    assert.notEqual(theme.cursor, theme.background);
    assert.ok(theme.selectionBackground);
  }
  assert.notEqual(terminalTheme('dark').green, terminalTheme('light').green);
});

test('终端偏好清理非法值，不保存历史、终端内容或未知设置', t => {
  assert.equal(defaults.isolated, false);
  assert.equal(normalizeTerminalPreferences({ fontSize: 16 }).isolated, false);
  assert.equal(normalizeTerminalPreferences({ isolated: 'true' }).isolated, false);
  assert.deepEqual(normalizeTerminalPreferences({
    cursorStyle: 'bad', fontSize: NaN, lineHeight: 42, fontFamily: 'X; } html {display:none',
    rules: [null, {}, { ...rule, keyword: '\t' }, { ...rule, color: 'red' }],
  }), defaults);
  assert.equal(terminalFontFamily('等宽 1'), '"等宽 1", monospace');
  assert.equal(terminalFontFamily('abc";color:red}'), null);
  assert.equal(normalizeTerminalPreferences({ rules: Array(1000).fill(rule) }).rules.length, MAX_KEYWORDS);
  const saved = [];
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem(key, value) { saved.push([key, JSON.parse(value)]); },
  } });
  t.after(() => {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else delete globalThis.localStorage;
    useTerminalPreferences.setState(defaults, true);
  });
  const clean = { ...defaults, isolated: true, fontFamily: terminalFontFamily('Menlo'), fontSize: 20,
    lineHeight: 1.45, cursorBlink: false, cursorStyle: 'block', rules: [rule] };
  saveTerminalPreferences({ ...clean, transcript: 'secret input', rules: [{ ...rule, command: 'cmd' }] });
  assert.deepEqual(saved, [['binbot-terminal-preferences', clean]]);
  assert.deepEqual(useTerminalPreferences.getState(), clean);
});

test('日志高亮区分等级、时间、地址和 HTTP 错误，忽略无错误、路径、输入命令和普通数字', () => {
  const match = createLogMatcher('dark', defaults);
  const tokens = line => match(line).map(({ start, end }) => line.slice(start, end));
  assert.deepEqual(tokens('2026-12-24T12:13:00.123Z [WARN] HTTP/2 404 192.168.0.15:80'),
    ['2026-12-24T12:13:00.123Z', 'WARN', '404', '192.168.0.15']);
  assert.deepEqual(tokens('Mar 18 13:42:00 ERROR status=503'), ['13:42:00', 'ERROR', '503']);
  assert.deepEqual(tokens('src/app.ts:1:2: error TS123'), ['src/app.ts:1:2', 'error']);
  assert.deepEqual(tokens('结果：失败、警告、成功'), ['失败', '警告', '成功']);
  for (const line of ['0 errors, 0 warnings', '无错误', 'zero failures', '0 failed', 'No ERROR',
    'exit 0', 'HTTP/1.1 200', '999.0.1.2', '404 files', 'error.log', 'ERROR.txt', 'warn.log',
    'echo "ERROR"', '❯ npm FAIL', 'PS C:\\a> Write-Host ERROR']) assert.deepEqual(tokens(line), [], line);
  assert.equal(match('FATAL')[0].color, terminalTheme('dark').red);
  assert.equal(match('PASS')[0].color, terminalTheme('dark').green);
});

test('链接路径和行号使用同一颜色，优先保留自定义规则，不将路径内的错误单词误标成红色', () => {
  const palette = terminalTheme('light');
  const match = createLogMatcher('light', { ...defaults, rules: [{ ...rule, keyword: 'API' }] });
  const line = '文件 src/error.log:12:3 与 https://localhost:8080/WARN 见 C:\\app\\API.ts:8';
  const hits = match(line).map(m => [line.slice(m.start, m.end), m.color]);
  assert.deepEqual(hits, [
    ['src/error.log:12:3', palette.blue], ['https://localhost:8080/WARN', palette.cyan], ['API', rule.color],
  ]);
  assert.equal(match('foo/error.log')[0].color, palette.blue);
  assert.deepEqual(match('https://user:secret@example.com'), []);
});

test('自定义匹配按字面量、优先级、大小写和 Unicode 全词处理，内置高亮可独立关闭', () => {
  const match = createLogMatcher('light', { ...defaults, highlightLogs: false,
    rules: [rule, { ...rule, keyword: 'a.b*(x)', wholeWord: false, caseSensitive: false }] });
  const line = 'A.b*(X) API APIS api 中文API 𠀀API API2 WARN';
  assert.deepEqual(match(line).map(m => line.slice(m.start, m.end)), ['A.b*(X)', 'API']);
  const custom = createLogMatcher('dark', { ...defaults, rules: [{ ...rule, keyword: 'FAIL' }] });
  assert.deepEqual(custom('FAIL: test'), [{ start: 0, end: 4, color: rule.color }]);
});

function openTerminal(t, options = {}) {
  const terminal = new xterm.Terminal({ allowProposedApi: true, cols: 24, rows: 10, ...options });
  const records = [];
  const register = terminal.registerDecoration.bind(terminal);
  terminal.registerDecoration = opts => {
    const decoration = register(opts);
    records.push({ decoration, opts });
    return decoration;
  };
  let frame;
  globalThis.requestAnimationFrame = callback => { frame = callback; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = undefined; };
  const flush = () => {
    const task = frame;
    frame = undefined;
    task?.();
  };
  const highlights = installHighlights(terminal, 'dark', defaults);
  t.after(() => {
    highlights.dispose();
    terminal.dispose();
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const visible = () => records.filter(r => !r.decoration.isDisposed)
    .map(({ opts: { marker, x, width } }) => [marker.line, x, width]);
  const write = async data => {
    await new Promise(done => terminal.write(data, done));
    flush();
  };
  return { terminal, highlights, records, visible, write, flush };
}

test('真实 xterm 分块输入解析后高亮，保留 ANSI、中文宽字符、组合字符及原始缓冲区', async t => {
  const { terminal, records, visible, write } = openTerminal(t);
  const text = '中e\u0301𠀀 ERROR: 失败';
  await write(text.slice(0, 8));
  await write(text.slice(8));
  assert.deepEqual(visible(), [], '尚在编辑的行不可修饰');
  await write('\r\n\x1b[31');
  await write('mFAILED\x1b[0m\r\n❯ echo ERROR\r\n');
  assert.deepEqual(visible(), [[0, 6, 5], [0, 13, 4]]);
  assert.equal(terminal.buffer.active.getLine(0).translateToString(true), text);
  assert.equal(terminal.buffer.active.getLine(1).getCell(0).getFgColor(), 1);
  assert.ok(records.every(r => r.opts.layer === 'bottom'));
  await write('WARN\r\x1b[Kdone\r\n');
  assert.equal(records.length, 2, '无重复注册');
});

test('真实 xterm 软折行、重排、全屏程序、滚动、清屏和卸载时释放装饰', async t => {
  const { terminal, visible, write, flush, highlights } = openTerminal(t, { rows: 4 });
  await write(' '.repeat(21) + '[ERROR] continuation\r\n');
  assert.deepEqual(visible(), [[0, 22, 2], [1, 0, 3]]);
  terminal.resize(60, 4);
  flush();
  assert.deepEqual(visible(), [[0, 22, 5]]);
  await write('\x1b[?1049hWARN\r\n');
  assert.deepEqual(visible(), []);
  await write('\x1b[?1049l');
  assert.deepEqual(visible(), [[0, 22, 5]]);
  await write('test\r\n'.repeat(8));
  assert.deepEqual(visible(), []);
  terminal.scrollToTop();
  flush();
  assert.deepEqual(visible(), [[0, 22, 5]]);
  terminal.clear();
  flush();
  assert.deepEqual(visible(), []);
  await write('WARN\r\n');
  const own = terminal.registerMarker();
  highlights.dispose();
  assert.deepEqual(visible(), []);
  assert.deepEqual(terminal.markers, [own], '保留其他功能的 marker');
});

test('长行输入阶段不标色，大量新输出、回滚裁剪和清理不会留下标记', async t => {
  const { terminal, visible, write, highlights } = openTerminal(t, { rows: 36, cols: 96, scrollback: 60 });
  await write('ERROR ' + 'x'.repeat(200));
  assert.deepEqual(visible(), []);
  await write('\r\n');
  assert.equal(visible().length, 1);
  for (let i = 0; i < 5; i++) {
    await write(('WARN '.repeat(12) + '\r\n').repeat(50));
    const { baseY, cursorY } = terminal.buffer.active;
    assert.ok(visible().some(([row]) => row === baseY + cursorY - 1));
    assert.ok(visible().length <= 256);
    assert.ok(terminal.markers.length <= terminal.rows);
  }
  highlights.dispose();
  assert.deepEqual(visible(), []);
  assert.equal(terminal.markers.length, 0);
});
