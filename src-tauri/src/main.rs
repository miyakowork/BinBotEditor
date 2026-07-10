// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Set Dock icon BEFORE Tauri initializes NSApplication.
    // This ensures the custom icon is present from the very moment macOS
    // registers the process in the Dock, eliminating the default terminal
    // icon flash that otherwise appears during startup.
    #[cfg(target_os = "macos")]
    app_lib::setup_macos_dock_icon();

    app_lib::run()
}
