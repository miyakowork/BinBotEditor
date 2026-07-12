# Directory Mutation Final Fix Report

## Architecture and semantics

- The singleton path mutation coordinator is now the only entry point used by App/FileTree for real disk create, write, rename, and delete mutations. Its global FIFO critical section contains only the short Tauri disk callback; AI requests, conflict probes, reads, tab updates, and tree refreshes remain outside it.
- A successful directory rename performs a boundary-safe prefix migration across every active descendant lineage. Both `/` and `\` separators are accepted, `/dir` never matches `/directory`, nested descendants and multiple lineages migrate, and old aliases retire when their pending operations drain so path reuse remains independent. A failed rename performs no migration.
- Create and rename share destination reservations. Either enqueue order prevents silent overwrite: the earlier create may proceed while the conflicting rename fails, or a later create conflicts the waiting rename and then proceeds after it safely aborts. Reservations release in `finally`.
- Delete installs an enqueue-time subtree tombstone before joining the FIFO. Earlier source/descendant mutations finish first; writes, creates, and source/destination renames enqueued after the delete capture the tombstone and fail before their disk callback, preventing stale saves or moves from silently recreating the deleted target. Once delete settles, including failure, the tombstone releases so a later explicit operation can decide what to do. Rejected callbacks leave the editor's existing dirty-state checks untouched.

## RED to GREEN evidence

- RED 1: queued descendant writers after directory rename resolved `/work/dir/...` instead of `/work/moved/...`; Windows showed the same failure. `create` and `delete` coordinator APIs did not exist. Focused run: 11 passed, 6 failed.
- GREEN 1: prefix migration plus create/delete reservations made the focused coordinator suite 17/17 pass.
- RED 2: App still called `createFile` directly and FileTree still called `deletePath` directly; both singleton-wiring assertions failed.
- GREEN 2: App create and FileTree delete now call the singleton; wiring plus coordinator focused runs passed.
- RED 3: a rename queued after delete could still move an outside source into the deleted subtree. The deferred test failed with a missing rejection.
- GREEN 3: delete tombstones now cover rename destinations as well as sources. Final focused coordinator result: 20/20 passed, including path reuse, failed rename/delete recovery, destination conflicts, stale save/rename rejection, and queue release.

## Verification matrix

- `npm run test:fe`: 72 MJS + 32 TS passed.
- `npm run test:editor-menu`: 6 passed.
- `npm run test:formatters`: 41 passed.
- `node --experimental-strip-types --test tests/ai/*.test.ts`: 47 passed.
- `node --test tests/ai/*.test.mjs`: 21 passed.
- `npm run build:fe`: passed.
- `cargo test --manifest-path src-tauri/Cargo.toml`: 33 passed.
- `cargo check --manifest-path src-tauri/Cargo.toml`: passed.
- `git diff --check`: passed.

## Commit

- Subject: `fix: coordinate directory and disk mutations` (the final hash is reported in the handoff because embedding a commit's own hash would change that hash).

## Concerns

- Correctness-first global serialization means an unusually slow filesystem mutation delays later mutations, although non-disk work remains outside the critical section.
- Existing Vite browser-externalization, dependency `eval`, and large-chunk warnings remain unchanged and informational.
