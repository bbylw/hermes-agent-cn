---
sidebar_position: 30
title: "Hermes Relay"
description: "通过持有平台凭据的连接器将 Hermes 接入消息平台——涵盖注册、能力、配置与故障排查"
---

# Hermes Relay（连接器）

:::warning[实验性]
Relay 目前处于**实验性**阶段。在系统验证期间，传输协议、鉴权方案和配置格式可能会在没有弃用过渡期的情况下发生变更。
:::

Hermes Relay 本身并不是一个聊天平台，而是一套**连接器系统**，它能让你的 Gateway 在**不持有任何平台凭据**的情况下，代理接入一个或多个真实的消息平台（如 Discord、Telegram、Slack、WhatsApp 等）。由一个独立的服务——即 *connector*（连接器）——持有平台的 Bot Token 和网络连接。你的 Gateway 会通过一条经过鉴权的 WebSocket 连接主动**向外**拨号至连接器，在握手阶段接收能力描述符，随后通过该连接交换标准化后的消息事件（入站）和操作指令（出站）。

核心特性：

- **仅出站的网络连接。** Gateway 永远不需要开放入站端口。入站消息会沿 Gateway 主动拨号建立的同一条 WebSocket 连接回传，因此 Relay 可以在 NAT 之后以及没有公网 IP 的主机上正常使用。
- **Gateway 上不存储任何平台密钥。** Bot Token 保存在连接器端。需要鉴权的平台媒体 URL 也会由连接器侧重新托管，因此平台凭据永远不会在网络链路中传输。
- **平台无关性。** Gateway 会从握手描述符中获知所代理平台具备哪些能力（包括消息长度限制、Markdown 方言、是否支持编辑/话题/流式输出，以及具体支持的操作集合），而不依赖硬编码的平台逻辑。

Gateway ⇄ 连接器的正式接口规范位于代码仓库的 `docs/relay-connector-contract.md`。

## 何时使用 Relay

Relay 适用于由托管或共享的连接器服务统一管理平台侧的部署场景——例如多租户托管环境下由一个共享 Bot 代理多个用户的 Agent，或者不希望在 Gateway 所在机器上存放 Bot Token 的架构。如果你直接运行自己的 Bot，请改用原生的平台适配器（[Telegram](./telegram.md)、[Discord](./discord.md) 等）。

## 注册（Enrollment）

自托管的 Gateway 使用每个 Gateway 专属的密钥向连接器进行鉴权。执行 `hermes gateway enroll` 可以用一个**一次性注册令牌**（由连接器在为租户开通路由时签发，并随 Gateway 配置一同下发）兑换该密钥：

```bash
hermes gateway enroll \
  --token <enrollment-token> \
  --connector-url wss://connector.example.com/relay
```

它的执行流程如下：

1. 从现有登录态（`~/.hermes/auth.json`）中获取最新的 Nous Portal 访问令牌，以此证明你所属的 Nous 组织（租户）。如果配置了 `gateway.idp.token_url`，则会改用你自己的 IdP（适用于离线/自托管 IdP 路径，不涉及 Nous Portal）：同时配置 `client_id`/`client_secret` 时会执行通用的 OAuth2 客户端凭据（client-credentials）授权；若两者均未配置，则将该 URL 视为环境令牌端点（即通过普通 GET 请求直接返回令牌响应体——元数据服务器模式，例如 Domino 的 `$DOMINO_API_PROXY/access-token`）。仅配置这两个凭据中的其中一个属于配置错误。
2. 通过 TLS 将注册令牌和 Gateway ID 以 POST 请求发送至连接器的 `/relay/enroll` 端点。
3. 连接器验证令牌（包括签名、一次性使用限制、租户匹配），生成每个 Gateway 专属的密钥及每个租户专属的投递密钥（delivery key），并一次性返回。
4. 将凭据持久化写入 `~/.hermes/.env`：`GATEWAY_RELAY_ID`、`GATEWAY_RELAY_SECRET`、`GATEWAY_RELAY_DELIVERY_KEY`（若提供了 `GATEWAY_RELAY_URL` / `GATEWAY_RELAY_WAKE_URL`，也会一并写入）。

之后重启 Gateway 即可加载新的环境变量。

参数说明：

| 参数 | 说明 |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--token` | 一次性注册令牌。也可以通过 `GATEWAY_RELAY_ENROLL_TOKEN` 设置。 |
| `--connector-url` | 连接器基础 URL 或 Relay URL（`wss://…/relay` 或 `https://…`）。也可以通过 `GATEWAY_RELAY_URL` 或 `config.yaml` 中的 `gateway.relay_url` 设置。 |
| `--gateway-id` | 当前 Gateway 实例的稳定 ID（用于实现精细化的熔断/停用控制）。默认为 `gw-<hostname>`。 |
| `--wake-url` | 可选的可达 URL；当 Gateway 处于空闲状态期间有缓冲任务到达时，连接器会向该 URL 发送无载荷的 GET 请求以唤醒 Gateway。该配置会持久化为 `GATEWAY_RELAY_WAKE_URL`。即使不配置此项，Gateway 也会在下次重新连接时拉取并消费所有缓冲消息。 |

:::note[托管安装]
`hermes gateway enroll` 无法在托管/云端托管安装环境中运行——在此类环境中，托管平台会直接将 Relay 密钥注入容器环境变量。
:::

## 配置

当配置了连接器 Relay URL 时，Relay 会自动激活。若部署环境自动注入了该 URL，但你希望某个 Agent 不启用 Relay，可以在 `config.yaml` 中禁用该平台：

```yaml
platforms:
  relay:
    enabled: false
```

- **显式禁用优先。** 当设置 `enabled: false` 时，即使设置了 `gateway.relay_url` 或 `GATEWAY_RELAY_URL`，Gateway 也不会解析身份令牌、不会开通或重写 `GATEWAY_RELAY_*` 凭据、不会注册 Relay 适配器，也不会发送相关性策略（relevance policy）。原生消息适配器会像未配置 Relay URL 时一样正常连接，定时任务（cron）投递也不会将任何平台视为由 Relay 代理。
- **省略 `enabled` 时保留基于 URL 的激活机制。** 仅设置 `enabled: true` 仍需要配置连接器 URL。与其他所有平台一样，`gateway.json` 中的 `enabled: false` 仅作参考提示；请将退出开关（opt-out）配置在 `config.yaml`（用户配置或托管配置）中。

最终生效结果由 Gateway 加载器所使用的相同配置文件及合并逻辑决定（顶层或 `gateway.platforms` 配置块，以及托管覆盖层），并在激活时应用。修改配置后请重启 Gateway；已建立的 Relay 连接不会主动断开。在运行时 Relay 被禁用的情况下，`hermes gateway enroll` 依然可用。

连接器 URL 必须使用 `wss://` 或 `https://`。仅当连接器位于同一台机器（如 `localhost`、`127.0.0.1` 或 `::1` 等回环地址）时才允许使用明文 `ws://` 和 `http://`，且这些请求会跳过已配置的任何 HTTP 代理。对于其他任何主机，`hermes gateway enroll` 会报错并停止，Gateway 也会跳过自主开通（self-provisioning）、相关性策略发送及带鉴权的 WebSocket 拨号，因为上述操作都会以未加密方式发送令牌或 Relay 密钥。连接器若重定向至此类明文 URL，也会以同样方式被拒绝。

| 配置项 | 位置 | 含义 |
| ----------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GATEWAY_RELAY_URL` | env (`~/.hermes/.env`) | 连接器 Relay WebSocket URL。除非在平台配置中显式禁用，否则将启用 Relay。 |
| `gateway.relay_url` | `config.yaml` | 同上，为配置文件写法（环境变量优先）。 |
| `GATEWAY_RELAY_ID` | env | 当前 Gateway 实例的 ID（由 `enroll` 写入）。 |
| `GATEWAY_RELAY_SECRET` | env | 用于 WebSocket 升级握手鉴权的 Gateway 专属密钥（由 `enroll` 写入）。 |
| `GATEWAY_RELAY_DELIVERY_KEY` | env | 租户专属投递密钥（由 `enroll` 写入；保留用于前向兼容）。 |
| `GATEWAY_RELAY_WAKE_URL` / `gateway.relay_wake_url` | env / `config.yaml` | 可选的唤醒触发目标 URL，用于唤醒空闲或挂起的 Gateway。 |
| `GATEWAY_RELAY_DISPLAY_NAME` / `gateway.relay_display_name` | env / `config.yaml` | 连接器为当前 Gateway 显示的名称。默认使用当前皮肤（skin）的 Agent 名称。 |
| `GATEWAY_RELAY_PLATFORMS` | env | 当前 Gateway 通过同一条连接代理的平台列表，以逗号分隔（例如 `discord,telegram`）。通常由部署系统或编排器自动写入。 |
| `GATEWAY_RELAY_BOT_IDS` | env | 各平台 Bot 身份的 JSON 映射，例如 `{\"discord\": {\"botId\": \"…\"}}`。与 `GATEWAY_RELAY_PLATFORMS` 配套使用。 |
| `gateway.idp.token_url` | `config.yaml` | 设置后，注册与开通流程将向你自己的 IdP 而非 Nous Portal 进行鉴权：若同时设置了 `gateway.idp.client_id`/`client_secret`，则使用 OAuth2 客户端凭据模式；否则视为环境令牌端点（普通 GET 请求返回原始令牌或 `{\"access_token\": …}`）。 |
## 支持的功能

中继连接实际可用的功能会在握手阶段协商确定：连接器会广播其 `supported_ops` 列表，网关仅使用连接器明确声明支持的操作（较旧的连接器会回退到传统的 `send`/`edit`/`typing`/`follow_up` 操作集）。各平台的能力标志（基于编辑的流式输出、话题线程、草稿流式输出、Markdown 方言、消息长度限制）同样来自握手描述符。在该协商机制的约束下，中继支持以下功能：

- **文本消息与流式输出** —— 支持发送和回复消息；当前端平台支持消息编辑时，还支持基于消息编辑的渐进式流式输出，否则输出会降级为每段发送一条独立消息。
- **双向媒体传输** —— 出站的图片、语音、音频、视频和文档会上传至连接器（或通过公开 URL 引用），并附带说明文字通过各平台的原生上传通道发送。入站附件会本地化为文件供智能体使用；受鉴权保护的平台 URL 会在连接器侧重新托管，因此平台凭据永远不会触达网关。重新托管的媒体文件大小上限为 25 MB，且具有有效期（约 1 小时）。
- **原生交互式提示** —— 执行审批、操作确认以及澄清问题会使用**平台原生控件**（Discord 按钮、Telegram 内联键盘、Slack Block Kit 交互组件、WhatsApp 按钮/列表消息）进行渲染，而不是降级为带编号的纯文本选项。按钮点击会作为来自实际点击用户的已鉴权提示响应返回，因此网关的授权校验机制会像处理手动输入的回复一样严格生效。提示的过期时间在网关侧强制执行。
- **表情回应确认生命周期** —— 机器人的处理状态表情回应（处理中显示 👀，完成时显示 ✅/❌）可通过中继正常工作。表情回应采用尽力而为（best-effort）策略：表情添加失败绝不会导致当前对话轮次失败。
- **话题线程生命周期** —— 通过平台抽象操作 `thread_create` / `thread_rename` 创建交接线程并重命名线程（包括由大语言模型生成标题的语义重命名），并带有防覆盖保护机制，以确保人工手动重命名的结果优先保留。具体可用性取决于对应平台（例如 Slack 线程无法重命名；WhatsApp 不支持线程）。
- **正在输入状态指示** —— 网关在处理期间会通过连接器向外发送“正在输入”（以及“停止输入”）状态。
- **会话元数据** —— 当连接器声明支持该操作时，`get_chat_info` 查询会代理转发至连接器。
- **缓冲投递与唤醒** —— 当网关进入空闲状态或断开连接时，连接器会持久化缓冲入站消息，并在网关重连时按顺序重放（采用确认门控机制，保证消息不丢失且不重复）。如果注册了唤醒 URL，当有缓冲任务到达处于休眠状态的网关时，连接器会向该 URL 发送唤醒请求。

支持多平台前端接入：单个网关可通过同一条中继连接同时接入多个平台（例如同时接入 Discord *与* Telegram），每条出站消息都会标记其目标平台。

## 故障排查

**注册（Enrollment）失败并返回 401** —— 连接器无法验证身份令牌。请使用 `hermes auth add nous`（或 `hermes setup`）重新登录后重试。

**注册失败并返回 403** —— 注册令牌无效、已过期、已被使用，或属于其他租户。注册令牌为一次性使用；请向为你配置租户路由的管理员重新申请一个新的令牌。

**"Could not reach the connector"（无法连接到连接器）** —— 请检查连接器 URL。你可以直接粘贴 `wss://…/relay` 拨号 URL 或 `https://…` 基础 URL，CLI 会自动在两者之间进行转换。

**`enroll` 拒绝运行** —— 当前处于托管（managed/hosted）安装环境中，中继密钥已由托管平台自动配置。自助注册（self-enrollment）仅适用于自托管网关。

**中继平台此前正常运行，之后显示为已禁用（disabled）** —— 在握手成功*之后*出现关闭码为 4401 的 WebSocket 关闭，表示网关的密钥已被吊销（例如实例已被释放或下线）。此时网关会主动停止重连并将中继状态报告为已禁用，而不会继续重试。而在任何成功握手*之前*出现的 4401 则会被视为密钥尚未完成下发的临时竞态情况，并按正常流程进行重试。

**注册后没有任何变化** —— 网关仅在启动时读取 `GATEWAY_RELAY_*` 配置。请重启网关（`hermes gateway restart`）。

**入站附件丢失，且日志提示某个 `/relay/media/` URL "is not on the relay origin"（不在中继源站上）** —— 网关仅向 `GATEWAY_RELAY_URL` 所在的源站（origin）发送 Bearer 凭据，但连接器是使用其 `PUBLIC_BASE_URL` 来生成重新托管的媒体 URL 的。请将这两者指向相同的协议（scheme）、主机名（host）和端口（port）。

**某项功能（按钮、媒体、线程等）静默降级为纯文本** —— 对应平台的连接器在握手阶段的 `supported_ops` 中未声明支持该操作。网关会主动回退到纯文本行为，而不会向连接器发送其无法处理的操作。
