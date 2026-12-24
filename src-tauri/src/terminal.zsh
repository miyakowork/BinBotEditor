# Loaded after login startup, or directly by the isolated shell. Don't let
# aliases rewrite hook definitions. Keep the user's alias table and options.
\builtin typeset -g _bb_aliases=${options[aliases]}
\builtin unsetopt aliases
HISTFILE=/dev/null
SAVEHIST=0
(( HISTSIZE >= 1000 )) || HISTSIZE=1000
if [[ ! -o rcs ]]; then
  setopt INTERACTIVE_COMMENTS HIST_IGNORE_SPACE
fi
# Keep a continuation prompt and the implicit end-of-line marker out of
# the user's copied command/output. Zsh still protects partial output lines.
[[ ${PROMPT2-} == '%_> ' ]] && PROMPT2=''
(( ${+PROMPT_EOL_MARK} )) || PROMPT_EOL_MARK=''
zmodload zsh/datetime

typeset -ga _bb_recent _bb_regions
typeset -gF _bb_started=0
typeset -g _bb_suggestion='' _bb_default_prompt='%m%# '
typeset -gi _bb_colors=1 _bb_suggest=1

# Only offer simple, short development commands from this shell. In particular,
# do not resurface credentials, variable assignments, URLs or arbitrary payloads.
_bb_remember() {
  # Regex captures belong to the user's last command, not our history filter.
  local line=$1 MATCH MBEGIN MEND
  local -a match mbegin mend
  (( ${#line} <= 160 )) || return
  [[ $line =~ '^(git|cargo|npm|pnpm|yarn|bun|go|rustup|node|python3?|make|cmake|ls|pwd|cd|tree|which|find|rg|cat|head|tail|mkdir|clear)( [[:alnum:]_./~-]+)+$' ]] || return
  [[ ${(L)line} =~ '(auth|token|secret|pass|key|private|credential|cookie|login|\.env|\.npmrc|\.ssh|\.aws|\.config|\.netrc|[[:alnum:]_-]{32})' ]] && return
  _bb_recent=("$line" "${_bb_recent[@]:0:99}")
}

_bb_preexec() {
  emulate -L zsh
  builtin print -rn -- $'\e]633;C\a'
  _bb_started=$EPOCHREALTIME
  (( _bb_suggest )) && _bb_remember "$1"
  return 0
}

# All supported Unix shells use the same read-only repository probe.
typeset -g _bb_git_helper=${${(%):-%x}:h}/branch.sh

_bb_precmd() {
  local rc=$? percent=${options[promptpercent]}
  emulate -L zsh
  local result='' color=green
  if (( _bb_started )); then
    local -i ms=$(( (EPOCHREALTIME - _bb_started) * 1000 ))
    (( ms < 0 )) && ms=0
    _bb_started=0
    builtin printf '\e]633;D;%d;%d\a' "$rc" "$ms"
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
  local branch=$(/bin/sh "$_bb_git_helper" 2>/dev/null) cwd=$PWD
  branch=${branch//[[:cntrl:]]/}
  cwd=${cwd//[[:cntrl:]]/}
  builtin printf '\e]633;P;Cwd=%s\a\e]633;P;Branch=%s\a\e]633;A\a' "$cwd" "$branch"
  # Keep a custom prompt (including themes rebuilt on each precmd). Append
  # just the zero-width input marker, without expanding any prompt text here.
  local marker=$'%{\e]633;B\a%}'
  if [[ $percent != on || ( $PROMPT != "$_bb_default_prompt" && $PROMPT != '%n@%m %1~ %# ' ) ]]; then
    [[ $percent == on ]] || marker=$'\e]633;B\a'
    PROMPT=${PROMPT//"$marker"/}$marker
    return 0
  fi
  [[ $cwd == "$HOME" || $cwd == "$HOME/"* ]] && cwd="~${cwd#"$HOME"}"
  # %v inserts text after prompt expansion, so neither directory nor ref
  # names can inject formatting or substitutions.
  psvar[1]=$cwd
  psvar[2]=$branch
  local -i width=$(( COLUMNS > 72 ? COLUMNS - 42 : 30 ))
  PROMPT="%F{blue}%${width}<…<%1v%<<%f"
  [[ -n $branch ]] && PROMPT+="  %F{magenta}%24<…<%2v%<<%f"
  PROMPT+="$result"$'\n'"%F{$color}❯%f $marker"
  _bb_default_prompt=$PROMPT
}

# Use the zsh lexer only: no eval, word expansion or subprocess on keystrokes.
# Offsets in ZLE are character positions, including wide and combining text.
_bb_highlight() {
  local word style sub='' MATCH MBEGIN MEND
  local -a match mbegin mend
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
    [[ -z $style ]] || _bb_regions+=("$start $end $style")
  done
}

_bb_finish() {
  emulate -L zsh
  [[ $POSTDISPLAY != "$_bb_suggestion" ]] || POSTDISPLAY=''
  _bb_suggestion=''
}

_bb_suggest_line() {
  local candidate
  (( CURSOR == ${#BUFFER} && CURSOR >= 2 && ! REGION_ACTIVE )) || return
  [[ $CONTEXT == start && -z $POSTDISPLAY ]] || return
  for candidate in "${_bb_recent[@]}"; do
    if [[ $candidate == "$BUFFER"?* ]]; then
      _bb_suggestion=${candidate[CURSOR+1,-1]}
      POSTDISPLAY=$_bb_suggestion
      _bb_regions+=("$CURSOR ${#candidate} fg=8")
      break
    fi
  done
}

_bb_redraw() {
  emulate -L zsh
  # Remove only our last layer. Older zsh doesn't support memo= annotations.
  region_highlight=( "${(@)region_highlight:|_bb_regions}" )
  _bb_regions=()
  (( _bb_suggest )) && _bb_finish
  (( PENDING || KEYS_QUEUED_COUNT )) && return 0
  (( ${#BUFFER} && ${#BUFFER} <= 2048 )) || return 0
  (( _bb_colors )) && _bb_highlight
  (( _bb_suggest )) && _bb_suggest_line
  region_highlight=( "${_bb_regions[@]}" "${region_highlight[@]}" )
}

_bb_forward() {
  emulate -L zsh
  if [[ -n $_bb_suggestion && $POSTDISPLAY == "$_bb_suggestion" && -z $RBUFFER ]]; then
    LBUFFER+=$POSTDISPLAY
    _bb_finish
  else
    zle .forward-char
  fi
}

() {
  emulate -L zsh
  # Run after the user's precmd hooks so a prompt theme can render first.
  typeset -ga preexec_functions precmd_functions
  preexec_functions=(_bb_preexec "${(@)preexec_functions:#_bb_preexec}")
  precmd_functions=("${(@)precmd_functions:#_bb_precmd}" _bb_precmd)

  # Explicit plugins own their part of the line editor. Preserve completion,
  # unrelated ZLE hooks and custom key bindings in either case.
  (( ${+functions[_zsh_highlight]} || ${+functions[-fast-highlight-process]} ||
     ${+ZSH_HIGHLIGHT_STYLES} )) && _bb_colors=0
  (( ${+functions[_zsh_autosuggest_start]} || ${+ZSH_AUTOSUGGEST_STRATEGY} )) && _bb_suggest=0
  (( _bb_colors || _bb_suggest )) || return 0
  local -a fpath=("/usr/share/zsh/$ZSH_VERSION/functions")
  local hook fn key
  for hook fn in line-pre-redraw _bb_redraw line-finish _bb_finish; do
    [[ $hook == line-finish ]] && (( ! _bb_suggest )) && continue
    if (( ! ${+widgets[zle-$hook]} )); then
      zle -N "zle-$hook" "$fn"
    elif [[ -r $fpath[1]/add-zle-hook-widget ]]; then
      autoload -Uz add-zle-hook-widget
      add-zle-hook-widget "$hook" "$fn"
    fi
  done
  if (( _bb_suggest )) && [[ $widgets[forward-char] == builtin ]]; then
    zle -N _bb_forward
    for key in '^[[C' '^[OC'; do
      [[ $(bindkey "$key") == *' forward-char' ]] && bindkey "$key" _bb_forward
    done
  fi
  return 0
}

[[ $_bb_aliases == on ]] && builtin setopt aliases
\builtin unset _bb_aliases
