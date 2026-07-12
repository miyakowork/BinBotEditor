# Application Version Synchronization Design

## Goal

Keep every user-visible and bundle-owned BinBot Editor version aligned with the current application version, `0.1.0-beta`.

## Scope

- Change the splash screen label from `v1.0.0` to `v0.1.0-beta`.
- Change both macOS development bundle version fields from `1.0.0` to `0.1.0-beta`.
- Extend the existing version synchronization regression test to cover the splash page and development `Info.plist`.

The package, Tauri, Cargo, lockfile, and About-page versions already use `0.1.0-beta` and do not require production changes.

## Verification

The version synchronization test must fail against the current mismatched files, pass after the two version sources are corrected, and the complete frontend test suite must remain green.

