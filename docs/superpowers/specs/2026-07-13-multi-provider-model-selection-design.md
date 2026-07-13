# AI 多服务商与模型选择设计

## 目标

在现有通用 AI 基础设施上新增 Qwen Provider，并允许用户选择当前 AI 服务商和模型。文件名生成能力、保存协调、内容裁剪和重命名逻辑继续保持 Provider 中立。

本次支持的目录固定为：

- DeepSeek
  - `deepseek-v4-flash`，默认模型
  - `deepseek-v4-pro`
- Qwen
  - `qwen3.6-flash`，默认模型
  - `qwen3.7-plus`
  - `qwen3.7-max`

Qwen 固定使用中国北京的 OpenAI 兼容端点 `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`。第一版不开放区域、Workspace ID 或 Base URL 配置。

## 非目标

本次不实现：

- 自定义 Provider、Base URL 或任意模型 ID。
- Provider 插件安装、远程模型目录或动态模型发现。
- 按 AI 能力分别选择 Provider 或模型。
- 多套同一 Provider 凭据。
- Qwen 的 Responses API、视觉、多模态或工具调用。

## Provider 元数据

Provider 注册表是模型目录的唯一权威来源。每个 Provider 提供可序列化描述：

```ts
interface AiProviderDescriptor {
  id: string;
  name: string;
  defaultModelId: string;
  models: Array<{
    id: string;
    name: string;
  }>;
}
```

Rust 通过通用 Tauri 命令返回已注册 Provider 描述。前端不单独维护模型白名单，只持久化用户选择的 ID。Provider 注册、模型校验和实际调用均使用同一份后端目录。

每次完成请求包含 `providerId` 和 `modelId`。后端必须在读取系统钥匙串和调用网络前验证：

- Provider 已注册。
- 模型存在于该 Provider 的模型目录。
- 请求能力受公共边界允许。

`deepseek-v4-*` 不能用于 Qwen Provider，`qwen*` 也不能用于 DeepSeek Provider。非法组合返回统一的安全错误，不读取 API Key，不执行 HTTP 请求。

## 设置与迁移

设置新增：

- `aiProviderId`：当前 Provider，默认 `deepseek`。
- `aiModelByProvider`：每个 Provider 最近选择的模型。

默认设置为：

```json
{
  "aiProviderId": "deepseek",
  "aiModelByProvider": {
    "deepseek": "deepseek-v4-flash",
    "qwen": "qwen3.6-flash"
  }
}
```

现有用户升级后继续使用 DeepSeek Flash，不改变当前行为。Zustand 的同步加载阶段只做类型清洗并应用上述安全默认值；应用启动后获取后端 Provider 目录，再通过一次显式的 `reconcileAiSelection(catalog)` 完成异步校验：

- Provider 已不存在时回退 `deepseek`；若 DeepSeek 也不可用，则回退注册表第一个 Provider。
- 已保存模型不存在时回退该 Provider 的默认模型。
- 修正后的安全值持久化回本地设置。
- 未知字段和旧版敏感字段继续沿用现有清洗策略。

自动命名开关与最大发送字符数仍为全局能力设置，不按 Provider 拆分。

## API Key 隔离

每个 Provider 使用独立系统钥匙串条目：

- `ai-provider/deepseek/api-key`
- `ai-provider/qwen/api-key`

前端仍只有保存、删除、查询配置状态和验证连接四类操作，不存在读取明文 Key 的命令。

切换 Provider 时：

- 清空组件内尚未保存的 Key 输入。
- 查询并显示新 Provider 的配置状态。
- 不读取或显示其他 Provider 的 Key 状态。
- 恢复新 Provider 最近选择的模型。

删除当前 Provider 的 Key 不修改其他 Provider 的凭据。自动命名开关保持用户设置值，但当前 Provider 未配置 Key 时自动命名不发起请求；切换回已配置 Provider 后自动恢复可用。

## 设置界面

AI 设置页按以下顺序展示：

1. 服务商选择：DeepSeek / Qwen。
2. 模型选择：只显示当前 Provider 的模型。
3. 当前 Provider 的 API Key 保存、替换、删除和验证操作。
4. 自动命名开关与最大发送字符数。

服务商和模型选择都使用现有 `CustomSelect`。所有输入和开关保留稳定的可访问名称。切换 Provider 后，Key 标签和说明随之更新，例如 `Qwen API Key`。

模型列表加载失败时不允许构造未经验证的本地目录；显示安全错误并保留非 AI 编辑功能。模型目录加载完成前，AI 手动入口显示暂不可用，自动入口安静跳过。

## 请求数据流

手动和自动文件名生成共享以下流程：

1. 获取当前 Provider ID 与其最近模型 ID。
2. 使用启动时获取并协调完成的后端模型目录对设置执行校验和必要回退；目录未就绪时不发起 AI 请求。
3. 检查当前 Provider 的 API Key 配置状态。
4. 按现有边界截取文件开头内容。
5. 发送包含 `providerId + modelId + AiRequest` 的 Tauri 请求。
6. Rust 再次校验 Provider、模型和公共请求限制。
7. 读取当前 Provider 的钥匙串条目。
8. 调用对应 Provider。
9. 返回 Provider ID、实际模型 ID、内容和可获得的用量。
10. 前端验证请求、标签页、路径、Provider 和模型快照仍有效，再允许应用文件名。

服务商或模型在请求期间发生切换时，旧响应不得重命名文件。

## DeepSeek Provider

DeepSeek 继续使用 `https://api.deepseek.com/chat/completions`，支持：

- `deepseek-v4-flash`
- `deepseek-v4-pro`

Provider 不再使用固定单一模型，而是接收经过注册表白名单验证的模型 ID。认证、JSON 输出、15 秒超时、非流式请求和错误脱敏保持现有规则。

## Qwen Provider

Qwen 使用：

- 端点：`https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`
- 认证：`Authorization: Bearer <Qwen API Key>`
- 协议：OpenAI 兼容 Chat Completions
- 输出：`response_format: { "type": "json_object" }`
- 模式：非流式
- 超时：15 秒

支持模型：

- `qwen3.6-flash`
- `qwen3.7-plus`
- `qwen3.7-max`

Qwen Provider 单独解析 DashScope 错误结构，并映射到现有通用错误：认证失败、限流、余额不足、超时、服务异常和无效响应。错误消息不得包含 API Key、文件内容、Authorization Header 或原始响应体。

## 连接验证

“验证连接”使用当前 Provider 和当前模型执行最小非敏感请求。验证命令必须接收 `providerId + modelId`，并在读取 Key 前校验组合。

验证成功只表示当前 Key、区域端点和模型组合可用。失败使用现有安全错误消息，不返回供应商原始响应。

## 自动命名

自动命名协调器的设置快照扩展为：

```ts
{
  enabled: boolean;
  configured: boolean;
  providerId: string;
  modelId: string;
  maxChars: number;
}
```

`in-flight` 与过期响应校验包含 Provider 和模型。切换 Provider 或模型不会取消磁盘保存，只使旧 AI 响应失效。现有磁盘 mutation 协调、重名处理和失败隔离不变。

## 安全边界

- Provider 模型目录由 Rust 后端提供并执行白名单验证。
- API Key 按 Provider 隔离，只保存在系统钥匙串。
- 公共 AI 命令继续执行 Unicode 内容、Prompt、输出 Token 和 JSON 格式限制。
- Provider 或模型非法时，在访问 Keychain 和 HTTP 前拒绝。
- Qwen 固定北京 HTTPS 端点，不接受用户输入 URL。
- 日志、错误、设置和会话中不得出现 API Key 或发送的文件内容。

## 测试策略

### Provider 目录与设置

- 后端目录准确返回两个 Provider、五个模型及默认值。
- 设置默认保持 DeepSeek Flash。
- 每个 Provider 分别记住最近模型。
- 未知 Provider、未知模型和跨 Provider 模型执行安全回退并持久化修正。
- 切换 Provider 清空临时 Key 输入且不串用配置状态。

### 后端路由与安全

- DeepSeek 两个模型均映射到正确请求。
- Qwen 三个模型均映射到北京端点和正确请求体。
- 非法 Provider/模型组合在读取 Key 和调用模拟 HTTP 前失败。
- 验证连接使用当前 Provider 与模型。
- Qwen 401、429、余额不足、超时、空响应和非法 JSON 均脱敏。
- 所有 Provider 测试使用模拟 HTTP 和模拟 SecretStore。

### 前端行为

- 服务商和模型选择器展示正确目录。
- 两个 Provider 的 Key 状态、保存、删除和验证相互隔离。
- 删除当前 Key 后自动开关值保持，但自动调用因未配置而跳过。
- 手动与自动命名传递当前 Provider 和模型。
- 请求期间切换 Provider 或模型后，旧响应不得应用。
- 目录加载失败时普通编辑、保存和重命名继续可用。

### 回归

- 内容字符上限、文件名规范化和扩展名保持继续通过。
- 保存、创建、删除与重命名的 mutation 协调测试继续通过。
- 前端完整测试、格式化器测试、构建、Rust 测试和 Cargo check 全部通过。

## 实施边界

第一版只新增 Qwen Provider、后端模型目录、Provider/模型选择设置、独立凭据和相应测试。Provider 注册表继续作为后续扩展点，但不引入任意 URL、动态插件或远程目录。
