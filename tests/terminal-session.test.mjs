import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import { connectTerminal } from '../src/terminal/session.ts';
import { terminalKeyAction } from '../src/terminal/keyboard.ts';

const tick = () => new Promise((resolve) => setImmediate(resolve));
const calls = [];
let states;
let streams;
let respond;

test.beforeEach(() => {
  globalThis.window = { crypto: globalThis.crypto };
  calls.length = 0;
  states = [];
  streams = [];
  respond = async (cmd) => cmd === 'terminal_open' ? 'pty-' + streams.length : undefined;
  mockIPC((cmd, args) => {
    calls.push([cmd, args]);
    if (cmd === 'terminal_open') streams.push(args.stream);
    return respond(cmd, args);
  });
});
test.afterEach(() => {
  clearMocks();
  delete globalThis.window;
});

function open(options = {}) {
  return connectTerminal({
    cwd: '/temporary', cols: 90, rows: 28,
    render: (_, parsed) => parsed(),
    onShell: () => {},
    onState: (state) => states.push(state),
    ...options,
  });
}
const matching = (cmd) => calls.filter(([name]) => name === cmd).map(([, args]) => args);

test('各会话独立选择启动环境，Shell 名称只用于展示，关闭后忽略迟到的名称', async () => {
  const names = [];
  const first = open({ onShell: name => names.push(['first', name]) });
  streams[0].onmessage({ type: 'shell', name: 'fish' });
  assert.deepEqual(states, []);
  await tick();
  const split = open({ isolated: true, onShell: name => names.push(['split', name]) });
  await tick();
  streams[1].onmessage({ type: 'shell', name: 'zsh' });
  assert.deepEqual(matching('terminal_open').map(o => o.isolated), [false, true]);
  assert.deepEqual(states, [{ status: 'running' }, { status: 'running' }]);
  assert.equal(matching('terminal_ack').length, 0);
  assert.equal(matching('terminal_close').length, 0);
  first.dispose();
  streams[0].onmessage({ type: 'shell', name: 'stale' });
  assert.deepEqual(names, [['first', 'fish'], ['split', 'zsh']]);
  split.dispose();
});

test('终端分配独立的目录、尺寸和输出流，在各自解析完数据后确认', async () => {
  const frames = [];
  const a = open({ render: (data, done) => frames.push({ data, done }) });
  const b = open({ cwd: null });
  streams[0].onmessage({ type: 'data', data: '你好🦌' });
  streams[1].onmessage({ type: 'data', data: 'B' });
  assert.equal(matching('terminal_ack').length, 0);
  await tick();
  assert.deepEqual(matching('terminal_open').map(({ cwd, cols, rows }) => [cwd, cols, rows]), [
    ['/temporary', 90, 28], [null, 90, 28],
  ]);
  assert.deepEqual(matching('terminal_ack'), [{ id: 'pty-2' }]);
  assert.equal(frames[0].data, '你好🦌');
  frames[0].done();
  assert.deepEqual(matching('terminal_ack'), [{ id: 'pty-2' }, { id: 'pty-1' }]);
  a.dispose();
  b.write('B');
  b.resize({ cols: 100, rows: 30 });
  await tick();
  assert.deepEqual(matching('terminal_resize'), [{ id: 'pty-2', cols: 100, rows: 30 }]);
  assert.deepEqual(matching('terminal_write'), [{ id: 'pty-2', data: 'B', binary: false }]);
  assert.deepEqual(matching('terminal_close'), [{ id: 'pty-1' }]);
  b.dispose();
});

test('启动期间排队的粘贴不切断代理对，阻塞输入时仍可确认输出和调整尺寸', async () => {
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  respond = (cmd) => {
    if (cmd === 'terminal_open') return 'shell';
    if (cmd === 'terminal_write' && matching(cmd).length === 1) return blocked;
  };
  const session = open();
  const paste = '中'.repeat(16383) + '🦌'.repeat(9000) + '\r\n';
  session.write(paste);
  session.write('\x03');
  session.write('\xff', true);
  await tick();
  session.resize({ cols: 96, rows: 24 });
  streams[0].onmessage({ type: 'data', data: 'prompt' });
  await tick();
  assert.equal(matching('terminal_write').length, 1);
  assert.equal(matching('terminal_resize').length, 1);
  assert.equal(matching('terminal_ack').length, 1);
  release();
  await tick();
  const writes = matching('terminal_write');
  const text = writes.slice(0, -2).map(({ data }) => Buffer.from(data));
  assert.ok(text.length > 1 && text.every((chunk) => chunk.length <= 65536));
  assert.equal(Buffer.concat(text).toString(), paste);
  assert.deepEqual(writes.slice(-2), [
    { id: 'shell', data: '\x03', binary: false },
    { id: 'shell', data: '\xff', binary: true },
  ]);
  session.dispose();
});

test('打开过程中卸载会回收迟到的会话，不执行输入、尺寸和过期回调', async () => {
  const session = open();
  session.write('do not send');
  session.resize({ cols: 80, rows: 22 });
  session.dispose();
  session.dispose();
  streams[0].onmessage({ type: 'data', data: 'stale' });
  await tick();
  assert.deepEqual(states, []);
  assert.deepEqual(calls.map(([name]) => name), ['terminal_open', 'terminal_close']);
  assert.deepEqual(matching('terminal_close'), [{ id: 'pty-1' }]);
});

test('进程自然退出保留退出码并终止输入，迟到的输出确认不会复活会话', async () => {
  let parsed;
  const session = open({ render: (_, done) => { parsed = done; } });
  await tick();
  streams[0].onmessage({ type: 'data', data: 'exit' });
  streams[0].onmessage({ type: 'exit', code: 7 });
  parsed();
  streams[0].onmessage({ type: 'error', message: 'late error' });
  session.write('after exit');
  session.dispose();
  await tick();
  assert.deepEqual(states, [{ status: 'running' }, { status: 'exited', code: 7 }]);
  assert.equal(calls.length, 1);
});

test('启动失败可重试，已连接的会话遇到写入错误只回收一次', async () => {
  respond = async () => { throw '无法打开终端'; };
  const failed = open();
  await tick();
  failed.dispose();
  respond = async (cmd) => {
    if (cmd === 'terminal_open') return 'new';
    if (cmd === 'terminal_write') throw '无法写入';
  };
  const retried = open();
  retried.write('1');
  retried.write('2');
  await tick();
  retried.dispose();
  assert.deepEqual(states, [
    { status: 'error', message: '无法打开终端' },
    { status: 'running' },
    { status: 'error', message: '无法写入' },
  ]);
  assert.equal(matching('terminal_write').length, 1);
  assert.deepEqual(matching('terminal_close'), [{ id: 'new' }]);
});

test('前端快捷键允许本机复制粘贴、保留终端控制字符、输入法和应用标签导航', () => {
  const ctrl = { ctrlKey: true };
  const cmd = { metaKey: true };
  const shiftCtrl = { ctrlKey: true, shiftKey: true };
  const shortcuts = { 'next-tab': 'Ctrl+Tab', 'prev-tab': 'Ctrl+Shift+Tab' };
  const action = (key, modifiers, mac = false, selected = false) => terminalKeyAction({
    key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers,
  }, mac, selected, shortcuts);
  assert.equal(action('c', ctrl), 'terminal');
  assert.equal(action('c', ctrl, false, true), 'native');
  assert.equal(action('c', ctrl, true, true), 'terminal');
  assert.equal(action('C', shiftCtrl), 'copy');
  assert.equal(action('v', ctrl), 'native');
  assert.equal(action('V', shiftCtrl), 'native');
  assert.equal(action('v', cmd, true), 'native');
  assert.equal(action('c', cmd, true), 'native');
  assert.equal(action('v', ctrl, true), 'terminal');
  assert.equal(action('k', ctrl), 'terminal');
  assert.equal(action('Tab', ctrl), 'native');
  assert.equal(action('Tab', shiftCtrl), 'native');
  assert.equal(action('Tab', {}), 'terminal');
  assert.equal(action('c', { ...ctrl, isComposing: true }, false, true), 'terminal');
});
