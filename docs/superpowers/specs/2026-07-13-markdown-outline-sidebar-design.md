# Markdown Outline Sidebar Design

## Goal

Show a live heading outline in the left sidebar for the active Markdown document while allowing the user to persistently switch the Markdown sidebar back to the file tree.

## Mode Rules

- Markdown tabs default to Outline unless the user has explicitly chosen the file tree.
- The Markdown preference is stored in `localStorage` and remains in effect across tab switches and restarts.
- Non-Markdown tabs always show the file tree without changing the saved Markdown preference.
- Markdown Outline can appear without an opened folder. Choosing files without a folder shows an empty file-tree state.
- Existing sidebar visibility remains authoritative; an explicitly hidden sidebar is not forced open.

## Outline Parsing and Interaction

- A pure parser returns heading text, level, and one-based line number.
- It supports ATX levels 1-6 and Setext levels 1-2, removes optional ATX closing markers, and ignores fenced code blocks using backtick or tilde fences.
- The Outline updates from the active tab content, including unsaved Markdown tabs.
- Headings are indented by level. Clicking a heading sets the existing `pendingGoToLine` state, which scrolls and focuses CodeMirror.
- Empty documents or documents without headings display `当前文档没有标题`.

## Components

- `src/utils/markdownOutline.ts`: pure, fence-aware parser.
- `src/components/SidebarModeToggle.tsx`: shared files/outline controls.
- `src/components/MarkdownOutline.tsx`: outline rendering and jump actions.
- `src/components/FileTree.tsx`: adds the toggle and a no-folder empty state.
- `src/App.tsx`: owns persisted Markdown mode and chooses the effective sidebar.

## Verification

- Unit tests cover ATX, Setext, closing markers, fences, and line numbers.
- UI source tests cover default/persisted mode, non-Markdown fallback, no-folder visibility, empty states, live active-tab content, and line jumps.
- Run the full frontend suites, formatter suites, production build, and diff checks.
