import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(
  new URL('../src/store/editorStore.ts', import.meta.url),
  'utf8',
);

test('file workspace shows the sidebar for Markdown Outline or a non-empty opened folder tree', () => {
  assert.match(appSource, /const folderTree = useEditorStore\(\(s\) => s\.folderTree\)/);
  assert.match(
    appSource,
    /const hasSidebarContent = activeIsMarkdown \|\| Boolean\(folderPath && folderTree\?\.length\)/,
  );
  assert.match(appSource, /const shouldMountSidebar = hasSidebarContent && \(sidebarVisible \|\| editorSidebarVisible\)/);
});

test('terminal visibility hides the entire sidebar including its divider without unmounting an expanded file tree', () => {
  assert.match(appSource, /activeWorkspace\?\.kind === 'terminal' \? terminalSidebarVisible : editorSidebarVisible/);
  assert.match(appSource, /<Reveal sidebar open=\{hasSidebarContent && sidebarVisible\} keepMounted=\{shouldMountSidebar\}>[\s\S]*?<MarkdownOutline[\s\S]*?<FileTree[\s\S]*?cursor-col-resize[\s\S]*?<\/Reveal>/);
});

test('a context menu marking the background aria-hidden cannot collapse the sidebar or other Reveal panels', () => {
  const reveal = readFileSync(new URL('../src/components/ui/Reveal.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const terminalCss = readFileSync(new URL('../src/components/TerminalPane.css', import.meta.url), 'utf8');
  assert.match(reveal, /aria-hidden=\{!open\}/);
  assert.match(reveal, /data-state=\{open \? 'open' : 'closed'\}/);
  assert.doesNotMatch(css + terminalCss, /\.reveal[^{}]*\[aria-hidden\b/);
  assert.match(css, /\.reveal-sidebar\[data-state="closed"\]\s*\{[^}]*position: absolute/);
  assert.match(css, /\.reveal\[data-state="closed"\]\s*\{[^}]*pointer-events: none;[^}]*opacity: 0/);
  assert.match(terminalCss, /\.reveal-row\[data-state="closed"\] \.terminal-find\s*\{[^}]*animation: terminal-unfold/);
});

test('sidebar divider exposes a wide drag hit area, clamps width and persists it', () => {
  assert.match(appSource, /const SIDEBAR_MIN_WIDTH = 150;/);
  assert.match(appSource, /const SIDEBAR_MAX_WIDTH = 500;/);
  assert.match(appSource, /const SIDEBAR_DEFAULT_WIDTH = 240;/);
  assert.match(appSource, /function clampSidebarWidth\(width: number\): number/);
  assert.match(appSource, /clampSidebarWidth\(startWidth \+ \(ev\.clientX - startX\)\)/);
  assert.match(appSource, /localStorage\.setItem\('sidebarWidth', String\(w\)\)/);
  assert.match(appSource, /onDoubleClick=\{handleResizeReset\}/);
  assert.match(appSource, /absolute inset-y-0 -left-1 -right-1 cursor-col-resize/);
});

test('opening a folder makes its sidebar visible when entries appear', () => {
  assert.match(
    storeSource,
    /openFolder: \(path, tree\) => \{\s*set\(\(state\) => \(\{[\s\S]*?folderPath: path,[\s\S]*?folderTree: tree,[\s\S]*?sidebarVisible: true,/,
  );
});
