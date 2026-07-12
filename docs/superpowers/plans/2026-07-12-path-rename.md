# Tab and File Tree Rename Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe filesystem rename actions to disk-backed tabs and file-tree files/directories.

**Architecture:** Put validation and path migration in pure TypeScript helpers, filesystem mutation in a Tauri command, and shared interaction in one dialog. Both UI surfaces invoke disk work first, then update tabs and refresh the folder tree.

**Tech Stack:** React 18, TypeScript, Zustand, Tauri 2, Rust, Node test runner.

## Global Constraints

- Preserve unrelated uncommitted workspace changes.
- Never overwrite an existing path.
- Never permit rename input to move a target outside its current parent.
- Disable rename for tabs without a disk path.

---

### Task 1: Pure rename rules

**Files:**
- Create: `src/utils/pathRename.ts`
- Create: `tests/path-rename.test.ts`
- Modify: `src/store/editorStore.ts`

**Interfaces:**
- Produces: `validatePathName`, `migrateRenamedPath`, and store action `renameOpenPaths`.

- [ ] Write failing validation and boundary-safe migration tests.
- [ ] Run the focused Node test and verify the missing module failure.
- [ ] Implement minimal helpers and a store action that preserves tab state while changing path/name/language.
- [ ] Re-run the focused test.

### Task 2: Backend rename

**Files:**
- Modify: `src-tauri/src/commands.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src/utils/fileOps.ts`

**Interfaces:**
- Produces: `rename_path(path: String, new_name: String) -> Result<String, String>` and `renamePath(path, newName)`.

- [ ] Add failing Rust tests for file, directory, invalid-name, and conflict behavior.
- [ ] Run focused Cargo tests and verify missing-command failure.
- [ ] Implement and register the command plus frontend wrapper.
- [ ] Re-run focused Cargo tests.

### Task 3: Shared dialog and both menu integrations

**Files:**
- Create: `src/components/RenamePathDialog.tsx`
- Modify: `src/components/TabBar.tsx`
- Modify: `src/components/FileTree.tsx`
- Create: `tests/path-rename-ui.test.mjs`

**Interfaces:**
- Consumes: rename helper/store action, backend wrapper, folder refresh actions.

- [ ] Add failing source-level tests for dialog validation, both menu items, untitled disabled state, disk-first ordering, path synchronization, and refresh.
- [ ] Run focused UI tests and verify expected assertions fail.
- [ ] Implement the shared dialog and wire both menus.
- [ ] Re-run focused tests.

### Task 4: Verification

- [ ] Run `npm run test:fe`, `npm run test:editor-menu`, and `npm run test:formatters`.
- [ ] Run `cargo test --lib`.
- [ ] Run `npm run build:fe` and `git diff --check`.
