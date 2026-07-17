# API Key 保存流程精简 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 保留现有加密保险库与密码机制，将 API Key 配置重构为一次原子的“保存并验证”操作，并按选定视觉稿精简 AI 设置页。

**Architecture:** Rust 新命令使用本次输入的 Key 先调用现有 Provider 验证，成功后才写入 `SecretStore`，因此验证失败不会覆盖旧 Key。前端通过小型协调器串联保险库解锁和新命令，`Settings` 只管理请求失效、可见状态和选定布局；低频保险库操作移动到设置内容区的安全子页。

**Tech Stack:** React 18、TypeScript、Zustand、Tauri 2、Rust、Node.js test runner、Tailwind CSS、Lucide React。

## Global Constraints

- 保留现有 AI 保险库、用户密码、本地加密存储和运行期解锁机制。
- 主路径只有“保存并验证”，首次创建或锁定时复用现有 `AiVaultDialog`，解锁后自动续接。
- 新 Key 只有验证成功后才写入；失败时旧 Key 保持不变。
- 前端不得读取、序列化或显示真实 Key、Key 前缀或可恢复密文。
- 保险库文件格式、密码强度、自动锁定规则和普通 AI 请求范围不变。
- UI 必须匹配用户选定的第三版视觉稿，并沿用现有品牌紫、深色模式与焦点安全组件。
- 不新增第三方依赖。

---

### Task 1: 后端原子验证并保存命令

**Files:**
- Modify: `src-tauri/src/ai/mod.rs`
- Modify: `src-tauri/src/ai/secrets.rs`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Consumes: `AiService::complete_with_key(provider_id, model_id, request, api_key)`、`SecretStore::set(provider_id, api_key)`。
- Produces: `AiState::validate_and_set_secret(provider_id, model_id, api_key): Result<(), AiError>`、Tauri 命令 `ai_secret_validate_and_set`。

- [ ] **Step 1: 写验证成功后才保存、失败不覆盖旧 Key 的 Rust 测试**

在 `src-tauri/src/ai/mod.rs` 的 `secret_tests` 中增加失败 Provider 和两个测试：

```rust
struct RejectingProvider {
    descriptor: AiProviderDescriptor,
}

#[async_trait]
impl AiProvider for RejectingProvider {
    fn descriptor(&self) -> &AiProviderDescriptor { &self.descriptor }

    async fn complete(
        &self,
        _model_id: &str,
        _request: &AiRequest,
        _api_key: &str,
    ) -> Result<AiResponse, AiError> {
        Err(AiError::new(AiErrorCode::AuthenticationFailed, "invalid key"))
    }
}

#[test]
fn validate_and_set_secret_persists_only_after_provider_success() {
    let store = Arc::new(FakeSecretStore::default());
    let service = AiService::builder()
        .register(Arc::new(CapturingProvider::deepseek()))
        .build().unwrap();
    let state = AiState::new(service, store.clone());
    tauri::async_runtime::block_on(state.validate_and_set_secret(
        "deepseek", "deepseek-v4-flash", "new-valid-key",
    )).unwrap();
    assert_eq!(store.get_for_provider("deepseek").unwrap(), "new-valid-key");
}

#[test]
fn validate_and_set_secret_failure_preserves_the_previous_secret() {
    let store = Arc::new(FakeSecretStore::default());
    store.set("deepseek", "existing-key").unwrap();
    let provider = RejectingProvider {
        descriptor: CapturingProvider::deepseek().descriptor,
    };
    let service = AiService::builder().register(Arc::new(provider)).build().unwrap();
    let state = AiState::new(service, store.clone());
    let error = tauri::async_runtime::block_on(state.validate_and_set_secret(
        "deepseek", "deepseek-v4-flash", "invalid-new-key",
    )).unwrap_err();
    assert_eq!(error.code, AiErrorCode::AuthenticationFailed);
    assert_eq!(store.get_for_provider("deepseek").unwrap(), "existing-key");
}
```

- [ ] **Step 2: 运行聚焦测试并确认缺少方法**

Run: `cargo test --manifest-path src-tauri/Cargo.toml validate_and_set_secret --lib`

Expected: FAIL，提示 `AiState` 不存在 `validate_and_set_secret`。

- [ ] **Step 3: 实现原子方法和清零参数的 Tauri 命令**

在 `AiState` 中增加：

```rust
pub(crate) async fn validate_and_set_secret(
    &self,
    provider_id: &str,
    model_id: &str,
    api_key: &str,
) -> Result<(), AiError> {
    self.service.ensure_model(provider_id, model_id)?;
    if api_key.trim().is_empty() {
        return Err(AiError::new(
            AiErrorCode::NotConfigured,
            "AI provider key cannot be blank",
        ));
    }
    let request = provider_validation_request();
    self.service
        .complete_with_key(provider_id, model_id, &request, api_key)
        .await?;
    self.secrets.set(provider_id, api_key)
}
```

在 `secrets.rs` 增加：

```rust
#[tauri::command]
pub(crate) async fn ai_secret_validate_and_set(
    provider_id: String,
    model_id: String,
    mut api_key: String,
    state: State<'_, AiState>,
) -> Result<(), AiError> {
    let result = state
        .validate_and_set_secret(&provider_id, &model_id, &api_key)
        .await;
    api_key.zeroize();
    result
}
```

在 `src-tauri/src/lib.rs` 的 `tauri::generate_handler!` 中注册 `ai::secrets::ai_secret_validate_and_set`。

- [ ] **Step 4: 运行 Rust 聚焦测试和检查**

Run: `cargo test --manifest-path src-tauri/Cargo.toml validate_and_set_secret --lib && cargo check --manifest-path src-tauri/Cargo.toml`

Expected: 新增测试 PASS，`cargo check` 退出码为 0。

- [ ] **Step 5: 提交后端原子操作**

```bash
git add src-tauri/src/ai/mod.rs src-tauri/src/ai/secrets.rs src-tauri/src/lib.rs
git commit -m "feat: validate API keys before encrypted storage"
```

### Task 2: 前端凭据协调器与命令包装

**Files:**
- Modify: `src/ai/client.ts`
- Modify: `src/ai/providerCredential.ts`
- Create: `tests/ai/provider-credential.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `ensureAiVaultUnlocked(): Promise<boolean>`、Tauri 命令 `ai_secret_validate_and_set`。
- Produces: `validateAndSetProviderSecret(providerId, modelId, apiKey): Promise<void>`、`saveValidatedProviderCredential(input, dependencies): Promise<'saved' | 'cancelled'>`。

- [ ] **Step 1: 写凭据协调器失败测试**

创建 `tests/ai/provider-credential.test.ts`：

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { saveValidatedProviderCredential } from '../../src/ai/providerCredential.ts';

test('cancelled vault unlock does not validate or save the key', async () => {
  let calls = 0;
  const result = await saveValidatedProviderCredential(
    { providerId: 'deepseek', modelId: 'deepseek-v4-flash', apiKey: 'fixture' },
    {
      ensureUnlocked: async () => false,
      validateAndSet: async () => { calls += 1; },
    },
  );
  assert.equal(result, 'cancelled');
  assert.equal(calls, 0);
});

test('unlocked flow validates and stores exactly the selected values', async () => {
  const received: string[][] = [];
  const result = await saveValidatedProviderCredential(
    { providerId: 'qwen', modelId: 'qwen3.6-flash', apiKey: 'fixture-key' },
    {
      ensureUnlocked: async () => true,
      validateAndSet: async (...values) => { received.push(values); },
    },
  );
  assert.equal(result, 'saved');
  assert.deepEqual(received, [['qwen', 'qwen3.6-flash', 'fixture-key']]);
});
```

- [ ] **Step 2: 运行测试并确认导出缺失**

Run: `node --experimental-strip-types --test tests/ai/provider-credential.test.ts`

Expected: FAIL，提示 `saveValidatedProviderCredential` 未导出。

- [ ] **Step 3: 增加客户端命令包装和协调器**

在 `src/ai/client.ts` 增加：

```ts
export function validateAndSetProviderSecret(
  providerId: string,
  modelId: string,
  apiKey: string,
): Promise<void> {
  return invoke<void>('ai_secret_validate_and_set', { providerId, modelId, apiKey });
}
```

在 `src/ai/providerCredential.ts` 增加：

```ts
export interface SaveProviderCredentialInput {
  providerId: string;
  modelId: string;
  apiKey: string;
}

export interface SaveProviderCredentialDependencies {
  ensureUnlocked: () => Promise<boolean>;
  validateAndSet: (providerId: string, modelId: string, apiKey: string) => Promise<void>;
}

export async function saveValidatedProviderCredential(
  input: SaveProviderCredentialInput,
  dependencies: SaveProviderCredentialDependencies,
): Promise<'saved' | 'cancelled'> {
  if (!await dependencies.ensureUnlocked()) return 'cancelled';
  await dependencies.validateAndSet(input.providerId, input.modelId, input.apiKey);
  return 'saved';
}
```

把新测试加入 `package.json` 的 `test:fe` TypeScript 测试列表。

- [ ] **Step 4: 运行协调器测试和默认前端门禁**

Run: `node --experimental-strip-types --test tests/ai/provider-credential.test.ts && npm run test:fe`

Expected: 新测试 PASS，完整前端测试无失败。

- [ ] **Step 5: 提交前端边界**

```bash
git add src/ai/client.ts src/ai/providerCredential.ts tests/ai/provider-credential.test.ts package.json
git commit -m "feat: coordinate validated API key storage"
```

### Task 3: 按选定视觉稿重构 AI 设置页

**Files:**
- Modify: `src/components/Settings.tsx`
- Modify: `tests/ai/settings-ui.test.mjs`

**Interfaces:**
- Consumes: `saveValidatedProviderCredential`、`validateAndSetProviderSecret`、`ensureAiVaultUnlocked`、现有保险库管理方法。
- Produces: 单动作 AI 凭据主页面、`aiView: 'main' | 'security'` 内容区状态、保险库安全子页面。

- [ ] **Step 1: 把设置页契约测试改为新交互并确认先失败**

在 `tests/ai/settings-ui.test.mjs` 删除独立保存/验证按钮和旧繁忙状态断言，增加：

```js
test('AI credential setup exposes one atomic save-and-validate action', () => {
  assert.match(settingsSource, /handleSecretSaveAndValidate/);
  assert.match(settingsSource, /saveValidatedProviderCredential\(\{/);
  assert.match(settingsSource, /validateAndSet: validateAndSetProviderSecret/);
  assert.match(settingsSource, />保存并验证</);
  assert.doesNotMatch(settingsSource, />验证连接</);
});

test('failed or cancelled credential setup keeps the editable key', () => {
  const handler = settingsSource.slice(
    settingsSource.indexOf('const handleSecretSaveAndValidate'),
    settingsSource.indexOf('const handleSecretDelete'),
  );
  assert.match(handler, /if \(result === 'cancelled'\) return/);
  assert.match(handler, /setSecretInput\(''\)/);
  assert.doesNotMatch(handler, /finally[\s\S]*?setSecretInput\(''\)/);
});

test('AI settings keep vault management behind a dedicated security subview', () => {
  assert.match(settingsSource, /useState<'main' \| 'security'>\('main'\)/);
  assert.match(settingsSource, /管理安全设置/);
  assert.match(settingsSource, /aiView === 'security'/);
  assert.match(settingsSource, /返回 AI 设置/);
});
```

Run: `node --test tests/ai/settings-ui.test.mjs`

Expected: FAIL，提示新处理器、单按钮或安全子页缺失。

- [ ] **Step 2: 合并凭据状态并实现原子处理器**

在 `Settings.tsx` 使用：

```ts
type CredentialBusy = 'saving-and-validating' | 'deleting' | null;
const [aiView, setAiView] = useState<'main' | 'security'>('main');

const handleSecretSaveAndValidate = async () => {
  if (!currentProvider || !currentModelId || aiControlsDisabled || !secretInput.trim()) return;
  if (credentialBusy !== null || credentialBusyRef.current !== null) return;
  const operationId = ++credentialOperationRef.current;
  credentialBusyRef.current = 'saving-and-validating';
  setCredentialBusy('saving-and-validating');
  setCredentialMessage(null);
  try {
    const result = await saveValidatedProviderCredential(
      {
        providerId: currentProvider.id,
        modelId: currentModelId,
        apiKey: secretInput.trim(),
      },
      {
        ensureUnlocked: ensureAiVaultUnlocked,
        validateAndSet: validateAndSetProviderSecret,
      },
    );
    if (result === 'cancelled') return;
    if (operationId !== credentialOperationRef.current) return;
    setSecretInput('');
    setCredentialStatus('configured');
    setCredentialMessage('API Key 已保存并验证');
  } catch (error) {
    if (operationId === credentialOperationRef.current) {
      setCredentialMessage(aiErrorMessage(error));
    }
  } finally {
    if (operationId === credentialOperationRef.current) {
      credentialBusyRef.current = null;
      setCredentialBusy(null);
    }
  }
};
```

请求开始后切换服务商仍递增 `credentialOperationRef`；模型和服务商在繁忙时禁用，迟到结果不得落入新上下文。

- [ ] **Step 3: 实现选定主页面布局**

按视觉稿使用两列“服务商与模型”、单行 API Key 与主按钮、原有“自动命名”和底部保险库状态。关键结构：

```tsx
<SectionTitle title="服务商与模型" />
<div className="grid grid-cols-2 gap-6 border-b border-gray-200 pb-5 dark:border-[#333]">
  <SettingField label="AI 服务商">{providerSelect}</SettingField>
  <SettingField label="AI 模型">{modelSelect}</SettingField>
</div>
<SectionTitle title="凭据" />
<div className="flex gap-3">
  {apiKeyInput}
  <FocusSafeButton onClick={() => void handleSecretSaveAndValidate()}>
    {credentialBusy === 'saving-and-validating' ? '正在验证…' : '保存并验证'}
  </FocusSafeButton>
</div>
<p>首次保存或保险库被锁定时，将请求保险库密码；验证通过后自动加密保存。</p>
```

底部状态行显示检查中、未创建、已锁定或已解锁，提供“管理安全设置”。不得显示真实 Key 或由真实 Key 派生的掩码。

- [ ] **Step 4: 把现有保险库操作移动到安全子页面**

`aiView === 'security'` 时渲染返回按钮和现有保险库控件：

```tsx
<FocusSafeButton onClick={() => setAiView('main')}>
  <ChevronLeft className="h-4 w-4" />
  返回 AI 设置
</FocusSafeButton>
<SectionTitle title="AI 保险库" />
```

复用锁定/创建/解锁、修改密码和二次确认重置逻辑；切换设置分类或关闭设置时恢复 `aiView = 'main'`。

- [ ] **Step 5: 运行聚焦测试和构建**

Run: `node --test tests/ai/settings-ui.test.mjs && npm run build:fe`

Expected: 设置页测试 PASS，TypeScript 和 Vite 构建退出码为 0；只允许既有外部模块和大 chunk 警告。

- [ ] **Step 6: 提交设置页重构**

```bash
git add src/components/Settings.tsx tests/ai/settings-ui.test.mjs
git commit -m "feat: simplify API key settings flow"
```

### Task 4: 视觉 QA、完整回归与交付检查

**Files:**
- Modify: `design-qa.md`

**Interfaces:**
- Consumes: 用户选定的第三版视觉稿、运行中的本地 BinBot Editor 设置页。
- Produces: 对照视觉稿后的通过记录和可复核的最终提交状态。

- [ ] **Step 1: 捕获关键状态**

在 1440×1024 视口检查未配置、输入 Key、保存中、成功/失败、安全子页面和深色模式。只使用 `fixture-api-key`，不得在截图、日志或夹具中使用真实 Key。

- [ ] **Step 2: 做同屏参考图比较并修复差异**

把参考图和实现截图放入同一比较输入，检查弹窗外壳、两列选择器、单行 Key 与主按钮、分隔线、自动命名、底部保险库状态、浅色/深色对比、焦点、裁切和滚动。修复所有 P0/P1/P2 后重新比较。

- [ ] **Step 3: 更新 QA 记录**

在 `design-qa.md` 增加 `API Key save flow redesign` 小节，记录参考图、修复差异和 `final result: passed`。仍有 P0/P1/P2 时不得写 passed。

- [ ] **Step 4: 运行完整验证**

```bash
npm run test:fe
npm run build:fe
cargo test --manifest-path src-tauri/Cargo.toml ai:: --lib
cargo check --manifest-path src-tauri/Cargo.toml
git diff --check
```

Expected: 所有测试 0 failures，构建/检查退出码 0，`git diff --check` 无输出。

- [ ] **Step 5: 提交 QA 记录并检查状态**

```bash
git add design-qa.md
git commit -m "test: verify simplified API key settings"
git status --short
git log -5 --oneline
```

Expected: 工作区干净；日志包含后端原子保存、前端协调器、设置页重构和 QA 提交。
