# macOS 红绿灯垂直居中设计

## 目标

让 macOS 原生关闭、最小化和缩放按钮与顶部 `44px` 工具栏中的操作图标共享同一条垂直中心线，同时保持工具栏图标、标题和横向间距不变。

## 方案

工具栏继续由 React 和 Tailwind 渲染，保持 `h-11` 与 `items-center`。主窗口继续使用 Tauri 的 `TitleBarStyle::Overlay`，并在创建窗口时通过 Tauri 的 macOS `traffic_light_position` API 将原生红绿灯中心设置到工具栏中线 `y = 22px`。横向位置使用 macOS 标准左边距 `x = 14px`。

相比上移整个 Web 工具栏或手工操作 `NSWindow` 按钮 frame，这个方案只跨越必要的窗口边界，且由 Tauri 负责 HiDPI 坐标换算和三枚按钮的统一定位。

## 验证

- 增加源码级回归测试，锁定工具栏高度、Flex 垂直居中和原生红绿灯中心坐标。
- 运行前端测试、前端构建和 Rust 编译检查。
- 启动应用后截图，确认红绿灯与左侧图标中心线一致。
