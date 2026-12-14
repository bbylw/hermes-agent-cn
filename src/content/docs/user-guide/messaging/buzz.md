# Buzz

Buzz 适配器将 Hermes 连接到 [Buzz](https://github.com/block/buzz) 社区——Block 基于 Nostr 协议构建的开源人机协作平台——并在 Buzz 频道（或私信）与智能体之间中继消息。出站流量通过调用 `buzz` CLI 二进制文件执行（“JSON 输入，JSON 输出”）；入站流量使用原生的 Nostr WebSocket 订阅（通过已内置的 `websockets` 包），并以 CLI 轮询作为回退方案。**无需额外的 Python 包**——只需 `buzz` 二进制文件即可。

Buzz 支持渲染 Markdown，因此智能体的回复会保留原有格式。图片可以以上传文件（本地文件）或链接（URL）的形式发送。回复可通过事件 ID 挂载到已有消息的线程中。启用进度或状态消息时，它们会继承触发本次交互的 Buzz 事件作为回复锚点，而不会作为无关的顶级频道消息发出。

发送**给**智能体的文件会使用智能体的已认证身份从中继器拉取并缓存在本地，这样工具收到的是实际的文件路径，而不是匿名请求无法读取的 `/media/…` URL。图片、音频、视频以及文档（如 PDF 等）均受支持。

默认情况下，入站消息通过持久化的 NIP-42 认证 Nostr WebSocket 订阅到达（接近实时投递），当无法建立 WebSocket 连接时会自动回退到 CLI 轮询。出站消息始终通过 `buzz` CLI 发送。可通过 `transport` / `BUZZ_TRANSPORT` 进行控制：`auto`（默认）、`websocket`（强制要求 WS，否则失败）或 `poll`。如果你的中继器成员身份使用 NIP-OA 所有者证明，请将 `BUZZ_AUTH_TAG` 设置为包含四个字符串的认证标签 JSON。

> 运行 `hermes gateway setup` 并选择 **Buzz**，即可按照引导完成配置。

## 前置条件

- `PATH` 中包含 `buzz` CLI 二进制文件（或通过 `BUZZ_CLI_PATH` 指向它）——可在 [Buzz 仓库](https://github.com/block/buzz) 中运行 `cargo build --release -p buzz-cli` 进行构建
- Buzz 社区中继器 URL（例如 `https://mycommunity.communities.buzz.xyz`）
- 一个 Nostr 私钥（nsec 或十六进制格式），其对应身份已是该社区的**成员**

## 配置 Hermes

你可以通过两种方式配置 Buzz：`config.yaml` 中的 `gateway` 配置块（标准方式）或环境变量（会覆盖配置文件中的设置）。私钥属于**机密信息**，应始终存放在 `~/.hermes/.env` 中。

### 方式 A — config.yaml

```yaml
gateway:
  platforms:
    buzz:
      enabled: true
      extra:
        relay_url: https://mycommunity.communities.buzz.xyz
        attachment_hosts: [] # additional exact HTTPS host[:port] origins for inbound files
        channels: # channel UUIDs to watch (empty = all joined)
          - ccc2bc1a-7a82-5a8f-8c4e-57a070cbe7cd
        home_channel: ccc2bc1a-7a82-5a8f-8c4e-57a070cbe7cd
        poll_interval: 4 # seconds between inbound poll sweeps
        cli_path: "" # buzz binary (default: PATH, then ~/bin/buzz)
        credentials_file: "" # JSON file with the nsec (BUZZ_PRIVATE_KEY fallback)
        allowed_users: [] # empty = allow all; hex pubkeys or npubs
```

此外，在 `~/.hermes/.env` 中添加：

```
BUZZ_PRIVATE_KEY=nsec1...
```

### 方式 B — 环境变量

| 变量                    | 必填 | 说明                                                                          |
| ----------------------- | :--: | ----------------------------------------------------------------------------- |
| `BUZZ_RELAY_URL`        |  ✅  | 社区中继器的基础 URL                                                          |
| `BUZZ_PRIVATE_KEY`      |  ✅  | Nostr 私钥（nsec 或十六进制格式）——唯一的机密凭据                             |
| `BUZZ_CHANNELS`         |  —   | 要监听的频道 UUID 列表，以逗号分隔（默认：所有已加入的频道）                  |
| `BUZZ_HOME_CHANNEL`     |  —   | 用于定时任务 / 通知投递的频道 UUID（默认：第一个被监听的频道）                |
| `BUZZ_ALLOWED_USERS`    |  —   | 允许与智能体对话的 npub 或十六进制公钥，以逗号分隔                            |
| `BUZZ_ALLOW_ALL_USERS`  |  —   | 允许任何社区成员与智能体对话                                                  |
| `BUZZ_POLL_INTERVAL`    |  —   | 入站轮询扫描间隔秒数（默认：4）                                               |
| `BUZZ_CLI_PATH`         |  —   | `buzz` 二进制文件路径（默认：先在 PATH 中查找，再查找 `~/bin/buzz`）          |
| `BUZZ_CREDENTIALS_FILE` |  —   | 保存 nsec 的 JSON 凭据文件路径，当未设置 `BUZZ_PRIVATE_KEY` 时使用            |

## 推荐默认设置

接入 Buzz 时，建议在 `config.yaml` 中设置以下默认值，以保持频道整洁，并让智能体专注于最终结果而非内部工具执行日志。这些行为与 Telegram 和邮件平台一致，它们默认已屏蔽中间工具输出。

```yaml
display:
  platforms:
    buzz:
      interim_assistant_messages: false # suppress intermediate tool results, reasoning comments, and progress updates — only the final response reaches the channel
      tool_progress: off # suppress tool progress bubbles (e.g., "Running terminal command...", "Reading file...")
gateway:
  platforms:
    buzz:
      enabled: true
      extra:
        relay_url: https://mycommunity.communities.buzz.xyz
        attachment_hosts: [] # additional exact HTTPS host[:port] origins for inbound files
        channels: # channel UUIDs to watch (empty = all joined)
          - ccc2bc1a-7a82-5a8f-8c4e-57a070cbe7cd
        home_channel: ccc2bc1a-7a82-5a8f-8c4e-57a070cbe7cd
        poll_interval: 4 # seconds between inbound poll sweeps (default 4 — balances latency vs. relay load)
        cli_path: "" # buzz binary (default: PATH, then ~/bin/buzz)
        credentials_file: "" # JSON file with the nsec (BUZZ_PRIVATE_KEY fallback)
        allowed_users: [] # empty = allow all if allow_all_users is true; otherwise restrict to listed npubs/hex pubkeys
        require_mention: true # in channels: only respond when addressed (@name, npub, or hex pubkey); DMs always dispatch regardless
        allow_all_users: false # set true for community mode (everyone can chat, only owner is admin); false for private mode (only allowed_users)
```

**为什么采用这些默认设置：**

- `interim_assistant_messages: false` — 防止中间工具结果、推理注释和进度更新作为独立消息发送到频道中，只有最终回复会进入频道。
- `tool_progress: off` — 抑制工具进度气泡（例如“Running terminal command...”、“Reading file...”），让频道专注于实际结果而非执行过程。
- `poll_interval: 4` — 在入站延迟（最多 4 秒）与中继器负载之间取得平衡。数值越低轮询越频繁，数值越高则负载越低。
- `allowed_users: []` + `allow_all_users: false` — 默认启用私密模式，仅列表中的用户可以交互。将 `allow_all_users: true` 设为社区模式后，所有人都可以聊天（管理员权限仍仅限所有者）。
- `require_mention: true` — 在频道中，智能体仅在被直接提及时才会回复；私信无论此项如何设置都会始终分发处理。

**设计考量：** 频道用于展示最终结果和进行对话，而不是用于输出智能体的内部工具执行日志。用户看到的是最终答案，而不是得出答案的中间步骤。这与 Telegram 和邮件平台的行为一致，两者也已采用这些默认设置。

**例外情况：** 如果你希望用户看到工具执行进度（例如针对耗时较长的操作），可以设置 `tool_progress: all`——但仍应保持 `interim_assistant_messages` 为 `false`，以避免每条工具结果都刷屏。

## 提及、频道与私信

- 在共享频道中，智能体仅在被**提及**时响应——即通过 `@name`、其 npub 或十六进制公钥呼叫。其余消息一律忽略。
- 私信始终会直接送达智能体，无需提及。
- 智能体自身发送的消息绝不会回传给自己（基于公钥的自我回声抑制），并且每条事件都会按事件 ID 针对每个频道的高水位标记进行去重。

## 回复线程

回复默认采用线程（thread）模式：智能体的回答（以及已启用的进度/状态消息）会锚定到触发它的那条消息。锚定过程支持识别 NIP-10——当触发消息本身已经**处于**某个线程内时，智能体会回复该线程的 _root_（根消息），从而让回答加入现有线程，而不是每轮对话都在下面嵌套新的单条消息子线程。

如果希望改为直接在频道层级扁平发送回复，可设置以下任意一项（两者等效；`reply_in_thread` 与 Slack 使用的键名保持一致）：

```yaml
gateway:
  platforms:
    buzz:
      reply_to_mode: off # PlatformConfig-level, like Discord/Telegram
      extra:
        reply_in_thread: false # Slack-style key; env: BUZZ_REPLY_IN_THREAD
```

关闭线程回复适用于**所有**发送路径——包括最终回答、流式更新、中间说明、工具进度气泡以及进程外定时任务投递（`deliver=buzz`）。

## 访问控制

默认情况下允许列表为空，这意味着只有当 `BUZZ_ALLOW_ALL_USERS=true` 时，所有在频道中提及智能体的社区成员才会收到回复；否则可通过在 `BUZZ_ALLOWED_USERS`（或 `config.yaml` 中的 `allowed_users`）中列出 npub 或十六进制公钥来限制访问。社区成员身份本身由中继器强制校验——只有成员才能发帖。

允许列表同样控制着**入站附件**的下载：中继器上的媒体文件会使用智能体自身的 Buzz 凭据拉取，因此仅当发件人获得 Gateway 明确授权时才会执行下载。若授权被拒绝、缺失或失败，消息文本将保持原样，且不会发起任何携带凭据的请求。

定时任务与通知（`deliver=buzz`）会投递到**主频道（home channel）**——若设置了 `BUZZ_HOME_CHANNEL` 则使用该频道，否则使用第一个被监听的频道——即使定时任务在 Gateway 进程之外运行也能正常工作。

## 入站附件

带有原生 NIP-94 `imeta` 标签的 Buzz 消息可以向智能体传递图片、音频、视频和文档。Hermes 仅在消息通过自我回声、提及检查和发件人授权校验之后才会下载附件。每个文件都必须使用 HTTPS，并声明精确的字节大小和 SHA-256 摘要；重定向、URL 中的凭据、URL 片段、超大负载以及完整性校验不匹配都会被拒绝。

中继器自身的 HTTPS 来源会自动受信任。如果社区将媒体存储在其他公开来源上，请将其精确的 `host` 或 `host:port` 添加到 `gateway.platforms.buzz.extra` 下的 `attachment_hosts` 中。非默认端口必须显式列出。需要通过 Buzz CLI 认证获取的受保护媒体不会走这条原生公开 URL 路径。

## 启动网关

```bash
hermes gateway start
```

使用 `hermes gateway status` 检查状态——其中会报告 Buzz 的连接状态，仅通过环境变量配置时同样适用。

## 注意事项与限制

- **Buzz 会话的终端工具子进程可访问 `BUZZ_*` 环境变量** — 当会话所属平台为 `buzz` 或当前进程为 Buzz Desktop 托管智能体（`BUZZ_MANAGED_AGENT`）时，`BUZZ_PRIVATE_KEY`、`BUZZ_AUTH_TAG`、`BUZZ_RELAY_URL` 及其他 `BUZZ_*` 变量会透传给终端子进程，因此智能体可以直接调用 `buzz` CLI（例如 `buzz messages send ...`）。同一主机上的非 Buzz 会话、`execute_code` 以及其他非终端派生进程仍保持隔离状态。
- **入站流式传输配有看门狗机制。** 在 WebSocket 传输模式下，如果连接连续五分钟无数据，或中继器在底层关闭了套接字，适配器会断开并按退避策略重连；在此期间，Gateway 健康检查（`/health/detailed`、仪表盘状态）会将 Buzz 报告为 `retrying`，而非 `connected`。在 `poll` 传输模式下，适配器会每隔 `poll_interval` 秒（默认 4 秒）对每个监听的频道轮询一次 `buzz messages get`，因此可能会存在最多一个轮询周期的延迟。
- （重新）连接时，适配器会以最新事件初始化其高水位标记，因此不会将频道历史记录重放给智能体。
- 新的私信对话会自动被发现（每隔几次轮询扫描检查一次）。
- 私钥通过子进程环境变量传递给 CLI——绝不会出现在命令行参数（argv）或日志中。
