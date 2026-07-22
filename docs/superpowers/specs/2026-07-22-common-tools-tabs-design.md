# Common Tools Tabs Design

## Goal

Add a Common Tools entry beside the existing sidebar and open-folder controls. Each activation opens a new, independent tool tab in the main tab strip. Tool tabs host timestamp conversion, date-time formatting, and safe local cURL parsing without behaving like files.

The number of open tool tabs is configurable. The default limit is five. Reaching the limit never closes an existing tab automatically; the user chooses whether to cancel, exceed the limit once, or open Settings and raise the configured maximum.

## Interaction Contract

### Opening and identifying tool tabs

1. Add a toolbox icon immediately after the open-folder control in the left toolbar.
2. Every normal activation creates and activates a new tool tab. It never reuses an existing tool tab.
3. Tool tabs participate in the existing close, activate, keyboard-navigation, horizontal-scroll, and drag-reordering behavior.
4. Each open tool tab receives a stable session-local label such as `常用工具 1`. New tabs use the lowest available positive number so their labels remain distinct.
5. Tool tabs do not expose file-only actions such as save, rename, reveal in the file system, language selection, missing-file state, or dirty-state confirmation.
6. Closing a tool tab immediately discards its inputs and derived results.

### Limit behavior

Add `工具 Tab 数量上限` to the interface/tab section of Settings. The setting accepts integers from 1 through 20 and defaults to 5.

When the current number of open tool tabs is below the configured limit, the toolbar action creates a tab immediately. When the count is equal to or greater than the limit, show a focus-safe confirmation dialog:

- Title: `工具 Tab 已达到上限`
- Message: `当前已有 N 个工具 Tab，设置上限为 M 个。`
- `取消`: close the dialog without changing tabs.
- `强制新增`: create and activate one new tool tab even though the configured limit is exceeded.
- `前往设置`: close the dialog and open Settings at the interface/tab section. The user changes the limit and then invokes the toolbar action again.

Forced creation is a one-time bypass, not a setting change. If the open count still meets or exceeds the limit on a later activation, show the dialog again. Lowering the setting below the current open count does not close any existing tabs.

Only tool tabs count toward this limit. File tabs do not count.

## Tool Workspace

Each tool tab owns independent in-memory inputs and selections. The page uses a compact tool selector with three panels; switching panels preserves the other panels' state while the tab remains open.

### Timestamp conversion

- Accept an integer Unix timestamp. Treat absolute values below `100_000_000_000` as seconds and values at or above that threshold as milliseconds.
- Display the corresponding local date-time and UTC/ISO value.
- Reject invalid or out-of-range values with an inline message.
- Provide copy actions for each successful output.

### Date-time formatting

- Accept a standards-based ISO value, a strict local `YYYY-MM-DD HH:mm:ss` value, or a Unix timestamp using the same seconds/milliseconds threshold.
- Offer common output presets: local `YYYY-MM-DD HH:mm:ss`, ISO 8601, date only, and time only.
- Show the parsed result immediately and provide a copy action.
- Treat ambiguous or invalid input as an inline validation error instead of silently changing it.

Custom format-token editing and arbitrary timezone selection are outside the first version.

### cURL parsing

- Parse text locally; never invoke a shell, execute the command, or send a network request.
- Support ordinary single-line and backslash-continued multiline cURL commands.
- Respect single quotes, double quotes, and escaped characters while tokenizing.
- Extract the request method, URL, query parameters, headers, and body.
- Recognize common forms including `-X`/`--request`, `-H`/`--header`, `-d`/`--data` variants, and `--url`.
- Display unsupported options as non-blocking warnings when the remaining request can still be parsed.
- Provide copy actions for individual fields and the complete structured result as formatted JSON.

Tool input can contain credentials such as Authorization headers and cookies. It must stay in memory and must not be written to the editor session, settings, logs, or disk.

## Architecture

### Discriminated tab model

Replace the file-only tab assumption with a discriminated union:

- `FileTab` retains the existing path, content, language, dirty, missing-file, and cursor fields.
- `ToolTab` has `kind: 'tools'`, its display number, selected tool, and in-memory input state.

Shared tab actions such as activate, close, reorder, and close-to-right operate on both variants. File mutation, save, rename, missing-file, language, cursor, and editor-content actions explicitly accept or guard `FileTab` values.

The existing session serializer persists only file tabs. Tool tabs and all tool inputs are excluded, so restarting the app begins without restored tool tabs or sensitive cURL text.

### Creation and limit flow

Add an `addToolTab` store action that selects the lowest unused tool-tab display number, initializes blank tool state, appends the tab, and activates it. The App-level toolbar handler counts current `ToolTab` values and applies the configured limit before calling the action.

The `强制新增` path calls the same action with a one-time bypass after the user confirms. It does not mutate the configured limit.

### Main-area rendering

When the active tab is a `FileTab`, preserve the current Editor and StatusBar behavior. When it is a `ToolTab`, render `CommonToolsPage` instead of the code editor and show a minimal tool status label rather than file language/cursor controls.

`CommonToolsPage` reads and updates only the active tool tab's state. Pure utilities own timestamp parsing, date-time formatting, shell-like cURL tokenization, and structured cURL extraction. React components handle presentation, selection, validation feedback, and copy actions.

### Tab bar and close behavior

`TabBar` chooses the toolbox icon for `ToolTab` and uses the shared label for title and accessibility text. Its file-only context-menu actions appear only for `FileTab`; shared close actions remain available for both.

The App close coordinator immediately closes tool tabs because they cannot be dirty. Existing unsaved-file confirmation behavior remains unchanged for file tabs.

### Settings

Add `maxToolTabs` to the persisted settings schema with a default of 5 and normalization to the 1-20 range. Existing saved settings gain the default through the current settings merge path. The limit dialog's `前往设置` action opens the relevant settings category, scrolls the labeled control into view, and focuses its input.

## Error Handling

- Invalid timestamp/date-time: show an inline validation message and no stale output.
- Out-of-range date: show an inline validation message.
- Empty cURL input: show the empty state without an error.
- Malformed quotes, missing option values, or missing URL: show a specific parse error and no partial structured request.
- Unsupported cURL options with an otherwise valid request: show warnings alongside the parsed request.
- Clipboard copy failure: show a short visible failure message without changing the parsed result.
- Settings values outside the allowed range: normalize before storage and before enforcing the limit.

## Testing

Use test-driven development for production changes.

Pure unit tests cover:

- seconds and milliseconds timestamp detection;
- local and ISO output plus invalid and out-of-range inputs;
- accepted date-time forms and each formatting preset;
- quoted, escaped, and multiline cURL tokenization;
- method, URL, query, repeated headers, data variants, unsupported-option warnings, and malformed input;
- tool-tab numbering and counting independent of file tabs;
- default and normalized tool-tab limits;
- session serialization excluding every tool tab and its potentially sensitive input.

Store and source-level UI regressions cover:

- each toolbar activation creates a new independent tool tab below the limit;
- reaching or exceeding the limit opens the confirmation dialog;
- cancel, force-create, and open-settings actions;
- forced creation leaves the configured maximum unchanged;
- lowering the limit does not close existing tabs;
- tool tabs can activate, close, reorder, and use shared close-menu actions;
- file-only actions and unsaved-change prompts do not apply to tool tabs;
- active file tabs still render Editor while active tool tabs render CommonToolsPage;
- tool inputs remain independent and are absent from persisted session data;
- focus-safe toolbar, dialog, selector, and copy interactions.

Final verification consists of focused tests, the complete frontend test suite, the focus-policy audit, `npm run build:fe`, and `git diff --check`.

## Out of Scope

- Persisting or restoring tool tabs and tool inputs.
- Executing cURL commands or issuing HTTP requests.
- Importing parsed cURL directly into an API client.
- Custom date-time format tokens or arbitrary timezone conversion.
- Automatically closing or recycling tool tabs at the configured limit.
- Applying the tool-tab limit to ordinary file tabs.
- Adding Base64, URL encoding, JWT, hashing, or other tools in this iteration.
