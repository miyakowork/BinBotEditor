//! Run a PTY with a minimal GUI-style PATH. Keep every startup file in a
//! temporary HOME, without changing the test runner's global environment.
use super::super::tests::{output, read_through};
use super::super::{dimensions, Launch, TerminalState};
use super::*;
use std::time::Duration;

const PROMPT: &str = "\x1b]633;B\x07";

fn fixture(home: &Path, exe: &Path, dots: Option<&Path>, isolated: bool) -> Launch {
    let mut cmd = CommandBuilder::new("/bin/zsh");
    cmd.env_clear();
    cmd.env("HOME", home);
    cmd.env("SHELL", exe);
    cmd.env("TERM", "xterm-256color");
    cmd.env("TERM_PROGRAM", "BinBotEditor");
    cmd.env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin");
    cmd.env("XDG_CONFIG_HOME", home.join(".config"));
    if let Some(dots) = dots {
        cmd.env("ZDOTDIR", dots);
    }
    let project = home.join("workspace");
    fs::create_dir_all(&project).unwrap();
    cmd.cwd(&project);
    configure(cmd, isolated, &project).unwrap()
}

fn probe(launch: Launch, commands: &[&str]) -> Vec<String> {
    let state = TerminalState::default();
    let (stream, rx) = output();
    let name = launch.name;
    let id = state
        .open(launch, dimensions(190, 40).unwrap(), stream)
        .unwrap();
    assert_eq!(
        rx.recv_timeout(Duration::from_secs(3)).unwrap()["name"],
        name
    );
    let session = state.lookup(&id).unwrap();
    let mut text = vec![read_through(&session, &rx, PROMPT)];
    for line in commands {
        session.write(format!("{line}\r"), false).unwrap();
        text.push(read_through(&session, &rx, PROMPT));
    }
    session.write("exit 0\r".into(), false).unwrap();
    loop {
        let event = rx.recv_timeout(Duration::from_secs(5)).unwrap();
        if event["type"] == "exit" {
            break;
        }
        assert_eq!(event["type"], "data");
        session.ack();
    }
    text
}

fn test_tool(home: &Path) {
    let bin = home.join("test tools");
    fs::create_dir(&bin).unwrap();
    let tool = bin.join("bb-probe");
    fs::write(&tool, "#!/bin/sh\necho FOUND-EXECUTABLE\n").unwrap();
    fs::set_permissions(tool, fs::Permissions::from_mode(0o700)).unwrap();
}

#[test]
fn login_zsh_loads_profiles_in_order_with_minimal_path_and_history_off() {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path();
    test_tool(home);
    fs::write(home.join(".zshenv"), "typeset order=env\n").unwrap();
    fs::write(
        home.join(".zprofile"),
        "order+=/profile\nexport PATH=\"$HOME/test tools:$PATH\"\n",
    )
    .unwrap();
    fs::write(
        home.join(".zshrc"),
        r#"
order+=/rc
alias bb-alias='print USER-ALIAS'
bb_fun() { print "USER-FUNCTION:$order:$options[login]"; }
HISTFILE=$HOME/custom-history
SAVEHIST=200
setopt inc_append_history
"#,
    )
    .unwrap();
    fs::write(home.join(".zlogin"), "order+=/login\n").unwrap();
    let launch = fixture(home, Path::new("/bin/zsh"), None, false);
    let text = probe(
        launch,
        &[
            "bb-probe",
            "bb-alias",
            "bb_fun",
            "false",
            "print RC=$? DOT=${ZDOTDIR-unset}",
        ],
    );
    assert!(text[0].contains("633;P;Cwd=") && text[0].contains("workspace\x07"));
    assert!(text[1].contains("FOUND-EXECUTABLE"), "{text:?}");
    assert!(text[2].contains("USER-ALIAS"));
    assert!(
        text[3].contains("USER-FUNCTION:env/profile/rc/login:on"),
        "{text:?}"
    );
    assert!(text[4].contains("633;C\x07") && text[4].contains("633;D;1;"));
    assert!(text[5].contains("RC=1 DOT=unset"));
    assert!(!home.join("custom-history").exists());
    assert!(!home.join(".zsh_history").exists());
}

#[test]
fn custom_dotdir_and_theme_keep_zle_hooks_and_command_boundaries() {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path();
    let dots = home.join("custom dot dir");
    let redirected = home.join("redirected");
    fs::create_dir(&dots).unwrap();
    fs::create_dir(&redirected).unwrap();
    fs::write(dots.join(".zshenv"), "export ZDOTDIR=$HOME/redirected\n").unwrap();
    fs::write(redirected.join(".zprofile"), "typeset -g profile=loaded\n").unwrap();
    fs::write(
        redirected.join(".zshrc"),
        r#"
setopt nounset
_zsh_highlight() { :; }
_zsh_autosuggest_start() { :; }
user_widget() { :; }
zle -N user_widget
bindkey '^[[C' user_widget
precmd() { PROMPT="CUSTOM> "; }
preexec() { print USER-PREEXEC; }
"#,
    )
    .unwrap();
    fs::write(redirected.join(".zlogin"), "typeset -g last=done\n").unwrap();
    let launch = fixture(home, Path::new("/bin/zsh"), Some(&dots), false);
    let text = probe(
        launch,
        &[
            "print $profile-$last-$_bb_colors-$_bb_suggest:$ZDOTDIR; bindkey '^[[C'",
            "false",
        ],
    );
    assert!(text[0].contains("CUSTOM> "), "{text:?}");
    assert!(text[1].contains("USER-PREEXEC") && text[1].contains("user_widget"));
    assert!(
        text[1].contains(&format!("loaded-done-0-0:{}", redirected.display())),
        "{text:?}"
    );
    assert!(text[2].contains("633;D;1;"), "{text:?}");
}

#[test]
fn isolated_or_relative_dotdir_does_not_source_the_workspace() {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path();
    let project = home.join("workspace");
    fs::create_dir(&project).unwrap();
    fs::write(home.join(".zshenv"), "typeset from_home=yes\n").unwrap();
    fs::write(project.join(".zshenv"), "touch WORKSPACE-RAN\n").unwrap();
    let command = "print CHECK-${from_home-no}-$options[rcs]-${ZDOTDIR-unset}";
    let normal = fixture(home, Path::new("/bin/zsh"), Some(Path::new(".")), false);
    assert!(probe(normal, &[command])[1].contains("CHECK-yes-on-unset"));
    let isolated = fixture(home, Path::new("/bin/bash"), Some(&project), true);
    assert_eq!(isolated.name, "zsh");
    assert!(probe(isolated, &[command])[1].contains("CHECK-no-off-unset"));
    assert!(!project.join("WORKSPACE-RAN").exists());
}

#[test]
fn bash_honors_login_profile_precedence_and_user_prompt() {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path();
    test_tool(home);
    fs::write(
        home.join(".bash_profile"),
        r#"
export PATH="$HOME/test tools:$PATH"
alias bb-alias='echo FROM-BASH-ALIAS'
PROMPT_COMMAND='PS1="CUSTOM-BASH> "'
HISTFILE=$HOME/bash-history
"#,
    )
    .unwrap();
    fs::write(home.join(".profile"), "touch $HOME/SECOND-PROFILE\n").unwrap();
    let launch = fixture(home, Path::new("/bin/bash"), None, false);
    assert_eq!(launch.name, "bash");
    let text = probe(
        launch,
        &["bb-probe", "bb-alias", "false", "echo LAST=$? HOME=$HOME"],
    );
    assert!(text[0].contains("CUSTOM-BASH> "), "{text:?}");
    assert!(text[1].contains("FOUND-EXECUTABLE") && text[1].contains("633;C\x07"));
    assert!(text[2].contains("FROM-BASH-ALIAS"));
    assert!(text[3].contains("633;D;1;"), "{text:?}");
    assert!(text[4].contains(&format!("LAST=1 HOME={}", home.display())));
    assert!(!home.join("SECOND-PROFILE").exists());
    assert!(!home.join("bash-history").exists());
}

#[test]
fn fish_keeps_native_editor_prompt_and_command_events_when_available() {
    let Some(exe) = [
        std::env::var_os("BINBOT_TEST_FISH").map(std::path::PathBuf::from),
        Some("/opt/homebrew/bin/fish".into()),
        Some("/usr/local/bin/fish".into()),
        Some("/usr/bin/fish".into()),
    ]
    .into_iter()
    .flatten()
    .find(|p| p.is_absolute() && p.is_file()) else {
        return;
    };
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path();
    test_tool(home);
    let config = home.join(".config/fish");
    fs::create_dir_all(&config).unwrap();
    fs::write(
        config.join("config.fish"),
        r#"
set -gx PATH "$HOME/test tools" $PATH
function fish_prompt
  printf 'FISH-CUSTOM> '
end
"#,
    )
    .unwrap();
    let launch = fixture(home, &exe, None, false);
    assert_eq!(launch.name, "fish");
    let text = probe(launch, &["bb-probe", "false"]);
    assert!(text[0].contains("FISH-CUSTOM> "), "{text:?}");
    assert!(
        text[1].contains("FOUND-EXECUTABLE") && text[1].contains("633;C\x07"),
        "{text:?}"
    );
    assert!(text[2].contains("633;D;1;"), "{text:?}");
    assert!(!home.join(".local/share/fish/fish_history").exists());
}
