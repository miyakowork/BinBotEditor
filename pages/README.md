# BinBotEditor 官方网站

BinBotEditor 的中文产品官网。当前版本为 `v0.25.0`（Build 18），支持 macOS Apple Silicon 和 Windows x64。

访问 [BinBotEditor 官网](https://miyakowork.github.io/BinBotEditor/) 或从 [GitHub Releases](https://github.com/miyakowork/BinBotEditor/releases/latest) 直接下载安装包，无需登录。

官网源码位于主仓库的 `pages/`，依赖和构建产物独立。

## 本地开发

```bash
cd pages
npm ci
npm run dev
```

默认开发地址为 `http://localhost:5173/BinBotEditor/`。

## 验证

```bash
npm test -- --run
npm run build
```

生产构建输出到 `dist/`。网站为纯静态 React 应用，不依赖后端服务、远程图片或分析脚本。

## 当前范围

- 中文单页官网
- 30+ 种语言语法高亮，Markdown 源码与预览模式切换
- 在「设置 → 快捷键 → 全局快捷键」中自定义呼出或隐藏编辑器的组合键，默认未绑定，仅在应用运行时生效
- 在文本编辑区标签栏右侧切换自动换行，与设置双向同步，不会写入换行符
- 新建标签页提供文本编辑器、终端和工具三个入口，支持键盘选择、直接输入和粘贴文本
- 在行号右侧悬停查看可折叠范围，点击高亮区域即可折叠或展开
- 光标所在代码块的缩进参考线自动高亮，方便辨认嵌套对象和数组的起止位置
- 在新建标签选择页粘贴完整的 JSON 对象或数组时，按缩进设置自动排版并回到左上角。保留大整数、重复键和原有转义写法，JSONC 保留原文
- 终端默认加载用户环境，可切换至隔离环境。macOS 支持 zsh、Bash 和 fish，Windows 支持 Windows PowerShell 和 PowerShell 7
- 终端可左右或上下分屏，支持命令与关键词高亮、搜索、文件跳转和命令区块
- 进入终端时自动收起侧边栏，打开 Markdown 时默认展开 Outline 大纲，切回普通文件后恢复侧边栏原来的显示状态
- 8 项本地工具，包括 JSON 格式化、文本对比、时间戳转换、URL 编解码、Base64 编解码、正则测试、UUID 生成和颜色转换
- JSON 与 JSONC 语法诊断，深度解析与压缩复制保留大整数精度和重复键
- 文件树、多标签编辑、跨文件搜索、自动保存、外部修改检测与文件会话恢复
- 官网提供 macOS 正式版下载，常见问题中提供 Windows x64 的 [GitHub Release 入口](https://github.com/miyakowork/BinBotEditor/releases/tag/v0.25.0)
- 桌面、平板和手机响应式布局

macOS 下载按钮指向 GitHub Release 中带版本号的 DMG。当前 macOS 安装包未经 Apple 公证，首次启动时可能需要在“隐私与安全性”中确认打开。

## 持续集成与部署

推送 `pages/` 或 `.github/workflows/deploy-pages.yml` 的变更到 `main` 后，GitHub Actions 会运行官网测试和生产构建。也可以从 Actions 手动触发。

在仓库的 Settings → Pages 中启用 GitHub Pages，并选择 GitHub Actions 为部署源。只有 `main` 分支通过测试和构建后，工作流才会将 `pages/dist/` 部署到 [官网](https://miyakowork.github.io/BinBotEditor/)。
