# Main Window Centering and Font Defaults Design

## Goal

Make the main application window open centered on its display every time the app starts while preserving the user's last window size. Set the editor, sidebar, and general interface font-size defaults to 16px for users who do not already have saved settings.

## Current Behavior

- The splash window is centered explicitly.
- The window-state plugin restores the main window's saved size and position.
- The main window remains hidden until the frontend emits `app-ready`.
- Editor, sidebar, and UI font sizes default to 14px, 13px, and 13px respectively.
- Settings saved in `localStorage` override defaults when the app starts.

## Window Design

The window-state plugin will continue restoring size and other supported state, but its state flags will exclude both `POSITION` and `VISIBLE`. Excluding `POSITION` makes the startup position an application policy instead of persisted user state. Excluding `VISIBLE` preserves the existing splash and hidden-main-window startup flow.

After the main window builder returns, the plugin has already restored the saved size. The Rust startup code will call `center()` on that built main window before installing the `app-ready` listener and before the window becomes visible. Centering therefore uses the restored size rather than the configured 1200×800 fallback size.

If centering fails, startup continues. The existing `app-ready` and 15-second fallback paths still show and focus the main window, so a placement error cannot leave the application inaccessible.

## Font Default Design

The three defaults in `DEFAULT_SETTINGS` will become:

- `fontSize: 16`
- `sidebarFontSize: 16`
- `uiFontSize: 16`

The root CSS fallback `--ui-font-size` will also become `16px` so the pre-React render and the hydrated application use the same default.

The existing settings merge remains unchanged: values found in the saved `editorSettings` object override `DEFAULT_SETTINGS`. Consequently, existing users retain any saved font sizes, including values equal to the previous defaults. No settings migration or forced reset will run.

## Testing

Regression tests will verify:

1. Window-state flags exclude `POSITION` and `VISIBLE` while retaining size restoration.
2. The main window is centered after it is built and before either normal or fallback visibility paths can show it.
3. The editor, sidebar, UI, and root CSS defaults are all 16px.
4. The settings-loading merge still places persisted values after defaults, preserving existing user choices.

After the focused tests pass, run the complete frontend test suite, the frontend production build, and a Rust `cargo check` for the Tauri application.

## Non-Goals

- Do not center the window again while the app is already running.
- Do not change the splash window behavior.
- Do not reset or migrate existing saved font settings.
- Do not force a fixed window size or disable resizing.
- Do not change font families, line heights, or component-specific relative-size classes.
