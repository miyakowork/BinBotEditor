use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager};
use tempfile::Builder;
use wait_timeout::ChildExt;

const MAX_INPUT_BYTES: usize = 5 * 1024 * 1024;
const FORMAT_TIMEOUT: Duration = Duration::from_secs(10);
const STDERR_CAPTURE_LIMIT: usize = 8 * 1024;
const STDERR_MESSAGE_LIMIT: usize = 4096;
const JAR_RELATIVE_PATH: &str = "formatters/ktfmt/ktfmt-0.64-with-dependencies.jar";

fn validate_input(text: &str) -> Result<(), String> {
    if text.len() > MAX_INPUT_BYTES {
        return Err("Kotlin input exceeds the 5 MiB limit".to_string());
    }
    Ok(())
}

fn confined_path(root: &Path, relative: &Path) -> Result<PathBuf, String> {
    if relative.is_absolute()
        || relative
            .components()
            .any(|component| !matches!(component, Component::Normal(_)))
    {
        return Err("Formatter resource path escapes its resource root".to_string());
    }

    let canonical_root = root
        .canonicalize()
        .map_err(|error| format!("Formatter resource root is unavailable: {error}"))?;
    let candidate = canonical_root.join(relative);
    let canonical_candidate = candidate
        .canonicalize()
        .map_err(|error| format!("Formatter resource is unavailable: {error}"))?;
    if !canonical_candidate.starts_with(&canonical_root) {
        return Err("Formatter resource path escapes its resource root".to_string());
    }
    Ok(canonical_candidate)
}

fn resolve_java_executable() -> PathBuf {
    if let Some(java_home) = std::env::var_os("JAVA_HOME") {
        let candidate = Path::new(&java_home)
            .join("bin")
            .join(if cfg!(target_os = "windows") {
                "java.exe"
            } else {
                "java"
            });
        if candidate.is_file() {
            return candidate;
        }
    }
    PathBuf::from("java")
}

fn resolve_resource_paths(root: &Path) -> Result<(PathBuf, PathBuf), String> {
    let java = resolve_java_executable();
    let jar = confined_path(root, Path::new(JAR_RELATIVE_PATH))?;
    Ok((java, jar))
}

fn with_temp_kotlin<T>(
    text: &str,
    operation: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let mut input = Builder::new()
        .prefix("binbot-ktfmt-")
        .suffix(".kt")
        .tempfile()
        .map_err(|error| format!("Failed to create Kotlin formatter input: {error}"))?;
    std::io::Write::write_all(&mut input, text.as_bytes())
        .map_err(|error| format!("Failed to write Kotlin formatter input: {error}"))?;
    operation(input.path())
}

fn sanitize_stderr(stderr: &[u8]) -> String {
    String::from_utf8_lossy(stderr)
        .chars()
        .filter(|character| !character.is_control() || matches!(character, '\n' | '\r' | '\t'))
        .take(STDERR_MESSAGE_LIMIT)
        .collect::<String>()
        .trim()
        .to_string()
}

fn read_stderr_bounded(mut stderr: impl Read) -> std::io::Result<Vec<u8>> {
    let mut captured = Vec::with_capacity(STDERR_CAPTURE_LIMIT);
    let mut chunk = [0_u8; 8192];
    loop {
        let count = stderr.read(&mut chunk)?;
        if count == 0 {
            break;
        }
        let remaining = STDERR_CAPTURE_LIMIT.saturating_sub(captured.len());
        captured.extend_from_slice(&chunk[..count.min(remaining)]);
    }
    Ok(captured)
}

fn wait_with_bounded_stderr(
    child: &mut Child,
    timeout: Duration,
) -> Result<(ExitStatus, Vec<u8>), String> {
    let stderr = child.stderr.take().ok_or_else(|| {
        let _ = child.kill();
        let _ = child.wait();
        "Bundled Kotlin formatter stderr was not captured".to_string()
    })?;
    let reader = thread::spawn(move || read_stderr_bounded(stderr));

    let outcome = match child.wait_timeout(timeout) {
        Ok(Some(status)) => Ok(status),
        Ok(None) => {
            let _ = child.kill();
            let _ = child.wait();
            Err("Kotlin formatting timed out after 10 seconds".to_string())
        }
        Err(error) => {
            let _ = child.kill();
            let _ = child.wait();
            Err(format!(
                "Failed while waiting for Kotlin formatter: {error}"
            ))
        }
    };

    let stderr = reader
        .join()
        .map_err(|_| "Kotlin formatter diagnostics reader panicked".to_string())?
        .map_err(|error| format!("Failed to read Kotlin formatter diagnostics: {error}"))?;
    match outcome {
        Ok(status) => Ok((status, stderr)),
        Err(message) => {
            let diagnostics = sanitize_stderr(&stderr);
            if diagnostics.is_empty() {
                Err(message)
            } else {
                Err(format!("{message}: {diagnostics}"))
            }
        }
    }
}

fn run_formatter(java: &Path, jar: &Path, text: &str) -> Result<String, String> {
    with_temp_kotlin(text, |input_path| {
        let mut child = Command::new(java)
            .arg("-jar")
            .arg(jar)
            .arg("--kotlinlang-style")
            .arg(input_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|error| {
                format!(
                    "Java runtime not found (install Java 17+ and set JAVA_HOME or add java to PATH): {error}"
                )
            })?;

        let (status, stderr) = wait_with_bounded_stderr(&mut child, FORMAT_TIMEOUT)?;
        if !status.success() {
            let diagnostics = sanitize_stderr(&stderr);
            return if diagnostics.is_empty() {
                Err(format!("Kotlin formatter exited with status {status}"))
            } else {
                Err(format!(
                    "Kotlin formatter exited with status {status}: {diagnostics}"
                ))
            };
        }

        fs::read_to_string(input_path)
            .map_err(|error| format!("Failed to read formatted Kotlin source: {error}"))
    })
}

fn bundled_paths(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let resource_root = app
        .path()
        .resource_dir()
        .map_err(|error| format!("Failed to resolve application resource directory: {error}"))?;
    match resolve_resource_paths(&resource_root) {
        Ok(paths) => Ok(paths),
        #[cfg(debug_assertions)]
        Err(resource_error) => {
            let debug_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources");
            resolve_resource_paths(&debug_root).map_err(|debug_error| {
                format!(
                    "Bundled Kotlin formatter resources are unavailable ({resource_error}; debug fallback: {debug_error})"
                )
            })
        }
        #[cfg(not(debug_assertions))]
        Err(error) => Err(error),
    }
}

async fn run_blocking<T, F>(operation: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, String> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(operation)
        .await
        .map_err(|error| format!("Kotlin formatter task failed: {error}"))?
}

#[tauri::command]
pub async fn format_kotlin(app: AppHandle, text: String) -> Result<String, String> {
    run_blocking(move || format_kotlin_with_resources(text, || bundled_paths(&app))).await
}

fn format_kotlin_with_resources(
    text: String,
    resources: impl FnOnce() -> Result<(PathBuf, PathBuf), String>,
) -> Result<String, String> {
    validate_input(&text)?;
    if text.is_empty() {
        return Ok(String::new());
    }
    let (java, jar) = resources()?;
    run_formatter(&java, &jar, &text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    #[test]
    fn rejects_input_larger_than_five_mibibytes() {
        let oversized = "x".repeat(MAX_INPUT_BYTES + 1);
        assert_eq!(
            validate_input(&oversized),
            Err("Kotlin input exceeds the 5 MiB limit".to_string())
        );
    }

    #[test]
    fn accepts_empty_input_without_formatting_resources() {
        assert_eq!(
            format_kotlin_with_resources(String::new(), || {
                panic!("empty input must not resolve formatter resources")
            }),
            Ok(String::new())
        );
    }

    #[test]
    fn resource_paths_remain_below_the_resource_root() {
        let root = tempfile::tempdir().unwrap();
        let jar = root.path().join(JAR_RELATIVE_PATH);
        fs::create_dir_all(jar.parent().unwrap()).unwrap();
        fs::write(&jar, b"jar").unwrap();

        let (resolved_java, resolved_jar) = resolve_resource_paths(root.path()).unwrap();
        let resolved_root = root.path().canonicalize().unwrap();
        assert!(resolved_jar.starts_with(&resolved_root));
        assert!(resolved_java.ends_with(if cfg!(target_os = "windows") { "java.exe" } else { "java" })
            || resolved_java == Path::new("java"));
        assert!(confined_path(root.path(), Path::new("../outside")).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn resource_symlinks_cannot_escape_the_resource_root() {
        use std::os::unix::fs::symlink;

        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::NamedTempFile::new().unwrap();
        let jar = root.path().join(JAR_RELATIVE_PATH);
        fs::create_dir_all(jar.parent().unwrap()).unwrap();
        symlink(outside.path(), &jar).unwrap();

        assert!(confined_path(root.path(), Path::new(JAR_RELATIVE_PATH)).is_err());
    }

    #[test]
    fn temporary_input_is_removed_after_an_error() {
        let mut temporary_path = None;
        let result = with_temp_kotlin("class A", |path| {
            temporary_path = Some(path.to_path_buf());
            assert!(path.exists());
            Err::<(), _>("formatter failed".to_string())
        });

        assert_eq!(result, Err("formatter failed".to_string()));
        assert!(!temporary_path.unwrap().exists());
    }

    #[test]
    fn bundled_ktfmt_formats_kotlinlang_style() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources");
        let (java, jar) = resolve_resource_paths(&root).unwrap();
        let Ok(status) = Command::new(&java)
            .arg("-version")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
        else {
            return;
        };
        if !status.success() {
            return;
        }

        assert_eq!(
            run_formatter(&java, &jar, "class A{val x=1}").unwrap(),
            "class A {\n    val x = 1\n}\n"
        );
    }

    #[test]
    fn tauri_resource_mapping_matches_production_runtime_paths() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(
            config["bundle"]["resources"]["resources/formatters/"],
            "formatters/"
        );

        let package_resource_root = tempfile::tempdir().unwrap();
        let jar = package_resource_root.path().join(JAR_RELATIVE_PATH);
        fs::create_dir_all(jar.parent().unwrap()).unwrap();
        fs::write(&jar, b"jar").unwrap();
        assert!(resolve_resource_paths(package_resource_root.path()).is_ok());
    }

    #[test]
    fn async_command_boundary_runs_blocking_work_off_the_caller_thread() {
        let caller = std::thread::current().id();
        let worker = tauri::async_runtime::block_on(run_blocking(move || {
            Ok::<_, String>(std::thread::current().id())
        }))
        .unwrap();

        assert_ne!(worker, caller);
    }

    #[cfg(unix)]
    #[test]
    fn drains_large_stderr_concurrently_and_keeps_diagnostics_bounded() {
        let mut child = Command::new("/bin/sh")
            .args([
                "-c",
                "i=0; while [ \"$i\" -lt 20000 ]; do printf '0123456789abcdef0123456789abcdef\\n' >&2; i=$((i+1)); done; exit 23",
            ])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        let started = Instant::now();

        let (status, stderr) =
            wait_with_bounded_stderr(&mut child, Duration::from_secs(3)).unwrap();

        assert_eq!(status.code(), Some(23));
        assert!(started.elapsed() < Duration::from_secs(3));
        assert!(stderr.len() <= STDERR_CAPTURE_LIMIT);
        assert!(sanitize_stderr(&stderr).len() <= STDERR_MESSAGE_LIMIT);
    }
}
