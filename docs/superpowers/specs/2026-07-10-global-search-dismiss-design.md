# Global Search Dismiss Interaction

## Goal

Make the global search dialog dismissible through either the `Escape` key or a click on its backdrop.

## Behavior

- Pressing `Escape` while global search is open closes the dialog.
- Clicking the backdrop outside the dialog closes it.
- Clicking anywhere inside the dialog does not close it.
- Both close paths use the existing `closeGlobalSearch()` action, so the current search query and results are cleared consistently.

## Implementation

Keep the existing window-level `keydown` listener for `Escape`. Attach the backdrop click handler directly to the dedicated backdrop element instead of relying on the root container's `event.target === event.currentTarget` check. The dialog remains a separate, higher stacking-layer sibling, so its interactions do not trigger backdrop dismissal.

## Verification

Add focused checks for backdrop dismissal, `Escape` dismissal, and non-dismissal from dialog content clicks. Run the frontend type-check and production build as the regression check.
