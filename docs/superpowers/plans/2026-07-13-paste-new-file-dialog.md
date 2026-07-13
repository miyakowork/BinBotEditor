# Paste New File Dialog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Route recognized clipboard text through the existing in-app New File dialog instead of the native save panel.

**Architecture:** Extend `NewFileDialog` with optional initial filename/language props. Keep a pending pasted-file payload in `App`, open the shared dialog from the paste listener, and consume the payload in the existing confirmation flow so normal New File remains empty while pasted creation preserves clipboard content.

**Tech Stack:** React 18, TypeScript, Tauri filesystem APIs, Node test runner.

## Global Constraints

- Reuse the existing visual layout and focus behavior.
- Keep the detected language editable.
- Preserve ordinary New File defaults and empty content.
- Never open the native save panel for recognized paste.
- Preserve pasted content in the in-memory fallback if disk creation fails.

---

### Task 1: Configurable New File dialog defaults

**Files:**
- Modify: `src/components/NewFileDialog.tsx`
- Modify: `tests/new-file-language-dropdown.test.mjs`

**Interfaces:**
- Produces optional props `initialBaseName?: string` and `initialLanguage?: string`.
- Existing callers require no changes because defaults remain `untitled` and `markdown`.

- [ ] **Step 1: Write failing source regression assertions**

Assert the props interface exposes both initial values and component state uses them with defaults:

```js
assert.match(source, /initialBaseName\?: string/);
assert.match(source, /initialLanguage\?: string/);
assert.match(source, /initialBaseName = 'untitled'/);
assert.match(source, /initialLanguage = 'markdown'/);
assert.match(source, /useState\(initialBaseName\)/);
assert.match(source, /useState\(initialLanguage\)/);
```

- [ ] **Step 2: Verify RED**

Run: `node --test tests/new-file-language-dropdown.test.mjs`

Expected: FAIL because the optional props do not exist.

- [ ] **Step 3: Implement configurable defaults**

Extend `NewFileDialogProps`, destructure the two props with existing defaults, and initialize `baseName` and `selectedLang` from them. Do not change the language dropdown or extension derivation.

- [ ] **Step 4: Verify GREEN**

Run: `node --test tests/new-file-language-dropdown.test.mjs`

Expected: all tests pass.

### Task 2: Shared dialog paste creation flow

**Files:**
- Modify: `src/App.tsx`
- Modify: `tests/paste-to-file.test.ts`

**Interfaces:**
- Consumes `NewFileDialog.initialBaseName` and `NewFileDialog.initialLanguage` from Task 1.
- Adds App state `pendingPastedFile: { content: string; language: string } | null`.
- Reuses `handleNewFileConfirm(name, language, dir)` for normal and pasted creation.

- [ ] **Step 1: Replace the native-save assertions with failing shared-dialog assertions**

Assert the paste handler stores `{ content: text, language: detected.language }`, opens `NewFileDialog`, does not call `pickFileToSave(detected.defaultName)`, passes `initialBaseName="untitled"` and the detected language, uses pending content for `createFile`, preserves it in the fallback tab, and clears pending state on normal open and cancel.

```ts
assert.doesNotMatch(pasteHandler, /pickFileToSave/);
assert.match(pasteHandler, /setPendingPastedFile\(\{ content: text, language: detected\.language \}\)/);
assert.match(appSource, /initialLanguage=\{pendingPastedFile\?\.language \?\? 'markdown'\}/);
assert.match(appSource, /createFile\(currentPath, content\)/);
assert.match(appSource, /addTab\(\{ name, path: null, content, language \}\)/);
```

- [ ] **Step 2: Verify RED**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: FAIL because paste still invokes the native save picker.

- [ ] **Step 3: Implement pending pasted-file state and paste listener**

Add:

```ts
const [pendingPastedFile, setPendingPastedFile] = useState<{
  content: string;
  language: string;
} | null>(null);
```

In `handlePaste`, after detection and `preventDefault`, resolve the same default folder as normal New File, store the pending payload, set the directory, and open the dialog. Retain `pasteSaveInProgress` around folder preparation and remove all native save/write/open work from this handler.

- [ ] **Step 4: Generalize confirmation and cancellation**

At confirmation start, capture `const content = pendingPastedFile?.content ?? ''`, clear the pending state, and use `content` in both `createFile` and fallback `addTab`. Before ordinary New File opens, clear pending state. Add one cancellation callback that clears both dialog-open and pending state.

Render:

```tsx
<NewFileDialog
  onConfirm={handleNewFileConfirm}
  onCancel={handleNewFileCancel}
  defaultDir={newFileDir}
  initialBaseName="untitled"
  initialLanguage={pendingPastedFile?.language ?? 'markdown'}
/>
```

- [ ] **Step 5: Verify focused tests GREEN**

Run: `node --test tests/new-file-language-dropdown.test.mjs && node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: all focused tests pass.

### Task 3: Verification and commit

**Files:**
- Modify only the files above plus feature documentation.

**Interfaces:**
- Produces a verified and committed correction on current `main`.

- [ ] **Step 1: Run frontend regressions**

Run: `npm run test:fe`

Expected: exit code 0.

- [ ] **Step 2: Run formatter regressions and production build**

Run: `npm run test:formatters` and `npm run build:fe`

Expected: exit code 0; existing dependency and chunk-size warnings are informational.

- [ ] **Step 3: Inspect and commit**

Run: `git diff --check && git status --short`

Commit only the plan, component, App, and regression tests with:

```bash
git add docs/superpowers/plans/2026-07-13-paste-new-file-dialog.md src/components/NewFileDialog.tsx src/App.tsx tests/new-file-language-dropdown.test.mjs tests/paste-to-file.test.ts
git commit -m "fix: reuse new file dialog for pasted text"
```
