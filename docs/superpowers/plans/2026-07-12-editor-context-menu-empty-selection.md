# Editor Context Menu Empty Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow whole-file formatting for an empty selection while disabling Cut, Copy, and Paste until the user selects text.

**Architecture:** Keep `getContextMenuAvailability` as the single source of truth for menu enablement. Retain handler-level empty-selection guards in `Editor.tsx` so clipboard operations remain inert even if invoked outside the rendered menu.

**Tech Stack:** React 18, TypeScript, CodeMirror 6, Web Clipboard API, Node test runner.

## Global Constraints

- With an empty primary selection, Format may format the complete document when the language is supported and formatting is not busy.
- With an empty primary selection, Cut, Copy, and Paste are disabled and perform no clipboard access or document mutation.
- With a non-empty primary selection, Cut, Copy, and Paste retain their existing behavior.
- Preserve unrelated dirty-worktree changes.

---

### Task 1: Empty-selection command availability and guards

**Files:**
- Modify: `tests/editor-context-menu-actions.test.ts`
- Modify: `tests/editor-context-menu-ui.test.mjs`
- Modify: `src/editor/contextMenuActions.ts`
- Modify: `src/components/Editor.tsx`

**Interfaces:**
- Consumes: CodeMirror primary selection `{ from: number; to: number }`.
- Produces: `getContextMenuAvailability(...).paste === false` for an empty selection and an inert `handlePaste` guard.

- [ ] **Step 1: Write failing availability and UI contract tests**

Change the empty-selection expectation in `tests/editor-context-menu-actions.test.ts` to:

```ts
assert.deepEqual(
  getContextMenuAvailability('javascript', { from: 3, to: 3 }, false),
  { format: true, cut: false, copy: false, paste: false },
);
```

Add a source contract assertion in `tests/editor-context-menu-ui.test.mjs` proving `handlePaste` returns before `navigator.clipboard.readText()` when `selection.from === selection.to`.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npm run test:editor-menu`

Expected: FAIL because empty-selection Paste is currently enabled or lacks the required pre-read guard.

- [ ] **Step 3: Implement the minimal behavior change**

In `src/editor/contextMenuActions.ts`, return `paste: hasSelection`.

At the start of `handlePaste` after reading the mounted view and primary selection, add:

```ts
if (selection.from === selection.to) return;
```

- [ ] **Step 4: Verify focused and regression tests**

Run: `npm run test:editor-menu`

Expected: all editor context-menu tests PASS.

Run: `npm run test:fe`

Expected: all frontend tests PASS.

Run: `npm run build:fe`

Expected: production build succeeds; existing informational bundle warnings are acceptable.

- [ ] **Step 5: Commit only the scoped implementation paths**

```bash
git add docs/superpowers/specs/2026-07-12-editor-context-menu-design.md docs/superpowers/plans/2026-07-12-editor-context-menu-empty-selection.md tests/editor-context-menu-actions.test.ts tests/editor-context-menu-ui.test.mjs src/editor/contextMenuActions.ts src/components/Editor.tsx
git commit -m "fix: require selection for clipboard menu actions"
```
