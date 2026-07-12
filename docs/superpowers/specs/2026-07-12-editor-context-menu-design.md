# Editor Context Menu Design

## Goal

Add a custom context menu to the CodeMirror text area with four commands: Format, Cut, Copy, and Paste. The menu must reuse the application's existing context-menu styling and operate on the authoritative mounted `EditorView` state.

## User experience

Right-clicking inside the text area opens a Chinese context menu at the pointer position with these items:

1. `格式化`
2. a separator
3. `剪切`
4. `复制`
5. `粘贴`

The menu displays the standard macOS shortcut hints for these commands. It closes after an enabled command runs, on an outside click, on another context-menu request, or when Escape is pressed.

If the pointer is inside the current primary selection, opening the menu preserves that selection. If it is outside the selection, the editor moves the primary cursor to the nearest document position at the pointer before opening the menu. This makes Paste target the clicked position without destroying a selection the user intends to cut, copy, or format.

Cut, Copy, and Paste are disabled when the primary selection is empty. Format remains available for an empty selection so it can format the complete document, subject to the existing language-support and formatting-busy checks. A clipboard read failure leaves the document unchanged.

## Command behavior

### Format

The single `格式化` command has context-sensitive scope:

- With a non-empty primary selection, it formats that selection.
- With an empty primary selection, it formats the complete document.

The command reads document text, language, file path, selection, tab id, and a request generation from the mounted editor at activation time. Prettier- and Ruff-backed languages run through the embedded formatter Worker; Kotlin runs through the existing fixed Tauri command. Formatter output is converted to validated edits with the existing edit-planning layer.

All returned edits are applied in one CodeMirror transaction, so a successful formatting operation is reverted by one Undo. No-op output creates no transaction. After the asynchronous formatter returns, its result is discarded if the mounted tab changed, the document changed, or a newer formatting request superseded it. Failures leave the document untouched, are logged for diagnostics, and return focus to the editor.

### Cut and Copy

Copy writes the selected text to the system clipboard without changing the document. Cut first writes the selected text and only then deletes the selection in one CodeMirror transaction. If the clipboard write fails, Cut does not delete any text.

### Paste

Paste requires a non-empty primary selection. It reads plain text from the system clipboard and replaces that selection in one CodeMirror transaction, which becomes one Undo step. With an empty selection, the menu command is disabled and its handler performs no clipboard read or document change. A clipboard read failure leaves the document unchanged.

## Architecture

`Editor.tsx` owns the context-menu open state because it already owns the mounted `EditorView`. It attaches the context-menu event at the editor host boundary, resolves the click position through CodeMirror coordinates, and renders the shared `ContextMenu` component.

Pure helpers define menu command availability, format scope, clipboard edit plans, and stale-result checks. Keeping those decisions outside React makes them directly testable. The React wrapper remains responsible only for reading the current view, invoking clipboard or formatter adapters, applying validated transactions, restoring focus, and rendering menu state.

The formatter integration reuses the existing language registry, Worker client, Kotlin adapter, and edit planner. It does not introduce another language map, external formatter fallback, or project-local formatter execution.

## Error and concurrency handling

- Unsupported languages never start a formatter request.
- Only one active format request may mutate the mounted editor; a newer request invalidates an older result.
- Tab switches and document changes invalidate pending results.
- Clipboard failures never cause partial Cut or Paste operations.
- Formatter and clipboard failures keep the document unchanged and are logged without exposing internal stack traces in the menu.
- Menu state is cleared when the mounted tab changes or the editor is destroyed.

## Testing

Implementation follows test-driven development. Automated coverage will prove:

- the menu order, labels, shortcut hints, and separator;
- Format enablement for supported and unsupported languages;
- Cut, Copy, and Paste enablement for empty and non-empty selections;
- selection formatting versus whole-document formatting;
- right-click preservation inside a selection and cursor movement outside it;
- copy, cut, and paste edit behavior, including clipboard failure safety;
- one-transaction formatting application and no-op behavior;
- stale formatting results being discarded after tab or document changes;
- the existing frontend tests, formatter tests, and frontend production build still pass.

## Scope boundaries

This change adds only the editor text-area context menu and the command bridge needed to make its four items work. It does not add context menus to the file tree, change formatter language support, add configurable formatter settings, add format-on-save, or replace the native application Edit menu.

## Acceptance criteria

The feature is complete when right-clicking the editor text area reliably opens the custom menu; Format follows the selected scope rule; Cut, Copy, and Paste operate only on a non-empty current CodeMirror selection through the system clipboard; unsupported, disabled, or unsafe actions do not access the clipboard or modify the document; asynchronous formatting cannot overwrite newer editor state; and all focused and regression verification passes.
