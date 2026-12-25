use std::collections::HashSet;
use std::sync::Mutex;

#[cfg(target_os = "macos")]
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri::State;

#[derive(Default)]
pub(crate) struct PendingOpenFiles(Mutex<Vec<String>>);

impl PendingOpenFiles {
    pub(crate) fn enqueue<I, S>(&self, paths: I) -> usize
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        let mut pending = self
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let mut known: HashSet<String> = pending.iter().cloned().collect();
        let mut added = 0;

        for path in paths {
            let path = path.into();
            if path.is_empty() || !known.insert(path.clone()) {
                continue;
            }
            pending.push(path);
            added += 1;
        }

        added
    }

    pub(crate) fn take(&self) -> Vec<String> {
        let mut pending = self
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        std::mem::take(&mut *pending)
    }
}

#[tauri::command]
pub(crate) fn take_pending_open_files(state: State<'_, PendingOpenFiles>) -> Vec<String> {
    state.take()
}

#[cfg(target_os = "macos")]
pub(crate) fn handle_opened_urls(app_handle: &AppHandle, urls: Vec<Url>) {
    let paths = urls.into_iter().filter_map(|url| {
        url.to_file_path()
            .ok()
            .map(|path| path.to_string_lossy().into_owned())
    });

    if app_handle.state::<PendingOpenFiles>().enqueue(paths) == 0 {
        return;
    }

    // The main window is shown immediately with its in-window boot screen;
    // restore a minimized or hidden main window for subsequent Finder opens.
    if let Some(window) = app_handle.get_webview_window("main") {
        app_handle.show().ok();
        window.unminimize().ok();
        window.show().ok();
        window.set_focus().ok();
    }

    app_handle.emit("system-open-files", ()).ok();
}

#[cfg(test)]
mod tests {
    use super::PendingOpenFiles;

    #[test]
    fn pending_paths_preserve_order_deduplicate_and_drain_atomically() {
        let pending = PendingOpenFiles::default();

        assert_eq!(
            pending.enqueue(["/tmp/one.ts", "/tmp/two.md", "/tmp/one.ts"]),
            2
        );
        assert_eq!(pending.enqueue(["/tmp/two.md", "/tmp/three.json"]), 1);
        assert_eq!(
            pending.take(),
            vec!["/tmp/one.ts", "/tmp/two.md", "/tmp/three.json"]
        );
        assert!(pending.take().is_empty());
    }
}
