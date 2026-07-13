# Final Review Fixes Report

## Scope and decisions

- Out-of-order focus cleanup now removes a stale non-top layer without restoring it. Normal top-layer cleanup remains LIFO and restores with `preventScroll`; removing the stale outer token prevents it from contaminating later focus sessions.
- `isFocusEligible` is the single DOM eligibility policy used by restoration and temporary-focus candidate enumeration. It rejects disconnected, disabled, hidden/inert/ARIA-hidden ancestry, CSS `display:none`/hidden visibility ancestry, and elements without client rects. It uses guarded element-owned DOM APIs and does not reference `Node` in Node.js tests.
- Tabs now use `tablist`/native-button `tab` semantics, active-tab roving `tabIndex`, native Enter/Space activation, Arrow/Home/End navigation, and a separate sibling close button. Primary pointer activation still flows through `FocusSafeNavigationItem`, preserving navigation focus ownership and editor switching.
- The focus audit enumerates every `.focus(` call regardless of arguments, whitespace, or line breaks. It also rejects clickable `div`/`span` elements unless they carry recognized semantics plus native/keyboard behavior, or a narrowly named and reasoned exception.
- The file tree row was migrated to a semantic focus-safe `button` with `treeitem` state. The backdrop retains its deliberately non-button surface with the narrow `modal-backdrop-dismiss` reason.
- Review of `FocusSafeButton` consumers found one unsafe business-action `onPointerDown`: permanent deletion. It now uses the shared `onClick` path and native form submission, so non-primary/canceled pointer events cannot invoke deletion through the consumer callback.

## RED evidence

1. Coordinator eligibility and teardown:
   - Command: `node --experimental-strip-types --test tests/focus-coordinator.test.ts`
   - Initial result: FAIL, `ERR_MODULE_NOT_FOUND` for the deliberately test-first `src/utils/focusEligibility.ts` import.
2. Tabs, audit, and delete consumer:
   - Command: `node --test tests/file-tree-focus-retention.test.mjs tests/focus-safe-interactions.test.mjs tests/focus-policy-audit.test.mjs`
   - Initial result: FAIL on missing `role="tablist"`, unsafe delete `onPointerDown`, and clickable non-semantic `FileTree`, `TabBar`, and backdrop surfaces.
3. Narrow exception reason:
   - Command: `node --test tests/focus-policy-audit.test.mjs`
   - Result before adding the reason comment: 5 pass, 1 fail; `FocusSafeBackdrop.tsx:18` was correctly reported.
4. Build feedback:
   - Command: `npm run build:fe`
   - First result: FAIL with `TS2322` because the migrated file-tree context-menu handler still named `HTMLDivElement`; corrected to `HTMLButtonElement`.

## GREEN evidence

1. Focused behavior and policy suite:
   - Command: `node --experimental-strip-types --test tests/focus-coordinator.test.ts && node --test tests/file-tree-focus-retention.test.mjs tests/focus-safe-interactions.test.mjs tests/focus-policy-audit.test.mjs`
   - Result: coordinator 12/12 pass; combined source/behavior tests 22/22 pass.
2. Narrow audit exception:
   - Command: `node --test tests/focus-policy-audit.test.mjs`
   - Result: 6/6 pass.
3. Full frontend regression:
   - Command: `npm run test:fe`
   - Result: JavaScript suite 88/88 pass; TypeScript suite 44/44 pass.
4. Production frontend build:
   - Command: `npm run build:fe`
   - Result: exit 0, 1717 modules transformed, production bundle generated. Existing dependency externalization/eval and large-chunk warnings remain informational.
5. Whitespace validation:
   - Command: `git diff --check`
   - Result: exit 0, no output.

## Files changed

- `src/utils/focusEligibility.ts`
- `src/utils/focusCoordinator.ts`
- `src/utils/temporaryFocusKeydown.ts`
- `src/components/TabBar.tsx`
- `src/components/FileTree.tsx`
- `src/components/DeletePathDialog.tsx`
- `src/components/ui/FocusSafeBackdrop.tsx`
- `tests/focus-coordinator.test.ts`
- `tests/file-tree-focus-retention.test.mjs`
- `tests/focus-safe-interactions.test.mjs`
- `tests/focus-policy-audit.test.mjs`

## Concerns

- No live Tauri application was started because the design requires permission. Browser-independent behavior, source contracts, TypeScript, and production bundling were verified; the real macOS light-tap matrix remains a manual acceptance step.
- The build continues to emit pre-existing dependency externalization/eval and bundle-size warnings; this wave did not broaden into bundling changes.
