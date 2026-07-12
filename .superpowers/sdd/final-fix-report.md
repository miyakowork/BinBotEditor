# Final Review Fix Report

## RED / GREEN

1. Save versus automatic rename race
   - RED: deferred interleaving test failed because no shared path mutation coordinator existed.
   - GREEN: a shared path-lineage coordinator serializes only disk writes and renames. AI network work remains outside the critical section. A rename records old-to-new aliases so a queued save targets the renamed file; a rename queued behind a save moves the just-written content.
2. Settings migration
   - RED: persisted string `"false"` loaded as truthy.
   - GREEN: only literal `true` enables `aiAutoFilename`; strings, nulls, numbers, arrays, and objects migrate immediately to `false`.
3. Manual not-configured action
   - RED: no actionable settings entry existed.
   - GREEN: the persistent error notice exposes an accessible `前往 AI 设置` button and opens Settings directly on the AI category.
4. Rust public request boundary
   - RED: the public completion boundary accepted frontend-bypassed oversized requests.
   - GREEN: filename generation is restricted to 16,384 Unicode scalar values, 4,096 system-prompt characters, 1–128 output tokens, and JSON-object format. Tests prove rejection occurs before Provider invocation.
5. Integration coverage
   - Replaced the critical race confidence gap with real deferred coordinator behavior tests in both interleaving orders; source-wiring assertions now reflect coordinated writes.
6. Provider ID duplication
   - Rust registry uses the DeepSeek adapter constant; frontend call sites use one shared provider constant.

## Architecture

The path mutation coordinator maintains a per-lineage promise tail and rename aliases. It deliberately does not cover key lookup, content generation, conflict probing, or tree refresh, so ordinary saves never wait for AI network latency. Only actual writes and disk renames are mutually exclusive.

## Verification

- Focused: path race, settings migration, auto-rename, manual UI, settings UI, and Rust AI tests passed.
- Full matrix: `npm run test:fe` (72 MJS + 32 TS), `test:editor-menu` (6), `test:formatters` (41), AI MJS (20), AI TS (27), `build:fe`, `cargo test` (33), `cargo check`, and `git diff --check` all passed.
- Existing Vite externalization, eval, and large-chunk warnings remain informational.

## Commit

Recorded after commit creation in the final handoff.

## Concerns

- Rename aliases are retained for the application lifetime so delayed saves using an old path remain safe; the map grows only with successful renames.
