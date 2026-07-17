# Markdown 工具栏与实时预览迁移设计

## 目标

为 Markdown 文件提供与现有 JSON 工具栏同类的编辑区顶部工具栏，并将“实时预览”开关从底部状态栏完整迁移到新工具栏。

## 交互

- 当前激活文件的语言为 `markdown` 时，在编辑区顶部显示 Markdown 工具栏。
- 工具栏左侧显示 `MARKDOWN` 标识，其后只放置一个“实时预览”开关。第一版不增加格式化或其他 Markdown 操作。
- 实时预览开启时，按钮使用高亮状态并显示“已开启”；关闭时使用普通状态并显示“已关闭”。
- 点击按钮继续更新现有全局 `markdownLivePreview` 设置，并通过现有 CodeMirror compartment 立即切换当前 Markdown 编辑器的实时预览扩展。
- 从底部状态栏移除原“实时预览”按钮。状态栏仍保留文件状态、行列、编码和语言选择。

## 架构

- 新增独立 `MarkdownToolbar` 组件，与 `JsonToolbar` 平行，不引入过早的通用文档工具栏抽象。
- `MarkdownToolbar` 只接收 `livePreviewEnabled: boolean` 和 `onToggleLivePreview: () => void`，不直接读写 store，保持组件可测试。
- `Editor` 根据当前 tab 的 `language === 'markdown'` 渲染工具栏，并将切换回调连接到 `useSettingsStore.updateSetting`。
- JSON 工具栏的显示逻辑保持不变。在正常语言选择下，Markdown 与 JSON 工具栏互斥。

## 焦点与可访问性

- 工具栏操作使用 `FocusSafeButton` 和 `restoreFocus="editor"`，保持 macOS 轻点击及 CodeMirror 焦点恢复策略。
- 按钮通过 `aria-pressed` 暴露开关状态，并提供与当前状态一致的 `title`。
- 工具栏本身不抢占编辑器焦点，键盘激活仍只触发一次切换。

## 验证

- UI 合约测试覆盖 Markdown 文件的工具栏显示条件、开关状态、store 更新连线和底部状态栏入口移除。
- 焦点安全审计将 `MarkdownToolbar` 纳入普通操作界面，禁止回退到原生 `<button>`。
- 执行 `npm run test:fe`、`npm run test:focus-policy`、`npm run build:fe` 和 `git diff --check`。
