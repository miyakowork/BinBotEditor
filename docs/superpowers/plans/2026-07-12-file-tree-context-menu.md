# File Tree Context Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe reveal and permanent recursive-delete actions to file-tree node context menus.

**Architecture:** Keep destructive filesystem work in a small Tauri command and expose it through `fileOps.ts`. Keep path-affect logic in a pure frontend helper, while `FileTree.tsx` owns menu/dialog state and performs disk-first synchronization.

**Tech Stack:** React 18, TypeScript, Zustand, Tauri 2, Rust, Node test runner.

## Global Constraints

- Preserve all unrelated uncommitted workspace changes.
- Require explicit confirmation before deleting any file or directory.
- Warn when affected tabs contain unsaved changes.
- Never clean frontend state unless the disk deletion succeeds.

---

### Task 1: Define affected-path behavior

**Files:**
- Create: `src/utils/fileTreeActions.ts`
- Create: `tests/file-tree-actions.test.ts`

**Interfaces:**
- Produces: `isPathAffected(candidatePath: string, targetPath: string, targetIsDirectory: boolean): boolean`.

- [ ] Write tests proving exact-file matching, directory descendants, and the `/foo` versus `/foobar` boundary.
- [ ] Run `node --experimental-strip-types --test tests/file-tree-actions.test.ts` and verify the missing module/function failure.
- [ ] Implement normalized separator-aware matching without filesystem access.
- [ ] Re-run the focused test and verify it passes.

### Task 2: Add the backend delete command

**Files:**
- Modify: `src-tauri/src/commands.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src/utils/fileOps.ts`

**Interfaces:**
- Produces: Tauri command `delete_path(path: String) -> Result<(), String>` and frontend `deletePath(path: string): Promise<void>`.

- [ ] Add Rust unit tests that create isolated temporary targets and assert file deletion, recursive directory deletion, and missing-path rejection.
- [ ] Run the focused Cargo tests and verify failure because `delete_path` is absent.
- [ ] Implement `delete_path`, register it, and add the typed frontend wrapper.
- [ ] Re-run focused Cargo tests and verify they pass.

### Task 3: Add menu and confirmation UI

**Files:**
- Modify: `src/components/ContextMenu.tsx`
- Modify: `src/components/FileTree.tsx`
- Create: `src/components/DeletePathDialog.tsx`
- Create: `tests/file-tree-context-menu.test.mjs`

**Interfaces:**
- Consumes: `deletePath`, `revealInFileManager`, `isPathAffected`, and existing `ContextMenu`.
- Produces: node context menu state and `DeletePathDialog` callbacks.

- [ ] Add source-level UI tests for right-click wiring, reveal/delete labels, danger styling, confirmation copy, dirty warning, disk-first deletion, affected-tab closing, refresh-after-success, and visible error handling.
- [ ] Run `node --test tests/file-tree-context-menu.test.mjs` and verify the expected missing-UI failure.
- [ ] Extend `MenuItem` with danger presentation and implement the accessible confirmation dialog.
- [ ] Wire each tree node to open the shared menu, reveal the node, request deletion, call the backend first, close affected tabs, then reload the root tree.
- [ ] Re-run the focused UI test and `node --experimental-strip-types --test tests/file-tree-actions.test.ts` until both pass.

### Task 4: Full verification

**Files:**
- Verify all task files without modifying unrelated files.

- [ ] Run `npm run test:fe`.
- [ ] Run `npm run test:editor-menu` and `npm run test:formatters`.
- [ ] Run the focused Rust command tests.
- [ ] Run `npm run build:fe`.
- [ ] Run `git diff --check` and review `git diff --` for only task-owned changes plus preserved pre-existing edits.
