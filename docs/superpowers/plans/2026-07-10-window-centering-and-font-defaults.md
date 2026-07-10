# Window Centering and Font Defaults Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Center the main window on every app launch after restoring its last size, and use 16px as the editor, sidebar, and interface font-size defaults without overwriting saved user settings.

**Architecture:** Keep startup placement in the Tauri Rust layer: remove position from the window-state plugin's managed flags, build the hidden main window, then center the built window after the plugin has restored its size. Keep font defaults in the existing Zustand settings store and align the root CSS fallback with those defaults; the existing default-then-persisted merge preserves saved settings.

**Tech Stack:** Tauri 2, Rust, React 18, TypeScript, Zustand, CSS, Node.js built-in test runner

## Global Constraints

- Restore the user's last main-window size but never restore its saved position.
- Center the main window only during app startup and before it becomes visible.
- Keep the splash window behavior unchanged.
- Use 16px as the new-user default for editor, sidebar, and interface text.
- Preserve every existing font-size value stored in `editorSettings`; do not migrate or reset saved settings.
- Do not change font families, line heights, resize behavior, or component-specific relative-size classes.

---

## File Structure

- Create `tests/startup-window-and-font-defaults.test.mjs`: source-level regression tests for Rust startup ordering, window-state flags, font defaults, CSS fallback, and settings merge precedence.
- Modify `src-tauri/src/lib.rs`: restore window size without position and center the built hidden main window before ready/show listeners run.
- Modify `src/store/settingsStore.ts`: set all three new-user font-size defaults to 16 and keep saved-value merge precedence.
- Modify `src/index.css`: make the pre-React root UI font fallback 16px.

### Task 1: Restore Main-Window Size and Center Its Startup Position

**Files:**
- Create: `tests/startup-window-and-font-defaults.test.mjs`
- Modify: `src-tauri/src/lib.rs:40-102`

**Interfaces:**
- Consumes: `tauri_plugin_window_state::StateFlags` and `tauri::WebviewWindow::center()`.
- Produces: a `main_window` handle that is already size-restored and centered before the existing `app-ready` and timeout visibility paths use it.

- [ ] **Step 1: Write the failing window-startup regression test**

Create `tests/startup-window-and-font-defaults.test.mjs` with:

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('main window restores size without position and centers before display', () => {
  const source = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');
  const flagsStart = source.indexOf('.with_state_flags(');
  const flagsEnd = source.indexOf('.build(),', flagsStart);
  const flags = source.slice(flagsStart, flagsEnd);

  assert.ok(flagsStart >= 0, 'window-state flags must be configured');
  assert.match(flags, /!StateFlags::VISIBLE/);
  assert.match(flags, /!StateFlags::POSITION/);

  const bindingIndex = source.indexOf('let main_window =');
  const buildIndex = source.indexOf('WebviewWindowBuilder::new(app, "main"', bindingIndex);
  const centerIndex = source.indexOf('main_window.center().ok();', buildIndex);
  const readyIndex = source.indexOf('app.listen_any("app-ready"', buildIndex);

  assert.ok(bindingIndex >= 0, 'main window builder result must be bound');
  assert.ok(buildIndex > bindingIndex, 'main window builder must produce the bound handle');
  assert.ok(centerIndex > buildIndex, 'main window must be centered after it is built');
  assert.ok(readyIndex > centerIndex, 'main window must be centered before it can be shown');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
node --test tests/startup-window-and-font-defaults.test.mjs
```

Expected: FAIL because the flags do not exclude `POSITION` and the builder does not bind its result to `main_window`.

- [ ] **Step 3: Implement minimal startup placement changes**

In `src-tauri/src/lib.rs`, change the plugin configuration to:

```rust
tauri_plugin_window_state::Builder::new()
    .with_state_flags(
        StateFlags::all() & !StateFlags::POSITION & !StateFlags::VISIBLE,
    )
    .build(),
```

Bind the main window builder result and center it after `build()`:

```rust
let main_window =
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("BinBot Editor")
        .inner_size(1200.0, 800.0)
        .min_inner_size(800.0, 600.0)
        .title_bar_style(TitleBarStyle::Overlay)
        .hidden_title(true)
        .decorations(true)
        .resizable(true)
        .fullscreen(false)
        .transparent(true)
        .visible(false)
        .build()?;

// The window-state plugin restores size during window creation. Center only
// after that restore so placement uses the user's saved dimensions.
main_window.center().ok();
```

Remove the later lookup:

```rust
let main_window = app.get_webview_window("main").unwrap();
```

Keep the existing clones, `app-ready` listener, fallback, and display behavior unchanged.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```bash
node --test tests/startup-window-and-font-defaults.test.mjs
```

Expected: PASS with one passing subtest.

- [ ] **Step 5: Compile-check the Rust change**

Run:

```bash
cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: exit code 0 with `Finished` and no compiler errors.

- [ ] **Step 6: Commit the window behavior**

```bash
git add tests/startup-window-and-font-defaults.test.mjs src-tauri/src/lib.rs
git commit -m "fix: center main window on launch"
```

### Task 2: Set All New-User Font Defaults to 16px

**Files:**
- Modify: `tests/startup-window-and-font-defaults.test.mjs`
- Modify: `src/store/settingsStore.ts:4-68`
- Modify: `src/index.css:5-10`

**Interfaces:**
- Consumes: the existing `DEFAULT_SETTINGS` object, `loadSettings()` merge order, and the `--ui-font-size` CSS custom property.
- Produces: 16px defaults for `fontSize`, `sidebarFontSize`, and `uiFontSize`; persisted `editorSettings` values still override each default.

- [ ] **Step 1: Add failing font-default and persistence tests**

Append to `tests/startup-window-and-font-defaults.test.mjs`:

```js
function numericDefault(source, key) {
  const match = source.match(new RegExp(`\\b${key}:\\s*(\\d+),`));
  return match ? Number(match[1]) : undefined;
}

test('new users receive 16px editor, sidebar, and interface defaults', () => {
  const settings = readFileSync(resolve(repoRoot, 'src/store/settingsStore.ts'), 'utf8');
  const css = readFileSync(resolve(repoRoot, 'src/index.css'), 'utf8');

  assert.equal(numericDefault(settings, 'fontSize'), 16);
  assert.equal(numericDefault(settings, 'sidebarFontSize'), 16);
  assert.equal(numericDefault(settings, 'uiFontSize'), 16);
  assert.match(css, /:root\s*\{[\s\S]*?--ui-font-size:\s*16px;/);
});

test('saved settings continue to override new defaults', () => {
  const settings = readFileSync(resolve(repoRoot, 'src/store/settingsStore.ts'), 'utf8');
  const defaultsIndex = settings.indexOf('...DEFAULT_SETTINGS');
  const persistedIndex = settings.indexOf('...parsed', defaultsIndex);

  assert.ok(defaultsIndex >= 0, 'loadSettings must start with defaults');
  assert.ok(persistedIndex > defaultsIndex, 'persisted settings must be merged after defaults');
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
node --test tests/startup-window-and-font-defaults.test.mjs
```

Expected: the window subtest and persistence-order subtest pass; the font-default subtest fails because current defaults are 14px, 13px, 13px, and CSS uses 13px.

- [ ] **Step 3: Update the settings defaults and their documentation**

In `src/store/settingsStore.ts`, update the interface comments:

```ts
fontSize: number;         // 12-24, default 16
sidebarFontSize: number;     // 10-24, default 16
uiFontSize: number;          // 10-18, default 16
```

Update `DEFAULT_SETTINGS`:

```ts
fontSize: 16,
sidebarFontSize: 16,
uiFontSize: 16,
```

Do not change `loadSettings()`; its existing spread order must remain:

```ts
return {
  ...DEFAULT_SETTINGS,
  ...parsed,
  shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(parsed.shortcuts ?? {}) },
};
```

- [ ] **Step 4: Align the root CSS fallback**

In `src/index.css`, change the root property to:

```css
:root {
  --ui-font-size: 16px;
```

- [ ] **Step 5: Run the focused test and verify GREEN**

Run:

```bash
node --test tests/startup-window-and-font-defaults.test.mjs
```

Expected: PASS with three passing subtests.

- [ ] **Step 6: Commit the font defaults**

```bash
git add tests/startup-window-and-font-defaults.test.mjs src/store/settingsStore.ts src/index.css
git commit -m "feat: default application fonts to 16px"
```

### Task 3: Full Verification

**Files:**
- Verify only; no planned source changes.

**Interfaces:**
- Consumes: the completed startup-placement and font-default behavior from Tasks 1 and 2.
- Produces: fresh evidence that focused regressions, the entire frontend suite, the production frontend build, and the Tauri Rust target all succeed together.

- [ ] **Step 1: Run the complete frontend test suite**

Run:

```bash
npm run test:fe
```

Expected: exit code 0 with every subtest passing and zero failures.

- [ ] **Step 2: Build the production frontend**

Run:

```bash
npm run build:fe
```

Expected: exit code 0 after TypeScript and Vite finish successfully.

- [ ] **Step 3: Compile-check the Tauri Rust application**

Run:

```bash
cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: exit code 0 with `Finished` and no compiler errors.

- [ ] **Step 4: Check patch hygiene and intended scope**

Run:

```bash
git diff --check HEAD~2..HEAD
git show --stat --oneline HEAD~2..HEAD
```

Expected: `git diff --check` prints nothing; the two implementation commits include only the planned test, Rust startup, settings-store, and CSS files.
