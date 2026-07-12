# Destination Coordination Final Fix Report

## Contract and architecture

- `rename(sourcePath, destinationPath, renamer)` now receives both paths synchronously at enqueue time. `renameDestinationPath` computes sibling destinations for both `/` and `\\` paths; App rename entry points and automatic naming pass the destination explicitly.
- All real disk writes and renames share one FIFO disk-mutation queue. This deliberately serializes directory renames with descendant writes while leaving AI generation, settings/key access, conflict probing, and tree refresh outside the critical section.
- A rename reserves its destination before entering the disk queue. An independent destination write already active or enqueued during the wait marks the reservation conflicted, so the rename rejects before calling the disk renamer. Neither enqueue order can silently overwrite the destination or replace its active lineage mapping.
- Source lineage aliases redirect only operations already acquired on that lineage. All source, old-path, and successful destination aliases are removed when the pending lineage drains, preserving safe path reuse.
- Write, rename, cancellation, conflict, and thrown-operation paths release both the global queue and lineage/reservation state in `finally` handlers.

## RED to GREEN

- RED: the explicit three-argument rename API and destination helper were absent; all focused coordinator tests failed against the old API. The new deferred cases also showed there was no enqueue-time destination conflict contract or directory/descendant serialization.
- GREEN: 10 coordinator tests pass, including both `write(B)` versus `rename(A -> B)` enqueue orders, directory rename versus descendant write, chained rename, failure recovery, FIFO writes, old-path reuse, and slash/backslash destination computation.
- The automatic-rename disk harness now mirrors App autosave: the fake writer only mutates disk, then the caller checks the captured tab id/path/content before applying `markSaved` semantics. When rename changes the path during the write, dirty remains true; a subsequent save at the current path persists the same content and clears dirty without recreating the old path.
- UI wiring assertions require Editor, TabBar, and FileTree to supply `renameDestinationPath`; automatic naming supplies its already-probed full candidate destination.

## Verification matrix

- `npm run test:fe`: 72 MJS and 32 TS passed.
- `npm run test:editor-menu`: 6 passed.
- `npm run test:formatters`: 41 passed.
- `node --experimental-strip-types --test tests/ai/*.test.ts`: 37 passed.
- `node --test tests/ai/*.test.mjs`: 20 passed.
- `npm run build:fe`: passed.
- `cargo test --manifest-path src-tauri/Cargo.toml`: 33 passed.
- `cargo check --manifest-path src-tauri/Cargo.toml`: passed.
- `git diff --check`: passed before the final report and is rerun before commit.

## Concerns

- The first release intentionally serializes all short local disk mutations globally. This is the simpler correctness-first contract requested; it may reduce write concurrency during unusually slow filesystem operations.
- Existing Vite externalization, `eval`, and large-chunk warnings are unchanged and informational.
