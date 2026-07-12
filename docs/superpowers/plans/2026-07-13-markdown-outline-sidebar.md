# Markdown Outline Sidebar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a live Markdown heading Outline to the existing left sidebar with a persistent manual file-tree override.

**Architecture:** Parse headings in a pure TypeScript module, render them in a focused Outline component, and let App choose between Outline and FileTree using active-tab language plus a persisted Markdown preference. Reuse the existing editor line-jump state.

**Tech Stack:** React 18, TypeScript, Zustand, CodeMirror 6, Node test runner.

## Global Constraints

- Preserve unrelated uncommitted workspace changes.
- Respect explicit sidebar visibility.
- Persist only the Markdown files/outline preference.
- Do not require an opened folder for Outline.

---

### Task 1: Markdown heading parser

**Files:**
- Create: `src/utils/markdownOutline.ts`
- Create: `tests/markdown-outline.test.ts`

**Interfaces:**
- Produces: `MarkdownOutlineItem` and `parseMarkdownOutline(source: string)`.

- [ ] Add failing tests for ATX, Setext, fence exclusion, closing markers, and one-based lines.
- [ ] Run the focused Node test and verify the missing module failure.
- [ ] Implement the smallest fence-aware line scanner.
- [ ] Re-run the focused test and verify it passes.

### Task 2: Outline and mode controls

**Files:**
- Create: `src/components/SidebarModeToggle.tsx`
- Create: `src/components/MarkdownOutline.tsx`
- Create: `tests/markdown-outline-sidebar.test.mjs`

**Interfaces:**
- `MarkdownOutline` consumes active Markdown content and calls `setPendingGoToLine`.
- `SidebarModeToggle` consumes `mode` and `onChange`.

- [ ] Add failing UI tests for live content parsing, hierarchy indentation, empty state, mode buttons, and line jumps.
- [ ] Run the focused UI test and verify expected assertions fail.
- [ ] Implement both components and rerun the test.

### Task 3: App and FileTree integration

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/FileTree.tsx`
- Modify: `tests/sidebar-visibility.test.mjs`
- Modify: `package.json`

**Interfaces:**
- App persists `markdownSidebarMode`, computes `effectiveSidebarMode`, and renders Outline or FileTree.
- FileTree accepts Outline availability/switch callbacks and renders without a folder.

- [ ] Add failing integration assertions for default Outline, persistence, non-Markdown fallback, no-folder Markdown visibility, and file-tree empty state.
- [ ] Run the focused tests and verify failure.
- [ ] Implement App selection and FileTree mode controls.
- [ ] Add the parser test to `test:fe` and rerun focused tests.

### Task 4: Verification

- [ ] Run `npm run test:fe`, `npm run test:editor-menu`, and `npm run test:formatters`.
- [ ] Run `npm run build:fe` and `git diff --check`.
