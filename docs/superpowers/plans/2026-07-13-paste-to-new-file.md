# Paste Text to New File Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Detect high-confidence Java, JavaScript, JSON, or Markdown clipboard text pasted on a non-editable app surface, ask where to save it, and open the saved file.

**Architecture:** Keep recognition and editable-target checks in a small side-effect-free utility. Add one lifecycle-managed paste listener in `App` that orchestrates the existing save picker, disk save, open-file, tab, and file-tree APIs while preventing concurrent save dialogs.

**Tech Stack:** React 18, TypeScript, Tauri 2 dialog/filesystem APIs, Zustand, Node test runner.

## Global Constraints

- Support only Java, JavaScript, JSON, and Markdown.
- Intercept only paste events whose targets are not editable.
- Leave empty, unsupported, and ambiguous text untouched without a notification.
- Require the native save dialog before writing a file.
- Do not add dependencies, settings, or visual UI.

---

### Task 1: Conservative clipboard text recognition

**Files:**
- Create: `src/utils/pasteToFile.ts`
- Create: `tests/paste-to-file.test.ts`

**Interfaces:**
- Produces: `detectPastedFile(text: string): PastedFileType | null`
- Produces: `isEditablePasteTarget(target: EventTarget | null): boolean`
- Produces: `PastedFileType = { language: 'java' | 'javascript' | 'json' | 'markdown'; defaultName: string }`

- [ ] **Step 1: Write failing detector tests**

Add table-driven tests for strict JSON objects/arrays, representative Java declarations, JavaScript module/arrow/declaration syntax, structured Markdown, and rejection of whitespace, JSON scalars, ordinary prose, and ambiguous fragments.

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPastedFile } from '../src/utils/pasteToFile.ts';

test('detects the four supported pasted file types', () => {
  assert.deepEqual(detectPastedFile('{"ok":true}'), { language: 'json', defaultName: 'untitled.json' });
  assert.deepEqual(detectPastedFile('public class Demo { public static void main(String[] args) {} }'), { language: 'java', defaultName: 'untitled.java' });
  assert.deepEqual(detectPastedFile('export const answer = () => 42;'), { language: 'javascript', defaultName: 'untitled.js' });
  assert.deepEqual(detectPastedFile('# Title\n\n- one\n- two'), { language: 'markdown', defaultName: 'untitled.md' });
});

test('rejects empty, scalar, prose, and ambiguous text', () => {
  for (const text of ['', '  \n', 'true', '42', 'ordinary sentence', 'foo(bar);']) {
    assert.equal(detectPastedFile(text), null);
  }
});
```

- [ ] **Step 2: Run detector tests and verify RED**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: FAIL because `src/utils/pasteToFile.ts` does not exist.

- [ ] **Step 3: Implement the minimal conservative detector**

Implement strict JSON object/array detection first, then independent Java and JavaScript structural scores with a unique threshold winner, then Markdown structural scoring. Return `null` for blank, low-confidence, or tied content. Keep the supported descriptor mapping in this module.

```ts
export type PastedFileLanguage = 'java' | 'javascript' | 'json' | 'markdown';
export interface PastedFileType { language: PastedFileLanguage; defaultName: string }
export function detectPastedFile(text: string): PastedFileType | null;
```

- [ ] **Step 4: Run detector tests and verify GREEN**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: all detector tests pass.

- [ ] **Step 5: Add failing editable-target tests**

Use minimal objects with `closest` to cover native controls, `[contenteditable]`, `.cm-content`, a non-editable target, and a non-Element target.

```ts
test('recognizes editable paste targets', () => {
  assert.equal(isEditablePasteTarget({ closest: (selector: string) => selector.includes('input') ? {} : null } as unknown as EventTarget), true);
  assert.equal(isEditablePasteTarget({ closest: () => null } as unknown as EventTarget), false);
  assert.equal(isEditablePasteTarget(null), false);
});
```

- [ ] **Step 6: Run target tests and verify RED**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: FAIL because `isEditablePasteTarget` is not exported.

- [ ] **Step 7: Implement the editable-target helper**

Use an Element-compatible `closest` check without relying on a global DOM `Element` constructor, so the helper stays testable in Node.

```ts
export function isEditablePasteTarget(target: EventTarget | null): boolean {
  const candidate = target as { closest?: (selector: string) => unknown } | null;
  return Boolean(candidate?.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""], .cm-content'));
}
```

- [ ] **Step 8: Run Task 1 tests and verify GREEN**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: all tests pass.

- [ ] **Step 9: Commit Task 1**

```bash
git add src/utils/pasteToFile.ts tests/paste-to-file.test.ts
git commit -m "feat: detect supported pasted text"
```

### Task 2: App-level paste-to-save workflow

**Files:**
- Modify: `src/App.tsx`
- Modify: `tests/paste-to-file.test.ts`

**Interfaces:**
- Consumes: `detectPastedFile(text)` and `isEditablePasteTarget(target)` from Task 1.
- Consumes existing: `pickFileToSave`, `saveFile`, `openFile`, `addTab`, `listDirectory`, `openFolderState`.

- [ ] **Step 1: Write a failing App wiring regression test**

Read `src/App.tsx` and assert it imports both helpers, registers and removes a `paste` listener, reads `text/plain`, skips editable targets, calls `preventDefault` only after successful detection, uses `pickFileToSave(detected.defaultName)`, saves the original clipboard text, opens the saved path, and adds its file data as a tab.

```ts
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.match(appSource, /window\.addEventListener\('paste'/);
assert.match(appSource, /window\.removeEventListener\('paste'/);
assert.match(appSource, /clipboardData\?\.getData\('text\/plain'\)/);
assert.match(appSource, /pickFileToSave\(detected\.defaultName\)/);
assert.match(appSource, /saveFile\(path, text\)/);
```

- [ ] **Step 2: Run the wiring test and verify RED**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: FAIL because `App` has no paste listener.

- [ ] **Step 3: Implement the App paste effect**

Import the two helpers. Add a `useRef(false)` concurrency guard and a `useEffect` whose handler:

```ts
const handlePaste = async (event: ClipboardEvent) => {
  if (pasteSaveInProgress.current || isEditablePasteTarget(event.target)) return;
  const text = event.clipboardData?.getData('text/plain') ?? '';
  const detected = detectPastedFile(text);
  if (!detected) return;
  event.preventDefault();
  pasteSaveInProgress.current = true;
  try {
    const path = await pickFileToSave(detected.defaultName);
    if (!path) return;
    await saveFile(path, text);
    const fileData = await openFile(path);
    addTab(fileData);
    // Refresh only when the saved path is inside the open folder.
  } catch (error) {
    console.error('Failed to create file from pasted text:', error);
  } finally {
    pasteSaveInProgress.current = false;
  }
};
```

Register it with `window.addEventListener('paste', handlePaste)` and remove the same reference in cleanup. Refresh the tree in a nested `try/catch` after the tab is opened so refresh failure does not invalidate the successful save.

- [ ] **Step 4: Run the focused tests and verify GREEN**

Run: `node --experimental-strip-types --test tests/paste-to-file.test.ts`

Expected: all paste-to-file tests pass.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/App.tsx tests/paste-to-file.test.ts
git commit -m "feat: save recognized clipboard text as file"
```

### Task 3: Full regression and build verification

**Files:**
- Modify only files required by failures caused by this feature.

**Interfaces:**
- Consumes the complete feature from Tasks 1 and 2.
- Produces a verified frontend test and build result.

- [ ] **Step 1: Run the complete frontend test suite**

Run: `npm run test:fe`

Expected: exit code 0 with no failed tests.

- [ ] **Step 2: Run formatter regression tests**

Run: `npm run test:formatters`

Expected: exit code 0 with no failed tests.

- [ ] **Step 3: Run the production frontend build**

Run: `npm run build:fe`

Expected: TypeScript and Vite exit code 0. The repository's existing large-chunk warning is informational.

- [ ] **Step 4: Inspect final scope**

Run: `git diff --check && git status --short && git diff --stat HEAD`

Expected: no whitespace errors; only the design, plan, detector/tests, and App integration are changed.

- [ ] **Step 5: Commit any verification-only corrections**

If verification required a feature-scoped correction, stage only those files and commit them with a message describing the correction. If no correction was needed, do not create an empty commit.
