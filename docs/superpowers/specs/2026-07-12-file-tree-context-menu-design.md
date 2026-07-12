# File Tree Context Menu Design

## Goal

Add a context menu to every file-tree node so users can reveal files or directories in the platform file manager and permanently delete files or directory trees after an explicit confirmation.

## Interaction

- Right-clicking a file or directory opens the shared `ContextMenu` at the pointer position without opening or expanding the node.
- The menu contains `在文件管理器中显示`, a separator, and either `删除文件…` or `删除文件夹…`.
- The delete item uses danger styling.
- A custom modal names the target and displays its full path. Directory copy states that all contents will be recursively deleted.
- If any dirty open tab is the target or lies below the target directory, the modal warns that unsaved changes will be lost.
- Escape, backdrop click, and `取消` close the modal without changing disk or editor state.

## Deletion and State Synchronization

- A new Tauri command `delete_path(path)` validates that the target exists, removes a file with `remove_file`, and removes a directory with `remove_dir_all`.
- The root folder currently shown by the file tree is not rendered as a node and therefore cannot be deleted from this menu.
- Frontend deletion calls the command first. Only after success does it close every affected tab and reload the root folder tree.
- Path containment uses path-segment boundaries so deleting `/work/foo` does not close `/work/foobar/a.ts`.
- If deletion fails, the dialog remains open, shows the error, and does not close tabs or refresh the tree.

## Testing

- Frontend regression tests cover menu wiring, danger styling, confirmation copy, dirty-tab detection, boundary-safe affected-tab selection, and success/failure sequencing.
- Rust unit tests cover deleting a file, recursively deleting a directory, and rejecting a missing path.
- Run the full frontend suite, Rust command tests, TypeScript/Vite build, and `git diff --check`.
