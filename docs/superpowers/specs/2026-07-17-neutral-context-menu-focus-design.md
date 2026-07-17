# Neutral Context Menu Focus Design

## Problem

Opening an app-owned context menu immediately focuses its first enabled action. On macOS this renders a prominent blue focus ring even though the menu was opened with the pointer, making the action look preselected.

## Behavior

- A newly opened context menu focuses the menu container, not its first action.
- The container is programmatically focusable and does not render a focus outline.
- Pressing Tab from the container moves focus to the first enabled menu action through the existing temporary-focus trap.
- Escape closes the menu, pointer actions remain unchanged, and closing restores the previous focus owner.
- Disabled items are never selected as the initial keyboard action.

## Implementation Boundary

Change only the shared `ContextMenu` initial-focus target and its container semantics. All editor, tab, and file-tree context menus inherit the behavior. Keep `useTemporaryFocus`, `FocusSafeMenuItem`, positioning, dismissal, and action dispatch unchanged.

## Verification

- Add a regression assertion that the shared context menu passes its container as `initialFocusRef` and exposes `tabIndex={-1}` with no outline.
- Confirm existing focus-safety tests still cover Escape, focus restoration, semantic menu items, and temporary focus trapping.
- Run the frontend test suite and production frontend build.
