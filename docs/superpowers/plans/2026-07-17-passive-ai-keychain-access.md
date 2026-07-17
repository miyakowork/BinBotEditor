# Passive AI Keychain Access Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent passive AI UI entry points from reading the macOS Keychain while preserving explicit credential and AI operations.

**Architecture:** Remove `isProviderConfigured` from passive frontend flows. Settings owns a session-only tri-state credential status updated by explicit operations; NewFileDialog and auto rename rely on the real AI request to report `not_configured`.

**Tech Stack:** React 18, TypeScript 5.6, Zustand 5, Tauri 2, Node test runner

## Global Constraints

- Opening AI Settings, switching Provider and opening NewFileDialog must not access Keychain secrets.
- Only explicit save, delete, validation or AI generation operations may access secrets.
- API keys remain exclusively in the operating-system credential store.
- Preserve stale-request guards and safe AI error messages.

---

### Task 1: Passive UI regression contracts

**Files:**
- Modify: `tests/ai/settings-ui.test.mjs`
- Modify: `tests/ai/new-file-dialog.test.mjs`

**Interfaces:**
- Consumes: `Settings` and `NewFileDialog` source contracts
- Produces: regression assertions forbidding `isProviderConfigured` in both passive UI components

- [ ] Replace configured-query assertions with failing assertions that both components omit `isProviderConfigured` and expose lazy credential behavior.
- [ ] Run `node --test tests/ai/settings-ui.test.mjs tests/ai/new-file-dialog.test.mjs` and confirm failures reference the old passive query paths.
- [ ] Keep the failing tests unchanged while implementing Tasks 2 and 3.

### Task 2: Settings lazy credential status

**Files:**
- Modify: `src/components/Settings.tsx`

**Interfaces:**
- Produces: `CredentialStatus = 'unknown' | 'configured' | 'unconfigured'`
- Updates status from `setProviderSecret`, `deleteProviderSecret`, and `validateProvider`

- [ ] Remove configured request refs, refresh effects and `isProviderConfigured` import.
- [ ] Reset status to `unknown` on Provider changes without querying Keychain.
- [ ] Enable explicit validation and deletion in unknown state; map successful validation to configured and `not_configured` errors to unconfigured.
- [ ] Allow auto filename preference independent of passive credential status and explain that the key is checked only during AI use.
- [ ] Run `node --test tests/ai/settings-ui.test.mjs` and confirm it passes.

### Task 3: Lazy new-file and auto-rename generation

**Files:**
- Modify: `src/components/NewFileDialog.tsx`
- Modify: `src/ai/autoRename.ts`
- Modify: `src/App.tsx`
- Modify: `tests/ai/auto-rename.test.ts`
- Modify: `tests/ai/auto-rename-integration.test.mjs`

**Interfaces:**
- NewFileDialog treats a ready catalog as AI-ready until a real request returns `not_configured`
- Auto rename invokes `generateFilenameSuggestion` directly and silently skips `not_configured`

- [ ] Remove passive credential availability effects and retry state from NewFileDialog; retain catalog loading and real-request state.
- [ ] Remove `isProviderConfigured` from the auto-rename dependency interface and App wiring.
- [ ] Add a focused failing test for silent `not_configured` handling, then implement the narrow catch behavior.
- [ ] Run `node --experimental-strip-types --test tests/ai/auto-rename.test.ts` and the focused UI contract tests.

### Task 4: Full verification

**Files:**
- Verify all modified files

**Interfaces:**
- Consumes: completed Tasks 1-3
- Produces: fresh test, build and diff-check evidence

- [ ] Run `npm run test:fe` and require zero failures.
- [ ] Run `npm run build:fe` and require exit code 0.
- [ ] Run `git diff --check` and require no output.
- [ ] Inspect `git diff` to confirm no unrelated changes and no passive `isProviderConfigured` imports remain.
