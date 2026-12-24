//! Terminal output is untrusted. Only handle an explicit click and never
//! interpolate a URL or filename into a shell command.
use std::path::Path;
use std::process::Command;

fn web_url(input: &str) -> Result<String, String> {
    let invalid = "无法打开这个网址";
    if input.len() > 8192 || input.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(invalid.into());
    }
    let url = tauri::Url::parse(input).map_err(|_| invalid)?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(invalid.into());
    }
    Ok(url.to_string())
}

#[tauri::command]
pub async fn terminal_open_url(url: String) -> Result<(), String> {
    let url = web_url(&url)?;
    #[cfg(target_os = "macos")]
    let mut opener = Command::new("/usr/bin/open");
    #[cfg(windows)]
    let mut opener = {
        let root = std::env::var_os("SystemRoot").ok_or("无法定位 Windows 系统目录")?;
        let mut cmd = Command::new(Path::new(&root).join(r"System32\rundll32.exe"));
        cmd.arg("url.dll,FileProtocolHandler");
        cmd
    };
    #[cfg(not(any(target_os = "macos", windows)))]
    let mut opener = Command::new("xdg-open");
    let mut child = opener.arg(url).spawn().map_err(|_| "无法打开浏览器")?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[tauri::command]
pub async fn terminal_file_path(path: String) -> Result<String, String> {
    local_file(&path)
}

fn local_file(path: &str) -> Result<String, String> {
    let input = Path::new(path);
    if !input.is_absolute() || path.starts_with("//") || path.starts_with(r"\\") {
        return Err("仅可打开本地文件".into());
    }
    let target = input.canonicalize().map_err(|_| "文件不存在或不可访问")?;
    let meta = target.metadata().map_err(|_| "无法读取文件信息")?;
    if !meta.is_file() || meta.len() > 32 * 1024 * 1024 {
        return Err("仅可跳转到 32 MB 以内的常规文件".into());
    }
    let name = target.to_str().ok_or("文件路径无效")?;
    #[cfg(windows)]
    let name = name.strip_prefix(r"\\?\").unwrap_or(name);
    Ok(name.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn terminal_paths_only_resolve_local_regular_files() {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("文档 file.ts");
        std::fs::write(&file, "content").unwrap();
        let resolved = local_file(file.to_str().unwrap()).unwrap();
        assert_eq!(std::fs::read_to_string(resolved).unwrap(), "content");
        assert!(local_file(tmp.path().to_str().unwrap()).is_err());
        assert!(local_file("relative.ts").is_err());
        assert!(local_file("//not-a-local-path/share").is_err());
        assert!(local_file(r"\\server\share\test").is_err());
        #[cfg(unix)]
        assert!(local_file("/dev/null").is_err());
    }

    #[test]
    fn web_links_are_not_shell_commands() {
        for bad in [
            "file:///etc/hosts",
            "javascript:alert(1)",
            "https://user@local.test",
            "https://x\nbad",
            "--help",
        ] {
            assert!(web_url(bad).is_err());
        }
        assert_eq!(
            web_url("http://localhost:5173/test?a=1&b=2").unwrap(),
            "http://localhost:5173/test?a=1&b=2"
        );
    }
}
