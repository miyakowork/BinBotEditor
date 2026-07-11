# Built-in Code Formatting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add offline whole-document and selection formatting for the 14 approved languages in the macOS BinBot Editor bundle.

**Architecture:** A typed formatter registry routes Prettier-supported languages and Ruff WASM through a dedicated Web Worker. Kotlin alone crosses a narrow Tauri command boundary to bundled ktfmt plus a minimized Java runtime. A controller converts formatted text into validated CodeMirror edits, rejects stale results, and exposes one command path to keyboard, context-menu, and native-menu entry points.

**Tech Stack:** React 18, TypeScript 5.6, CodeMirror 6, Vite 5 Web Workers, Prettier 3, Ruff WASM, ktfmt 0.64, Tauri 2/Rust.

## Global Constraints

- Supported language ids are exactly `json`, `markdown`, `yaml`, `javascript`, `css`, `html`, `python`, `typescript`, `shell`, `dockerfile`, `java`, `scss`, `php`, and `kotlin`.
- Shell formatting covers POSIX sh and Bash; Zsh and Fish are detected separately and remain unsupported.
- Makefile, PowerShell, CMake, C, C++, C#, Ruby, and plain text must remain unsupported.
- Both Format Document and Format Selection must work offline after installation.
- Runtime code must never search `PATH`, load project-installed plugins, execute project configuration, or download formatter assets.
- Every formatting change is one CodeMirror transaction; no-op results create no undo entry.
- Empty selections never fall back to document formatting.
- Parse, Worker, timeout, and ktfmt failures preserve the original document.
- Preserve all unrelated existing worktree changes; each commit stages only files named in that task.

---

## File map

- `src/formatters/types.ts`: public request/result/error contracts and supported-language type.
- `src/formatters/languages.ts`: closed language-to-engine/parser registry.
- `src/formatters/edits.ts`: formatted-text diffing and selection hunk filtering.
- `src/formatters/prettierEngine.ts`: Prettier core and plugin adapter.
- `src/formatters/ruffEngine.ts`: Ruff WASM lifecycle and Python adapter.
- `src/formatters/formatter.worker.ts`: serial Worker request handler for Prettier and Ruff.
- `src/formatters/workerClient.ts`: browser Worker client with request ids and timeout handling.
- `src/formatters/kotlinEngine.ts`: Tauri ktfmt client.
- `src/formatters/service.ts`: engine routing and stale-request-safe formatting orchestration.
- `src/formatters/editorCommands.ts`: CodeMirror transaction application and keyboard commands.
- `src/components/Editor.tsx`: owns the mounted view, context menu, busy/error UI, and command wiring.
- `src-tauri/src/format_kotlin.rs`: bounded, resource-only ktfmt execution.
- `scripts/prepare-ktfmt.mjs`: prepares pinned ktfmt and minimized Java resources before Tauri packaging.
- `tests/formatters/*.test.ts`: executable behavior tests using Node type stripping.
- `tests/code-formatting-ui.test.mjs`: source-level integration guard for menu and editor wiring.

---

### Task 1: Formatter contracts, language registry, and edit planning

**Files:**
- Create: `src/formatters/types.ts`
- Create: `src/formatters/languages.ts`
- Create: `src/formatters/edits.ts`
- Create: `tests/formatters/registry-and-edits.test.ts`
- Modify: `src/utils/languages.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `SupportedFormatLanguage`, `FormatRequest`, `FormatResult`, `FormatterError`, `FORMATTER_SPECS`, `isFormatLanguage`, `buildFormatEdits`.
- Consumes: no feature code; only `diff@9.0.0`.

- [ ] **Step 1: Add the formatter test command and write the failing registry/edit tests**

Add `"test:formatters": "node --experimental-strip-types --test tests/formatters/*.test.ts"` to `package.json`, run `npm install --save-exact diff@9.0.0`, and create tests asserting the exact 14-language set, unsupported rejection, a whole-document replacement, no-op output, and selection filtering:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { FORMATTER_SPECS, isFormatLanguage } from '../../src/formatters/languages.ts';
import { buildFormatEdits } from '../../src/formatters/edits.ts';
import { detectLanguage } from '../../src/utils/languages.ts';

test('registry exposes exactly the approved languages', () => {
  assert.deepEqual(Object.keys(FORMATTER_SPECS).sort(), [
    'css', 'dockerfile', 'html', 'java', 'javascript', 'json', 'kotlin',
    'markdown', 'php', 'python', 'scss', 'shell', 'typescript', 'yaml',
  ]);
  assert.equal(isFormatLanguage('ruby'), false);
  assert.equal(isFormatLanguage('cpp'), false);
  assert.equal(isFormatLanguage('plaintext'), false);
});

test('extension detection keeps unsupported lookalikes out of formatter routes', () => {
  assert.equal(detectLanguage('/tmp/theme.scss'), 'scss');
  assert.equal(detectLanguage('/tmp/theme.less'), 'less');
  assert.equal(detectLanguage('/tmp/Makefile'), 'makefile');
  assert.equal(detectLanguage('/tmp/script.fish'), 'fish');
});

test('whole-document edits collapse to one replacement and no-op stays empty', () => {
  assert.deepEqual(buildFormatEdits('const x=1', 'const x = 1;\n'), [
    { from: 7, to: 9, insert: ' = 1;\n' },
  ]);
  assert.deepEqual(buildFormatEdits('same\n', 'same\n'), []);
});

test('selection mode includes intersecting complete line hunks only', () => {
  const before = 'const a=1\nconst b=2\nconst c=3\n';
  const after = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
  assert.deepEqual(buildFormatEdits(before, after, { from: 10, to: 20 }), [
    { from: 10, to: 20, insert: 'const b = 2;\n' },
  ]);
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm run test:formatters`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/formatters/languages.ts`.

- [ ] **Step 3: Implement the contracts and closed registry**

Define `FormatterSpec` with `engine: 'prettier' | 'ruff' | 'kotlin'` and optional parser, then export a `satisfies Record<SupportedFormatLanguage, FormatterSpec>` registry. Parser mapping is `babel`, `typescript`, `json`, `css`, `scss`, `html`, `markdown`, `yaml`, `sh`, `dockerfile`, `java`, and `php`.

Split the current combined language detection entries in `src/utils/languages.ts`: `css` owns only `.css`, new `scss` and `less` entries reuse the CSS CodeMirror grammar, new `fish` reuses the Shell grammar, and new `makefile` reuses the Shell grammar. Return `makefile` for `Makefile`/`GNUMakefile`, and map a Fish shebang to `fish`. Only `scss` is added to the formatter registry.

```ts
export type SupportedFormatLanguage =
  | 'json' | 'markdown' | 'yaml' | 'javascript' | 'css' | 'html'
  | 'python' | 'typescript' | 'shell' | 'dockerfile' | 'java'
  | 'scss' | 'php' | 'kotlin';

export interface FormatRange { from: number; to: number }
export interface TextEdit { from: number; to: number; insert: string }
export interface FormatRequest {
  language: string;
  text: string;
  filePath?: string;
  range?: FormatRange;
}
export interface FormatResult { edits: TextEdit[]; effectiveRange?: FormatRange }
```

Implement `buildFormatEdits` with `diffLines(before, after)`: maintain original and formatted offsets, group adjacent removed/added chunks into replacements, and in selection mode keep only hunks whose original full-line span intersects the requested range. Validate `0 <= from <= to <= before.length` before returning.

- [ ] **Step 4: Run the formatter tests and full existing frontend tests**

Run: `npm run test:formatters && npm run test:fe`

Expected: formatter tests PASS and the existing Node test suite reports zero failures.

- [ ] **Step 5: Commit the foundation**

```bash
git add package.json package-lock.json src/formatters/types.ts src/formatters/languages.ts src/formatters/edits.ts src/utils/languages.ts tests/formatters/registry-and-edits.test.ts
git commit -m "feat: add formatter registry and edit planning"
```

### Task 2: Embedded Prettier and Ruff Worker engines

**Files:**
- Create: `src/formatters/prettierEngine.ts`
- Create: `src/formatters/ruffEngine.ts`
- Create: `src/formatters/formatter.worker.ts`
- Create: `src/formatters/workerClient.ts`
- Create: `tests/formatters/embedded-engines.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `SupportedFormatLanguage`, `FORMATTER_SPECS` from Task 1.
- Produces: `formatWithPrettier(text, language, range?)`, `createRuffEngine()`, `FormatterWorkerClient.format(request)`.

- [ ] **Step 1: Install pinned embedded engines and write failing format fixtures**

Run:

```bash
npm install --save-exact prettier@3.9.4 prettier-plugin-sh@0.18.1 prettier-plugin-java@2.10.2 @prettier/plugin-php@0.25.0 @astral-sh/ruff-wasm-web@0.15.20
npm install --save-dev --save-exact @astral-sh/ruff-wasm-nodejs@0.15.20
```

Write table-driven tests that format at least these inputs and compare exact output:

```ts
const cases = [
  ['javascript', 'const x={a:1,b:2}', 'const x = { a: 1, b: 2 };\n'],
  ['typescript', 'const x:{a:number}={a:1}', 'const x: { a: number } = { a: 1 };\n'],
  ['json', '{"a":1,"b":[2,3]}', '{ "a": 1, "b": [2, 3] }\n'],
  ['css', 'a{color:red}', 'a {\n  color: red;\n}\n'],
  ['scss', '$c:red;a{color:$c}', '$c: red;\na {\n  color: $c;\n}\n'],
  ['html', '<div><span>x</span></div>', '<div><span>x</span></div>\n'],
  ['markdown', '# title\n\n-   one', '# title\n\n- one\n'],
  ['yaml', 'a:  1\nb: [2,3]', 'a: 1\nb: [2, 3]\n'],
  ['shell', 'if true;then echo hi;fi', 'if true; then\n  echo hi\nfi\n'],
  ['dockerfile', 'FROM alpine\nRUN echo hi&&echo bye', 'FROM alpine\nRUN echo hi && echo bye\n'],
  ['java', 'class A{int x=1;}', 'class A {\n  int x = 1;\n}\n'],
  ['php', '<?php $x=[1,2];', '<?php\n\n$x = [1, 2];\n'],
] as const;
```

Add a Python test using `@astral-sh/ruff-wasm-nodejs` and expect `x = {"a": 1, "b": 2}\n` from `x={"a":1,"b":2}`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm run test:formatters`

Expected: FAIL because `prettierEngine.ts` and `ruffEngine.ts` do not exist.

- [ ] **Step 3: Implement Prettier and Ruff adapters**

Use `prettier/standalone` with statically imported built-in plugins (`babel`, `estree`, `typescript`, `postcss`, `html`, `markdown`, `yaml`) and the pinned Shell, Java, and PHP plugins. Always pass explicit `parser`, `plugins`, `filepath`, `rangeStart`, and `rangeEnd`; never call `resolveConfig`.

Ruff initialization must happen once per Worker. Construct `Workspace` with fixed settings (`line-length: 88`, four-space indentation, double quotes) and call `workspace.format(text)`.

- [ ] **Step 4: Implement the serial Worker protocol and client timeout**

Use messages shaped as:

```ts
type WorkerRequest = { id: number; request: FormatRequest };
type WorkerResponse =
  | { id: number; ok: true; formatted: string }
  | { id: number; ok: false; message: string };
```

`formatter.worker.ts` handles only registry entries whose engine is `prettier` or `ruff`. `workerClient.ts` constructs `new Worker(new URL('./formatter.worker.ts', import.meta.url), { type: 'module' })`, keeps a pending map, rejects after 10 seconds, and terminates/recreates the Worker after a crash.

- [ ] **Step 5: Verify engines and production bundling**

Run: `npm run test:formatters && npm run build:fe`

Expected: all engine fixtures PASS; Vite emits a formatter Worker chunk and a Ruff `.wasm` asset; build exits 0.

- [ ] **Step 6: Commit embedded engines**

```bash
git add package.json package-lock.json src/formatters/prettierEngine.ts src/formatters/ruffEngine.ts src/formatters/formatter.worker.ts src/formatters/workerClient.ts tests/formatters/embedded-engines.test.ts
git commit -m "feat: embed prettier and ruff formatters"
```

### Task 3: Bundled Kotlin formatter

**Files:**
- Create: `scripts/prepare-ktfmt.mjs`
- Create: `src-tauri/src/format_kotlin.rs`
- Create: `src/formatters/kotlinEngine.ts`
- Create: `tests/formatters/kotlin-engine.test.ts`
- Modify: `.gitignore`
- Modify: `package.json`
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/tauri.conf.json`

**Interfaces:**
- Produces Rust command: `format_kotlin(text: String) -> Result<String, String>`.
- Produces frontend API: `formatKotlin(text: string): Promise<string>`.
- Consumes fixed ktfmt version `0.64`; never consumes an executable path from the frontend.

- [ ] **Step 1: Write failing Rust validation and frontend bridge tests**

Add Rust unit tests for the 5 MiB input limit, empty input, resource paths staying below the application resource root, and temp-file cleanup. Add a TypeScript test with an injected `invoke` function asserting the exact call:

```ts
assert.equal(await formatKotlin('class A{val x=1}', fakeInvoke), 'class A {\n    val x = 1\n}\n');
assert.deepEqual(calls, [{ command: 'format_kotlin', args: { text: 'class A{val x=1}' } }]);
```

- [ ] **Step 2: Run tests and verify RED**

Run: `source "$HOME/.cargo/env" && cargo test --manifest-path src-tauri/Cargo.toml format_kotlin && npm run test:formatters`

Expected: Rust compile failure for missing module and frontend module-not-found failure.

- [ ] **Step 3: Implement reproducible ktfmt resource preparation**

`prepare-ktfmt.mjs` must:

1. Pin Maven coordinates `com.facebook:ktfmt:0.64` and download `ktfmt-0.64-with-dependencies.jar` plus its published SHA-1 from Maven Central when the cached file is absent.
2. Verify the downloaded JAR before moving it into `src-tauri/resources/formatters/ktfmt/`.
3. Resolve `JAVA_HOME`, run `jdeps --print-module-deps --ignore-missing-deps --multi-release 17`, and run `jlink --strip-debug --no-header-files --no-man-pages` into `src-tauri/resources/formatters/ktfmt/jre`.
4. Write `manifest.json` with ktfmt version, JAR digest, architecture from `process.arch`, and generated runtime modules.
5. Exit non-zero if Java tools are absent or the manifest does not match the cached resources.

Add `src-tauri/resources/formatters/` to `.gitignore`, `prepare:ktfmt` to `package.json`, and prepend `npm run prepare:ktfmt &&` to both Tauri `beforeDevCommand` and `beforeBuildCommand`. On macOS, the preparation script resolves Java from `JAVA_HOME` or `/usr/libexec/java_home`. Add `"resources": ["resources/formatters/**/*"]` under `bundle`.

- [ ] **Step 4: Implement the bounded Rust command**

Add `tempfile = "3"` and `wait-timeout = "0.2"`. Resolve only `resource_dir/formatters/ktfmt/jre/bin/java` and `resource_dir/formatters/ktfmt/ktfmt-0.64-with-dependencies.jar`; under `cfg(debug_assertions)` only, fall back to the same relative paths under `CARGO_MANIFEST_DIR/resources`. Write input with `tempfile::Builder::new().suffix(".kt")`, invoke Java with `-jar`, `--kotlinlang-style`, and the temp path, enforce a 10-second timeout, read the formatted file, and include sanitized stderr in failures. Register only `format_kotlin` in `generate_handler!`.

- [ ] **Step 5: Verify Kotlin behavior and packaging metadata**

Run:

```bash
npm run prepare:ktfmt
source "$HOME/.cargo/env"
cargo test --manifest-path src-tauri/Cargo.toml format_kotlin
npm run test:formatters
```

Expected: prepared manifest reports `0.64` and `arm64`; Rust and frontend tests PASS.

- [ ] **Step 6: Commit Kotlin support without generated resources**

```bash
git add .gitignore package.json package-lock.json scripts/prepare-ktfmt.mjs src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/format_kotlin.rs src-tauri/src/lib.rs src-tauri/tauri.conf.json src/formatters/kotlinEngine.ts tests/formatters/kotlin-engine.test.ts
git commit -m "feat: bundle kotlin formatting runtime"
```

### Task 4: Formatting service and CodeMirror command application

**Files:**
- Create: `src/formatters/service.ts`
- Create: `src/formatters/editorCommands.ts`
- Create: `tests/formatters/service-and-commands.test.ts`

**Interfaces:**
- Consumes: `FormatterWorkerClient.format`, `formatKotlin`, `buildFormatEdits`.
- Produces: `FormatterService.format(request, token)`, `applyFormatResult(view, result)`, `createFormatKeymap(runDocument, runSelection)`.

- [ ] **Step 1: Write failing tests for routing, stale results, no-op, one undo step, and the key chord**

Construct real CodeMirror `EditorState` instances plus a state-backed fake command target exposing `state` and `dispatch`, so no DOM is required. Assert a document edit is one dispatch and one `undo(target)` restores the entire original text. Use deferred fake engine promises to assert an older request result is rejected after a newer token. Assert `Shift-Alt-f` invokes document formatting and `Mod-k` followed by `Mod-f` invokes selection formatting within 1500 ms.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npm run test:formatters`

Expected: FAIL for missing `service.ts` and `editorCommands.ts`.

- [ ] **Step 3: Implement routing and stale-result protection**

`FormatterService` keeps a monotonically increasing token. It validates language and range, dispatches Kotlin to `formatKotlin` and all other supported languages to the Worker, calls `buildFormatEdits`, then checks the token again before returning. Normalize caught errors into `FormatterError` with codes `unsupported`, `selection-required`, `parse`, `timeout`, `engine`, and `stale`.

- [ ] **Step 4: Implement CodeMirror edit application and keymap**

Sort edits descending for validation, then dispatch them together using CodeMirror changes in ascending order. Use `userEvent: 'input.format'`, `scrollIntoView: true`, and map the main selection through the transaction. Return `false` for a no-op so no transaction is created. The chord state resets after 1500 ms, Escape, blur, or any non-`Mod-f` key.

- [ ] **Step 5: Verify tests and commit the service**

Run: `npm run test:formatters && npm run test:fe`

Expected: all tests PASS.

```bash
git add src/formatters/service.ts src/formatters/editorCommands.ts tests/formatters/service-and-commands.test.ts
git commit -m "feat: add formatting service and editor commands"
```

### Task 5: Editor context menu, feedback, and command wiring

**Files:**
- Modify: `src/components/Editor.tsx`
- Create: `tests/code-formatting-ui.test.mjs`

**Interfaces:**
- Consumes: `FormatterService`, `applyFormatResult`, `createFormatKeymap`, `isFormatLanguage`, existing `ContextMenu`.
- Produces: mounted editor behavior for keyboard, right-click, and native `menu-format-*` events.

- [ ] **Step 1: Write failing UI wiring tests**

Assert the Editor source contains both labels, uses `ContextMenu`, disables selection formatting for `selection.main.empty`, listens for `menu-format-document` and `menu-format-selection`, renders a busy status, and renders a non-blocking error message. Assert unsupported language checks call `isFormatLanguage` rather than falling back to plaintext.

- [ ] **Step 2: Run the UI test and verify RED**

Run: `node --test tests/code-formatting-ui.test.mjs`

Expected: FAIL because formatting labels and listeners are absent.

- [ ] **Step 3: Wire one formatting controller into Editor**

Create one `FormatterService` per mounted Editor, one `isFormatting` flag, and one dismissible `formatError`. Read text, tab id, language, file path, and selection from the mounted view at command time. Before applying a result, confirm mounted tab id and `view.state.doc.toString()` still equal the request snapshot. Duplicate commands while busy are ignored.

- [ ] **Step 4: Add context menu and keyboard feedback**

Wrap the CodeMirror host in a relative container. On `contextmenu`, prevent default and open existing `ContextMenu` at pointer coordinates with:

```ts
[
  { label: '格式化文档', shortcut: '⇧⌥F', disabled: !supported, onClick: formatDocument },
  { label: '格式化选中内容', shortcut: '⌘K ⌘F', disabled: !supported || selectionEmpty, onClick: formatSelection },
]
```

Show `正在格式化…` in a small non-blocking overlay while busy. On failure show `无法格式化 <language name>：<reason>` and leave text unchanged. Restore editor focus after success or failure.

- [ ] **Step 5: Verify UI and build, then commit**

Run: `npm run test:formatters && npm run test:fe && npm run build:fe`

Expected: all tests PASS and build exits 0.

```bash
git add src/components/Editor.tsx tests/code-formatting-ui.test.mjs
git commit -m "feat: expose code formatting in the editor"
```

### Task 6: Native Edit menu and dynamic enablement

**Files:**
- Modify: `src-tauri/src/lib.rs`
- Modify: `src/components/Editor.tsx`
- Modify: `tests/code-formatting-ui.test.mjs`
- Create: `tests/code-formatting-menu.test.mjs`

**Interfaces:**
- Produces native events: `menu-format-document`, `menu-format-selection`.
- Produces Rust command: `set_format_menu_state(document_enabled: bool, selection_enabled: bool)`.
- Consumes Editor support/selection state.

- [ ] **Step 1: Write failing native menu tests**

Assert Rust creates `format-document` with `Alt+Shift+F`, creates `format-selection` without a native chord accelerator, emits both menu events, and registers `set_format_menu_state`. Assert Editor invokes that command whenever active language or selection emptiness changes.

- [ ] **Step 2: Run tests and verify RED**

Run: `node --test tests/code-formatting-menu.test.mjs tests/code-formatting-ui.test.mjs`

Expected: FAIL because native format items and state command are absent.

- [ ] **Step 3: Add menu items and state mutation**

Give the Edit submenu stable id `edit-menu` via `Submenu::with_id_and_items`. Add initially-disabled `MenuItem`s `format-document` and `format-selection` after replace/find items. In `set_format_menu_state`, retrieve `app.menu()`, then `edit-menu`, then each item with `Submenu::get`; match `MenuItemKind::MenuItem` and call `set_enabled`. Rebuilding the menu for shortcut changes remains safe because lookup happens on the current menu tree, not stored handles.

- [ ] **Step 4: Synchronize menu state from CodeMirror**

On editor creation, tab/language change, and every `selectionSet`, invoke `set_format_menu_state` with `documentEnabled = isFormatLanguage(language)` and `selectionEnabled = documentEnabled && !selection.main.empty`. On unmount or no active tab, send both false.

- [ ] **Step 5: Verify Rust, frontend tests, and commit**

Run:

```bash
node --test tests/code-formatting-menu.test.mjs tests/code-formatting-ui.test.mjs
source "$HOME/.cargo/env"
cargo test --manifest-path src-tauri/Cargo.toml
npm run build:fe
```

Expected: all commands exit 0.

```bash
git add src-tauri/src/lib.rs src/components/Editor.tsx tests/code-formatting-ui.test.mjs tests/code-formatting-menu.test.mjs
git commit -m "feat: add native formatting menu commands"
```

### Task 7: Full language matrix, offline bundle verification, and notices

**Files:**
- Create: `tests/formatters/language-matrix.test.ts`
- Create: `tests/formatter-bundle.test.mjs`
- Create: `THIRD_PARTY_NOTICES.md`
- Modify: `package.json`

**Interfaces:**
- Consumes all feature interfaces.
- Produces final regression matrix and distribution license record.

- [ ] **Step 1: Add the complete 14-language matrix and negative cases**

For each supported language, include one whole-document fixture and one selection fixture. Add negative cases for Ruby, C/C++, C#, Makefile, PowerShell, CMake, Fish, Less, and plaintext. Add syntax-error cases for JavaScript, Python, Java, PHP, and Kotlin that assert original text is unchanged.

- [ ] **Step 2: Add bundle assertions and notices**

`formatter-bundle.test.mjs` must verify `package.json` pins every formatter version, `tauri.conf.json` includes formatter resources, generated `dist/assets` contains a Worker chunk and `.wasm`, and prepared ktfmt manifest reports version `0.64` and the current architecture. `THIRD_PARTY_NOTICES.md` records project, pinned version, license, and source URL for Prettier, each plugin, Ruff, ktfmt, and the bundled Java runtime.

- [ ] **Step 3: Run the fresh full verification gate**

Run:

```bash
npm run prepare:ktfmt
npm run test:formatters
npm run test:fe
npm run build:fe
source "$HOME/.cargo/env"
cargo test --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
npm run build
node --test tests/formatter-bundle.test.mjs
```

Expected: every command exits 0; the DMG build contains the ktfmt JAR/runtime and Vite-emitted Ruff WASM; test output reports zero failures.

- [ ] **Step 4: Inspect the final diff against the approved scope**

Run: `git diff --check && git status --short && git diff --stat 063e6d2..HEAD`

Expected: no whitespace errors; only formatter feature, tests, dependency locks, notices, and the already-approved design/plan are in scope. Do not remove unrelated user changes or temporary files that predated this feature.

- [ ] **Step 5: Commit final matrix and distribution metadata**

```bash
git add package.json package-lock.json tests/formatters/language-matrix.test.ts tests/formatter-bundle.test.mjs THIRD_PARTY_NOTICES.md
git commit -m "test: cover built-in formatter language matrix"
```
