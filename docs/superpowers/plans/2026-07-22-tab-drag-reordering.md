# Tab Drag Reordering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users reorder open tabs with mouse or trackpad dragging without activating the dragged tab, and persist the new order in the existing session.

**Architecture:** A pure `tabOrder` utility owns index-safe reordering and drop-side calculation. `editorStore` exposes the persistent reorder action, while `TabBar` uses native HTML5 drag events and transient visual state. `FocusSafeButton` gains an opt-in pointer-up activation mode so draggable tabs preserve macOS first-tap behavior without activating on drag start.

**Tech Stack:** React 18, TypeScript, Zustand, native HTML5 Drag and Drop, Node test runner, Tailwind CSS.

## Global Constraints

- Dragging changes only tab order and never activates an inactive tab.
- The close button is not a drag handle.
- Left-half drops insert before; right-half drops insert after.
- Existing session persistence stores the reordered sequence without a schema change.
- No drag-and-drop dependency is added.
- Touch, keyboard reordering, cross-window dragging, and multi-tab dragging remain out of scope.
- Do not commit or push automatically.

---

### Task 1: Pure tab ordering behavior

**Files:**
- Create: `src/utils/tabOrder.ts`
- Create: `tests/tab-order.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `TabDropPlacement = 'before' | 'after'`.
- Produces: `reorderTabItems<T extends { id: string }>(items, draggedId, targetId, placement): T[]`.
- Produces: `getTabDropPlacement(clientX, targetLeft, targetWidth): TabDropPlacement`.

- [ ] **Step 1: Write failing ordering and placement tests**

Cover backward-before, forward-after, forward-before index correction, self/unknown/equivalent no-ops, object identity, and midpoint placement in `tests/tab-order.test.ts`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --experimental-strip-types --test tests/tab-order.test.ts`

Expected: FAIL because `src/utils/tabOrder.ts` does not exist.

- [ ] **Step 3: Implement the minimal pure utility**

Create `src/utils/tabOrder.ts` with the exported type and functions. Remove the dragged item before calculating the final insertion index, and return the original array when the resulting id order is unchanged.

- [ ] **Step 4: Add the TypeScript test to the default frontend gate**

Append `tests/tab-order.test.ts` to the TypeScript portion of `test:fe` in `package.json`.

- [ ] **Step 5: Run the focused test and verify GREEN**

Run: `node --experimental-strip-types --test tests/tab-order.test.ts`

Expected: all tab-order tests PASS.

### Task 2: Persistent store reordering

**Files:**
- Modify: `src/store/editorStore.ts`
- Create: `tests/tab-drag-reordering.test.mjs`

**Interfaces:**
- Consumes: `reorderTabItems` and `TabDropPlacement` from Task 1.
- Produces: `EditorState.reorderTab(draggedId, targetId, placement): void`.

- [ ] **Step 1: Write a failing store wiring regression**

In `tests/tab-drag-reordering.test.mjs`, assert that `EditorState` exposes `reorderTab`, the action delegates to `reorderTabItems`, updates only `tabs`, skips unchanged arrays, and calls `saveSession(get())` after a real change.

- [ ] **Step 2: Run the source regression and verify RED**

Run: `node --test tests/tab-drag-reordering.test.mjs`

Expected: FAIL because the store has no reorder action.

- [ ] **Step 3: Implement the store action**

Import the utility and placement type, add the interface signature, and implement an action that reads the current array, computes the reordered array, returns on reference equality, sets `{ tabs }`, then persists the current state. Do not write `activeTabId`.

- [ ] **Step 4: Run the source regression and verify the store assertions pass**

Run: `node --test tests/tab-drag-reordering.test.mjs`

Expected: store assertions PASS while later TabBar assertions may still fail.

### Task 3: Drag-compatible focus-safe activation

**Files:**
- Modify: `src/components/ui/FocusSafeButton.tsx`
- Modify: `tests/tab-drag-reordering.test.mjs`

**Interfaces:**
- Produces: optional `activationMode?: 'pointerdown' | 'pointerup'` in `FocusSafeButtonProps`, defaulting to `pointerdown`.
- Pointer-up mode preserves keyboard `click` activation and invokes the action on a primary pointer release, while leaving pointer down uncancelled so native dragging can start.

- [ ] **Step 1: Add failing focus-safe activation assertions**

Assert that `FocusSafeButton` declares the two activation modes, keeps pointer-down as the default, bypasses pointer-down action/cancellation in pointer-up mode, handles primary `onPointerUp`, and retains `event.detail === 0` keyboard click behavior.

- [ ] **Step 2: Run the regression and verify RED**

Run: `node --test tests/tab-drag-reordering.test.mjs`

Expected: FAIL because `activationMode` is absent.

- [ ] **Step 3: Implement pointer-up activation mode**

Extend `FocusSafeButton` without changing the default path used by existing controls. In pointer-up mode, allow native pointer down, activate once on primary pointer up, and keep the existing keyboard click branch. Pass through caller `onPointerUp` before evaluating activation and respect `defaultPrevented`.

- [ ] **Step 4: Run focused and focus-policy tests**

Run: `node --test tests/tab-drag-reordering.test.mjs tests/focus-policy-audit.test.mjs tests/file-tree-focus-retention.test.mjs`

Expected: focus-safe assertions PASS; only unimplemented TabBar drag assertions may remain failing in the focused file.

### Task 4: TabBar native drag interaction and feedback

**Files:**
- Modify: `src/components/TabBar.tsx`
- Modify: `tests/tab-drag-reordering.test.mjs`

**Interfaces:**
- Consumes: `reorderTab`, `getTabDropPlacement`, and `activationMode="pointerup"`.
- Keeps transient state `{ tabId: string; placement: TabDropPlacement } | null` for the current drop edge.

- [ ] **Step 1: Add failing TabBar drag assertions**

Assert native `draggable`, `onDragStart`, `onDragOver`, `onDragLeave`, `onDrop`, and `onDragEnd` wiring; `effectAllowed/dropEffect = 'move'`; midpoint placement; the brand-colored edge indicator; `reorderTab` on drop; `activationMode="pointerup"`; and no `setActiveTab` call inside the drop handler.

- [ ] **Step 2: Run the focused regression and verify RED**

Run: `node --test tests/tab-drag-reordering.test.mjs`

Expected: FAIL because TabBar has no drag interaction.

- [ ] **Step 3: Implement native drag state and handlers**

Make only the navigation button draggable. Record the internal dragged id, accept drag-over only while that id is active, compute the drop side from the target wrapper rectangle, invoke `reorderTab` on a valid drop, and clear state on leave/drop/end. Validate current ids through the store action.

- [ ] **Step 4: Render insertion feedback without changing tab sizing**

Add an absolutely positioned `bg-brand` line on the selected left or right edge. Keep the active underline, close control, tab widths, horizontal overflow, ARIA roles, arrow-key activation, and context menu unchanged.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run: `node --experimental-strip-types --test tests/tab-order.test.ts && node --test tests/tab-drag-reordering.test.mjs tests/file-tree-focus-retention.test.mjs`

Expected: all focused tests PASS.

### Task 5: Full verification and handoff

**Files:**
- Verify all changed files from Tasks 1-4.

**Interfaces:**
- No new interface; this task proves integration readiness.

- [ ] **Step 1: Run the complete frontend test suite**

Run: `npm run test:fe`

Expected: all tests PASS with no failures.

- [ ] **Step 2: Run the production frontend build**

Run: `npm run build:fe`

Expected: TypeScript and Vite build exit 0. Existing informational bundle-size warnings are acceptable.

- [ ] **Step 3: Check the patch for whitespace and scope**

Run: `git diff --check && git status --short`

Expected: no whitespace errors; only the approved design, plan, implementation, and regression files are changed.

- [ ] **Step 4: Report implementation and verification without committing**

Summarize the interaction behavior, list verification results, and leave all changes uncommitted for user review.
