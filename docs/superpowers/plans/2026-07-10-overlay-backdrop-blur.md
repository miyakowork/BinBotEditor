# Unified Overlay Backdrop Blur Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every application-rendered full-screen overlay use the same 4px Gaussian backdrop blur.

**Architecture:** Define one semantic global CSS class and apply it only to the real backdrop node of each in-scope overlay. Add a small static verification script so future overlay changes cannot silently omit the shared blur or reintroduce the old 2px drag blur.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, global CSS, Node.js assertions, Vite

## Global Constraints

- Use exactly `blur(4px)` for all application-rendered full-screen overlay backdrops.
- Preserve existing overlay colors, opacity, animation, z-index, positioning, sizing, and dismissal behavior.
- Include both `backdrop-filter` and `-webkit-backdrop-filter` declarations.
- Do not change dropdowns, context menus, tooltips, or operating-system file and folder pickers.
- Do not introduce a React backdrop component or new application state.
- Preserve unrelated working-tree changes and generated artifacts.

---

## File Structure

- Create `scripts/verify-overlay-backdrop-blur.mjs`: statically verifies the shared class, all six in-scope overlay usages, and removal of legacy per-overlay blur declarations.
- Modify `src/index.css`: owns the single semantic `app-backdrop-blur` class.
- Modify `src/components/NewFileDialog.tsx`: applies the class to the full-screen new-file backdrop.
- Modify `src/components/DefaultFolderDialog.tsx`: applies the class to the default-folder guide backdrop.
- Modify `src/components/StatusBar.tsx`: applies the class to the language-picker backdrop.
- Modify `src/components/GlobalSearch.tsx`: applies the class to its dedicated backdrop node.
- Modify `src/components/Settings.tsx`: replaces the Tailwind-specific blur utility on its dedicated backdrop.
- Modify `src/App.tsx`: applies the class to the drag overlay and removes its inline 2px blur.

### Task 1: Enforce and implement the unified backdrop blur

**Files:**

- Create: `scripts/verify-overlay-backdrop-blur.mjs`
- Modify: `src/index.css:158-163`
- Modify: `src/components/NewFileDialog.tsx:108-114`
- Modify: `src/components/DefaultFolderDialog.tsx:31-37`
- Modify: `src/components/StatusBar.tsx:89-97`
- Modify: `src/components/GlobalSearch.tsx:171-181`
- Modify: `src/components/Settings.tsx:259-265`
- Modify: `src/App.tsx:415-424`

**Interfaces:**

- Consumes: existing static JSX `className` strings and the global `src/index.css` stylesheet imported by the application.
- Produces: global CSS class `.app-backdrop-blur` with a fixed 4px blur contract; no TypeScript API or runtime state changes.

- [ ] **Step 1: Write the failing static verification**

Create `scripts/verify-overlay-backdrop-blur.mjs` with this complete content:

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const projectRoot = new URL('../', import.meta.url);
const read = (relativePath) => readFileSync(new URL(relativePath, projectRoot), 'utf8');

const css = read('src/index.css');
assert.match(
  css,
  /\.app-backdrop-blur\s*\{[^}]*-webkit-backdrop-filter:\s*blur\(4px\);[^}]*backdrop-filter:\s*blur\(4px\);[^}]*\}/s,
  'src/index.css must define the shared 4px backdrop blur with WebKit compatibility',
);

const overlayFiles = [
  'src/components/NewFileDialog.tsx',
  'src/components/DefaultFolderDialog.tsx',
  'src/components/StatusBar.tsx',
  'src/components/GlobalSearch.tsx',
  'src/components/Settings.tsx',
  'src/App.tsx',
];

for (const relativePath of overlayFiles) {
  assert.match(
    read(relativePath),
    /className="[^"]*\bapp-backdrop-blur\b[^"]*"/,
    `${relativePath} must apply app-backdrop-blur to its full-screen overlay`,
  );
}

assert.doesNotMatch(
  read('src/App.tsx'),
  /backdropFilter:\s*['"]blur\(2px\)['"]/,
  'the drag overlay must not retain its legacy 2px inline blur',
);
assert.doesNotMatch(
  read('src/components/Settings.tsx'),
  /\bbackdrop-blur-sm\b/,
  'Settings must use the shared semantic class instead of a Tailwind blur utility',
);

console.log('All application overlay backdrops use the shared 4px blur.');
```

- [ ] **Step 2: Run the verifier and confirm it fails for the missing shared contract**

Run:

```bash
node scripts/verify-overlay-backdrop-blur.mjs
```

Expected: exit code 1 with an assertion beginning `src/index.css must define the shared 4px backdrop blur with WebKit compatibility`.

- [ ] **Step 3: Add the shared CSS class**

Insert this block in `src/index.css` immediately after `.animate-backdrop-in`:

```css
/* Shared blur treatment for application-rendered full-screen backdrops. */
.app-backdrop-blur {
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}
```

- [ ] **Step 4: Apply the class to all five modal backdrops**

In `src/components/NewFileDialog.tsx`, change the outer backdrop class to:

```tsx
className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/50 app-backdrop-blur animate-fade-in"
```

In `src/components/DefaultFolderDialog.tsx`, change the outer backdrop class to:

```tsx
className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/50 app-backdrop-blur animate-fade-in"
```

In `src/components/StatusBar.tsx`, change the language-picker backdrop class to:

```tsx
className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 dark:bg-black/40 app-backdrop-blur animate-fade-in pb-[20vh]"
```

In `src/components/GlobalSearch.tsx`, change only the dedicated backdrop node to:

```tsx
<div className="absolute inset-0 bg-black/40 dark:bg-black/50 app-backdrop-blur" />
```

In `src/components/Settings.tsx`, replace `backdrop-blur-sm` on the dedicated backdrop with `app-backdrop-blur`:

```tsx
className="absolute inset-0 bg-black/30 dark:bg-black/50 app-backdrop-blur animate-backdrop-in"
```

- [ ] **Step 5: Normalize the drag overlay to the shared class**

In `src/App.tsx`, update the drag overlay opening element and style object to:

```tsx
<div
  className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none app-backdrop-blur"
  style={{
    background: 'rgba(59, 130, 246, 0.15)',
    border: '2px dashed rgba(59, 130, 246, 0.6)',
    borderRadius: '8px',
  }}
>
```

- [ ] **Step 6: Run the static verifier and confirm it passes**

Run:

```bash
node scripts/verify-overlay-backdrop-blur.mjs
```

Expected: exit code 0 and `All application overlay backdrops use the shared 4px blur.`

- [ ] **Step 7: Run the production frontend build**

Run:

```bash
npm run build:fe
```

Expected: TypeScript exits successfully and Vite prints a successful `built in` line.

- [ ] **Step 8: Review the scoped diff and whitespace**

Run:

```bash
git diff --check -- scripts/verify-overlay-backdrop-blur.mjs src/index.css src/components/NewFileDialog.tsx src/components/DefaultFolderDialog.tsx src/components/StatusBar.tsx src/components/GlobalSearch.tsx src/components/Settings.tsx src/App.tsx
git diff -- scripts/verify-overlay-backdrop-blur.mjs src/index.css src/components/NewFileDialog.tsx src/components/DefaultFolderDialog.tsx src/components/StatusBar.tsx src/components/GlobalSearch.tsx src/components/Settings.tsx src/App.tsx
```

Expected: `git diff --check` emits no output; the diff contains only the verifier, shared CSS class, six class applications, removal of the 2px inline blur, and replacement of `backdrop-blur-sm`.

- [ ] **Step 9: Commit the verified implementation without unrelated files**

```bash
git add scripts/verify-overlay-backdrop-blur.mjs src/index.css src/components/NewFileDialog.tsx src/components/DefaultFolderDialog.tsx src/components/StatusBar.tsx src/components/GlobalSearch.tsx src/components/Settings.tsx src/App.tsx
git commit -m "feat: unify overlay backdrop blur"
```
