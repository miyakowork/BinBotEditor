# 重命名文件弹窗 AI 标题 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在所有文件重命名弹窗中增加基于当前文件内容生成完整文件名的 AI 标题操作，同时保持目录重命名和现有磁盘变更流程不变。

**Architecture:** 共享 `RenamePathDialog` 接收可选 `aiSource` 加载器并统一管理保险库解锁、AI 请求、迟到响应、进度和错误状态。标签页、文件树和编辑器只负责提供最新文件内容与语言；不提供 `aiSource` 的目录弹窗不会渲染 AI 功能。

**Tech Stack:** React 19、TypeScript、Zustand、Tauri API、Node.js test runner、Lucide React。

## Global Constraints

- 文件 AI 建议只填充输入框，必须由用户点击“重命名”后才执行原有磁盘或标签状态变更。
- 已打开文件必须优先使用编辑器状态中的最新内容；未打开文件只在用户点击 AI 标题后读取磁盘。
- 文件树目录重命名不显示 AI 标题入口。
- AI 失败不得关闭弹窗或阻止用户手动重命名。
- 弹窗关闭或请求失效后，迟到响应不得更新其他弹窗。
- 不新增第三方依赖，不改变 `renamePath`、`pathMutationCoordinator`、路径迁移或文件树刷新规则。

---

### Task 1: 共享重命名弹窗的 AI 生成能力

**Files:**
- Modify: `tests/ai/manual-entry-ui.test.mjs`
- Modify: `src/components/RenamePathDialog.tsx`

**Interfaces:**
- Consumes: `generateFilenameSuggestion(input): Promise<string>`、`ensureAiVaultUnlocked(): Promise<boolean>`、`useSettingsStore`、`useAiCatalogStore`、`aiFilenameErrorMessage(error): string`。
- Produces: `RenamePathAiSource`，其中 `load(): Promise<{ content: string; language: string }>`；`RenamePathDialogProps.aiSource?: RenamePathAiSource`。

- [ ] **Step 1: 写失败的共享弹窗测试**

在 `tests/ai/manual-entry-ui.test.mjs` 增加源代码契约测试：

```js
test('rename dialog generates an editable filename from an optional AI source', () => {
  assert.match(dialogSource, /export interface RenamePathAiSource[\s\S]*?load: \(\) => Promise<\{ content: string; language: string \}>/);
  assert.match(dialogSource, /aiSource\?: RenamePathAiSource/);
  assert.match(dialogSource, /ensureAiVaultUnlocked\(\)[\s\S]*?aiSource\.load\(\)[\s\S]*?generateFilenameSuggestion\(\{/);
  assert.match(dialogSource, /setName\(suggestion\)/);
  assert.match(dialogSource, />AI 标题</);
});

test('rename dialog keeps AI failures retryable and stale results inert', () => {
  assert.match(dialogSource, /aiRequestId\.current \+= 1/);
  assert.match(dialogSource, /if \(aiRequestId\.current !== requestId\) return/);
  assert.match(dialogSource, /aiFilenameErrorMessage\(generationError\)/);
  assert.match(dialogSource, /openSettings\('ai'\)/);
});

test('rename submission is blocked only while rename or AI generation is active', () => {
  assert.match(dialogSource, /const busy = renaming \|\| isGeneratingAi/);
  assert.match(dialogSource, /if \(busy\) return/);
  assert.match(dialogSource, /disabled=\{busy\}/);
});
```

- [ ] **Step 2: 运行测试并确认因功能缺失而失败**

Run: `node --test tests/ai/manual-entry-ui.test.mjs`

Expected: FAIL，提示 `RenamePathAiSource`、`AI 标题` 或 AI 生成调用不存在。

- [ ] **Step 3: 在共享弹窗中实现最小 AI 流程**

在 `src/components/RenamePathDialog.tsx` 导出并接收以下接口：

```ts
export interface RenamePathAiSource {
  load: () => Promise<{ content: string; language: string }>;
}

interface RenamePathDialogProps {
  currentName: string;
  suggestion?: string;
  aiSource?: RenamePathAiSource;
  parentPath: string;
  renaming: boolean;
  error: string | null;
  onConfirm: (newName: string) => void;
  onCancel: () => void;
}
```

增加 `isGeneratingAi`、`aiMessage`、`aiRequestId` 状态。组件卸载时递增请求标识。生成处理器必须在保险库解锁后按需加载内容，并使用请求开始时的 Provider/模型：

```ts
const handleGenerateAiTitle = async () => {
  if (!aiSource || catalogStatus !== 'ready' || isGeneratingAi) return;
  setIsGeneratingAi(true);
  setAiMessage({ tone: 'status', text: '正在解锁 AI 保险库…' });
  if (!await ensureAiVaultUnlocked()) {
    setIsGeneratingAi(false);
    setAiMessage(null);
    return;
  }

  const requestId = ++aiRequestId.current;
  const settings = useSettingsStore.getState().settings;
  setAiMessage({ tone: 'status', text: 'AI 正在分析文件内容并生成标题…' });
  try {
    const source = await aiSource.load();
    const suggestion = await generateFilenameSuggestion({
      providerId: settings.aiProviderId,
      modelId: settings.aiModelByProvider[settings.aiProviderId],
      language: source.language,
      currentName: name,
      content: source.content,
      maxChars: settings.aiFilenameMaxChars,
    });
    if (aiRequestId.current !== requestId) return;
    setName(suggestion);
    setValidationError(null);
    setAiMessage({ tone: 'success', text: 'AI 标题已生成，可继续调整。' });
  } catch (generationError) {
    if (aiRequestId.current !== requestId) return;
    const notConfigured = (generationError as { code?: string } | null)?.code === 'not_configured';
    setAiMessage({
      tone: 'error',
      text: aiFilenameErrorMessage(generationError),
      configure: notConfigured,
    });
  } finally {
    if (aiRequestId.current === requestId) setIsGeneratingAi(false);
  }
};
```

仅在 `aiSource` 存在时渲染带 `Sparkles` 图标的“AI 标题”按钮。生成期间使用 `const busy = renaming || isGeneratingAi` 禁止输入、再次生成和重命名提交，但取消按钮保持可用，以便关闭弹窗并使请求失效。错误消息使用 `role="alert"`，普通进度和成功消息使用 `role="status"`；配置缺失时渲染调用 `openSettings('ai')` 的按钮。

- [ ] **Step 4: 运行测试并确认通过**

Run: `node --test tests/ai/manual-entry-ui.test.mjs`

Expected: PASS。

- [ ] **Step 5: 提交共享弹窗能力**

```bash
git add src/components/RenamePathDialog.tsx tests/ai/manual-entry-ui.test.mjs
git commit -m "feat: add AI titles to rename dialog"
```

### Task 2: 标签页和编辑器传入最新文件内容

**Files:**
- Modify: `tests/ai/manual-entry-ui.test.mjs`
- Modify: `src/components/TabBar.tsx`
- Modify: `src/components/Editor.tsx`

**Interfaces:**
- Consumes: `RenamePathDialogProps.aiSource`、`useEditorStore.getState().tabs`。
- Produces: 标签页及编辑器重命名确认弹窗的 `aiSource.load()`，返回 `{ content: string; language: string }`。

- [ ] **Step 1: 写失败的已打开文件接线测试**

在 `tests/ai/manual-entry-ui.test.mjs` 读取 `TabBar.tsx`，并增加：

```js
test('tab and editor rename dialogs provide the latest in-memory file content', () => {
  assert.match(tabBarSource, /<RenamePathDialog[\s\S]*?aiSource=\{\{[\s\S]*?useEditorStore\.getState\(\)\.tabs/);
  assert.match(tabBarSource, /content: currentTab\.content,[\s\S]*?language: currentTab\.language/);
  assert.match(editorSource, /<RenamePathDialog[\s\S]*?aiSource=\{\{[\s\S]*?content: currentTab\.content,[\s\S]*?language: currentTab\.language/);
});
```

- [ ] **Step 2: 运行测试并确认接线尚不存在**

Run: `node --test tests/ai/manual-entry-ui.test.mjs`

Expected: FAIL，提示 `TabBar` 或 `Editor` 未传入 `aiSource`。

- [ ] **Step 3: 给标签页重命名弹窗提供实时内容**

把 `TabBar` 的待重命名状态扩展为 `{ tabId: string; path: string; name: string }`。打开弹窗时保存 `tabId`，并传入：

```tsx
aiSource={{
  load: async () => {
    const currentTab = useEditorStore.getState().tabs.find((tab) => tab.id === pendingRename.tabId);
    if (!currentTab || currentTab.path !== pendingRename.path) {
      throw new Error('文件状态已变化，请重新打开重命名弹窗');
    }
    return { content: currentTab.content, language: currentTab.language };
  },
}}
```

- [ ] **Step 4: 给编辑器确认弹窗提供实时内容**

在 `Editor` 的 `RenamePathDialog` 上传入加载器，并以 `pendingFilenameRename.tabId` 和路径校验目标未变化：

```tsx
aiSource={{
  load: async () => {
    const currentTab = useEditorStore.getState().tabs.find(
      (tab) => tab.id === pendingFilenameRename.tabId,
    );
    if (!currentTab || currentTab.path !== pendingFilenameRename.path) {
      throw new Error('文件状态已变化，请重新生成');
    }
    return { content: currentTab.content, language: currentTab.language };
  },
}}
```

- [ ] **Step 5: 运行测试并确认通过**

Run: `node --test tests/ai/manual-entry-ui.test.mjs`

Expected: PASS。

- [ ] **Step 6: 提交已打开文件接线**

```bash
git add src/components/TabBar.tsx src/components/Editor.tsx tests/ai/manual-entry-ui.test.mjs
git commit -m "feat: enable AI titles for open file renames"
```

### Task 3: 文件树按需加载内容并排除目录

**Files:**
- Modify: `tests/ai/manual-entry-ui.test.mjs`
- Modify: `src/components/FileTree.tsx`

**Interfaces:**
- Consumes: `readFile(path: string): Promise<string>`、`detectLanguage(path: string, content: string): string`、`RenamePathDialogProps.aiSource`。
- Produces: 文件树文件的惰性 `aiSource.load()`；目录对应 `aiSource={undefined}`。

- [ ] **Step 1: 写失败的文件树范围与内容来源测试**

在 `tests/ai/manual-entry-ui.test.mjs` 读取 `FileTree.tsx`，并增加：

```js
test('file-tree rename uses open content first and reads closed files lazily', () => {
  assert.match(fileTreeSource, /pendingRename\.is_dir \? undefined : \{/);
  assert.match(fileTreeSource, /useEditorStore\.getState\(\)\.tabs\.find[\s\S]*?tab\.path === pendingRename\.path/);
  assert.match(fileTreeSource, /return \{ content: openTab\.content, language: openTab\.language \}/);
  assert.match(fileTreeSource, /const content = await readFile\(pendingRename\.path\)/);
  assert.match(fileTreeSource, /language: detectLanguage\(pendingRename\.path, content\)/);
});
```

- [ ] **Step 2: 运行测试并确认文件树尚未提供 AI 上下文**

Run: `node --test tests/ai/manual-entry-ui.test.mjs`

Expected: FAIL，提示文件树惰性加载器不存在。

- [ ] **Step 3: 实现文件树文件的惰性加载器**

从 `../utils/fileOps` 导入 `readFile`，从 `../utils/languages` 导入 `detectLanguage`。在文件树的 `RenamePathDialog` 上增加：

```tsx
aiSource={pendingRename.is_dir ? undefined : {
  load: async () => {
    const openTab = useEditorStore.getState().tabs.find(
      (tab) => tab.path === pendingRename.path,
    );
    if (openTab) return { content: openTab.content, language: openTab.language };
    const content = await readFile(pendingRename.path);
    return {
      content,
      language: detectLanguage(pendingRename.path, content),
    };
  },
}}
```

该加载器只在用户点击 AI 标题时执行，因此关闭文件不会在打开重命名弹窗时产生磁盘读取。

- [ ] **Step 4: 运行 AI 与重命名相关前端测试**

Run: `node --test tests/ai/manual-entry-ui.test.mjs tests/path-rename-ui.test.mjs tests/ai/new-file-dialog.test.mjs`

Expected: PASS。

- [ ] **Step 5: 提交文件树接线**

```bash
git add src/components/FileTree.tsx tests/ai/manual-entry-ui.test.mjs
git commit -m "feat: enable AI titles for file tree renames"
```

### Task 4: 完整回归与静态验证

**Files:**
- Verify only: `src/components/RenamePathDialog.tsx`
- Verify only: `src/components/TabBar.tsx`
- Verify only: `src/components/FileTree.tsx`
- Verify only: `src/components/Editor.tsx`
- Verify only: `tests/ai/manual-entry-ui.test.mjs`

**Interfaces:**
- Consumes: Tasks 1-3 的最终实现。
- Produces: 可构建且通过现有前端回归套件的功能。

- [ ] **Step 1: 运行完整前端测试**

Run: `npm run test:fe`

Expected: 所有测试 PASS，无未处理异常。

- [ ] **Step 2: 运行前端生产构建**

Run: `npm run build:fe`

Expected: TypeScript 与 Vite 构建成功，无编译错误。

- [ ] **Step 3: 检查差异质量和范围**

Run: `git diff --check && git status --short && git diff --stat HEAD~3..HEAD`

Expected: `git diff --check` 无输出；变更只包含共享弹窗、三个调用入口、测试和本计划。

- [ ] **Step 4: 若验证产生必要修复，提交修复**

```bash
git add src/components/RenamePathDialog.tsx src/components/TabBar.tsx src/components/FileTree.tsx src/components/Editor.tsx tests/ai/manual-entry-ui.test.mjs
git commit -m "fix: finalize rename dialog AI title flow"
```

如果无需修复，则跳过本提交。
