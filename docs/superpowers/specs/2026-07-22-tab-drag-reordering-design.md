# Tab Drag Reordering Design

## Goal

Allow users to reorder open editor tabs by dragging them horizontally. Dragging changes only the tab order: it must not activate an inactive tab, close a tab, or alter file contents and dirty state.

The reordered sequence must use the existing session persistence so it is restored after the app restarts.

## Interaction Contract

1. The main tab navigation area is draggable; the close button is not a drag handle.
2. Dragging an inactive tab does not activate it. A normal click continues to activate a tab.
3. While a tab is over another tab, the pointer position selects the insertion side:
   - the target's left half inserts before the target;
   - the target's right half inserts after the target.
4. The selected insertion edge displays a brand-colored drop indicator.
5. Dropping updates the tab order immediately and clears all drag feedback.
6. Dropping on the dragged tab, outside a valid target, or at an equivalent position leaves the order unchanged.
7. Existing horizontal scrolling, tab keyboard navigation, close controls, context menus, missing-file state, and dirty indicators continue to work.

Mouse and trackpad dragging in the desktop Tauri app are in scope. Touch gestures and keyboard-based reordering are out of scope.

## Architecture

### Pure ordering utility

Add a side-effect-free utility that accepts the current tab array, dragged tab id, target tab id, and `before` or `after` placement. It returns the original array for invalid or no-op moves and a reordered array for valid moves.

The utility computes the insertion position after removing the dragged item. This avoids forward-move off-by-one errors and keeps the behavior independently testable.

### Store action and persistence

Add a `reorderTab` action to `editorStore`. The action delegates to the ordering utility, updates only `tabs`, and then calls the existing `saveSession` path.

`activeTabId` remains unchanged. Because `saveSession` already persists tabs in array order and records the active tab by its current index, no session schema or migration is required.

### TabBar drag interaction

Use the browser's native HTML5 drag events, which fit the existing desktop WebView and require no new dependency.

`TabBar` keeps transient drag state for the dragged id and current target edge. The tab navigation control starts the drag, target wrappers handle `dragover` and `drop`, and `dragend` clears the transient state. The close button remains outside the draggable control.

The drag start writes a plain-text tab id to `dataTransfer` and sets the allowed effect to `move`. Drag-over handling prevents the default only for an internal tab drag and determines `before` or `after` from the target rectangle midpoint. External file or text drags are ignored.

Existing `FocusSafeNavigationItem` click and keyboard behavior remains the activation authority. Reordering does not call `setActiveTab`, so editor focus ownership does not change during a drag.

Because the shared focus-safe button normally activates on pointer down, it needs an opt-in pointer-up activation mode for draggable tabs. The default remains pointer-down activation for every existing control. Tab navigation opts into pointer-up activation so a completed click still switches files on the first interaction, while native drag start can occur without switching an inactive tab. Keyboard-generated clicks remain supported.

## Error and Edge Behavior

- Missing dragged or target id: do nothing.
- Dragged id equals target id: do nothing and show no insertion edge.
- Equivalent adjacent placement: keep the same array reference and avoid persistence churn.
- Drag cancellation or leaving the tab strip: clear the drop indicator without changing order.
- Closing or otherwise changing tabs during a drag: validate ids against current store state at drop time and safely do nothing if either id no longer exists.

## Testing

Use test-driven development for production changes.

Unit tests cover:

- moving a tab backward before a target;
- moving a tab forward after a target;
- correct forward insertion after removing the source tab;
- self-drop, unknown ids, and equivalent-position no-ops;
- preservation of tab object identity and all non-order data.

A source-level UI regression test verifies that `TabBar` wires native drag start, drag over, drop, and drag end; derives the insertion side from the target midpoint; renders the drop indicator; calls the store reorder action; and does not activate a tab from the drop path.

Verification consists of the focused new tests, the complete frontend test suite, `npm run build:fe`, and `git diff --check`.

## Out of Scope

- Dragging tabs between windows or editor groups.
- Reordering multiple selected tabs.
- Touch-only drag gestures.
- Keyboard commands for moving tabs.
- Adding a drag-and-drop dependency.
- Changing tab sizing, scrolling, close confirmation, or context-menu actions.
