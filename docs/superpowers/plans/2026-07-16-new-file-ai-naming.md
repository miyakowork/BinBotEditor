# New File Dialog AI Naming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add configuration-aware, visibly progressing, undoable AI filename generation to the first-save dialog.

**Architecture:** Keep AI transport and filename policy in the existing AI modules. Let `NewFileDialog` own transient availability, generation, stale-result and one-level undo state while `App` supplies the unsaved content and opens AI settings.

**Tech Stack:** React 18, TypeScript 5.6, Zustand 5, Tailwind CSS, Node test runner

## Global Constraints

- Reuse existing Provider, model, credential, sampling, normalization and safe-error infrastructure.
- Disable only filename editing and creation while generation is active; keep language, location and cancellation available.
- Never apply a result after request, language, Provider or model state changes.
- Preserve all unrelated dirty-worktree changes.

---

### Task 1: Request currency contract

**Files:**
- Modify: `src/ai/generateFilename.ts`
- Modify: `tests/ai/filename.test.ts`

**Interfaces:**
- Produces: `NewFileFilenameRequestSnapshot`
- Produces: `isNewFileFilenameRequestCurrent(start, current): boolean`

- [ ] Add a failing test proving request ID, language, Provider and model must all match.
- [ ] Run `node --experimental-strip-types --test tests/ai/filename.test.ts` and confirm the missing export failure.
- [ ] Add the snapshot type and equality helper.
- [ ] Rerun the focused test and confirm it passes.

### Task 2: Dialog interaction and App wiring

**Files:**
- Modify: `src/components/NewFileDialog.tsx`
- Modify: `src/App.tsx`
- Create: `tests/ai/new-file-dialog.test.mjs`

**Interfaces:**
- `NewFileDialogProps.sourceContent: string`
- `NewFileDialogProps.onConfigureAi: () => void`

- [ ] Add failing UI contract tests for content wiring, settings handoff, credential checking, progress, filename locking, stale-result checks, safe failure, direct fill and visible undo.
- [ ] Run `node --test tests/ai/new-file-dialog.test.mjs` and confirm the missing UI contracts fail.
- [ ] Implement the minimal dialog state machine and compact existing-style controls beside the filename.
- [ ] Rerun focused tests, then run `npm run test:fe`, `npm run build:fe`, and `git diff --check`.
