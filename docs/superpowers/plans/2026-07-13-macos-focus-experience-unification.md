# macOS WebView Focus Experience Unification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every ordinary macOS WKWebView interaction activate on the first light tap, transfer focus into temporary UI predictably, and restore focus to the editor or prior control without breaking keyboard, accessibility, drag, slider, or text-selection behavior.

**Architecture:** Add a framework-independent focus coordinator with a LIFO restoration stack and a narrow CodeMirror fallback registration API. Extend the existing focus-safe React primitives by semantic role, migrate all focus-sensitive surfaces, and enforce the policy with behavior tests plus a source-audit allowlist.

**Tech Stack:** React 18, TypeScript 5.6, CodeMirror 6, Zustand 5, Tauri 2, WKWebView, Node.js test runner.

## Global Constraints

- Keep the current Tauri 2, React 18, WKWebView, and CodeMirror 6 architecture.
- Keep `accept_first_mouse(true)` for native-window activation; React owns focus transfer inside the WebView.
- Primary-pointer actions execute once; compatibility clicks must not duplicate them.
- Preserve Enter, Space, Tab, Shift+Tab, Escape, disabled-state, and assistive-technology behavior.
- Temporary actions restore CodeMirror focus with `preventScroll`; temporary UI moves focus to its primary control and restores in LIFO order.
- Do not apply immediate activation to sidebar resizing, range sliders, text input, text selection, CodeMirror gestures, long press, repeat-on-hold, or press-and-cancel controls.
- Preserve current styling and business handlers; no unrelated visual refactor.
- Do not start the Tauri app without user permission. If this run starts it, stop only that instance after verification.

---

## File Structure

- Create `src/utils/focusCoordinator.ts`: DOM focus-target validation, restoration stack, CodeMirror fallback registration, and stale-task cancellation.
- Create `src/hooks/useTemporaryFocus.ts`: React lifecycle adapter for initial focus, Escape, Tab containment, and restoration.
- Create `src/components/ui/FocusSafeMenuItem.tsx`: semantic menu action built on the shared button policy.
- Create `src/components/ui/FocusSafeNavigationItem.tsx`: semantic navigation button that declares focus ownership before changing documents.
- Modify `src/components/ui/FocusSafeButton.tsx`: explicit restoration policy and pointer/click de-duplication.
- Modify focus-sensitive components listed in Tasks 3–6; keep business logic in their current files.
- Create `tests/focus-coordinator.test.ts`: framework-independent behavior tests with fake focus targets.
- Expand `tests/focus-safe-interactions.test.mjs`: primitive and migration source contract.
- Expand `tests/file-tree-focus-retention.test.mjs`: editor focus ownership and navigation contract.
- Create `tests/focus-policy-audit.test.mjs`: repository-wide regression gate with explicit exceptions.

---

### Task 1: Focus coordinator and restoration stack

**Files:**
- Create: `src/utils/focusCoordinator.ts`
- Create: `tests/focus-coordinator.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `FocusTarget`, `captureFocusTarget()`, `pushFocusLayer()`, `restoreFocusLayer()`, `registerEditorFocusFallback()`, and `scheduleFocus()`.
- `pushFocusLayer(target?: FocusTarget | null): symbol` returns an opaque layer token.
- `restoreFocusLayer(token: symbol): boolean` restores the matching top layer or the registered editor fallback.
- `registerEditorFocusFallback(focus: () => void): () => void` is the only cross-component CodeMirror focus entry point and returns an ownership-safe cleanup function.

- [ ] **Step 1: Write failing coordinator tests**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureFocusTarget,
  pushFocusLayer,
  registerEditorFocusFallback,
  restoreFocusLayer,
} from '../src/utils/focusCoordinator.ts';

test('restores nested layers in LIFO order with preventScroll', () => {
  const calls: boolean[] = [];
  const target = {
    isConnected: true,
    matches: () => true,
    focus: ({ preventScroll }: FocusOptions) => calls.push(Boolean(preventScroll)),
  } as unknown as HTMLElement;
  const outer = pushFocusLayer(target);
  const inner = pushFocusLayer(target);
  assert.equal(restoreFocusLayer(outer), false);
  assert.equal(restoreFocusLayer(inner), true);
  assert.equal(restoreFocusLayer(outer), true);
  assert.deepEqual(calls, [true, true]);
});

test('falls back to the editor when the captured target is invalid', () => {
  let editorFocused = 0;
  const unregister = registerEditorFocusFallback(() => { editorFocused += 1; });
  const token = pushFocusLayer({
    isConnected: false,
    matches: () => false,
    focus: () => assert.fail('invalid target must not receive focus'),
  } as unknown as HTMLElement);
  assert.equal(restoreFocusLayer(token), true);
  assert.equal(editorFocused, 1);
  unregister();
});

test('captures only restorable active elements', () => {
  assert.equal(captureFocusTarget(null), null);
});
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run: `node --experimental-strip-types --test tests/focus-coordinator.test.ts`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/utils/focusCoordinator.ts`.

- [ ] **Step 3: Implement the coordinator**

```ts
export type FocusTarget = HTMLElement;

interface FocusLayer { token: symbol; target: FocusTarget | null }
const layers: FocusLayer[] = [];
let editorFallback: (() => void) | null = null;
let scheduledFrame: number | null = null;

function canRestore(target: FocusTarget | null): target is FocusTarget {
  return Boolean(target?.isConnected && target.matches(':not([disabled]):not([aria-hidden="true"])'));
}

export function captureFocusTarget(active: Element | null = document.activeElement): FocusTarget | null {
  return active instanceof HTMLElement && canRestore(active) ? active : null;
}

export function registerEditorFocusFallback(focus: () => void): () => void {
  editorFallback = focus;
  return () => {
    if (editorFallback === focus) editorFallback = null;
  };
}

export function pushFocusLayer(target = captureFocusTarget()): symbol {
  const token = Symbol('focus-layer');
  layers.push({ token, target });
  return token;
}

export function restoreFocusLayer(token: symbol): boolean {
  const layer = layers.at(-1);
  if (!layer || layer.token !== token) return false;
  layers.pop();
  if (canRestore(layer.target)) layer.target.focus({ preventScroll: true });
  else editorFallback?.();
  return true;
}

export function scheduleFocus(action: () => void): () => void {
  if (scheduledFrame !== null) cancelAnimationFrame(scheduledFrame);
  scheduledFrame = requestAnimationFrame(() => {
    scheduledFrame = null;
    action();
  });
  return () => {
    if (scheduledFrame !== null) cancelAnimationFrame(scheduledFrame);
    scheduledFrame = null;
  };
}
```

Adapt `captureFocusTarget` to avoid reading `document` when the test runtime has no DOM by accepting an explicit argument and guarding `typeof document`.

- [ ] **Step 4: Add the coordinator test to the default frontend gate**

Change the TypeScript segment of `test:fe` in `package.json` to include `tests/focus-coordinator.test.ts`.

- [ ] **Step 5: Run tests and confirm GREEN**

Run: `node --experimental-strip-types --test tests/focus-coordinator.test.ts`

Expected: all coordinator tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/utils/focusCoordinator.ts tests/focus-coordinator.test.ts package.json
git commit -m "feat: add focus restoration coordinator"
```

---

### Task 2: Semantic focus-safe primitives and temporary-focus hook

**Files:**
- Modify: `src/components/ui/FocusSafeButton.tsx`
- Modify: `src/components/ui/FocusSafeBackdrop.tsx`
- Create: `src/components/ui/FocusSafeMenuItem.tsx`
- Create: `src/components/ui/FocusSafeNavigationItem.tsx`
- Create: `src/hooks/useTemporaryFocus.ts`
- Modify: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Consumes: Task 1 coordinator functions.
- Produces: `FocusSafeButton` prop `restoreFocus?: 'editor' | 'none'`; `FocusSafeMenuItem`; `FocusSafeNavigationItem`; `useTemporaryFocus({ containerRef, initialFocusRef, onEscape, active })`.

- [ ] **Step 1: Add failing source contracts**

Add assertions that:

```js
assert.match(buttonSource, /restoreFocus = 'none'/);
assert.match(buttonSource, /restoreEditorFocus\(\)/);
assert.match(menuItemSource, /FocusSafeButton/);
assert.match(navigationItemSource, /data-focus-navigation-owner/);
assert.match(temporaryFocusSource, /pushFocusLayer/);
assert.match(temporaryFocusSource, /restoreFocusLayer/);
assert.match(temporaryFocusSource, /Tab/);
assert.match(temporaryFocusSource, /Escape/);
```

- [ ] **Step 2: Run the source contract and confirm RED**

Run: `node --test tests/focus-safe-interactions.test.mjs`

Expected: FAIL because the new components, hook, and restoration prop do not exist.

- [ ] **Step 3: Extend the coordinator with an explicit editor restore**

Export this narrow helper from `focusCoordinator.ts`:

```ts
export function restoreEditorFocus(): void {
  editorFallback?.();
}
```

- [ ] **Step 4: Extend `FocusSafeButton` without changing keyboard behavior**

Export `FocusSafeButtonProps`, and add `restoreFocus?: 'editor' | 'none'` to it. After the primary `pointerdown` action or keyboard-generated click, call `restoreEditorFocus()` only when `restoreFocus === 'editor'`. Keep the current main-button, disabled, `defaultPrevented`, `detail === 0`, `preventDefault`, and duplicate-click guards exactly intact.

- [ ] **Step 5: Add the semantic wrappers**

```tsx
export function FocusSafeMenuItem(props: FocusSafeButtonProps) {
  return <FocusSafeButton role="menuitem" restoreFocus="none" {...props} />;
}

export function FocusSafeNavigationItem(props: FocusSafeButtonProps) {
  return <FocusSafeButton data-focus-navigation-owner restoreFocus="none" {...props} />;
}
```

- [ ] **Step 6: Implement the temporary-focus hook**

The hook must push one layer on activation, schedule focus to `initialFocusRef`, contain Tab/Shift+Tab among enabled focusable descendants, call `onEscape` on Escape, restore exactly its own token during cleanup, and cancel a pending animation frame during cleanup. Use refs for the token and latest `onEscape` so rerenders do not push duplicate layers.

- [ ] **Step 7: Run focused tests and confirm GREEN**

Run: `node --test tests/focus-safe-interactions.test.mjs && node --experimental-strip-types --test tests/focus-coordinator.test.ts`

Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
git add src/components/ui/FocusSafeButton.tsx src/components/ui/FocusSafeBackdrop.tsx src/components/ui/FocusSafeMenuItem.tsx src/components/ui/FocusSafeNavigationItem.tsx src/hooks/useTemporaryFocus.ts src/utils/focusCoordinator.ts tests/focus-safe-interactions.test.mjs
git commit -m "feat: add semantic focus-safe interactions"
```

---

### Task 3: Dialog, menu, and popup focus lifecycle

**Files:**
- Modify: `src/components/NewFileDialog.tsx`
- Modify: `src/components/DefaultFolderDialog.tsx`
- Modify: `src/components/RenamePathDialog.tsx`
- Modify: `src/components/DeletePathDialog.tsx`
- Modify: `src/components/Settings.tsx`
- Modify: `src/components/GlobalSearch.tsx`
- Modify: `src/components/ContextMenu.tsx`
- Modify: `src/components/ui/CustomSelect.tsx`
- Modify: `src/components/StatusBar.tsx`
- Modify: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Consumes: `useTemporaryFocus`, `FocusSafeButton`, `FocusSafeBackdrop`, and `FocusSafeMenuItem`.
- Produces: initial focus, Tab containment, Escape dismissal, and LIFO restoration for every temporary surface.

- [ ] **Step 1: Add failing migration assertions**

For each file, assert it imports and uses the appropriate shared primitive or hook. Assert `ContextMenu` uses `role="menu"` and `FocusSafeMenuItem`; dialogs use `role="dialog"`, `aria-modal="true"`, a container ref, and `useTemporaryFocus`; raw fixed-delay focus calls such as `setTimeout(() => inputRef.current?.focus()` are absent.

- [ ] **Step 2: Run the migration contract and confirm RED**

Run: `node --test tests/focus-safe-interactions.test.mjs`

Expected: FAIL on the first unmigrated temporary surface.

- [ ] **Step 3: Migrate modal dialogs**

For each dialog, add a container ref and initial-focus ref, then call:

```tsx
useTemporaryFocus({
  active: true,
  containerRef: dialogRef,
  initialFocusRef: primaryInputRef,
  onEscape: busy ? undefined : onCancel,
});
```

For confirmation-only dialogs without an input, focus the safe cancel button initially. Remove component-level global Escape listeners now owned by the hook, while preserving Enter submission in forms.

- [ ] **Step 4: Migrate settings, global search, selects, and language popups**

Give each open surface its own focus layer and real container ref. Replace fixed-delay focus with the hook's scheduled focus. Opening nested selectors must create a nested layer; closing them restores the trigger inside the parent surface.

- [ ] **Step 5: Migrate context menus**

Use a `role="menu"` container and `FocusSafeMenuItem`. Initial focus goes to the first enabled item. Escape and outside-pointer dismissal close the menu through one function so cleanup restores focus once.

- [ ] **Step 6: Run focused regression and default frontend tests**

Run: `node --test tests/focus-safe-interactions.test.mjs && npm run test:fe`

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/components/NewFileDialog.tsx src/components/DefaultFolderDialog.tsx src/components/RenamePathDialog.tsx src/components/DeletePathDialog.tsx src/components/Settings.tsx src/components/GlobalSearch.tsx src/components/ContextMenu.tsx src/components/ui/CustomSelect.tsx src/components/StatusBar.tsx tests/focus-safe-interactions.test.mjs
git commit -m "fix: unify temporary surface focus lifecycle"
```

---

### Task 4: Navigation ownership for tabs, tree, search, and outline

**Files:**
- Modify: `src/components/TabBar.tsx`
- Modify: `src/components/FileTree.tsx`
- Modify: `src/components/MarkdownOutline.tsx`
- Modify: `src/components/GlobalSearch.tsx`
- Modify: `src/components/Editor.tsx`
- Modify: `tests/file-tree-focus-retention.test.mjs`

**Interfaces:**
- Consumes: `FocusSafeNavigationItem` and `data-focus-navigation-owner`.
- Produces: document switching that preserves navigation ownership until an explicit editor-entry command runs.

- [ ] **Step 1: Write failing navigation contracts**

Replace selector-specific expectations for `[data-file-tree-item], [data-editor-tab]` with `[data-focus-navigation-owner]`. Assert tabs, tree rows, outline items, search groups, and search results use `FocusSafeNavigationItem` or carry the common ownership marker.

- [ ] **Step 2: Run the navigation test and confirm RED**

Run: `node --test tests/file-tree-focus-retention.test.mjs`

Expected: FAIL because navigation surfaces still use mixed markers and raw click handlers.

- [ ] **Step 3: Migrate navigation surfaces**

Use `FocusSafeNavigationItem` for semantic buttons. Where the existing tree row must remain a `div`, add `data-focus-navigation-owner`, retain `tabIndex={-1}`, and focus it with `preventScroll` during primary `pointerdown` before invoking its existing click handler.

- [ ] **Step 4: Replace editor selector checks**

Change the document-mount guard to:

```ts
const focusShouldStayOutsideEditor = document.activeElement
  ?.closest('[data-focus-navigation-owner]');
if (!focusShouldStayOutsideEditor) view.focus();
```

Keep explicit search-result line jumps focused in the editor after the jump finishes.

- [ ] **Step 5: Run navigation and frontend tests**

Run: `node --test tests/file-tree-focus-retention.test.mjs && npm run test:fe`

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/components/TabBar.tsx src/components/FileTree.tsx src/components/MarkdownOutline.tsx src/components/GlobalSearch.tsx src/components/Editor.tsx tests/file-tree-focus-retention.test.mjs
git commit -m "fix: unify document navigation focus ownership"
```

---

### Task 5: Remaining ordinary actions and editor focus fallback

**Files:**
- Modify: `src/components/WelcomeScreen.tsx`
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/FileTree.tsx`
- Modify: `src/components/Settings.tsx`
- Modify: `src/components/ui/CustomToggle.tsx`
- Modify: `src/components/ui/ShortcutRecorder.tsx`
- Modify: `src/components/Toolbar.tsx`
- Modify: `src/components/JsonToolbar.tsx`
- Modify: `src/components/StatusBar.tsx`
- Modify: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Consumes: `FocusSafeButton restoreFocus="editor"` and `registerEditorFocusFallback`.
- Produces: first-tap activation for all remaining ordinary actions and one registered CodeMirror fallback.

- [ ] **Step 1: Add failing source assertions for every remaining action surface**

Assert the listed files do not contain raw ordinary `<button>` elements. Allow native inputs and the intentional drag/range exceptions. Assert `Editor.tsx` registers and unregisters the editor fallback.

- [ ] **Step 2: Run the contract and confirm RED**

Run: `node --test tests/focus-safe-interactions.test.mjs`

Expected: FAIL on WelcomeScreen, editor notices, CustomToggle, or ShortcutRecorder.

- [ ] **Step 3: Register the current CodeMirror view**

After creating the view, register:

```ts
const unregisterEditorFallback = registerEditorFocusFallback(() => {
  const current = viewRef.current;
  if (current && !current.hasFocus) current.focus();
});
```

On view destruction and component cleanup, call `unregisterEditorFallback()`. The cleanup returned by the coordinator must clear only the callback it registered, so stale view cleanup cannot unregister a newer view. Do not change cursor placement or selection.

- [ ] **Step 4: Migrate ordinary actions**

Replace raw buttons with `FocusSafeButton`. Use `restoreFocus="editor"` for toolbar/status/editor-notice actions that do not open temporary UI. Use `restoreFocus="none"` for actions that open settings, dialogs, menus, search, or selectors because those surfaces own the next focus.

- [ ] **Step 5: Preserve explicit exceptions**

Keep sidebar `onMouseDown={handleResizeStart}`, range inputs, text inputs, and CodeMirror pointer handlers unchanged. Add a nearby `data-focus-policy-exception` value such as `sidebar-resize` or `range-slider` only where the audit in Task 6 needs an explicit exception.

- [ ] **Step 6: Run focused and full frontend tests**

Run: `node --test tests/focus-safe-interactions.test.mjs && npm run test:fe`

Expected: all tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/components/WelcomeScreen.tsx src/components/Editor.tsx src/components/FileTree.tsx src/components/Settings.tsx src/components/ui/CustomToggle.tsx src/components/ui/ShortcutRecorder.tsx src/components/Toolbar.tsx src/components/JsonToolbar.tsx src/components/StatusBar.tsx tests/focus-safe-interactions.test.mjs
git commit -m "fix: complete macOS first-tap action migration"
```

---

### Task 6: Repository policy audit and automated verification

**Files:**
- Create: `tests/focus-policy-audit.test.mjs`
- Modify: `package.json`
- Modify: source files only if the audit finds an undocumented ordinary control or direct editor focus call.

**Interfaces:**
- Consumes: shared primitive names, `data-focus-navigation-owner`, and explicit `data-focus-policy-exception` markers.
- Produces: a default test gate that prevents new focus-sensitive raw controls and uncontrolled CodeMirror focus calls.

- [ ] **Step 1: Write the failing repository audit**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';

test('ordinary component buttons use focus-safe primitives', () => {
  const offenders = globSync('src/components/**/*.{tsx,jsx}').flatMap((file) => {
    if (file.endsWith('FocusSafeButton.tsx')) return [];
    const source = readFileSync(file, 'utf8');
    return source.includes('<button') && !source.includes('data-focus-policy-exception')
      ? [file]
      : [];
  });
  assert.deepEqual(offenders, []);
});
```

If the installed Node version does not provide `fs.globSync`, enumerate files through a small recursive `readdirSync` helper in the test; do not add a dependency.

- [ ] **Step 2: Run the audit and confirm RED**

Run: `node --test tests/focus-policy-audit.test.mjs`

Expected: FAIL with the remaining raw-control file list or because a required explicit exception is missing.

- [ ] **Step 3: Resolve every audit finding deliberately**

Migrate ordinary actions to shared primitives. For drag, range, text-entry, CodeMirror, or press-state-machine controls, add a narrowly named exception and an adjacent comment explaining why immediate activation is unsafe. Do not permit file-wide blanket exceptions.

- [ ] **Step 4: Audit direct editor focusing**

Add a second test that extracts every `view.focus()` or `viewRef.current.focus()` occurrence from `Editor.tsx` and compares its surrounding named handler/effect against the approved set: editor pointer capture, explicit line jump, explicit formatting/transform cursor restoration, and coordinator fallback registration. Each approved occurrence must have a short `focus-policy:` comment.

- [ ] **Step 5: Add the audit to `test:fe` and run all automated gates**

Run:

```bash
npm run test:fe
npm run build:fe
git diff --check
```

Expected: all tests pass; TypeScript and Vite build succeed; `git diff --check` prints no output. Existing large-chunk warnings are informational.

- [ ] **Step 6: Commit**

```bash
git add tests/focus-policy-audit.test.mjs package.json src
git commit -m "test: enforce macOS focus interaction policy"
```

---

### Task 7: Real macOS focus matrix verification

**Files:**
- Create: `docs/verification/2026-07-13-macos-focus-matrix.md`
- Modify: source or tests only when a matrix failure requires a focused fix and regression.

**Interfaces:**
- Consumes: a successful Task 6 build and user permission to launch the Tauri application.
- Produces: recorded pass/fail evidence for real WKWebView behavior.

- [ ] **Step 1: Request launch permission**

Do not start the application until the user explicitly authorizes it. Record whether an existing app instance is reused or this task starts a new one.

- [ ] **Step 2: Execute the matrix in light and dark themes**

Record each of these flows as PASS or FAIL with concise evidence:

```text
inactive window -> toolbar action
CodeMirror -> toolbar/status action -> type immediately
CodeMirror -> tab/file tree/outline/search navigation
CodeMirror -> each dialog -> primary input -> cancel/submit -> CodeMirror
CodeMirror -> settings -> select -> settings -> close -> CodeMirror
input -> context menu -> action/cancel -> input
rapid double tap -> exactly one action
right click and middle click -> no primary action
Tab/Shift+Tab/Enter/Space/Escape navigation
sidebar drag, slider drag, text selection, CodeMirror selection
```

- [ ] **Step 3: Fix any matrix failure with RED/GREEN evidence**

For each failure, add a focused regression to the nearest existing test, confirm it fails, make the smallest implementation change, and rerun that focused test plus `npm run test:fe`. Do not batch unrelated failures into one untested patch.

- [ ] **Step 4: Stop only the instance started by this task**

If an existing application instance was reused, leave it running. If this task started an instance, stop that exact process after verification.

- [ ] **Step 5: Run final verification**

Run:

```bash
npm run test:fe
npm run build:fe
git diff --check
```

Expected: all tests and build pass; whitespace check prints no output; every matrix row is PASS.

- [ ] **Step 6: Commit verification evidence and any focused fixes**

```bash
git add docs/verification/2026-07-13-macos-focus-matrix.md src tests package.json
git commit -m "test: verify macOS focus experience matrix"
```
