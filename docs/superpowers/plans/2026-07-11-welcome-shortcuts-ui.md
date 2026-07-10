# Welcome Shortcuts UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the welcome screen shortcut keys in a fixed three-slot grid and make the three file operations available from the empty-editor welcome screen by mouse or keyboard.

**Architecture:** Keep shortcut presentation and enabled-state rendering in `WelcomeScreen.tsx`, with callbacks supplied by `App.tsx` so file behavior continues through the existing handlers. A small `ShortcutKeys` component renders equal-sized keycaps and optional leading placeholder slots; native disabled buttons make save, close, and tab switching visibly inert when the welcome screen has no tabs.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, Node.js test runner

## Global Constraints

- Preserve the current welcome screen title, icons, labels, shortcut meanings, and entry animations.
- Render every keycap at the same size and reserve three right-aligned slots in each shortcut-list row.
- Make open file, open folder, and new file clickable by reusing the existing `App` handlers.
- Keep save file, close tab, and switch tab disabled because the welcome screen only renders when no tabs exist.
- Support the existing light and dark themes and native keyboard focus behavior.
- Do not add fonts, icons, packages, third-party dependencies, editor-store access, or file utility calls to `WelcomeScreen`.
- Do not modify unrelated dirty-worktree files.

---

### Task 1: Build and verify aligned, actionable welcome shortcuts

**Files:**
- Create: `tests/welcome-shortcuts-ui.test.mjs`
- Modify: `src/components/WelcomeScreen.tsx:1-48`
- Modify: `src/App.tsx:485-492`

**Interfaces:**
- Consumes: `handleOpenFile(): Promise<void>`, `handleOpenFolder(): Promise<void>`, and `handleNewFile(): Promise<void>` from `App`.
- Produces: `WelcomeScreenProps` with `onOpenFile`, `onOpenFolder`, and `onNewFile`, each typed as `() => void`; `ShortcutKeys({ keys, slots? })` for equal keycaps and optional alignment slots.

- [ ] **Step 1: Write the failing source-level regression test**

Create `tests/welcome-shortcuts-ui.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const welcomeSource = readFileSync(
  new URL('../src/components/WelcomeScreen.tsx', import.meta.url),
  'utf8',
);
const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('welcome shortcuts store combinations as individual keys', () => {
  assert.match(welcomeSource, /keys: \['⌘', 'O'\]/);
  assert.match(welcomeSource, /keys: \['⇧', '⌘', 'O'\]/);
  assert.match(welcomeSource, /keys: \['⌃', '⇥'\]/);
  assert.doesNotMatch(welcomeSource, /keys:\s*'⇧⌘ O'/);
});

test('shortcut rows reserve three equal-width key slots', () => {
  assert.match(welcomeSource, /function ShortcutKeys\(\{ keys, slots = keys\.length \}/);
  assert.match(welcomeSource, /Array\.from\(\{ length: slots - keys\.length \}/);
  assert.match(welcomeSource, /<ShortcutKeys keys=\{shortcut\.keys\} slots=\{3\}/);
  assert.match(welcomeSource, /h-6 w-6/);
});

test('available rows use existing App actions and unavailable rows are disabled', () => {
  assert.match(welcomeSource, /onClick: onOpenFile/);
  assert.match(welcomeSource, /onClick: onOpenFolder/);
  assert.match(welcomeSource, /onClick: onNewFile/);
  assert.match(welcomeSource, /onClick=\{shortcut\.onClick\}/);
  assert.match(welcomeSource, /disabled=\{!shortcut\.onClick\}/);
  assert.match(welcomeSource, /disabled:pointer-events-none/);
});

test('App passes the existing file handlers into the welcome screen', () => {
  assert.match(appSource, /<WelcomeScreen[\s\S]*?onOpenFile=\{handleOpenFile\}/);
  assert.match(appSource, /onOpenFolder=\{handleOpenFolder\}/);
  assert.match(appSource, /onNewFile=\{handleNewFile\}/);
});
```

- [ ] **Step 2: Run the focused test and verify the red state**

Run:

```bash
node --test tests/welcome-shortcuts-ui.test.mjs
```

Expected: 4 tests fail because shortcut combinations are strings, no three-slot keycap component exists, rows are not buttons, and `App` passes no welcome-screen callbacks.

- [ ] **Step 3: Implement equal keycaps and optional leading alignment slots**

At the top of `src/components/WelcomeScreen.tsx`, add these interfaces and the key renderer:

```tsx
interface WelcomeScreenProps {
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewFile: () => void;
}

interface ShortcutKeysProps {
  keys: readonly string[];
  slots?: number;
}

function ShortcutKeys({ keys, slots = keys.length }: ShortcutKeysProps) {
  const emptySlots = Array.from({ length: slots - keys.length });

  return (
    <span
      className="inline-grid shrink-0 grid-flow-col gap-1"
      style={{ gridTemplateColumns: `repeat(${slots}, 1.5rem)` }}
      aria-label={keys.join(' + ')}
    >
      {emptySlots.map((_, index) => (
        <span key={`empty-${index}`} className="h-6 w-6" aria-hidden="true" />
      ))}
      {keys.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-gray-200/90 bg-gradient-to-b from-white to-gray-100 font-mono text-[11px] font-semibold leading-none text-gray-600 shadow-[0_1px_0_rgba(15,23,42,0.18),0_2px_5px_rgba(15,23,42,0.08)] dark:border-white/10 dark:from-[#343434] dark:to-[#292929] dark:text-gray-300 dark:shadow-[0_1px_0_rgba(0,0,0,0.7),0_2px_5px_rgba(0,0,0,0.28)]"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}
```

- [ ] **Step 4: Render enabled and disabled shortcut rows through native buttons**

Change `WelcomeScreen` to accept the three callbacks and build its shortcut data inside the component:

```tsx
function WelcomeScreen({ onOpenFile, onOpenFolder, onNewFile }: WelcomeScreenProps) {
  const shortcuts = [
    { keys: ['⌘', 'O'], label: '打开文件', onClick: onOpenFile },
    { keys: ['⇧', '⌘', 'O'], label: '打开文件夹', onClick: onOpenFolder },
    { keys: ['⌘', 'N'], label: '新建文件', onClick: onNewFile },
    { keys: ['⌘', 'S'], label: '保存文件', onClick: undefined },
    { keys: ['⌘', 'W'], label: '关闭标签', onClick: undefined },
    { keys: ['⌃', '⇥'], label: '切换标签', onClick: undefined },
  ] as const;
```

Reuse `ShortcutKeys` in the two hint paragraphs without fixed alignment slots:

```tsx
<ShortcutKeys keys={['⌘', 'O']} />
<ShortcutKeys keys={['⌘', 'N']} />
```

Replace the shortcut list with native buttons whose right side always has three slots:

```tsx
<div className="mt-8 w-80 space-y-1">
  {shortcuts.map((shortcut, index) => (
    <button
      key={shortcut.label}
      type="button"
      onClick={shortcut.onClick}
      disabled={!shortcut.onClick}
      className="group flex min-h-9 w-full items-center justify-between rounded-lg px-3 text-sm text-gray-500 transition-colors duration-150 hover:bg-gray-50 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:text-gray-400 dark:hover:bg-white/[0.035] dark:hover:text-gray-200 disabled:pointer-events-none disabled:text-gray-400/65 dark:disabled:text-gray-500/70 animate-slide-in"
      style={{ animationDelay: `${150 + index * 60}ms` }}
    >
      <span>{shortcut.label}</span>
      <ShortcutKeys keys={shortcut.keys} slots={3} />
    </button>
  ))}
</div>
```

- [ ] **Step 5: Pass the existing App handlers to the welcome screen**

Replace the empty welcome-screen element in `src/App.tsx` with:

```tsx
<WelcomeScreen
  onOpenFile={handleOpenFile}
  onOpenFolder={handleOpenFolder}
  onNewFile={handleNewFile}
/>
```

- [ ] **Step 6: Run the focused test and verify the green state**

Run:

```bash
node --test tests/welcome-shortcuts-ui.test.mjs
```

Expected: 4 tests pass and 0 tests fail.

- [ ] **Step 7: Run the complete frontend verification**

Run:

```bash
npm run test:fe
npm run build:fe
```

Expected: all Node tests pass; TypeScript and Vite complete successfully with exit code 0.

- [ ] **Step 8: Inspect both themes and the narrow-window layout**

Use an already-running frontend preview if one exists. Otherwise, start `npm run dev:fe -- --host 127.0.0.1`, check the welcome screen at the normal window size and near 420px in both themes, then stop that same server after inspection.

Confirm all keycaps occupy the same 24px slots; three-key and two-key combinations align on the same grid and right edge; enabled rows have hover and keyboard-focus feedback; disabled rows do not react; clicking the first three rows opens the existing file picker, folder picker, and new-file dialog; no row overflows.

- [ ] **Step 9: Review and commit the focused implementation**

Run:

```bash
git diff --check -- src/App.tsx src/components/WelcomeScreen.tsx tests/welcome-shortcuts-ui.test.mjs
git diff -- src/App.tsx src/components/WelcomeScreen.tsx tests/welcome-shortcuts-ui.test.mjs
git status --short
```

Confirm the diff contains only the welcome shortcut UI, handler wiring, and regression test, then commit only those files:

```bash
git add src/App.tsx src/components/WelcomeScreen.tsx tests/welcome-shortcuts-ui.test.mjs
git commit -m "feat: polish welcome screen shortcuts"
```
