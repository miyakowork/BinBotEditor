//! One opt-in, system-wide shortcut. Keep the editor and its PTYs alive while hidden.
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{
    ipc::{Channel, JavaScriptChannelId},
    AppHandle, Manager, State, Webview, WebviewWindow,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[derive(Default)]
pub(crate) struct WindowShortcut {
    current: Mutex<Option<Shortcut>>,
    recorder: Mutex<Option<Channel<String>>>,
    // Late boot signals and the startup timeout must respect a deliberate hide.
    manually_hidden: AtomicBool,
}

pub(crate) fn manually_hidden(window: &WebviewWindow) -> bool {
    window
        .state::<WindowShortcut>()
        .manually_hidden
        .load(Ordering::Acquire)
}

fn parse(accel: &str) -> Result<Option<Shortcut>, &'static str> {
    if accel.is_empty() {
        return Ok(None);
    }
    let key = accel.rsplit('+').next().unwrap_or_default();
    let allowed = (key.len() == 1 && key.as_bytes()[0].is_ascii_alphanumeric())
        || matches!(
            key,
            "Space" | "Enter" | "Tab" | "Up" | "Down" | "Left" | "Right"
        )
        || matches!(
            key.strip_prefix('F').and_then(|n| n.parse::<u8>().ok()),
            Some(1..=19)
        );
    if !allowed {
        return Err("不支持此全局快捷键，请换一个组合。");
    }
    let shortcut: Shortcut = accel.parse().map_err(|_| "快捷键格式无效。")?;
    if !shortcut
        .mods
        .intersects(Modifiers::SUPER | Modifiers::CONTROL | Modifiers::ALT)
    {
        return Err("请搭配 Command、Ctrl 或 Alt 键。");
    }
    Ok(Some(shortcut))
}

// Register first so that an OS-level collision leaves the previous key working.
fn replace_binding(
    current: &mut Option<Shortcut>,
    next: Option<Shortcut>,
    register: impl Fn(Shortcut) -> bool,
    unregister: impl Fn(Shortcut) -> bool,
) -> Result<(), &'static str> {
    if *current == next {
        return Ok(());
    }
    if let Some(key) = next {
        if !register(key) {
            return Err("此组合键已被占用或系统不支持，请换一个。");
        }
    }
    if let Some(old) = *current {
        if !unregister(old) {
            if let Some(key) = next {
                unregister(key);
            }
            return Err("无法解除原快捷键，请稍后重试。");
        }
    }
    *current = next;
    Ok(())
}

#[tauri::command]
pub(crate) fn set_window_shortcut(
    app: AppHandle,
    state: State<'_, WindowShortcut>,
    accel: String,
) -> Result<(), &'static str> {
    let next = parse(&accel)?;
    let mut current = state.current.lock().map_err(|_| "无法更新快捷键。")?;
    let global = app.global_shortcut();
    replace_binding(
        &mut current,
        next,
        |key| {
            let held = AtomicBool::new(false);
            global
                .on_shortcut(key, move |app, _, event| {
                    let pressed = event.state == ShortcutState::Pressed;
                    if !held.swap(pressed, Ordering::Relaxed) && pressed {
                        if let Err(err) = toggle(app) {
                            eprintln!("Window shortcut failed: {err}");
                        }
                    }
                })
                .is_ok()
        },
        |key| global.unregister(key).is_ok(),
    )
}

// Native menu accelerators and the registered global shortcut can both consume
// the keystroke before the WebView gets a keydown. Record instead of executing.
#[tauri::command]
pub(crate) fn record_window_shortcut(
    webview: Webview,
    state: State<'_, WindowShortcut>,
    recorder: Option<JavaScriptChannelId>,
) {
    *state.recorder.lock().unwrap_or_else(|e| e.into_inner()) =
        recorder.map(|id| id.channel_on(webview));
}

pub(crate) fn capture_action(app: &AppHandle, id: &str) -> bool {
    let recorder = app
        .state::<WindowShortcut>()
        .recorder
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    recorder.is_some_and(|channel| channel.send(id.to_string()).is_ok())
}

fn toggle(app: &AppHandle) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let state = app.state::<WindowShortcut>();
    let minimized = window.is_minimized()?;
    if !minimized && window.is_visible()? && window.is_focused()? {
        if capture_action(app, "toggle-window") {
            return Ok(());
        }
        #[cfg(target_os = "macos")]
        app.hide()?;
        #[cfg(not(target_os = "macos"))]
        window.hide()?;
        state.manually_hidden.store(true, Ordering::Release);
    } else {
        #[cfg(target_os = "macos")]
        app.show()?;
        if minimized {
            window.unminimize()?;
        }
        window.show()?;
        window.set_focus()?;
        state.manually_hidden.store(false, Ordering::Release);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_modified_keys_and_explicit_disable_only() {
        assert_eq!(parse("").unwrap(), None);
        for key in [
            "CmdOrCtrl+Shift+J",
            "Ctrl+Alt+Space",
            "Alt+F8",
            "Ctrl+Left",
            "Alt+1",
        ] {
            assert!(parse(key).unwrap().is_some(), "{key}");
        }
        for key in [
            "A",
            "Shift+J",
            "Ctrl+",
            "Space",
            "Alt+MediaPlayPause",
            "Ctrl+F20",
        ] {
            assert!(parse(key).is_err(), "{key}");
        }
    }

    #[test]
    fn failed_registration_keeps_old_binding_and_same_key_is_a_noop() {
        let old = parse("CmdOrCtrl+Shift+J").unwrap();
        let mut active = old;
        let next = parse("CmdOrCtrl+Shift+L").unwrap();
        replace_binding(&mut active, old, |_| panic!(), |_| panic!()).unwrap();
        assert!(replace_binding(&mut active, next, |_| false, |_| panic!()).is_err());
        assert_eq!(active, old);
    }

    #[test]
    fn unsuccessful_removal_rolls_back_new_key_and_clearing_is_idempotent() {
        let old = parse("CmdOrCtrl+Shift+J").unwrap();
        let next = parse("CmdOrCtrl+Shift+L").unwrap();
        let mut active = old;
        let removed = std::cell::RefCell::new(vec![]);
        assert!(replace_binding(
            &mut active,
            next,
            |_| true,
            |key| {
                removed.borrow_mut().push(key);
                Some(key) != old
            }
        )
        .is_err());
        assert_eq!(*removed.borrow(), [old.unwrap(), next.unwrap()]);
        assert_eq!(active, old);
        replace_binding(&mut active, next, |k| Some(k) == next, |k| Some(k) == old).unwrap();
        assert_eq!(active, next);
        replace_binding(&mut active, None, |_| panic!(), |k| Some(k) == next).unwrap();
        replace_binding(&mut active, None, |_| panic!(), |_| panic!()).unwrap();
        assert_eq!(active, None);
    }
}
