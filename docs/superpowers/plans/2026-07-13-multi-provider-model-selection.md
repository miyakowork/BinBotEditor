# AI Multi-Provider Model Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Qwen as a second API-key-backed AI Provider and let users safely select and persist one of five allowlisted DeepSeek/Qwen models.

**Architecture:** Rust remains the authoritative Provider/model catalog and validates every Provider/model pair before Keychain or HTTP access. React loads that catalog into a non-persistent catalog store, reconciles persisted selection IDs, and passes a Provider/model snapshot through manual and automatic filename generation so stale responses cannot apply.

**Tech Stack:** React 18, TypeScript 5.6, Zustand 5, Tauri 2.11, Rust 1.77.2, reqwest 0.12.12, keyring 3.6.3, Node test runner, Rust unit tests.

## Global Constraints

- Qwen uses only `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`; do not expose region, Workspace ID, or Base URL settings.
- DeepSeek models are exactly `deepseek-v4-flash` (default) and `deepseek-v4-pro`.
- Qwen models are exactly `qwen3.6-flash` (default), `qwen3.7-plus`, and `qwen3.7-max`.
- Rust Provider descriptors are the only authoritative model allowlist; invalid Provider/model pairs fail before Keychain and HTTP access.
- Existing users default to DeepSeek Flash. Persist the current Provider ID and the most recent model ID per Provider, never API Keys.
- DeepSeek and Qwen API Keys use separate Keychain accounts: `ai-provider/deepseek/api-key` and `ai-provider/qwen/api-key`.
- Switching Provider clears the unsaved password input and queries only the new Provider's configured status.
- Deleting the current Provider Key does not change the global automatic-naming preference; automatic naming skips while the current Provider is unconfigured.
- Manual and automatic generation must include Provider and model in stale-response snapshots.
- Keep existing Unicode content limits, Rust request bounds, 15-second timeout, JSON-object output, log redaction, and disk-mutation coordination unchanged.
- All Provider tests use fake HTTP transports and fake secret stores; never call a real API or Keychain.

---

## File Structure

### Rust

- Modify `src-tauri/src/ai/types.rs`: serializable Provider/model descriptors and a model-validation error code.
- Modify `src-tauri/src/ai/provider.rs`: descriptor-bearing Provider contract, catalog, model validation, and model-aware routing.
- Create `src-tauri/src/ai/http.rs`: shared injectable HTTP request/response/transport primitives.
- Modify `src-tauri/src/ai/deepseek.rs`: two-model allowlist and model-aware request mapping.
- Create `src-tauri/src/ai/qwen.rs`: Beijing OpenAI-compatible Qwen adapter and DashScope error mapping.
- Modify `src-tauri/src/ai/mod.rs`: register both Providers and add catalog/routing tests.
- Modify `src-tauri/src/ai/secrets.rs`: model-aware validate/complete commands and catalog command.
- Modify `src-tauri/src/lib.rs`: register the catalog command.

### Frontend

- Modify `src/ai/types.ts`: descriptor DTOs and model error code.
- Modify `src/ai/client.ts`: catalog and model-aware validate/complete wrappers.
- Modify `src/ai/providers.ts`: safe bootstrap defaults only, not a model allowlist.
- Create `src/ai/catalogStore.ts`: catalog loading state, lookup, and one-time settings reconciliation.
- Modify `src/store/settingsStore.ts`: `aiProviderId`, `aiModelByProvider`, type-safe bootstrap defaults, and reconciliation action.
- Modify `src/components/Settings.tsx`: Provider/model selectors and Provider-scoped credentials.
- Modify `src/components/ui/CustomSelect.tsx`: optional accessible name for AI selectors.
- Modify `src/ai/generateFilename.ts`: accept and forward `modelId`.
- Modify `src/ai/autoRename.ts`: include `modelId` in settings and stale snapshots.
- Modify `src/App.tsx`: load/reconcile catalog and supply current Provider/model to automatic naming.
- Modify `src/components/Editor.tsx`: use current Provider/model and invalidate switched requests.

### Tests

- Extend Rust tests beside `provider.rs`, `deepseek.rs`, `qwen.rs`, `mod.rs`, and `secrets.rs`.
- Create `tests/ai/provider-catalog.test.ts`: frontend catalog reconciliation and safe fallback behavior.
- Extend `tests/ai/settings-ui.test.mjs`, `tests/ai/provider-credential.test.ts`, `tests/ai/filename.test.ts`, `tests/ai/auto-rename.test.ts`, and `tests/ai/manual-entry-ui.test.mjs`.

---

### Task 1: Authoritative Rust Provider and Model Catalog

**Files:**
- Modify: `src-tauri/src/ai/types.rs`
- Modify: `src-tauri/src/ai/provider.rs`
- Modify: `src-tauri/src/ai/mod.rs`
- Modify: `src-tauri/src/ai/secrets.rs`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Produces: `AiModelDescriptor { id: String, name: String }`
- Produces: `AiProviderDescriptor { id, name, default_model_id, models }`
- Changes: `AiProvider::descriptor(&self) -> &AiProviderDescriptor`
- Changes: `AiProvider::complete(&self, model_id: &str, request: &AiRequest, api_key: &str)`
- Produces: `AiService::{catalog, ensure_model, complete_with_key(provider_id, model_id, request, api_key)}`
- Changes: `AiServiceBuilder::build(self) -> Result<AiService, AiError>`
- Produces command: `ai_provider_catalog() -> Vec<AiProviderDescriptor>`

- [ ] **Step 1: Write failing provider-catalog and model-routing tests**

Add a fake Provider with descriptor `fake` and models `fake-fast`/`fake-pro`. Assert:

```rust
assert_eq!(service.catalog()[0].default_model_id, "fake-fast");
assert!(service.ensure_model("fake", "fake-pro").is_ok());
assert_eq!(
    service.ensure_model("fake", "deepseek-v4-pro").unwrap_err().code,
    AiErrorCode::ModelNotFound,
);
```

Capture `model_id` in `FakeProvider::complete` and prove invalid models do not increment its call counter.

- [ ] **Step 2: Run Rust AI tests and verify RED**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib`

Expected: FAIL because descriptors, `ModelNotFound`, and model-aware methods do not exist.

- [ ] **Step 3: Implement serializable descriptors and the model-aware trait**

Add camelCase serializable structs and `AiErrorCode::ModelNotFound`. Store Providers by their descriptor IDs. `AiService::ensure_model` must call `ensure_provider`, then require an exact model ID match.

```rust
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiModelDescriptor {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AiProviderDescriptor {
    pub id: String,
    pub name: String,
    pub default_model_id: String,
    pub models: Vec<AiModelDescriptor>,
}

#[async_trait]
pub(crate) trait AiProvider: Send + Sync {
    fn descriptor(&self) -> &AiProviderDescriptor;
    async fn complete(
        &self,
        model_id: &str,
        request: &AiRequest,
        api_key: &str,
    ) -> Result<AiResponse, AiError>;
}
```

Change the builder to `register(provider)` and `build(self) -> Result<AiService, AiError>`. Reject duplicate IDs during `build()` rather than accepting an unrelated map key. Keep a registration-order `Vec<String>` alongside the lookup map so `catalog()` is deterministic and never depends on `HashMap` iteration order; update every builder call site to handle the `Result`.

```rust
pub(crate) struct AiService {
    providers: HashMap<String, Arc<dyn AiProvider + Send + Sync>>,
    provider_order: Vec<String>,
}

pub(crate) fn ensure_model(
    &self,
    provider_id: &str,
    model_id: &str,
) -> Result<(), AiError> {
    let provider = self.providers.get(provider_id).ok_or_else(|| {
        AiError::new(AiErrorCode::ProviderNotFound, "AI provider is not available")
    })?;
    provider.descriptor().models.iter().any(|model| model.id == model_id)
        .then_some(())
        .ok_or_else(|| AiError::new(AiErrorCode::ModelNotFound, "AI model is not available"))
}
```

- [ ] **Step 4: Add catalog and model-aware public commands**

Register:

```rust
#[tauri::command]
pub(crate) fn ai_provider_catalog(state: State<'_, AiState>) -> Vec<AiProviderDescriptor>;
```

Change `ai_complete` and `ai_provider_validate` to accept `model_id: String`. Call `ensure_model` before `get_for_provider`; add a fake secret-store test proving a cross-Provider model fails before secret lookup.

```rust
state.service.ensure_model(&provider_id, &model_id)?;
let api_key = state.secret_store.get_for_provider(&provider_id)?;
state.service.complete_with_key(&provider_id, &model_id, &request, &api_key).await
```

- [ ] **Step 5: Run focused Rust verification**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib && cargo check --manifest-path src-tauri/Cargo.toml`

Expected: all AI tests PASS and Cargo check exits 0.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/ai/types.rs src-tauri/src/ai/provider.rs src-tauri/src/ai/mod.rs src-tauri/src/ai/secrets.rs src-tauri/src/lib.rs
git commit -m "feat: add authoritative AI model catalog"
```

---

### Task 2: DeepSeek Model Selection and Qwen Provider

**Files:**
- Modify: `src-tauri/src/ai/deepseek.rs`
- Create: `src-tauri/src/ai/http.rs`
- Create: `src-tauri/src/ai/qwen.rs`
- Modify: `src-tauri/src/ai/mod.rs`

**Interfaces:**
- Consumes descriptor-aware `AiProvider` from Task 1.
- Produces DeepSeek descriptor with two exact models.
- Produces Qwen descriptor with three exact models and default `qwen3.6-flash`.
- Produces shared `HttpRequest`, `HttpResponse`, `HttpTransport`, and `ReqwestTransport` in `ai/http.rs`.
- Produces both adapters using injected `HttpTransport` tests; Qwen uses the fixed Beijing endpoint.

- [ ] **Step 1: Write failing DeepSeek and Qwen mapping tests**

For DeepSeek, call both models and assert captured JSON contains the requested model. For Qwen, table-test all three models:

```rust
for model in ["qwen3.6-flash", "qwen3.7-plus", "qwen3.7-max"] {
    let response = complete_with_fixture(model);
    assert_eq!(response.model_id, model);
    assert_eq!(captured.url, "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
    assert_eq!(captured.json["model"], model);
    assert_eq!(captured.json["response_format"]["type"], "json_object");
}
```

Add Qwen fixtures for 401, 429, insufficient balance, timeout, empty content, and malformed JSON; include sentinel body/key/content strings and assert none appear in `AiError.message`.

- [ ] **Step 2: Run Provider tests and verify RED**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib`

Expected: FAIL because DeepSeek is fixed-model and `qwen.rs` does not exist.

- [ ] **Step 3: Make DeepSeek model-aware**

Replace the single `model_id` config field with a static descriptor. Use the validated `model_id` argument in request JSON and `AiResponse`; keep the endpoint, timeout, JSON output, and error mapping unchanged.

```rust
fn deepseek_descriptor() -> AiProviderDescriptor {
    AiProviderDescriptor {
        id: DEEPSEEK_PROVIDER_ID.into(),
        name: "DeepSeek".into(),
        default_model_id: "deepseek-v4-flash".into(),
        models: vec![
            AiModelDescriptor { id: "deepseek-v4-flash".into(), name: "DeepSeek V4 Flash".into() },
            AiModelDescriptor { id: "deepseek-v4-pro".into(), name: "DeepSeek V4 Pro".into() },
        ],
    }
}

let payload = json!({
    "model": model_id,
    "messages": [
        { "role": "system", "content": request.system_prompt },
        { "role": "user", "content": request.user_content }
    ],
    "response_format": { "type": "json_object" },
    "max_tokens": request.max_output_tokens,
    "stream": false
});
AiResponse { content, provider_id: DEEPSEEK_PROVIDER_ID.into(), model_id: model_id.into(), usage }
```

- [ ] **Step 4: Extract shared transport primitives and implement Qwen**

Create `src-tauri/src/ai/http.rs` and move `HttpRequest`, `HttpResponse`, `HttpTransport`, and `ReqwestTransport` out of the DeepSeek adapter. Make DeepSeek consume this module without changing its transport behavior. Qwen sends Bearer authentication, non-streaming Chat Completions, the generic messages, JSON-object format, and `max_tokens` to the fixed Beijing endpoint.

```rust
const QWEN_CHAT_COMPLETIONS_URL: &str =
    "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";

let payload = json!({
    "model": model_id,
    "messages": [
        { "role": "system", "content": request.system_prompt },
        { "role": "user", "content": request.user_content }
    ],
    "response_format": { "type": "json_object" },
    "max_tokens": request.max_output_tokens,
    "stream": false
});
```

Map DashScope codes/statuses to the existing generic errors and return only fixed safe messages.

- [ ] **Step 5: Register both Providers and assert the complete catalog**

Build the service with `DeepSeekProvider` and `QwenProvider`. Assert deterministic catalog order `[deepseek, qwen]`, exact five model IDs, and defaults.

- [ ] **Step 6: Run Rust tests and check**

Run: `cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib && cargo check --manifest-path src-tauri/Cargo.toml`

Expected: all AI tests PASS; no test contacts a real endpoint.

- [ ] **Step 7: Commit**

```bash
git add src-tauri/src/ai/deepseek.rs src-tauri/src/ai/qwen.rs src-tauri/src/ai/http.rs src-tauri/src/ai/mod.rs
git commit -m "feat: add Qwen AI provider"
```

---

### Task 3: Frontend Catalog Store and Persisted Selection Reconciliation

**Files:**
- Modify: `src/ai/types.ts`
- Modify: `src/ai/client.ts`
- Modify: `src/ai/providers.ts`
- Create: `src/ai/catalogStore.ts`
- Modify: `src/store/settingsStore.ts`
- Test: `tests/ai/provider-catalog.test.ts`
- Test: `tests/ai/persistence-security.test.ts`

**Interfaces:**
- Produces: `AiProviderDescriptor`, `AiModelDescriptor`, and `ModelNotFound` frontend types.
- Produces: `getProviderCatalog(): Promise<AiProviderDescriptor[]>`.
- Produces: `useAiCatalogStore` with `status`, `providers`, `errorCode`, `load()` and lookup helpers.
- Produces settings: `aiProviderId`, `aiModelByProvider`, `setAiProvider(providerId)`, `setAiModel(providerId, modelId)`, and `reconcileAiSelection(catalog)`.

- [ ] **Step 1: Write failing real-store reconciliation tests**

Under an isolated `localStorage` stub, assert:

```ts
assert.equal(settings.aiProviderId, 'deepseek');
assert.deepEqual(settings.aiModelByProvider, {
  deepseek: 'deepseek-v4-flash',
  qwen: 'qwen3.6-flash',
});
```

Then reconcile fixtures containing unknown Provider/model IDs. Assert fallback to descriptor defaults and immediate safe persistence. Include malformed non-string IDs and prove no API Key field is introduced. Exercise catalog loading through an injected `loadCatalog` function so the test never invokes a live Tauri command.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `node --experimental-strip-types --test tests/ai/provider-catalog.test.ts tests/ai/persistence-security.test.ts`

Expected: FAIL because catalog types/store and selection settings do not exist.

- [ ] **Step 3: Implement DTOs, client wrapper, and bootstrap defaults**

Add `model_not_found` to `AiErrorCode`, descriptor interfaces, and:

```ts
export function getProviderCatalog(): Promise<AiProviderDescriptor[]> {
  return invoke('ai_provider_catalog');
}
```

Keep only `DEFAULT_AI_PROVIDER_ID = 'deepseek'` and bootstrap default model IDs in `providers.ts`; label/model rendering must use the backend catalog after load.

```ts
export interface AiModelDescriptor { id: string; name: string }
export interface AiProviderDescriptor {
  id: string;
  name: string;
  defaultModelId: string;
  models: AiModelDescriptor[];
}

export function completeAi(
  providerId: string,
  modelId: string,
  request: AiRequest,
): Promise<AiResponse> {
  return invoke('ai_complete', { providerId, modelId, request });
}
```

- [ ] **Step 4: Implement settings reconciliation**

Synchronous load accepts only string Provider/model IDs and applies safe bootstrap defaults. Add exact actions `setAiProvider(providerId: string)`, `setAiModel(providerId: string, modelId: string)`, and `reconcileAiSelection(catalog: AiProviderDescriptor[])`. Reconciliation selects the saved Provider when present, otherwise DeepSeek, otherwise the first descriptor; each saved model must belong to its Provider or fall back to `defaultModelId`. Persist only when values change.

```ts
setAiModel: (providerId, modelId) => set((state) => {
  const settings = {
    ...state.settings,
    aiModelByProvider: { ...state.settings.aiModelByProvider, [providerId]: modelId },
  };
  persistSettings(settings);
  return { settings };
}),
```

- [ ] **Step 5: Implement the in-memory catalog store**

Create the store through `createAiCatalogStore(loadCatalog = getProviderCatalog)` so tests inject a fixture loader. `load()` deduplicates concurrent calls, rejects empty catalogs and malformed/duplicate Provider or model IDs, calls `reconcileAiSelection` after success, and never persists catalog contents. Expose `status: 'idle' | 'loading' | 'ready' | 'error'` so AI callers can skip while not ready.

```ts
export const createAiCatalogStore = (
  loadCatalog: () => Promise<AiProviderDescriptor[]> = getProviderCatalog,
) => {
  let inFlight: Promise<void> | null = null;
  return create<AiCatalogState>((set, get) => ({
    status: 'idle',
    providers: [],
    load: () => {
      if (get().status === 'ready') return Promise.resolve();
      if (inFlight) return inFlight;
      set({ status: 'loading' });
      inFlight = loadCatalog()
        .then(validateCatalog)
        .then((providers) => {
          useSettingsStore.getState().reconcileAiSelection(providers);
          set({ status: 'ready', providers });
        })
        .catch(() => set({ status: 'error', providers: [], errorCode: 'catalog_unavailable' }))
        .finally(() => { inFlight = null; });
      return inFlight;
    },
  }));
};
```

- [ ] **Step 6: Run focused and frontend tests**

Run: `node --experimental-strip-types --test tests/ai/provider-catalog.test.ts tests/ai/persistence-security.test.ts && npm run test:fe && npm run build:fe`

Expected: all tests and build PASS.

- [ ] **Step 7: Commit**

```bash
git add src/ai/types.ts src/ai/client.ts src/ai/providers.ts src/ai/catalogStore.ts src/store/settingsStore.ts tests/ai/provider-catalog.test.ts tests/ai/persistence-security.test.ts
git commit -m "feat: persist AI provider model selection"
```

---

### Task 4: Multi-Provider AI Settings UI and Credential Isolation

**Files:**
- Modify: `src/components/Settings.tsx`
- Modify: `src/components/ui/CustomSelect.tsx`
- Modify: `src/ai/providerCredential.ts`
- Modify: `tests/ai/settings-ui.test.mjs`
- Modify: `tests/ai/provider-credential.test.ts`

**Interfaces:**
- Consumes `useAiCatalogStore` and reconciled settings from Task 3.
- Produces Provider/model selectors and Provider-scoped Key operations.
- Changes `CustomSelect` to accept `ariaLabel?: string` and forward it to the trigger button.
- Changes `deleteProviderCredential` to preserve `aiAutoFilename`.

- [ ] **Step 1: Write failing UI and credential behavior tests**

Assert source/behavior contracts for two `CustomSelect` controls, catalog-driven options, dynamic `${provider.name} API Key` labeling, configured-status refresh on Provider change, and clearing `secretInput` on switch.

Change the credential deletion test to prove successful deletion does not call `updateSetting('aiAutoFilename', false)` and does not affect another Provider's configured state.

```ts
await deleteProviderCredential('qwen', dependencies);
assert.deepEqual(dependencies.deletedProviderIds, ['qwen']);
assert.deepEqual(dependencies.settingUpdates, []);
assert.equal(dependencies.configuredByProvider.deepseek, true);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `node --experimental-strip-types --test tests/ai/provider-credential.test.ts && node --test tests/ai/settings-ui.test.mjs`

Expected: FAIL because Settings is DeepSeek-specific and deletion disables automatic naming.

- [ ] **Step 3: Add Provider and model selectors**

Render catalog options with stable accessible labels `AI 服务商` and `AI 模型`. Provider change writes `aiProviderId`, clears `secretInput` and status messages, then queries only that Provider. Model change updates only `aiModelByProvider[currentProviderId]` through a focused settings action.

First add `ariaLabel?: string` to `CustomSelectProps`, destructure it, and set `aria-label={ariaLabel}` on the trigger `FocusSafeButton`.

```tsx
interface CustomSelectProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  searchable?: boolean;
}

<FocusSafeButton aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open}>
  {selectedOption?.label ?? placeholder}
</FocusSafeButton>
```

```tsx
<CustomSelect
  ariaLabel="AI 服务商"
  value={aiProviderId}
  options={providers.map(({ id, name }) => ({ value: id, label: name }))}
  onChange={(providerId) => {
    setAiProvider(providerId);
    setSecretInput('');
    clearCredentialMessages();
    void refreshConfigured(providerId);
  }}
/>
<CustomSelect
  ariaLabel="AI 模型"
  value={aiModelByProvider[aiProviderId]}
  options={currentProvider.models.map(({ id, name }) => ({ value: id, label: name }))}
  onChange={(modelId) => setAiModel(aiProviderId, modelId)}
/>
```

- [ ] **Step 4: Generalize credential operations**

Use the current descriptor ID for save/delete/configured/validate. Validation passes both current Provider and model. Key input ID, label, placeholder, and description use the descriptor name. Delete only sets `configured=false`; preserve the global automatic preference.

```ts
await validateProvider(currentProvider.id, currentModelId);
await deleteProviderSecret(currentProvider.id);
setConfigured(false);
// Do not update aiAutoFilename here.
```

- [ ] **Step 5: Handle catalog loading and error states**

While loading, disable selectors and AI credential actions. On catalog error, show a safe message and keep editor settings unrelated to AI usable. The password field remains component-local and clears after save attempts and Provider switches.

```tsx
const aiControlsDisabled = catalogStatus !== 'ready';
{catalogStatus === 'error' && <p role="alert">AI 服务商目录暂时不可用</p>}
<input type="password" value={secretInput} disabled={aiControlsDisabled} />
```

- [ ] **Step 6: Run focused, baseline, and build verification**

Run: `node --experimental-strip-types --test tests/ai/provider-credential.test.ts && node --test tests/ai/settings-ui.test.mjs && npm run test:fe && npm run build:fe`

Expected: all tests PASS; existing Vite warnings may remain informational.

- [ ] **Step 7: Commit**

```bash
git add src/components/Settings.tsx src/components/ui/CustomSelect.tsx src/ai/providerCredential.ts tests/ai/settings-ui.test.mjs tests/ai/provider-credential.test.ts
git commit -m "feat: select AI provider and model"
```

---

### Task 5: Model-Aware Manual and Automatic Filename Generation

**Files:**
- Modify: `src/ai/generateFilename.ts`
- Modify: `src/ai/autoRename.ts`
- Modify: `src/App.tsx`
- Modify: `src/components/Editor.tsx`
- Modify: `tests/ai/filename.test.ts`
- Modify: `tests/ai/auto-rename.test.ts`
- Modify: `tests/ai/auto-rename-integration.test.mjs`
- Modify: `tests/ai/manual-entry-ui.test.mjs`

**Interfaces:**
- Changes: `generateFilenameSuggestion({ providerId, modelId, ... })`.
- Changes: `completeAi(providerId, modelId, request)`.
- Changes automatic settings snapshot to include `modelId`.
- Produces stale validation over request ID, tab/path, Provider, and model.

- [ ] **Step 1: Write failing model-forwarding and stale-switch tests**

Capture `completeAi` arguments and assert the selected model is forwarded. Add deferred manual/automatic tests: start with DeepSeek Pro, switch to Qwen Plus before response, and assert the old suggestion/rename is discarded while disk save remains successful.

```ts
const pending = coordinator.afterSuccessfulSave(untitledSnapshot);
settings.aiProviderId = 'qwen';
settings.aiModelByProvider.qwen = 'qwen3.7-plus';
completion.resolve('stale-name.ts');
await pending;
assert.equal(renameCalls.length, 0);
assert.equal(saveSucceeded, true);
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `node --experimental-strip-types --test tests/ai/filename.test.ts tests/ai/auto-rename.test.ts && node --test tests/ai/auto-rename-integration.test.mjs tests/ai/manual-entry-ui.test.mjs`

Expected: FAIL because completion has no model argument and stale snapshots omit Provider/model selection.

- [ ] **Step 3: Forward model IDs through the filename capability**

Add `modelId` to `GenerateFilenameInput` and call `complete(providerId, modelId, request)`. Keep prompt construction, Unicode sampling, normalization, and extension handling unchanged.

```ts
export interface GenerateFilenameInput {
  providerId: string;
  modelId: string;
  content: string;
  maxChars: number;
  extension: string;
}

const response = await completeAi(input.providerId, input.modelId, request);
```

- [ ] **Step 4: Load the catalog at application startup**

Call catalog `load()` once during App startup. Automatic naming returns disabled/configured-false while catalog status is not `ready`. After reconciliation, read current `aiProviderId` and `aiModelByProvider[providerId]`, then query only that Provider's Key status.

```tsx
useEffect(() => {
  void useAiCatalogStore.getState().load();
}, []);

const getAiFilenameSettings = async () => {
  const catalog = useAiCatalogStore.getState();
  const settings = useSettingsStore.getState().settings;
  const providerId = settings.aiProviderId;
  const modelId = settings.aiModelByProvider[providerId];
  if (catalog.status !== 'ready' || !settings.aiAutoFilename) {
    return {
      enabled: false,
      configured: false,
      providerId,
      modelId,
      maxChars: settings.aiFilenameMaxChars,
    };
  }
  return {
    enabled: settings.aiAutoFilename,
    configured: await isProviderConfigured(providerId),
    providerId,
    modelId,
    maxChars: settings.aiFilenameMaxChars,
  };
};
```

- [ ] **Step 5: Make automatic naming model-aware**

Include `modelId` in settings snapshots, in-flight identity, and the recheck immediately before applying a rename. Provider/model changes during Key lookup, HTTP, or disk-queue waiting invalidate only the AI result, not the completed save.

```ts
type AiSelectionSnapshot = { providerId: string; modelId: string };

function selectionIsCurrent(snapshot: AiSelectionSnapshot): boolean {
  const { aiProviderId, aiModelByProvider } = useSettingsStore.getState().settings;
  return aiProviderId === snapshot.providerId
    && aiModelByProvider[aiProviderId] === snapshot.modelId;
}

if (!selectionIsCurrent(snapshot)) return { kind: 'stale' };
```

- [ ] **Step 6: Make manual naming model-aware**

Editor requires catalog `ready`, captures current Provider/model with request ID/tab/path, and re-reads the same selection in success and error stale checks. `not_configured` still opens AI settings.

```ts
const snapshot = {
  requestId: ++manualAiRequestId.current,
  tabId: activeTab.id,
  path: activeTab.path,
  providerId: settings.aiProviderId,
  modelId: settings.aiModelByProvider[settings.aiProviderId],
};

if (!manualSnapshotIsCurrent(snapshot, useSettingsStore.getState().settings)) return;
```

- [ ] **Step 7: Run focused and frontend verification**

Run: `node --experimental-strip-types --test tests/ai/filename.test.ts tests/ai/auto-rename.test.ts && node --test tests/ai/auto-rename-integration.test.mjs tests/ai/manual-entry-ui.test.mjs && npm run test:fe && npm run build:fe`

Expected: all tests and build PASS.

- [ ] **Step 8: Commit**

```bash
git add src/ai/generateFilename.ts src/ai/autoRename.ts src/App.tsx src/components/Editor.tsx tests/ai/filename.test.ts tests/ai/auto-rename.test.ts tests/ai/auto-rename-integration.test.mjs tests/ai/manual-entry-ui.test.mjs
git commit -m "feat: use selected AI model for filenames"
```

---

### Task 6: Security Regression and Full Verification

**Files:**
- Modify: `src-tauri/src/ai/provider.rs`
- Modify: `src-tauri/src/ai/deepseek.rs`
- Modify: `src-tauri/src/ai/qwen.rs`
- Modify: `src-tauri/src/ai/secrets.rs`
- Modify: `tests/ai/provider-catalog.test.ts`
- Modify: `tests/ai/settings-ui.test.mjs`
- Modify: `tests/ai/persistence-security.test.ts`

**Interfaces:**
- Consumes all prior tasks; produces no new production API.

- [ ] **Step 1: Add cross-Provider security regressions**

Use fake secret stores with distinct sentinel Keys. Assert DeepSeek/Qwen requests receive only their own Key, cross-Provider models fail before secret lookup, and serialized settings/session/catalog state contains neither sentinel nor `apiKey`/`api_key`.

```rust
let error = complete("deepseek", "qwen3.7-plus").unwrap_err();
assert_eq!(error.code, AiErrorCode::ModelNotFound);
assert_eq!(secret_store.read_count(), 0);
assert_eq!(http_transport.call_count(), 0);
```

- [ ] **Step 2: Add exact catalog and request-matrix regressions**

Assert the catalog has exactly two Providers and five models. Table-test all five model IDs through the service using fake transports; assert actual response `providerId/modelId` matches the validated selection.

```rust
assert_eq!(catalog.iter().map(|provider| provider.id.as_str()).collect::<Vec<_>>(), ["deepseek", "qwen"]);
assert_eq!(catalog.iter().map(|provider| provider.models.len()).sum::<usize>(), 5);
for (provider_id, model_id) in model_matrix {
    let response = service.complete_with_key(provider_id, model_id, &request, "sentinel").await.unwrap();
    assert_eq!(response.provider_id, provider_id);
    assert_eq!(response.model_id, model_id);
}
```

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

Expected: every command exits 0, no real network/Keychain access occurs, and `git diff --check` prints no output.

- [ ] **Step 4: Inspect scope and sensitive data**

Run: `git diff --stat && git diff -- src-tauri/src/ai src/ai src/store/settingsStore.ts src/components/Settings.tsx`

Expected: changes stay within Provider/model catalog, Qwen adapter, settings, filename routing, and tests; no literal real API Key or captured file content appears.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/ai tests/ai
git commit -m "test: verify AI provider model isolation"
```
