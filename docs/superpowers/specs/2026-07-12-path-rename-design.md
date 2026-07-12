# Tab and File Tree Rename Design

## Goal

Allow users to rename disk-backed files from a tab context menu and rename files or directories from the file-tree context menu, while keeping open tab paths synchronized.

## Interaction and Validation

- Both surfaces use a shared `RenamePathDialog` with the current name, parent directory, and an editable full name including extension.
- Untitled tabs without a disk path expose a disabled rename item.
- Empty names, `.` and `..`, and names containing `/` or `\` are rejected before filesystem work.
- Submitting the unchanged name closes the dialog without invoking the backend.
- Enter confirms; Escape, backdrop click, and Cancel dismiss.
- Backend errors, including an existing destination, remain visible without changing tabs or the file tree.

## Filesystem and Editor State

- A Tauri `rename_path(path, new_name)` command renames only within the current parent and returns the new absolute path.
- The command validates the target, name, parent, and destination before calling `fs::rename`; it never overwrites an existing destination.
- Renaming a file updates the exact open tab. Renaming a directory rewrites paths for every descendant tab using path-segment boundaries.
- Updated tabs preserve content, dirty/missing state, and cursor position while recalculating display name and language.
- The opened root tree reloads after a successful rename. Refresh failure is logged after the successful disk and tab state transition.

## Testing

- Pure TypeScript tests cover validation and file/directory path migration boundaries.
- Rust tests cover file rename, recursive directory relocation, invalid names, and destination conflicts.
- Source-level UI tests cover both menus, disabled untitled behavior, the shared dialog, disk-first ordering, tab synchronization, and tree refresh.
