use portable_pty::CommandBuilder;
use std::env;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};

fn has_profile(documents: &Path, edition: &str) -> bool {
    let dir = documents.join(edition);
    ["profile.ps1", "Microsoft.PowerShell_profile.ps1"]
        .iter()
        .any(|name| dir.join(name).is_file())
}

// Both editions load their own profiles. Keep using Windows PowerShell if the
// user has only configured that edition. Never search the project or PATH
// for the process that will run the user's startup scripts.
fn executable(
    isolated: bool,
    documents: Option<&Path>,
    program_files: Option<&Path>,
    system_root: Option<&Path>,
) -> Option<PathBuf> {
    let legacy = system_root
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(r"System32\WindowsPowerShell\v1.0\powershell.exe"))
        .filter(|exe| exe.is_file());
    if legacy.is_some()
        && (isolated
            || documents.is_some_and(|dir| {
                has_profile(dir, "WindowsPowerShell") && !has_profile(dir, "PowerShell")
            }))
    {
        return legacy;
    }
    program_files
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(r"PowerShell\7\pwsh.exe"))
        .filter(|exe| exe.is_file())
        .or(legacy)
}

// portable-pty on Windows reconstructs PATH from the registry. Keep the
// launching shell's extra entries and ordering, plus newly installed tools.
fn inherit_path(cmd: &mut CommandBuilder, inherited: &OsStr) {
    let mut paths: Vec<_> = env::split_paths(inherited)
        .filter(|p| !p.as_os_str().is_empty())
        .collect();
    if let Some(registry) = cmd.get_env("PATH") {
        for path in env::split_paths(registry) {
            if !path.as_os_str().is_empty()
                && !paths
                    .iter()
                    .any(|p| p.as_os_str().eq_ignore_ascii_case(path.as_os_str()))
            {
                paths.push(path);
            }
        }
    }
    if let Ok(merged) = env::join_paths(paths) {
        cmd.env("PATH", merged);
    }
}

pub(super) fn command(isolated: bool, documents: Option<&Path>) -> Result<CommandBuilder, String> {
    let exe = executable(
        isolated,
        documents,
        env::var_os("ProgramFiles").as_deref().map(Path::new),
        env::var_os("SystemRoot").as_deref().map(Path::new),
    )
    .ok_or("无法定位 PowerShell")?;
    let mut cmd = CommandBuilder::new(exe);
    cmd.arg("-NoLogo");
    if isolated {
        cmd.arg("-NoProfile");
    } else if let Some(inherited) = env::var_os("PATH") {
        inherit_path(&mut cmd, &inherited);
    }
    // Let the host run its own profiles once, with the normal execution
    // policy, before attaching the integration to this same runspace.
    cmd.args(["-NoExit", "-Command", include_str!("terminal.ps1")]);
    Ok(cmd)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn resolves_only_installed_editions_and_respects_redirected_profile_directories() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        let docs = root.join("My Documents");
        let desktop = root.join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
        let core = root.join(r"PowerShell\7\pwsh.exe");
        let touch = |file: &Path| {
            fs::create_dir_all(file.parent().unwrap()).unwrap();
            fs::write(file, "").unwrap();
        };
        let select = |isolated| executable(isolated, Some(&docs), Some(root), Some(root));
        touch(&root.join("pwsh.exe"));
        assert!(select(false).is_none());
        touch(&desktop);
        assert_eq!(select(false).as_ref(), Some(&desktop));
        touch(&core);
        assert_eq!(
            executable(true, None, Some(root), None).as_ref(),
            Some(&core)
        );
        assert_eq!(select(false).as_ref(), Some(&core));
        touch(&docs.join("WindowsPowerShell/Microsoft.PowerShell_profile.ps1"));
        assert_eq!(select(false).as_ref(), Some(&desktop));
        touch(&docs.join("PowerShell/profile.ps1"));
        assert_eq!(select(false).as_ref(), Some(&core));
        assert_eq!(select(true).as_ref(), Some(&desktop));
    }

    #[test]
    fn keeps_parent_path_and_registry_additions_without_reordering() {
        let mut cmd = CommandBuilder::new("unused");
        cmd.env("PATH", env::join_paths(["SYSTEM", "new tool"]).unwrap());
        inherit_path(&mut cmd, &env::join_paths(["developer", "system"]).unwrap());
        assert_eq!(
            cmd.get_env("PATH"),
            Some(
                env::join_paths(["developer", "system", "new tool"])
                    .unwrap()
                    .as_os_str()
            )
        );
    }

    #[test]
    fn native_profiles_run_only_in_normal_sessions() {
        for isolated in [false, true] {
            let cmd = command(isolated, None).unwrap();
            let args = cmd.get_argv();
            assert!(Path::new(&args[0]).is_absolute());
            assert_eq!(args.iter().any(|arg| arg == "-NoProfile"), isolated);
            assert!(!args.iter().any(|arg| arg == "-ExecutionPolicy"));
            assert_eq!(args[args.len() - 2], "-Command");
            assert_eq!(args.last().unwrap(), include_str!("terminal.ps1"));
        }
    }

    #[test]
    fn integration_keeps_existing_functions_aliases_and_prompt() {
        // Start with a synthetic profile in the runspace. Never read or
        // modify a developer's real profile in an automated test.
        let cmd = command(false, None).unwrap();
        let script = concat!(
            r#"
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
function Test-Profile { 'profile command works' }
Set-Alias TestProfileAlias Test-Profile
function prompt { 'profile prompt> ' }
"#,
            include_str!("terminal.ps1"),
            r#"
TestProfileAlias
prompt
if ((Get-Module PSReadLine) -and (PSReadLine\Get-PSReadLineOption).HistorySaveStyle -ne 'SaveNothing') { exit 3 }
"#
        );
        let result = std::process::Command::new(&cmd.get_argv()[0])
            .args([
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                script,
            ])
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&result.stdout);
        assert!(result.status.success(), "{result:?}");
        assert!(text.contains("profile command works"), "{text:?}");
        assert!(text.contains("profile prompt> \x1b]633;B\x07"), "{text:?}");
        assert!(!text.contains("633;D;"), "{text:?}");
    }
}
