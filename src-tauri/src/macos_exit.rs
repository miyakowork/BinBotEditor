// AppKit can quit from the Dock or a system Apple event without ever closing
// the last window. Tao's applicationWillTerminate: is already too late to veto it.
use objc2::runtime::{AnyObject, Imp, Sel};
use objc2::{ffi, sel, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSApplicationTerminateReply};
use std::sync::OnceLock;
use tauri::{AppHandle, Manager};

static APP: OnceLock<AppHandle> = OnceLock::new();

extern "C" fn should_terminate(
    _: &AnyObject,
    _: Sel,
    _: &NSApplication,
) -> NSApplicationTerminateReply {
    if let Some(app) = APP.get() {
        if super::exit_guard_armed(app) && app.get_webview_window("main").is_some() {
            // Cancel this request; the shared confirmation issues app.exit(0).
            super::request_editor_exit(app);
            return NSApplicationTerminateReply::TerminateCancel;
        }
    }
    NSApplicationTerminateReply::TerminateNow
}

pub fn install(app: &AppHandle) -> Result<(), &'static str> {
    let main = MainThreadMarker::new().ok_or("Exit guard needs the main thread")?;
    let delegate = NSApplication::sharedApplication(main)
        .delegate()
        .ok_or("Missing app delegate")?;
    let object: &AnyObject = (&*delegate).as_ref();
    let class = object.class();
    let selector = sel!(applicationShouldTerminate:);
    // SAFETY: Both supported macOS architectures encode the reply (NSUInteger)
    // as Q and arguments as self, selector and NSApplication. Add only this
    // optional delegate method; never replace a runtime's own implementation.
    let installed = unsafe {
        let callback: extern "C" fn(
            &AnyObject,
            Sel,
            &NSApplication,
        ) -> NSApplicationTerminateReply = should_terminate;
        !ffi::class_respondsToSelector(class, selector).as_bool()
            && ffi::class_addMethod(
                class as *const _ as *mut _,
                selector,
                std::mem::transmute::<_, Imp>(callback),
                c"Q@:@".as_ptr(),
            )
            .as_bool()
    };
    if !installed {
        return Err("Cannot add applicationShouldTerminate: to the app delegate");
    }
    APP.set(app.clone())
        .map_err(|_| "Exit guard already installed")
}
