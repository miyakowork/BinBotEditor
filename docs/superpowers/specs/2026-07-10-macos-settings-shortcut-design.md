# macOS Settings Shortcut Design

## Goal

Make the conventional macOS `Command+,` shortcut open the existing settings dialog, with a visible native “设置…” item in the application menu.

## Architecture

Use the existing native-menu event pipeline rather than a WebView-global keyboard listener. `build_menu` will create a fixed `settings` menu item with the Tauri accelerator `CmdOrCtrl+,`. On macOS this renders and behaves as `Command+,`; on other desktop platforms it becomes `Ctrl+,`.

The menu item will live in the application submenu after “关于 BinBot Editor” and before the separator that precedes hide/quit actions. The binding is a platform convention and will remain fixed rather than being added to the user-customizable shortcut registry.

## Event Flow

1. The native menu accelerator activates the menu item with id `settings`.
2. The Rust `on_menu_event` handler emits `menu-settings` through the existing Tauri event channel.
3. The React menu-listener effect receives `menu-settings`.
4. The listener calls the existing `useSettingsStore.getState().openSettings()` action.
5. The existing `settingsOpen && <Settings />` render path displays the dialog.

The toolbar settings button remains unchanged and continues to call the same store action.

## Error Handling

Menu-event emission will follow the existing best-effort `.ok()` convention used by the other menu commands. No duplicate frontend `keydown` listener will be added, so one keypress has one event path and does not depend on the currently focused WebView control.

## Testing

A source-level regression test will verify all four links in the chain:

1. The native menu defines id `settings`, label `设置…`, and accelerator `CmdOrCtrl+,`.
2. The application submenu contains the settings item.
3. Rust maps `settings` to `menu-settings`.
4. React listens for `menu-settings` and calls `openSettings` from the settings store.

After the focused red-green test, run the complete frontend test suite, the frontend production build, and `cargo test` for the Tauri application.

## Non-Goals

- Do not make the settings shortcut user-configurable.
- Do not add a second frontend keyboard listener.
- Do not change settings dialog layout or closing behavior.
- Do not change existing menu commands or toolbar behavior.
