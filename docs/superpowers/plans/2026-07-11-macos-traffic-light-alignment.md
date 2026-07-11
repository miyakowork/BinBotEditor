# macOS Traffic Light Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vertically align the three native macOS traffic-light buttons with the icons in the 44px React toolbar.

**Architecture:** Keep the React toolbar as the layout source of truth and configure the native traffic-light inset when Tauri creates the main overlay window. Use logical coordinates so Tauri handles display scaling.

**Tech Stack:** Tauri 2, Rust, React 18, Tailwind CSS, Node test runner

## Global Constraints

- Keep the toolbar height at `44px` (`h-11`).
- Keep the existing toolbar icons and horizontal layout unchanged.
- Apply the position only to the macOS overlay main window.
- Preserve all unrelated uncommitted workspace changes.

---

### Task 1: Align Native Window Controls

**Files:**
- Create: `tests/macos-traffic-light-alignment.test.mjs`
- Modify: `src-tauri/src/lib.rs`
- Verify: `src/components/Toolbar.tsx`

**Interfaces:**
- Consumes: `WebviewWindowBuilder::traffic_light_position` and the toolbar's `h-11 items-center` contract.
- Produces: a main window whose traffic-light center is at logical `y = 22px`.

- [ ] **Step 1: Write the failing regression test**

Read `Toolbar.tsx` and `lib.rs`, then assert that the toolbar remains `h-11 items-center`, the Rust source defines a `22.0` center coordinate, and the main window builder passes that coordinate to `traffic_light_position`.

- [ ] **Step 2: Run the test and verify RED**

Run: `node --test tests/macos-traffic-light-alignment.test.mjs`

Expected: FAIL because `src-tauri/src/lib.rs` does not configure `traffic_light_position`.

- [ ] **Step 3: Add the minimal native-window configuration**

Define macOS-only constants for the standard horizontal inset and toolbar center, then add:

```rust
.traffic_light_position(tauri::LogicalPosition::new(
    MACOS_TRAFFIC_LIGHT_X,
    MACOS_TOOLBAR_CENTER_Y,
))
```

immediately after `title_bar_style(TitleBarStyle::Overlay)`.

- [ ] **Step 4: Verify GREEN and regression safety**

Run:

```text
node --test tests/macos-traffic-light-alignment.test.mjs
npm run test:fe
npm run build:fe
cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: all commands pass.

- [ ] **Step 5: Perform visual verification**

Launch the existing development app, capture the top toolbar, and confirm the traffic-light centers match the toolbar icon centers without horizontal regression.
