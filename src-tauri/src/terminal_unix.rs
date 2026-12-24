use super::Launch;
use portable_pty::CommandBuilder;
use std::fs;
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use tempfile::TempDir;

fn private_dir() -> io::Result<TempDir> {
    tempfile::Builder::new()
        .prefix("binbot-shell-")
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir()
}

// Keep zsh's own system startup order. Each forwarding file restores the
// user's ZDOTDIR while sourcing that file, including changes by earlier files.
fn zsh(cmd: &mut CommandBuilder, path: &Path, isolated: bool) -> io::Result<()> {
    let hooks = include_str!("terminal.zsh");
    if isolated {
        cmd.args(["-d", "-i"]);
        fs::write(
            path.join(".zshenv"),
            format!("unsetopt RCS GLOBAL_RCS PROMPT_SUBST PROMPT_BANG\nunset ZDOTDIR\n{hooks}"),
        )?;
    } else {
        cmd.args(["-l", "-i"]);
        let original = cmd
            .get_env("ZDOTDIR")
            .map(Path::new)
            .filter(|p| p.is_absolute())
            .unwrap_or(Path::new(""))
            .to_owned();
        cmd.env("BINBOT_USER_ZDOTDIR", original);
        for file in [".zshenv", ".zprofile", ".zshrc", ".zlogin"] {
            fs::write(
                path.join(file),
                include_str!("terminal-startup.zsh").replace("@FILE@", file),
            )?;
        }
        fs::write(path.join("integration.zsh"), hooks)?;
    }
    cmd.env("ZDOTDIR", path);
    Ok(())
}

fn bash(cmd: &mut CommandBuilder, path: &Path) -> io::Result<()> {
    // Bash ignores --rcfile for login shells. Forward the first login profile
    // from a private HOME, restoring the real HOME before any user code runs.
    let home = cmd
        .get_env("HOME")
        .map(Path::new)
        .filter(|p| p.is_absolute())
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "missing HOME"))?
        .to_owned();
    fs::write(path.join(".bash_profile"), include_str!("terminal.bash"))?;
    cmd.env("BINBOT_USER_HOME", home);
    cmd.env("HOME", path);
    cmd.args(["-l", "-i"]);
    Ok(())
}

pub(super) fn command(isolated: bool, directory: &Path) -> Result<Launch, String> {
    configure(CommandBuilder::new("/bin/zsh"), isolated, directory)
}

fn configure(mut cmd: CommandBuilder, isolated: bool, directory: &Path) -> Result<Launch, String> {
    // The shell comes only from the process / OS account, never an IPC path
    // or the workspace. Avoid resolving a relative SHELL in the project.
    let configured = cmd.get_shell();
    let path = Path::new(&configured);
    let (name, exe) = ["zsh", "bash", "fish"]
        .into_iter()
        .find(|name| !isolated && path.is_absolute() && path.ends_with(name) && path.is_file())
        .map_or(("zsh", Path::new("/bin/zsh")), |name| (name, path));
    cmd.get_argv_mut()[0] = exe.into();
    cmd.env("SHELL", exe);
    cmd.env("HISTFILE", "/dev/null");
    cmd.env("SAVEHIST", "0");
    cmd.env("SHELL_SESSION_HISTORY", "0");
    cmd.env("PWD", directory);
    if cmd.get_env("LANG").is_none() {
        cmd.env("LANG", "en_US.UTF-8");
    }
    let startup = match bootstrap(&mut cmd, name, isolated) {
        Ok(dir) => Some(dir),
        // Retain a plain private shell as a recovery option if temp is full.
        Err(_) if isolated => {
            cmd.get_argv_mut().truncate(1);
            cmd.args(["-f", "-i"]);
            None
        }
        Err(_) => {
            return Err(
                "无法创建终端启动文件，请检查临时目录权限及剩余空间，或切换到隔离环境".into(),
            )
        }
    };
    Ok(Launch {
        command: cmd,
        name,
        startup,
    })
}

fn bootstrap(cmd: &mut CommandBuilder, name: &str, isolated: bool) -> io::Result<TempDir> {
    let dir = private_dir()?;
    let helper = dir.path().join("branch.sh");
    fs::write(&helper, include_str!("terminal-branch.sh"))?;
    match name {
        "bash" => bash(cmd, dir.path())?,
        "fish" => {
            cmd.env("BINBOT_GIT_HELPER", helper);
            cmd.args(["-l", "-i", "--private", "-C", include_str!("terminal.fish")]);
        }
        _ => zsh(cmd, dir.path(), isolated)?,
    }
    Ok(dir)
}

#[cfg(test)]
#[path = "terminal_environment_tests.rs"]
mod tests;
