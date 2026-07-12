# Task 4 Report: Frontend AI Client and Settings UI

## Implementation

- Added typed AI request, response, usage, and error DTOs in `src/ai/types.ts`.
- Added focused Tauri command wrappers in `src/ai/client.ts` for completion, secret set/delete/status, and provider validation. No secret-read wrapper exists.
- Added an AI settings category with DeepSeek credential replacement, deletion, validation, automatic untitled filename generation, and the 128–16384 input limit.
- Kept the API Key only in component-local `secretInput` state and clear it after every save attempt. Persistent Zustand/localStorage settings contain no API Key field.
- Reused Task 1's existing `aiAutoFilename` and `aiFilenameMaxChars` settings; `settingsStore.ts` required no additional production change.

## TDD Evidence

### RED

Command:

```sh
node --test tests/ai/settings-ui.test.mjs
```

Result: failed as expected because the AI category/password input and `src/ai/client.ts` wrappers did not exist. The initial missing-file setup was adjusted so the test produced contract assertion failures rather than an import-time error.

### GREEN / Final Verification

Command:

```sh
node --test tests/ai/settings-ui.test.mjs && npm run test:fe && npm run build:fe
```

Result:

- AI focused tests: 4 passed, 0 failed.
- Frontend suite: 72 `.mjs` tests and 32 TypeScript tests passed, 0 failed.
- TypeScript and Vite production build succeeded (1706 modules transformed).
- Existing Vite browser-externalization, dependency `eval`, and large-chunk warnings remain informational.

## Commit

This report is included in the commit titled `feat: add secure AI provider settings`; the final commit hash is reported to the parent agent after creation.

## Concerns

- The static UI contract tests verify source-level security boundaries and wiring; no mounted component test simulates a real OS keyring or Tauri runtime.
- The existing build warnings listed above are unchanged and outside Task 4 scope.

## Accessibility Follow-up

- Review finding: the AI password and numeric inputs had no accessible name, while `CustomToggle` rendered an unnamed button without switch semantics.
- RED: expanded `tests/ai/settings-ui.test.mjs`; the focused run failed on missing stable input names, `accessibleLabel`, `role="switch"`, and `aria-checked`.
- GREEN: added stable AI input IDs/names, optional `inputId`/`ariaLabel` support to `CustomNumberInput`, and optional `accessibleLabel` plus switch semantics to `CustomToggle`. Existing callers remain source-compatible.
- Final focused result: 6 passed, 0 failed.
- Final frontend result: 72 `.mjs` tests and 32 TypeScript tests passed, 0 failed.
- Final TypeScript/Vite production build succeeded; `git diff --check` passed.
