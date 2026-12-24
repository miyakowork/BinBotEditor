# Prompt-only query. Don't resolve git from the project, run filesystem hooks
# or evaluate clean/process filters while inspecting the working tree.
root=$PWD
while [ "$root" != / ] && [ ! -e "$root/.git" ]; do root=${root%/*}; root=${root:-/}; done
[ -e "$root/.git" ] || exit 0
for git in /opt/homebrew/bin/git /usr/local/bin/git /usr/bin/git; do
  [ -x "$git" ] && break
done
[ -x "$git" ] || exit 0
export GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 LC_ALL=C
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
if "$git" config --get-regexp '^filter\..*\.(clean|process)$' >/dev/null; then
  exec "$git" symbolic-ref --short HEAD
fi
"$git" --no-pager -c core.fsmonitor=false -c core.hooksPath=/dev/null \
  status --porcelain=v1 -b --ignore-submodules=all | {
    IFS= read -r ref || exit 0
    ref=${ref#'## '}
    ref=${ref#'No commits yet on '}
    ref=${ref#'Initial commit on '}
    ref=${ref%%...*}
    if IFS= read -r dirty; then ref="$ref*"; fi
    printf '%s\n' "$ref"
  }
