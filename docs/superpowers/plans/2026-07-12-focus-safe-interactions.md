# Focus-Safe Interactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make primary trackpad taps activate editor-adjacent controls and autofocus-dialog controls on the first attempt without breaking keyboard activation.

**Architecture:** Introduce shared `FocusSafeButton` and `FocusSafeBackdrop` primitives that execute primary pointer actions during `pointerdown`, suppress duplicate compatibility clicks, and preserve keyboard-generated clicks. Add an editor-host pointer-capture focus bridge for CodeMirror, then migrate the highest-risk controls and lock the policy with source-level regression tests.

**Tech Stack:** React 18, TypeScript, CodeMirror 6, Node.js test runner, Tailwind CSS, Tauri WKWebView.

## Global Constraints

- Preserve Enter/Space activation for buttons.
- Preserve non-primary pointer behavior and disabled button behavior.
- Do not globally rewrite every `onClick`; migrate only focus-sensitive surfaces.
- Do not alter unrelated dirty-worktree changes.
- Keep `accept_first_mouse(true)` for native-window activation; it is not the internal-focus fix.

---

### Task 1: Shared focus-safe primitives

**Files:**
- Create: `src/components/ui/FocusSafeButton.tsx`
- Create: `src/components/ui/FocusSafeBackdrop.tsx`
- Create: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Produces: `FocusSafeButton`, compatible with normal button `onClick` handlers.
- Produces: `FocusSafeBackdrop`, accepting `onDismiss: () => void` and normal div attributes.

- [ ] Write a failing source regression asserting primary `pointerdown`, `preventDefault`, keyboard `click` (`detail === 0`), duplicate pointer-click suppression, and backdrop target/currentTarget protection.
- [ ] Run `node --test tests/focus-safe-interactions.test.mjs`; expect failure because the primitives do not exist.
- [ ] Implement both primitives with the exact behaviors above.
- [ ] Re-run the focused test; expect all assertions to pass.

### Task 2: CodeMirror first-tap focus bridge

**Files:**
- Modify: `src/components/Editor.tsx`
- Modify: `tests/file-tree-focus-retention.test.mjs`

**Interfaces:**
- Consumes: `viewRef.current?.focus()`.
- Produces: host-level `onPointerDownCapture` that focuses CodeMirror before its internal `mousedown` selection handler.

- [ ] Add a failing assertion for `onPointerDownCapture={handleEditorPointerDownCapture}` and a primary-pointer guard.
- [ ] Run the focused test and confirm RED.
- [ ] Add `handleEditorPointerDownCapture`, returning for non-primary pointers and focusing the current view only when it is not already focused.
- [ ] Re-run the focused test and confirm GREEN.

### Task 3: Migrate high-risk surfaces

**Files:**
- Modify: `src/components/JsonToolbar.tsx`
- Modify: `src/components/Toolbar.tsx`
- Modify: `src/components/StatusBar.tsx`
- Modify: `src/components/GlobalSearch.tsx`
- Modify: `src/components/NewFileDialog.tsx`
- Modify: `src/components/ContextMenu.tsx`
- Modify: `src/components/Settings.tsx`
- Modify: `src/components/ui/CustomSelect.tsx`
- Modify: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Consumes: shared focus-safe primitives from Task 1.
- Produces: first-tap activation for editor toolbars, autofocus dialogs, context menus, and searchable selects.

- [ ] Add failing assertions that these focus-sensitive files import/use the shared primitives and that their autofocus backdrops no longer use raw `onClick` dismissal.
- [ ] Run the focused regression and confirm RED.
- [ ] Replace native action buttons/backdrops on these surfaces with shared primitives while preserving existing handlers and styling.
- [ ] Re-run focused regressions and confirm GREEN.

### Task 4: Verification and memory note

**Files:**
- Create outside repository: `~/.codex/memories/extensions/ad_hoc/notes/<timestamp>-macos-light-tap-focus.md`

**Interfaces:**
- Produces: durable memory describing root cause, safe primitives, risky surfaces, and verification commands.

- [ ] Run `npm run test:fe`; expect zero failures.
- [ ] Run `npm run build:fe`; expect a successful Vite build, allowing existing formatter/chunk warnings.
- [ ] Run `git diff --check`; expect no whitespace errors.
- [ ] Write the explicitly requested memory-update note without editing generated memory registries directly.
