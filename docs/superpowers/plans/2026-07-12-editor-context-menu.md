# Editor Context Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a CodeMirror text-area context menu whose Format, Cut, Copy, and Paste commands act safely on the current editor state.

**Architecture:** `Editor.tsx` will render the existing shared `ContextMenu` and remain the owner of the mounted `EditorView`. Small pure helpers will own menu availability, pointer/selection behavior, clipboard edit plans, and stale-request checks, while a focused formatter service will route the existing Worker and Kotlin backends and convert formatted output into CodeMirror edits.

**Tech Stack:** React 18, TypeScript, CodeMirror 6, Tauri 2, Web Clipboard API, Node test runner, existing embedded Prettier/Ruff Worker and Kotlin Tauri formatter.

## Global Constraints

- The menu contains exactly `格式化`, a separator, `剪切`, `复制`, and `粘贴` in that order.
- With a non-empty primary selection, Format formats that selection; with an empty primary selection, it formats the complete document.
- Right-click inside the primary selection preserves it; right-click outside it moves the primary cursor to the clicked document position.
- Cut never deletes text unless the clipboard write succeeded; clipboard read/write failures leave the document unchanged.
- Formatting edits are applied in one CodeMirror transaction, and stale results after tab changes, document changes, or newer requests are discarded.
- Formatter routing must reuse `src/formatters/languages.ts`; do not add external-tool fallback, project-local configuration, or another language registry.
- Preserve all pre-existing dirty-worktree changes. In particular, do not overwrite or silently commit the existing focus-retention hunk in `src/components/Editor.tsx`.

## File map

- Create `src/editor/contextMenuActions.ts`: pure selection, availability, edit-plan, and stale-result helpers.
- Create `tests/editor-context-menu-actions.test.ts`: direct behavior tests for the pure helpers.
- Modify `package.json`: add a focused test command for the new editor helper tests.
- Create `src/formatters/service.ts`: route formatting requests to existing embedded and Kotlin backends and build validated edits.
- Create `tests/formatters/service.test.ts`: backend routing, range propagation, edit planning, no-op, and unsupported-language tests.
- Modify `src/components/Editor.tsx`: open/render the menu, execute clipboard commands, run formatting, guard asynchronous results, and apply CodeMirror transactions.
- Create `tests/editor-context-menu-ui.test.mjs`: integration-contract coverage for the Editor wiring and menu items.

---

### Task 1: Pure editor context-menu actions

**Files:**
- Create: `src/editor/contextMenuActions.ts`
- Create: `tests/editor-context-menu-actions.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `isFormatLanguage(language: string): boolean` from `src/formatters/languages.ts`.
- Produces: `SelectionRange`, `getContextMenuAvailability`, `cursorTargetForContextMenu`, `replacementForSelection`, `FormatRequestSnapshot`, and `isFormatResultCurrent` for `Editor.tsx`.

- [ ] **Step 1: Add the focused test command and write failing helper tests**

Add this script next to `test:fe` in `package.json`:

```json
"test:editor-menu": "node --experimental-strip-types --test tests/editor-context-menu-actions.test.ts"
```

Create `tests/editor-context-menu-actions.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cursorTargetForContextMenu,
  getContextMenuAvailability,
  isFormatResultCurrent,
  replacementForSelection,
} from '../src/editor/contextMenuActions.ts';

test('menu availability follows language, selection, and busy state', () => {
  assert.deepEqual(
    getContextMenuAvailability('javascript', { from: 2, to: 5 }, false),
    { format: true, cut: true, copy: true, paste: true },
  );
  assert.deepEqual(
    getContextMenuAvailability('text', { from: 3, to: 3 }, false),
    { format: false, cut: false, copy: false, paste: true },
  );
  assert.equal(
    getContextMenuAvailability('javascript', { from: 2, to: 5 }, true).format,
    false,
  );
});

test('right-click preserves a selection only when the position is inside it', () => {
  assert.equal(cursorTargetForContextMenu({ from: 2, to: 5 }, 4), null);
  assert.equal(cursorTargetForContextMenu({ from: 2, to: 5 }, 1), 1);
  assert.equal(cursorTargetForContextMenu({ from: 3, to: 3 }, 3), 3);
});

test('replacement plan replaces the selection and places the cursor after inserted text', () => {
  assert.deepEqual(replacementForSelection({ from: 2, to: 5 }, 'xy'), {
    changes: { from: 2, to: 5, insert: 'xy' },
    selection: { anchor: 4 },
  });
});

test('format results require the same request, tab, and document', () => {
  const start = { requestId: 7, tabId: 'tab-a', document: 'const x=1' };
  assert.equal(isFormatResultCurrent(start, start), true);
  assert.equal(isFormatResultCurrent(start, { ...start, requestId: 8 }), false);
  assert.equal(isFormatResultCurrent(start, { ...start, tabId: 'tab-b' }), false);
  assert.equal(isFormatResultCurrent(start, { ...start, document: 'changed' }), false);
});
```

- [ ] **Step 2: Run the helper tests and verify RED**

Run: `npm run test:editor-menu`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/editor/contextMenuActions.ts`.

- [ ] **Step 3: Implement the minimal pure helpers**

Create `src/editor/contextMenuActions.ts`:

```ts
import { isFormatLanguage } from '../formatters/languages.ts';

export interface SelectionRange {
  from: number;
  to: number;
}

export interface FormatRequestSnapshot {
  requestId: number;
  tabId: string;
  document: string;
}

export function getContextMenuAvailability(
  language: string | undefined,
  selection: SelectionRange,
  isFormatting: boolean,
) {
  const hasSelection = selection.from !== selection.to;
  return {
    format: Boolean(language && isFormatLanguage(language)) && !isFormatting,
    cut: hasSelection,
    copy: hasSelection,
    paste: true,
  };
}

export function cursorTargetForContextMenu(
  selection: SelectionRange,
  position: number,
): number | null {
  const hasSelection = selection.from !== selection.to;
  if (hasSelection && position >= selection.from && position <= selection.to) {
    return null;
  }
  return position;
}

export function replacementForSelection(selection: SelectionRange, insert: string) {
  return {
    changes: { from: selection.from, to: selection.to, insert },
    selection: { anchor: selection.from + insert.length },
  };
}

export function isFormatResultCurrent(
  start: FormatRequestSnapshot,
  current: FormatRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.tabId === current.tabId
    && start.document === current.document;
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `npm run test:editor-menu`

Expected: 4 tests PASS, 0 FAIL.

- [ ] **Step 5: Commit the isolated helper task**

```bash
git add package.json src/editor/contextMenuActions.ts tests/editor-context-menu-actions.test.ts
git commit -m "test: define editor context menu actions"
```

Expected: the commit contains only the three paths above.

---

### Task 2: Formatter command service

**Files:**
- Create: `src/formatters/service.ts`
- Create: `tests/formatters/service.test.ts`

**Interfaces:**
- Consumes: `FormatRequest`, `FormatResult`, and `FormatterError` from `src/formatters/types.ts`; `FORMATTER_SPECS` and `isFormatLanguage` from `src/formatters/languages.ts`; `FormatterWorkerClient`; `formatKotlin`; and `buildFormatEdits`.
- Produces: `FormatterBackends` and `formatSource(request: FormatRequest, backends?: FormatterBackends): Promise<FormatResult>` for `Editor.tsx`.

- [ ] **Step 1: Write failing formatter-service tests**

Create `tests/formatters/service.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSource, type FormatterBackends } from '../../src/formatters/service.ts';

test('embedded formatter receives the selection range and returns filtered edits', async () => {
  const requests: unknown[] = [];
  const backends: FormatterBackends = {
    formatEmbedded: async (request) => {
      requests.push(request);
      return 'a\nB\nc\n';
    },
    formatKotlin: async () => assert.fail('Kotlin backend must not run'),
  };

  const result = await formatSource({
    language: 'javascript',
    text: 'a\nb\nc\n',
    range: { from: 2, to: 3 },
  }, backends);

  assert.deepEqual(requests, [{
    language: 'javascript',
    text: 'a\nb\nc\n',
    range: { from: 2, to: 3 },
  }]);
  assert.deepEqual(result.edits, [{ from: 2, to: 3, insert: 'B' }]);
});

test('Kotlin uses the fixed Kotlin backend and creates document edits', async () => {
  const inputs: string[] = [];
  const backends: FormatterBackends = {
    formatEmbedded: async () => assert.fail('Worker backend must not run'),
    formatKotlin: async (text) => {
      inputs.push(text);
      return 'HELLO';
    },
  };
  const result = await formatSource({ language: 'kotlin', text: 'hello' }, backends);
  assert.deepEqual(inputs, ['hello']);
  assert.deepEqual(result.edits, [{ from: 0, to: 5, insert: 'HELLO' }]);
});

test('no-op output returns no edits', async () => {
  const backends: FormatterBackends = {
    formatEmbedded: async (request) => request.text,
    formatKotlin: async (text) => text,
  };
  assert.deepEqual(
    await formatSource({ language: 'python', text: 'x = 1\n' }, backends),
    { edits: [] },
  );
});

test('unsupported languages fail before a backend runs', async () => {
  let called = false;
  const backends: FormatterBackends = {
    formatEmbedded: async () => { called = true; return ''; },
    formatKotlin: async () => { called = true; return ''; },
  };
  await assert.rejects(
    formatSource({ language: 'text', text: 'plain' }, backends),
    (error: unknown) => error instanceof Error
      && 'code' in error
      && error.code === 'unsupported',
  );
  assert.equal(called, false);
});
```

- [ ] **Step 2: Run the formatter tests and verify RED**

Run: `npm run test:formatters`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/formatters/service.ts`; the pre-existing formatter tests remain runnable.

- [ ] **Step 3: Implement backend routing and edit planning**

Create `src/formatters/service.ts`:

```ts
import { buildFormatEdits } from './edits.ts';
import { formatKotlin } from './kotlinEngine.ts';
import { FORMATTER_SPECS, isFormatLanguage } from './languages.ts';
import { FormatterError, type FormatRequest, type FormatResult } from './types.ts';
import { FormatterWorkerClient } from './workerClient.ts';

export interface FormatterBackends {
  formatEmbedded(request: FormatRequest): Promise<string>;
  formatKotlin(text: string): Promise<string>;
}

let workerClient: FormatterWorkerClient | undefined;

const defaultBackends: FormatterBackends = {
  formatEmbedded: (request) => {
    workerClient ??= new FormatterWorkerClient();
    return workerClient.format(request);
  },
  formatKotlin,
};

export async function formatSource(
  request: FormatRequest,
  backends: FormatterBackends = defaultBackends,
): Promise<FormatResult> {
  if (!isFormatLanguage(request.language)) {
    throw new FormatterError(
      'unsupported',
      `Formatting is not supported for ${request.language}`,
    );
  }

  const spec = FORMATTER_SPECS[request.language];
  const formatted = spec.engine === 'kotlin'
    ? await backends.formatKotlin(request.text)
    : await backends.formatEmbedded(request);

  return { edits: buildFormatEdits(request.text, formatted, request.range) };
}
```

- [ ] **Step 4: Run the focused formatter suite and verify GREEN**

Run: `npm run test:formatters`

Expected: all formatter tests PASS, including 4 new service tests.

- [ ] **Step 5: Commit the isolated formatter service**

```bash
git add src/formatters/service.ts tests/formatters/service.test.ts
git commit -m "feat: add editor formatting service"
```

Expected: the commit contains only the formatter service and its test.

---

### Task 3: Wire the menu into CodeMirror and verify the complete feature

**Files:**
- Modify: `src/components/Editor.tsx`
- Create: `tests/editor-context-menu-ui.test.mjs`

**Interfaces:**
- Consumes: all Task 1 helpers, `formatSource` from Task 2, `ContextMenu` and `MenuItem`, the mounted `EditorView`, `navigator.clipboard`, and the current tab from `useEditorStore.getState()`.
- Produces: the visible and functional editor text-area menu. No new exported application API.

- [ ] **Step 1: Write a failing UI integration-contract test**

Create `tests/editor-context-menu-ui.test.mjs`:

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);

test('editor renders the shared context menu with required commands', () => {
  assert.match(source, /import ContextMenu, \{[^}]*MenuItem[^}]*\} from '\.\/ContextMenu'/);
  assert.match(source, /label: '格式化'[\s\S]*?separator: true[\s\S]*?label: '剪切'[\s\S]*?label: '复制'[\s\S]*?label: '粘贴'/);
  assert.match(source, /onContextMenu=\{handleContextMenu\}/);
  assert.match(source, /<ContextMenu[\s\S]*?items=\{menuItems\}/);
});

test('clipboard handlers guard destructive edits and restore editor focus', () => {
  assert.match(source, /await navigator\.clipboard\.writeText\(selectedText\)[\s\S]*?view\.dispatch/);
  assert.match(source, /await navigator\.clipboard\.readText\(\)[\s\S]*?replacementForSelection/);
  assert.match(source, /catch \(error\)[\s\S]*?console\.error/);
  assert.match(source, /finally[\s\S]*?view\.focus\(\)/);
});

test('format handler captures and validates asynchronous editor state', () => {
  assert.match(source, /await formatSource\(/);
  assert.match(source, /isFormatResultCurrent\(start, current\)/);
  assert.match(source, /view\.dispatch\(\{[\s\S]*?changes: result\.edits/);
  assert.match(source, /Transaction\.userEvent\.of\('input\.format'\)/);
});
```

- [ ] **Step 2: Run the frontend suite and verify RED**

Run: `npm run test:fe`

Expected: the new tests FAIL because `Editor.tsx` does not yet import or render `ContextMenu` and has no clipboard or format handlers.

- [ ] **Step 3: Add menu state, pointer selection behavior, and shared menu items**

In `src/components/Editor.tsx`, replace the existing `@codemirror/state` import with the first line below, then add the remaining imports:

```ts
import { EditorState, Compartment, Transaction } from '@codemirror/state';
import ContextMenu, { type MenuItem } from './ContextMenu';
import {
  cursorTargetForContextMenu,
  getContextMenuAvailability,
  isFormatResultCurrent,
  replacementForSelection,
  type FormatRequestSnapshot,
} from '../editor/contextMenuActions';
import { formatSource } from '../formatters/service';
```

Add the local state and request generation beside the existing refs/state:

```ts
const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
const [isFormatting, setIsFormatting] = useState(false);
const formatRequestId = useRef(0);
```

Add this pointer handler before the component return:

```ts
const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
  const view = viewRef.current;
  if (!view) return;
  event.preventDefault();
  const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
  if (position === null) return;
  const target = cursorTargetForContextMenu(view.state.selection.main, position);
  if (target !== null) view.dispatch({ selection: { anchor: target } });
  setContextMenu({ x: event.clientX, y: event.clientY });
};
```

Before rendering, compute availability and the exact menu definition:

```ts
const selection = viewRef.current?.state.selection.main ?? { from: 0, to: 0 };
const availability = getContextMenuAvailability(
  activeTab?.language,
  selection,
  isFormatting,
);
const menuItems: MenuItem[] = [
  { label: '格式化', shortcut: '⌥⇧F', disabled: !availability.format, onClick: () => void handleFormat() },
  { label: '', separator: true },
  { label: '剪切', shortcut: '⌘X', disabled: !availability.cut, onClick: () => void handleCut() },
  { label: '复制', shortcut: '⌘C', disabled: !availability.copy, onClick: () => void handleCopy() },
  { label: '粘贴', shortcut: '⌘V', disabled: !availability.paste, onClick: () => void handlePaste() },
];
```

Wrap the existing host and menu in a fragment, attach `onContextMenu={handleContextMenu}` to the host, and render:

```tsx
<>
  <div
    ref={hostRef}
    onContextMenu={handleContextMenu}
    className={`flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#1e1e1e] text-sm transition-opacity duration-150 ${
      isTransitioning ? 'opacity-0' : 'opacity-100'
    }`}
  />
  {contextMenu && (
    <ContextMenu
      x={contextMenu.x}
      y={contextMenu.y}
      items={menuItems}
      onClose={() => setContextMenu(null)}
    />
  )}
</>
```

- [ ] **Step 4: Add clipboard handlers with mutation-after-success guards**

Add these handlers before `menuItems`:

```ts
const handleCopy = async () => {
  const view = viewRef.current;
  if (!view) return;
  const { from, to } = view.state.selection.main;
  if (from === to) return;
  try {
    const selectedText = view.state.sliceDoc(from, to);
    await navigator.clipboard.writeText(selectedText);
  } catch (error) {
    console.error('Failed to copy editor selection:', error);
  } finally {
    view.focus();
  }
};

const handleCut = async () => {
  const view = viewRef.current;
  if (!view) return;
  const selection = view.state.selection.main;
  if (selection.from === selection.to) return;
  const document = view.state.doc.toString();
  const selectedText = view.state.sliceDoc(selection.from, selection.to);
  try {
    await navigator.clipboard.writeText(selectedText);
    if (viewRef.current !== view || view.state.doc.toString() !== document) return;
    view.dispatch({
      ...replacementForSelection(selection, ''),
      annotations: Transaction.userEvent.of('delete.cut'),
    });
  } catch (error) {
    console.error('Failed to cut editor selection:', error);
  } finally {
    view.focus();
  }
};

const handlePaste = async () => {
  const view = viewRef.current;
  if (!view) return;
  const selection = view.state.selection.main;
  const document = view.state.doc.toString();
  try {
    const clipboardText = await navigator.clipboard.readText();
    if (viewRef.current !== view || view.state.doc.toString() !== document) return;
    view.dispatch({
      ...replacementForSelection(selection, clipboardText),
      annotations: Transaction.userEvent.of('input.paste'),
    });
  } catch (error) {
    console.error('Failed to paste into editor:', error);
  } finally {
    view.focus();
  }
};
```

- [ ] **Step 5: Add context-sensitive formatting and stale-result rejection**

Add this handler before `menuItems`:

```ts
const handleFormat = async () => {
  const view = viewRef.current;
  const tabId = mountedTabId.current;
  const tab = useEditorStore.getState().tabs.find((item) => item.id === tabId);
  if (!view || !tabId || !tab || isFormatting) return;

  const document = view.state.doc.toString();
  const selection = view.state.selection.main;
  const requestId = ++formatRequestId.current;
  const start: FormatRequestSnapshot = { requestId, tabId, document };
  setIsFormatting(true);

  try {
    const result = await formatSource({
      language: tab.language,
      text: document,
      filePath: tab.path ?? undefined,
      range: selection.from === selection.to
        ? undefined
        : { from: selection.from, to: selection.to },
    });
    const currentView = viewRef.current;
    const current: FormatRequestSnapshot = {
      requestId: formatRequestId.current,
      tabId: mountedTabId.current ?? '',
      document: currentView?.state.doc.toString() ?? '',
    };
    if (!currentView || currentView !== view || !isFormatResultCurrent(start, current)) return;
    if (result.edits.length > 0) {
      view.dispatch({
        changes: result.edits,
        annotations: Transaction.userEvent.of('input.format'),
      });
    }
  } catch (error) {
    console.error('Failed to format editor content:', error);
  } finally {
    if (formatRequestId.current === requestId) setIsFormatting(false);
    view.focus();
  }
};
```

At the beginning of the existing active-tab `useEffect`, before its first `if`, invalidate work owned by the previous mounted view:

```ts
formatRequestId.current += 1;
setIsFormatting(false);
setContextMenu(null);
```

Replace the existing unmount cleanup effect with this version so an in-flight result is also stale after component unmount:

```ts
useEffect(() => {
  return () => {
    formatRequestId.current += 1;
    if (viewRef.current) {
      viewRef.current.destroy();
      viewRef.current = null;
      mountedTabId.current = null;
    }
  };
}, []);
```

- [ ] **Step 6: Run focused tests and fix only implementation defects**

Run:

```bash
npm run test:editor-menu
npm run test:formatters
npm run test:fe
```

Expected: all three commands PASS. If the source-contract test needs a regex adjustment because formatting changed without behavior changing, keep the assertion focused on the required call ordering and do not weaken the behavior requirements.

- [ ] **Step 7: Run production verification**

Run: `npm run build:fe`

Expected: TypeScript and Vite build succeed. The pre-existing large-chunk warning is informational; any TypeScript error or new build error is a failure.

- [ ] **Step 8: Review the dirty-worktree boundary before any commit**

Run:

```bash
git diff --check
git status --short
git diff -- src/components/Editor.tsx tests/editor-context-menu-ui.test.mjs
```

Expected: no whitespace errors; the diff clearly contains both the pre-existing focus-retention change and the new context-menu integration in `Editor.tsx`. Do not use a path-based commit that would silently include the pre-existing hunk. Leave Task 3 changes unstaged for user review unless the user explicitly authorizes combining or checkpointing the overlapping change.

---

## Final verification checklist

- [ ] `npm run test:editor-menu` passes.
- [ ] `npm run test:formatters` passes.
- [ ] `npm run test:fe` passes.
- [ ] `npm run build:fe` passes with no new errors.
- [ ] `git diff --check` passes.
- [ ] Manual source review confirms the menu only opens from the editor text area.
- [ ] Manual source review confirms Cut mutates only after clipboard write success.
- [ ] Manual source review confirms stale format and paste results cannot overwrite newer editor content.
- [ ] Existing unrelated dirty files remain unchanged and unstaged.
