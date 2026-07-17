# DeepSeek 当前模型验证修复设计

## 问题

AI 设置使用 DeepSeek 执行“验证连接”时提示“AI 返回内容无效”。当前验证请求把用户选中的 `deepseek-v4-flash` 或 `deepseek-v4-pro` 原样发送到 Chat Completions，但只允许 8 个输出 token，且没有显式关闭 DeepSeek V4 默认开启的思考模式。模型可能在输出最终 `content` 前就用完限额；官方响应结构又允许 `content` 为 `null`，而当前 Rust 类型要求它必须是字符串，最终将这类响应报为 `invalid_response`。

## 目标行为

- “验证连接”继续使用当前选中的 DeepSeek 模型，同时验证 API Key、模型权限和 Chat Completions 接口。
- 验证成功必须获得当前模型的非空最终内容，不以只能读取模型列表代替实际生成验证。
- 不记录 API Key、DeepSeek 响应正文或思维链。

## 请求设计

- DeepSeek Provider 的当前能力都是短结构化 JSON 输出，请求统一附带 `"thinking": { "type": "disabled" }`，避免文件名生成和连接验证把 token 消耗在不需要的思考内容上。
- 验证请求明确要求返回 `{"ok":true}`，并将 `max_output_tokens` 从 8 提高到 32，保证完整 JSON 有足够输出空间。
- 继续使用 `response_format: { "type": "json_object" }` 和非流式请求，不引入新的传输接口。

## 响应与错误处理

- `DeepSeekMessage.content` 改为可空字符串，与 DeepSeek Chat Completion 的官方响应结构一致。
- 响应 JSON 结构可以解析但 `content` 为 `null`、空字符串或纯空白时，返回明确的 `invalid_response` 空响应错误。
- 保留现有鉴权失败、余额不足、限流、超时和服务不可用错误映射。
- 不增加自动重试，避免一次验证生成多次计费请求。

## 验证

- DeepSeek Provider 单元测试覆盖请求体显式关闭思考模式。
- 命令层测试覆盖验证请求使用当前模型、32 token 限额和固定 JSON 响应约定。
- DeepSeek 响应测试覆盖 `content: null`、空字符串和正常非空内容。
- 执行 `cargo test --manifest-path src-tauri/Cargo.toml`、`cargo check --manifest-path src-tauri/Cargo.toml`、`npm run test:fe`、`npm run build:fe` 和 `git diff --check`。
