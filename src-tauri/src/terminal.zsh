# Loaded from a session-private ZDOTDIR. Don't source user dotfiles or
# enable history persistence for this shell.
unsetopt RCS GLOBAL_RCS PROMPT_SUBST PROMPT_BANG
unset ZDOTDIR
HISTFILE=/dev/null
SAVEHIST=0
HISTSIZE=1000
setopt INTERACTIVE_COMMENTS HIST_IGNORE_SPACE
# Keep a continuation prompt and the implicit end-of-line marker out of
# the user's copied command/output. Zsh still protects partial output lines.
PROMPT2=''
PROMPT_EOL_MARK=''
zmodload zsh/datetime

typeset -a _bb_recent
typeset -F _bb_started=0

# Only offer simple, short development commands from this shell. In particular,
# do not resurface credentials, variable assignments, URLs or arbitrary payloads.
_bb_remember() {
  local line=$1
  (( ${#line} <= 160 )) || return
  [[ $line =~ '^(git|cargo|npm|pnpm|yarn|bun|go|rustup|node|python3?|make|cmake|ls|pwd|cd|tree|which|find|rg|cat|head|tail|mkdir|clear)( [[:alnum:]_./~-]+)+$' ]] || return
  [[ ${(L)line} =~ '(auth|token|secret|pass|key|private|credential|cookie|login|\.env|\.npmrc|\.ssh|\.aws|\.config|\.netrc|[[:alnum:]_-]{32})' ]] && return
  _bb_recent=("$line" "${_bb_recent[@]:0:99}")
}

preexec() {
  print -rn -- $'\e]633;C\a'
  _bb_started=$EPOCHREALTIME
  _bb_remember "$1"
  return 0
}

_bb_git() {
  local root=$PWD git_bin ref dirty
  while [[ $root != / && ! -e $root/.git ]]; do root=${root:h}; done
  [[ -e $root/.git ]] || return
  # Avoid resolving a workspace executable as git. Do not run repository
  # hooks, filesystem monitors or custom content filters to draw the prompt.
  for git_bin in /opt/homebrew/bin/git /usr/local/bin/git /usr/bin/git; do
    [[ -x $git_bin ]] && break
  done
  [[ -x $git_bin ]] || return
  local -x GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 LC_ALL=C
  local -x GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
  if "$git_bin" config --get-regexp '^filter\..*\.(clean|process)$' >/dev/null; then
    "$git_bin" symbolic-ref --short HEAD
    return
  fi
  "$git_bin" --no-pager -c core.fsmonitor=false -c core.hooksPath=/dev/null \
    status --porcelain=v1 -b --ignore-submodules=all | {
      IFS= read -r ref || return
      IFS= read -r dirty
      ref=${ref#'## '}
      ref=${ref#'No commits yet on '}
      ref=${ref#'Initial commit on '}
      ref=${ref%%...*}
      [[ -n $dirty ]] && ref+='*'
      print -r -- "$ref"
    }
}

precmd() {
  local rc=$? result='' color=green
  if (( _bb_started )); then
    local -i ms=$(( (EPOCHREALTIME - _bb_started) * 1000 ))
    (( ms < 0 )) && ms=0
    _bb_started=0
    printf '\e]633;D;%d;%d\a' "$rc" "$ms"
    if (( rc )); then
      color=red
      result="  %F{red}✗ Exit $rc%f"
    fi
    if (( ms >= 1000 )); then
      local -F 2 elapsed=$(( ms / 1000.0 ))
      [[ -n $result ]] || result='  %F{green}✓%f'
      result+=" %F{8}${elapsed}s%f"
    fi
  fi
  local branch=$(_bb_git 2>/dev/null) cwd=$PWD
  branch=${branch//[[:cntrl:]]/}
  cwd=${cwd//[[:cntrl:]]/}
  printf '\e]633;P;Cwd=%s\a\e]633;P;Branch=%s\a\e]633;A\a' "$cwd" "$branch"
  [[ $cwd == "$HOME" || $cwd == "$HOME/"* ]] && cwd="~${cwd#"$HOME"}"
  # %v inserts text after prompt expansion, so neither directory nor ref
  # names can inject formatting or substitutions.
  psvar[1]=$cwd
  psvar[2]=$branch
  local -i width=$(( COLUMNS > 72 ? COLUMNS - 42 : 30 ))
  PROMPT="%F{blue}%${width}<…<%1v%<<%f"
  [[ -n $branch ]] && PROMPT+="  %F{magenta}%24<…<%2v%<<%f"
  PROMPT+="$result"$'\n'"%F{$color}❯%f "%{$'\e]633;B\a'%}
}

# Use the zsh lexer only: no eval, word expansion or subprocess on keystrokes.
# Offsets in ZLE are character positions, including wide and combining text.
_bb_redraw() {
  region_highlight=()
  POSTDISPLAY=''
  (( PENDING || KEYS_QUEUED_COUNT )) && return
  (( ${#BUFFER} && ${#BUFFER} <= 2048 )) || return
  local word style sub='' candidate
  local -i start=0 end=0 command_pos=1
  for word in "${(@Z:c:)BUFFER}"; do
    start=end
    while [[ $BUFFER[start+1] == [[:space:]] ]]; do (( ++start )); done
    end=$(( start + ${#word} ))
    style=''
    case $word in
      \#*) style=fg=8 ;;
      '&&'|'||'|';'|'&'|'|'|'|&'|'('|')') style=fg=magenta; command_pos=1; sub='' ;;
      *'>'*|*'<'*) style=fg=magenta ;;
      \"*|\'*) style=fg=green ;;
      \$*) style=fg=magenta ;;
      -*) style=fg=yellow ;;
      *)
        if (( command_pos )); then
          if [[ $word =~ '^[a-zA-Z_][a-zA-Z0-9_]*=' ]]; then
            style=fg=magenta
          else
            style=fg=blue,bold
            if (( end < ${#BUFFER} )) && [[ $word =~ '^[a-zA-Z0-9_.-]+$' ]] &&
                ! builtin whence -- "$word" >/dev/null; then
              style=fg=red,underline
            fi
            command_pos=0
            case $word in git|npm|pnpm|yarn|cargo|docker|go|brew|bun|kubectl) sub=$word ;; esac
          fi
        elif [[ -n $sub ]]; then
          style=fg=cyan
          sub=''
        fi
        ;;
    esac
    [[ -z $style ]] || region_highlight+=("$start $end $style")
  done
  (( CURSOR == ${#BUFFER} && CURSOR >= 2 && ! REGION_ACTIVE )) || return
  [[ $CONTEXT == start ]] || return
  for candidate in "${_bb_recent[@]}"; do
    if [[ $candidate == "$BUFFER"?* ]]; then
      POSTDISPLAY=${candidate[CURSOR+1,-1]}
      region_highlight+=("$CURSOR ${#candidate} fg=8")
      break
    fi
  done
}

_bb_forward() {
  if [[ -n $POSTDISPLAY && -z $RBUFFER ]]; then
    LBUFFER+=$POSTDISPLAY
    POSTDISPLAY=''
  else
    zle .forward-char
  fi
}
_bb_finish() { POSTDISPLAY=''; }
zle -N zle-line-pre-redraw _bb_redraw
zle -N zle-line-finish _bb_finish
zle -N _bb_forward
bindkey '^[[C' _bb_forward
bindkey '^[OC' _bb_forward
