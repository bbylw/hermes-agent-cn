# A2A（Agent-to-Agent，智能体间通信）

[A2A](https://a2a-protocol.org) 是由 Linux 基金会托管的开放式 Agent2Agent 协议（v1.0），用于独立 AI 智能体之间的通信。Hermes 的 A2A 插件支持**双向**工作：你的智能体可以将其他 A2A 智能体作为工具来调用，其他智能体也可以通过 HTTP 向你的 Hermes 发送任务。

它可以与任何符合 A2A 规范的对等端互操作——包括另一个 Hermes、LangChain、CrewAI、Google ADK 智能体，或任何基于官方 `a2a-sdk` 构建的智能体。

## 何时使用 A2A

- **跨机器的 Hermes ↔ Hermes 通信** —— 让桌面端智能体将任务交给服务器上的 Hermes 处理，或反向协作，各方保留各自的记忆、工具和凭证。
- **委派给专业智能体** —— 在其 Agent Card 上声明了 `web_search`/`research`/`coding` 等技能的对等端，可在对话中途被发现并调用。
- **作为可调用服务** —— 将你的 Hermes 暴露出去，让其他框架的智能体可以向它发送任务。

如果你希望在**同一台机器**上运行多个智能体，请优先使用[任务委派](../features/delegation.md)（进程内子智能体）或[看板](../features/kanban.md)（持久化多智能体工作队列）—— A2A 用于跨越进程、机器或框架边界的通信。

## 启用

```bash
hermes gateway setup      # pick A2A
```

或者在 `~/.hermes/config.yaml` 中配置：

```yaml
gateway:
  platforms:
    a2a:
      enabled: true
      extra:
        port: 9900
```

出站客户端工具以 `a2a` 工具集的形式提供，**默认关闭**——请按平台启用：

```bash
hermes tools enable a2a --platform cli        # CLI/TUI sessions
hermes tools enable a2a --platform telegram   # or any messaging platform
hermes tools enable a2a --platform a2a        # let inbound A2A tasks call peers (agent chaining)
```

这些工具在所有进程类型中均可使用——包括 CLI、TUI、Gateway 和 cron——无需启用入站平台。

## 出站：调用其他智能体

启用 `a2a` 工具集后，智能体将获得以下工具：

| 工具 | 功能说明 |
| --------------------------------------------- | ------------------------------------------------------------------------------- |
| `a2a_discover(url)` | 获取并汇总对等端的 Agent Card |
| `a2a_call(agent, message, context_id?)` | 发送任务并获取回复；通过 `context_id` 支持多轮对话 |
| `a2a_list()` | 查看已配置的对等端、已保存的对话以及指标 |
| `a2a_history(context_id)` | 调取已持久化的 A2A 对话记录 |
| `a2a_orchestrate(capability, message, mode?)` | 将任务扇出分发给所有声明了指定能力的对等端（`all` / `first` / `best`） |

在 `config.yaml` 中配置已知的对等端：

```yaml
a2a_agents:
  researcher:
    url: "http://research-box.local:9900"
    auth: { type: bearer, token: "..." }
    timeout: 120
    capabilities: [web_search, research]
```

然后直接提问即可：_“让 researcher 智能体总结一下今天发布的 arXiv 论文。”_ 直接使用 URL 同样可行——`a2a_call` 接受任何 A2A 端点。

## 入站：作为可调用服务

启用平台后，Hermes 会提供以下接口：

- **Agent Card**（位于 `GET /.well-known/agent-card.json`，规范的 v1.0 路径；旧版 `agent.json` 路径同样响应）—— 公开智能体的名称、技能（源自已启用的工具集）以及鉴权要求。
- **JSON-RPC 2.0**（位于 `POST /`）—— 提供规范的 v1.0 方法（`SendMessage`、`SendStreamingMessage`、`GetTask`、`ListTasks`、`CancelTask`、`SubscribeToTask` 以及推送通知配置的增删改查），同时兼容 1.0 之前的路径风格别名（`message/send` 等）。
- **SSE 流式传输**（用于 `SendStreamingMessage`），返回符合规范的 JSON-RPC 封装帧。
- **推送通知**（Webhooks）用于长耗时任务，采用 HMAC-SHA256 签名。

入站任务会注入到**实时 Gateway 会话**中——与服务于其他渠道的是同一个智能体、同一份记忆和同一套工具——最终回复将作为任务结果返回给调用方。对话以 A2A 的 `contextId` 作为键，因此对等端可以进行多轮交流。调用方提供的 `contextId` 只能包含 ASCII 字母、数字、`-` 和 `_`（UUID 以及服务端分发的 ID 均符合要求）；其他格式一律拒绝。

已针对官方 Python `a2a-sdk` 完成互操作性验证（包括 Card 解析、`SendMessage` 和流式传输）。

## 所有权切换后的转发智能体会话 [#forwarded-profile-sessions-after-the-ownership-cutover]

转发到另一个本地智能体时，现在会直接提交给该智能体的 Gateway 所有者；不再有回退的 `hermes chat` 进程去写入会话数据库。新的转发对话会在其所有者绑定中保留精确的智能体、租户、已认证对等端以及上下文 ID。

历史转发会话无法仅凭标题安全地识别。旧版适配器使用的是 `a2a-{agent}-{sanitized-context}`，并省略了对等端和租户身份。不同的上下文（例如 `ctx/exact` 和 `ctx-exact`），即使来自不同的对等端，也可能已经共用了同一个对话记录。对话的 JSONL 日志同样使用了有损文件名，未能保留完整的身份信息。用户消息文本中出现的对等端名称并非所有权元数据。

因此，当匹配到历史标题时，系统会返回 `runtime_coordination_required`，而不会将对等端挂载到可能无关的历史记录上，也不会静默开启替代会话。历史会话 ID、标题和消息均保持原样不动。通用的 CLI 恢复命令无法绕过此拒绝策略。

**目前尚不支持自动迁移这些历史转发会话。** 恢复操作需要本地所有者就精确的“会话到智能体/租户/对等端/上下文”绑定关系做出明确决策，尤其是针对已经混杂在一起的对话记录。同时还需要明确的启动策略决策：历史数据行可能只保留了模型和部分模型参数，而缺少完整的原始工作目录（cwd）、系统提示词或冻结的工具/配置策略。仅靠标题匹配或当前智能体配置，无法恢复旧版写入器从未保存过的信息。目前没有受支持的迁移命令；切勿通过修改标题或直接编辑数据库行来绕过所有权检查。

## 安全模型

默认安全；每一项放宽权限的步骤都必须显式配置：

- **未配置令牌 ⇒ 仅限本地回环（localhost）。** 服务端默认绑定 `127.0.0.1`。对外暴露需要配置 Bearer 令牌**并且**显式设置 `A2A_HOST`。未配置令牌时，服务端还会拒绝源自浏览器的 POST 请求（带有 `Origin` 请求头、跨站 `Sec-Fetch-Site` 或非 JSON 的 `Content-Type`），因此同一台机器上打开的网页无法向其发送任务。以 JSON 发送 POST 请求的本地智能体和 SDK 不受影响，前提是在 Linux 上它们以运行 Gateway 的同一系统用户或 root 身份运行（见下一条）；否则请配置令牌。
- **未配置令牌 ⇒ 仅限当前操作系统用户（Linux）。** 机器上的每个账号都能访问 `127.0.0.1`，因此在未配置令牌时，Linux 上的服务端只接受由运行 Gateway 的系统用户（或 root）发起的连接，并拒绝无法查询到所属用户的连接。以独立账号运行的本地反向代理（如发行版自带的 `nginx`、`caddy`）也会被拒绝：此时请配置 `A2A_BEARER_TOKEN` 或 `A2A_PEER_TOKENS`。macOS 和 Windows 未提供非特权方式来查看本地连接的归属用户，因此在这两个系统上服务端仍会接受所有本地调用方；在有其他用户登录的机器上，请务必配置令牌。
- **按对等端分配令牌** —— `A2A_PEER_TOKENS="alice:tok1,bob:tok2"` 为每个对等端分配独立凭证；认证后的名称将用于速率限制、信任控制和审计，并拥有其对应的任务与对话：其他对等端调用 `GetTask`/`CancelTask`/`SubscribeToTask` 时会收到“task not found”（任务未找到），在 `ListTasks` 中看不到任何记录，且指定该对等端 `contextId` 的消息也会被拒绝。使用共享 `A2A_BEARER_TOKEN`（或仅限本地回环模式）的调用方共用同一个池。在记录所有权之前产生、或在未配置具名对等端时记录的对话没有所有者：一旦配置了具名令牌，第一个向该对话发送消息的调用方将认领它，使用共享令牌的调用方也包含在内。
- **提示词注入过滤** —— 入站文本会经过过滤，并被框定为不可信的对等端输入。远程对等端无法调用操作员的斜杠命令。
- **出站脱敏** —— 回复中形似凭证的字符串（API 密钥、JWT、令牌）会被清除。
- **审计日志** —— 每次交互都会追加记录到 `~/.hermes/a2a_audit.jsonl`。
- **防死循环** —— 按上下文限制对话轮数上限，防止两个智能体无休止地来回“打乒乓”。
- **对等端 Agent Card 签名**（A2A v1.0 §8.4）—— 默认关闭，直到将 `A2A_TRUSTED_SIGNERS` 设置为受信任公钥的 JWKS 后才会启用。若对等端 Card 的签名无法通过其中任一公钥验证，`a2a_discover`、`a2a_call` 和 `a2a_orchestrate` 会将其拒绝。控制了 Card 的攻击者也可以直接删掉签名，因此请设置 `A2A_REQUIRE_CARD_SIGNATURE=true`，以同时拒绝未签名或无法获取的 Card；若不设置该项，未签名的 Card 仍会被接受。

## 配置参考

| 环境变量 | 默认值 | 说明 |
| ---------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A2A_PEER_TOKENS` | _（未设置）_ | 按对等端分配的凭证，格式为 `name:token,…`（推荐） |
| `A2A_BEARER_TOKEN` | _（未设置）_ | 共享令牌；身份回退为调用方 IP |
| `A2A_HOST` | `127.0.0.1` | 绑定主机 —— 仅在设置了令牌时才会放宽范围。同样支持 `::1` 或 `::` 等 IPv6 字面量，裸写或带方括号（`[::1]`）均可 |
| `A2A_PORT` | `9900` | 入站端口 |
| `A2A_AGENT_NAME` | 源自 hostname | Agent Card 上显示的名称 |
| `A2A_PUBLIC_URL` | _（未设置）_ | Card 上声明的可路由 URL（用于反向代理 / k8s） |
| `A2A_TRUSTED_PEERS` | _（未设置）_ | 已认证身份的允许列表 |
| `A2A_ALLOW_ALL_USERS` | `false` | 允许任何已认证的对等端（仅限开发环境） |
| `A2A_RATE_LIMIT` | `60` | 每个身份每分钟的请求数上限 |
| `A2A_MAX_PINGPONG_TURNS` | `5` | 每个上下文的防循环轮数上限（最大 20） |
| `A2A_REPLY_TIMEOUT` | `300` | 等待智能体回复的秒数。孤儿任务清理绝不会在此时间窗口到期前将任务标记为失败（下限为 300 秒），也不会在请求仍在等待结果时将其失败 |
| `A2A_TRUSTED_SIGNERS` | _（未设置）_ | 可用于签名对等端 Agent Card 的公钥 JWKS（内联 JSON 或文件路径）。设置后，签名无法通过其中任一公钥验证的 Card 将被拒绝 |
| `A2A_REQUIRE_CARD_SIGNATURE` | `false` | 同时拒绝未签名或无法获取 Card 的对等端（调用绝不会回退到已配置的 URL） |
| `A2A_PUSH_SECRET` | Bearer 令牌 | 用于推送通知签名的 HMAC 密钥 |
| `A2A_ADVERTISED_TOOLSETS` | 所有已注册工具集 | 限制哪些技能会显示在 Agent Card 上 |

在反向代理或 Kubernetes Service 之后部署时，请设置 `A2A_PUBLIC_URL`（或依赖 `X-Forwarded-Host`/`X-Forwarded-Proto` 请求头），以确保 Agent Card 公布的是对等端实际可以回连的 URL。

## 快速测试

```bash
# From another machine / agent:
curl http://your-host:9900/.well-known/agent-card.json

curl -X POST http://your-host:9900/ \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <token>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"SendMessage",
       "params":{"message":{"messageId":"m1","role":"ROLE_USER",
                 "parts":[{"text":"What tools do you have?"}]}}}'
```
## 故障排查

- **对等节点无法访问名片 URL** — 名片发布的是绑定地址；请将 `A2A_PUBLIC_URL` 设置为可从外部路由的 URL。
- **`401 Unauthorized`** — 令牌不匹配；请检查服务端上的 `A2A_PEER_TOKENS`/`A2A_BEARER_TOKEN` 以及对等节点的 `auth:` 配置块。`A2A_PEER_TOKENS` 中的每一项都必须是 `name:token` 格式：裸令牌会被忽略，且如果没有任何 `name:token` 键值对，除非同时设置了 `A2A_BEARER_TOKEN`，否则将拒绝所有调用方（Gateway 日志中会有 ERROR 级报错说明具体原因）。
- **服务端无法绑定非本地回环地址** — 这是出于安全设计：请先设置 Bearer 令牌，然后再配置 `A2A_HOST=0.0.0.0`。
- **未配置令牌时返回 `403` "Host must be a loopback name…"** — 在未配置令牌的情况下，服务端仅响应发送到本地回环名称（`localhost`、`127.x.x.x`、`[::1]`）或 `A2A_PUBLIC_URL` 主机名的请求，因此解析到你本机的其他主机名上的网页无法读取名片或已提供服务的 Agent 列表。请使用上述允许的名称进行调用，将 `A2A_PUBLIC_URL` 设置为本地代理转发的主机名，或配置令牌。
- **未配置令牌时返回 `403` "caller runs as another OS user"** — 在 Linux 上，连接来自与 Gateway 不同的操作系统账户（其他用户，或以独立用户身份运行的反向代理），或者无法确定连接所属用户（例如在沙箱环境中无法读取 `/proc/net/tcp`）。请配置 `A2A_BEARER_TOKEN` 或 `A2A_PEER_TOKENS` 并让调用方携带该令牌发送请求。
- **未配置令牌时返回 `403` "Content-Type must be application/json"** — POST 请求缺少 `Content-Type` 或其值非 JSON 类型（直接运行 `curl -d` 默认发送表单类型）；请添加 `-H 'Content-Type: application/json'`。
- **未配置令牌时返回 `403` "browser-originated" 或 "cross-site request refused"** — 请求携带了 `Origin` 请求头或跨站的 `Sec-Fetch-Site` 请求头（这些头仅由浏览器发送）。请改用本地脚本或 SDK 调用，或配置访问令牌。
- **长任务响应超时** — 请调高 `A2A_REPLY_TIMEOUT`（孤立任务清理机制会遵循该超时设置，因此延迟到达的回复会被保存而不会丢弃），或者让调用方注册推送通知配置并轮询 `GetTask`。
