---
sidebar_position: 18
---

# Photon iMessage

通过 [Photon][photon] 将 Hermes 接入 **iMessage**。Photon 是一项托管服务，负责处理 Apple 号码分配与防滥用层，因此你无需自己搭建和维护 Mac 中继服务器。

免费版使用 Photon 的共享 iMessage 号码池——不同收件人看到的发送号码可能不同，但同一段会话会保持号码稳定。付费的商业版（Business）会为所有用户提供同一个专属号码；插件同时支持这两种方案，推荐从免费版开始上手。

:::info[免费开始]
Photon 的共享号码池完全免费。从 Hermes 发送你的第一条 iMessage 无需任何订阅——只需一个可绑定到你账号的手机号即可。
:::

## 架构

Photon 是一个与 Discord 或 Slack 类似的**长连接**通道——**无需配置 Webhook、无需公网 URL，也无需管理签名密钥。**

`spectrum-ts` SDK 通过一条长生命周期的 **gRPC 流**与 Photon 进行双向通信。由于该 SDK 仅支持 TypeScript，Hermes 会在一个受监控的轻量级 **Node sidecar** 中运行它，并通过回环地址（loopback）与其通信：

- **入站（Inbound）**——sidecar 消费 SDK 的 `app.messages` gRPC 流，并通过回环地址 `GET /inbound`（NDJSON 格式）将每条消息转发给 Python 适配器。适配器会进行去重并分发给智能体；如果流断开，会自动重连。
- **出站（Outbound）**——回复会通过回环 POST 请求发送给 sidecar，再由 sidecar 调用 SDK 的 `space.send(...)`。

Python 插件会自动启动、监控并关闭 sidecar。

## 前置条件

- 一个 Photon 账号——前往 [app.photon.codes][app] 注册
- Node.js：当可用时，Hermes 会使用其托管的 Node。`hermes pm install node` 可安装固定版本；适配器也可回退使用 PATH 中的 Node。
- 一个可以接收 iMessage 的手机号（用于绑定你的账号）

就是这么简单——无需配置公网 URL 或内网穿透隧道。

## 首次配置

你可以运行统一的网关配置向导并选择 **Photon iMessage**：

```bash
hermes gateway setup
```

……或者直接运行 Photon 配置命令（向导内部调用的也是同一流程）：

```bash
# 一次性完成设备码登录 + 项目配置 + 用户注册 + sidecar 依赖安装
hermes photon setup --phone +15551234567
```

该配置流程会按顺序执行以下操作：

1. **设备码登录**（`client_id=photon-cli`）——打开 `https://app.photon.codes/` 进行授权并保存 bearer token。
2. **查找或创建**你账号下的 `Hermes Agent` 项目。
3. **启用 Spectrum**，读取该项目的 Spectrum ID，并轮换项目密钥（project secret）。
4. **注册你的手机号**为 Spectrum 用户——如果该号码对应的用户已存在则会跳过，因此重复运行也是安全的。
5. **输出分配给你的 iMessage 号码**——即你发送短信联系智能体时使用的号码。
6. **在插件的 sidecar 目录中运行 `npm install`**。在只读/不可变安装目录（如托管 Docker 镜像、Podman、Nix）中，sidecar 会自动回退到 `~/.hermes/photon/sidecar` 下的可写镜像目录；如需显式指定位置，可设置 `PHOTON_SIDECAR_DIR`。

运行时凭据会写入 `~/.hermes/.env`（`PHOTON_PROJECT_ID` 为 Spectrum 项目 ID，以及 `PHOTON_PROJECT_SECRET`），与其他所有通道保存令牌的位置一致。管理元数据（设备令牌、控制台项目 ID）则保存在 `~/.hermes/auth.json` 的 `credential_pool.photon` / `credential_pool.photon_project` 下。

## 授权用户

Photon 采用与其他所有 Hermes 通道相同的授权模型。可任选以下一种方式：

**私信配对（默认）。** 当未知号码向你的 Photon 号码发送消息时，Hermes 会回复一个配对码。使用以下命令批准：

```bash
hermes pairing approve photon <CODE>
```

使用 `hermes pairing list` 查看待处理的配对码和已批准的用户。

**预先授权指定号码**（在 `~/.hermes/.env` 中配置）：

```bash
PHOTON_ALLOWED_USERS=+15551234567,+15559876543
```

**开放访问**（仅限开发环境，在 `~/.hermes/.env` 中配置）：

```bash
PHOTON_ALLOW_ALL_USERS=true
```

当设置了 `PHOTON_ALLOWED_USERS` 时，来自未知发送者的消息会被静默忽略，而不会收到配对码（配置白名单即表明你有意限制访问）。

### 在群聊中要求提及（@）

默认情况下，Hermes 会回复所有已授权的私信和群聊消息。若想让群聊改为按需触发，可启用提及限制（私信仍始终响应）：

```yaml
gateway:
  platforms:
    photon:
      enabled: true
      require_mention: true
```

启用 `require_mention: true` 后，群聊消息除非匹配唤醒词模式，否则将被忽略。默认模式会匹配 `Hermes` 及 `@Hermes agent` 的各种变体。如需自定义智能体名称，可设置正则表达式模式：

```yaml
gateway:
  platforms:
    photon:
      require_mention: true
      mention_patterns:
        - '(?<![\\w@])@?amos\\b[,:\\-]?'
```

这两个配置项也均支持环境变量（`PHOTON_REQUIRE_MENTION`、`PHOTON_MENTION_PATTERNS`）。这与 BlueBubbles iMessage 通道使用的是同一套提及限制模型。

## 启动网关

```bash
hermes gateway start
```

你会看到类似如下输出：

```
[photon] connected — sidecar on 127.0.0.1:8789, streaming inbound over gRPC
```

向分配给你的号码发送一条 iMessage，Hermes 就会回复。

## 状态与故障排查

```bash
hermes photon status
```

该命令会输出已保存的凭据、sidecar 健康状态、你注册的手机号以及 Hermes 使用的已分配 iMessage 号码。当存在 Photon 令牌和控制台项目时，`status` 会从控制台刷新缺失的号码行，而不会分配新号码。

```
Photon iMessage status
──────────────────────
  device token        : ✓ stored
  dashboard project   : 3c90c3cc-0d44-4b50-...
  spectrum project id : sp-...
  project secret      : ✓ stored
  my number           : +15551234567
  assigned number     : +16282679185
  node binary         : /usr/bin/node
  sidecar deps        : ✓ installed
```

常见问题：

- **`sidecar deps : ✗ run hermes photon install-sidecar`** — 已安装 Node，但尚未安装 `spectrum-ts`。请运行提示的命令。
- **`device token : ✗ missing`** — 请运行 `hermes photon setup` 进行登录。
- **`No iMessage line assigned yet`** — 已启用 Spectrum 但尚未分配号码；请重新运行 `hermes photon setup` 或前往[控制台][app]检查。
- **Sidecar 无法启动** — 请确认 `node --version` 为 18.17+，且 `hermes photon install-sidecar` 已无错完成。

## 当前限制

- **入站附件仅支持元数据。** 入站事件会携带文件名和 MIME 类型；智能体会看到一个标记，但尚无法读取字节内容。SDK 已通过 `content.read()` 暴露了附件字节数据，因此这一能力将在后续的 sidecar 更新中补齐。
- **支持出站附件。** Hermes 可通过 sidecar 的 `/send-attachment` 端点，借助 spectrum-ts 的 `attachment()` / `voice()` 内容构造器发送图片、语音消息、视频和文档。附带说明文字（caption）会在媒体消息之后作为一条独立的 iMessage 气泡发出。
- **支持原生投票。** Hermes 可通过 sidecar 的 `/send-poll` 端点，借助 spectrum-ts 的 `poll()` 构造器发送投票内容。
- **支持已读回执。** sidecar 在将入站 iMessage 转发给 Hermes 后会将其标为已读，因此发送方无需等待模型或工具轮次执行即可看到 `Read` 状态。针对 Hermes 已发送消息的入站回执会被当作在线状态遥测数据消费，不会触发新的智能体轮次。设置 `PHOTON_READ_RECEIPTS=false` 可使消息保持在 `Delivered` 状态。
- **支持消息特效。** Hermes 可通过 sidecar 的 `/send-effect` 端点，借助 spectrum-ts 的 iMessage `effect()` 构造器发送带有原生 iMessage 气泡/全屏特效的文本。
- **Photon 的免费额度：** 每个服务器每天 5,000 条消息，每个共享号码每天 50 次新会话发起。如需提高额度，请发送邮件至 `help@photon.codes`。
- **定时任务（Cron）与独立发送命令需要网关处于运行状态。** 进程外发送方（cron 任务、`hermes send`、控制台）会复用网关启动的 sidecar——它们会从 `<hermes-home>/photon-sidecar.json` 读取其端口和令牌（该文件在 sidecar 通过健康检查后写入，并在其停止时移除）。如果独立发送命令提示网关似乎未运行，请先启动（或重启）网关。
- **共享/免费版号码无法主动向新目标发起会话。** 这是 Photon 侧的策略限制：共享号码只能在对方号码先给该号码发过短信后，才能向对方发送消息。即使 Hermes 配置完全正确，通过 cron 或独立发送命令向全新收件人发送消息仍会被 Photon 拒绝——你可以先让收件人给该号码发一次消息，或者升级使用专属号码。

## 环境变量

| 变量 | 默认值 | 说明 |
| -------------------------- | ----------------------- | ------------------------------------------------------------- |
| `PHOTON_PROJECT_ID` | 来自 `.env` | Spectrum 项目 ID（即 SDK 中的 `projectId`）；由 setup 自动设置 |
| `PHOTON_PROJECT_SECRET` | 来自 `.env` | 项目密钥；由 setup 自动设置 |
| `PHOTON_SIDECAR_PORT` | `8789` | sidecar 控制与入站通道使用的回环端口 |
| `PHOTON_SIDECAR_AUTOSTART` | `true` | 适配器是否自动拉起 sidecar |
| `PHOTON_HOME_CHANNEL` | （未设置） | 用于 cron / 通知的默认 space ID |
| `PHOTON_HOME_CHANNEL_NAME` | （未设置） | 主通道的可读名称标签 |
| `PHOTON_ALLOWED_USERS` | （未设置） | 以逗号分隔的 E.164 号码白名单 |
| `PHOTON_ALLOW_ALL_USERS` | `false` | 仅限开发环境——允许任何发送者 |
| `PHOTON_REQUIRE_MENTION` | `false` | 在群聊中响应前是否需要唤醒词 |
| `PHOTON_MENTION_PATTERNS` | Hermes 唤醒词 | 群聊提及匹配的正则表达式（支持 JSON 列表 / 逗号 / 换行分隔） |
| `PHOTON_DASHBOARD_HOST` | `app.photon.codes` | 覆盖控制台 / 设备登录主机地址 |
| `PHOTON_SPECTRUM_HOST` | `spectrum.photon.codes` | 覆盖 Spectrum API 主机地址 |

[photon]: https://photon.codes/
[app]: https://app.photon.codes/
