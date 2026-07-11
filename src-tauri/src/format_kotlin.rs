use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use tauri::{AppHandle, Manager};
use tempfile::Builder;
use wait_timeout::ChildExt;

const MAX_INPUT_BYTES: usize = 5 * 1024 * 1024;
const FORMAT_TIMEOUT: Duration = Duration::from_secs(10);
const JAVA_RELATIVE_PATH: &str = "formatters/ktfmt/jre/bin/java";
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

fn resolve_resource_paths(root: &Path) -> Result<(PathBuf, PathBuf), String> {
    let java = confined_path(root, Path::new(JAVA_RELATIVE_PATH))?;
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
        .take(4096)
        .collect::<String>()
        .trim()
        .to_string()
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
            .map_err(|error| format!("Failed to start bundled Kotlin formatter: {error}"))?;

        let status = match child.wait_timeout(FORMAT_TIMEOUT) {
            Ok(Some(status)) => status,
            Ok(None) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Kotlin formatting timed out after 10 seconds".to_string());
            }
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!(
                    "Failed while waiting for Kotlin formatter: {error}"
                ));
            }
        };

        let mut stderr = Vec::new();
        if let Some(mut pipe) = child.stderr.take() {
            pipe.read_to_end(&mut stderr)
                .map_err(|error| format!("Failed to read Kotlin formatter diagnostics: {error}"))?;
        }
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

#[tauri::command]
pub fn format_kotlin(app: AppHandle, text: String) -> Result<String, String> {
    format_kotlin_with_resources(text, || bundled_paths(&app))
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
        let java = root.path().join(JAVA_RELATIVE_PATH);
        let jar = root.path().join(JAR_RELATIVE_PATH);
        fs::create_dir_all(java.parent().unwrap()).unwrap();
        fs::write(&java, b"java").unwrap();
        fs::write(&jar, b"jar").unwrap();

        let (resolved_java, resolved_jar) = resolve_resource_paths(root.path()).unwrap();
        let resolved_root = root.path().canonicalize().unwrap();
        assert!(resolved_java.starts_with(&resolved_root));
        assert!(resolved_jar.starts_with(&resolved_root));
        assert!(confined_path(root.path(), Path::new("../outside")).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn resource_symlinks_cannot_escape_the_resource_root() {
        use std::os::unix::fs::symlink;

        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::NamedTempFile::new().unwrap();
        let java = root.path().join(JAVA_RELATIVE_PATH);
        fs::create_dir_all(java.parent().unwrap()).unwrap();
        symlink(outside.path(), &java).unwrap();

        assert!(confined_path(root.path(), Path::new(JAVA_RELATIVE_PATH)).is_err());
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

        assert_eq!(
            run_formatter(&java, &jar, "class A{val x=1}").unwrap(),
            "class A {\n    val x = 1\n}\n"
        );
    }
}
