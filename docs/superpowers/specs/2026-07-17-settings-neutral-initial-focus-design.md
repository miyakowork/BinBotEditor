# 设置弹窗中性初始焦点设计

## 问题

打开设置弹窗时，`Settings` 将关闭按钮作为 `useTemporaryFocus` 的 `initialFocusRef`。共享焦点钩子随后主动调用 `focus()`，导致 macOS WKWebView 立即显示关闭按钮的蓝色焦点框和“关闭 (Esc)”提示。

## 目标行为

- 设置弹窗打开时，不将任何可操作按钮显示为已选中或已聚焦。
- 弹窗仍在打开后拥有焦点，避免键盘事件落到背后的编辑器。
- `Esc` 继续关闭设置，`Tab` 继续在弹窗内循环，关闭后继续恢复先前的焦点。

## 实现设计

- 使用设置弹窗的根容器作为 `useTemporaryFocus` 的 `initialFocusRef`，不再为关闭按钮保留专用 ref。
- 弹窗根容器增加 `tabIndex={-1}`，使其可被程序聚焦，但不加入正常 Tab 顺序。
- 根容器不渲染焦点边框。第一次按 Tab 时，现有 `handleTemporaryFocusKeyDown` 将焦点移到弹窗内第一个可聚焦控件。
- 不修改 `useTemporaryFocus`、`FocusSafeButton` 或全局 `focus-visible` 样式，避免影响其他弹窗和键盘用户。

## 验证

- 增加设置 UI 合约测试，证明根容器是初始焦点目标，关闭按钮不再承担该职责。
- 保留共享焦点测试，覆盖 `Esc`、Tab 循环和关闭后恢复。
- 执行 `npm run test:fe`、`npm run test:focus-policy`、`npm run build:fe` 和 `git diff --check`。
