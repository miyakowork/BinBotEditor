# File Tree Focus Retention Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep focus in the macOS file tree after opening a file so each consecutive trackpad tap opens its target on the first attempt.

**Architecture:** Make the pointer-selected tree row the DOM focus owner before its asynchronous file open begins. When CodeMirror is rebuilt for the new active tab, preserve that focus owner; all non-tree tab changes continue using the existing editor auto-focus path.

**Tech Stack:** React 18, TypeScript, CodeMirror 6, Node.js built-in test runner, Tauri 2 WebView.

## Global Constraints

- Preserve the existing `accept_first_mouse(true)` native-window behavior.
- Preserve editor auto-focus for non-file-tree document switches.
- Preserve the explicit editor focus after a search-result line jump.
- Do not alter unrelated dirty-worktree changes.

---

### Task 1: Preserve file-tree focus across EditorView replacement

**Files:**
- Create: `tests/file-tree-focus-retention.test.mjs`
- Modify: `src/components/FileTree.tsx:105-123`
- Modify: `src/components/Editor.tsx:191-198`

**Interfaces:**
- Consumes: browser `document.activeElement`, `HTMLElement.focus({ preventScroll: true })`, and the existing `activeTabId` Editor effect.
- Produces: a `data-file-tree-item` DOM focus boundary that prevents only file-tree-originated tab changes from invoking `EditorView.focus()`.

- [ ] **Step 1: Write the failing regression test**

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fileTreeSource = readFileSync(
  new URL('../src/components/FileTree.tsx', import.meta.url),
  'utf8',
);
const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);

test('file-tree pointer interaction owns focus before opening a file', () => {
  const treeRow = fileTreeSource.match(/<div\s+[\s\S]*?onClick=\{handleClick\}[\s\S]*?>/)?.[0] ?? '';

  assert.match(treeRow, /data-file-tree-item/);
  assert.match(treeRow, /tabIndex=\{-1\}/);
  assert.match(
    treeRow,
    /onPointerDown=\{\(event\) => event\.currentTarget\.focus\(\{ preventScroll: true \}\)\}/,
  );
});

test('EditorView preserves file-tree focus but keeps other auto-focus paths', () => {
  assert.match(
    editorSource,
    /const focusIsInFileTree =[\s\S]*?document\.activeElement[\s\S]*?closest\('\[data-file-tree-item\]'\)/,
  );
  assert.match(editorSource, /if \(!focusIsInFileTree\) view\.focus\(\);/);

  const lineJumpEffect = editorSource.match(
    /\/\/ 搜索结果点击后跳转到指定行[\s\S]*?\}, \[pendingGoToLine, setPendingGoToLine\]\);/,
  )?.[0] ?? '';
  assert.match(lineJumpEffect, /view\.focus\(\);/);
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `node --test tests/file-tree-focus-retention.test.mjs`

Expected: both tests fail because the tree row has no focus marker/pointer focus handler and Editor still calls `view.focus()` unconditionally.

- [ ] **Step 3: Implement the minimal focus ownership behavior**

Add these properties to the clickable file-tree row in `FileTree.tsx`:

```tsx
data-file-tree-item
tabIndex={-1}
onPointerDown={(event) => event.currentTarget.focus({ preventScroll: true })}
onClick={handleClick}
```

In the `activeTabId` effect in `Editor.tsx`, determine the focus owner immediately before creating the replacement view:

```tsx
const focusIsInFileTree =
  document.activeElement instanceof Element &&
  document.activeElement.closest('[data-file-tree-item]') !== null;

const view = new EditorView({
  state,
  parent: hostRef.current,
});
viewRef.current = view;
mountedTabId.current = activeTab.id;
if (!focusIsInFileTree) view.focus();
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `node --test tests/file-tree-focus-retention.test.mjs`

Expected: 2 tests pass, 0 fail.

- [ ] **Step 5: Run the complete frontend checks**

Run: `npm run test:fe`

Expected: all frontend tests pass.

Run: `npm run build:fe`

Expected: TypeScript and Vite production build complete successfully; the existing large-chunk warning may remain non-blocking.

- [ ] **Step 6: Commit only this fix**

```bash
git add tests/file-tree-focus-retention.test.mjs src/components/FileTree.tsx src/components/Editor.tsx docs/superpowers/plans/2026-07-11-file-tree-focus-retention.md
git commit -m "fix: preserve file tree focus when opening files"
```
