# IRC

IRC 适配器把 Hermes 连接到任意 IRC 服务器，转发 IRC 频道（或私聊）与智能体之间的消息。它通过 Python 标准库的 `asyncio` 说话 IRC 协议——**无外部依赖、无 SDK、无守护进程**。它支持 [Libera.Chat](https://libera.chat/) 等公共网络以及任何自托管 ircd。

IRC 是纯文本：没有语音、图片、文件、线程、反应、输入指示或流式支持——回复以 `PRIVMSG` 行发送，长消息会被切分以适应 IRC 行限制。

> 运行 `hermes gateway setup` 并选择 **IRC** 可获得引导式 walkthrough。

## 前置条件

- 一个要连接的 IRC 服务器（例如 `irc.libera.chat`）
- 一个要加入的频道（例如 `#hermes`）——逗号分隔可加入多个
- 机器人的昵称（默认：`hermes-bot`）
- 可选：已注册的 nick + NickServ 密码（网络要求身份验证时）

## 配置 Hermes

可以通过两种方式配置 IRC——环境变量（快速 env-only 设置）或 `~/.hermes/config.yaml` 中的 `gateway` 块。

### 方式 A — config.yaml

```yaml
gateway:
  platforms:
    irc:
      enabled: true
      extra:
        server: irc.libera.chat
        port: 6697
        nickname: hermes-bot
        channel: "#hermes"
        use_tls: true
        server_password: "" # 可选的服务器密码
        nickserv_password: "" # 可选的 NickServ 身份验证
        allowed_users: [] # 空 = 允许所有人，或列出 nick
        max_message_length: 450 # IRC 行限制（安全默认值）
```

### 方式 B — 环境变量

| 变量                    | 必填 | 描述                                                |
| ----------------------- | :--: | --------------------------------------------------- |
| `IRC_SERVER`            |  ✅  | IRC 服务器主机名（例如 `irc.libera.chat`）          |
| `IRC_CHANNEL`           |  ✅  | 要加入的频道——逗号分隔可加入多个                    |
| `IRC_NICKNAME`          |  ✅  | 机器人昵称（默认：`hermes-bot`）                    |
| `IRC_PORT`              |  —   | 服务器端口（默认：TLS 下 `6697`，非 TLS 下 `6667`） |
| `IRC_USE_TLS`           |  —   | 使用 TLS（`true`/`false`；6697 端口默认 `true`）    |
| `IRC_SERVER_PASSWORD`   |  —   | `PASS` 命令的服务器密码                             |
| `IRC_NICKSERV_PASSWORD` |  —   | 连接时自动 IDENTIFY 的 NickServ 密码                |
| `IRC_ALLOWED_USERS`     |  —   | 允许与机器人对话的 nick，逗号分隔                   |
| `IRC_ALLOW_ALL_USERS`   |  —   | 允许频道内任何人与机器人对话（仅开发）              |
| `IRC_HOME_CHANNEL`      |  —   | cron / 通知投递的频道（默认为 `IRC_CHANNEL`）       |

## 访问控制

默认只有列在 `allowed_users`（或 `IRC_ALLOWED_USERS`）中的 nick 可与机器人对话。列表为空**且**设置 `IRC_ALLOW_ALL_USERS=true` 时，允许频道内任何人与 Hermes 聊天——便于测试，但不推荐在公共网络使用，因为除非网络强制 NickServ，IRC nick 未认证。

如果你的网络注册 nick，设置 `IRC_NICKSERV_PASSWORD`（或 `nickserv_password`），以便机器人连接时向 NickServ 标识并保留注册的 nick。

## 频道 vs. 私聊

- 加入频道中的消息被视为**群组**对话。
- 发给机器人的私聊被视为**直接消息**。

Cron 任务和通知投递到**主频道**——若设置 `IRC_HOME_CHANNEL` 则用它，否则用第一个 `IRC_CHANNEL`。

## 运行网关

```bash
hermes gateway start
```

用 `hermes gateway status` 检查状态——包括仅 env 配置，IRC 连接状态都会在此报告。

## 注意事项

- 长智能体回复会自动切分为多条 `PRIVMSG` 行，以保持在 IRC 行限制内（`max_message_length`，协议开销后默认 450 字节）。
- 适配器会按 server+nick 获取作用域凭证锁，因此两个 Hermes 智能体不会争抢同一 IRC 身份。
