#!/bin/sh
set -eu

binary=$1
shift

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
binary_dir=$(dirname -- "$binary")
bundle="$binary_dir/BinBot Editor.app"
contents="$bundle/Contents"

mkdir -p "$contents/MacOS" "$contents/Resources"
cp "$binary" "$contents/MacOS/binbot-editor"
cp "$script_dir/macos-dev-Info.plist" "$contents/Info.plist"
cp "$script_dir/../src-tauri/icons/icon.icns" "$contents/Resources/icon.icns"

exec "$contents/MacOS/binbot-editor" "$@"
