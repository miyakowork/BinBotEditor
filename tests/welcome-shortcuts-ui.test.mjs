import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const welcomeSource = readFileSync(
  new URL('../src/components/WelcomeScreen.tsx', import.meta.url),
  'utf8',
);
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('welcome shortcuts store combinations as individual keys', () => {
  assert.match(welcomeSource, /keys: \['⌘', 'O'\]/);
  assert.match(welcomeSource, /keys: \['⇧', '⌘', 'O'\]/);
  assert.match(welcomeSource, /keys: \['⌃', '⇥'\]/);
  assert.doesNotMatch(welcomeSource, /keys:\s*'⇧⌘ O'/);
});

test('shortcut rows reserve three equal-width key slots', () => {
  assert.match(welcomeSource, /function ShortcutKeys\(\{ keys, slots = keys\.length \}/);
  assert.match(welcomeSource, /Array\.from\(\{ length: slots - keys\.length \}/);
  assert.match(welcomeSource, /<ShortcutKeys keys=\{shortcut\.keys\} slots=\{3\}/);
  assert.match(welcomeSource, /h-6 w-6/);
});

test('available rows use existing App actions and unavailable rows are disabled', () => {
  assert.match(welcomeSource, /onClick: onOpenFile/);
  assert.match(welcomeSource, /onClick: onOpenFolder/);
  assert.match(welcomeSource, /onClick: onNewFile/);
  assert.match(welcomeSource, /onClick=\{shortcut\.onClick\}/);
  assert.match(welcomeSource, /disabled=\{!shortcut\.onClick\}/);
  assert.match(welcomeSource, /disabled:pointer-events-none/);
});

test('App passes the existing file handlers into the welcome screen', () => {
  assert.match(appSource, /<WelcomeScreen[\s\S]*?onOpenFile=\{handleOpenFile\}/);
  assert.match(appSource, /onOpenFolder=\{handleOpenFolder\}/);
  assert.match(appSource, /onNewFile=\{handleNewFile\}/);
});
