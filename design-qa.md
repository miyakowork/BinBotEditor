**Source visual truth**

- `/Users/wuwenbin/.codex/generated_images/019f6f4c-49f9-7c53-a815-b1b25c9f539f/exec-1d406cac-37f8-498c-9da2-9727aed55ba4.png`

**Implementation evidence**

- `/private/tmp/binbot-cmd-f-final.png`
- Viewport: 1440 × 1024
- State: light theme, an unsaved two-line document, `Cmd+F` open, query `user`, first of two matches active, replacement controls collapsed.
- Primary interactions tested: open with `Cmd+F`, automatic query focus, input update, next match, case-sensitive toggle, replacement expansion, replacement input, and close affordance.
- Console checked: no search-panel error. Plain-browser preview reports expected missing Tauri bridge errors that are unrelated to this component.

**Full-view comparison evidence**

The selected reference and final implementation were opened together for direct comparison. Both use a floating panel in the editor's upper-right corner without moving the code viewport. The implementation preserves the app's existing compact shell while matching the reference hierarchy: primary query row, match count, previous/next controls, close action, secondary match options, and collapsed replacement row.

**Focused region comparison evidence**

The upper-right search panel and the two highlighted matches were compared at full image resolution. A separate crop was unnecessary because the controls and code highlights were legible at the 1440 × 1024 capture.

**Findings**

- No actionable P0, P1, or P2 differences remain.
- P3: The implementation's secondary controls are slightly denser than the generated reference. This is acceptable because it matches BinBot Editor's existing toolbar and status-bar density while preserving every action and label.

**Comparison history**

1. Initial implementation:
   - P1: the panel inherited CodeMirror's `left: 0` and appeared in the upper-left. Fixed by explicitly setting `left: auto` while retaining `right: 12px`.
   - P1: the search input mounted after CodeMirror's focus pass, leaving focus in the editor. Fixed by focusing and selecting the query input from its React mount effect.
2. First corrected capture:
   - P2: the 560px panel was visibly narrower than the selected reference. Fixed by increasing the desktop width to 640px with the existing responsive maximum.
   - P2: matches retained CodeMirror's amber treatment. Fixed by applying brand-violet inactive and active match tokens.
   - P2: synchronous React root cleanup emitted a warning during panel destruction. Fixed by deferring root unmount to a microtask.
3. Final capture:
   - Right anchoring, focus, 640px width, brand-violet highlights, interaction hierarchy, and collapsed replacement state match the selected direction. No actionable P0/P1/P2 findings remain.

**Implementation Checklist**

- [x] Preserve native CodeMirror search state and commands.
- [x] Match selected floating upper-right hierarchy.
- [x] Support keyboard and pointer interaction with accessible names.
- [x] Keep replacement controls collapsed by default.
- [x] Apply light/dark theme styling and brand-violet match states.
- [x] Verify production build and focused automated tests.

**Follow-up Polish**

- Consider a small open/close motion in a later animation-only pass; it is not required for the current interaction or fidelity target.

final result: passed
