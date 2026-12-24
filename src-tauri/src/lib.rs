mod ai;
mod commands;
mod system_open;
mod terminal;
mod terminal_links;
#[cfg(target_os = "macos")]
mod macos_exit;

use std::collections::HashMap;
use system_open::PendingOpenFiles;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{Emitter, Listener, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

#[cfg(target_os = "macos")]
use tauri::utils::TitleBarStyle;
#[cfg(target_os = "macos")]
use system_open::handle_opened_urls;
use tauri::{RunEvent, WindowEvent};
use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Default)]
struct ExitGuard(AtomicBool);

#[tauri::command]
fn arm_exit_guard(guard: tauri::State<'_, ExitGuard>) {
    guard.0.store(true, Ordering::Release);
}

#[tauri::command]
fn finish_exit(app: tauri::AppHandle) {
    app.state::<ExitGuard>().0.store(false, Ordering::Release);
    app.exit(0);
}

fn exit_guard_armed(app: &tauri::AppHandle) -> bool {
    app.state::<ExitGuard>().0.load(Ordering::Acquire)
}

fn request_editor_exit(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        window.unminimize().ok();
        window.show().ok();
        window.set_focus().ok();
        window.emit("editor-exit-requested", ()).ok();
    }
}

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
        .manage(ExitGuard::default())
        .manage(terminal::TerminalState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            // Restore only persistent application windows. Keep visibility under
            // the "boot-painted" flow below so the transparent window is not
            // shown before its first paint.
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE)
                .build(),
        )
        .setup(move |app| {
            let vault_path = app.path().app_data_dir()?.join("ai-secrets.v1.json");
            app.manage(ai::AiState::vault(ai_service, vault_path));

            // Set macOS Dock icon as early as possible to avoid terminal icon flash
            #[cfg(target_os = "macos")]
            setup_macos_dock_icon();
            #[cfg(target_os = "macos")]
            macos_exit::install(app.handle())?;

            // On Windows/Linux, files opened through OS file associations arrive
            // as command-line arguments. Queue them for the shared frontend drain.
            #[cfg(not(target_os = "macos"))]
            {
                let cli_paths = std::env::args_os().skip(1).filter_map(|arg| {
                    let path = std::path::PathBuf::from(arg);
                    if path.is_file() || path.is_dir() {
                        Some(path.to_string_lossy().into_owned())
                    } else {
                        None
                    }
                });
                app.state::<PendingOpenFiles>().enqueue(cli_paths);
            }

            // Create the main window hidden. It is shown as soon as the inline
            // first-paint boot layer in index.html paints ("boot-painted"),
            // avoiding the transparent shell flash that occurs when a
            // transparent window is shown before the webview paints. The
            // in-window boot screen stays visible until React finishes startup.
            let main_builder =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("BinBot Editor")
                    .inner_size(1200.0, 800.0)
                    .min_inner_size(800.0, 600.0)
                    .decorations(true)
                    .resizable(true)
                    .fullscreen(false)
                    .theme(Some(tauri::Theme::Dark))
                    // Transparent chrome is only required for the macOS overlay
                    // title bar; Windows keeps its native frame and surfaces.
                    .transparent(cfg!(target_os = "macos"))
                    .visible(false)
                    // This is the fallback for first launch or when a saved
                    // position belongs to a display that is no longer present.
                    // The window-state plugin overrides it during creation only
                    // when the saved bounds intersect an available display.
                    .center();
            #[cfg(target_os = "macos")]
            let main_builder = main_builder
                .title_bar_style(TitleBarStyle::Overlay)
                .traffic_light_position(tauri::LogicalPosition::new(
                    MACOS_TRAFFIC_LIGHT_X,
                    MACOS_TOOLBAR_CENTER_Y,
                ))
                .accept_first_mouse(true)
                .hidden_title(true);
            // On Windows the native drop handler intercepts files and blocks the
            // frontend's HTML5 drag-and-drop overlay, so disable it there.
            #[cfg(target_os = "windows")]
            let main_builder = main_builder.disable_drag_drop_handler();
            let main_window = main_builder.build()?;

            // Reveal the main window once its inline boot layer has painted.
            let win_boot = main_window.clone();
            app.listen_any("boot-painted", move |_| {
                win_boot.show().ok();
                win_boot.set_focus().ok();
                win_boot.emit("main-window-shown", ()).ok();
            });

            // Once React has finished startup, focus the window again and
            // notify the editor that the main window is visible. Use
            // `listen_any` so the event is caught regardless of its target.
            let win_ready = main_window.clone();
            app.listen_any("app-ready", move |_| {
                win_ready.show().ok();
                win_ready.set_focus().ok();
                win_ready.emit("main-window-shown", ()).ok();
            });

            // Safety net: make sure the window is shown even if both frontend
            // signals are somehow missed (e.g. a frontend error), so the app
            // can never get stuck fully invisible.
            let win_fallback = main_window.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(15000));
                if !win_fallback.is_visible().unwrap_or(true) {
                    win_fallback.show().ok();
                    win_fallback.set_focus().ok();
                    win_fallback.emit("main-window-shown", ()).ok();
                }
            });

            setup_menu(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            arm_exit_guard,
            finish_exit,
            commands::file_read,
            commands::read_save_target,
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
            terminal_links::terminal_open_url,
            terminal_links::terminal_file_path,
            terminal::terminal_open,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_ack,
            terminal::terminal_close,
            apply_shortcuts,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            match event {
                #[cfg(target_os = "macos")]
                RunEvent::Opened { urls } => handle_opened_urls(app_handle, urls),
                RunEvent::WindowEvent { event: WindowEvent::CloseRequested { api, .. }, label, .. }
                    if label == "main" && exit_guard_armed(app_handle) =>
                {
                    api.prevent_close();
                    request_editor_exit(app_handle);
                }
                // User quits have no code. finish_exit
                // supplies an explicit code, so confirmation cannot loop.
                RunEvent::ExitRequested { api, code: None, .. } if exit_guard_armed(app_handle) && app_handle.get_webview_window("main").is_some() => {
                    api.prevent_exit();
                    request_editor_exit(app_handle);
                }
                RunEvent::Exit => app_handle.state::<terminal::TerminalState>().shutdown(),
                _ => {}
            }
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
    let terminal_focus = cfg!(windows) && accels.contains_key("terminal-focus");
    // App submenu
    let about = MenuItem::with_id(m, "about", "关于 BinBot Editor", true, None::<&str>)?;
    let sep_about = PredefinedMenuItem::separator(m)?;
    let settings = MenuItem::with_id(m, "settings", "设置…", true, Some("CmdOrCtrl+,"))?;
    let sep1 = PredefinedMenuItem::separator(m)?;
    let hide = PredefinedMenuItem::hide(m, Some("隐藏 BinBot Editor"))?;
    let sep2 = PredefinedMenuItem::separator(m)?;
    // The predefined Windows item posts WM_QUIT directly, bypassing close requests.
    let quit = MenuItem::with_id(m, "quit-editor", "退出 BinBot Editor", true, (!terminal_focus).then_some("CmdOrCtrl+Q"))?;
    let app_menu = Submenu::with_items(
        m,
        "BinBot Editor",
        true,
        &[&about, &sep_about, &settings, &sep1, &hide, &sep2, &quit],
    )?;

    // File submenu (customizable accelerators)
    let new_tab = MenuItem::with_id(m, "new-tab", "新建标签页", true, resolve_accel(accels, "new-tab", "CmdOrCtrl+T").as_deref())?;
    let new_terminal = MenuItem::with_id(m, "new-terminal", "新建终端", true, resolve_accel(accels, "new-terminal", "CmdOrCtrl+Shift+T").as_deref())?;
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
            &new_tab,
            &new_file,
            &new_terminal,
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
    let minimize = PredefinedMenuItem::minimize(m, Some("最小化"))?;
    let fullscreen = PredefinedMenuItem::fullscreen(m, Some("全屏"))?;
    let view_menu = Submenu::with_items(m, "视图", true, &[&minimize, &fullscreen])?;

    // Omit predefined Edit accelerators in a Windows PTY. WebView2 still
    // receives clipboard events and Ctrl+C can interrupt shell commands.
    if terminal_focus {
        Menu::with_items(m, &[&app_menu, &file_menu, &view_menu])
    } else {
        Menu::with_items(m, &[&app_menu, &file_menu, &edit_menu, &view_menu])
    }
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
        "quit-editor" => {
            if exit_guard_armed(app_handle) {
                request_editor_exit(app_handle);
            } else {
                app_handle.exit(0);
            }
        }
        "new-tab" => {
            app_handle.emit("menu-new-tab", ()).ok();
        }
        "new-terminal" => {
            app_handle.emit("menu-new-terminal", ()).ok();
        }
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
