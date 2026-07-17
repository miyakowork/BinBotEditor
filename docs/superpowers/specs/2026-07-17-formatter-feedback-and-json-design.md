# Formatter Feedback and JSON Formatting Design

## Goal

Make formatting visibly reliable from every editor entry point. JSON formatting must produce a conventional multiline document, the advertised `⌥⇧F` shortcut must execute the same command as the menu, and formatter progress or failure must never be silent.

## Confirmed Scope

Keep the existing built-in formatter language matrix unchanged:

- Prettier: JavaScript, TypeScript, JSON, CSS, SCSS, HTML, Markdown, YAML, Shell, Dockerfile, Java, PHP.
- Ruff: Python.
- ktfmt: Kotlin.

Do not add SQL, XML, C/C++, Rust, Go, Ruby, Swift, TOML, Zsh, Fish, or other new formatter engines in this fix.

## Formatting Behavior

All entry points call the existing `formatSource` service and apply its guarded CodeMirror edits. The request gains the current editor indentation width so built-in formatters can follow the user's setting.

JSON uses the embedded Prettier JSON parser with two explicit options:

- `tabWidth` is the editor's configured tab size.
- `printWidth` is forced low enough to expand objects and arrays into multiline pretty JSON.

This avoids a second JSON parser and preserves the current worker, stale-result checks, and edit-planning pipeline. Non-JSON languages retain their existing formatter defaults except for using the configured tab width where the engine supports it.

## Entry Points

- JSON toolbar “格式化” formats the whole document.
- Right-click “格式化” formats the selection when one exists, otherwise the whole document.
- `⌥⇧F` invokes the same right-click formatting command and prevents the browser/editor default only when the command is handled.
- For an unsupported language, the menu label states that the current language is not supported. Invoking the shortcut shows the same visible unsupported message rather than doing nothing.

## Visible State and Error Handling

`Editor` owns one transient formatter status independent of the JSON toolbar:

- Progress: “正在格式化…” appears immediately and remains until the request settles.
- Success: “格式化完成”.
- No changes: “内容已是规范格式”.
- Unsupported: “当前语言暂不支持格式化”.
- Parse/engine/timeout failures use distinct, safe Chinese messages.

The status is rendered near the editor toolbars for every language with `role="status"` and `aria-live="polite"`. Success and error states clear automatically after the existing short notification interval; progress never expires before the request resolves. While formatting, the JSON toolbar button and context-menu command are disabled and visibly indicate processing.

Errors continue to be logged for diagnostics, but the UI must not reduce every failure to “内容不是有效 JSON”.

## Concurrency and Focus

Retain the existing request ID, tab ID, document snapshot, and current-view validation before applying edits. A tab switch, document mutation, or newer formatting request makes an older result stale. Formatting restores editor focus through the existing focus-policy path and does not add a new focus owner.

## Verification

Add regression coverage for:

- JSON output expands a short object and array across multiple lines using the requested tab width;
- JavaScript and other existing formatter behavior remains functional;
- `⌥⇧F` is wired to the same formatting command;
- progress, success, no-change, unsupported, parse, timeout, and engine messages are visible;
- unsupported languages remain outside the formatter registry;
- stale results and focus restoration remain unchanged.

Run focused formatter and editor-menu tests, the full formatter suite, frontend suite, focus-policy audit, and production frontend build.
