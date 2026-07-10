# Global Search Dismiss Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make global search close consistently when the user presses `Escape` or clicks the dedicated backdrop.

**Architecture:** Keep dismissal state changes in the existing Zustand `closeGlobalSearch()` action. Preserve the current window-level `Escape` listener and attach the click dismissal directly to the backdrop sibling, ensuring dialog content never shares the backdrop handler.

**Tech Stack:** React 18, TypeScript, Zustand, Node.js built-in test runner, Vite

## Global Constraints

- Both dismissal paths must call `closeGlobalSearch()` so the query and results are cleared.
- Clicking inside the global search dialog must not close it.
- Do not add runtime or test dependencies for this focused interaction change.
- Preserve unrelated working-tree changes, including the existing `package-lock.json` modification and generated files.

---

### Task 1: Wire and Verify Global Search Dismissal

**Files:**
- Create: `tests/global-search-dismiss.test.mjs`
- Modify: `src/components/GlobalSearch.tsx:174-188`
- Modify: `package.json:8-14`

**Interfaces:**
- Consumes: `useEditorStore((s) => s.closeGlobalSearch): () => void`
- Produces: a dedicated backdrop whose `onClick` invokes `closeGlobalSearch`; an npm `test:fe` command

- [x] **Step 1: Write the failing source-contract test**

Create `tests/global-search-dismiss.test.mjs`:

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/GlobalSearch.tsx', import.meta.url), 'utf8');

test('the dedicated global-search backdrop closes the dialog', () => {
  const backdrop = source.match(/\{\/\* 遮罩 \*\/\}[\s\S]*?<div[\s\S]*?\/>/)?.[0] ?? '';
  assert.match(backdrop, /onClick=\{closeGlobalSearch\}/);
});

test('Escape closes global search through the same action', () => {
  assert.match(source, /if \(e\.key === 'Escape'\)[\s\S]*?closeGlobalSearch\(\)/);
});

test('the dialog body is separate from the backdrop dismissal handler', () => {
  const dialogBody = source.match(/\{\/\* 弹窗主体 \*\/\}[\s\S]*?<div[\s\S]*?>/)?.[0] ?? '';
  assert.doesNotMatch(dialogBody, /onClick=\{closeGlobalSearch\}/);
});
```

Add the test command to `package.json`:

```json
"test:fe": "node --test tests/*.test.mjs"
```

- [x] **Step 2: Run the test and verify the backdrop assertion fails**

Run: `npm run test:fe`

Expected: one failure from `the dedicated global-search backdrop closes the dialog`, showing that the backdrop does not yet contain `onClick={closeGlobalSearch}`; the existing `Escape` assertion passes.

- [x] **Step 3: Attach dismissal directly to the dedicated backdrop**

Replace the root wrapper and backdrop opening markup in `src/components/GlobalSearch.tsx` with:

```tsx
<div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh]">
  {/* 遮罩 */}
  <div
    className="absolute inset-0 bg-black/40 dark:bg-black/50"
    onClick={closeGlobalSearch}
  />
```

Keep the dialog body as the following sibling. Remove its now-unnecessary `onClick={(e) => e.stopPropagation()}` because clicks cannot reach the backdrop sibling.

- [x] **Step 4: Run focused tests and verify all pass**

Run: `npm run test:fe`

Expected: three passing tests and zero failures.

- [x] **Step 5: Run the frontend production build**

Run: `npm run build:fe`

Expected: TypeScript compilation and Vite production build complete successfully.

- [x] **Step 6: Review the focused diff**

Run: `git diff --check && git diff -- src/components/GlobalSearch.tsx tests/global-search-dismiss.test.mjs package.json`

Expected: no whitespace errors; only the backdrop handler, redundant propagation handler removal, test command, and focused tests appear.

- [x] **Step 7: Commit the implementation**

```bash
git add src/components/GlobalSearch.tsx tests/global-search-dismiss.test.mjs package.json
git commit -m "fix: dismiss global search from backdrop"
```
