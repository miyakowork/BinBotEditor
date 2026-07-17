# Markdown Toolbar Sidebar Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move Markdown file-tree/Outline switching into `MarkdownToolbar` and reopen a hidden sidebar when either mode is selected.

**Architecture:** `App` remains the owner of the persisted Markdown sidebar mode and passes it through `Editor` to the store-independent `MarkdownToolbar`. The two sidebar views become content-only surfaces; their obsolete `SidebarModeToggle` entry points are removed.

**Tech Stack:** React, TypeScript, Zustand, Tailwind CSS, Node test runner.

## Global Constraints

- Keep persistence under the existing `localStorage` key `markdownSidebarMode`.
- Selecting a mode opens a hidden sidebar without invoking the default-folder selection flow.
- Use `FocusSafeButton`, `restoreFocus="editor"`, `aria-label`, `title`, and `aria-pressed` for toolbar controls.
- Preserve the existing Markdown live-preview behavior and JSON toolbar behavior.

---

### Task 1: Define failing toolbar and sidebar ownership contracts

**Files:**
- Modify: `tests/markdown-toolbar-ui.test.mjs`
- Modify: `tests/markdown-outline-sidebar.test.mjs`

**Interfaces:**
- Consumes: current `App`, `Editor`, `MarkdownToolbar`, `FileTree`, and `MarkdownOutline` source contracts.
- Produces: regression coverage for mode wiring, automatic sidebar reopening, toolbar order, and old-entry removal.

- [x] **Step 1: Add the failing toolbar contract**

Extend `tests/markdown-toolbar-ui.test.mjs` to assert these exact behaviors:

```js
assert.match(editorSource, /interface EditorProps[\s\S]*?markdownSidebarMode: 'files' \| 'outline'/);
assert.match(editorSource, /sidebarMode=\{markdownSidebarMode\}/);
assert.match(toolbarSource, /onSidebarModeChange\('files'\)/);
assert.match(toolbarSource, /onSidebarModeChange\('outline'\)/);
assert.match(toolbarSource, /aria-pressed=\{sidebarMode === 'files'\}/);
assert.match(toolbarSource, /aria-pressed=\{sidebarMode === 'outline'\}/);
assert.match(toolbarSource, />文件树</);
assert.match(toolbarSource, />Outline</);
assert.match(toolbarSource, />\s*MARKDOWN\s*<[\s\S]*?>文件树<[\s\S]*?>Outline<[\s\S]*?实时预览/);
```

- [x] **Step 2: Replace the old sidebar-toggle contract**

Update `tests/markdown-outline-sidebar.test.mjs` so it asserts:

```js
assert.match(appSource, /const handleMarkdownSidebarMode = useCallback/);
assert.match(appSource, /const \{ sidebarVisible, toggleSidebar \} = useEditorStore\.getState\(\);/);
assert.match(appSource, /if \(!sidebarVisible\) toggleSidebar\(\);/);
assert.doesNotMatch(appSource, /handleMarkdownSidebarMode[\s\S]*?prepareDefaultFolder/);
assert.match(appSource, /<Editor[\s\S]*?markdownSidebarMode=\{markdownSidebarMode\}/);
assert.doesNotMatch(fileTreeSource, /SidebarModeToggle/);
assert.doesNotMatch(outlineSource, /SidebarModeToggle/);
```

- [x] **Step 3: Run the focused tests and verify RED**

Run:

```bash
node --test tests/markdown-toolbar-ui.test.mjs tests/markdown-outline-sidebar.test.mjs
```

Expected: failures because mode props and toolbar buttons are absent and sidebar-local switches still exist.

### Task 2: Move mode switching into MarkdownToolbar

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/MarkdownToolbar.tsx`
- Modify: `src/components/FileTree.tsx`
- Modify: `src/components/MarkdownOutline.tsx`
- Delete: `src/components/SidebarModeToggle.tsx`
- Test: `tests/markdown-toolbar-ui.test.mjs`
- Test: `tests/markdown-outline-sidebar.test.mjs`

**Interfaces:**
- Consumes: `markdownSidebarMode: 'files' | 'outline'` and `onMarkdownSidebarModeChange(mode)` from `App`.
- Produces: `MarkdownToolbar` props `sidebarMode` and `onSidebarModeChange` plus a single toolbar-owned switch surface.

- [x] **Step 1: Make App reopen the sidebar while changing modes**

Implement the handler without calling `handleToggleSidebar`:

```tsx
const handleMarkdownSidebarMode = useCallback((mode: 'files' | 'outline') => {
  setMarkdownSidebarMode(mode);
  localStorage.setItem('markdownSidebarMode', mode);
  const { sidebarVisible, toggleSidebar } = useEditorStore.getState();
  if (!sidebarVisible) toggleSidebar();
}, []);
```

Pass the state and callback into `Editor`:

```tsx
<Editor
  markdownSidebarMode={markdownSidebarMode}
  onMarkdownSidebarModeChange={handleMarkdownSidebarMode}
/>
```

Remove `outlineAvailable`, `onShowOutline`, and `onShowFiles` from the two sidebar render branches.

- [x] **Step 2: Thread the mode through Editor**

Add and consume these props:

```tsx
interface EditorProps {
  markdownSidebarMode: 'files' | 'outline';
  onMarkdownSidebarModeChange: (mode: 'files' | 'outline') => void;
}

function Editor({ markdownSidebarMode, onMarkdownSidebarModeChange }: EditorProps) {
```

Pass them to the toolbar:

```tsx
<MarkdownToolbar
  sidebarMode={markdownSidebarMode}
  onSidebarModeChange={onMarkdownSidebarModeChange}
  livePreviewEnabled={mdLivePreview}
  onToggleLivePreview={() => updateSetting('markdownLivePreview', !mdLivePreview)}
/>
```

- [x] **Step 3: Add the two toolbar mode buttons**

Extend `MarkdownToolbarProps`:

```tsx
interface MarkdownToolbarProps {
  sidebarMode: 'files' | 'outline';
  onSidebarModeChange: (mode: 'files' | 'outline') => void;
  livePreviewEnabled: boolean;
  onToggleLivePreview: () => void;
}
```

Render `文件树` and `Outline` as focus-safe pressed-state buttons before a separator and the existing preview button. Use `Files` and `ListTree` icons, and call `onSidebarModeChange('files')` or `onSidebarModeChange('outline')` respectively.

- [x] **Step 4: Remove sidebar-local switches and dead component**

Remove the `SidebarModeToggle` import, props, and JSX from `FileTree` and `MarkdownOutline`, then delete `src/components/SidebarModeToggle.tsx`. Preserve FileTree hidden-file/close actions and Outline navigation unchanged.

- [x] **Step 5: Run focused tests and verify GREEN**

Run:

```bash
node --test tests/markdown-toolbar-ui.test.mjs tests/markdown-outline-sidebar.test.mjs
```

Expected: all focused tests pass.

- [x] **Step 6: Run full verification**

Run:

```bash
npm run test:fe
npm run test:focus-policy
npm run build:fe
git diff --check
```

Expected: every command exits successfully.

- [x] **Step 7: Commit the implementation**

```bash
git add src/App.tsx src/components/Editor.tsx src/components/MarkdownToolbar.tsx src/components/FileTree.tsx src/components/MarkdownOutline.tsx src/components/SidebarModeToggle.tsx tests/markdown-toolbar-ui.test.mjs tests/markdown-outline-sidebar.test.mjs docs/superpowers/plans/2026-07-17-markdown-toolbar-sidebar-mode.md
git commit -m "feat: move markdown sidebar modes to toolbar"
```
