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
fn probe_children(path: &Path, show_hidden: bool) -> Vec<DirEntry> {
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
        if !show_hidden && is_dir && name.starts_with('.') { continue; }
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
fn resolve_single_child_dirs(mut entries: Vec<DirEntry>, show_hidden: bool) -> Vec<DirEntry> {
    let dir_count = entries.iter().filter(|e| e.is_dir).count();
    let file_count = entries.len() - dir_count;

    if dir_count == 1 && file_count == 0 {
        // 唯一子目录的 children 为空（未加载），探测其子级以支持更长的紧凑链
        let dir = entries.remove(0);
        let children = probe_children(Path::new(&dir.path), show_hidden);
        // 递归解析子级中的单子目录链
        let resolved_children = resolve_single_child_dirs(children, show_hidden);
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
fn read_dir_flat(path: &Path, show_hidden: bool) -> Vec<DirEntry> {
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

        // 当 show_hidden=false 时，过滤以 . 开头的目录
        if !show_hidden && is_dir && name.starts_with('.') {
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
pub fn list_directory(path: String, show_hidden: Option<bool>) -> Result<Vec<DirEntry>, String> {
    let p = Path::new(&path);
    if !p.is_dir() {
        return Err(format!("Not a directory: {}", path));
    }
    let show = show_hidden.unwrap_or(false);
    let entries = read_dir_flat(p, show);

    // Java 工程启用 Compact Middle Packages（向上查找祖先确认）
    if is_inside_java_project(p) {
        // 先解析单子目录链（探测深层子级），再执行紧凑合并
        let resolved = resolve_single_child_dirs(entries, show);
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

#[tauri::command]
pub fn file_save(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content).map_err(|e| format!("Failed to save file: {}", e))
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
    fs::write(&path, content).map_err(|e| format!("创建文件失败: {}", e))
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

        let tree = read_dir_flat(project_root, false);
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
        let tree = read_dir_flat(project_root, false);
        assert!(
            tree.iter().find(|e| e.is_dir && e.name == "node_modules").is_none(),
            "node_modules 应被排除"
        );
    }
}

// ─── Global Search ───────────────────────────────────────────────────────────

/// 文件搜索最大返回条数，防止结果过多拖慢 UI
const MAX_SEARCH_RESULTS: usize = 2000;

/// 判断是否为文本文件（仅按扩展名快速判断）
fn is_searchable_file(name: &str) -> bool {
    if name.starts_with('.') { return false; }
    let ext = name.rsplit('.').next().unwrap_or("").to_lowercase();
    matches!(
        ext.as_str(),
        "rs" | "toml" | "lock" | "md" | "txt" | "json" | "js" | "jsx" | "ts" | "tsx"
        | "py" | "java" | "html" | "htm" | "css" | "scss" | "less" | "xml" | "yaml" | "yml"
        | "go" | "c" | "cpp" | "h" | "hpp" | "sh" | "bash" | "zsh" | "log" | "conf" | "cfg"
        | "ini" | "env" | "gitignore" | "sql" | "graphql" | "proto" | "dockerfile"
    ) || !name.contains('.')  // 无扩展名的文件（如 Makefile、Dockerfile）也视为文本
}

/// 递归搜索文件夹中的文本内容
fn search_recursive(
    dir: &Path,
    query: &str,
    case_sensitive: bool,
    results: &mut Vec<SearchResult>,
) {
    if results.len() >= MAX_SEARCH_RESULTS { return; }

    let entries = match fs::read_dir(dir) {
        Ok(r) => r,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        if results.len() >= MAX_SEARCH_RESULTS { return; }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        // 跳过隐藏文件和排除目录
        if name.starts_with('.') || EXCLUDED_DIRS.contains(&name.as_str()) {
            continue;
        }

        if path.is_dir() {
            search_recursive(&path, query, case_sensitive, results);
        } else if is_searchable_file(&name) {
            // 逐行搜索文件内容
            if let Ok(content) = fs::read_to_string(&path) {
                for (idx, line) in content.lines().enumerate() {
                    if results.len() >= MAX_SEARCH_RESULTS { break; }
                    let matches = if case_sensitive {
                        line.contains(query)
                    } else {
                        line.to_lowercase().contains(&query.to_lowercase())
                    };
                    if matches {
                        results.push(SearchResult {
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
) -> Result<Vec<SearchResult>, String> {
    if query.is_empty() {
        return Ok(vec![]);
    }
    let root = Path::new(&root_path);
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", root_path));
    }
    let cs = case_sensitive.unwrap_or(false);
    let mut results = Vec::with_capacity(256);
    search_recursive(root, &query, cs, &mut results);
    Ok(results)
}
