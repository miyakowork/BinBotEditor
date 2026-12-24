//! Local PTY sessions. Each session has a private output channel and an opaque
//! id. Only the process and pipes are retained, never the terminal transcript.
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{ipc::Channel, State, WebviewWindow};
use uuid::Uuid;

#[cfg(unix)]
#[path = "terminal_unix.rs"]
mod unix;
#[cfg(windows)]
#[path = "terminal_windows.rs"]
mod windows;

const MAX_IN_FLIGHT: usize = 16;
const MAX_INPUT: usize = 64 * 1024;
const CLOSE_TIMEOUT: Duration = Duration::from_secs(2);
const CLOSED: &str = "终端会话已结束";

#[derive(Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum TerminalEvent {
    Shell { name: &'static str },
    Data { data: String },
    Exit { code: Option<u32> },
    Error { message: &'static str },
}

#[derive(Default)]
struct Flow {
    pending: usize,
    closing: bool,
    reaped: bool,
}

struct Session {
    master: Mutex<Option<Box<dyn MasterPty + Send>>>,
    writer: Mutex<Box<dyn Write + Send>>,
    flow: Mutex<Flow>,
    changed: Condvar,
}

#[derive(Default)]
struct Registry {
    sessions: HashMap<String, Arc<Session>>,
    shutting_down: bool,
}

impl Drop for Registry {
    fn drop(&mut self) {
        // Also signal the workers if the last owner disappears before Exit.
        for session in self.sessions.values() {
            session.close();
        }
    }
}

#[derive(Clone, Default)]
pub struct TerminalState(Arc<Mutex<Registry>>);

fn dimensions(cols: u16, rows: u16) -> Result<PtySize, String> {
    if !(1..=4096).contains(&cols) || !(1..=4096).contains(&rows) {
        return Err("终端行列数无效".into());
    }
    Ok(PtySize {
        rows,
        cols,
        ..PtySize::default()
    })
}

#[derive(Default)]
struct ShellOptions {
    isolated: bool,
    #[cfg(windows)]
    documents: Option<PathBuf>,
}

struct Launch {
    command: CommandBuilder,
    name: &'static str,
    // The shell reads the bootstrap files asynchronously after spawn.
    startup: Option<tempfile::TempDir>,
}

fn shell(cwd: Option<String>, options: ShellOptions) -> Result<Launch, String> {
    let directory = cwd
        .filter(|p| !p.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from)
        })
        .filter(|p| p.is_absolute() && p.is_dir())
        .ok_or("终端工作目录不存在或不可访问")?;

    #[cfg(unix)]
    let mut launch = unix::command(options.isolated, &directory)?;
    #[cfg(windows)]
    let mut launch = {
        let command = windows::command(options.isolated, options.documents.as_deref())?;
        let exe = std::path::Path::new(&command.get_argv()[0]);
        let name = if exe
            .file_stem()
            .is_some_and(|s| s.eq_ignore_ascii_case("pwsh"))
        {
            "pwsh"
        } else {
            "PowerShell"
        };
        Launch {
            command,
            name,
            startup: None,
        }
    };
    let command = &mut launch.command;
    command.cwd(directory);
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    command.env("TERM_PROGRAM", "BinBotEditor");
    Ok(launch)
}

// Keep only a trailing partial UTF-8 sequence (at most three bytes) for the
// next read. Invalid complete sequences are replaced, not dropped.
fn decode(buffer: &mut Vec<u8>, eof: bool) -> String {
    let mut remaining = buffer.as_slice();
    let mut text = String::with_capacity(remaining.len());
    while !remaining.is_empty() {
        match std::str::from_utf8(remaining) {
            Ok(valid) => {
                text.push_str(valid);
                remaining = &[];
            }
            Err(err) => {
                let (prefix, tail) = remaining.split_at(err.valid_up_to());
                text.push_str(std::str::from_utf8(prefix).unwrap());
                remaining = tail;
                if let Some(count) = err.error_len() {
                    text.push('\u{fffd}');
                    remaining = &remaining[count..];
                } else {
                    if eof {
                        text.push('\u{fffd}');
                        remaining = &[];
                    }
                    break;
                }
            }
        }
    }
    buffer.drain(..buffer.len() - remaining.len());
    text
}

impl Session {
    fn close(&self) {
        self.flow.lock().unwrap().closing = true;
        self.changed.notify_all();
    }

    fn wait_closed(&self, timeout: Duration) {
        // Never hold up the app event loop indefinitely on an OS pipe.
        let _ = self
            .changed
            .wait_timeout_while(self.flow.lock().unwrap(), timeout, |s| !s.reaped)
            .unwrap();
    }

    fn ack(&self) {
        let mut flow = self.flow.lock().unwrap();
        flow.pending = flow.pending.saturating_sub(1);
        self.changed.notify_all();
    }

    fn read_output(&self, mut reader: Box<dyn Read + Send>, stream: Channel<TerminalEvent>) {
        let mut chunk = [0u8; 8192];
        let mut buffer = Vec::with_capacity(chunk.len() + 3);
        loop {
            let count = match reader.read(&mut chunk) {
                Ok(n) => n,
                Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                #[cfg(windows)]
                Err(e) if e.kind() == io::ErrorKind::BrokenPipe => 0,
                Err(_) => {
                    if !self.flow.lock().unwrap().closing {
                        let _ = stream.send(TerminalEvent::Error {
                            message: "终端输出连接中断",
                        });
                    }
                    self.close();
                    return;
                }
            };
            buffer.extend_from_slice(&chunk[..count]);
            let data = decode(&mut buffer, count == 0);
            if !data.is_empty() {
                // A credit is returned only after xterm consumes this message.
                let mut flow = self
                    .changed
                    .wait_while(self.flow.lock().unwrap(), |flow| {
                        !flow.closing && flow.pending >= MAX_IN_FLIGHT
                    })
                    .unwrap();
                if !flow.closing {
                    flow.pending += 1;
                    drop(flow);
                    if stream.send(TerminalEvent::Data { data }).is_err() {
                        self.close();
                    }
                }
                // Keep draining after cancellation: ClosePseudoConsole can
                // block on Windows while its output pipe remains full.
            }
            if count == 0 {
                return;
            }
        }
    }

    fn write(&self, data: String, binary: bool) -> Result<(), String> {
        if data.len() > MAX_INPUT {
            return Err("单次终端输入过长".into());
        }
        let bytes = if binary {
            data.chars()
                .map(|c| u8::try_from(c).map_err(|_| "终端二进制输入无效"))
                .collect::<Result<Vec<_>, _>>()?
        } else {
            data.into_bytes()
        };
        let mut writer = self.writer.lock().unwrap();
        let flow = self.flow.lock().unwrap();
        if flow.closing || flow.reaped {
            return Err(CLOSED.into());
        }
        drop(flow);
        writer
            .write_all(&bytes)
            .and_then(|_| writer.flush())
            .map_err(|_| "终端输入失败".to_owned())
    }

    fn resize(&self, size: PtySize) -> Result<(), String> {
        self.master
            .lock()
            .unwrap()
            .as_ref()
            .ok_or(CLOSED)?
            .resize(size)
            .map_err(|_| "无法调整终端尺寸".to_owned())
    }
}

// A child must be waited on even when spawning a worker fails.
struct Shell(Box<dyn Child + Send + Sync>);

impl Drop for Shell {
    fn drop(&mut self) {
        if let Ok(None) = self.0.try_wait() {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
}

impl Shell {
    fn supervise(&mut self, session: &Session) -> Option<u32> {
        // ConPTY can keep stdout open until its master is dropped. Watch the
        // process separately from its output reader to avoid waiting for EOF.
        loop {
            match self.0.try_wait() {
                Ok(Some(status)) => return Some(status.exit_code()),
                Err(_) => return None,
                Ok(None) => {}
            }
            let (flow, _) = session
                .changed
                .wait_timeout_while(
                    session.flow.lock().unwrap(),
                    Duration::from_millis(100),
                    |s| !s.closing,
                )
                .unwrap();
            if flow.closing {
                drop(flow);
                // Job control may have assigned a different foreground group.
                #[cfg(unix)]
                if let Some(group) = session
                    .master
                    .lock()
                    .unwrap()
                    .as_ref()
                    .and_then(|pty| pty.process_group_leader())
                {
                    // SAFETY: this foreground process group comes from our own
                    // controlling PTY. Never pass zero or a special PID.
                    if group > 1 && Some(group as u32) != self.0.process_id() {
                        unsafe {
                            libc::killpg(group, libc::SIGHUP);
                        }
                    }
                }
                // portable-pty sends SIGHUP then escalates if needed on Unix.
                let _ = self.0.kill();
                return self.0.wait().ok().map(|s| s.exit_code());
            }
        }
    }
}

impl TerminalState {
    fn lookup(&self, id: &str) -> Result<Arc<Session>, String> {
        self.0
            .lock()
            .unwrap()
            .sessions
            .get(id)
            .cloned()
            .ok_or_else(|| CLOSED.into())
    }

    fn open(
        &self,
        launch: Launch,
        size: PtySize,
        stream: Channel<TerminalEvent>,
    ) -> Result<String, String> {
        let Launch {
            command,
            name,
            startup,
        } = launch;
        let pair = native_pty_system()
            .openpty(size)
            .map_err(|_| "无法创建本地终端")?;
        let reader = pair
            .master
            .try_clone_reader()
            .map_err(|_| "无法连接终端输出")?;
        let writer = pair.master.take_writer().map_err(|_| "无法连接终端输入")?;
        let mut registry = self.0.lock().unwrap();
        if registry.shutting_down {
            return Err(CLOSED.into());
        }
        let mut child = Shell(
            pair.slave
                .spawn_command(command)
                .map_err(|_| "无法启动本地 Shell")?,
        );
        drop(pair.slave);
        stream
            .send(TerminalEvent::Shell { name })
            .map_err(|_| "无法连接终端窗口")?;
        let session = Arc::new(Session {
            master: Mutex::new(Some(pair.master)),
            writer: Mutex::new(writer),
            flow: Mutex::new(Flow::default()),
            changed: Condvar::new(),
        });
        let id = Uuid::new_v4().to_string();
        let key = id.clone();
        let sessions = Arc::downgrade(&self.0);
        let worker = session.clone();
        thread::Builder::new()
            .name("terminal-child".into())
            .spawn(move || {
                let output = worker.clone();
                let channel = stream.clone();
                let pump = thread::Builder::new()
                    .name("terminal-output".into())
                    .spawn(move || output.read_output(reader, channel));
                if pump.is_err() {
                    worker.close();
                    let _ = stream.send(TerminalEvent::Error {
                        message: "无法启动终端输出",
                    });
                }
                let code = child.supervise(&worker);
                drop(child);
                drop(startup);
                // Release the ConPTY handle while the reader is still draining.
                drop(worker.master.lock().unwrap().take());
                worker.flow.lock().unwrap().reaped = true;
                worker.changed.notify_all();
                if let Ok(pump) = pump {
                    let _ = pump.join();
                }
                if let Some(sessions) = sessions.upgrade() {
                    sessions.lock().unwrap().sessions.remove(&key);
                }
                let _ = stream.send(TerminalEvent::Exit { code });
            })
            .map_err(|_| "无法启动终端会话")?;
        registry.sessions.insert(id.clone(), session);
        Ok(id)
    }

    fn close(&self, id: &str) {
        if let Ok(session) = self.lookup(id) {
            session.close();
            session.wait_closed(CLOSE_TIMEOUT);
            self.0.lock().unwrap().sessions.remove(id);
        }
    }

    pub fn shutdown(&self) {
        let sessions = {
            let mut registry = self.0.lock().unwrap();
            registry.shutting_down = true;
            std::mem::take(&mut registry.sessions)
        };
        for session in sessions.values() {
            session.close();
        }
        let deadline = Instant::now() + CLOSE_TIMEOUT;
        for session in sessions.values() {
            session.wait_closed(deadline.saturating_duration_since(Instant::now()));
        }
    }
}

#[tauri::command]
pub async fn terminal_open(
    window: WebviewWindow,
    state: State<'_, TerminalState>,
    cwd: Option<String>,
    isolated: Option<bool>,
    cols: u16,
    rows: u16,
    stream: Channel<TerminalEvent>,
) -> Result<String, String> {
    if window.label() != "main" {
        return Err("此窗口不支持本地终端".into());
    }
    let size = dimensions(cols, rows)?;
    let registry = state.inner().clone();
    let options = ShellOptions {
        isolated: isolated.unwrap_or_default(),
        #[cfg(windows)]
        documents: {
            use tauri::Manager;
            window.path().document_dir().ok()
        },
    };
    tauri::async_runtime::spawn_blocking(move || registry.open(shell(cwd, options)?, size, stream))
        .await
        .map_err(|_| "无法打开本地终端")?
}

#[tauri::command]
pub async fn terminal_write(
    state: State<'_, TerminalState>,
    id: String,
    data: String,
    binary: Option<bool>,
) -> Result<(), String> {
    let session = state.lookup(&id)?;
    tauri::async_runtime::spawn_blocking(move || session.write(data, binary.unwrap_or(false)))
        .await
        .map_err(|_| "终端输入失败")?
}

#[tauri::command]
pub async fn terminal_resize(
    state: State<'_, TerminalState>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let session = state.lookup(&id)?;
    let size = dimensions(cols, rows)?;
    tauri::async_runtime::spawn_blocking(move || session.resize(size))
        .await
        .map_err(|_| "无法调整终端尺寸")?
}

#[tauri::command]
pub fn terminal_ack(state: State<'_, TerminalState>, id: String) {
    if let Ok(session) = state.lookup(&id) {
        session.ack();
    }
}

#[tauri::command]
pub async fn terminal_close(state: State<'_, TerminalState>, id: String) -> Result<(), String> {
    let registry = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || registry.close(&id))
        .await
        .map_err(|_| "终端关闭失败".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;
    use std::sync::mpsc::{channel, Receiver};
    use tauri::ipc::InvokeResponseBody;

    // Existing lifecycle tests must never execute the developer's startup scripts.
    fn isolated(cwd: Option<String>) -> Launch {
        shell(
            cwd,
            ShellOptions {
                isolated: true,
                ..Default::default()
            },
        )
        .unwrap()
    }

    pub(super) fn output() -> (Channel<TerminalEvent>, Receiver<Value>) {
        let (tx, rx) = channel();
        (
            Channel::new(move |body| {
                let InvokeResponseBody::Json(event) = body else {
                    panic!("expected JSON")
                };
                let _ = tx.send(serde_json::from_str(&event).unwrap());
                Ok(())
            }),
            rx,
        )
    }

    #[test]
    fn utf8_is_incremental_and_keeps_vt_escape_sequences() {
        let raw = "\x1b[32m中文 🦌\x1b[0m".as_bytes();
        for split in 0..=raw.len() {
            let mut buf = raw[..split].to_vec();
            let mut text = decode(&mut buf, false);
            assert!(buf.len() <= 3);
            buf.extend_from_slice(&raw[split..]);
            text.push_str(&decode(&mut buf, true));
            assert_eq!(text.as_bytes(), raw);
            assert!(buf.is_empty());
        }
        assert_eq!(decode(&mut vec![0xff, b'z', 0xe6], true), "�z�");
    }

    #[test]
    fn rejects_invalid_inputs_and_unknown_sessions() {
        assert!(dimensions(0, 30).is_err());
        assert!(dimensions(80, u16::MAX).is_err());
        assert!(shell(Some("../unknown".into()), ShellOptions::default()).is_err());
        let state = TerminalState::default();
        assert!(state.lookup("unknown").is_err());
        state.close("unknown");
        state.shutdown();
    }

    #[cfg(windows)]
    #[test]
    fn live_powershell_uses_conpty_without_persistent_history() {
        let state = TerminalState::default();
        let (stream, rx) = output();
        // The prompt can vary between Windows PowerShell and PowerShell 7.
        // Signal that the startup script ran without depending on its glyphs.
        let mut launch = isolated(None);
        launch
            .command
            .get_argv_mut()
            .last_mut()
            .unwrap()
            .push("\n[Console]::WriteLine('BB-PTY-READY')\n");
        let id = state
            .open(launch, dimensions(160, 32).unwrap(), stream)
            .unwrap();
        assert!(matches!(
            rx.recv().unwrap()["name"].as_str(),
            Some("PowerShell" | "pwsh")
        ));
        let session = state.lookup(&id).unwrap();
        let deadline = Instant::now() + Duration::from_secs(20);
        let mut text = String::new();
        let mut submitted = false;
        loop {
            let event = rx
                .recv_timeout(deadline.saturating_duration_since(Instant::now()))
                .unwrap_or_else(|e| panic!("waiting for PowerShell: {e}, got {text:?}"));
            match event["type"].as_str().unwrap() {
                "data" => {
                    let start = text.len();
                    text.push_str(event["data"].as_str().unwrap());
                    session.ack();
                    // The terminal normally answers ConPTY cursor queries.
                    if text.as_bytes()[start.saturating_sub(3)..]
                        .windows(4)
                        .any(|s| s == b"\x1b[6n")
                    {
                        session.write("\x1b[1;1R".into(), false).unwrap();
                    }
                    if !submitted && text.contains("BB-PTY-READY") {
                        submitted = true;
                        session.resize(dimensions(170, 36).unwrap()).unwrap();
                        session.write(
                            "if (!(Get-Module PSReadLine) -or (Get-PSReadLineOption).HistorySaveStyle -eq 'SaveNothing') { echo ('HIST'+'ORY-OFF') }; exit 7\r".into(),
                            false,
                        ).unwrap();
                    }
                }
                "exit" => {
                    assert_eq!(event["code"], 7);
                    break;
                }
                _ => panic!("terminal I/O error"),
            }
        }
        assert!(text.contains("HISTORY-OFF"));
        assert!(state.lookup(&id).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn live_zsh_pty_uses_the_selected_directory_resizes_and_exits_without_history() {
        let state = TerminalState::default();
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir
            .path()
            .canonicalize()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        let (stream, rx) = output();
        let id = state
            .open(
                isolated(Some(cwd.clone())),
                dimensions(80, 24).unwrap(),
                stream,
            )
            .unwrap();
        assert_eq!(rx.recv().unwrap()["name"], "zsh");
        let session = state.lookup(&id).unwrap();
        session.resize(dimensions(111, 37).unwrap()).unwrap();
        assert!(session.write("x".repeat(MAX_INPUT + 1), false).is_err());
        assert!(session.write("🦌".into(), true).is_err());
        session.write("print -r -- \"DIR=$PWD\"; print -r -- \"HISTORY=$HISTFILE:$SAVEHIST\"; stty size; printf '测试%s\\n' '🦌'; exit 7\r".into(), false).unwrap();
        let mut text = String::new();
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let event = rx
                .recv_timeout(deadline.saturating_duration_since(Instant::now()))
                .unwrap();
            match event["type"].as_str().unwrap() {
                "data" => {
                    text.push_str(event["data"].as_str().unwrap());
                    session.ack();
                }
                "exit" => {
                    assert_eq!(event["code"], 7);
                    break;
                }
                _ => panic!("terminal I/O error"),
            }
        }
        assert!(text.contains(&format!("DIR={cwd}")), "{text:?}");
        assert!(text.contains("HISTORY=/dev/null:0"), "{text:?}");
        assert!(text.contains("37 111"), "{text:?}");
        assert!(text.contains("测试🦌"), "{text:?}");
        assert!(state.lookup(&id).is_err());
        state.close(&id);
    }

    #[cfg(unix)]
    pub(super) fn read_through(session: &Session, rx: &Receiver<Value>, marker: &str) -> String {
        let deadline = Instant::now() + Duration::from_secs(8);
        let mut text = String::new();
        while !text.contains(marker) {
            let event = rx
                .recv_timeout(deadline.saturating_duration_since(Instant::now()))
                .unwrap_or_else(|e| panic!("waiting for {marker:?}: {e}, got {text:?}"));
            assert_eq!(event["type"], "data", "{event:?}");
            let start = text.len();
            text.push_str(event["data"].as_str().unwrap());
            session.ack();
            // Fish waits for the terminal's primary device attributes on
            // startup. An actual xterm view replies to this query itself.
            if text.as_bytes()[start.saturating_sub(3)..]
                .windows(4)
                .any(|s| s == b"\x1b[0c")
            {
                session.write("\x1b[?1;2c".into(), false).unwrap();
            }
        }
        text
    }

    #[cfg(unix)]
    #[test]
    fn zsh_prompt_tracks_git_directory_and_command_lifecycle_without_expanding_names() {
        use std::fs;
        use std::os::unix::fs::PermissionsExt;

        let startup = isolated(None).startup.unwrap();
        assert_eq!(
            startup.path().metadata().unwrap().permissions().mode() & 0o777,
            0o700
        );
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().canonicalize().unwrap();
        let project = root.join("中文 %F{red} $(touch MARK);x\u{7}");
        fs::create_dir(&project).unwrap();
        // A minimal unborn repository avoids loading global git templates.
        fs::create_dir_all(project.join(".git/refs/heads")).unwrap();
        fs::create_dir(project.join(".git/objects")).unwrap();
        fs::write(project.join(".git/HEAD"), "ref: refs/heads/feature/ui\n").unwrap();
        fs::write(project.join("file.txt"), "dirty").unwrap();

        let state = TerminalState::default();
        let (stream, rx) = output();
        let id = state
            .open(
                isolated(Some(project.to_string_lossy().into_owned())),
                dimensions(200, 36).unwrap(),
                stream,
            )
            .unwrap();
        let session = state.lookup(&id).unwrap();
        let prompt = "\x1b]633;B\x07";
        assert_eq!(rx.recv().unwrap()["name"], "zsh");
        let first = read_through(&session, &rx, prompt);
        let clean = project.to_string_lossy().replace('\u{7}', "");
        assert!(
            first.contains(&format!("\x1b]633;P;Cwd={clean}\x07")),
            "{first:?}"
        );
        assert!(
            first.contains("\x1b]633;P;Branch=feature/ui*\x07"),
            "{first:?}"
        );
        assert!(first
            .split_once("\x1b]633;A\x07")
            .unwrap()
            .1
            .contains("%F{red} $(touch MARK)"));
        assert!(!first.contains("633;D;"));

        session.write("false\r".into(), false).unwrap();
        let failure = read_through(&session, &rx, prompt);
        assert!(failure.contains("\x1b]633;C\x07"), "{failure:?}");
        assert!(failure.contains("\x1b]633;D;1;") && failure.contains("Exit 1"));
        session
            .write(
                "print -r -- \"RC=$? DOT=${ZDOTDIR-unset}\"; cd ..\r".into(),
                false,
            )
            .unwrap();
        let success = read_through(&session, &rx, prompt);
        assert!(success.contains("RC=1 DOT=unset"));
        assert!(success.contains("\x1b]633;D;0;"));
        assert!(success.contains(&format!("\x1b]633;P;Cwd={}\x07", root.display())));
        assert!(success.contains("\x1b]633;P;Branch=\x07"));
        assert!(!project.join("MARK").exists());
        state.close(&id);
    }

    #[cfg(unix)]
    #[test]
    fn zsh_highlighting_is_inert_and_suggestions_require_explicit_acceptance() {
        let dir = tempfile::tempdir().unwrap();
        let state = TerminalState::default();
        let (stream, rx) = output();
        let id = state
            .open(
                isolated(Some(dir.path().to_string_lossy().into_owned())),
                dimensions(120, 24).unwrap(),
                stream,
            )
            .unwrap();
        let session = state.lookup(&id).unwrap();
        let prompt = "\x1b]633;B\x07";
        assert_eq!(rx.recv().unwrap()["name"], "zsh");
        read_through(&session, &rx, prompt);
        session
            .write("git commit -m '测试' $(touch MARK) # safe".into(), false)
            .unwrap();
        let edit = read_through(&session, &rx, "\x1b[90m#");
        for color in ["34", "36", "33", "32", "35"] {
            assert!(edit.contains(&format!("\x1b[{color}m")), "{edit:?}");
        }
        assert!(!edit.contains("633;C"));
        session.write("\x03".into(), false).unwrap();
        read_through(&session, &rx, prompt);
        assert!(!dir.path().join("MARK").exists());

        session.write("mkdir -p nested\r".into(), false).unwrap();
        read_through(&session, &rx, prompt);
        session.write("mk".into(), false).unwrap();
        let tip = read_through(&session, &rx, "dir -p nested");
        assert!(tip.contains("\x1b[90m"));
        session.write("\x1b[C\r".into(), false).unwrap();
        let accepted = read_through(&session, &rx, prompt);
        assert!(accepted.contains("633;D;0;"), "{accepted:?}");

        session
            .write("mkdir private_token\r".into(), false)
            .unwrap();
        read_through(&session, &rx, prompt);
        session.write("mk".into(), false).unwrap();
        let filtered = read_through(&session, &rx, "dir -p nested");
        assert!(!filtered.contains("private_token"));
        state.close(&id);
    }

    #[cfg(unix)]
    #[test]
    fn closing_stops_a_foreground_job_and_releases_its_output_reader() {
        let state = TerminalState::default();
        let (stream, rx) = output();
        let id = state
            .open(isolated(None), dimensions(80, 24).unwrap(), stream)
            .unwrap();
        assert_eq!(rx.recv().unwrap()["name"], "zsh");
        let session = state.lookup(&id).unwrap();
        // Signal readiness from the child, without matching the PTY echo.
        session
            .write(
                "/bin/sh -c 'echo READY-$((1+1)); exec /bin/sleep 10'\r".into(),
                false,
            )
            .unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        let mut text = String::new();
        while !text.contains("READY-2") {
            let event = rx
                .recv_timeout(deadline.saturating_duration_since(Instant::now()))
                .unwrap();
            text.push_str(event["data"].as_str().unwrap());
            session.ack();
        }
        state.close(&id);
        assert!(state.lookup(&id).is_err());
        assert!(session.flow.lock().unwrap().reaped);
        loop {
            let event = rx
                .recv_timeout(deadline.saturating_duration_since(Instant::now()))
                .unwrap();
            if event["type"] == "exit" {
                break;
            }
            assert_eq!(event["type"], "data");
        }
    }

    #[cfg(unix)]
    #[test]
    fn backpressure_is_bounded_and_closing_one_session_does_not_stop_another() {
        let state = TerminalState::default();
        let (stream, rx) = output();
        let first = state
            .open(isolated(None), dimensions(80, 24).unwrap(), stream)
            .unwrap();
        assert_eq!(rx.recv().unwrap()["name"], "zsh");
        let (stream, _rx) = output();
        let second = state
            .open(isolated(None), dimensions(80, 24).unwrap(), stream)
            .unwrap();
        assert_ne!(first, second);
        let session = state.lookup(&first).unwrap();
        session
            .write(
                "repeat 50000 print -r -- '012345678901234567890123456789'\r".into(),
                false,
            )
            .unwrap();
        for _ in 0..MAX_IN_FLIGHT {
            assert_eq!(
                rx.recv_timeout(Duration::from_secs(3)).unwrap()["type"],
                "data"
            );
        }
        assert!(rx.recv_timeout(Duration::from_millis(80)).is_err());
        session.ack();
        assert_eq!(
            rx.recv_timeout(Duration::from_secs(3)).unwrap()["type"],
            "data"
        );
        state.close(&first);
        assert!(session.flow.lock().unwrap().reaped);
        assert!(session.write("a".into(), false).is_err());
        let other = state.lookup(&second).unwrap();
        assert!(!other.flow.lock().unwrap().closing);
        state.shutdown();
        assert!(other.flow.lock().unwrap().reaped);
        assert!(state.lookup(&second).is_err());
        assert!(state
            .open(isolated(None), dimensions(80, 24).unwrap(), output().0)
            .is_err());
    }
}
