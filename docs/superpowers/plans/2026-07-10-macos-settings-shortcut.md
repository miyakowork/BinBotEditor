# macOS Settings Shortcut Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the native macOS `Command+,` shortcut and application-menu “设置…” item open the existing settings dialog.

**Architecture:** Extend the existing Tauri native-menu pipeline with a fixed `settings` item using `CmdOrCtrl+,`, emit `menu-settings` from Rust, and consume that event in the existing React menu-listener effect. Reuse `useSettingsStore.getState().openSettings()` so the toolbar button and native shortcut share one state transition.

**Tech Stack:** Tauri 2, Rust, React 18, TypeScript, Zustand, Node.js built-in test runner

## Global Constraints

- Use the native menu event pipeline; do not add a WebView-global `keydown` listener.
- Keep `Command+,` fixed and outside the user-customizable shortcut registry.
- Place “设置…” in the application submenu and expose `CmdOrCtrl+,` as its accelerator.
- Reuse the existing settings-store `openSettings()` action and settings dialog render path.
- Do not change settings dialog layout, closing behavior, existing menu commands, or toolbar behavior.

---

## File Structure

- Create `tests/macos-settings-shortcut.test.mjs`: regression coverage for the native menu item, accelerator, Rust event emission, and React event handling.
- Modify `src-tauri/src/lib.rs`: add the native “设置…” item and map its menu id to `menu-settings`.
- Modify `src/App.tsx`: listen for `menu-settings` and call the existing settings-store action.

### Task 1: Connect Command+, to the Existing Settings Dialog

**Files:**
- Create: `tests/macos-settings-shortcut.test.mjs`
- Modify: `src-tauri/src/lib.rs:162-173,260-295`
- Modify: `src/App.tsx:385-405`

**Interfaces:**
- Consumes: `MenuItem::with_id`, Tauri `Emitter`, Tauri frontend `listen`, and `useSettingsStore.getState().openSettings()`.
- Produces: native menu id `settings`, event name `menu-settings`, and a frontend listener that opens the current settings dialog.

- [ ] **Step 1: Write the failing event-chain regression test**

Create `tests/macos-settings-shortcut.test.mjs` with:

```js
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('native Command+, menu action opens the existing settings dialog', () => {
  const rust = readFileSync(resolve(repoRoot, 'src-tauri/src/lib.rs'), 'utf8');
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');

  const itemStart = rust.indexOf('let settings = MenuItem::with_id(');
  const itemEnd = rust.indexOf(';', itemStart);
  const item = rust.slice(itemStart, itemEnd);
  assert.ok(itemStart >= 0, 'native settings menu item must exist');
  assert.match(item, /"settings"/);
  assert.match(item, /"设置…"/);
  assert.match(item, /Some\("CmdOrCtrl\+,"\)/);

  const appMenuStart = rust.indexOf('let app_menu = Submenu::with_items');
  const appMenuEnd = rust.indexOf(');', appMenuStart);
  assert.match(rust.slice(appMenuStart, appMenuEnd), /&settings/);

  const menuHandlerStart = rust.indexOf('app.on_menu_event');
  const menuHandlerEnd = rust.indexOf('Ok(())', menuHandlerStart);
  const menuHandler = rust.slice(menuHandlerStart, menuHandlerEnd);
  assert.match(menuHandler, /"settings"\s*=>/);
  assert.match(menuHandler, /emit\("menu-settings", \(\)\)/);

  assert.match(
    app,
    /listen\('menu-settings', \(\) => useSettingsStore\.getState\(\)\.openSettings\(\)\)/,
  );
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
node --test tests/macos-settings-shortcut.test.mjs
```

Expected: FAIL at `native settings menu item must exist` because the application menu has no `settings` item.

- [ ] **Step 3: Add the fixed native settings menu item**

In `src-tauri/src/lib.rs`, extend the application submenu setup:

```rust
let about = MenuItem::with_id(m, "about", "关于 BinBot Editor", true, None::<&str>)?;
let sep_about = PredefinedMenuItem::separator(m)?;
let settings = MenuItem::with_id(m, "settings", "设置…", true, Some("CmdOrCtrl+,"))?;
let sep1 = PredefinedMenuItem::separator(m)?;
let hide = PredefinedMenuItem::hide(m, Some("隐藏 BinBot Editor"))?;
let sep2 = PredefinedMenuItem::separator(m)?;
let quit = PredefinedMenuItem::quit(m, Some("退出 BinBot Editor"))?;
let app_menu = Submenu::with_items(
    m,
    "BinBot Editor",
    true,
    &[&about, &sep_about, &settings, &sep1, &hide, &sep2, &quit],
)?;
```

The `CmdOrCtrl+,` accelerator maps to `Command+,` on macOS and `Ctrl+,` on other supported desktop platforms.

- [ ] **Step 4: Emit a settings event from the native menu handler**

Add this arm to the existing `app.on_menu_event` match in `src-tauri/src/lib.rs`:

```rust
"settings" => {
    app_handle.emit("menu-settings", ()).ok();
}
```

- [ ] **Step 5: Open settings when React receives the menu event**

Add this registration inside the existing `register` function in `src/App.tsx`:

```ts
unlistenFns.push(
  await listen('menu-settings', () => useSettingsStore.getState().openSettings()),
);
```

Do not add a `keydown` handler or change the toolbar button.

- [ ] **Step 6: Run the focused test and verify GREEN**

Run:

```bash
node --test tests/macos-settings-shortcut.test.mjs
```

Expected: PASS with one passing subtest.

- [ ] **Step 7: Run complete verification**

Run:

```bash
npm run test:fe
npm run build:fe
cargo test --manifest-path src-tauri/Cargo.toml
git diff --check
```

Expected: all frontend and Rust tests pass with zero failures, the frontend build exits 0, and `git diff --check` prints nothing.

- [ ] **Step 8: Commit the implementation**

```bash
git add tests/macos-settings-shortcut.test.mjs src-tauri/src/lib.rs src/App.tsx
git commit -m "feat: add macOS settings shortcut"
```
