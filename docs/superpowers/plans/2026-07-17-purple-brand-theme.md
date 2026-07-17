# Purple Brand Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace BinBotEditor's interactive blue accents with the official website violet while keeping syntax, file-type, warning, success, and destructive colors semantic.

**Architecture:** Define the official violet once as Tailwind `brand` tokens, then migrate interaction surfaces to those tokens. Add a CodeMirror theme extension for explicit light and dark active-line tints, and enforce the visual contract with a source-level regression test.

**Tech Stack:** React, TypeScript, Tailwind CSS, CodeMirror 6, Node test runner.

## Global Constraints

- Primary brand violet is exactly `#7047E8`.
- Strong hover/pressed violet is exactly `#6038D9`.
- Do not replace syntax highlighting, Markdown link/bullet colors, file-type icon colors, warning red/amber, success green, or destructive red.
- Do not change focus ownership, pointer handling, editor transactions, or persistence.
- Active-line backgrounds must remain low contrast in light and dark themes.

---

### Task 1: Lock the brand-color contract with failing tests

**Files:**
- Create: `tests/purple-brand-theme.test.mjs`
- Modify: `tests/file-tree-focus-retention.test.mjs`

**Interfaces:**
- Consumes: source text from Tailwind config, TabBar, FileTree, Editor, MarkdownToolbar, and representative shared controls.
- Produces: regression checks for exact tokens and the highest-visibility purple states.

- [x] **Step 1: Write the failing theme test**

Create `tests/purple-brand-theme.test.mjs` with source assertions equivalent to:

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const tailwind = read('tailwind.config.js');
const tabs = read('src/components/TabBar.tsx');
const tree = read('src/components/FileTree.tsx');
const editor = read('src/components/Editor.tsx');
const markdown = read('src/components/MarkdownToolbar.tsx');

test('official website violet is the shared interaction palette', () => {
  assert.match(tailwind, /brand:[\s\S]*?DEFAULT:\s*['"]#7047E8['"]/);
  assert.match(tailwind, /strong:\s*['"]#6038D9['"]/);
});

test('tabs and file tree use violet active and dirty states', () => {
  assert.match(tabs, /after:bg-brand/);
  assert.match(tabs, /bg-brand[^\n]*animate-pulse-dot/);
  assert.match(tree, /isActive[\s\S]*?'bg-brand\/10 dark:bg-brand\/20/);
});

test('CodeMirror active line has explicit light and dark violet tints', () => {
  assert.match(editor, /function buildBrandTheme\(dark: boolean\)/);
  assert.match(editor, /\.cm-activeLine/);
  assert.match(editor, /rgba\(112, 71, 232, 0\.08\)/);
  assert.match(editor, /rgba\(112, 71, 232, 0\.16\)/);
});

test('Markdown toolbar uses brand violet instead of its old sky palette', () => {
  assert.match(markdown, /bg-brand/);
  assert.doesNotMatch(markdown, /(?:sky|blue)-/);
});
```

Update the existing file-tree assertion from `bg-blue-100 dark:bg-[#37373d]` to `bg-brand/10 dark:bg-brand/20`.

- [x] **Step 2: Run tests to verify RED**

Run:

```bash
node --test tests/purple-brand-theme.test.mjs tests/file-tree-focus-retention.test.mjs
```

Expected: the new tests fail because `brand` tokens, purple core states, and explicit active-line theme do not exist.

### Task 2: Add shared tokens and migrate core editor states

**Files:**
- Modify: `tailwind.config.js`
- Modify: `src/components/TabBar.tsx`
- Modify: `src/components/FileTree.tsx`
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/MarkdownToolbar.tsx`
- Test: `tests/purple-brand-theme.test.mjs`
- Test: `tests/file-tree-focus-retention.test.mjs`

**Interfaces:**
- Produces: Tailwind colors `brand`, `brand-strong`; CodeMirror helper `buildBrandTheme(dark: boolean): Extension`.

- [x] **Step 1: Define the shared Tailwind palette**

Extend `tailwind.config.js`:

```js
theme: {
  extend: {
    colors: {
      brand: {
        DEFAULT: '#7047E8',
        strong: '#6038D9',
      },
    },
  },
},
```

- [x] **Step 2: Migrate tabs, dirty dot, and file-tree selection**

Use `after:bg-brand` for the active-tab indicator, `bg-brand` for the unsaved dot, and `bg-brand/10 dark:bg-brand/20` for the active file-tree row. Preserve file-type and folder icon colors.

- [x] **Step 3: Add explicit CodeMirror active-line colors**

Add:

```tsx
function buildBrandTheme(dark: boolean) {
  return EditorView.theme({
    '.cm-activeLine': {
      backgroundColor: dark ? 'rgba(112, 71, 232, 0.16)' : 'rgba(112, 71, 232, 0.08)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: dark ? 'rgba(112, 71, 232, 0.22)' : 'rgba(112, 71, 232, 0.12)',
      color: dark ? '#d8ccff' : '#6038D9',
    },
  });
}
```

Include the helper in both initial `themeComp` setup and theme reconfiguration. Dark mode continues to include `oneDark`; light mode contains only the brand theme.

- [x] **Step 4: Migrate the Markdown toolbar**

Replace its sky palette with `brand` backgrounds, borders, text, pressed states, separators, and focus rings. The `MARKDOWN` badge uses `bg-brand text-white`; component layout and callbacks remain unchanged.

- [x] **Step 5: Run focused tests to verify GREEN**

Run:

```bash
node --test tests/purple-brand-theme.test.mjs tests/file-tree-focus-retention.test.mjs tests/markdown-toolbar-ui.test.mjs
```

Expected: all focused tests pass.

### Task 3: Migrate remaining interaction accents without touching semantic colors

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/ContextMenu.tsx`
- Modify: `src/components/DefaultFolderDialog.tsx`
- Modify: `src/components/GlobalSearch.tsx`
- Modify: `src/components/NewFileDialog.tsx`
- Modify: `src/components/RenamePathDialog.tsx`
- Modify: `src/components/SaveChangesDialog.tsx`
- Modify: `src/components/Settings.tsx`
- Modify: `src/components/StatusBar.tsx`
- Modify: `src/components/WelcomeScreen.tsx`
- Modify: `src/components/ui/CustomNumberInput.tsx`
- Modify: `src/components/ui/CustomSelect.tsx`
- Modify: `src/components/ui/CustomSlider.tsx`
- Modify: `src/components/ui/CustomToggle.tsx`
- Modify: `src/components/ui/ShortcutRecorder.tsx`
- Test: `tests/purple-brand-theme.test.mjs`

**Interfaces:**
- Consumes: Tailwind `brand` and `brand-strong` colors from Task 2.
- Produces: a consistent purple interaction palette across shared controls and application surfaces.

- [x] **Step 1: Extend the source audit test**

Read the listed interaction components and assert that each contains a `brand` class. Assert that the migrated interaction files contain no `sky-` utilities. Do not add `src/utils/fileIcons.ts` or Markdown semantic rules from `src/index.css` to this audit.

- [x] **Step 2: Run the audit to verify RED**

Run:

```bash
node --test tests/purple-brand-theme.test.mjs
```

Expected: representative controls fail because they still use blue interaction utilities.

- [x] **Step 3: Replace interaction utilities**

Apply these semantic mappings throughout the listed files:

```text
bg-blue-500 / bg-blue-600        -> bg-brand / bg-brand-strong
hover:bg-blue-600/700            -> hover:bg-brand-strong
text-blue-*                      -> text-brand (or dark:text-violet-300)
border-blue-* / focus:border-*   -> border-brand / focus:border-brand
ring-blue-* / focus-visible:ring -> ring-brand/* / focus-visible:ring-brand/*
bg-blue-50/100 and bg-blue-*/10  -> bg-brand/5, bg-brand/10, or bg-brand/15
```

Keep warning/destructive/success classes, file-icon colors, and Markdown syntax/link colors unchanged. Replace the welcome title's blue-to-purple gradient with a violet-only brand treatment rather than introducing another accent family.

- [x] **Step 4: Run the full verification**

Run:

```bash
npm run test:fe
npm run test:focus-policy
npm run build:fe
git diff --check
```

Expected: every command exits successfully with zero test failures.

- [x] **Step 5: Commit the implementation**

```bash
git add tailwind.config.js src/App.tsx src/components tests/purple-brand-theme.test.mjs tests/file-tree-focus-retention.test.mjs docs/superpowers/plans/2026-07-17-purple-brand-theme.md
git commit -m "feat: align editor accents with brand violet"
```
