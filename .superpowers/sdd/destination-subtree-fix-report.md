# Destination Subtree Reservation Final Fix Report

## Root cause and contract

- `DestinationReservation` previously lived in a string-keyed map and represented only an exact destination. A directory rename to `/moved` therefore could not observe a later or earlier mutation at `/moved/child`.
- `rename` now accepts an explicit `{ isDirectory: true }` option. FileTree passes its known `entry.is_dir` state; TabBar, Editor, and automatic filename rename retain the default exact-file behavior.
- Directory destinations reserve a boundary-safe subtree. Reservation overlap and active-lineage scans normalize `\\` to `/` for comparison only, preserving original paths and case. `/moved` does not match `/movedElsewhere`.

## RED to GREEN evidence

- RED: focused coordinator run passed 20 existing tests and failed 5 new subtree cases. Both Unix and Windows later-descendant writes reached the directory rename callback; later create/rename destinations and reverse-order active descendants also failed to reject the directory rename.
- GREEN: focused coordinator run passes 26/26. A queued directory rename is marked conflicted by later descendant write/create/rename operations and fails before its disk callback. A later directory rename scans active lineages and queued create/rename reservations before disk execution and rejects without replacing their mappings.
- Exact-file reservations, successful directory source migration, failed-rename cleanup, delete tombstones, and old-path reuse remain covered and passing.

## Verification matrix

- `node --experimental-strip-types --test tests/ai/file-mutation-coordinator.test.ts`: 26 passed.
- `npm run test:fe`: 72 MJS + 32 TS passed.
- `npm run test:editor-menu`: 6 passed.
- `npm run test:formatters`: 41 passed.
- `node --experimental-strip-types --test tests/ai/*.test.ts`: 53 passed.
- `node --test tests/ai/*.test.mjs`: 21 passed.
- `npm run build:fe`: passed.
- `cargo test --manifest-path src-tauri/Cargo.toml`: 33 passed.
- `cargo check --manifest-path src-tauri/Cargo.toml`: passed.
- `git diff --check`: passed.

## Concerns

- Path comparison intentionally remains case-sensitive on every platform; no Windows case-folding semantics are guessed.
- Mixed slash styles now compare consistently, but emitted paths retain the caller/backend style.
- Existing Vite browser-externalization, dependency `eval`, and large-chunk warnings are unchanged and informational.
