mod ai;
mod commands;
mod format_kotlin;
mod system_open;
mod translation;

use std::collections::HashMap;
use system_open::PendingOpenFiles;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::utils::TitleBarStyle;
use tauri::{Emitter, Listener, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

#[cfg(target_os = "macos")]
use system_open::handle_opened_urls;
#[cfg(target_os = "macos")]
use tauri::RunEvent;

// Keep the native macOS window controls on the same center line as the
// 44px React toolbar. Tauri treats this y value as the logical top inset
// used to position the standard traffic-light button group.
#[cfg(target_os = "macos")]
const MACOS_TRAFFIC_LIGHT_X: f64 = 14.0;
#[cfg(target_os = "macos")]
const MACOS_TOOLBAR_CENTER_Y: f64 = 22.0;

/// Set the Dock icon early in the app lifecycle on macOS to prevent the default
/// terminal icon from briefly appearing during startup.
#[cfg(target_os = "macos")]
pub fn setup_macos_dock_icon() {
    use objc2::{AnyThread, MainThreadMarker};
    use objc2_app_kit::{NSApplication, NSApplicationActivationPolicy, NSImage};
    use objc2_foundation::NSData;

    unsafe {
        let icon_bytes = include_bytes!("../icons/icon.png");
        let data = NSData::with_bytes(icon_bytes);
        let image = match NSImage::initWithData(NSImage::alloc(), &data) {
            Some(img) => img,
            None => return,
        };
        let mtm = match MainThreadMarker::new() {
            Some(m) => m,
            None => return,
        };
        let app = NSApplication::sharedApplication(mtm);
        app.setActivationPolicy(NSApplicationActivationPolicy::Regular);
        app.setApplicationIconImage(Some(&image));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let ai_service = ai::build_ai_service().expect("failed to initialize AI providers");
    tauri::Builder::default()
        .manage(PendingOpenFiles::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            // Restore only persistent application windows. Splash dimensions
            // are fixed logical pixels; restoring their saved physical pixels
            // on a display with a different scale factor clips the layout.
            // Keep visibility under the "app-ready" flow below to avoid the
            // transparent shell flash from restoring visible=true too early.
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                .with_denylist(&["splash"])
                .build(),
        )
        .setup(move |app| {
            let vault_path = app.path().app_data_dir()?.join("ai-secrets.v1.json");
            app.manage(ai::AiState::vault(ai_service, vault_path));

            // Set macOS Dock icon as early as possible to avoid terminal icon flash
            #[cfg(target_os = "macos")]
            setup_macos_dock_icon();

            // Create a lightweight splash window that appears immediately and
            // shows a loading animation while the main webview boots up.
            // This fills the "blank gap" before the main UI is ready, similar
            // to the IntelliJ IDEA startup screen.
            let splash = WebviewWindowBuilder::new(
                app,
                "splash",
                WebviewUrl::App("splash.html".into()),
            )
            .title("BinBot Editor")
            .inner_size(516.0, 356.0)
            .decorations(false)
            .resizable(false)
            .transparent(true)
            .center()
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .build()?;

            // Create the main window hidden. It is only shown once the frontend
            // has fully rendered and emits the "app-ready" event, avoiding the
            // transparent shell flash (only traffic-light buttons visible) that
            // occurs when a transparent window is shown before the webview paints.
            let main_window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("BinBot Editor")
                    .inner_size(1200.0, 800.0)
                    .min_inner_size(800.0, 600.0)
                    .title_bar_style(TitleBarStyle::Overlay)
                    .traffic_light_position(tauri::LogicalPosition::new(
                        MACOS_TRAFFIC_LIGHT_X,
                        MACOS_TOOLBAR_CENTER_Y,
                    ))
                    .accept_first_mouse(true)
                    .hidden_title(true)
                    .decorations(true)
                    .resizable(true)
                    .fullscreen(false)
                    .transparent(true)
                    .visible(false)
                    // This is the fallback for first launch or when a saved
                    // position belongs to a display that is no longer present.
                    // The window-state plugin overrides it during creation only
                    // when the saved bounds intersect an available display.
                    .center()
                    .build()?;

            #[cfg(target_os = "macos")]
            if let Ok(native_window) = main_window.ns_window() {
                translation::attach_to_window(native_window);
            }

            // Listen for the frontend "app-ready" signal to close the splash
            // and reveal the main window only after React has fully rendered.
            // Use `listen_any` so the event is caught regardless of its target.
            let win_ready = main_window.clone();
            let splash_ready = splash.clone();
            app.listen_any("app-ready", move |_| {
                splash_ready.close().ok();
                win_ready.show().ok();
                win_ready.set_focus().ok();
            });

            // Safety net: make sure the window is shown even if the
            // "app-ready" event is somehow missed (e.g. a frontend error),
            // so the app can never get stuck fully invisible.
            let win_fallback = main_window.clone();
            let splash_fallback = splash.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(15000));
                if !win_fallback.is_visible().unwrap_or(true) {
                    splash_fallback.close().ok();
                    win_fallback.show().ok();
                    win_fallback.set_focus().ok();
                }
            });

            setup_menu(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::file_read,
            commands::file_exists,
            commands::delete_path,
            commands::rename_path,
            commands::reveal_in_file_manager,
            commands::file_save,
            commands::create_file,
            commands::file_get_info,
            commands::list_directory,
            commands::ensure_default_folder,
            commands::list_system_fonts,
            commands::search_files,
            format_kotlin::format_kotlin,
            ai::secrets::ai_secret_set,
            ai::secrets::ai_secret_validate_and_set,
            ai::secrets::ai_secret_delete,
            ai::secrets::ai_secret_is_configured,
            ai::secrets::ai_vault_status,
            ai::secrets::ai_vault_initialize,
            ai::secrets::ai_vault_unlock,
            ai::secrets::ai_vault_lock,
            ai::secrets::ai_vault_change_password,
            ai::secrets::ai_vault_reset,
            ai::secrets::ai_provider_catalog,
            ai::secrets::ai_provider_validate,
            ai::secrets::ai_complete,
            system_open::take_pending_open_files,
            translation::translation_capability,
            translation::translation_languages,
            translation::translation_translate,
            apply_shortcuts,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if let RunEvent::Opened { urls } = event {
                handle_opened_urls(app_handle, urls);
            }

            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}

/// Resolve the accelerator for a customizable menu item.
/// - Not present in the map -> use the built-in default.
/// - Present but empty -> the user cleared it, so no accelerator.
/// - Present with a value -> use the user's custom binding.
fn resolve_accel(accels: &HashMap<String, String>, id: &str, default: &str) -> Option<String> {
    match accels.get(id) {
        Some(s) if s.trim().is_empty() => None,
        Some(s) => Some(s.clone()),
        None => Some(default.to_string()),
    }
}

/// Build the full application menu, resolving customizable accelerators from
/// `accels` (id -> accelerator string). Menu item ids are stable, so the
/// `on_menu_event` handler registered in `setup_menu` keeps working even after
/// the menu is rebuilt at runtime via [`apply_shortcuts`].
fn build_menu<R: Runtime, M: Manager<R>>(
    m: &M,
    accels: &HashMap<String, String>,
) -> tauri::Result<Menu<R>> {
    // App submenu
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

    // File submenu (customizable accelerators)
    let new_file = MenuItem::with_id(m, "new-file", "新建文件", true, resolve_accel(accels, "new-file", "CmdOrCtrl+N").as_deref())?;
    let open_file = MenuItem::with_id(m, "open-file", "打开文件…", true, resolve_accel(accels, "open-file", "CmdOrCtrl+O").as_deref())?;
    let open_folder = MenuItem::with_id(m, "open-folder", "打开文件夹…", true, resolve_accel(accels, "open-folder", "CmdOrCtrl+Shift+O").as_deref())?;
    let sep3 = PredefinedMenuItem::separator(m)?;
    let save_file = MenuItem::with_id(m, "save-file", "保存", true, resolve_accel(accels, "save-file", "CmdOrCtrl+S").as_deref())?;
    let save_as = MenuItem::with_id(m, "save-as", "另存为…", true, resolve_accel(accels, "save-as", "CmdOrCtrl+Shift+S").as_deref())?;
    let sep4 = PredefinedMenuItem::separator(m)?;
    let close_tab = MenuItem::with_id(m, "close-tab", "关闭标签", true, resolve_accel(accels, "close-tab", "CmdOrCtrl+W").as_deref())?;
    let file_menu = Submenu::with_items(
        m,
        "文件",
        true,
        &[
            &new_file,
            &open_file,
            &open_folder,
            &sep3,
            &save_file,
            &save_as,
            &sep4,
            &close_tab,
        ],
    )?;

    // Edit submenu
    let undo = PredefinedMenuItem::undo(m, Some("撤销"))?;
    let redo = PredefinedMenuItem::redo(m, Some("重做"))?;
    let sep5 = PredefinedMenuItem::separator(m)?;
    let cut = PredefinedMenuItem::cut(m, Some("剪切"))?;
    let copy = PredefinedMenuItem::copy(m, Some("复制"))?;
    let paste = PredefinedMenuItem::paste(m, Some("粘贴"))?;
    let select_all = PredefinedMenuItem::select_all(m, Some("全选"))?;
    let sep6 = PredefinedMenuItem::separator(m)?;
    // Find / replace are handled by the in-editor (CodeMirror) keymap and are not
    // customizable, so their accelerators stay fixed.
    let find = MenuItem::with_id(m, "find", "查找…", true, Some("CmdOrCtrl+F"))?;
    let replace = MenuItem::with_id(m, "replace", "替换…", true, Some("CmdOrCtrl+H"))?;
    let sep_find = PredefinedMenuItem::separator(m)?;
    let find_in_files = MenuItem::with_id(m, "find-in-files", "在文件中查找…", true, resolve_accel(accels, "find-in-files", "CmdOrCtrl+Shift+F").as_deref())?;
    let edit_menu = Submenu::with_items(
        m,
        "编辑",
        true,
        &[
            &undo,
            &redo,
            &sep5,
            &cut,
            &copy,
            &paste,
            &select_all,
            &sep6,
            &find,
            &replace,
            &sep_find,
            &find_in_files,
        ],
    )?;

    // View submenu
    let toggle_theme = MenuItem::with_id(m, "toggle-theme", "切换主题", true, resolve_accel(accels, "toggle-theme", "CmdOrCtrl+Shift+T").as_deref())?;
    let minimize = PredefinedMenuItem::minimize(m, Some("最小化"))?;
    let fullscreen = PredefinedMenuItem::fullscreen(m, Some("全屏"))?;
    let view_menu = Submenu::with_items(m, "视图", true, &[&toggle_theme, &minimize, &fullscreen])?;

    Menu::with_items(m, &[&app_menu, &file_menu, &edit_menu, &view_menu])
}

/// Rebuild the native menu with the given customizable accelerators and apply
/// it. Called from the frontend whenever the user changes a shortcut binding.
#[tauri::command]
fn apply_shortcuts(app: tauri::AppHandle, shortcuts: HashMap<String, String>) -> Result<(), String> {
    let menu = build_menu(&app, &shortcuts).map_err(|e| e.to_string())?;
    app.set_menu(menu).map_err(|e| e.to_string())?;
    Ok(())
}

fn setup_menu(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    // Build the menu with default accelerators; the frontend will re-apply any
    // user customizations shortly after startup via `apply_shortcuts`.
    let menu = build_menu(app, &HashMap::new())?;
    app.set_menu(menu)?;

    // Handle menu events
    app.on_menu_event(move |app_handle, event| match event.id().as_ref() {
        "new-file" => {
            app_handle.emit("menu-new-file", ()).ok();
        }
        "open-file" => {
            app_handle.emit("menu-open-file", ()).ok();
        }
        "open-folder" => {
            app_handle.emit("menu-open-folder", ()).ok();
        }
        "save-file" => {
            app_handle.emit("menu-save-file", ()).ok();
        }
        "save-as" => {
            app_handle.emit("menu-save-as", ()).ok();
        }
        "close-tab" => {
            app_handle.emit("menu-close-tab", ()).ok();
        }
        "find" => {
            app_handle.emit("menu-find", ()).ok();
        }
        "replace" => {
            app_handle.emit("menu-replace", ()).ok();
        }
        "find-in-files" => {
            app_handle.emit("menu-find-in-files", ()).ok();
        }
        "toggle-theme" => {
            app_handle.emit("menu-toggle-theme", ()).ok();
        }
        "settings" => {
            app_handle.emit("menu-settings", ()).ok();
        }
        "about" => {
            app_handle.emit("menu-about", ()).ok();
        }
        _ => {}
    });

    Ok(())
}
