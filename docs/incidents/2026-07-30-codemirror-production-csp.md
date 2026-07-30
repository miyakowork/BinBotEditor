# CodeMirror 生产包样式被 CSP 拦截

日期：2026-07-30

## 影响

官网下载的 macOS 应用打开 SQL、JSON 等文件时，CodeMirror 的折叠栏、行号栏和正文不再横向排列，而是按 DOM 顺序纵向堆叠。短文件表现为正文整体下移，较长 JSON 则表现为编辑区空白、只剩零散折叠箭头。

文件内容、编码和语法解析均正常。状态栏能显示正确行数，辅助功能树也能读取完整正文。

## 根因

CodeMirror 通过 `style-mod` 在运行时创建 `<style>`，其中包含 `.cm-scroller { display: flex }`、gutter 布局、主题和语法高亮规则。

Tauri 的生产资产管线会自动收紧 CSP，为构建期已知的脚本和样式添加 hash/nonce。CodeMirror 的样式只在运行时生成，不在构建期资产集合中，因此发布包的 `tauri://` 页面拒绝应用该样式：

```text
Refused to apply a stylesheet because its hash, its nonce,
or 'unsafe-inline' does not appear in the style-src directive
of the Content Security Policy.
```

开发模式从 Vite URL 加载，不经过相同的生产资产 CSP 改写，所以开发版始终正常。这也是问题长期被误判为窗口显示时机、动画 transform 或机器差异的主要原因。

## 修复

仅禁止 Tauri 改写 `style-src`：

```json
"dangerousDisableAssetCspModification": ["style-src"]
```

原有 CSP 仍显式限定为 `style-src 'self' 'unsafe-inline'`。其他 CSP 指令继续由 Tauri 加固，没有全局关闭资产 CSP 修改。

## 验证

修复必须在 `tauri://` 自定义协议下验证，Vite 开发窗口或普通浏览器不能作为发布结论：

1. 构建生产前端。
2. 使用带 `tauri/custom-protocol` 的 `.app` 启动。
3. 打开多层 JSON 和多行 SQL。
4. 确认折叠栏、行号和正文横向对齐，语法高亮存在。
5. 打开 Web Inspector，确认不再出现 `Refused to apply a stylesheet`。

## 为什么排查很久

1. 最初只看到截图中的几何错位，没有读取生产包控制台。
2. 开发版和 Chromium 都正常，导致验证环境与用户实际下载包不一致。
3. v0.10.4 的隐藏窗口测量问题、v0.10.5 的 transform 祖先都是真实风险，但不是本次持续复现的根因。
4. 既有回归测试只检查源码结构，没有启动 `tauri://` 生产资产包，因此能通过测试但无法发现 CSP 拒绝。

## 后续规则

- 只在开发版正常，不能证明 Tauri 发布包正常。
- 遇到“DOM/辅助功能树有内容但屏幕布局异常”，先看生产包控制台中的 CSP 和样式加载错误。
- CodeMirror、Monaco 等运行时注入样式的组件，必须检查生产 CSP 兼容性。
- 每次编辑器渲染或 CSP 变更，都要执行一次 `tauri://` 打包应用冒烟验证。
- 根因未被真实发布路径复现并消除前，不宣称问题已经修复。
