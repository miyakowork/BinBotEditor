# Common Tools Tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add independently stateful Common Tools tabs for timestamp conversion, date-time formatting, and safe local cURL parsing, with a configurable default-five limit and an explicit force-create flow.

**Architecture:** Extend the editor tab model into a `FileTab | ToolTab` discriminated union while keeping shared activation, closing, and reordering behavior. Pure time and cURL utilities own parsing and formatting; Zustand owns each tool tab's in-memory inputs; React renders a dedicated tool workspace and a focus-safe limit dialog. Session persistence filters out all tool tabs and sensitive tool input.

**Tech Stack:** React 18, TypeScript, Zustand, Tailwind CSS, Lucide icons, Node test runner, Tauri WebView.

## Global Constraints

- Each left-toolbar activation creates a new tool tab; existing tool tabs are never reused automatically.
- Only tool tabs count toward `maxToolTabs`; the default is 5 and the accepted range is 1-20.
- Reaching or exceeding the limit offers `取消`, `强制新增`, and `前往设置`; no existing tab is closed automatically.
- A forced creation bypasses the limit once and does not change `maxToolTabs`.
- Tool tabs and their inputs are memory-only and must never enter `editorSession`, settings, logs, or disk.
- cURL parsing is local text parsing only; never execute a shell command or issue a network request.
- Existing file save, close-confirmation, session restore, drag reorder, keyboard navigation, and focus-safe behavior must remain intact.
- Do not add a runtime dependency.

---

### Task 1: Pure Time Conversion and Formatting

**Files:**
- Create: `src/tools/timeTools.ts`
- Create: `tests/time-tools.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `parseTimestamp(input: string): ToolResult<ParsedTimestamp>`.
- Produces: `formatDateTime(input: string, preset: DateTimePreset): ToolResult<string>`.
- Produces: `DateTimePreset = 'local-date-time' | 'iso' | 'date' | 'time'`.
- Produces: `ToolResult<T> = { ok: true; value: T } | { ok: false; error: string }`.

- [ ] **Step 1: Write failing time-tool tests**

Create table-driven tests covering second and millisecond timestamps, the exact `100_000_000_000` threshold, ISO/local/date/time output presets, strict `YYYY-MM-DD HH:mm:ss` parsing, ISO input, timestamp input, invalid calendar dates, decimals, blank input, and out-of-range values.

```ts
test('detects seconds below the threshold and milliseconds at the threshold', () => {
  assert.equal(parseTimestamp('1710000000').ok, true);
  assert.equal(parseTimestamp('1710000000000').ok, true);
  assert.equal(parseTimestamp('99999999999').ok && parseTimestamp('99999999999').value.unit, 'seconds');
  assert.equal(parseTimestamp('100000000000').ok && parseTimestamp('100000000000').value.unit, 'milliseconds');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --experimental-strip-types --test tests/time-tools.test.ts`

Expected: FAIL because `src/tools/timeTools.ts` does not exist.

- [ ] **Step 3: Implement deterministic time helpers**

Implement integer validation, the threshold rule, `Date` range checking, zero-padded local formatting, strict round-trip validation for local calendar input, and preset formatting. Do not use locale-dependent parsing for the strict local form.

```ts
export type ToolResult<T> = { ok: true; value: T } | { ok: false; error: string };
export type DateTimePreset = 'local-date-time' | 'iso' | 'date' | 'time';

export interface ParsedTimestamp {
  unit: 'seconds' | 'milliseconds';
  milliseconds: number;
  local: string;
  iso: string;
}

export function parseTimestamp(input: string): ToolResult<ParsedTimestamp>;
export function formatDateTime(input: string, preset: DateTimePreset): ToolResult<string>;
```

- [ ] **Step 4: Add the test to `test:fe` and verify GREEN**

Append `tests/time-tools.test.ts` to the TypeScript test command in `package.json`.

Run: `node --experimental-strip-types --test tests/time-tools.test.ts`

Expected: all time-tool tests PASS.

- [ ] **Step 5: Commit the pure time-tool slice**

```bash
git add package.json src/tools/timeTools.ts tests/time-tools.test.ts
git commit -m "feat: add common time utilities"
```

---

### Task 2: Safe Local cURL Parser

**Files:**
- Create: `src/tools/curlParser.ts`
- Create: `tests/curl-parser.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `ToolResult<T>` from `src/tools/timeTools.ts`.
- Produces: `parseCurlCommand(input: string): ToolResult<ParsedCurl>`.
- Produces: `tokenizeCurlCommand(input: string): ToolResult<string[]>`.

- [ ] **Step 1: Write failing tokenizer and parser tests**

Cover single/double quotes, escaped characters, backslash-newline continuation, malformed quotes, missing option values, missing URL, positional URL, `--url`, `-X`/`--request`, inferred POST for data, repeated headers, `-d`, `--data`, `--data-raw`, `--data-binary`, query extraction, and unsupported-option warnings.

```ts
test('parses a quoted multiline JSON request without executing it', () => {
  const result = parseCurlCommand(
    "curl 'https://example.test/api?q=one' -H 'Authorization: Bearer secret' --data-raw '{\"name\":\"BinBot\"}'",
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.method, 'POST');
  assert.deepEqual(result.value.query, [{ name: 'q', value: 'one' }]);
  assert.equal(result.value.headers[0].name, 'Authorization');
  assert.equal(result.value.body, '{\"name\":\"BinBot\"}');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --experimental-strip-types --test tests/curl-parser.test.ts`

Expected: FAIL because `src/tools/curlParser.ts` does not exist.

- [ ] **Step 3: Implement tokenizer and structured parser**

Use a state machine over plain text. Do not use `eval`, `Function`, Node child processes, Tauri commands, or network APIs.

```ts
export interface ParsedCurl {
  method: string;
  url: string;
  query: Array<{ name: string; value: string }>;
  headers: Array<{ name: string; value: string }>;
  body: string | null;
  warnings: string[];
}

export function tokenizeCurlCommand(input: string): ToolResult<string[]>;
export function parseCurlCommand(input: string): ToolResult<ParsedCurl>;
```

Require the first token to be `curl` or a path ending in `/curl`. Consume the supported option/value pairs, preserve repeated headers, collect unknown flags as warnings, and reject structural ambiguity rather than returning a partial request.

- [ ] **Step 4: Add the test to `test:fe` and verify GREEN**

Append `tests/curl-parser.test.ts` to the TypeScript test command in `package.json`.

Run: `node --experimental-strip-types --test tests/curl-parser.test.ts`

Expected: all cURL tests PASS.

- [ ] **Step 5: Commit the pure cURL slice**

```bash
git add package.json src/tools/curlParser.ts tests/curl-parser.test.ts
git commit -m "feat: add safe curl parser"
```

---

### Task 3: Discriminated File and Tool Tab Model

**Files:**
- Modify: `src/types.ts`
- Modify: `src/store/editorStore.ts`
- Modify: `src/utils/sessionRestore.ts`
- Create: `src/tools/toolTabs.ts`
- Create: `tests/tool-tabs.test.ts`
- Create: `tests/tool-tab-session.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Produces: `Tab = FileTab | ToolTab`, `isFileTab`, and `isToolTab`.
- Produces: `ToolKind = 'timestamp' | 'date-time' | 'curl'` and `ToolTabState`.
- Produces: `createToolTab(tabs: Tab[]): ToolTab` and `updateToolTabState(id, patch)` store action.
- Preserves: existing `addTab(...)` call sites by continuing to accept file data without an explicit `kind`.

- [ ] **Step 1: Write failing model, numbering, state-isolation, and session tests**

Tests must prove that file tabs receive `kind: 'file'`, tool numbering uses the lowest available positive integer, each tool tab owns a fresh nested state object, updates affect only the target tool tab, and `saveSession` excludes tool tabs and all sensitive cURL input.

```ts
test('uses the lowest available tool number and independent state', () => {
  const first = createToolTab([]);
  const third = createToolTab([{ ...first, toolNumber: 1 }, { ...first, id: 'tool-3', toolNumber: 3 }]);
  assert.equal(third.toolNumber, 2);
  assert.notEqual(first.state, third.state);
});
```

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `node --experimental-strip-types --test tests/tool-tabs.test.ts && node --test tests/tool-tab-session.test.mjs`

Expected: FAIL because the union, helpers, and actions do not exist.

- [ ] **Step 3: Define the union and tool state**

```ts
export interface BaseTab { id: string; name: string; kind: 'file' | 'tools' }
export interface FileTab extends BaseTab {
  kind: 'file'; path: string | null; content: string; language: string;
  isDirty: boolean; isMissing: boolean; cursorLine: number; cursorCol: number;
}
export interface ToolTabState {
  activeTool: 'timestamp' | 'date-time' | 'curl';
  timestampInput: string;
  dateTimeInput: string;
  dateTimePreset: DateTimePreset;
  curlInput: string;
}
export interface ToolTab extends BaseTab {
  kind: 'tools'; toolNumber: number; state: ToolTabState;
}
export type Tab = FileTab | ToolTab;
export const isFileTab = (tab: Tab | undefined): tab is FileTab => tab?.kind === 'file';
export const isToolTab = (tab: Tab | undefined): tab is ToolTab => tab?.kind === 'tools';
```

- [ ] **Step 4: Implement tool-tab creation and guarded store mutations**

Add `addToolTab(): string`, `updateToolTabState(id, patch): void`, and `getActiveFileTab(): FileTab | undefined`. Guard every file-only store mutation with `isFileTab`. Keep close, activation, and reordering generic. Filter `saveSession` with `isFileTab` before mapping. If the active tab is a file, persist its filtered index; if a tool is active, persist index 0 when at least one file remains and `-1` only when there are no files.

- [ ] **Step 5: Update restore typing and verify GREEN**

Session restore continues to construct only file tabs. Run:

`node --experimental-strip-types --test tests/tool-tabs.test.ts && node --test tests/tool-tab-session.test.mjs && npm run build:fe`

Expected: focused tests PASS and TypeScript build succeeds after all current file-only consumers are narrowed or switched to `getActiveFileTab`.

- [ ] **Step 6: Commit the tab-model slice**

```bash
git add package.json src/types.ts src/store/editorStore.ts src/utils/sessionRestore.ts src/tools/toolTabs.ts tests/tool-tabs.test.ts tests/tool-tab-session.test.mjs
git commit -m "refactor: distinguish file and tool tabs"
```

---

### Task 4: Configurable Tool-Tab Limit and Dialog

**Files:**
- Modify: `src/store/settingsStore.ts`
- Modify: `src/components/Settings.tsx`
- Create: `src/components/ToolTabLimitDialog.tsx`
- Create: `src/utils/toolTabLimit.ts`
- Create: `tests/tool-tab-limit.test.ts`
- Create: `tests/tool-tab-settings-ui.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Produces: `MIN_TOOL_TABS = 1`, `MAX_TOOL_TABS = 20`, `DEFAULT_MAX_TOOL_TABS = 5`.
- Produces: `normalizeMaxToolTabs(value: unknown): number`.
- Produces: `ToolTabLimitDialog({ count, limit, onCancel, onForceCreate, onOpenSettings })`.
- Extends: `openSettings(category?: 'ai' | 'ui', target?: 'max-tool-tabs')`.

- [ ] **Step 1: Write failing normalization and UI contract tests**

Cover absent, fractional, string, NaN, below-minimum, and above-maximum values. Source-level UI tests assert the setting label/range, focus target, exact dialog copy, three buttons, `useTemporaryFocus`, and focus-safe controls.

```ts
test('normalizes the configured tool-tab limit', () => {
  assert.equal(normalizeMaxToolTabs(undefined), 5);
  assert.equal(normalizeMaxToolTabs(0), 1);
  assert.equal(normalizeMaxToolTabs(6.8), 6);
  assert.equal(normalizeMaxToolTabs(99), 20);
});
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `node --experimental-strip-types --test tests/tool-tab-limit.test.ts && node --test tests/tool-tab-settings-ui.test.mjs`

Expected: FAIL because the setting and dialog do not exist.

- [ ] **Step 3: Implement normalized settings persistence**

Add `maxToolTabs: number` to `EditorSettings`, default it to 5, normalize during load and `updateSetting`, and persist migrated values. Extend Settings' initial category/target state so `openSettings('ui', 'max-tool-tabs')` opens Interface and focuses a `CustomNumberInput` labeled `工具 Tab 数量上限` with min 1 and max 20.

- [ ] **Step 4: Implement the focus-safe limit dialog**

Render the exact current-count and limit text, neutral initial dialog focus, and `取消`, `强制新增`, `前往设置` actions using `FocusSafeBackdrop`, `FocusSafeButton`, and `useTemporaryFocus`.

- [ ] **Step 5: Verify GREEN and commit**

Run: `node --experimental-strip-types --test tests/tool-tab-limit.test.ts && node --test tests/tool-tab-settings-ui.test.mjs tests/focus-policy-audit.test.mjs`

Expected: all focused and focus-policy tests PASS.

```bash
git add package.json src/store/settingsStore.ts src/components/Settings.tsx src/components/ToolTabLimitDialog.tsx src/utils/toolTabLimit.ts tests/tool-tab-limit.test.ts tests/tool-tab-settings-ui.test.mjs
git commit -m "feat: configure tool tab limits"
```

---

### Task 5: Common Tools Workspace UI

**Files:**
- Create: `src/components/CommonToolsPage.tsx`
- Create: `src/components/ToolStatusBar.tsx`
- Create: `src/utils/copyText.ts`
- Create: `tests/common-tools-ui.test.mjs`

**Interfaces:**
- Consumes: `ToolTab`, `updateToolTabState`, `parseTimestamp`, `formatDateTime`, and `parseCurlCommand`.
- Produces: `CommonToolsPage({ tab }: { tab: ToolTab })`.
- Produces: `ToolStatusBar({ tab }: { tab: ToolTab })`.

- [ ] **Step 1: Write failing source-level workspace tests**

Assert three focus-safe tool selectors, controlled per-tab inputs, four date presets, inline error roles, local/UTC timestamp outputs, structured cURL Method/URL/Query/Headers/Body sections, warning rendering, formatted-JSON copy, and no execution/network/Tauri APIs.

- [ ] **Step 2: Run the UI test and verify RED**

Run: `node --test tests/common-tools-ui.test.mjs`

Expected: FAIL because the workspace components do not exist.

- [ ] **Step 3: Implement the workspace**

Use a compact three-button selector at the top, a centered `max-w-5xl` content column, shared violet focus/active styling, labeled textareas/inputs, monospace output surfaces, and small copy buttons. Derive parse results with `useMemo`; write only controlled input and selection state back to the target `ToolTab`.

```tsx
const result = useMemo(() => parseCurlCommand(tab.state.curlInput), [tab.state.curlInput]);
const update = (patch: Partial<ToolTabState>) => updateToolTabState(tab.id, patch);
```

`copyText` wraps `navigator.clipboard.writeText` and returns a boolean so the page can show a short success or failure message without logging copied content.

- [ ] **Step 4: Implement the tool status bar and verify GREEN**

The status bar displays the tab name on the left and `本地工具 · 输入不会保存` on the right. It has no file language selector or cursor values.

Run: `node --test tests/common-tools-ui.test.mjs tests/focus-policy-audit.test.mjs`

Expected: all workspace and focus-policy tests PASS.

- [ ] **Step 5: Commit the workspace slice**

```bash
git add src/components/CommonToolsPage.tsx src/components/ToolStatusBar.tsx src/utils/copyText.ts tests/common-tools-ui.test.mjs
git commit -m "feat: build common tools workspace"
```

---

### Task 6: Toolbar, Tab Bar, Limit Flow, and Main-Area Integration

**Files:**
- Modify: `src/components/Toolbar.tsx`
- Modify: `src/components/TabBar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/StatusBar.tsx`
- Create: `tests/common-tools-integration.test.mjs`

**Interfaces:**
- Consumes: `addToolTab`, `isFileTab`, `isToolTab`, `maxToolTabs`, `ToolTabLimitDialog`, `CommonToolsPage`, and `ToolStatusBar`.
- Extends: `ToolbarProps` with `onOpenTools?: () => void`.

- [ ] **Step 1: Write failing integration source tests**

Assert the toolbox icon is directly after open-folder, every below-limit activation calls `addToolTab`, at/over-limit activation opens the dialog, force calls `addToolTab` without changing settings, Settings opens at the max-tool target, tool tabs receive toolbox icons and no file-only context actions, tool close bypasses unsaved confirmation, and main/status rendering switches on `kind`.

- [ ] **Step 2: Run integration tests and verify RED**

Run: `node --test tests/common-tools-integration.test.mjs`

Expected: FAIL because App and toolbar integration do not exist.

- [ ] **Step 3: Wire toolbar creation and the limit dialog**

In App, count `tabs.filter(isToolTab)`. If count is below the normalized setting, call `addToolTab`; otherwise store `{ count, limit }` dialog state. Force-create closes the dialog and calls `addToolTab`; open-settings closes the dialog and calls `openSettings('ui', 'max-tool-tabs')`.

- [ ] **Step 4: Guard file-only App behavior**

Use `isFileTab` for Markdown/sidebar derivation, drag-and-drop file handling, external-file checks, auto-save, save/save-as, pending-new-file state, outline rendering, and close confirmation. Tool tabs close immediately and remain in shared close ordering.

- [ ] **Step 5: Render tool tabs and workspace**

TabBar uses the Lucide `Wrench` icon for a `ToolTab`, omits rename/reveal actions for it, and includes it in shared close menus and drag reorder. App renders `Editor + StatusBar` only for `FileTab`, and `CommonToolsPage + ToolStatusBar` for `ToolTab`.

- [ ] **Step 6: Verify GREEN and commit**

Run: `node --test tests/common-tools-integration.test.mjs tests/tab-close-confirmation.test.mjs tests/tab-drag-reordering.test.mjs tests/focus-policy-audit.test.mjs && npm run build:fe`

Expected: all focused regressions PASS and the frontend production build succeeds.

```bash
git add src/components/Toolbar.tsx src/components/TabBar.tsx src/App.tsx src/components/StatusBar.tsx tests/common-tools-integration.test.mjs
git commit -m "feat: integrate common tools tabs"
```

---

### Task 7: Full Regression Verification

**Files:**
- Verify all files changed in Tasks 1-6.

**Interfaces:**
- No new interface; this task proves the complete feature and existing editor flows remain releasable.

- [ ] **Step 1: Run all focused tool tests**

Run: `node --experimental-strip-types --test tests/time-tools.test.ts tests/curl-parser.test.ts tests/tool-tabs.test.ts tests/tool-tab-limit.test.ts && node --test tests/tool-tab-session.test.mjs tests/tool-tab-settings-ui.test.mjs tests/common-tools-ui.test.mjs tests/common-tools-integration.test.mjs`

Expected: all focused tests PASS with zero failures.

- [ ] **Step 2: Run the complete frontend suite**

Run: `npm run test:fe`

Expected: all frontend tests PASS with zero failures.

- [ ] **Step 3: Run focus-policy and production-build gates**

Run: `npm run test:focus-policy && npm run build:fe`

Expected: the focus audit and TypeScript/Vite production build both exit 0. Existing informational Vite bundle-size warnings are acceptable.

- [ ] **Step 4: Inspect scope and whitespace**

Run: `git diff --check && git status --short && git log -8 --oneline`

Expected: no whitespace errors, no unrelated files, and the planned local commits are present. Do not push.
