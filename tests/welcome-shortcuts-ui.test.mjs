import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const welcomeSource = readFileSync(
  new URL('../src/components/WelcomeScreen.tsx', import.meta.url),
  'utf8',
);
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('welcome shortcuts store combinations as individual keys', () => {
  assert.match(welcomeSource, /const modKey = isMac \? '⌘' : 'Ctrl';/);
  assert.match(welcomeSource, /const shiftKey = isMac \? '⇧' : 'Shift';/);
  assert.match(welcomeSource, /const ctrlKey = isMac \? '⌃' : 'Ctrl';/);
  assert.match(welcomeSource, /const tabKey = isMac \? '⇥' : 'Tab';/);
  assert.match(welcomeSource, /keys: \[modKey, 'O'\]/);
  assert.match(welcomeSource, /keys: \[shiftKey, modKey, 'O'\]/);
  assert.match(welcomeSource, /keys: \[ctrlKey, tabKey\]/);
  assert.doesNotMatch(welcomeSource, /keys:\s*'⇧⌘ O'/);
});

test('welcome keycaps render as compact monospace keys', () => {
  assert.match(welcomeSource, /function ShortcutKeys\(\{ keys \}: \{ keys: readonly string\[\] \}\)/);
  assert.match(welcomeSource, /h-\[22px\] min-w-\[22px\]/);
  assert.match(welcomeSource, /<ShortcutKeys keys=\{action\.keys\} \/>/);
  assert.doesNotMatch(welcomeSource, /slots/);
});

test('available rows use existing App actions and unavailable rows are disabled', () => {
  assert.match(welcomeSource, /onClick: onOpenFile/);
  assert.match(welcomeSource, /onClick: onOpenFolder/);
  assert.match(welcomeSource, /onClick: onNewFile/);
  assert.match(welcomeSource, /onClick=\{action\.onClick\}/);
  assert.match(welcomeSource, /disabled=\{!action\.onClick\}/);
  assert.match(welcomeSource, /disabled:pointer-events-none/);
});

test('App passes the existing file handlers into the welcome screen', () => {
  assert.match(appSource, /<WelcomeScreen[\s\S]*?onOpenFile=\{handleOpenFile\}/);
  assert.match(appSource, /onOpenFolder=\{handleOpenFolder\}/);
  assert.match(appSource, /onNewFile=\{handleNewFile\}/);
});
