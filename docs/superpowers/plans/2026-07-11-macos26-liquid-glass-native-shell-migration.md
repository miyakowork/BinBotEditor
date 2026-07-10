# macOS 26 液态玻璃原生外壳迁移实施计划

> **面向执行人员：** 必须使用 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans`，按任务逐项执行本计划。所有步骤使用复选框（`- [ ]`）跟踪状态。

**目标：** 在不重写 CodeMirror 编辑器内核的前提下，将 BinBot Editor 改造成 macOS 26 原生 SwiftUI/AppKit 应用，使用 Apple 官方 Liquid Glass，并保持现有编辑器视觉、动效与功能近乎 100% 不倒退。

**架构：** 采用“绞杀式迁移”：先用 SwiftUI/AppKit 宿主完整加载现有 Web 前端，再把 Tauri IPC 替换为 Swift ↔ JavaScript 消息桥，随后逐个把窗口、菜单、工具栏、侧边栏、设置和搜索迁移为原生 Liquid Glass。最终 WKWebView 只保留标签栏、CodeMirror、状态栏和 Markdown 实时预览组成的“编辑器岛”；旧 Tauri 应用一直保持可构建、可运行，直至全部门禁通过。

**技术栈：** macOS 26、Xcode 26、Swift 6.2、SwiftUI、AppKit、WebKit/WKWebView、SwiftPM、XCTest、React 18、TypeScript、Vite、CodeMirror 6、现有 Rust/Tauri 2（仅迁移期）。

## 全局约束

- 原生版本最低系统版本固定为 `macOS 26.0`；不在本计划中实现 macOS 10.15–15 降级样式。
- Liquid Glass 必须来自 SwiftUI/AppKit 系统 API；不得用 CSS `backdrop-filter` 冒充最终效果。
- CodeMirror、25 种语言定义、快捷键行为和 Markdown Live Preview 在完成 Editor Island 切分前不得重写。
- 编辑器正文保持不透明浅色/深色背景；Liquid Glass 只用于导航、控制和呈现层。
- SwiftUI 优先；只有 WebKit、文本系统、窗口、菜单和 responder chain 的明确缺口才使用 AppKit。
- 迁移期间 `npm run build` 和原 Tauri 应用必须持续可用。
- 删除 Tauri、Rust或旧 React UI 的动作只能发生在最终切换门禁之后。
- 用户数据必须迁移：主题、全部设置、自定义快捷键、侧边栏宽度、默认目录、标签页、活动标签、光标位置和未保存文件内容。
- 所有文件系统测试只操作 XCTest/Node 临时目录；不得读写用户真实项目目录。
- 每个任务先写失败测试，再写最小实现；每个任务独立提交。

---

## 目标仓库结构

```text
BinBotEditor/
├── native/
│   ├── Package.swift
│   ├── Sources/BinBotEditorNative/
│   │   ├── App/
│   │   │   ├── BinBotEditorNativeApp.swift
│   │   │   └── AppCommands.swift
│   │   ├── Models/
│   │   │   ├── EditorDocument.swift
│   │   │   ├── EditorSettings.swift
│   │   │   ├── FileTreeNode.swift
│   │   │   ├── SearchResult.swift
│   │   │   └── MigrationSnapshot.swift
│   │   ├── Stores/
│   │   │   ├── WorkspaceStore.swift
│   │   │   └── SettingsStore.swift
│   │   ├── Services/
│   │   │   ├── FileSystemService.swift
│   │   │   ├── SearchService.swift
│   │   │   ├── SessionService.swift
│   │   │   └── Bridge/
│   │   │       ├── BridgeMessage.swift
│   │   │       ├── NativeBridgeController.swift
│   │   │       └── EditorWebView.swift
│   │   ├── Views/
│   │   │   ├── MainWindowView.swift
│   │   │   ├── WorkspaceToolbar.swift
│   │   │   ├── FileSidebarView.swift
│   │   │   ├── EditorIslandView.swift
│   │   │   ├── GlobalSearchView.swift
│   │   │   └── SettingsView.swift
│   │   └── Resources/EditorWeb/
│   └── Tests/BinBotEditorNativeTests/
├── src/platform/
│   ├── HostBridge.ts
│   ├── TauriHostBridge.ts
│   └── WebKitHostBridge.ts
├── src/native-editor/
│   ├── main.tsx
│   ├── NativeEditorApp.tsx
│   └── bridge.ts
├── script/
│   ├── build_native_web.sh
│   ├── build_and_run.sh
│   └── verify_native_parity.sh
├── tests/native-migration/
├── docs/native-migration/
└── .codex/environments/environment.toml
```

## 稳定的跨层接口

这些名称在整个计划中固定，后续任务不得自行重命名。

```ts
export interface HostBridge {
  request<T>(method: HostMethod, params?: unknown): Promise<T>;
  on<T>(event: HostEvent, handler: (payload: T) => void): () => void;
  emit(event: HostEvent, payload?: unknown): Promise<void>;
}

export type HostMethod =
  | 'dialog.openFile' | 'dialog.openFolder' | 'dialog.saveFile'
  | 'file.read' | 'file.write' | 'file.create' | 'file.info' | 'file.reveal'
  | 'directory.list' | 'workspace.ensureDefaultFolder'
  | 'fonts.list' | 'search.files' | 'shortcuts.apply'
  | 'migration.persist' | 'event.emit';

export type HostEvent =
  | 'app.ready' | 'splash.status'
  | 'menu.newFile' | 'menu.openFile' | 'menu.openFolder'
  | 'menu.saveFile' | 'menu.saveAs' | 'menu.closeTab'
  | 'menu.find' | 'menu.replace' | 'menu.findInFiles'
  | 'menu.toggleTheme' | 'menu.settings'
  | 'editor.documentChanged' | 'editor.cursorChanged'
  | 'editor.dirtyChanged' | 'editor.activeTabChanged'
  | 'editor.requestSave';
```

```swift
enum BridgeMethod: String, Codable {
    case dialogOpenFile = "dialog.openFile"
    case dialogOpenFolder = "dialog.openFolder"
    case dialogSaveFile = "dialog.saveFile"
    case fileRead = "file.read"
    case fileWrite = "file.write"
    case fileCreate = "file.create"
    case fileInfo = "file.info"
    case fileReveal = "file.reveal"
    case directoryList = "directory.list"
    case ensureDefaultFolder = "workspace.ensureDefaultFolder"
    case fontsList = "fonts.list"
    case searchFiles = "search.files"
    case shortcutsApply = "shortcuts.apply"
    case migrationPersist = "migration.persist"
    case eventEmit = "event.emit"
}

struct BridgeRequest: Decodable {
    let id: UUID
    let method: BridgeMethod
    let params: JSONValue?
}

struct BridgeResponse: Encodable {
    let id: UUID
    let result: JSONValue?
    let error: BridgeError?
}
```

---

### 任务1：冻结一致性验收契约

**文件：**
- 新增：`docs/native-migration/parity-contract.md`
- 新增：`docs/native-migration/parity-manifest.json`
- 新增：`tests/native-migration/parity-contract.test.mjs`
- 修改：`package.json`

**接口：**
- 依赖：当前 UI组件、设置项、菜单、CodeMirror扩展、语言注册表和 Markdown装饰行为。
- 产出：`parity-manifest.json`，后续所有视觉、动效和功能门禁的唯一编号来源。

- [ ] **步骤1：编写必然失败的清单测试**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(
  new URL('../../docs/native-migration/parity-manifest.json', import.meta.url),
  'utf8',
));

test('native migration has explicit parity coverage', () => {
  assert.equal(manifest.platform, 'macOS 26.0');
  assert.deepEqual(manifest.scales, [2]);
  assert.deepEqual(manifest.windowSizes, ['800x600', '1200x800', 'fullscreen']);
  assert.ok(manifest.visualStates.length >= 18);
  assert.ok(manifest.motionFlows.length >= 8);
  assert.ok(manifest.functionalFlows.length >= 30);
  assert.equal(new Set(manifest.functionalFlows.map((x) => x.id)).size, manifest.functionalFlows.length);
});
```

- [ ] **步骤2：运行测试并确认失败**

运行：`node --test tests/native-migration/parity-contract.test.mjs`

预期：测试失败，因为 `parity-manifest.json` 尚不存在。

- [ ] **步骤3：编写一致性契约和清单**

清单必须包含以下准确的视觉状态：

```json
{
  "platform": "macOS 26.0",
  "scales": [2],
  "windowSizes": ["800x600", "1200x800", "fullscreen"],
  "visualStates": [
    "welcome-light", "welcome-dark", "workspace-light", "workspace-dark",
    "sidebar-expanded", "sidebar-hidden-folders", "tab-clean", "tab-dirty",
    "new-file-dialog", "default-folder-dialog", "global-search-empty",
    "global-search-results", "settings-editor", "settings-shortcuts",
    "language-picker", "tab-context-menu", "drag-overlay", "markdown-live-preview"
  ],
  "motionFlows": [
    "welcome-enter", "document-switch", "theme-dark-reveal", "theme-light-reveal",
    "dialog-open-close", "tooltip-enter", "sidebar-resize", "dirty-indicator-pulse"
  ],
  "functionalFlows": []
}
```

`functionalFlows` 必须包含使用以下准确编号的条目：

```text
shortcut.newFile, shortcut.openFile, shortcut.openFolder, shortcut.save,
shortcut.saveAs, shortcut.closeTab, shortcut.findInFiles, shortcut.toggleTheme,
shortcut.nextTab, shortcut.previousTab, shortcut.settings, shortcut.find,
shortcut.replace,
file.open, file.save, file.saveAs, file.create, file.reveal,
folder.open, folder.close, folder.lazyExpand, folder.showHidden,
folder.javaCompactPackages,
tab.open, tab.activate, tab.reuseExistingPath, tab.close, tab.closeOthers,
tab.closeAll, tab.closeSaved, tab.closeRight, tab.dirtyIndicator,
session.restoreFileTabs, session.restoreUntitled, session.restoreCursor,
session.restoreFolder, session.restoreActiveTab, session.restoreSidebarWidth,
session.defaultFolder, session.autoSave1s, session.autoSave5s,
search.folderScope, search.openTabsScope, search.caseInsensitive,
search.caseSensitive, search.groupByFile, search.limit2000, search.goToLine,
search.escapeDismiss, search.backdropDismiss,
editor.history, editor.foldGutter, editor.find, editor.drawSelection,
editor.dropCursor, editor.multipleSelections, editor.indentOnInput,
editor.syntaxHighlighting, editor.closeBrackets, editor.autocomplete,
editor.rectangularSelection, editor.crosshairCursor, editor.activeLine,
editor.activeLineGutter, editor.selectionMatches, editor.indentWithTab,
editor.wordWrap, editor.lineNumbers, editor.bracketMatching,
language.javascript, language.typescript, language.json, language.python,
language.java, language.markdown, language.html, language.css, language.cpp,
language.rust, language.php, language.sql, language.xml, language.yaml,
language.shell, language.go, language.ruby, language.swift, language.kotlin,
language.toml, language.properties, language.nginx, language.dockerfile,
language.diff, language.plaintext,
markdown.heading, markdown.strong, markdown.emphasis, markdown.strikethrough,
markdown.inlineCode, markdown.link, markdown.blockquote, markdown.fencedCode,
markdown.bullet, markdown.taskCheckbox, markdown.horizontalRule,
markdown.image, markdown.focusReveal
```

每个条目的结构固定为 `{ "id": "...", "owner": "legacy" | "native" | "editor-island" }`。新增任何编号时，必须同时更新本契约及其测试。

在 `parity-contract.md` 中，将每个视觉状态标记为以下两类之一：

- `legacy-locked`：必须与旧应用一致。
- `liquid-glass-intentional-delta`：遵循已批准的 macOS 26参考设计。

编辑器、标签栏、状态栏和 Markdown 渲染必须标记为 `legacy-locked`。工具栏、侧边栏容器、设置、搜索和呈现层必须标记为 `liquid-glass-intentional-delta`。

- [ ] **步骤4：增加测试命令并验证**

在 `package.json` 中加入 `"test:native-migration": "node --test tests/native-migration/*.test.mjs"`。

运行：`npm run test:native-migration`

预期：通过。

- [ ] **步骤5：提交**

```bash
git add package.json docs/native-migration tests/native-migration
git commit -m "test: define native migration parity contract"
```

---

### 任务2：引入宿主无关的前端桥接层

**文件：**
- 新增：`src/platform/HostBridge.ts`
- 新增：`src/platform/TauriHostBridge.ts`
- 新增：`src/platform/WebKitHostBridge.ts`
- 新增：`src/platform/index.ts`
- 新增：`tests/native-migration/host-bridge.test.mjs`
- 修改：`src/utils/fileOps.ts`
- 修改：`src/utils/shortcuts.ts`
- 修改：`src/utils/splash.ts`
- 修改：`src/App.tsx`

**接口：**
- 依赖：上文定义的 `HostBridge`、`HostMethod`、`HostEvent` 签名。
- 产出：`hostBridge`，它是前端调用 Tauri 或 WKWebView 宿主 API 的唯一入口。

- [ ] **步骤1：编写必然失败的源码边界测试**

```js
test('Tauri imports are isolated to TauriHostBridge', () => {
  const offenders = scanSourceFiles('src').filter(({ path, source }) =>
    source.includes('@tauri-apps/') && path !== 'src/platform/TauriHostBridge.ts'
  );
  assert.deepEqual(offenders, []);
});
```

辅助函数 `scanSourceFiles(root)` 必须递归读取 `.ts` 和 `.tsx` 文件，同时排除 `src/platform/TauriHostBridge.ts`。

- [ ] **步骤2：确认测试失败**

运行：`npm run test:native-migration`

预期：测试失败，并列出 `App.tsx`、`fileOps.ts`、`shortcuts.ts` 和 `splash.ts`。

- [ ] **步骤3：实现桥接器选择逻辑**

```ts
declare global {
  interface Window {
    webkit?: { messageHandlers?: { binbotBridge?: { postMessage(value: unknown): void } } };
    __binbotNativeBridge?: {
      resolve(id: string, result: unknown, error?: { code: string; message: string }): void;
      emit(event: HostEvent, payload: unknown): void;
    };
  }
}

export function createHostBridge(): HostBridge {
  return window.webkit?.messageHandlers?.binbotBridge
    ? new WebKitHostBridge()
    : new TauriHostBridge();
}

export const hostBridge = createHostBridge();
```

`WebKitHostBridge.request()` 必须生成 `crypto.randomUUID()`，在 `Map` 中保存成功或失败回调，发送 `{ id, method, params }`，并在收到响应后删除回调。`on()` 必须返回取消订阅函数。`TauriHostBridge` 必须把稳定的方法和事件映射到当前 Tauri的 `invoke`、对话框、`listen` 和 `emit` API。

`HostBridge.emit(event, payload)` 必须调用 `request<void>('event.emit', { event, payload })`。Tauri适配器负责把点分隔事件名转换为当前连字符事件名；WebKit适配器使用与其他方法相同的请求信封发送。

必须使用以下准确的 Tauri 事件映射，不得使用通用字符串替换：

```ts
const tauriEventNames: Record<HostEvent, string> = {
  'app.ready': 'app-ready',
  'splash.status': 'splash-status',
  'menu.newFile': 'menu-new-file',
  'menu.openFile': 'menu-open-file',
  'menu.openFolder': 'menu-open-folder',
  'menu.saveFile': 'menu-save-file',
  'menu.saveAs': 'menu-save-as',
  'menu.closeTab': 'menu-close-tab',
  'menu.find': 'menu-find',
  'menu.replace': 'menu-replace',
  'menu.findInFiles': 'menu-find-in-files',
  'menu.toggleTheme': 'menu-toggle-theme',
  'menu.settings': 'menu-settings',
  'editor.documentChanged': 'editor-document-changed',
  'editor.cursorChanged': 'editor-cursor-changed',
  'editor.dirtyChanged': 'editor-dirty-changed',
  'editor.activeTabChanged': 'editor-active-tab-changed',
  'editor.requestSave': 'editor-request-save',
};
```

- [ ] **步骤4：将所有现有调用统一路由到 `hostBridge`**

替换所有直接 Tauri 调用，但不得改变现有工具函数的导出签名。例如：

```ts
export async function readFile(path: string): Promise<string> {
  return hostBridge.request<string>('file.read', { path });
}

export async function listDirectory(path: string, showHidden = false): Promise<DirEntry[]> {
  return hostBridge.request<DirEntry[]>('directory.list', { path, showHidden });
}
```

保留 React组件正在使用的全部公开名称，确保本任务不会引入视觉变化。

- [ ] **步骤5：运行回归验证**

运行：`npm run test:native-migration && npm run test:fe && npm run build:fe`

预期：所有命令通过；Tauri生产构建仍能通过 `TauriHostBridge` 解析全部 API。

- [ ] **步骤6：提交**

```bash
git add src/platform src/utils src/App.tsx tests/native-migration
git commit -m "refactor: isolate desktop host bridge"
```

---

### 任务3：建立持久化迁移快照

**文件：**
- 新增：`src/utils/migrationSnapshot.ts`
- 新增：`tests/native-migration/migration-snapshot.test.mjs`
- 修改：`src/store/editorStore.ts`
- 修改：`src/store/settingsStore.ts`
- 修改：`src/App.tsx`
- 修改：`src-tauri/src/commands.rs`
- 修改：`src-tauri/src/lib.rs`

**接口：**
- 产出：模式版本为1的 `MigrationSnapshot`，持久化到 `~/Library/Application Support/com.binbot.editor/migration-v1.json`。
- 依赖：`hostBridge.request('migration.persist', snapshot)`。

- [ ] **步骤1：编写必然失败的序列化测试**

验证快照包含 `schemaVersion: 1`、主题、设置、侧边栏宽度、文件夹路径、活动标签索引、光标位置和未命名标签内容。验证磁盘文件标签只包含元数据，不重复保存完整文件内容。

- [ ] **步骤2：增加 TypeScript 快照构建器**

```ts
export interface MigrationSnapshot {
  schemaVersion: 1;
  theme: ThemeMode;
  settings: EditorSettings;
  sidebarWidth: number;
  session: {
    tabs: Array<{
      name: string;
      path: string | null;
      language: string;
      cursorLine: number;
      cursorCol: number;
      content?: string;
    }>;
    activeTabIndex: number;
    folderPath: string | null;
  };
}
```

在 `App.tsx` 中增加300毫秒防抖持久化，并在窗口关闭时立即刷新写入。

- [ ] **步骤3：增加 Tauri 持久化命令**

实现 `save_migration_snapshot(snapshot: serde_json::Value) -> Result<(), String>`。它必须创建 Application Support目录，先写入 `migration-v1.json.tmp`，调用 `sync_all`，再重命名为 `migration-v1.json`，完成原子替换。

- [ ] **步骤4：测试原子持久化**

增加 Rust测试，允许注入临时目标路径，验证 JSON有效，并确认成功后临时文件不存在。

运行：`cd src-tauri && cargo test migration_snapshot`

预期：通过。

- [ ] **步骤5：运行完整回归并提交**

```bash
npm run test:native-migration
npm run test:fe
cargo test --manifest-path src-tauri/Cargo.toml
git add src src-tauri tests/native-migration
git commit -m "feat: persist native migration snapshot"
```

---

### 任务4：搭建可复现的 SwiftPM macOS 26应用

**文件：**
- 新增：`native/Package.swift`
- 新增：`native/Sources/BinBotEditorNative/App/BinBotEditorNativeApp.swift`
- 新增：`native/Sources/BinBotEditorNative/Views/MainWindowView.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/AppSmokeTests.swift`
- 新增：`native/Sources/BinBotEditorNative/Resources/EditorWeb/.gitkeep`
- 新增：`script/build_native_web.sh`
- 新增：`script/build_and_run.sh`
- 新增：`.codex/environments/environment.toml`
- 新增：`native/Resources/Info.plist.template`
- 修改：`.gitignore`

**接口：**
- 产出：SwiftPM可执行产品 `BinBotEditorNative` 和 `dist-native/BinBot Editor.app`。

- [ ] **步骤1：编写必然失败的 Swift冒烟测试**

```swift
import Testing
@testable import BinBotEditorNative

@Test func nativeAppTargetsMacOS26() {
    #expect(NativeBuild.minimumSystemVersion == "26.0")
    #expect(NativeBuild.bundleIdentifier == "com.binbot.editor.native")
}
```

- [ ] **步骤2：创建 `Package.swift`**

使用 `// swift-tools-version: 6.2`、`.macOS(.v26)`、一个包含 `.copy("Resources/EditorWeb")` 的可执行目标和一个测试目标。不得增加第三方 Swift包。

忽略 `native/Sources/BinBotEditorNative/Resources/EditorWeb/` 中生成的子文件，但保留 `.gitkeep`；原生 Web资源必须始终由 `script/build_native_web.sh` 重新生成，不得提交。

- [ ] **步骤3：创建前台应用入口**

```swift
@main
struct BinBotEditorNativeApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup("BinBot Editor", id: "main") {
            MainWindowView()
                .frame(minWidth: 800, minHeight: 600)
        }
        .defaultSize(width: 1200, height: 800)
    }
}

enum NativeBuild {
    static let minimumSystemVersion = "26.0"
    static let bundleIdentifier = "com.binbot.editor.native"
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }
}
```

- [ ] **步骤4：创建统一的构建和运行入口**

`script/build_and_run.sh` must:

1. 只停止正在运行的原生 `BinBot Editor` 进程；
2. 调用 `script/build_native_web.sh`；
3. 运行 `swift build --package-path native`；
4. 组装 `dist-native/BinBot Editor.app`，设置 `CFBundleIdentifier=com.binbot.editor.native` 和 `LSMinimumSystemVersion=26.0`；
5. 复制图标和 EditorWeb资源；
6. 支持 `run`、`--debug`、`--logs`、`--telemetry`、`--verify`；
7. 使用 `/usr/bin/open -n` 启动。

并行迁移期间，默认脚本绝不能终止现有 Tauri `binbot-editor` 进程。

- [ ] **步骤5：配置 Codex运行操作**

```toml
# THIS IS AUTOGENERATED. DO NOT EDIT MANUALLY
version = 1
name = "BinBotEditor Native"

[setup]
script = ""

[[actions]]
name = "Run"
icon = "run"
command = "./script/build_and_run.sh"
```

- [ ] **步骤6：完成构建验证，但不宣称界面一致**

运行：`swift test --package-path native`

预期：通过。

运行：`./script/build_and_run.sh --verify`

预期：构建成功，且 `pgrep -x "BinBot Editor"` 能找到刚启动的原生应用。验证结束后，停止本次验证启动的进程。

- [ ] **步骤7：提交**

```bash
git add native script .codex/environments/environment.toml
git commit -m "build: scaffold native macOS 26 host"
```

---

### 任务5：在 WKWebView 中承载完整现有前端

**文件：**
- 新增：`native/Sources/BinBotEditorNative/Services/Bridge/BridgeMessage.swift`
- 新增：`native/Sources/BinBotEditorNative/Services/Bridge/NativeBridgeController.swift`
- 新增：`native/Sources/BinBotEditorNative/Services/Bridge/EditorWebView.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/BridgeMessageTests.swift`
- 修改：`native/Sources/BinBotEditorNative/Views/MainWindowView.swift`
- 修改：`script/build_native_web.sh`

**接口：**
- 依赖：发送到消息处理器 `binbotBridge` 的 JSON `BridgeRequest`。
- 产出：JavaScript回调 `window.__binbotNativeBridge.resolve(...)` 和 `window.__binbotNativeBridge.emit(...)`。

- [ ] **步骤1：编写必然失败的桥接编解码测试**

测试正确解码有效的 `file.read` 请求；对未知方法返回 `unsupported_method`；编码错误时不得泄露 Swift类型名称。

- [ ] **步骤2：实现强类型桥接消息**

实现 `JSONValue`、`BridgeMethod`、`BridgeRequest`、`BridgeResponse` 和 `BridgeError`。`JSONValue` 必须支持空值、布尔值、数字、字符串、数组和对象。

- [ ] **步骤3：实现 `EditorWebView`**

使用 `NSViewRepresentable` 封装 `WKWebView`。配置要求如下：

- 将 `NativeBridgeController` 注册到 `binbotBridge`；
- 仅在 DEBUG环境启用开发者功能；
- 加载包内 `EditorWeb/index.html`，并将读取权限限制在该目录；
- 测试环境使用非持久化网站数据仓库，生产环境使用默认数据仓库；
- 仅在承载完整旧界面期间将 WebView背景设为透明；
- 在拆除或析构时移除脚本消息处理器。

从首个宿主构建开始，`NativeBridgeController` 就必须处理 `event.emit`。它确认 `app.ready` 和 `splash.status`，把已注册的编辑器事件分派给闭包，并对未注册值返回 `unsupported_event`。这样可以在逐步增加其他原生服务期间保持事件处理强类型。

- [ ] **步骤4：将当前 Vite应用构建到原生资源目录**

`script/build_native_web.sh` 必须运行 `npm run build:fe`，替换 `native/Sources/BinBotEditorNative/Resources/EditorWeb`，并把 `dist/` 内容复制到该目录。缺少 `index.html` 时必须失败。

- [ ] **步骤5：验证完整前端渲染**

运行：`swift test --package-path native && ./script/build_and_run.sh --verify`

预期：桥接测试通过，原生宿主能够渲染现有欢迎页；此时尚未引入原生 Liquid Glass界面。

- [ ] **步骤6：提交**

```bash
git add native script
git commit -m "feat: host legacy frontend in native webview"
```

---

### 任务6：将 Tauri文件、搜索、字体和对话框服务迁移到 Swift

**文件：**
- 新增：`native/Sources/BinBotEditorNative/Models/FileTreeNode.swift`
- 新增：`native/Sources/BinBotEditorNative/Models/SearchResult.swift`
- 新增：`native/Sources/BinBotEditorNative/Services/FileSystemService.swift`
- 新增：`native/Sources/BinBotEditorNative/Services/SearchService.swift`
- 新增：`native/Sources/BinBotEditorNative/Services/DialogService.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/FileSystemServiceTests.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/SearchServiceTests.swift`
- 修改：`native/Sources/BinBotEditorNative/Services/Bridge/NativeBridgeController.swift`

**接口：**
- 产出：所有服务类 `HostMethod` 的异步处理器；`event.emit` 已由任务5处理，`migration.persist` 和 `shortcuts.apply` 分别由任务7和任务8完成。

- [ ] **步骤1：编写临时目录测试**

覆盖以下场景：

- 目录排在文件之前，同类名称按不区分大小写排序；
- 排除 `node_modules`、`.git`、`target`、`dist`、`__pycache__`、`.DS_Store`；
- 隐藏目录遵循 `showHidden`，隐藏文件保持当前行为；
- Java单子目录包链暴露 `compactName` 和 `deepPath`；
- 创建文件时拒绝覆盖；
- UTF-8读写可以完整往返；
- 搜索跳过排除或隐藏路径，遵守大小写设置，将单行截断到300字符，并限制为2000条结果。

- [ ] **步骤2：使用 actor隔离实现 `FileSystemService`**

```swift
actor FileSystemService {
    func read(path: String) throws -> String
    func write(path: String, content: String) throws
    func create(path: String, content: String) throws
    func info(path: String) throws -> FileInfo
    func listDirectory(path: String, showHidden: Bool) throws -> [FileTreeNode]
    func ensureDefaultFolder() throws -> String
    func reveal(path: String) async throws
    func listSystemFonts() async -> [String]
}
```

`reveal(path:)` 必须先在 actor内部验证路径，再在 `await MainActor.run` 中调用 `NSWorkspace.shared.activateFileViewerSelecting`。

使用 `CodingKeys` 保持以下序列化字段名不变：`is_dir`、`compact_name`、`deep_path`、`file_path`、`file_name`、`line_number`、`line_content`。

- [ ] **步骤3：实现可取消搜索**

`SearchService.search(rootPath:query:caseSensitive:)` 必须对每个目录和文件调用 `Task.checkCancellation()`，在自动释放池中读取文件，并在达到2000条结果时准确停止。

- [ ] **步骤4：实现主Actor对话框**

使用 `NSOpenPanel` 选择文件或文件夹，使用 `NSSavePanel` 执行另存为。用户取消时返回 `nil`，不得将取消编码为错误。

- [ ] **步骤5：将桥接方法路由到 Swift服务**

每个请求必须在主Actor上产生且仅产生一个响应。文件和搜索任务不得阻塞主Actor。

- [ ] **步骤6：验证一致性并提交**

运行：`swift test --package-path native`

预期：服务和桥接测试通过。

```bash
git add native
git commit -m "feat: port desktop services to swift"
```

---

### 任务7：导入用户状态并将 Swift设为唯一状态源

**文件：**
- 新增：`native/Sources/BinBotEditorNative/Models/MigrationSnapshot.swift`
- 新增：`native/Sources/BinBotEditorNative/Models/EditorDocument.swift`
- 新增：`native/Sources/BinBotEditorNative/Models/EditorSettings.swift`
- 新增：`native/Sources/BinBotEditorNative/Stores/WorkspaceStore.swift`
- 新增：`native/Sources/BinBotEditorNative/Stores/SettingsStore.swift`
- 新增：`native/Sources/BinBotEditorNative/Services/SessionService.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/MigrationTests.swift`
- 修改：`native/Sources/BinBotEditorNative/Views/MainWindowView.swift`
- 修改：`native/Sources/BinBotEditorNative/Services/Bridge/NativeBridgeController.swift`

**接口：**
- 产出：供全部原生视图共享的 `WorkspaceStore` 和 `SettingsStore` 可观察模型。

- [ ] **步骤1：编写迁移测试**

测试版本1快照完整导入、磁盘文件标签缺失、未命名内容保留、无效 JSON回退、设置默认值合并，以及第二次启动的幂等性。

- [ ] **步骤2：实现状态仓库**

```swift
@MainActor @Observable
final class WorkspaceStore {
    var documents: [EditorDocument] = []
    var activeDocumentID: UUID?
    var folderPath: String?
    var sidebarWidth: CGFloat = 240
    var sidebarVisible = true
    var globalSearchPresented = false
}

@MainActor @Observable
final class SettingsStore {
    var value: EditorSettings
    func update(_ mutate: (inout EditorSettings) -> Void)
    func resetShortcut(id: String)
    func resetAllShortcuts()
}
```

设置使用 `UserDefaults`，会话状态使用 Application Support中的版本化 JSON文件。写入必须防抖并采用原子替换。

- [ ] **步骤3：实现一次性迁移**

仅当 `native-migration-completed` 不存在时导入 `migration-v1.json`。导入成功后必须先持久化原生状态，再设置完成标记。绝不能删除源快照。

将 `migration.persist` 路由到 `SessionService.persistMigrationSnapshot(_:)`，使 WKWebView中承载的完整旧前端在切换到编辑器岛之前，持续写入同一版本化快照。

- [ ] **步骤4：验证并提交**

运行：`swift test --package-path native`

预期：通过。

```bash
git add native
git commit -m "feat: migrate workspace and settings state"
```

---

### 任务8：将窗口命令、菜单和快捷键迁移到 SwiftUI/AppKit

**文件：**
- 新增：`native/Sources/BinBotEditorNative/App/AppCommands.swift`
- 新增：`native/Sources/BinBotEditorNative/App/FocusedEditorActions.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/ShortcutRegistryTests.swift`
- 修改：`native/Sources/BinBotEditorNative/App/BinBotEditorNativeApp.swift`
- 修改：`native/Sources/BinBotEditorNative/Services/Bridge/NativeBridgeController.swift`

**接口：**
- 产出：原生“文件/编辑/视图”命令，以及发送给编辑器岛的事件。

- [ ] **步骤1：编写快捷键注册表测试**

断言10个可自定义快捷键以及固定的 `Command+,`、`Command+F`、`Command+H` 映射与 `src/utils/shortcuts.ts` 一致。

- [ ] **步骤2：实现 SwiftUI命令**

创建“文件、编辑、视图”命令组。通过聚焦编辑器动作路由撤销、重做、剪切、复制、粘贴、全选、查找和替换，确保 WebView第一响应者能够接收。菜单启用状态必须跟随活动文档和未保存状态。

- [ ] **步骤3：应用可自定义快捷键**

快捷键存储在 `SettingsStore` 中，更新前必须检查冲突。当 SwiftUI `keyboardShortcut` 无法安全表达已清除或动态绑定时，通过单一、窄边界的 `MenuShortcutController` 更新对应 `NSMenuItem.keyEquivalent` 和修饰键掩码。

完成 `shortcuts.apply` 桥接方法：解码与当前 Rust命令相同的“编号到加速键”映射，并原子更新 `SettingsStore` 与 `MenuShortcutController`。

- [ ] **步骤4：验证键盘行为**

先运行单元测试，再分别在完整旧 WebView和原生宿主中，人工验证 `parity-manifest.json` 中的每个快捷键编号。

- [ ] **步骤5：提交**

```bash
git add native
git commit -m "feat: add native commands and shortcuts"
```

---

### 任务9：构建 macOS 26液态玻璃窗口和工具栏

**文件：**
- 新增：`native/Sources/BinBotEditorNative/Views/WorkspaceToolbar.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/ToolbarActionTests.swift`
- 修改：`native/Sources/BinBotEditorNative/Views/MainWindowView.swift`

**接口：**
- 依赖：`WorkspaceStore`、`SettingsStore` 和原生应用动作。
- 产出：首个经过批准的 Liquid Glass视觉变化。

- [ ] **步骤1：编写动作路由测试**

验证工具栏动作对打开文件夹、新建文件、全局搜索、切换主题和设置分别只调用一次，并确保禁用状态与工作区状态一致。

- [ ] **步骤2：用原生工具栏替换 Web工具栏**

使用标准 `.toolbar` 项和 `ToolbarSpacer` 分组。不得绘制自定义背景。使用 SF Symbols，仅为活动或主要状态增加语义色；所有纯图标按钮必须提供无障碍标签和帮助文本。

- [ ] **步骤3：应用窗口行为**

保留逻辑标题 `BinBot Editor`、最小尺寸800×600、默认尺寸1200×800，并在首次启动时居中。首次启动后保留窗口恢复。即使视觉上隐藏标题，也必须保留逻辑标题供无障碍和菜单使用。

- [ ] **步骤4：只在必要位置增加自定义玻璃效果**

将相邻的自定义控件放入同一个 `GlassEffectContainer`；只有原生工具栏未覆盖的控件才能使用 `.glassEffect(.regular.interactive(), in: .capsule)`。不得玻璃化编辑器内容。

- [ ] **步骤5：执行视觉门禁**

在三种窗口尺寸下捕获 `workspace-light`、`workspace-dark` 和主题切换动效。验收时以 Liquid Glass参考图为准，不与旧工具栏像素比较。

- [ ] **步骤6：提交**

```bash
git add native
git commit -m "feat: adopt liquid glass window toolbar"
```

---

### 任务10：将文件侧边栏迁移为原生液态玻璃

**文件：**
- 新增：`native/Sources/BinBotEditorNative/Views/FileSidebarView.swift`
- 新增：`native/Sources/BinBotEditorNative/Views/FileTreeRow.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/FileSidebarModelTests.swift`
- 修改：`native/Sources/BinBotEditorNative/Views/MainWindowView.swift`

**接口：**
- 依赖：`FileSystemService.listDirectory`、`WorkspaceStore.folderPath` 和侧边栏设置。
- 产出：原生侧边栏的选择、展开和宽度状态。

- [ ] **步骤1：编写侧边栏模型测试**

覆盖懒加载展开、活动文件选择、隐藏项切换刷新、紧凑包显示、180–520宽度限制、设置更新后的展开状态保留，以及关闭文件夹行为。

- [ ] **步骤2：实现 `NavigationSplitView` 结构**

让侧边栏使用系统材质；不得在其后增加 `Color` 或自定义模糊。文件行保持自定义实现，确保缩进、图标、字体、活动状态和紧凑包分隔符符合旧版契约。

- [ ] **步骤3：保留鼠标和键盘行为**

支持单击打开或展开、方向键遍历、Return键打开、显示完整路径的提示以及无障碍标签。异步加载子项，并保留现有加载指示语义。

- [ ] **步骤4：执行视觉和功能门禁**

验证全部侧边栏功能流程，并在两种主题下捕获 `sidebar-expanded` 和 `sidebar-hidden-folders`。

- [ ] **步骤5：提交**

```bash
git add native
git commit -m "feat: migrate file sidebar to liquid glass"
```

---

### 任务11：迁移设置、搜索和呈现层

**文件：**
- 新增：`native/Sources/BinBotEditorNative/Views/SettingsView.swift`
- 新增：`native/Sources/BinBotEditorNative/Views/GlobalSearchView.swift`
- 新增：`native/Sources/BinBotEditorNative/Views/NewFileView.swift`
- 新增：`native/Sources/BinBotEditorNative/Views/DefaultFolderView.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/SettingsTests.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/GlobalSearchTests.swift`
- 修改：`native/Sources/BinBotEditorNative/App/BinBotEditorNativeApp.swift`

**接口：**
- 产出：原生 `Settings` 场景、搜索呈现层和文件/文件夹工作表。

- [ ] **步骤1：编写设置往返测试**

覆盖 `EditorSettings` 的所有字段、字体列表、范围限制、快捷键冲突拒绝、单项重置、全部重置，以及状态仓库重建后的持久化。

- [ ] **步骤2：实现独立设置场景**

使用 `Settings { SettingsView(...) }`，不得使用主窗口遮罩层。保留六个分类及全部现有标签和范围。优先使用标准控件并移除自定义不透明背景，让 macOS 26提供系统材质。

- [ ] **步骤3：编写并实现全局搜索测试**

使用可取消的250毫秒防抖。测试文件夹和已打开文件范围、大小写敏感、结果分组、2000条上限、Escape关闭，以及点击结果后打开文件并跳转到对应行。

- [ ] **步骤4：实现呈现层**

新建文件、默认文件夹和语言选择器使用原生工作表或弹出框。保留相同的验证与文案。使用系统呈现材质，不得叠加第二层模糊或遮罩。

- [ ] **步骤5：执行门禁并提交**

捕获全部设置、搜索和呈现层视觉状态，并验证每个流程。

```bash
git add native
git commit -m "feat: migrate settings search and sheets"
```

---

### 任务12：将 Web前端收缩为编辑器岛

**文件：**
- 新增：`src/native-editor/main.tsx`
- 新增：`src/native-editor/NativeEditorApp.tsx`
- 新增：`src/native-editor/bridge.ts`
- 新增：`vite.native.config.ts`
- 新增：`tests/native-migration/editor-island.test.mjs`
- 新增：`native/Sources/BinBotEditorNative/Views/EditorIslandView.swift`
- 修改：`script/build_native_web.sh`
- 修改：`src/components/Editor.tsx`
- 修改：`src/components/TabBar.tsx`
- 修改：`src/components/StatusBar.tsx`

**接口：**
- 依赖：Swift发出的文档、标签和设置命令。
- 产出：`editor.documentChanged`、`editor.cursorChanged`、`editor.dirtyChanged`、`editor.activeTabChanged` 事件，以及打开、关闭、查找、替换和跳转行命令处理器。

- [ ] **步骤1：编写必然失败的包边界测试**

断言原生编辑器入口导入 `TabBar`、`Editor` 和 `StatusBar`，且不导入 `Toolbar`、`FileTree`、`Settings`、`GlobalSearch`、`NewFileDialog`、`DefaultFolderDialog` 或 `WelcomeScreen`。

- [ ] **步骤2：提取状态适配器但不改变 CodeMirror配置**

保持 `Editor.tsx` 的基础扩展、语言隔间、主题、设置和 Markdown实时预览不变。引入可注入的文档与设置适配器，使 Tauri应用和编辑器岛能够复用同一组件。

- [ ] **步骤3：实现编辑器岛协议**

Swift负责标签元数据、文件路径和持久化；编辑期间的 CodeMirror实时状态由 JavaScript负责，并以防抖方式发送内容和光标更新。命令和事件必须携带单调递增的 `revision`，用于拒绝过期回显更新。

```ts
type EditorCommand =
  | { type: 'documents.replace'; revision: number; documents: BridgeDocument[]; activeID: string | null }
  | { type: 'document.goToLine'; revision: number; id: string; line: number }
  | { type: 'editor.find'; revision: number }
  | { type: 'editor.replace'; revision: number }
  | { type: 'settings.replace'; revision: number; settings: EditorSettings };
```

- [ ] **步骤4：只为原生资源构建编辑器岛**

`vite.native.config.ts` 必须输出稳定的相对资源路径。`script/build_native_web.sh` 必须同时运行旧版构建回归和原生编辑器构建，然后只把原生编辑器产物复制到 SwiftPM资源目录。

- [ ] **步骤5：执行编辑器一致性门禁**

对每个 `legacy-locked` 视觉或动效状态，以及每个编辑器或 Markdown功能流程，对比旧 Tauri应用和新编辑器岛。出现任何差异都将阻止任务13。

- [ ] **步骤6：提交**

```bash
git add src/native-editor src/components vite.native.config.ts tests/native-migration native script
git commit -m "feat: isolate codemirror editor island"
```

---

### 任务13：自动化最终一致性、性能和无障碍门禁

**文件：**
- 新增：`script/verify_native_parity.sh`
- 新增：`native/Tests/BinBotEditorNativeTests/ImageDiffTests.swift`
- 新增：`native/Tests/BinBotEditorNativeTests/PerformanceTests.swift`
- 新增：`docs/native-migration/final-verification.md`
- 修改：`package.json`

**接口：**
- 产出：唯一且确定性的 `npm run verify:native` 发布门禁。

- [ ] **步骤1：实现验证命令**

增加：

```json
"verify:native": "bash script/verify_native_parity.sh"
```

脚本必须按以下顺序执行：

```bash
npm run test:native-migration
npm run test:fe
npm run build:fe
cd src-tauri && cargo test
cd ../native && swift test
```

脚本必须在首次失败时停止，默认情况下不得启动任何一个应用。

- [ ] **步骤2：增加确定性图像比较**

基于 CoreGraphics实现已存储 PNG图像对的差异比较。对于 `legacy-locked`，要求尺寸完全一致，且至少99.9%的像素在每通道差值2以内。Liquid Glass状态使用相同阈值与已批准的原生参考图比较，不得与旧 UI截图比较。

- [ ] **步骤3：增加性能预算**

在同一台 Apple Silicon设备上测量并强制执行：

- cold launch to interactive: ≤ 2.0 seconds;
- 10 MB text file open: ≤ 1.5 seconds;
- global search cancellation observed within 150 ms;
- 60-second idle CPU average < 2%;
- editor typing p95 event-to-render < 16.7 ms;
- no main-thread file traversal longer than 50 ms.

- [ ] **步骤4：增加无障碍和输入验收清单**

`final-verification.md` 必须记录 VoiceOver名称、全键盘控制、减少动态效果、增强对比度、浅色/深色、中文拼音组合输入、表情符号、死键、拖放和外接显示器检查。

- [ ] **步骤5：运行门禁并提交**

运行：`npm run verify:native`

预期：通过。在 `final-verification.md` 中记录设备型号、macOS构建版本和 WebKit构建版本。

```bash
git add script native docs/native-migration package.json
git commit -m "test: enforce native release parity gates"
```

---

### 任务14：切换打包入口但暂不进行破坏性清理

**文件：**
- 修改：`script/build_and_run.sh`
- 修改：`native/Resources/Info.plist.template`
- 新增：`docs/native-migration/cutover-runbook.md`
- 不得删除：`src-tauri/`、旧版 `src/App.tsx`、旧版 Vite入口

**接口：**
- 产出：使用 `com.binbot.editor` 包标识的候选版本，以及回滚说明。

- [ ] **步骤1：编写切换运行手册**

包含准确的备份位置、迁移快照验证、临时签名验证、旧应用包恢复和用户数据回滚。明确旧 Tauri源码至少保留一个完整的原生稳定版本周期。

- [ ] **步骤2：修改原生发布标识**

只有任务13通过后，才能将待发布版本的包标识从 `com.binbot.editor.native` 改为 `com.binbot.editor`。DEBUG构建继续使用 `.native`，确保验证期间两个应用都可安装。

- [ ] **步骤3：构建并检查候选版本**

运行发布构建，检查 `Info.plist`、权限声明和链接框架，然后使用以下命令生成可在本机测试的候选版本：

```bash
codesign --force --deep --sign - "dist-native/BinBot Editor.app"
codesign --verify --deep --strict --verbose=2 "dist-native/BinBot Editor.app"
```

仓库尚未定义签名身份和发布渠道，因此分发签名及公证不在本迁移计划范围内。本次切换不得同时引入 App Sandbox。

- [ ] **步骤4：执行回滚演练**

验证旧 Tauri DMG能够重新安装，并能读取未被修改的迁移快照和用户文件。将结果记录到运行手册。

- [ ] **步骤5：提交**

```bash
git add script native docs/native-migration
git commit -m "release: prepare native macOS cutover"
```

---

## 里程碑与工期估算

| 里程碑 | 任务 | 退出门禁 | 估算 |
|---|---:|---|---:|
| M0 — 契约与安全网 | 1–3 | 一致性清单、宿主抽象、持久化快照 | 2–3周 |
| M1 — 原生宿主 | 4–7 | 现有界面在 Swift宿主内运行，并使用 Swift服务和状态 | 3–4周 |
| M2 — 液态玻璃外壳 | 8–11 | 原生菜单、工具栏、侧边栏、设置和搜索 | 4–6周 |
| M3 — 编辑器岛 | 12 | 仅含 CodeMirror的包通过 `legacy-locked` 门禁 | 2–3周 |
| M4 — 发布资格 | 13–14 | 自动化门禁、临时签名候选版本和回滚演练 | 2–3周 |

总计：一名有经验的 macOS/Web工程师需要 **13–19工程人周**。两名工程师可以缩短日历时间，但桥接、状态所有权和编辑器岛任务仍有部分串行依赖。

## 继续或停止决策门禁

1. **任务3之后：** 如果旧应用无法持久化完整且可恢复的迁移快照，立即停止。
2. **任务6之后：** 如果 Swift服务在紧凑包或搜索语义上与 Rust行为不同，立即停止。
3. **任务9之后：** 先评审真实 Liquid Glass工具栏，再迁移其余外壳。
4. **任务11之后：** 如果无障碍或交互体验弱于旧应用，停止扩大原生界面范围。
5. **任务12之后：** 任何 `legacy-locked` 编辑器岛状态未达到一致性阈值时，不得切换。
6. **任务13之后：** 只有 `npm run verify:native` 完整通过，才允许进入发布打包。

## 明确不在范围内

- 使用 `TextEditor`、`NSTextView` 或 TextKit重新实现 CodeMirror。
- 在迁移期间增加新的编辑器功能。
- 让原生目标支持 Windows或 Linux。
- 让原生目标支持 macOS 26之前的版本。
- 使用玻璃效果重新设计编辑器正文。
- 在首个原生版本中删除 Tauri实现。
- App Store打包、Developer ID分发签名和公证。
