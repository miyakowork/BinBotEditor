# Login bash has already loaded /etc/profile. Source only the first readable
# user login file, at top level so its aliases, functions and options survive.
__bb_git_helper=$HOME/branch.sh
export HOME="$BINBOT_USER_HOME"
unset BINBOT_USER_HOME
for __bb_profile in "$HOME/.bash_profile" "$HOME/.bash_login" "$HOME/.profile"; do
    if [[ -f $__bb_profile && -r $__bb_profile ]]; then
        builtin source "$__bb_profile"
        break
    fi
done

# Prevent user aliases from rewriting the integration during parsing.
__bb_aliases=0
\builtin shopt -q expand_aliases && __bb_aliases=1
\builtin shopt -u expand_aliases
unset __bb_profile
HISTFILE=/dev/null
__bb_armed=0
__bb_started=

__bb_now() {
    # EPOCHREALTIME is available on Bash 5. Apple Bash 3.2 has only SECONDS.
    local clock=${EPOCHREALTIME-}
    if [[ $clock == *.* ]]; then
        clock=${clock/./}
        __bb_ms=${clock%???}
    else
        __bb_ms=$((SECONDS * 1000))
    fi
}

__bb_preexec() {
    if [[ $BASH_COMMAND == __bb_begin ]]; then
        __bb_armed=0
    elif [[ $__bb_armed == 1 && $BASH_SUBSHELL == 0 ]]; then
        __bb_armed=0
        builtin printf '\033]633;C\a'
        __bb_now
        __bb_started=$__bb_ms
    fi
}

__bb_begin() {
    __bb_status=$?
    __bb_armed=0
    if [[ -n $__bb_started ]]; then
        __bb_now
        local elapsed=$((__bb_ms - __bb_started))
        builtin printf '\033]633;D;%d;%d\a' "$__bb_status" "$((elapsed < 0 ? 0 : elapsed))"
        __bb_started=
    fi
    return "$__bb_status"
}

__bb_prompt() {
    local branch end=$'\\[\033]633;B\a\\]'
    branch=$(/bin/sh "$__bb_git_helper" 2>/dev/null) || branch=
    builtin printf '\033]633;P;Cwd=%s\a\033]633;P;Branch=%s\a\033]633;A\a' \
        "${PWD//[[:cntrl:]]/}" "${branch//[[:cntrl:]]/}"
    [[ ${PS1-} == *"$end" ]] || PS1+=$end
    __bb_armed=1
}

# Use a plugin's preexec API when present. Never replace a user's DEBUG trap.
if [[ -n ${bash_preexec_imported-} ]]; then
    preexec_functions+=(__bb_preexec)
elif [[ -z $(builtin trap -p DEBUG) ]]; then
    builtin trap '__bb_preexec' DEBUG
fi
# Preserve $? for the user's prompt without firing ERR a second time on
# failed commands. Bash 5.1+ runs each element of a PROMPT_COMMAND array.
if (( BASH_VERSINFO[0] > 5 || (BASH_VERSINFO[0] == 5 && BASH_VERSINFO[1] >= 1) )) &&
        [[ $(builtin declare -p PROMPT_COMMAND 2>/dev/null) == 'declare -a '* ]]; then
    PROMPT_COMMAND=('__bb_begin && :' "${PROMPT_COMMAND[@]}" __bb_prompt)
else
    PROMPT_COMMAND=$'__bb_begin && :\n'"${PROMPT_COMMAND-}"$'\n__bb_prompt'
fi
(( __bb_aliases )) && builtin shopt -s expand_aliases
\builtin unset __bb_aliases
