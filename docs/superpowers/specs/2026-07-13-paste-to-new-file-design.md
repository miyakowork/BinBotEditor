# Paste Text to New File Design

## Goal

Allow a user to press `Cmd+V` on a non-editable area of the app, detect high-confidence Java, JavaScript, JSON, or Markdown clipboard text, choose a save location, and open the saved file in a new editor tab.

Normal paste behavior inside editors and other editable controls must remain unchanged. Unrecognized or ambiguous text must not be intercepted.

## Interaction Contract

1. Listen for the browser `paste` event at the app level.
2. Ignore the event when its target is an editable surface, including `input`, `textarea`, `select`, contenteditable elements, and CodeMirror editor content.
3. Read `text/plain` from the event clipboard data and run high-confidence language detection.
4. If detection returns no result, do not prevent the event and do not show a message.
5. If detection succeeds, prevent the default paste action and open the native save dialog with a suggested filename:
   - Java: `untitled.java`
   - JavaScript: `untitled.js`
   - JSON: `untitled.json`
   - Markdown: `untitled.md`
6. If the user cancels, create nothing.
7. If the user selects a path, save the original clipboard text to that path and open it as the active tab.
8. If the saved path belongs to the currently opened folder, refresh the file tree.

Only `Cmd+V` on macOS is in scope for this release. The implementation is driven by the paste event rather than a keydown handler, so the clipboard contents are available without a separate clipboard permission request.

## Architecture

### Clipboard text detector

Add a focused utility that accepts a string and returns a supported language descriptor or `null`. It must be deterministic, synchronous, side-effect free, and independently testable.

Detection is conservative and ordered:

1. Reject empty and whitespace-only text.
2. Detect JSON with strict `JSON.parse`, accepting JSON objects and arrays. JSON scalar values are treated as ambiguous text and rejected.
3. Score Java and JavaScript using language-specific structural signals. Strong signals include Java class/interface/enum/record declarations with Java modifiers or package/import syntax, and JavaScript declarations, arrow functions, CommonJS, or ECMAScript import/export syntax. Weak generic punctuation does not qualify.
4. Detect Markdown using structural markers such as headings, fenced code blocks, links, blockquotes, tables, and list sequences. A single ordinary sentence or isolated punctuation does not qualify.
5. If no candidate reaches its confidence threshold, or Java and JavaScript scores remain tied or conflicting, return `null`.

The detector returns both the editor language id and default extension so App does not duplicate that mapping.

### Editable-target guard

Add a small pure helper that determines whether a paste target belongs to an editable surface. It checks the target and its ancestors for native form fields, contenteditable, and CodeMirror's editable content element. This keeps global behavior from stealing paste operations inside the editor, search, settings, dialogs, and future editable controls.

### App integration

Install one `window` paste listener from `App` in an effect and remove it during cleanup. The handler uses `event.clipboardData.getData('text/plain')`, applies the editable-target guard, then runs detection.

After a successful detection it calls the existing native save picker, writes through the existing file-save function, opens the selected path, and adds the returned file data as a tab. File-tree refresh reuses the existing open-folder state and directory listing flow.

The async save flow must be guarded against overlapping handled paste events so repeated paste gestures cannot open multiple save dialogs concurrently.

## Error and Cancellation Behavior

- Missing plain text, unsupported text, or ambiguous text: leave the event untouched.
- Save dialog cancellation: no file or tab is created.
- Save failure: log the error using the app's existing error-reporting convention and do not add a tab.
- Open-after-save failure: log the error; the file remains saved on disk, but no invalid tab is added.
- File-tree refresh failure after a successful save/open: keep the new tab and log the refresh failure.

## Testing

Use test-driven development for the production changes.

Unit tests cover:

- representative Java, JavaScript, JSON, and Markdown inputs;
- JSON scalar rejection;
- ordinary prose, empty text, and ambiguous code rejection;
- conservative Java versus JavaScript differentiation;
- editable native elements, contenteditable descendants, and CodeMirror targets;
- non-editable app targets.

An App wiring regression test verifies that the global paste handler uses clipboard event text, skips editable targets, opens the save picker only after successful detection, saves the original text, opens the resulting file, adds a tab, and cleans up the listener.

Verification consists of the focused new tests, the complete frontend test suite, and the frontend production build.

## Out of Scope

- Detecting languages other than Java, JavaScript, JSON, and Markdown.
- Treating unrecognized text as Markdown or plaintext.
- Intercepting paste inside any editable surface.
- Automatically choosing a disk path without user confirmation.
- Creating an unsaved tab before the save dialog completes.
- Adding a visual notification or settings toggle.
