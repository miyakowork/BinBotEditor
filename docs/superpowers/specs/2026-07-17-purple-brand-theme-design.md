# BinBotEditor Purple Brand Theme Design

## Goal

Align BinBotEditor's interactive brand accents with the official website while preserving semantic colors. The official website is the source of truth for the primary brand violet: `#7047E8`, with `#6038D9` as the stronger hover/pressed shade.

## Visual Direction

Use a restrained violet accent across the existing neutral light and dark editor surfaces. Violet communicates selection, focus, active state, and primary action. It must not become a decorative gradient or reduce the desktop editor's compact, utilitarian character.

The palette has four roles:

- Primary brand: `#7047E8`.
- Strong interaction: `#6038D9` for hover or pressed primary actions.
- Light selection surface: a low-contrast violet tint equivalent to Tailwind `violet-50` or `violet-100`.
- Dark selection surface: translucent violet over the existing near-black surfaces, keeping text contrast intact.

## Included Surfaces

Replace blue, sky, or indigo colors only when they express product interaction or brand state. This includes, but is not limited to:

- active tab underline and unsaved-file dot;
- selected file-tree row and active folder controls;
- CodeMirror active line and active line gutter;
- primary buttons, toggles, sliders, selected options, focus borders, and focus rings;
- context-menu hover state and global-search active states;
- settings navigation and active controls;
- Markdown toolbar background, badge, buttons, pressed states, and focus rings;
- dialog primary actions and selected language rows;
- welcome-screen brand emphasis and interactive focus states.

## Excluded Semantic Colors

Do not mechanically replace every blue-like color. Preserve colors that communicate content type or meaning:

- syntax highlighting and Markdown link/bullet styling;
- file-type icons whose color distinguishes a language or format;
- warning, destructive, success, and informational semantic colors;
- the official website's cyan secondary accent where it represents a distinct status rather than a primary interaction.

## Editor Active Line

Add an explicit CodeMirror theme rule instead of depending on the library default. The cursor line and gutter use subtle violet-tinted backgrounds in both themes. The tint must remain visible without overpowering syntax colors, selection ranges, or search matches.

## Implementation Boundary

Prefer shared theme tokens for exact official-site values and update existing Tailwind utilities only on interaction surfaces. Keep component structure and behavior unchanged. This change is visual only and must not alter focus ownership, pointer handling, editor transactions, or persistence.

## Verification

Add source-level regression coverage for:

- the official `#7047E8` brand token and `#6038D9` interaction shade;
- violet active-tab and dirty-dot styling;
- violet file-tree selection styling;
- explicit light and dark CodeMirror active-line styling;
- representative shared controls and Markdown toolbar states;
- absence of the old blue/sky interaction palette on the migrated surfaces.

Run the focused theme tests, the full frontend test suite, the focus-policy audit, the production frontend build, and `git diff --check`.
