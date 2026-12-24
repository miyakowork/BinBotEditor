# Forward exactly one startup stage. Keep user code at top level so that
# functions, aliases, typeset and option changes survive into the session.
if [[ @FILE@ == .zshenv ]]; then
  __bb_boot=$ZDOTDIR
  __bb_user_dot=$BINBOT_USER_ZDOTDIR
  __bb_export=1
  \builtin unset BINBOT_USER_ZDOTDIR
fi
\builtin unset ZDOTDIR
if [[ -n $__bb_user_dot ]]; then
  ZDOTDIR=$__bb_user_dot
  if (( __bb_export )); then \builtin export ZDOTDIR; fi
fi
__bb_file=${ZDOTDIR:-$HOME}/@FILE@
if [[ $__bb_file == /* && -f $__bb_file && -r $__bb_file ]]; then
  \builtin source "$__bb_file"
fi
# If a profile disabled RCS no later startup file will be visited.
if [[ @FILE@ == .zlogin || ! -o rcs ]]; then
  \builtin source "$__bb_boot/integration.zsh"
  \builtin unset __bb_boot __bb_user_dot __bb_export __bb_file
else
  __bb_user_dot=${ZDOTDIR-}
  __bb_export=0
  if (( ${+ZDOTDIR} )) && [[ ${(t)ZDOTDIR} == *export* ]]; then __bb_export=1; fi
  \builtin unset ZDOTDIR
  ZDOTDIR=$__bb_boot
fi
