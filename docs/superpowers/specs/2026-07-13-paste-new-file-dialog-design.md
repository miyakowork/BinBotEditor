# Paste New File Dialog Design

## Goal

Replace the native macOS save panel used by paste-to-file with the same in-app dialog used by the toolbar's New File action.

When supported clipboard text is pasted on a non-editable app surface, the dialog must start with the detected language selected while still allowing the user to edit the base filename, language, and target directory.

## Root Cause

The paste handler directly calls `pickFileToSave`, while normal file creation opens `NewFileDialog`. These separate entry points produce inconsistent UI and behavior even though both operations create a file.

## Interaction Contract

1. A supported non-editable paste opens `NewFileDialog`; it must not open the operating system save panel.
2. The dialog starts with base name `untitled` and the detected Java, JavaScript, JSON, or Markdown language.
3. The user may change the base name, language, and directory before confirming.
4. Confirmation creates the file with the original clipboard text at the final name and directory, then opens it as the active tab.
5. Cancellation clears the pending clipboard text and creates no file or tab.
6. Unsupported paste and paste inside editable surfaces keep their existing behavior.
7. The toolbar New File action continues to open the same dialog with its existing `untitled` and Markdown defaults and creates an empty file.

## Component Changes

### NewFileDialog

Add optional `initialBaseName` and `initialLanguage` props. Their defaults remain `untitled` and `markdown`, preserving all existing callers. Initialize component state from these props when the dialog mounts. The language dropdown remains enabled.

The dialog continues to own filename editing, extension derivation, language selection, directory selection, focus management, and confirmation keyboard behavior.

### App pending creation state

Replace the paste handler's native-save async flow with pending creation state containing the original clipboard text and detected language. A recognized paste prevents the default event, resolves the same default directory used by New File, stores the pending payload, and opens `NewFileDialog`.

Normal toolbar creation explicitly clears pending paste state before opening the dialog. This prevents stale clipboard content from leaking into a later ordinary New File operation.

The existing confirmation handler selects its initial content from pending paste state:

- paste creation: original clipboard text;
- normal creation: empty string.

It uses that content for disk creation and for the in-memory fallback tab. It clears pending state when confirmation starts. Cancellation also closes the dialog and clears pending state.

The current overlap guard is retained only for the short asynchronous default-directory preparation needed before the dialog opens, preventing repeated paste events from opening competing creation flows.

## Error Behavior

- Directory preparation failure follows the existing New File fallback and allows an in-memory tab.
- Disk creation failure opens an unsaved in-memory tab containing the original clipboard text for a paste operation, so the user's data is not lost.
- File-tree refresh failure does not discard the created file or open tab.
- Cancellation performs no disk or tab mutation.

## Testing

Use test-driven development.

Regression coverage must verify:

- `NewFileDialog` accepts initial base name and language while preserving its old defaults;
- the paste handler no longer calls `pickFileToSave`;
- recognized paste stores the original content and detected language, then opens `NewFileDialog`;
- the dialog receives the detected language and `untitled` base name;
- confirmation writes the original clipboard content and opens the created file;
- cancellation and ordinary New File clear pending paste state;
- disk creation failure preserves pasted content in the fallback tab;
- existing editable-target and language-detection tests remain green.

Verification consists of focused paste/new-file tests, the complete frontend test suite, formatter regression tests, and the frontend production build.

## Out of Scope

- Changing the visual layout of `NewFileDialog`.
- Locking the detected language.
- Adding new detected languages.
- Changing Save As behavior for an already-open tab.
- Adding new notifications or settings.
