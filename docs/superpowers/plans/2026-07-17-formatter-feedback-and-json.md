# Formatter Feedback and JSON Formatting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make JSON formatting visibly multiline, connect the advertised `⌥⇧F` shortcut, and provide reliable progress and error feedback for every formatting entry point.

**Architecture:** Extend the existing `FormatRequest` envelope with editor indentation width and keep all engines behind `formatSource`. Add a small pure feedback mapper plus a store-independent status component, while `Editor` continues to own request concurrency, stale-result validation, focus restoration, and transient status lifetime.

**Tech Stack:** React, TypeScript, CodeMirror 6, Prettier standalone worker, Node test runner.

## Global Constraints

- Keep the approved formatter language registry unchanged.
- JSON must expand short objects and arrays into multiline output.
- JSON indentation follows the current editor `tabSize` setting.
- `⌥⇧F`, JSON toolbar, and context menu reuse the same `handleFormat` path.
- Do not weaken request ID, tab ID, document snapshot, view identity, or focus-policy guards.
- Formatter progress and failures must be visible for every language.

---

### Task 1: Make JSON formatting multiline and indentation-aware

**Files:**
- Modify: `src/formatters/types.ts`
- Modify: `src/formatters/prettierEngine.ts`
- Modify: `src/formatters/formatter.worker.ts`
- Modify: `src/components/Editor.tsx`
- Modify: `tests/formatters/embedded-engines.test.ts`
- Modify: `tests/formatters/browser-worker-runtime.test.ts`
- Modify: `tests/json-toolbar-ui.test.mjs`

**Interfaces:**
- Produces: optional `FormatRequest.tabWidth: number` passed unchanged through `FormatterWorkerClient` to `formatWithPrettier(text, language, range, tabWidth)`.
- Consumes: `tabSize` from `useSettingsStore` in `Editor`.

- [x] **Step 1: Write failing JSON formatter tests**

Update the embedded-engine JSON case to call:

```ts
await formatWithPrettier('{"a":1,"b":[2,3]}', 'json', undefined, 4)
```

and expect:

```json
{
    "a": 1,
    "b": [
        2,
        3
    ]
}
```

Extend the emitted-worker test so its JSON request includes `tabWidth: 4` and asserts multiline output. Extend the JSON toolbar source test to assert that `Editor` forwards `tabWidth: tabSize`.

- [x] **Step 2: Run focused tests and verify RED**

Run:

```bash
node --experimental-strip-types --test tests/formatters/embedded-engines.test.ts tests/formatters/browser-worker-runtime.test.ts
node --test tests/json-toolbar-ui.test.mjs
```

Expected: failures because `formatWithPrettier` has no indentation parameter and JSON still uses the default print width.

- [x] **Step 3: Extend the formatter request and Prettier options**

Add to `FormatRequest`:

```ts
tabWidth?: number;
```

Change the formatter signature to:

```ts
export async function formatWithPrettier(
  text: string,
  language: SupportedFormatLanguage,
  range?: FormatRange,
  tabWidth = 2,
): Promise<string>
```

Pass these options to Prettier:

```ts
tabWidth,
...(language === 'json' ? { printWidth: 1 } : {}),
```

In `formatter.worker.ts`, call:

```ts
formatted = await formatWithPrettier(
  request.text,
  request.language,
  request.range,
  request.tabWidth,
);
```

In `Editor.handleFormat`, include `tabWidth: tabSize` in the request.

- [x] **Step 4: Run focused tests and verify GREEN**

Run the commands from Step 2. Expected: all focused tests pass and the JSON fixture is multiline with four-space indentation.

### Task 2: Add shared formatter feedback and connect the shortcut

**Files:**
- Create: `src/components/FormatterStatus.tsx`
- Create: `tests/formatter-feedback-ui.test.mjs`
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/JsonToolbar.tsx`
- Modify: `src/editor/contextMenuActions.ts`
- Modify: `tests/editor-context-menu-actions.test.ts`
- Modify: `tests/json-toolbar-ui.test.mjs`

**Interfaces:**
- Produces: `FormatFeedback`, `formatErrorMessage(error)`, and `<FormatterStatus status={...} />`.
- Consumes: the existing `FormatterError.code`, `handleFormat`, and `FocusSafeButton` patterns.

- [x] **Step 1: Write failing feedback mapper tests**

Add these exact expectations to `tests/editor-context-menu-actions.test.ts` or a focused TypeScript test:

```ts
assert.equal(formatErrorMessage({ code: 'unsupported' }), '当前语言暂不支持格式化');
assert.equal(formatErrorMessage({ code: 'timeout' }), '格式化超时，请重试');
assert.equal(formatErrorMessage({ code: 'parse' }), '内容存在语法错误，无法格式化');
assert.equal(formatErrorMessage({ code: 'engine' }), '格式化引擎暂时不可用，请重试');
assert.equal(formatErrorMessage(new Error('private source')), '格式化失败，请检查内容');
```

The fallback assertion must prove private error text is not exposed.

- [x] **Step 2: Write the failing UI contract test**

Create `tests/formatter-feedback-ui.test.mjs` and assert:

```js
assert.match(editorSource, /setFormatStatus\(\{ tone: 'progress', message: '正在格式化…' \}\)/);
assert.match(editorSource, /message: result\.edits\.length > 0 \? '格式化完成' : '内容已是规范格式'/);
assert.match(editorSource, /window\.addEventListener\('keydown',[\s\S]*?true\)/);
assert.match(editorSource, /event\.code === 'KeyF'[\s\S]*?event\.altKey[\s\S]*?event\.shiftKey/);
assert.match(editorSource, /formatActionRef\.current\(false\)/);
assert.match(editorSource, /格式化（当前语言暂不支持）/);
assert.match(editorSource, /<FormatterStatus status=\{formatStatus\}/);
assert.match(toolbarSource, /formatting: boolean/);
assert.match(toolbarSource, /disabled=\{formatting\}/);
assert.match(toolbarSource, /formatting \? '正在格式化…' : '格式化'/);
```

- [x] **Step 3: Run feedback tests and verify RED**

Run:

```bash
npm run test:editor-menu
node --test tests/formatter-feedback-ui.test.mjs tests/json-toolbar-ui.test.mjs
```

Expected: failures because no shared feedback mapper, status component, shortcut, or busy toolbar state exists.

- [x] **Step 4: Implement the safe feedback mapper**

Keep the safe mapper with the existing editor action guards in `src/editor/contextMenuActions.ts`:

```ts
export type FormatFeedback = {
  tone: 'progress' | 'success' | 'info' | 'error';
  message: string;
} | null;

export function formatErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';
  if (code === 'unsupported') return '当前语言暂不支持格式化';
  if (code === 'timeout') return '格式化超时，请重试';
  if (code === 'parse') return '内容存在语法错误，无法格式化';
  if (code === 'engine') return '格式化引擎暂时不可用，请重试';
  return '格式化失败，请检查内容';
}
```

Create `FormatterStatus.tsx` as a compact `role="status"`, `aria-live="polite"` row with progress, success/info, and error colors. It receives only `status: FormatFeedback` and renders nothing when status is null.

- [x] **Step 5: Unify Editor formatting state**

Add `formatStatus`, `formatStatusTimer`, and `formatActionRef` to `Editor`. At request start, clear the old timer and publish progress. After a current result, publish success or no-change; on error, publish `formatErrorMessage(error)`. Clear settled feedback after 2400 ms, but never arm the timer for progress.

Render `<FormatterStatus status={formatStatus} />` below the language toolbar and above the editor host. Remove formatter success/error use of `showJsonStatus`; other JSON actions keep their existing JSON-specific status.

- [x] **Step 6: Connect `⌥⇧F` and unsupported-language copy**

Keep `formatActionRef.current = handleFormat` current on every render. Register one capture-phase window keydown listener that matches only:

```ts
event.code === 'KeyF'
  && event.altKey
  && event.shiftKey
  && !event.metaKey
  && !event.ctrlKey
```

Prevent default and call `formatActionRef.current(false)`. In the context menu, use “正在格式化…” while busy and “格式化（当前语言暂不支持）” when the active language is outside `FORMATTER_SPECS`.

- [x] **Step 7: Add JSON toolbar busy state**

Add `formatting: boolean` to `JsonToolbarProps`. Disable its format button and render “正在格式化…” while true. Pass `isFormatting` from `Editor`; preserve all other JSON action behavior.

- [x] **Step 8: Run focused tests and verify GREEN**

Run the commands from Step 3. Expected: all feedback, menu, toolbar, and shortcut tests pass.

### Task 3: Full verification and local main commit

**Files:**
- Modify: `docs/superpowers/plans/2026-07-17-formatter-feedback-and-json.md`
- Test: all files changed in Tasks 1 and 2.

**Interfaces:**
- Consumes: completed formatter behavior and UI feedback changes.
- Produces: one verified local `main` commit; no push or release.

- [x] **Step 1: Run complete verification**

```bash
npm run test:formatters
npm run test:editor-menu
npm run test:fe
npm run test:focus-policy
npm run build:fe
git diff --check
```

Expected: every command exits successfully with zero failures.

- [x] **Step 2: Review the final diff**

Confirm the formatter registry keys are unchanged, no raw engine error content is rendered, and the shortcut uses the same `handleFormat` path as the toolbar and context menu.

- [x] **Step 3: Commit**

```bash
git add src/formatters src/editor src/components/Editor.tsx src/components/JsonToolbar.tsx tests/formatters tests/editor-context-menu-actions.test.ts tests/json-toolbar-ui.test.mjs tests/formatter-feedback-ui.test.mjs docs/superpowers/plans/2026-07-17-formatter-feedback-and-json.md
git commit -m "fix: make formatter actions visible and reliable"
```
