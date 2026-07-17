# Markdown 工具栏侧栏模式迁移设计

## 目标

将 Markdown 文件的“文件树 / Outline”模式切换从侧边栏标题区域迁移到 Markdown 工具栏，并让隐藏侧边栏时的模式选择能够直接重新展开侧边栏。

## 交互

- Markdown 工具栏从左到右排列为：`MARKDOWN` 标识、文件树、Outline、分隔线、实时预览。
- 文件树和 Outline 是互斥模式按钮，通过高亮状态和 `aria-pressed` 表示当前模式。
- 点击任一模式都会保存选择；如果侧边栏当前隐藏，则同时将侧边栏展开。
- 重复点击当前模式不会关闭侧边栏，也不会改变模式。
- 选择文件树但未打开文件夹时，继续显示现有文件树空状态，不触发默认目录选择弹窗。
- 从 `FileTree` 和 `MarkdownOutline` 标题栏移除原切换控件，避免重复入口。
- Markdown 实时预览按钮的行为和状态保持不变。

## 状态与组件边界

- `App` 继续持有 `markdownSidebarMode`，并继续通过 `localStorage` 的 `markdownSidebarMode` 键持久化。
- `App` 的模式切换回调在保存模式后检查 `sidebarVisible`；仅在隐藏时调用现有 `toggleSidebar` 使其可见。
- `App` 将当前模式与切换回调传给 `Editor`，`Editor` 再传给 `MarkdownToolbar`。
- `MarkdownToolbar` 保持无 Store 依赖，只消费当前模式、模式切换回调、实时预览状态和实时预览回调。
- 不把模式迁移到全局 Store，也不把 Markdown 工具栏移出 `Editor`，避免扩大改动范围。

## 焦点与可访问性

- 文件树、Outline 和实时预览操作都使用 `FocusSafeButton` 与 `restoreFocus="editor"`。
- 文件树和 Outline 按钮分别提供明确的 `aria-label`、`title` 和 `aria-pressed`。
- 点击工具栏操作后恢复 CodeMirror 焦点，不引入新的自动聚焦行为。

## 验证

- UI 合约测试覆盖工具栏按钮顺序、模式高亮、属性传递和模式持久化。
- 测试覆盖隐藏侧边栏时自动展开，以及选择文件树时不触发默认目录选择流程。
- 测试确认 `FileTree` 与 `MarkdownOutline` 不再渲染 `SidebarModeToggle`。
- 执行 `npm run test:fe`、`npm run test:focus-policy`、`npm run build:fe` 和 `git diff --check`。
