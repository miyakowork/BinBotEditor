# BinBotEditor 官方网站

BinBotEditor 的中文产品官网。当前版本为 `v0.19.0`（Build 11），支持 macOS Apple Silicon 和 Windows x64。

在线访问：[https://miyakowork.github.io/BinBotEditorOfficialPage/](https://miyakowork.github.io/BinBotEditorOfficialPage/)

## 本地开发

```bash
npm install
npm run dev
```

默认开发地址为 `http://localhost:5173`。

## 验证

```bash
npm test -- --run
npm run build
```

生产构建输出到 `dist/`。网站为纯静态 React 应用，不依赖后端服务、远程图片或分析脚本。

## 当前范围

- 中文单页官网
- 30+ 种语言语法高亮，Markdown 代码与预览模式切换
- 新建标签页支持直接输入、粘贴文本和打开独立本地终端
- 8 项本地工具，包括 JSON 格式化、文本对比、时间戳转换、URL 编解码、Base64 编解码、正则测试、UUID 生成和颜色转换
- JSON 与 JSONC 语法诊断，深度解析与压缩复制保留大整数精度和重复键
- 文件树、多标签编辑、跨文件搜索、自动保存、外部修改检测与文件会话恢复
- 可选的 AI 文件命名，使用自备 API Key
- 官网提供 macOS 正式版下载，常见问题中提供 Windows x64 的 [GitHub Release 入口](https://github.com/miyakowork/BinBotEditorOfficialPage/releases/tag/v0.19.0)
- 桌面、平板和手机响应式布局

macOS 下载按钮指向 GitHub Release 中带版本号的 DMG。当前 macOS 安装包未经 Apple 公证，首次启动时可能需要在“隐私与安全性”中确认打开。

## 自动部署

推送到 `main` 后，GitHub Actions 会依次运行测试和生产构建，并在验证成功后自动发布到 GitHub Pages。也可以从仓库的 Actions 页面手动触发部署。
