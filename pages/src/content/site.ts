export interface CapabilityChapter {
  id: 'languages' | 'markdown' | 'json'
  index: string
  eyebrow: string
  title: string
  description: string
  metric: string
}

export interface ReleaseEntry {
  version: string
  date: string
  latest: boolean
  summary: string
  highlights: readonly string[]
}

export interface WorkflowItem {
  id: 'search' | 'tabs' | 'session'
  index: string
  title: string
  description: string
}

export const releaseStatus = {
  label: '下载 macOS 正式版',
  notice: 'v0.25.0 适用于 Apple Silicon，当前版本未经 Apple 公证。首次启动时可能需要在“隐私与安全性”中确认打开。',
  available: true,
  downloadUrl: 'https://github.com/miyakowork/BinBotEditor/releases/download/v0.25.0/BinBotEditor-0.25.0-macOS-arm64.dmg',
} as const

export const windowsReleaseUrl = 'https://github.com/miyakowork/BinBotEditor/releases/tag/v0.25.0'

export const navigationItems = [
  { label: '产品能力', href: '#capabilities' },
  { label: '工作流', href: '#workflow' },
  { label: '为 Mac 而生', href: '#mac' },
  { label: '版本更新', href: '#updates' },
  { label: '常见问题', href: '#faq' },
] as const

export const supportedLanguages = [
  'JavaScript', 'TypeScript', 'JSON', 'Python', 'Java', 'Markdown', 'HTML',
  'CSS', 'SCSS', 'Less', 'C', 'C++', 'Rust', 'PHP', 'SQL', 'XML', 'YAML',
  'Shell', 'Zsh', 'Fish', 'Makefile', 'Go', 'Ruby', 'Swift', 'Kotlin', 'TOML',
  'Properties', 'Nginx', 'Dockerfile', 'Diff', 'Plain Text',
] as const

export const capabilityChapters: readonly CapabilityChapter[] = [
  {
    id: 'languages', index: '01', eyebrow: '打开即懂',
    title: '30+ 种语言，打开即懂。',
    description: '从 TypeScript、Python 到 Kotlin、Dockerfile 与 Markdown，文件打开时即可获得准确的语法识别与高亮。',
    metric: '30+',
  },
  {
    id: 'markdown', index: '02', eyebrow: 'Markdown 工作流',
    title: '写好 Markdown，随时预览。',
    description: '在标签栏右侧切换自动换行和预览，用文档大纲定位章节。支持 GFM 和代码块高亮。',
    metric: 'MD',
  },
  {
    id: 'json', index: '03', eyebrow: 'JSON 编辑',
    title: 'JSON 不只是纯文本。',
    description: '格式化 JSON 和 JSONC，直接定位语法错误。深度解析和压缩复制都能保留大整数原值与重复键。',
    metric: '{}',
  },
]

export const releaseHistory: readonly ReleaseEntry[] = [
  {
    version: 'v0.25.0',
    date: '2026-12-25',
    latest: true,
    summary: '用全局快捷键呼出或隐藏编辑器，在标签栏右侧直接切换自动换行。',
    highlights: [
      '在「设置 → 快捷键 → 全局快捷键」中自定义组合键。默认未绑定，仅在应用运行时生效。新组合键有冲突时会保留原绑定。',
      '编辑器在前台时，按下快捷键即可隐藏窗口。在后台时，按下同一组键即可呼出。终端里的命令会继续运行。',
      '文本编辑区的「自动换行」开关与设置双向同步，只改变长行的显示方式，不会向文件写入换行符。',
      'Markdown 源码模式下，「自动换行」和「预览」开关并排显示。进入预览后只保留「预览」开关。窗口较窄时，开关会自动调整布局。',
      '版本升级至 0.25.0 · build 18。',
    ],
  },
  {
    version: 'v0.24.0',
    date: '2026-12-25',
    latest: false,
    summary: '缩进参考线会随光标高亮，让你一眼看清当前代码块从哪里开始、在哪里结束。',
    highlights: [
      '在多行 JSON 数组中，点击字段名或任一侧的方括号，就能看到连接首尾的绿色竖线。',
      '光标移入嵌套对象时，高亮会切换到内层，其他层级的参考线保持原色。',
      '折叠代码块时高亮线随之隐藏，展开后恢复。深色和亮色主题都支持。',
      '版本升级至 0.24.0 · build 17。',
    ],
  },
  {
    version: 'v0.23.0',
    date: '2026-12-25',
    latest: false,
    summary: '新建标签页换了新布局。折叠代码时，点击行号右侧的高亮区域就能收起整个代码块。',
    highlights: [
      '文本编辑器、终端和工具各有独立图标。可以用方向键选择、回车打开，也可以直接输入或粘贴文本。',
      '将鼠标移到行号右侧，查看代码块的起止位置。点击高亮区域的任意位置即可折叠，点击折叠行的同一区域即可展开。',
      '嵌套时优先折叠鼠标所在的内层代码块。重新展开外层后，内层原有的折叠状态仍会保留。',
      '移除 AI 文件命名、模型设置和密钥管理。手动保存和自动保存都保留原文件名。旧版的本地加密凭据文件会保留，本版不再读取。',
      '版本升级至 0.23.0 · build 16。',
    ],
  },
  {
    version: 'v0.22.0',
    date: '2026-12-25',
    latest: false,
    summary: '在新建标签选择页直接粘贴 JSON，编辑器会自动排版，方便从第一行开始阅读。',
    highlights: [
      '粘贴完整的 JSON 对象或数组时，编辑器会按你的缩进设置排版，并将光标和视图移回左上角。',
      '排版时保留大整数、重复键和原有转义写法。粘贴 JSONC 时保留原文。',
      '打开右键菜单时，侧边栏不再短暂消失。打开终端时，侧边栏仍会自动收起。',
      '折叠箭头移到行号右侧，标记空格的圆点颜色更淡。',
      '版本升级至 0.22.0 · build 15。',
    ],
  },
  {
    version: 'v0.21.0',
    date: '2026-12-24',
    latest: false,
    summary: '内置终端默认加载你的 Shell 配置，修复了部分命令在系统终端可用、在编辑器里却找不到的问题。',
    highlights: [
      'macOS 支持 zsh、Bash 和 fish，启动时读取登录配置，让自定义路径、别名和函数生效。',
      'Windows 支持 Windows PowerShell 和 PowerShell 7，按安装情况和个人配置选择版本，加载对应的 Profile。',
      '改善与高亮插件、自动建议和自定义提示符的兼容性，保留 Git 分支、命令区块和执行耗时。',
      '在「终端设置 → 启动环境」中，可从默认的「用户环境」切换到「隔离环境」，跳过个人启动脚本。切换只影响新建或重开的终端和分屏。',
      '版本升级至 0.21.0 · build 14。',
    ],
  },
  {
    version: 'v0.20.0',
    date: '2026-12-24',
    latest: false,
    summary: '在同一个标签页里分屏运行两个终端，一边查看服务日志，一边执行测试。',
    highlights: [
      '支持左右或上下分屏，两个终端独立运行。拖动分隔线即可调整大小。',
      '命令、参数和日志级别会以不同颜色显示。还可以为最多 16 个自定义关键词指定颜色。',
      '终端搜索支持区分大小写和正则表达式。按住 ⌘ 或 Ctrl 点击网址可打开网页，点击带行列号的文件路径可跳到对应位置。',
      '命令区块最多保留当前会话最近 100 条命令。可以折叠或复制输出、查看执行耗时，也可以确认后重新执行单行命令。',
      '标签切换、搜索面板展开和保存或复制后的反馈都加入了轻量动效，并遵循系统的「减少动态效果」设置。',
      '版本升级至 0.20.0 · build 13。',
    ],
  },
  {
    version: 'v0.19.1',
    date: '2026-12-24',
    latest: false,
    summary: '切换标签时，侧边栏会为终端让出空间，打开 Markdown 时则自动显示文档大纲。',
    highlights: [
      '新建或切回终端标签时，侧边栏自动收起。需要查看项目文件时，可以临时展开侧边栏。',
      '打开或切回 Markdown 文档时，左侧默认显示 Outline 大纲。可以手动切换到文件树或收起侧边栏，编辑时会保留当前选择。',
      '切回普通文件后，侧边栏恢复原来的显示状态，文件树中已展开的目录也会保留。',
      '版本升级至 0.19.1 · build 12。',
    ],
  },
  {
    version: 'v0.19.0',
    date: '2026-12-24',
    latest: false,
    summary: '新建标签页可以直接输入或粘贴文本，也能打开独立的本地终端，或从 8 项本地工具中选择一项。',
    highlights: [
      '在当前项目中打开终端，每个标签独立运行。macOS 使用 zsh，Windows 使用 PowerShell。终端默认跳过个人启动脚本，自定义别名和部分环境变量可能需要手动加载。',
      '8 项本地工具涵盖 JSON 格式化、文本对比、时间戳转换、URL 编解码、Base64 编解码、正则测试、UUID 生成和颜色转换。',
      '切换标签后仍按设置自动保存。保存期间继续输入会保留未保存标记，检测到外部修改时停止覆盖，退出前提示处理未保存的文件。',
      'JSON 深度解析和压缩复制保留大整数精度与重复键。粘贴以注释开头的 JSONC 也能识别。',
      '搜索结果可以跳回未命名标签。文件夹搜索补齐 JSONC、Kotlin、Swift 等类型，超过 2,000 条时提示结果未全部显示。',
      '版本升级至 0.19.0 · build 11。',
    ],
  },
  {
    version: 'v0.18.2',
    date: '2026-12-23',
    latest: false,
    summary: '侧边栏细节更新：移除无实际效果的「显示隐藏文件夹」眼睛按钮及相关设置，文件夹标题前新增文件夹图标并支持悬停查看完整路径。',
    highlights: [
      '移除侧边栏标题区的「显示隐藏文件夹」眼睛按钮，并移除设置面板同名开关及对应设置项；以 . 开头的隐藏目录仍保持默认不显示。',
      '侧边栏文件夹标题前新增 14px 文件夹图标，鼠标悬停标题可查看完整路径。',
      '版本升级至 0.18.2 · build 10。',
    ],
  },
  {
    version: 'v0.18.1',
    date: '2026-12-22',
    latest: false,
    summary: '粘贴识别与编辑器细节更新：空白未命名标签粘贴自动识别语言并更新后缀、行号常驻仅折叠箭头悬停显示、选区背景留白。',
    highlights: [
      '空白未命名标签中粘贴文本时自动识别语言并切换语法高亮，同时更新标签文件名后缀（支持 JS/TS、Python、Java、Kotlin、Go、Rust、C/C++、PHP、Ruby、Swift、Shell、SQL、HTML/XML、CSS/SCSS/Less、JSON/JSONC、YAML、TOML、Properties/INI、Nginx、Dockerfile、Makefile、Diff、Markdown 等）；已有内容的标签与已保存文件不受影响，从欢迎页粘贴新建标签同样带上识别出的后缀。',
      '编辑器行号常驻显示；仅折叠箭头所在列默认隐藏，鼠标悬停在行号栏时淡入（保留列宽占位不位移）；空白点与缩进参考线保持常显。',
      '选中文本背景向文字四周略微外扩并保留圆角，仍只高亮选中文本，不改变布局与光标位置。',
      '版本升级至 0.18.1 · build 9。',
    ],
  },
  {
    version: 'v0.18.0',
    date: '2026-12-21',
    latest: false,
    summary: '编辑器体验更新：悬停显示行号与缩进参考线、按文本高亮选区、Markdown 语法高亮与侧栏/预览开关调整、全语言品牌色文件图标。',
    highlights: [
      '行号栏、空白点与缩进参考线默认隐藏，鼠标悬停编辑区时淡入显示（行号栏保留宽度占位不位移）；空格渲染为低调小点并按 tabSize 绘制缩进参考线。',
      '选区改为只高亮每行实际选中的文本，不再出现整行通栏蓝色块，空白行与行尾不涂色；保留独立光标与辉光。',
      'Markdown：代码模式补齐语法配色（标题青、加粗橙、斜体蓝、链接蓝、代码绿）；「文件树 / Outline」分段移到侧边栏顶部；「代码 / 预览」改为内容区右上角悬浮的「预览」开关。',
      '30 种语言全部使用独立品牌色文件图标（文件树、标签页、状态栏与新建文件语言选择统一映射），补齐 C/C++、SQL、TOML、Properties、Nginx、Dockerfile、Diff、Makefile、.env 等类型。',
      '版本升级至 0.18.0 · build 8。',
    ],
  },
  {
    version: 'v0.17.1',
    date: '2026-12-21',
    latest: false,
    summary: '细节修复与视觉调整：应用图标占比调整、行号栏不透明修复、Markdown 预览全宽与顶栏精简。',
    highlights: [
      '应用图标调整为方案 2：机身 864×864、内部内容放大、提亮顶部边缘高光并收紧阴影，重新生成全平台图标。',
      '修复编辑器行号栏透明导致横向滚动时正文与行号重叠：行号栏改为不透明画布底色，当前行号格与当前行高亮一致。',
      'Markdown 预览模式改为全宽展示，代码块 / 表格 / 图片铺满主内容区；移除顶栏左侧的应用图标与软件名称，仅保留当前路径。',
      '版本升级至 0.17.1 · build 7。',
    ],
  },
  {
    version: 'v0.17.0',
    date: '2026-12-21',
    latest: false,
    summary: '新增亮色模式与多项编辑体验改进：冷灰日光主题单按钮切换、Markdown 代码 / 预览两态、Tab 实时让位拖动与侧边栏拖动调整。',
    highlights: [
      '新增方案 B「冷灰日光」亮色主题：顶栏单个图标按钮切换深色 / 亮色并记忆（localStorage binbot-theme），启动加载层按主题渲染避免闪黑闪白；CodeMirror、Markdown 预览、设置与欢迎页全部适配。',
      'Markdown 取消行内实时预览：工具条改为「代码 / 预览」两态切换，预览模式安全渲染标题、列表、任务项、代码块、表格、引用与图片。',
      '文件 Tab 拖动改为实时让位：ghost 跟随指针、其余标签 120ms 平移让出空隙，支持拖到末尾空白、Esc / 拖出取消与边缘自动滚动；侧边栏分隔线加宽命中区并可拖动 / 双击复位宽度。',
      '编辑器当前行改为灰白背景高亮并去掉绿色左边框，避免与绿色光标互相干扰；版本升级至 0.17.0 · build 6。',
    ],
  },
  {
    version: 'v0.16.0',
    date: '2026-12-21',
    latest: false,
    summary: '重新加入 JSON 格式化：支持带注释的 JSON（JSONC）、容错格式化与错误位置提示，保持安装包轻量。',
    highlights: [
      'JSON 工具栏新增「格式化」按钮：基于 jsonc-parser 的 token 级重排，保留注释、尾逗号、重复 key 与原始大整数字面量。',
      '支持带注释和尾逗号的 JSON / JSONC，.json 与 .jsonc 文件都会显示 JSON 工具栏；不把内容转换成 JS 对象，避免大整数精度丢失。',
      '局部语法错误也能格式化：仍会重排可识别内容，并在工具栏和编辑器内联波浪线提示行列与中文错误说明（缺少逗号、括号未闭合等 16 类）。',
      '保持轻量：仅新增约 9KB 的 jsonc-parser 依赖，安装包体积基本不变；版本升级至 0.16.0 · build 5。',
    ],
  },
  {
    version: 'v0.15.0',
    date: '2026-12-21',
    latest: false,
    summary: '移除全部离线格式化功能，只保留语法高亮、搜索、Markdown 预览与 JSON 工具，安装包大幅瘦身。',
    highlights: [
      '移除 Prettier、Ruff、ktfmt 等 14 种离线格式化引擎，以及编辑器内的格式化入口（右键菜单、Alt+Shift+F、JSON 工具栏格式化按钮）。',
      '删除 68MB 的 ktfmt jar、全部前端格式化资源（约 17MB）以及未使用的 Tauri 插件与 npm 依赖。',
      '保留 30+ 种语言语法高亮、Markdown 实时预览与大纲、JSON 其余工具、跨文件搜索、AI 命名与会话恢复；安装包体积显著缩小。',
      '版本升级至 0.15.0 · build 4。',
    ],
  },
  {
    version: 'v0.14.0',
    date: '2026-12-20',
    latest: false,
    summary: 'Kotlin 格式化改用系统 Java 运行时，安装包不再内置 JRE，macOS 与 Windows 安装包体积明显缩小。',
    highlights: [
      '移除随安装包分发的 82MB 裁剪 JRE 与 jlink 打包流程，macOS 与 Windows 安装包只保留平台无关的 ktfmt jar。',
      'Kotlin 格式化使用系统 Java 17+（优先 JAVA_HOME，其次 PATH）；未安装 Java 时其它 13 种格式化仍可离线使用，并会提示安装 Java 运行时。',
      'Windows 构建流程不再需要安装 JDK，下载包体积同步减小；版本升级至 0.14.0 · build 3。',
    ],
  },
  {
    version: 'v0.13.0',
    date: '2026-12-20',
    latest: false,
    summary: '新增 Windows 平台适配：窗口、快捷键、路径、字体、Kotlin 格式化与打包配置均支持 Windows。',
    highlights: [
      'macOS 专属窗口样式改为条件编译；Windows 使用原生深色标题栏并关闭原生拖拽拦截，保留前端 HTML5 文件拖拽打开。',
      'Windows 下快捷键统一显示 Ctrl / Shift / Alt，顶栏去掉 macOS 红绿灯占位；文件路径解析兼容反斜杠，文件关联启动参数进入待打开队列。',
      '系统字体扫描支持 Windows 字体目录；Kotlin 格式化在 Windows 使用 java.exe，打包脚本按宿主平台重新生成 JRE。',
      '打包目标改为 all：macOS 输出 DMG，Windows 输出 NSIS 安装包；v0.13.0 同时提供 macOS Apple Silicon 与 Windows x64 安装包。',
    ],
  },
  {
    version: 'v0.12.0',
    date: '2026-12-20',
    latest: false,
    summary: '启动流程重做：移除独立启动小窗，主窗口一启动就在窗口内显示简洁加载动画，就绪后直接进入编辑器。',
    highlights: [
      '不再创建独立的 516×356 启动小窗口；应用启动即打开 1200×800 主窗口，启动过程在窗口内完成。',
      '窗口首次绘制后立即显示，避免透明闪帧；加载画面只保留图标、名称、真实状态与底边进度线，不显示工具栏、骨架或阶段清单。',
      '启动按实际耗时完成，移除固定的最短展示时长；就绪后加载层 160ms 淡出到编辑器或欢迎页，其余标签在后台继续恢复。',
      '版本号改用通用语义化 a.b.c 规则，并新增独立递增的 build 号（本次 0.12.0 · build 1）。',
    ],
  },
  {
    version: 'v0.11.0',
    date: '2026-12-17',
    latest: false,
    summary: '全新 A′ 石墨绿界面与 Motion Spec v1 动效规范，整体重做编辑器视觉、交互与图标。',
    highlights: [
      '界面统一为唯一深色主题：石墨底 #101113、面板 #17181B、信号绿 #3DDC84 只用于当前与主操作，焦点环、选区与搜索命中使用焦点蓝 #5B9DFF。',
      '界面字体改为 Inter，代码、行号与读数改为 JetBrains Mono；圆角分级 0 / 4 / 8，只有浮层带阴影。',
      '顶栏合并当前文件路径与 ⌘K 命令面板；新增命令面板，统一设置页、全局搜索、对话框、欢迎页与状态栏的排版。',
      '动效规范落地：80ms 按压、120ms 状态切换、160ms 浮层进入；保存成功绿点单次脉冲；永久删除改为 600ms 长按确认，提前松手会抖动复位。',
      '重绘 C「语法迹线」应用图标为石墨绿配色，并重新生成 macOS 图标、启动页与关于页版本信息。',
    ],
  },
  {
    version: 'v0.10.6',
    date: '2026-07-30',
    latest: false,
    summary: '修复 macOS 正式版中 JSON、SQL 等文件内容空白或错位，并完善编码工具的亮色主题与对齐。',
    highlights: [
      '修复 Tauri 生产资产 CSP 拦截 CodeMirror 运行时样式的问题，恢复折叠栏、行号与正文的正常布局和语法高亮。',
      '在真实 tauri:// 打包应用中验证长 JSON、多行 SQL 以及明暗主题，确保官网安装包走过与用户一致的渲染路径。',
      '编码与加密工具的结果区域现在跟随明暗主题，并统一左右标题基线与文本框边界。',
    ],
  },
  {
    version: 'v0.10.5',
    date: '2026-07-29',
    latest: false,
    summary: '修复部分 Mac 上仍会出现正文与行号分离、文件内容整体下沉的问题。',
    highlights: [
      '文件编辑器工作区不再使用 translate/transform 入场动画，避免 CodeMirror 位于不受支持的变换祖先下。',
      '欢迎页与工具页仍保留原有动效，修复范围只落在依赖精确坐标测量的编辑器工作区。',
      '新增编辑器动画祖先回归测试，并保留窗口显示后的创建门禁，覆盖两层独立的 WKWebView 布局风险。',
    ],
  },
  {
    version: 'v0.10.4',
    date: '2026-07-29',
    latest: false,
    summary: '延后 CodeMirror 创建时机，降低不同 macOS 与 WKWebView 环境下的文本错位风险。',
    highlights: [
      '不再在隐藏的原生窗口中创建 CodeMirror；主窗口显示并进入可绘制帧后才构建编辑器视图。',
      '同时监听主窗口显示事件并轮询窗口可见状态，覆盖不同电脑上的 WKWebView 启动时序差异。',
      '新增编辑器启动门禁与焦点策略回归测试，确保正文、行号与滚动几何保持一致。',
    ],
  },
  {
    version: 'v0.10.3',
    date: '2026-07-28',
    latest: false,
    summary: '修复恢复会话后正文与行号错位、文本大面积空白的问题。',
    highlights: [
      '主窗口真正显示后通知编辑器，在连续两个可见渲染帧后重建 CodeMirror 字体指标与高度映射。',
      '正文、行号与折叠栏统一继承同一套字体大小和行高，避免不同渲染层使用不一致的几何参数。',
      '覆盖正常启动与超时兜底两条窗口显示路径，并新增启动时序与文本渲染回归测试。',
    ],
  },
  {
    version: 'v0.10.2',
    date: '2026-07-28',
    latest: false,
    summary: '修复自定义字体下编辑器文本错位、发虚与行列渲染异常。',
    highlights: [
      '等待所选字体加载完成后重新测量 CodeMirror 字符宽度，避免字形与光标、行列坐标使用不同字体指标。',
      '统一编辑内容与行号区的字体参数，并关闭会破坏等宽布局的连字、字距与字体合成。',
      '移除编辑器文本层的透明度合成动画，让 macOS WKWebView 保持清晰稳定的文字渲染。',
    ],
  },
  {
    version: 'v0.10.1',
    date: '2026-07-28',
    latest: false,
    summary: '修复 macOS 发布包启动后只显示透明窗口的问题。',
    highlights: [
      '修复发布构建未追踪 Vite 前端资源的问题，确保每次打包都会嵌入当前界面资源。',
      '补充启动失败兜底界面，避免前端加载异常时只留下空白窗口。',
      '完成 macOS 安装包、签名与实际启动界面的回归验证。',
    ],
  },
  {
    version: 'v0.10.0',
    date: '2026-07-28',
    latest: false,
    summary: '把调试请求、编码与加密能力安全地收进独立工具工作区。',
    highlights: [
      '新增 HTTP 请求工具：可导入 cURL 或手动构建 Method、URL、Query、Headers 与 Body；仅在明确点击发送后联网，并将响应预览限制在 5 MB。',
      '新增编码与加密工具：支持 Base64、Base64URL、Hex、URL 编解码、SHA-2 摘要，以及基于 AES-GCM-256 的本地密码加解密。',
      '首次切换到工具工作区会自动创建一个工具 Tab；请求、密码、明文与结果只保留在当前工具 Tab 内存中，关闭后立即清除。',
    ],
  },
  {
    version: 'v0.9.0',
    date: '2026-07-24',
    latest: false,
    summary: '让 AI 翻译、文件夹打开和工作区切换真正融入编辑器。',
    highlights: [
      '翻译改用当前 AI 服务商与模型，支持 20 种常用语言；使用前需配置并验证自己的 API Key，凭据由本机加密保险库管理。',
      'macOS 现在可将 BinBotEditor 识别为能够打开文件夹的应用，外部文件夹会直接作为文件工作区打开。',
      '文件与工具工作区切换移动到顶部工具栏，两个工作区的 Tab 继续保持独立。',
    ],
  },
  {
    version: 'v0.8.0',
    date: '2026-07-24',
    latest: false,
    summary: '新增 Apple 本机翻译，并让文件与工具工作区各自独立。',
    highlights: [
      '新增 Apple Translation 本机翻译工具，支持 macOS 15+；语言模型由系统按需管理，原文与译文仅保留在内存中。',
      '文件 Tab 与工具 Tab 分为两个独立工作区，分别维护当前标签与拖动顺序。',
      '时间工具新增今天、昨天等常用时间边界快捷操作。',
    ],
  },
  {
    version: 'v0.7.2',
    date: '2026-07-24',
    latest: false,
    summary: '让标签页拖动在 macOS 上真正可靠，并补齐 cURL 输入区的亮色主题。',
    highlights: [
      '标签页拖动改用适配 WKWebView 的 Pointer Events，拖放后顺序稳定生效。',
      '拖动只调整标签页顺序，当前激活的标签页保持不变。',
      'cURL Command Deck 输入区域完整适配亮色与暗色主题。',
    ],
  },
  {
    version: 'v0.7.1',
    date: '2026-07-23',
    latest: false,
    summary: '修复标签页拖动排序，让内部拖动与文件拖放各司其职。',
    highlights: [
      '修复标签页拖动后顺序未变化的问题。',
      '全局文件拖放只处理真实文件，不再拦截内部标签页拖动排序。',
      '拖动只调整标签页顺序，不会切换当前激活的标签页。',
    ],
  },
  {
    version: 'v0.7.0',
    date: '2026-07-22',
    latest: false,
    summary: '让时间与 cURL 解析结果更清晰，也更适合处理长内容。',
    highlights: [
      '时间工具新增明确的“格式化时间”结果，采用 yyyy-MM-dd HH:mm:ss 格式。',
      'cURL 页面改为全宽命令输入与结构化结果工作台。',
      'Query、Headers 与 Body 使用分区切换，长请求不再挤在左右分栏。',
      'JSON 请求体自动格式化与语法高亮，非 JSON 内容保留原文。',
    ],
  },
  {
    version: 'v0.6.1',
    date: '2026-07-22',
    latest: false,
    summary: '把常用工具收敛为清晰、专注的两个工作区。',
    highlights: [
      '工具选择改为与 JSON / Markdown 一致的横向工具栏模式。',
      '常用工具入口与工具 Tab 更换为更清晰的工具集合图标。',
      '合并时间戳转换与时间格式化，并重新设计时间工具和 cURL 解析页面。',
      '官网新增能力亮点与可持续维护的历史版本记录。',
    ],
  },
  {
    version: 'v0.6.0',
    date: '2026-07-22',
    latest: false,
    summary: '把高频转换与解析能力带进独立工具 Tab。',
    highlights: [
      '新增时间戳转换与日期时间格式化。',
      '新增本地 cURL 结构解析，不执行命令、不发送请求。',
      '工具 Tab 支持重复创建、拖拽排序与数量上限设置。',
    ],
  },
  {
    version: 'v0.5.0',
    date: '2026-07-17',
    latest: false,
    summary: '完善可选智能能力与正式版发布体验。',
    highlights: [
      '新增可选 AI 文件自动命名，并支持多种服务提供方。',
      'API 密钥在本机加密保存，启用前可验证连接状态。',
      '完善 macOS 正式版构建、下载与版本信息展示。',
    ],
  },
]

export const workflowItems: readonly WorkflowItem[] = [
  { id: 'search', index: '01', title: '跨文件搜索', description: '在文件夹或已打开的标签中搜索，点击结果即可定位到对应行，未命名的文本也能找回。' },
  { id: 'tabs', index: '02', title: '文件树与多标签', description: '从文件树打开文档，或在新标签里输入文本、启动终端、使用本地工具。' },
  { id: 'session', index: '03', title: '自动保存与会话恢复', description: '开启自动保存后，切换标签也会按时保存文件。重启时恢复文档，终端会话和工具输入仅在本次使用中保留。' },
]

export const faqItems = [
  {
    id: 'platforms',
    question: 'BinBotEditor 支持哪些平台？',
    answer: 'v0.25.0 支持 macOS（Apple Silicon）与 Windows x64。官网的下载按钮提供 macOS 安装包。',
    releaseUrl: windowsReleaseUrl,
  },
  {
    id: 'release-date',
    question: '什么时候可以下载？',
    answer: 'v0.25.0 已开放下载，无需登录 GitHub。',
    releaseUrl: windowsReleaseUrl,
  },
  {
    id: 'terminal-environment',
    question: '系统终端能用的命令，在编辑器里找不到怎么办？',
    answer: '打开「终端设置 → 启动环境」，确认选择了「用户环境」，然后新建终端。若仍然找不到命令，请核对状态栏中的 Shell 名称和该 Shell 的启动配置。如果插件影响终端启动，可以切换到「隔离环境」后重开终端。',
  },
  {
    id: 'local-files',
    question: '代码会上传到云端吗？',
    answer: '文件编辑和搜索都在本机完成。文件保存在你选择的目录中。如果该目录启用了云同步，文件会按同步服务的设置上传。',
  },
] as const
