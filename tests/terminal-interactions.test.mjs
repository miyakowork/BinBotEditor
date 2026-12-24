import assert from 'node:assert/strict';
import test from 'node:test';
import xterm from '@xterm/xterm';
import unicode from '@xterm/addon-unicode11';
import { installCommands, metadata, elapsed } from '../src/terminal/commands.ts';
import { linkProvider, targets, webTarget } from '../src/terminal/links.ts';
import { terminalKeyAction } from '../src/terminal/keyboard.ts';

const osc = text => '\x1b]633;' + text + '\x07';
const prompt = (path = '/项目') => osc('P;Cwd=' + path) + osc('P;Branch=main*') + osc('A') +
  'project\r\n❯ ' + osc('B');
const run = (command, output, path) => command + '\r\n' + osc('C') + output + '\r\n' + osc('D;1;2370') + prompt(path);

function session(t, cols = 38) {
  const term = new xterm.Terminal({ allowProposedApi: true, cols, rows: 8, scrollback: 5000 });
  term.loadAddon(new unicode.Unicode11Addon());
  term.unicode.activeVersion = '11';
  const state = { entries: [], info: {} };
  const commands = installCommands(term, null, (info, entries) => Object.assign(state, { info, entries }));
  const write = text => new Promise(resolve => term.write(text, resolve));
  t.after(() => { commands.dispose(); term.dispose(); });
  return { term, state, commands, write };
}

test('命令区块跟随真实 xterm 缓冲区，分片 OSC、重绘、软换行和目录变化互不混淆', async t => {
  const { commands, state, term, write } = session(t, 22);
  const command = 'echo 中文🦌12345678901234567890';
  const line = '构建失败🦌 src/App.tsx:12:3';
  const stream = prompt() + osc('B') + run(command, '\x1b[31m' + line + '\x1b[m\r\nsecond line', '/new');
  for (let i = 0; i < stream.length; i += 11) await write(stream.slice(i, i + 11));
  assert.equal(state.entries.length, 1);
  assert.equal(state.entries[0].command, command);
  assert.equal(commands.read(state.entries[0]), line + '\nsecond line');
  assert.equal(commands.cwdAt(state.entries[0].output.marker.line), '/项目');
  assert.equal(state.info.cwd, '/new');
  assert.equal(state.info.branch, 'main*');
  assert.equal(state.info.result.code, 1);
  assert.equal(elapsed(state.info.result.ms), '2.37 s');
  assert.equal(commands.atEmptyPrompt(), true);
  await write('未发送');
  assert.equal(commands.atEmptyPrompt(), false);
  assert.equal(term.buffer.normal.getLine(state.entries[0].output.marker.line).getCell(0).isFgDefault(), false);
});

test('为每个会话独立保存滚动标记，清屏不关进程，后续首条命令仍能提取', async t => {
  const a = session(t), b = session(t);
  await Promise.all([a.write(prompt() + run('ls', 'file A')), b.write(prompt() + run('pwd', 'folder B'))]);
  const old = a.state.entries[0];
  a.commands.clear();
  assert.equal(a.state.entries.length, 0);
  assert.equal(old.input.marker.isDisposed, true);
  assert.equal(a.commands.atEmptyPrompt(), true);
  assert.equal(b.commands.read(b.state.entries[0]), 'folder B');
  await a.write(run('pwd', 'path'));
  assert.equal(a.state.entries[0].command, 'pwd');
  assert.equal(a.commands.read(a.state.entries[0]), 'path');
});

test('丢弃不可信或畸形控制序列，备用屏幕不生成命令，滚动历史有界', async t => {
  const { term, state, write, commands } = session(t);
  for (const text of ['B;ignored', 'D;1;NaN', 'D;0;-1', 'P;Cwd=//server/share', 'P;Cwd=relative', 'P;Branch=a\u202e', 'P;Cwd=/tmp\nx', 'P;Cwd=/' + 'x'.repeat(4200)]) {
    assert.equal(metadata(text), undefined);
  }
  await write(prompt() + '\x1b[?1049h' + run('fake', 'fake') + '\x1b[?1049l');
  assert.equal(state.entries.length, 0);
  await write(Array.from({ length: 108 }, (_, i) => run('echo ' + i, String(i))).join(''));
  assert.equal(state.entries.length, 100);
  assert.equal(state.entries[0].command, 'echo 107');
  assert.equal(commands.read(state.entries[99]), '8');
  assert.ok(term.markers.length <= 301);
  commands.dispose();
  assert.equal(term.markers.length, 0);
});

test('链接定位支持行列、Windows 和 HTTP，排除伪协议、端口及凭据', () => {
  const links = line => targets(line, '/cwd').map(match => match.target);
  assert.deepEqual(links('src/App.tsx:2:5: error at (/Users/张三/a.py:8)'), [
    {path: '/cwd/src/App.tsx', line: 2, column: 5}, {path: '/Users/张三/a.py', line: 8, column: 1},
  ]);
  assert.deepEqual(links('C:\\Code\\a.ts(19,4): warning'), [{path: 'C:\\Code\\a.ts', line: 19, column: 4}]);
  assert.deepEqual(links('http://localhost:5173/index?a=1&b=2, HTTP/1.1 404 127.0.0.1:999'),
    [{url: 'http://localhost:5173/index?a=1&b=2'}]);
  for (const value of ['file:///tmp/a.js', 'javascript:bad', 'http://x\n', 'https://name@host/path', 'https://']) {
    assert.equal(webTarget(value), undefined);
  }
});

test('中英文与 Emoji 混排、折行链接仍按显示列命中', async t => {
  const { term, write } = session(t, 15);
  await write('中文🦌 src/test.ts:9:2');
  let current;
  const provider = linkProvider(term.buffer.normal, () => '/root', (_, target) => { current = target; });
  provider.provideLinks(2, links => {
    assert.equal(links.length, 1);
    assert.deepEqual(links[0].range.start, {x: 8, y: 1});
    assert.deepEqual(links[0].range.end, {x: 7, y: 2});
    links[0].activate({});
  });
  assert.deepEqual(current, {path: '/root/src/test.ts', line: 9, column: 2});
});

test('终端查找支持 macOS 和自定义键，不抢占 Ctrl+F、全局查找及输入法', () => {
  const key = (options, mac = false) => terminalKeyAction({
    key: 'f', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...options,
  }, mac, false, {'terminal-find':'Ctrl+Alt+F'});
  assert.equal(key({metaKey:true}, true), 'find');
  assert.equal(key({ctrlKey:true,altKey:true}), 'find');
  assert.equal(key({ctrlKey:true}), 'terminal');
  assert.equal(key({metaKey:true,shiftKey:true}, true), 'terminal');
  assert.equal(key({metaKey:true,isComposing:true}, true), 'terminal');
});
