use serde::Serialize;
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

/// 全局搜索结果条目
#[derive(Serialize, Clone)]
pub struct SearchResult {
    pub file_path: String,
    pub file_name: String,
    pub line_number: u64,
    pub line_content: String,
}

#[derive(Serialize)]
pub struct FileInfo {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub extension: String,
    pub last_modified: u64,
    pub is_dir: bool,
}

#[derive(Serialize, Clone)]
pub struct DirEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<DirEntry>>, // 仅目录有子项
    /// 紧凑包显示名（如 "com.example.project"），仅 Java 项目中合并的中间目录有此值
    pub compact_name: Option<String>,
    /// 紧凑链最深层目录的路径，展开时用此路径加载子级
    pub deep_path: Option<String>,
}

/// 需要排除的目录名
const EXCLUDED_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    "__pycache__",
    ".DS_Store",
];

/// 检测目录是否为 Java 工程（存在 pom.xml、build.gradle 或 src/main/java）
fn is_java_project(root: &Path) -> bool {
    if root.join("pom.xml").exists() || root.join("build.gradle").exists() || root.join("build.gradle.kts").exists() {
        return true;
    }
    let src = root.join("src");
    if src.join("main/java").is_dir() || src.join("test/java").is_dir() {
        return true;
    }
    false
}

/// 检测目录是否位于 Java 工程内（向上查找最多 8 层祖先目录）。
/// 确保 src/main/java/com/example 等子目录也能被识别为 Java 工程。
fn is_inside_java_project(dir: &Path) -> bool {
    let mut current = Some(dir);
    for _ in 0..8 {
        match current {
            Some(p) => {
                if is_java_project(p) {
                    return true;
                }
                current = p.parent();
            }
            None => break,
        }
    }
    false
}

/// 探测目录的直接子项（仅1级），用于紧凑链检测
fn probe_children(path: &Path) -> Vec<DirEntry> {
    let mut entries = Vec::new();
    let read = match fs::read_dir(path) {
        Ok(r) => r,
        Err(_) => return entries,
    };
    for entry in read.flatten() {
        let entry_path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = entry_path.is_dir();
        if EXCLUDED_DIRS.contains(&name.as_str()) { continue; }
        if is_dir && name.starts_with('.') { continue; }
        let children = if is_dir { Some(Vec::new()) } else { None };
        entries.push(DirEntry {
            name,
            path: entry_path.to_string_lossy().to_string(),
            is_dir,
            children,
            compact_name: None,
            deep_path: None,
        });
    }
    sort_entries(&mut entries);
    entries
}

/// 对目录条目排序：目录在前、文件在后，同类按字母顺序
fn sort_entries(entries: &mut Vec<DirEntry>) {
    entries.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });
}

/// 解析单子目录链（Compact Middle Packages）。
/// 如果目录仅有1个子目录且无文件，则加载该子目录的 children 以继续链式检测。
/// 这样 compact_dirs 可以检测到多层的紧凑链（如 com/example/project）。
fn resolve_single_child_dirs(mut entries: Vec<DirEntry>) -> Vec<DirEntry> {
    let dir_count = entries.iter().filter(|e| e.is_dir).count();
    let file_count = entries.len() - dir_count;

    if dir_count == 1 && file_count == 0 {
        // 唯一子目录的 children 为空（未加载），探测其子级以支持更长的紧凑链
        let dir = entries.remove(0);
        let children = probe_children(Path::new(&dir.path));
        // 递归解析子级中的单子目录链
        let resolved_children = resolve_single_child_dirs(children);
        dir_with_children(dir, resolved_children)
    } else {
        // 多子目录或含文件，无需解析
        entries
    }
}

/// 将探测到的 children 赋给目录条目
fn dir_with_children(mut dir: DirEntry, children: Vec<DirEntry>) -> Vec<DirEntry> {
    dir.children = Some(children);
    vec![dir]
}

/// 对单层目录列表执行 Compact Middle Packages 合并。
/// 条件：一个目录仅包含1个子项且该子项为目录 → 合并为 "parent.child" 显示。
fn compact_dirs(entries: Vec<DirEntry>) -> Vec<DirEntry> {
    let dir_count = entries.iter().filter(|e| e.is_dir).count();
    let file_count = entries.len() - dir_count;

    if dir_count != 1 || file_count != 0 {
        return entries;
    }

    let dir = entries.into_iter().next().unwrap();
    merge_compact_chain(dir)
}

/// 递归合并单个目录的紧凑链
fn merge_compact_chain(mut dir: DirEntry) -> Vec<DirEntry> {
    let children = match dir.children.take() {
        Some(c) => c,
        None => return vec![dir],
    };

    let sub_dir_count = children.iter().filter(|e| e.is_dir).count();
    let sub_file_count = children.len() - sub_dir_count;

    if sub_dir_count == 1 && sub_file_count == 0 {
        let sub_dir = children.into_iter().next().unwrap();
        let compact_name = format!(
            "{}.{}",
            dir.compact_name.as_deref().unwrap_or(&dir.name),
            sub_dir.name
        );
        let deep_path = sub_dir.deep_path.clone().unwrap_or_else(|| sub_dir.path.clone());

        let merged = DirEntry {
            name: dir.name,
            path: dir.path,
            is_dir: true,
            children: sub_dir.children,
            compact_name: Some(compact_name),
            deep_path: Some(deep_path),
        };
        merge_compact_chain(merged)
    } else {
        vec![dir]
    }
}

/// 读取指定目录的直接子项（仅1级，不递归）。
/// 目录的 children 为 Some(vec![])，表示尚未加载。
fn read_dir_flat(path: &Path) -> Vec<DirEntry> {
    let mut entries: Vec<DirEntry> = Vec::new();

    let read = match fs::read_dir(path) {
        Ok(r) => r,
        Err(_) => return entries,
    };

    for entry in read.flatten() {
        let entry_path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        let is_dir = entry_path.is_dir();

        // 排除 EXCLUDED_DIRS 中的目录
        if EXCLUDED_DIRS.contains(&name.as_str()) {
            continue;
        }

        // 过滤以 . 开头的隐藏目录
        if is_dir && name.starts_with('.') {
            continue;
        }

        // 目录标记为未加载（children 为空），文件无 children
        let children = if is_dir { Some(Vec::new()) } else { None };

        entries.push(DirEntry {
            name,
            path: entry_path.to_string_lossy().to_string(),
            is_dir,
            children,
            compact_name: None,
            deep_path: None,
        });
    }

    // 目录排前面，文件在后面；同类按字母顺序（不区分大小写）排序
    sort_entries(&mut entries);

    entries
}

#[tauri::command]
pub fn list_directory(path: String) -> Result<Vec<DirEntry>, String> {
    let p = Path::new(&path);
    if !p.is_dir() {
        return Err(format!("Not a directory: {}", path));
    }
    let entries = read_dir_flat(p);

    // Java 工程启用 Compact Middle Packages（向上查找祖先确认）
    if is_inside_java_project(p) {
        // 先解析单子目录链（探测深层子级），再执行紧凑合并
        let resolved = resolve_single_child_dirs(entries);
        Ok(compact_dirs(resolved))
    } else {
        Ok(entries)
    }
}

/// 确保默认工作目录存在：用户主目录下的 `binbot_editor` 目录，不存在则创建。
/// 返回该目录的绝对路径字符串。
#[tauri::command]
pub fn ensure_default_folder() -> Result<String, String> {
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .ok_or_else(|| "无法获取用户主目录".to_string())?;
    let dir = Path::new(&home).join("binbot_editor");
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("创建默认工作目录失败: {}", e))?;
    }
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn file_read(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("Failed to read file: {}", e))
}

#[tauri::command]
pub fn file_exists(path: String) -> Result<bool, String> {
    Path::new(&path)
        .try_exists()
        .map_err(|e| format!("Failed to check file existence: {}", e))
}

/// Permanently delete a file, or recursively delete a directory and its contents.
#[tauri::command]
pub fn delete_path(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(format!("路径不存在: {}", path));
    }

    if target.is_dir() {
        fs::remove_dir_all(target).map_err(|e| format!("删除文件夹失败: {}", e))
    } else {
        fs::remove_file(target).map_err(|e| format!("删除文件失败: {}", e))
    }
}

/// Rename a file or directory within its current parent without overwriting.
#[tauri::command]
pub fn rename_path(path: String, new_name: String) -> Result<String, String> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err("名称不能为空".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("名称不能是 . 或 ..".to_string());
    }
    if new_name.contains('/') || new_name.contains('\\') {
        return Err("名称不能包含路径分隔符".to_string());
    }

    let source = Path::new(&path);
    if !source.exists() {
        return Err(format!("路径不存在: {}", path));
    }
    let parent = source
        .parent()
        .ok_or_else(|| "无法重命名没有父目录的路径".to_string())?;
    let destination = parent.join(&new_name);
    if destination == source {
        return Ok(path);
    }
    if destination.exists() {
        return Err(format!("目标已存在: {}", destination.to_string_lossy()));
    }

    fs::rename(source, &destination).map_err(|e| format!("重命名失败: {}", e))?;
    Ok(destination.to_string_lossy().into_owned())
}

/// 在系统文件管理器中显示指定文件（并选中该文件）。
/// macOS 使用 `open -R`，Windows 使用 `explorer /select,`，Linux 回退到打开所在目录。
#[tauri::command]
pub fn reveal_in_file_manager(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("路径不存在: {}", path));
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .spawn()
            .map_err(|e| format!("无法在访达中显示: {}", e))?;
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(format!("/select,{}", path))
            .spawn()
            .map_err(|e| format!("无法在资源管理器中显示: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        let dir = p.parent().unwrap_or(p);
        std::process::Command::new("xdg-open")
            .arg(dir)
            .spawn()
            .map_err(|e| format!("无法在文件管理器中显示: {}", e))?;
    }

    Ok(())
}

// An alias of an open file must not get a fresh baseline via Save As: it
// could bypass the conflict check or overwrite another tab's backing file.
#[tauri::command]
pub fn read_save_target(path: String, open_paths: Vec<String>) -> Result<Option<String>, String> {
    let target = match fs::canonicalize(&path) {
        Ok(target) => target,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("无法检查另存目标：{e}")),
    };
    if open_paths.iter().any(|p| fs::canonicalize(p).as_ref().ok() == Some(&target)) {
        return Err("目标指向已打开的文件，请选择其他文件名。".into());
    }
    if !target.is_file() {
        return Err("请选择普通文件。".into());
    }
    fs::read_to_string(target).map(Some).map_err(|e| format!("无法检查另存目标：{e}"))
}

// Write the new bytes before touching the original. Keep staging in the same
// directory so that publishing the file is a single filesystem operation.
fn stage_text(path: &Path, content: &str) -> Result<tempfile::NamedTempFile, String> {
    use std::io::Write;
    let parent = path.parent().ok_or("无效的文件路径")?;
    let mut staged = tempfile::NamedTempFile::new_in(parent)
        .map_err(|e| format!("无法创建临时文件：{e}"))?;
    staged.write_all(content.as_bytes()).and_then(|_| staged.as_file().sync_all())
        .map_err(|e| format!("写入文件失败：{e}"))?;
    Ok(staged)
}

#[cfg(target_os = "macos")]
fn copy_file_attributes(source: &fs::File, staged: &fs::File) -> std::io::Result<()> {
    use std::os::fd::AsRawFd;
    // <copyfile.h>: carry Finder tags and ACLs to the replacement inode,
    // without copying data or resetting the modification time.
    const COPYFILE_ACL: u32 = 1 << 0;
    const COPYFILE_XATTR: u32 = 1 << 2;
    extern "C" {
        fn fcopyfile(src: i32, dst: i32, state: *mut std::ffi::c_void, flags: u32) -> i32;
    }
    // SAFETY: both file descriptors stay open for the entire synchronous call.
    let status = unsafe {
        fcopyfile(
            source.as_raw_fd(),
            staged.as_raw_fd(),
            std::ptr::null_mut(),
            COPYFILE_ACL | COPYFILE_XATTR,
        )
    };
    if status == 0 { Ok(()) } else { Err(std::io::Error::last_os_error()) }
}

#[tauri::command]
pub fn file_save(path: String, content: String, expected_content: String) -> Result<(), String> {
    const CONFLICT: &str = "文件已在外部修改或删除，未覆盖磁盘内容。请另存为其他文件后对比。";
    // Follow a symlink to its target rather than replacing the link itself.
    let target = fs::canonicalize(&path).map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => CONFLICT.to_owned(),
        _ => format!("无法访问文件：{e}"),
    })?;
    let metadata = fs::metadata(&target).map_err(|e| format!("无法读取文件属性：{e}"))?;
    if !metadata.is_file() || metadata.permissions().readonly() {
        return Err("文件不可写，请另存为其他文件。".into());
    }
    #[cfg(unix)]
    if std::os::unix::fs::MetadataExt::nlink(&metadata) > 1 {
        return Err("此文件存在多个硬链接，直接替换会断开关联。请另存为其他文件。".into());
    }
    let original = fs::OpenOptions::new().read(true).write(true).open(&target)
        .map_err(|e| format!("无法打开文件进行写入：{e}"))?;
    let staged = stage_text(&target, &content)?;
    staged.as_file().set_permissions(metadata.permissions())
        .map_err(|e| format!("无法保留文件权限：{e}"))?;
    #[cfg(target_os = "macos")]
    copy_file_attributes(&original, staged.as_file())
        .map_err(|e| format!("无法保留文件属性：{e}"))?;
    drop(original);
    // Compare the actual bytes at commit time. Same-size, same-mtime edits count.
    if fs::canonicalize(&path).ok().as_ref() != Some(&target)
        || fs::read(&target).map_err(|_| CONFLICT)? != expected_content.as_bytes()
    {
        return Err(CONFLICT.into());
    }
    staged.persist(&target).map_err(|e| format!("无法保存文件：{}", e.error))?;
    Ok(())
}

/// 在指定目录中创建新文件。若文件已存在则报错（避免覆盖）；
/// 若父目录不存在则自动创建。
#[tauri::command]
pub fn create_file(path: String, content: String) -> Result<(), String> {
    let p = Path::new(&path);
    if p.exists() {
        return Err(format!("文件已存在: {}", path));
    }
    if let Some(parent) = p.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {}", e))?;
        }
    }
    stage_text(p, &content)?.persist_noclobber(p).map_err(|e| {
        if e.error.kind() == std::io::ErrorKind::AlreadyExists {
            format!("文件已存在: {path}")
        } else {
            format!("创建文件失败：{}", e.error)
        }
    })?;
    Ok(())
}

#[tauri::command]
pub fn file_get_info(path: String) -> Result<FileInfo, String> {
    let p = Path::new(&path);
    let metadata = fs::metadata(&path).map_err(|e| format!("Failed to get file info: {}", e))?;

    let name = p
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();

    let extension = p
        .extension()
        .map(|e| e.to_string_lossy().to_string())
        .unwrap_or_default();

    let last_modified = metadata
        .modified()
        .map_err(|e| format!("Failed to get modified time: {}", e))?
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    Ok(FileInfo {
        name,
        path: path.clone(),
        size: metadata.len(),
        extension,
        last_modified,
        is_dir: metadata.is_dir(),
    })
}

#[tauri::command]
pub fn list_system_fonts() -> Result<Vec<String>, String> {
    let font_extensions = ["ttf", "otf", "ttc", "dfont"];

    let mut font_dirs: Vec<std::path::PathBuf> = Vec::new();

    #[cfg(target_os = "macos")]
    {
        font_dirs.push(std::path::PathBuf::from("/System/Library/Fonts"));
        font_dirs.push(std::path::PathBuf::from("/Library/Fonts"));
        if let Some(home) = std::env::var_os("HOME") {
            font_dirs.push(std::path::PathBuf::from(home).join("Library/Fonts"));
        }
    }

    #[cfg(target_os = "windows")]
    {
        let windows_dir = std::env::var_os("WINDIR")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|| std::path::PathBuf::from(r"C:\Windows"));
        font_dirs.push(windows_dir.join("Fonts"));
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
            font_dirs.push(
                std::path::PathBuf::from(local_app_data).join("Microsoft/Windows/Fonts"),
            );
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        if let Some(home) = std::env::var_os("HOME") {
            let home = std::path::PathBuf::from(home);
            font_dirs.push(home.join(".fonts"));
            font_dirs.push(home.join(".local/share/fonts"));
        }
        font_dirs.push(std::path::PathBuf::from("/usr/share/fonts"));
        font_dirs.push(std::path::PathBuf::from("/usr/local/share/fonts"));
    }

    let mut font_names = BTreeSet::new();

    for dir in &font_dirs {
        let entries = match fs::read_dir(dir) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let path = entry.path();

            // Skip directories (but could recurse into .bundle dirs if needed)
            if path.is_dir() {
                continue;
            }

            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_lowercase();

            if !font_extensions.contains(&ext.as_str()) {
                continue;
            }

            let stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();

            if stem.is_empty() {
                continue;
            }

            // Clean up font name: remove common suffixes like -Regular, -Bold, etc.
            let cleaned = clean_font_name(&stem);
            if !cleaned.is_empty() {
                font_names.insert(cleaned);
            }
        }
    }

    Ok(font_names.into_iter().collect())
}

/// Clean a font file stem into a human-readable font family name.
/// e.g. "JetBrainsMono-Regular" -> "JetBrains Mono"
///      "SF-Mono-Regular" -> "SF Mono"
///      "FiraCode-Bold" -> "Fira Code"
fn clean_font_name(stem: &str) -> String {
    // Remove common weight/style suffixes
    let suffixes = [
        "-Regular", "-Bold", "-Italic", "-BoldItalic", "-BoldOblique",
        "-Light", "-LightItalic", "-Medium", "-MediumItalic",
        "-SemiBold", "-SemiBoldItalic", "-ExtraBold", "-ExtraBoldItalic",
        "-Thin", "-ThinItalic", "-ExtraLight", "-ExtraLightItalic",
        "-Black", "-BlackItalic", "-Heavy", "-HeavyItalic",
        "-Retina", "-Book", "-BookItalic",
    ];

    let mut name = stem.to_string();
    for suffix in &suffixes {
        if name.ends_with(suffix) {
            name = name[..name.len() - suffix.len()].to_string();
            break;
        }
    }

    // Insert spaces before uppercase letters that follow lowercase letters (camelCase boundary)
    let mut result = String::with_capacity(name.len() + 4);
    let chars: Vec<char> = name.chars().collect();
    for (i, &ch) in chars.iter().enumerate() {
        if i > 0 && ch.is_uppercase() {
            let prev = chars[i - 1];
            // Insert space if previous char is lowercase, or if next char is lowercase (for runs like "SF" -> keep together)
            if prev.is_lowercase()
                || prev.is_ascii_digit()
                || (prev.is_uppercase() && i + 1 < chars.len() && chars[i + 1].is_lowercase())
            {
                result.push(' ');
            }
        } else if ch == '-' || ch == '_' {
            result.push(' ');
            continue;
        }
        result.push(ch);
    }

    // Collapse multiple spaces and trim
    let cleaned: String = result
        .split_whitespace()
        .collect::<Vec<&str>>()
        .join(" ");

    cleaned
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn file_save_rejects_same_size_external_edits_even_with_the_same_mtime() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("collision.txt");
        let path = file.to_string_lossy().into_owned();
        let write_at_fixed_time = |text: &str| {
            fs::write(&file, text).unwrap();
            let handle = fs::OpenOptions::new().write(true).open(&file).unwrap();
            handle.set_modified(UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000)).unwrap();
        };
        write_at_fixed_time("original");
        let baseline = file_read(path.clone()).unwrap();
        let before = fs::metadata(&file).unwrap();
        write_at_fixed_time("external");
        let after = fs::metadata(&file).unwrap();
        assert_eq!(before.len(), after.len());
        assert_eq!(before.modified().unwrap(), after.modified().unwrap());

        let error = file_save(path.clone(), "my edit".into(), baseline).unwrap_err();
        assert!(error.contains("外部修改"));
        assert_eq!(fs::read_to_string(&file).unwrap(), "external");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);

        // A retry with a freshly read baseline can commit normally.
        let refreshed = file_read(path.clone()).unwrap();
        file_save(path, "merged".into(), refreshed).unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "merged");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn file_save_does_not_recreate_a_deleted_file_even_when_it_was_empty() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("deleted.txt");
        let path = file.to_string_lossy().into_owned();
        create_file(path.clone(), String::new()).unwrap();
        let baseline = file_read(path.clone()).unwrap();
        fs::remove_file(&file).unwrap();

        let error = file_save(path, "unsaved".into(), baseline).unwrap_err();
        assert!(error.contains("删除"));
        assert!(!file.exists());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn file_save_round_trips_empty_documents_and_checks_exact_utf8_and_line_endings() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("子目录/笔记.txt");
        let path = file.to_string_lossy().into_owned();
        let text = "\u{feff}第一行\r\n第二行\r\n";
        create_file(path.clone(), String::new()).unwrap();
        file_save(path.clone(), text.into(), String::new()).unwrap();
        assert_eq!(fs::read(&file).unwrap(), text.as_bytes());

        let normalized = text.replace("\r\n", "\n");
        assert!(file_save(path.clone(), String::new(), normalized).is_err());
        assert_eq!(fs::read(&file).unwrap(), text.as_bytes());
        file_save(path.clone(), String::new(), text.into()).unwrap();
        assert!(fs::read(&file).unwrap().is_empty());
        file_save(path, "再写入".into(), String::new()).unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "再写入");
        assert_eq!(fs::read_dir(file.parent().unwrap()).unwrap().count(), 1);
    }

    #[test]
    fn file_save_rejects_readonly_files_without_replacing_them() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("readonly.txt");
        fs::write(&file, "original").unwrap();
        let original = fs::metadata(&file).unwrap().permissions();
        let mut readonly = original.clone();
        readonly.set_readonly(true);
        fs::set_permissions(&file, readonly).unwrap();

        let result = file_save(file.to_string_lossy().into_owned(), "edit".into(), "original".into());
        let still_readonly = fs::metadata(&file).unwrap().permissions().readonly();
        fs::set_permissions(&file, original).unwrap();
        assert!(result.is_err());
        assert!(still_readonly);
        assert_eq!(fs::read_to_string(&file).unwrap(), "original");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn file_save_does_not_silently_break_hard_links() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("file");
        let link = dir.path().join("link");
        fs::write(&file, "original").unwrap();
        fs::hard_link(&file, &link).unwrap();
        let result = file_save(file.to_string_lossy().into_owned(), "new".into(), "original".into());
        assert!(result.unwrap_err().contains("硬链接"));
        assert_eq!(fs::read_to_string(&file).unwrap(), "original");
        assert_eq!(fs::read_to_string(&link).unwrap(), "original");
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn file_save_preserves_macos_extended_attributes() {
        use std::process::Command;
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("document");
        fs::write(&file, "original").unwrap();
        let key = "com.binbot.editor.save-test";
        assert!(Command::new("/usr/bin/xattr").args(["-w", key, "retained"])
            .arg(&file).status().unwrap().success());
        file_save(file.to_string_lossy().into_owned(), "new".into(), "original".into()).unwrap();
        let read = Command::new("/usr/bin/xattr").args(["-p", key]).arg(&file).output().unwrap();
        assert!(read.status.success());
        assert_eq!(String::from_utf8(read.stdout).unwrap().trim(), "retained");
        assert_eq!(fs::read_to_string(file).unwrap(), "new");
    }

    #[cfg(unix)]
    #[test]
    fn save_as_cannot_bypass_open_file_protection_through_a_symlink() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("document.txt");
        let link = dir.path().join("alias.txt");
        let name = link.to_string_lossy().into_owned();
        assert_eq!(read_save_target(name.clone(), vec![]).unwrap(), None);
        fs::write(&file, "external edit").unwrap();
        std::os::unix::fs::symlink(&file, &link).unwrap();
        assert!(read_save_target(name.clone(), vec![file.to_string_lossy().into_owned()]).is_err());
        assert_eq!(read_save_target(name, vec![]).unwrap().as_deref(), Some("external edit"));
    }

    #[cfg(unix)]
    #[test]
    fn file_save_follows_relative_symlinks_and_preserves_executable_permissions() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("script.sh");
        let link = dir.path().join("alias.sh");
        fs::write(&file, "old").unwrap();
        fs::set_permissions(&file, fs::Permissions::from_mode(0o751)).unwrap();
        symlink("script.sh", &link).unwrap();

        file_save(link.to_string_lossy().into_owned(), "new".into(), "old".into()).unwrap();
        assert_eq!(fs::read_link(&link).unwrap(), Path::new("script.sh"));
        assert_eq!(fs::read_to_string(&file).unwrap(), "new");
        assert_eq!(fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o751);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
    }

    #[cfg(unix)]
    #[test]
    fn create_file_does_not_clobber_a_dangling_symlink_or_leave_staged_data() {
        let dir = tempfile::tempdir().unwrap();
        let link = dir.path().join("alias.txt");
        std::os::unix::fs::symlink("missing.txt", &link).unwrap();
        // exists() follows the link and returns false. Publishing must still fail.
        assert!(!link.exists());
        let error = create_file(link.to_string_lossy().into_owned(), "new".into()).unwrap_err();
        assert!(error.contains("已存在"));
        assert_eq!(fs::read_link(&link).unwrap(), Path::new("missing.txt"));
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn create_file_only_allows_one_writer_for_the_same_name() {
        use std::sync::Barrier;
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("simultaneous.txt");
        let barrier = Barrier::new(2);
        let write = |content: &str| {
            barrier.wait();
            create_file(file.to_string_lossy().into_owned(), content.into())
        };
        let (first, second) = std::thread::scope(|scope| {
            let first = scope.spawn(|| write("first"));
            let second = write("second");
            (first.join().unwrap(), second)
        });
        let expected = match (first, second) {
            (Ok(()), Err(error)) if error.contains("已存在") => "first",
            (Err(error), Ok(())) if error.contains("已存在") => "second",
            results => panic!("expected exactly one successful create, got {results:?}"),
        };
        assert_eq!(fs::read_to_string(&file).unwrap(), expected);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn delete_path_removes_a_file() {
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join("remove-me.txt");
        fs::write(&file, "content").unwrap();

        delete_path(file.to_string_lossy().into_owned()).unwrap();

        assert!(!file.exists());
    }

    #[test]
    fn delete_path_recursively_removes_a_directory() {
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().join("remove-me");
        fs::create_dir_all(directory.join("nested")).unwrap();
        fs::write(directory.join("nested/file.txt"), "content").unwrap();

        delete_path(directory.to_string_lossy().into_owned()).unwrap();

        assert!(!directory.exists());
    }

    #[test]
    fn delete_path_rejects_a_missing_target() {
        let temp = tempfile::tempdir().unwrap();
        let missing = temp.path().join("missing");

        let error = delete_path(missing.to_string_lossy().into_owned()).unwrap_err();

        assert!(error.contains("路径不存在"));
    }

    #[test]
    fn file_info_distinguishes_files_from_directories() {
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join("sample.txt");
        fs::write(&file, "content").unwrap();

        let directory_info = file_get_info(temp.path().to_string_lossy().into_owned()).unwrap();
        let file_info = file_get_info(file.to_string_lossy().into_owned()).unwrap();

        assert!(directory_info.is_dir);
        assert!(!file_info.is_dir);
    }

    #[test]
    fn rename_path_renames_a_file() {
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join("before.txt");
        fs::write(&file, "content").unwrap();

        let renamed = rename_path(file.to_string_lossy().into_owned(), "after.ts".into()).unwrap();

        assert_eq!(Path::new(&renamed), temp.path().join("after.ts"));
        assert!(!file.exists());
        assert!(temp.path().join("after.ts").exists());
    }

    #[test]
    fn rename_path_moves_a_directory_tree() {
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().join("before");
        fs::create_dir_all(directory.join("nested")).unwrap();
        fs::write(directory.join("nested/file.txt"), "content").unwrap();

        rename_path(directory.to_string_lossy().into_owned(), "after".into()).unwrap();

        assert!(temp.path().join("after/nested/file.txt").exists());
        assert!(!directory.exists());
    }

    #[test]
    fn rename_path_rejects_invalid_names() {
        let temp = tempfile::tempdir().unwrap();
        let file = temp.path().join("before.txt");
        fs::write(&file, "content").unwrap();

        for invalid in ["", "   ", ".", "..", "nested/name", "nested\\name"] {
            assert!(rename_path(file.to_string_lossy().into_owned(), invalid.into()).is_err());
        }
        assert!(file.exists());
    }

    #[test]
    fn rename_path_never_overwrites_an_existing_destination() {
        let temp = tempfile::tempdir().unwrap();
        let source = temp.path().join("source.txt");
        let destination = temp.path().join("destination.txt");
        fs::write(&source, "source").unwrap();
        fs::write(&destination, "destination").unwrap();

        let error = rename_path(source.to_string_lossy().into_owned(), "destination.txt".into()).unwrap_err();

        assert!(error.contains("已存在"));
        assert_eq!(fs::read_to_string(source).unwrap(), "source");
        assert_eq!(fs::read_to_string(destination).unwrap(), "destination");
    }

    /// 验证只读取一级目录
    #[test]
    fn test_flat_listing() {
        let manifest_dir = env::var("CARGO_MANIFEST_DIR").unwrap();
        let project_root = Path::new(&manifest_dir).parent().unwrap();

        let tree = read_dir_flat(project_root);
        assert!(!tree.is_empty(), "根目录不应为空");

        // src 目录应存在，children 为空（未加载）
        let src = tree.iter().find(|e| e.is_dir && e.name == "src").expect("应找到 src 目录");
        let src_children = src.children.as_ref().expect("src 应有 children 字段");
        assert!(src_children.is_empty(), "src 的 children 应为空（未加载）");
    }

    /// 验证排除目录不会出现在结果中
    #[test]
    fn test_excluded_dirs_filtered() {
        let manifest_dir = env::var("CARGO_MANIFEST_DIR").unwrap();
        let project_root = Path::new(&manifest_dir).parent().unwrap();
        let tree = read_dir_flat(project_root);
        assert!(
            tree.iter().find(|e| e.is_dir && e.name == "node_modules").is_none(),
            "node_modules 应被排除"
        );
    }
}

// ─── Global Search ───────────────────────────────────────────────────────────

/// 文件搜索最大返回条数，防止结果过多拖慢 UI
const MAX_SEARCH_RESULTS: usize = 2000;

#[derive(Serialize, Default)]
pub struct SearchPage {
    results: Vec<SearchResult>,
    truncated: bool,
}

/// 与编辑器支持的文件关联保持一致，同时保留原有的额外文本类型。
fn is_searchable_file(name: &str) -> bool {
    if name.starts_with('.') { return false; }
    let name = name.to_ascii_lowercase();
    if !name.contains('.') || name.starts_with("dockerfile.") || name.ends_with(".env.local") {
        return true;
    }
    matches!(
        name.rsplit('.').next().unwrap_or(""),
        "js" | "jsx" | "mjs" | "cjs" | "ts" | "tsx" | "mts" | "cts" | "json" | "jsonc"
        | "py" | "pyw" | "pyi" | "java" | "md" | "mdx" | "markdown" | "html" | "htm" | "svg"
        | "css" | "scss" | "less" | "c" | "cpp" | "h" | "hpp" | "cc" | "cxx" | "rs" | "php"
        | "sql" | "xml" | "xsl" | "xsd" | "plist" | "yaml" | "yml" | "sh" | "bash" | "zsh"
        | "fish" | "go" | "rb" | "swift" | "kt" | "kts" | "toml" | "properties" | "ini"
        | "conf" | "cfg" | "nginx" | "nginxconf" | "dockerfile" | "diff" | "patch" | "txt"
        | "log" | "env" | "lock" | "gitignore" | "graphql" | "proto"
    )
}

/// 递归搜索文件夹中的文本内容
fn search_recursive(
    dir: &Path,
    query: &str,
    case_sensitive: bool,
    page: &mut SearchPage,
) {
    let entries = match fs::read_dir(dir) {
        Ok(r) => r,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        if page.truncated { return; }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        // 跳过隐藏文件和排除目录
        if name.starts_with('.') || EXCLUDED_DIRS.contains(&name.as_str()) {
            continue;
        }

        // Do not recurse through links or read devices and named pipes.
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            search_recursive(&path, query, case_sensitive, page);
        } else if kind.is_file() && is_searchable_file(&name) {
            // 逐行搜索文件内容
            if let Ok(content) = fs::read_to_string(&path) {
                for (idx, line) in content.lines().enumerate() {
                    let matches = if case_sensitive {
                        line.contains(query)
                    } else {
                        line.to_lowercase().contains(query)
                    };
                    if matches {
                        if page.results.len() == MAX_SEARCH_RESULTS {
                            page.truncated = true;
                            return;
                        }
                        page.results.push(SearchResult {
                            file_path: path.to_string_lossy().to_string(),
                            file_name: name.clone(),
                            line_number: (idx + 1) as u64,
                            line_content: line.trim_start().chars().take(300).collect(),
                        });
                    }
                }
            }
        }
    }
}

#[tauri::command]
pub fn search_files(
    root_path: String,
    query: String,
    case_sensitive: Option<bool>,
) -> Result<SearchPage, String> {
    if query.is_empty() {
        return Ok(SearchPage::default());
    }
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", root_path));
    }
    let cs = case_sensitive.unwrap_or(false);
    let query = if cs { query } else { query.to_lowercase() };
    let mut page = SearchPage::default();
    search_recursive(root, &query, cs, &mut page);
    Ok(page)
}

#[cfg(test)]
mod search_tests {
    use super::*;

    #[test]
    fn every_supported_extension_is_searchable() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        for ext in config["bundle"]["fileAssociations"][0]["ext"].as_array().unwrap() {
            let filename = format!("sample.{}", ext.as_str().unwrap());
            assert!(is_searchable_file(&filename), "{filename}");
        }
        for name in ["Makefile", "Dockerfile.dev", "Cargo.lock", "test.KT", "main.graphql"] {
            assert!(is_searchable_file(name), "{name}");
        }
        for name in ["photo.png", ".hidden.ts", ".env.local", "test.swift.bak"] {
            assert!(!is_searchable_file(name), "{name}");
        }
    }

    #[test]
    fn folder_search_covers_supported_files_and_skips_hidden_or_excluded_entries() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for folder in ["sources", ".private", "node_modules"] {
            fs::create_dir(root.join(folder)).unwrap();
        }
        for file in [
            "sources/main.KT", "sources/main.swift", "main.php", "settings.jsonc",
            ".private/settings.jsonc", ".secret.php", "node_modules/module.js", "artwork.png",
        ] {
            fs::write(root.join(file), "unrelated\r\n  Target 文本").unwrap();
        }
        let search = |cs| search_files(root.to_string_lossy().into_owned(), "TARGET".into(), Some(cs)).unwrap();
        let page = search(false);
        assert_eq!(page.results.len(), 4);
        assert!(!page.truncated);
        assert!(page.results.iter().all(|r| r.line_number == 2 && r.line_content == "Target 文本"));
        assert!(search(true).results.is_empty());
    }

    #[test]
    fn folder_search_reports_truncation_only_for_an_extra_matching_line() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("data.txt");
        for extra in [false, true] {
            let mut body = "hit\n".repeat(MAX_SEARCH_RESULTS);
            body.push_str(if extra { "more hit" } else { "more text" });
            fs::write(&file, body).unwrap();
            let page = search_files(dir.path().to_string_lossy().into_owned(), "hit".into(), None).unwrap();
            assert_eq!(page.results.len(), MAX_SEARCH_RESULTS);
            assert_eq!(page.truncated, extra);
        }
    }
}
