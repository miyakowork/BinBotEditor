# Markdown Toolbar Live Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render a Markdown toolbar for Markdown tabs and move the existing live-preview switch out of the status bar into that toolbar.

**Architecture:** Add a store-independent `MarkdownToolbar` beside `JsonToolbar`. Let `Editor` own the display condition and settings update, while `StatusBar` retains only document status, cursor, encoding, and language controls.

**Tech Stack:** React, TypeScript, Tailwind CSS, Node test runner.

## Global Constraints

- Reuse `settings.markdownLivePreview` and `updateSetting`; do not introduce a second preview state.
- Use `FocusSafeButton` with `restoreFocus="editor"` and `aria-pressed`.
- Do not change JSON toolbar behavior.

---

### Task 1: Lock the Markdown toolbar UI contract

**Files:**
- Create: `tests/markdown-toolbar-ui.test.mjs`
- Modify: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Consumes: `Editor`, `StatusBar`, and the planned `MarkdownToolbar` source files.
- Produces: regression coverage for display conditions, settings wiring, migrated status-bar action, and focus-safe controls.

- [x] **Step 1: Write failing source-contract tests**

Assert that `Editor` renders `MarkdownToolbar` only for `language === 'markdown'`, passes `mdLivePreview`, and toggles it through `updateSetting`. Assert `StatusBar` no longer imports preview icons or renders the preview button. Assert the new toolbar uses `FocusSafeButton`, `restoreFocus="editor"`, and `aria-pressed`.

- [x] **Step 2: Verify the tests fail for the missing component and old status-bar button**

Run: `node --test tests/markdown-toolbar-ui.test.mjs`

Expected: failure because `MarkdownToolbar.tsx` is missing and `StatusBar.tsx` still owns the preview action.

### Task 2: Implement and verify the toolbar migration

**Files:**
- Create: `src/components/MarkdownToolbar.tsx`
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/StatusBar.tsx`
- Modify: `tests/focus-safe-interactions.test.mjs`

**Interfaces:**
- Consumes: `livePreviewEnabled: boolean`, `onToggleLivePreview: () => void`.
- Produces: a Markdown-only toolbar with a live-preview toggle.

- [x] **Step 1: Add the minimal Markdown toolbar component**

Create a blue-accented toolbar parallel to `JsonToolbar`, with a `MARKDOWN` badge and one toggle button whose visible text, title, and `aria-pressed` reflect the current state.

- [x] **Step 2: Wire the toolbar through Editor**

Select `updateSetting` from `useSettingsStore`, render the toolbar when `activeTab?.language === 'markdown'`, and toggle `markdownLivePreview` using the current setting value.

- [x] **Step 3: Remove the old status-bar entry**

Delete the preview icon imports, settings selectors, and Markdown-only button from `StatusBar` without changing its remaining controls.

- [x] **Step 4: Verify focused and full behavior**

Run: `node --test tests/markdown-toolbar-ui.test.mjs`

Run: `npm run test:fe`

Run: `npm run test:focus-policy`

Run: `npm run build:fe`

Run: `git diff --check`

Expected: all commands exit successfully.
