# Settings Neutral Initial Focus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open Settings with neutral dialog focus instead of visibly focusing the close button.

**Architecture:** Keep the shared temporary-focus lifecycle unchanged. Make the Settings dialog root programmatically focusable and use it as both the focus container and initial focus target, leaving the close button as a normal Tab stop.

**Tech Stack:** React 18, TypeScript 5.6, FocusSafeButton, Node test runner

## Global Constraints

- Settings must open without a visible selected state on any action button.
- Escape, Tab containment, and previous-focus restoration must continue using `useTemporaryFocus`.
- Do not change global focus-visible styles or shared focus primitives.

---

### Task 1: Neutral Settings dialog focus

**Files:**
- Modify: `tests/focus-safe-interactions.test.mjs`
- Modify: `src/components/Settings.tsx`

**Interfaces:**
- Consumes: `useTemporaryFocus({ active, containerRef, initialFocusRef, onEscape })`
- Produces: a programmatically focusable Settings dialog root referenced by `dialogRef`

- [ ] **Step 1: Write the failing UI contract**

Add a focused assertion proving Settings passes `dialogRef` as both `containerRef` and `initialFocusRef`, renders `tabIndex={-1}` on the dialog root, and does not declare `closeButtonRef`.

- [ ] **Step 2: Verify the regression test fails for the reported behavior**

Run: `node --test tests/focus-safe-interactions.test.mjs`

Expected: FAIL because Settings still passes `closeButtonRef` as `initialFocusRef`.

- [ ] **Step 3: Implement the minimal focus-target change**

Remove `closeButtonRef`, pass `dialogRef` as `initialFocusRef`, remove the close button `ref`, and add `tabIndex={-1}` plus `outline-none` to the root element that already has `role="dialog"`.

- [ ] **Step 4: Verify focused and full gates**

Run:

```bash
node --test tests/focus-safe-interactions.test.mjs
npm run test:fe
npm run test:focus-policy
npm run build:fe
git diff --check
```

Expected: all tests and the build exit 0; `git diff --check` has no output.

- [ ] **Step 5: Commit the focused fix**

```bash
git add docs/superpowers/plans/2026-07-17-settings-neutral-initial-focus.md tests/focus-safe-interactions.test.mjs src/components/Settings.tsx
git commit -m "fix: use neutral initial focus in settings"
```
