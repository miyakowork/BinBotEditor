#!/bin/sh
set -eu

if [ "$(uname -s)" = "Darwin" ]; then
  export CARGO_TARGET_AARCH64_APPLE_DARWIN_RUNNER="../scripts/macos-dev-app-runner.sh"
  export CARGO_TARGET_X86_64_APPLE_DARWIN_RUNNER="../scripts/macos-dev-app-runner.sh"
fi

exec cargo "$@"
