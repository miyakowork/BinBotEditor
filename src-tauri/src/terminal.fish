# -C runs after the user's config.fish. Fish supplies its own highlighting,
# key bindings and autosuggestions. Keep its prompt and wrap only the bounds.
set -g __bb_git_helper "$BINBOT_GIT_HELPER"
set -e BINBOT_GIT_HELPER
function __bb_start --on-event fish_preexec
    printf '\e]633;C\a'
end
function __bb_done --on-event fish_postexec
    printf '\e]633;D;%d;%d\a' $status $CMD_DURATION
end
functions -c fish_prompt __bb_user_prompt
function fish_prompt
    set -l prompt_text (__bb_user_prompt | string collect -N)
    set -l branch (/bin/sh "$__bb_git_helper" 2>/dev/null | string replace -ra '[[:cntrl:]]' '')
    set -l cwd (string replace -ra '[[:cntrl:]]' '' -- "$PWD")
    printf '\e]633;P;Cwd=%s\a\e]633;P;Branch=%s\a\e]633;A\a%s\e]633;B\a' "$cwd" "$branch" "$prompt_text"
end
