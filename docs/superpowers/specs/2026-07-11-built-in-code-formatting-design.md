# Built-in Code Formatting Design

## Goal

Add fully built-in, offline code formatting to BinBot Editor on macOS. Users can format either the active document or the selected code without installing formatters, runtimes, Homebrew packages, or editor plugins.

## Supported languages

The first release supports exactly these 14 language identifiers:

- `json`
- `markdown`
- `yaml`
- `javascript`
- `css`
- `html`
- `python`
- `typescript`
- `shell`
- `dockerfile`
- `java`
- `scss`
- `php`
- `kotlin`

Makefile, PowerShell, CMake, C, C++, C#, and Ruby are explicitly out of scope for this release. Unsupported and plain-text tabs must never be routed to a guessed formatter.

`shell` covers POSIX sh and Bash. Zsh and Fish remain separately detected, unsupported languages because the embedded Shell formatter does not reliably parse their language-specific syntax. SCSS is detected as its own `scss` id instead of sharing the existing `css` id. Makefile is likewise detected as `makefile` instead of the current Shell fallback, so it stays disabled as required.

## Product behavior

Two commands are available while a supported tab is active:

1. **Format Document** formats the complete active document.
2. **Format Selection** formats the current non-empty selection.

Both commands are exposed in the native Edit menu and the editor context menu. Format Document uses `Shift+Option+F` on macOS. Format Selection uses the frontend chord `Command+K`, then `Command+F`; because native macOS menu accelerators do not represent key chords, the menu item emits the command without owning that accelerator.

Format Selection is disabled when the selection is empty. Both commands are disabled when no tab is active or the active language is unsupported.

A successful formatting operation is applied as one CodeMirror transaction so one Undo restores the previous text. A changed document becomes dirty through the existing editor update listener. A no-op result creates no transaction and no undo entry. Focus returns to the editor and cursor/selection positions are mapped through the applied changes.

Formatting is manual in this release. Format on save, configurable formatter choice, formatter style settings, and project-local formatter execution are out of scope.

## Architecture

### Formatting service

A frontend formatting service owns a `FormatterRegistry`. The registry maps the active tab's canonical language identifier to one formatter adapter. Callers use one interface:

```ts
interface FormatRequest {
  language: string;
  text: string;
  filePath?: string;
  range?: { from: number; to: number };
}

interface FormatResult {
  edits: Array<{ from: number; to: number; insert: string }>;
  effectiveRange?: { from: number; to: number };
}
```

Adapters return edits and do not mutate the editor or store. This keeps formatting behavior testable without mounting React or CodeMirror.

### Embedded engines

All engines and required runtimes are pinned application dependencies or signed resources inside the macOS app bundle:

| Languages | Embedded engine |
| --- | --- |
| JavaScript, TypeScript, JSON, CSS, SCSS, HTML, Markdown, YAML | Prettier core |
| Shell, Dockerfile | `prettier-plugin-sh` and its bundled WASM parser/printer |
| Java | `prettier-plugin-java` |
| PHP | `@prettier/plugin-php` |
| Python | `@astral-sh/ruff-wasm-web` |
| Kotlin | ktfmt plus its bundled runtime |

Prettier and Ruff run in a dedicated frontend Web Worker so formatting does not block editor interaction. Kotlin is the only sidecar-backed language because the available browser-only Kotlin formatter is not mature enough for product use. The application never searches `PATH`, invokes a project dependency, downloads an engine at runtime, or falls back to a system installation. The ktfmt sidecar uses a task-owned temporary file; temporary files are removed after each request, including failure paths.

### Command flow

1. The menu, context menu, or CodeMirror keymap emits a format command.
2. The editor reads the current document, language, file path, and selection directly from its mounted `EditorView`.
3. `FormatterRegistry` resolves the adapter. Unsupported languages return a typed unsupported-language result.
4. The adapter formats the document or requested range and returns text edits.
5. The editor validates edit bounds and applies all edits in one transaction.
6. Existing CodeMirror listeners update the Zustand store, dirty state, cursor state, and save behavior.

Only the command bridge is shared through React/store state. The authoritative document and selection remain in CodeMirror, avoiding stale content during rapid editing or tab switches.

## Selection formatting

Selection formatting always starts from the user's selected character range and expands only when needed for a safe formatter boundary.

- Prettier-based adapters use range formatting when the parser supports it.
- Adapters with native range support receive the corresponding offsets or lines.
- Adapters without reliable range support format the full document, compute text-diff hunks, and apply only complete formatting hunks that intersect the selected full-line interval. If a hunk crosses the interval boundary, the effective range expands to include the complete hunk.

This approach preserves parser context and avoids feeding incomplete fragments to whole-file formatters. The command may therefore adjust formatting immediately adjacent to the selection, but it must not apply unrelated, non-intersecting hunks elsewhere in the document.

An empty selection does not fall back to document formatting. It leaves the document unchanged and reports that a selection is required.

## Configuration behavior

The first release uses deterministic built-in defaults and does not read project formatter configuration. In particular, it does not load project-installed plugins, execute configuration files, or change output based on a project's dependency tree. Project configuration support is deferred until it can be added with an explicit trust and precedence model.

Formatter engine versions are pinned in the application lockfiles. Upgrades are intentional product changes and require fixture review because formatter output may change between versions.

## Error handling

Formatting is fail-safe:

- Parse errors, Worker failures, ktfmt failures, timeouts, invalid UTF-8, or malformed edit ranges leave the document untouched.
- Errors are converted to concise user-facing messages that name the language and reason without exposing internal stack traces.
- Worker errors, ktfmt stderr, and technical context are logged for diagnostics.
- Requests carry the active tab id and document version. Results are discarded if the user switched tabs or changed the document before the formatter completed.
- Only one formatting request per mounted editor runs at a time. Starting a new request invalidates the older result.

The UI shows a non-blocking busy state while formatting. Repeated activation of the same command during that state does not start duplicate work.

## macOS packaging and security

The ktfmt runtime lives under Tauri resources, is architecture-specific, and is included in code signing and notarization. Prettier, its plugins, and Ruff WASM are emitted by Vite into the signed frontend assets. The initial build targets the same macOS architecture as the existing release pipeline. Adding another macOS architecture later requires a matching signed ktfmt runtime.

The Rust command used to invoke ktfmt does not accept an executable path. Arguments are constructed by Rust, not concatenated into a shell command. Input size and execution time are bounded. Project files are never executed.

Third-party licenses for every embedded engine and runtime are recorded in the distribution notices.

## Testing

Automated coverage includes:

- Registry routing for all 14 supported languages and rejection of unsupported languages.
- Representative whole-document fixtures for every supported language.
- Selection formatting fixtures, including partial-line selections and hunks that cross selection boundaries.
- No-op formatting producing no edits.
- Parse, Worker, and ktfmt failures preserving original text.
- Stale-result rejection after document edits or tab switches.
- One-transaction application and single-step undo behavior in CodeMirror.
- Menu events, context-menu enablement, and both keyboard commands.
- Tauri resource lookup that cannot execute arbitrary paths.
- macOS packaging checks confirming the ktfmt runtime and Ruff WASM asset are present in the app bundle.

Verification for the completed implementation runs focused formatter tests, the full frontend test suite, the frontend production build, Rust tests/checks, and the macOS application build.

## Acceptance criteria

The feature is complete when all 14 supported languages can format a complete document and a non-empty selection while offline; no supported command depends on user-installed tools; formatting is a single undoable edit; failures never modify text; unsupported languages remain disabled; and the signed macOS bundle contains every required engine and runtime.
