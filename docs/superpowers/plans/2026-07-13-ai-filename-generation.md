# Extensible AI Filename Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a provider-neutral AI subsystem and a first DeepSeek-backed capability that generates safe filenames manually or after saving an `untitled` file.

**Architecture:** Keep filename policy in pure TypeScript, provider transport and credentials in Rust, and saving/renaming orchestration in the existing React flows. A small provider registry exposes a generic completion contract; DeepSeek is the only first-release provider, while capability settings remain separate from provider secrets.

**Tech Stack:** React 18, TypeScript 5.6, Zustand 5, Tauri 2.11, Rust 1.77.2, `reqwest`, `keyring`, Node test runner, Rust unit tests.

## Global Constraints

- DeepSeek is the first Provider, but filename-generation code must not know its URL, authentication header, model ID, or error schema.
- The API Key must live in the operating-system keychain and must never be returned to React or stored in Zustand, `localStorage`, session state, logs, errors, or snapshots.
- Automatic naming is disabled by default and runs only after a successful save when the case-sensitive base name is exactly `untitled`.
- Send only the first N Unicode characters of editor content; N defaults to `1024` and is clamped to `128–16384` at persistence and request boundaries.
- Empty or whitespace-only sampled content must not call a Provider.
- AI returns only a base name; preserve the current extension, allow only ASCII letters, digits, `-`, and `_`, and limit the base name to 80 characters.
- Manual naming shows confirmation. Automatic naming renames immediately and resolves conflicts with `-2`, `-3`, and so on.
- Save success must never depend on AI success. Use a 15-second timeout and no automatic retry.
- Use simulated transports and stores in tests; never call a real paid API.

---

## File Structure

### Frontend files

- Create `src/ai/types.ts`: provider-neutral frontend command DTOs and `AiErrorCode`.
- Create `src/ai/client.ts`: typed wrappers around Tauri AI and secret commands.
- Create `src/ai/filename.ts`: pure content sampling, language naming policy, response normalization, extension preservation, and conflict candidate generation.
- Create `src/ai/autoRename.ts`: in-flight/stale-response guard and post-save automatic rename orchestration.
- Modify `src/store/settingsStore.ts`: persist capability settings only (`aiAutoFilename`, `aiFilenameMaxChars`), with clamping and migration.
- Modify `src/store/editorStore.ts`: add a safe action for renaming an unsaved tab.
- Modify `src/components/Settings.tsx`: add AI category, credential status/actions, validation, privacy copy, toggle, and character limit.
- Modify `src/editor/contextMenuActions.ts`: expose pure availability and stale-request checks for AI naming.
- Modify `src/components/Editor.tsx`: add manual context-menu entry, progress/error feedback, and rename confirmation.
- Modify `src/components/RenamePathDialog.tsx`: allow an optional initial suggested name without changing existing callers.
- Modify `src/App.tsx`: invoke automatic naming after every successful manual save, Save As, and debounced auto-save.

### Rust files

- Create `src-tauri/src/ai/mod.rs`: module exports and Tauri command facade.
- Create `src-tauri/src/ai/types.rs`: generic request/response/error DTOs.
- Create `src-tauri/src/ai/provider.rs`: provider and transport traits plus registry/service routing.
- Create `src-tauri/src/ai/deepseek.rs`: DeepSeek request mapping and response/error parsing.
- Create `src-tauri/src/ai/secrets.rs`: provider-keyed secret-store trait and OS keychain implementation.
- Modify `src-tauri/src/lib.rs`: register the AI module, managed service state, and commands.
- Modify `src-tauri/Cargo.toml`: add pinned `reqwest` and `keyring` dependencies compatible with Rust 1.77.2.

### Tests

- Create `tests/ai/filename.test.ts`: pure filename and sampling tests.
- Create `tests/ai/auto-rename.test.ts`: automatic trigger, in-flight, stale response, and failure isolation tests.
- Create `tests/ai/settings-ui.test.mjs`: static UI/storage privacy contract tests.
- Create `tests/ai/manual-entry-ui.test.mjs`: context-menu and confirmation wiring tests.
- Add Rust unit tests beside `provider.rs`, `deepseek.rs`, and `secrets.rs` using fake transports/stores.

---

### Task 1: Pure Filename Policy and Capability Settings

**Files:**
- Create: `src/ai/filename.ts`
- Modify: `src/store/settingsStore.ts`
- Test: `tests/ai/filename.test.ts`

**Interfaces:**
- Produces: `clampFilenameMaxChars(value: unknown): number`
- Produces: `sampleFilenameContent(content: string, maxChars: number): string`
- Produces: `normalizeGeneratedBaseName(raw: string, language: string): string | null`
- Produces: `splitFileName(name: string): { base: string; extension: string }`
- Produces: `buildGeneratedFileName(base: string, currentName: string): string`
- Produces: `conflictCandidate(name: string, attempt: number): string`
- Produces settings: `aiAutoFilename: boolean`, `aiFilenameMaxChars: number`

- [ ] **Step 1: Write failing pure-policy tests**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeneratedFileName,
  clampFilenameMaxChars,
  conflictCandidate,
  normalizeGeneratedBaseName,
  sampleFilenameContent,
} from '../../src/ai/filename.ts';

test('samples only the first N Unicode characters', () => {
  assert.equal(sampleFilenameContent('甲乙丙丁tail', 3), '甲乙丙');
});

test('clamps the character setting', () => {
  assert.equal(clampFilenameMaxChars(undefined), 1024);
  assert.equal(clampFilenameMaxChars(1), 128);
  assert.equal(clampFilenameMaxChars(99999), 16384);
});

test('normalizes by language and rejects empty output', () => {
  assert.equal(normalizeGeneratedBaseName('User Service.java', 'java'), 'UserService');
  assert.equal(normalizeGeneratedBaseName('user service', 'python'), 'user_service');
  assert.equal(normalizeGeneratedBaseName('../', 'markdown'), null);
});

test('preserves the current extension and increments conflicts', () => {
  assert.equal(buildGeneratedFileName('user_service.py', 'untitled.py'), 'user_service.py');
  assert.equal(conflictCandidate('user_service.py', 2), 'user_service-2.py');
});
```

- [ ] **Step 2: Run the tests and verify the missing-module failure**

Run: `node --experimental-strip-types --test tests/ai/filename.test.ts`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/ai/filename.ts`.

- [ ] **Step 3: Implement the pure filename helpers**

```ts
export const DEFAULT_AI_FILENAME_MAX_CHARS = 1024;
export const MIN_AI_FILENAME_MAX_CHARS = 128;
export const MAX_AI_FILENAME_MAX_CHARS = 16384;

export function clampFilenameMaxChars(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_AI_FILENAME_MAX_CHARS;
  return Math.min(MAX_AI_FILENAME_MAX_CHARS, Math.max(MIN_AI_FILENAME_MAX_CHARS, Math.round(parsed)));
}

export function sampleFilenameContent(content: string, maxChars: number): string {
  return Array.from(content).slice(0, clampFilenameMaxChars(maxChars)).join('');
}

export function splitFileName(name: string) {
  const dot = name.lastIndexOf('.');
  return dot > 0
    ? { base: name.slice(0, dot), extension: name.slice(dot) }
    : { base: name, extension: '' };
}

export function normalizeGeneratedBaseName(raw: string, language: string): string | null {
  const withoutExtension = splitFileName(raw.trim()).base;
  const words = withoutExtension.replace(/[^A-Za-z0-9_-]+/g, ' ').trim().split(/[\s_-]+/).filter(Boolean);
  if (words.length === 0) return null;
  let result: string;
  if (['java', 'kotlin', 'jsx', 'tsx'].includes(language)) {
    result = words.map((word) => word[0].toUpperCase() + word.slice(1)).join('');
  } else if (language === 'python') {
    result = words.map((word) => word.toLowerCase()).join('_');
  } else {
    result = words.map((word) => word.toLowerCase()).join('-');
  }
  result = result.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  return result && result !== '.' && result !== '..' && !reserved.test(result) ? result : null;
}

export function buildGeneratedFileName(base: string, currentName: string): string {
  return `${splitFileName(base).base}${splitFileName(currentName).extension}`;
}

export function conflictCandidate(name: string, attempt: number): string {
  const { base, extension } = splitFileName(name);
  return attempt <= 1 ? name : `${base}-${attempt}${extension}`;
}
```

- [ ] **Step 4: Add clamped capability settings without storing credentials**

Add to `EditorSettings` and `DEFAULT_SETTINGS`:

```ts
aiAutoFilename: boolean;
aiFilenameMaxChars: number;

aiAutoFilename: false,
aiFilenameMaxChars: DEFAULT_AI_FILENAME_MAX_CHARS,
```

In `loadSettings`, overwrite the merged value with `clampFilenameMaxChars(parsed.aiFilenameMaxChars)`. In `updateSetting`, clamp only the `aiFilenameMaxChars` branch before persistence. Do not add an API-key field.

- [ ] **Step 5: Run focused and baseline tests**

Run: `node --experimental-strip-types --test tests/ai/filename.test.ts && npm run test:fe`

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ai/filename.ts src/store/settingsStore.ts tests/ai/filename.test.ts
git commit -m "feat: add AI filename policy settings"
```

---

### Task 2: Provider-Neutral Rust AI Service and DeepSeek Adapter

**Files:**
- Create: `src-tauri/src/ai/types.rs`
- Create: `src-tauri/src/ai/provider.rs`
- Create: `src-tauri/src/ai/deepseek.rs`
- Create: `src-tauri/src/ai/mod.rs`
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Produces: `AiRequest { capability, system_prompt, user_content, response_format, max_output_tokens }`
- Produces: `AiResponse { content, provider_id, model_id, usage }`
- Produces: `AiError { code, message }`
- Produces trait: `AiProvider::complete(&self, request: &AiRequest, api_key: &str) -> Result<AiResponse, AiError>`
- Produces internal API: `AiService::complete_with_key(provider_id, request, api_key) -> Result<AiResponse, AiError>`

- [ ] **Step 1: Add pinned HTTP dependencies**

Add to `src-tauri/Cargo.toml`:

```toml
reqwest = { version = "0.12", default-features = false, features = ["json", "rustls-tls"] }
async-trait = "0.1"
```

Run: `cargo check --manifest-path src-tauri/Cargo.toml`

Expected: dependencies resolve under Rust 1.77.2; if Cargo reports a higher MSRV, pin the newest compatible patch and record the exact version in `Cargo.lock`.

- [ ] **Step 2: Write failing provider-contract tests**

In `provider.rs`, define a fake provider and assert that `AiService` routes `provider_id = "fake"`, preserves the capability, and returns `AiErrorCode::ProviderNotFound` for an unknown ID. In `deepseek.rs`, use a `FakeTransport` to capture the request and return fixture status/body pairs for 200, 401, 429, balance failure, empty content, and malformed JSON.

The 200 assertion must verify:

```rust
assert_eq!(captured.url, "https://api.deepseek.com/chat/completions");
assert_eq!(captured.bearer_token, "secret");
assert_eq!(captured.json["stream"], false);
assert_eq!(captured.json["response_format"]["type"], "json_object");
```

- [ ] **Step 3: Run Rust tests and verify compilation failures**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib`

Expected: FAIL because the generic types, registry, transport, and adapter are not implemented.

- [ ] **Step 4: Implement generic types and routing**

Define serializable enums with stable snake-case codes:

```rust
pub enum AiErrorCode {
    NotConfigured,
    AuthenticationFailed,
    RateLimited,
    InsufficientBalance,
    Timeout,
    ServiceUnavailable,
    InvalidResponse,
    ProviderNotFound,
}

pub struct AiError {
    pub code: AiErrorCode,
    pub message: String,
}
```

Implement `AiProvider` behind `Arc<dyn AiProvider + Send + Sync>`, a `HashMap<String, Arc<_>>` registry, and `AiService` routing. Provider-specific response bodies must not be included in `AiError.message`.

- [ ] **Step 5: Implement DeepSeek mapping with an injectable transport**

Use model ID `deepseek-v4-flash` in one `DeepSeekConfig` constant. Map the generic request to `/chat/completions`, `stream: false`, JSON output, and a 15-second client timeout. Parse only `choices[0].message.content`; translate HTTP/provider errors to `AiErrorCode` without logging headers, content, or full bodies.

- [ ] **Step 6: Register the internal module without exposing a Tauri completion command yet**

Add `mod ai;` in `lib.rs` and construct the registry with `DeepSeekProvider` in an `AiService` builder that Task 3 will combine with `SecretStore`. Do not register `ai_complete` yet: the public command must never accept a raw API Key, and the secure key source does not exist until Task 3. Filename prompt construction remains in TypeScript.

- [ ] **Step 7: Run Rust verification**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib && cargo check --manifest-path src-tauri/Cargo.toml`

Expected: all AI tests PASS and `cargo check` succeeds.

- [ ] **Step 8: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/ai src-tauri/src/lib.rs
git commit -m "feat: add provider-neutral AI service"
```

---

### Task 3: Provider-Keyed Secret Storage and Tauri Commands

**Files:**
- Create: `src-tauri/src/ai/secrets.rs`
- Modify: `src-tauri/src/ai/mod.rs`
- Modify: `src-tauri/src/ai/provider.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/Cargo.toml`

**Interfaces:**
- Produces trait: `SecretStore::{set, delete, is_configured, get_for_provider}`
- Produces commands: `ai_secret_set`, `ai_secret_delete`, `ai_secret_is_configured`, `ai_provider_validate`
- Changes: a new `AiState` combines `AiService` and `SecretStore`; its public `complete` obtains the key internally and calls Task 2's `complete_with_key`. Neither command arguments nor responses contain a saved key during normal completion.

- [ ] **Step 1: Add and pin the keychain dependency**

Add `keyring` with the newest Rust-1.77-compatible patch and only required platform features. Run `cargo check --manifest-path src-tauri/Cargo.toml`; pin the patch if dependency MSRV is too high.

- [ ] **Step 2: Write fake-store tests before the OS implementation**

Cover provider isolation, configured status, deletion, and the invariant that `ai_complete` obtains a secret through `SecretStore` rather than accepting it in `AiRequest`. Add a serialization test proving `AiRequest`, `AiResponse`, and `AiError` contain no `api_key` field.

- [ ] **Step 3: Run the tests and verify failure**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib`

Expected: FAIL because `SecretStore` and secret commands are absent.

- [ ] **Step 4: Implement OS keychain storage**

Use service `BinBotEditor` and account `ai-provider/{provider_id}/api-key`. Validate Provider IDs against the registry before any secret operation. Translate missing entries to `Ok(false)` for configured checks and `AiErrorCode::NotConfigured` for completion/validation.

- [ ] **Step 5: Implement narrow commands**

Register commands with these shapes:

```rust
async fn ai_secret_set(provider_id: String, api_key: String, state: State<'_, AiState>) -> Result<(), AiError>;
async fn ai_secret_delete(provider_id: String, state: State<'_, AiState>) -> Result<(), AiError>;
async fn ai_secret_is_configured(provider_id: String, state: State<'_, AiState>) -> Result<bool, AiError>;
async fn ai_provider_validate(provider_id: String, state: State<'_, AiState>) -> Result<(), AiError>;
async fn ai_complete(provider_id: String, request: AiRequest, state: State<'_, AiState>) -> Result<AiResponse, AiError>;
```

Reject blank keys. `ai_provider_validate` uses a minimal non-sensitive prompt and never returns the key.

Register `AiState` with Tauri and add all five commands to `tauri::generate_handler!` in `src-tauri/src/lib.rs` only in this step, after the secret source exists.

- [ ] **Step 6: Run Rust tests and inspect command serialization**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib && cargo check --manifest-path src-tauri/Cargo.toml`

Expected: PASS; no warning or test output contains a fixture secret.

- [ ] **Step 7: Commit**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/ai src-tauri/src/lib.rs
git commit -m "feat: store AI provider secrets securely"
```

---

### Task 4: Frontend AI Client and Settings UI

**Files:**
- Create: `src/ai/types.ts`
- Create: `src/ai/client.ts`
- Modify: `src/components/Settings.tsx`
- Modify: `src/store/settingsStore.ts`
- Test: `tests/ai/settings-ui.test.mjs`

**Interfaces:**
- Consumes Tauri commands from Task 3.
- Produces: `completeAi`, `setProviderSecret`, `deleteProviderSecret`, `isProviderConfigured`, `validateProvider`.
- Produces UI state that stores only `configured`, `saving`, `validating`, and an ephemeral input value cleared after save.

- [ ] **Step 1: Write failing static contract tests**

Assert that Settings contains an `ai` category, the labels “DeepSeek API Key”, “保存 untitled 文件时自动生成文件名”, and “最大发送字符数”, and privacy copy mentioning only the beginning of the file. Assert `settingsStore.ts` contains no `apiKey`/`api_key` setting key.

- [ ] **Step 2: Run and verify failure**

Run: `node --test tests/ai/settings-ui.test.mjs`

Expected: FAIL because AI settings and client wrappers do not exist.

- [ ] **Step 3: Implement typed frontend DTOs and command wrappers**

```ts
export type AiErrorCode =
  | 'not_configured' | 'authentication_failed' | 'rate_limited'
  | 'insufficient_balance' | 'timeout' | 'service_unavailable'
  | 'invalid_response' | 'provider_not_found';

export interface AiRequest {
  capability: 'filename_generation';
  systemPrompt: string;
  userContent: string;
  responseFormat: 'json_object';
  maxOutputTokens: number;
}
```

Wrap `invoke` in focused functions. Do not export a function that retrieves a saved secret.

- [ ] **Step 4: Add the AI settings category**

Add a `Bot` icon and `Category = ... | 'ai'`. On category open, query configured status. Use a password input for replacement, clear it immediately after `ai_secret_set`, provide Delete and Validate buttons, and map generic error codes to short Chinese messages.

Use `CustomToggle` for automatic naming and `CustomNumberInput` for `128–16384`. Disable the toggle when no key is configured. After deletion call `set('aiAutoFilename', false)`.

- [ ] **Step 5: Run UI, frontend, and build checks**

Run: `node --test tests/ai/settings-ui.test.mjs && npm run test:fe && npm run build:fe`

Expected: all tests PASS and Vite build succeeds; the existing large-chunk warning may remain informational.

- [ ] **Step 6: Commit**

```bash
git add src/ai/types.ts src/ai/client.ts src/components/Settings.tsx src/store/settingsStore.ts tests/ai/settings-ui.test.mjs
git commit -m "feat: add secure AI provider settings"
```

---

### Task 5: Filename Capability and Manual Editor Entry

**Files:**
- Create: `src/ai/generateFilename.ts`
- Modify: `src/editor/contextMenuActions.ts`
- Modify: `src/components/Editor.tsx`
- Modify: `src/components/RenamePathDialog.tsx`
- Modify: `src/store/editorStore.ts`
- Test: `tests/ai/manual-entry-ui.test.mjs`
- Test: `tests/editor-context-menu-actions.test.ts`

**Interfaces:**
- Consumes: `completeAi`, filename helpers, current tab state, `renamePath`, and `renameOpenPaths`.
- Produces: `generateFilenameSuggestion(input): Promise<string>`.
- Produces: `renameUnsavedTab(id: string, name: string): void`.

- [ ] **Step 1: Write failing capability and UI tests**

Add pure tests asserting the prompt includes language, current extension, JSON schema, and only sampled content. Add static UI tests for the “AI 生成文件名” item, loading-disabled state, and `RenamePathDialog` suggestion prop. Add stale-result tests equivalent to:

```ts
assert.equal(isAiFilenameResultCurrent(
  { requestId: 1, tabId: 'a', path: '/a/untitled.ts' },
  { requestId: 1, tabId: 'a', path: '/a/untitled.ts' },
), true);
```

- [ ] **Step 2: Run and verify failure**

Run: `node --experimental-strip-types --test tests/ai/filename.test.ts tests/editor-context-menu-actions.test.ts && node --test tests/ai/manual-entry-ui.test.mjs`

Expected: FAIL for missing generator, stale guard, menu item, and dialog prop.

- [ ] **Step 3: Implement the provider-neutral filename capability**

`generateFilenameSuggestion` must sample through `sampleFilenameContent`, reject blank samples before `completeAi`, request `{ "filename": "..." }`, parse only that property, normalize by language, and reattach the current extension. Provider ID is supplied by the caller/configuration boundary, while prompt code contains no DeepSeek-specific values.

- [ ] **Step 4: Add unsaved-tab rename state action**

Add `renameUnsavedTab(id, name)` that changes only a tab whose current `path` is `null`, then calls `saveSession`. It must not mutate a disk-backed tab.

- [ ] **Step 5: Add manual context-menu orchestration**

Add the menu item near Format. Capture `{ requestId, tabId, path }`, disable duplicate clicks, and discard the response if the active request or tab path changed. For disk files, open `RenamePathDialog` with the generated full filename and use `renamePath` plus `renameOpenPaths`; refresh the open folder tree after success. For unsaved tabs, confirmation calls `renameUnsavedTab`.

- [ ] **Step 6: Run focused and baseline tests**

Run: `node --experimental-strip-types --test tests/ai/filename.test.ts tests/editor-context-menu-actions.test.ts && node --test tests/ai/manual-entry-ui.test.mjs && npm run test:fe && npm run build:fe`

Expected: all tests PASS and build succeeds.

- [ ] **Step 7: Commit**

```bash
git add src/ai/generateFilename.ts src/editor/contextMenuActions.ts src/components/Editor.tsx src/components/RenamePathDialog.tsx src/store/editorStore.ts tests/ai tests/editor-context-menu-actions.test.ts
git commit -m "feat: generate filenames from the editor menu"
```

---

### Task 6: Post-Save Automatic Filename Generation

**Files:**
- Create: `src/ai/autoRename.ts`
- Modify: `src/App.tsx`
- Test: `tests/ai/auto-rename.test.ts`

**Interfaces:**
- Consumes: `generateFilenameSuggestion`, `renamePath`, `fileExists`, `renameOpenPaths`, `listDirectory`, and settings.
- Produces: `createAutoFilenameCoordinator(dependencies)` with `afterSuccessfulSave(snapshot): Promise<void>`.

- [ ] **Step 1: Write failing coordinator tests with fake dependencies**

Cover these exact cases:

```ts
test('does nothing when disabled, unconfigured, or basename is not untitled');
test('starts only after caller reports a successful save');
test('deduplicates concurrent saves for the same tab and path');
test('discards a response after close, path change, or manual rename');
test('uses name-2 then name-3 when targets already exist');
test('AI and rename failures do not reject the completed save');
test('releases the in-flight key so a later real save can retry');
```

- [ ] **Step 2: Run and verify missing-module failure**

Run: `node --experimental-strip-types --test tests/ai/auto-rename.test.ts`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/ai/autoRename.ts`.

- [ ] **Step 3: Implement the coordinator**

Use `Map<string, symbol>` keyed by `${tabId}:${path}`. A snapshot contains `tabId`, `path`, `name`, `content`, and `language`. Return immediately unless the switch is on, secret status is configured, `path` exists, and `splitFileName(name).base === 'untitled'`. Catch all AI/rename errors and report through an injected non-blocking notifier; never rethrow into the save flow.

Before applying a response, retrieve the current tab and require the same ID, path, and `untitled` base. Probe candidates with `fileExists`, starting at the unnumbered result, then `-2`. After `renamePath`, call `renameOpenPaths` and refresh the folder tree if the file belongs to the opened folder.

- [ ] **Step 4: Integrate after every successful save**

Create one coordinator for the app lifetime. Call `afterSuccessfulSave` only after both `saveFile` and `markSaved` in:

- the debounced auto-save effect;
- `handleSaveFile` for an existing path;
- `handleSaveAs` after the selected path is written and the tab path is updated.

Capture the content and language corresponding to the successful write. Do not invoke it in error paths or before `saveFile` resolves.

- [ ] **Step 5: Run focused, frontend, and build tests**

Run: `node --experimental-strip-types --test tests/ai/auto-rename.test.ts tests/ai/filename.test.ts && npm run test:fe && npm run build:fe`

Expected: all tests PASS and build succeeds.

- [ ] **Step 6: Commit**

```bash
git add src/ai/autoRename.ts src/App.tsx tests/ai/auto-rename.test.ts
git commit -m "feat: auto-name untitled files after save"
```

---

### Task 7: Security Regression and End-to-End Verification

**Files:**
- Modify: `tests/ai/settings-ui.test.mjs`
- Modify: `tests/ai/manual-entry-ui.test.mjs`
- Modify: `tests/ai/auto-rename.test.ts`
- Modify: Rust AI unit-test modules as needed

**Interfaces:**
- Consumes all prior tasks; produces no new production interface.

- [ ] **Step 1: Add explicit secret-leak regression scans**

Scan serialized frontend settings/session fixtures and public command response DTOs for `apiKey`, `api_key`, and a sentinel secret. Assert errors for 401, 429, timeout, balance failure, and invalid JSON do not contain the sentinel, request body, Authorization header, or raw response body.

- [ ] **Step 2: Add save-isolation regression cases**

Verify a successful write remains successful when completion rejects, JSON parsing rejects, target probing rejects, or rename rejects. Verify automatic naming is off by default and deleting the key disables it.

- [ ] **Step 3: Run the complete verification matrix**

Run:

```bash
npm run test:fe
npm run test:editor-menu
npm run test:formatters
node --experimental-strip-types --test tests/ai/*.test.ts
node --test tests/ai/*.test.mjs
npm run build:fe
cargo test --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
git diff --check
```

Expected: every test and build command exits 0; no real network request is made; `git diff --check` prints no output. The existing Vite large-chunk warning is informational unless a new error accompanies it.

- [ ] **Step 4: Inspect the final diff for scope and sensitive data**

Run: `git diff --stat && git diff -- src/store/settingsStore.ts src-tauri/src/ai src/ai`

Expected: changes are limited to the planned AI, settings, editor, save, rename, and test surfaces; no literal API Key or captured file content is present.

- [ ] **Step 5: Commit verification additions**

```bash
git add tests/ai src-tauri/src/ai
git commit -m "test: cover AI filename security and save isolation"
```
