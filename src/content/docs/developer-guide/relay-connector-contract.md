---
title: "Relay ↔ Connector 契约"
description: "Hermes Gateway 中继适配器与外部连接器之间的通信契约（实验性）"
---

# Relay ↔ Connector 契约（v1，实验性）

> **状态：** 实验性（EXPERIMENTAL）。在至少两个实际的 Class-1 平台（Discord + Telegram）完成验证之前，本契约**可能会在不经过弃用周期的情况下发生变更**。实验阶段的演进**仅采用增量方式（additive-only）**，并受 `contract_version` 门控。若发生破坏性变更，两个仓库将同步更新。

本文档是 **Hermes Gateway**（Python，`gateway/relay/`）与**连接器**（Node/TypeScript，`NousResearch/gateway-gateway`）之间的正式接口规范。连接器实现者的首要操作就是阅读本文档。

Gateway 运行一个通用的 `RelayAdapter`，由它**主动拨号连接**至连接器，在握手阶段接收 `CapabilityDescriptor`，随后通过按轮次建立的双向 WebSocket 交换标准化的 `MessageEvent`（入站）与动作（出站）。Gateway 永远不会得知前端具体对接的是哪个平台；所有特定于平台的 Socket 与身份逻辑均由连接器全权负责。

---

## 1. 握手

1. Gateway 打开传输连接（`connect`）。
2. Gateway 调用 `handshake()`；连接器返回一个 `CapabilityDescriptor`（第 2 节），用于描述该适配器实例前端所对接的平台。
3. Gateway 根据该描述符配置适配器（字符限制、长度单位、线程/草稿/编辑/Markdown 能力），并注册一个入站处理器。
4. 随后连接器持续流式推送入站事件并接收出站动作。

描述符中携带有 `contract_version`（当前为 `1`）。Gateway 会忽略未知的描述符字段（前向兼容），并使用默认值填充缺失的可选字段。

---

## 2. CapabilityDescriptor（握手载荷）

JSON 对象。唯一真实来源：`gateway/relay/descriptor.py`。

| 字段 | 类型 | 必填 | 含义 |
| -------------------------------- | -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contract_version` | int | 是 | 契约版本（同一主版本内仅允许增量扩展）。 |
| `platform` | string | 是 | 平台名称（例如 `"discord"`、`"telegram"`）。 |
| `label` | string | 是 | 人类可读的显示标签。 |
| `max_message_length` | int | 是 | 字符数上限；Gateway 将其暴露为 `MAX_MESSAGE_LENGTH`。0 → 按 4096 处理。 |
| `supports_draft_streaming` | bool | 是 | 是否支持原生草稿流式预览。 |
| `supports_edit` | bool | 是 | 是否支持基于编辑的流式输出；若为 false，消费端将降级为每段发送一条消息。 |
| `supports_threads` | bool | 是 | 是否支持 `create_handoff_thread` 能力。 |
| `markdown_dialect` | string | 是 | `"plain"`、`"markdown_v2"`、`"discord"` 等（决定 `supports_code_blocks`）。 |
| `len_unit` | string | 是 | `"chars"`（内置 `len`）或 `"utf16"`（Telegram UTF-16 代码单元）。 |
| `emoji` | string | 否 | 显示用表情符号（默认 🔌）。 |
| `platform_hint` | string | 否 | 系统提示词中的平台提示信息。 |
| `pii_safe` | bool | 否 | 是否在会话描述中对个人身份信息（PII）进行脱敏。 |
| `supports_context` | bool | 否 | 连接器是否能为该平台上被寻址的轮次提供周围频道/群组**上下文**（模型 A 按需历史拉取 —— Discord/Slack/Matrix；模型 B 被动缓冲区 —— Telegram/Signal/WhatsApp）。默认为 false ⇒ 入站事件不会附加 `context`。参见 §3。 |
| `supports_inchannel_continuable` | bool | 否 | 该平台是否能承载**扁平可延续的定时任务界面**（原生 Slack 的 `cron_continuable_surface: in_channel`）：简报作为顶层消息发布在频道/私信中，直接回复即可通过扁平的 `(platform, chat_id, None)` 会话延续该任务。默认为 false ⇒ Gateway 的调度器会安全回退至线程模式（D6 门控），从而确保旧版连接器保持现有的线程行为。 |
| `supports_block_formatting` | bool | 否 | 当 Gateway 在 `send`/`edit` 帧上标记 `metadata.format_hints` 时，该平台的发送端是否能根据原始 Markdown 渲染**块级格式**（Slack：针对表格/列表/代码块使用原生 `markdown` 块，并保留 mrkdwn 文本作为回退）。默认为 false ⇒ Gateway 永不附加该提示，旧版连接器绝不会收到此元数据。 |
| `supported_ops` | string[] | 否 | 操作级能力发现：连接器发送端为该平台实际实现的出站操作名称列表（例如 `["send", "edit", "typing", "follow_up", "get_chat_info"]`）。缺失或为空 ⇒ 表示连接器早于该字段引入，Gateway 将假定其仅支持旧版操作集（`send`/`edit`/`typing`/`follow_up`）；新操作仅在明确声明后才会被使用。 |

大多数字段都是 Gateway 现有 `PlatformEntry` 的投影；仅在运行时确定的字段（`len_unit`、`supports_*`、`markdown_dialect`）则来自活跃平台适配器的能力方法。

---
## 3. 入站：`MessageEvent` 信封

连接器将每个平台的传输事件规范化为 `MessageEvent`（`gateway/platforms/base.py`）并投递给网关。**入站流量通过网关的出站 `/relay` WebSocket 传输**（参见下方的传输说明）——连接器沿着网关已主动拨号建立的套接字向下推送 `inbound` 帧。网关根据内嵌的 `SessionSource` 调用 `build_session_key()` 来为会话建立键索引——因此，填充正确的区分符（discriminator）是连接器在正确性方面最核心的职责。

### 入站传输（WS 反向通道，而非 HTTP）

网关会**向外**拨号连接到连接器的 `/relay` WebSocket，用于完成握手、发送出站动作（§4）以及自身的 `/stop` 出口控制（§5）。入站流量则沿**同一套接字**反向传输：连接器通过网关的出站 WS 向下推送 `inbound` 帧（以及用于 §5 的 `interrupt_inbound` 帧）。**网关侧没有入站 HTTP 端点**——网关无需（且在托管模式下也无法）暴露任何入站端口；所有流量都经由它主动发起的连接流转。

**多实例路由。** 持有平台套接字（从而产生入站事件）的连接器实例，通常**并不是**网关将出站 WS 拨入的那个实例。因此，产生事件的实例会将该事件发布到连接器内部的 **relay 总线**（基于 Redis pub/sub；位于 `src/core/relayBus.ts` 的 `RelayBus`），并以租户（tenant）为键进行分发。每个连接器实例都会订阅该总线，并将每条消息路由到该租户在**本地**的会话（`RelayServer.routeBusMessage`）；只有真正持有网关套接字的那个实例才会执行投递，而没有该租户本地会话的实例则无操作（no-op）。因此，跨实例投递只是一次集群内部的 Redis 跳转，而不是公网 HTTP 调用。

帧（连接器 → 网关，经由 WS）：

- `{"type":"inbound", "event": <MessageEvent>, "bufferId"?}`
- `{"type":"interrupt_inbound", "session_key", "chat_id"}`（§5）
- `{"type":"passthrough_forward", "forward": <PassthroughForward>, "bufferId"?}`（§5.1）

**入站通道上下文（design relay-channel-context）。** 当源平台的描述符声明了 `supports_context`（§2）且该聊天为多方会话（`chat_type` ∈ group/channel/thread/forum，绝不为 `dm`）时，连接器可以（MAY）在入站 `MessageEvent` 上附加两个可选的增量字段：

- `context`：一组只读的周边消息数组（同一频道内，按从旧到新排列）——即连接器拉取（模式 A）或缓冲（模式 B）的邻近未定向闲聊消息。仅供参考：它永远不会触发智能体（触发决策已在连接器侧仅凭该定向事件独自做出）。网关会将其渲染到 `MessageEvent.channel_context` 中（与历史回填使用的只读注入路径相同）。
- `context_error`：布尔值，当平台支持上下文能力但拉取/缓冲失败、且连接器失效开放（fail-open）为空 `context` 时为 `true`（可观测性标记；通过连接器侧的投递 span 暴露）。

当这两个字段均缺省时 ⇒ 与当前行为逐字节完全一致。从不发送这些字段的连接器、处于 `dm` 中，或是不支持上下文的平台，都不会产生 `channel_context`。

`PassthroughForward` 是转发透传平面（passthrough-plane）请求的协议传输格式（2/3 类 Webhook——Discord 交互事件、Twilio）：`{platform, botId, method, path, headers: [[k,v],…], bodyB64, profile?}`。`profile` 为可选字段——当 NAS 为 Team-Gateway 交互解析出目标智能体时，连接器会标记该字段；省略该字段（单智能体网关）则保留向默认 `agent:main` 会话命名空间的传统路由，这与 `inbound` 帧中 `SessionSource` 已携带的 `profile` 字段相呼应（#60586）。消息体经过 base64 编码，以确保任意字节都能在换行分隔的 JSON（newline-delimited-JSON）传输中完好留存；网关将其 base64 解码回连接器转发时的精确字节（连接器已在边缘节点验证过提供方签名并剥离了所有共享身份凭据——§6——因此网关重新处理的是经过净化、不含令牌的消息体，并通过无令牌的 `follow_up` 路径对其做出响应）。参见 §3.1。

**信任机制。** WS 升级请求使用每个网关独立的密钥进行认证（§6.1），因此该通道在端到端上是受信任的——入站帧无需单独进行 HMAC 签名（经过认证的套接字已涵盖旧 HTTP 路径所需的逐次投递来源证明）。relay 总线那一跳处于连接器信任域内部（与租约、缓冲及能力存储处于同一信任域）。

> 本契约的早期草案曾通过带签名的 **HTTP POST** 将入站事件投递到 `gatewayEndpoint`（`HttpGatewayDelivery` + 网关侧的 `inbound_receiver`），并使用按租户分配的投递密钥进行 HMAC 签名。这要求每个网关都必须暴露一个可达的入站 URL——但对于没有公网 IP 的托管网关来说，这是不可能的。上述 WS 反向通道替代了该方案；按租户分配的投递密钥在开通配置（provision）时仍会保留以实现向前兼容，但不再用于入站投递。**透传平面**（2/3 类 Webhook，如 Discord 交互事件 / Twilio）历史上在发送 ACK 后的转发仍使用 `gatewayEndpoint`；阶段 5 §5.1 也将该转发迁移到了 WS 上（即上文的 `passthrough_forward` 帧），从而使托管网关实现零公网入站暴露面，一旦切换完成，`gatewayEndpoint` 即会退役。

### 3.1 透传平面转发（§5.1）

透传平面会在连接器边缘节点（EDGE）响应提供方对延迟敏感的 ACK（例如 Discord 要求在约 3 秒内返回的延迟交互响应），随后对真实请求执行**发后即忘（fire-and-forget）**的转发，将其发送至网关。该转发不需要返回响应（提供方已经得到满足），因此它通过 `passthrough_forward` 帧与 `inbound` 共用同一条出站 WS，而不再走 HTTP POST。网关通过常规的智能体路径处理解码后的请求（Discord 交互事件会被解码为 `MessageEvent` 并像普通消息一样处理；回复则经由出站 / `follow_up` 路径流出）。在线程/子区（thread）内发送的交互事件（局部 `channel.type` 为 10、11 或 12）会像文本通道中的线程消息一样建立键：`chat_type: thread`，`thread_id` = 该线程频道 ID，`parent_chat_id` = `channel.parent_id`。连接器针对该交互事件的能力绑定（capability binding）必须推导出相同的字段，否则后续的 `follow_up` 会指向一个保险库（vault）从未绑定过的会话。原始交互事件不包含聊天标签，因此网关会赋予它文本通道最近一次为该聊天携带的 `chat_name` / `chat_topic`（在观测到时即会记录，以便在重启后依然保留），并直接从交互事件本身确定用户名称：依次取公会昵称（guild nick）、全局名称（global name），最后是用户名（username）。连接器在处理文本消息时的 `user_display_name` 必须采用完全相同的解析方式，否则两个通道对同一用户的命名将会不一致。当转发经过缓冲时（阶段 5 §5.3 仅缓冲模式切换），帧中会包含 `bufferId`，网关在完成持久化交接后对其发送确认（ack）。

### SessionSource 字段（协议传输面）

事实来源（Source of truth）：`gateway/session.py` 中的 `SessionSource.to_dict()`。以下是网关在协议传输层接受的所有键。`platform`、`chat_id`、`chat_type`、`user_id`、`user_name`、`thread_id`、`chat_name` 和 `chat_topic` 始终存在（值可能为 `null`）；其余字段仅在设置时包含。

| 字段 | 类型 | 始终发送 | 含义 |
| ---------------- | ------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform` | string | 是 | 平台名称（与描述符的 `platform` 匹配）。 |
| `chat_id` | string | 是 | 主对话 ID（频道/聊天）。会话键区分符。 |
| `chat_type` | string | 是 | `dm` / `group` / `channel` / `thread` / `forum`。 |
| `chat_name` | string\|null | 是 | 人类可读的聊天名称。 |
| `user_id` | string\|null | 是 | 消息作者 ID。会话键区分符。 |
| `user_name` | string\|null | 是 | 作者显示名称。 |
| `thread_id` | string\|null | 是 | 位于线程/论坛主题中时的线程或主题 ID。会话键区分符。 |
| `chat_topic` | string\|null | 是 | 频道主题/描述（Discord、Slack）。 |
| `user_id_alt` | string | 否 | 平台特定的稳定备用 ID（Signal UUID、飞书 union_id）。 |
| `chat_id_alt` | string | 否 | 备用聊天 ID（例如 Signal 群组内部 ID）。 |
| `scope_id` | string | 否 | 平台中立的**作用域（scope）**区分符：Discord guild / Slack workspace / Matrix server。**Discord/Slack 作用域隔离所必需。** 会话键区分符。（自 D-Q2.5 传输格式迁移起为规范名称。） |
| `guild_id` | string | 否 | **历史遗留别名，连接器不再读取。** 自 D-Q2.5c 起，连接器仅读写 `scope_id`；网关全智能体范围的 `SessionSource.to_dict()` 出于非中继会话持久化的需要仍会输出 `guild_id`（镜像自 `scope_id`），因此它仍可能出现在传输层上，但连接器会忽略它。切勿依赖此字段。 |
| `parent_chat_id` | string | 否 | 当 `chat_id` 指向一个线程时，表示其父频道 ID。 |
| `message_id` | string | 否 | 触发消息的 ID（用于置顶/回复/表态）。 |

> `is_bot`（作者是否为机器人/Webhook 的分类标识）存在于网关侧的数据类中，但在 v1 中**有意不参与传输**——它不属于 `to_dict()` 的一部分。在它首先被添加到此处及 `to_dict()` 中（增量版本升级）之前，切勿将其添加到连接器的 `SessionSource` 中。
### 各平台的 SessionSource 区分字段

| 平台         | chat_id               | chat_type             | user_id               | thread_id              | scope_id                          |
| ------------ | --------------------- | --------------------- | --------------------- | ---------------------- | --------------------------------- |
| **Discord**  | 频道 ID（channel id） | `dm`/`group`/`thread` | 作者 ID（author id）  | 线程频道 ID（threads） | **guild id**（服务器隔离**必需**） |
| **Telegram** | 聊天 ID（chat id）    | `dm`/`group`/`forum`  | 发送者 ID（from id）  | 论坛话题 ID（forums）  | —                                 |

**如果 Discord 的 `guild_id` 处理出错，两个服务器就会碰撞混入同一个会话中。**
这是排名第一的高严重性风险。Gateway 的 `build_session_key()` 是一致性基准（conformance oracle）：对于给定的 `SessionSource`，连接器（connector）的规范化结果必须与 Python 适配器生成的键完全一致。（第 1 阶段的桩测试会断言已知输入 → 已知键的映射。）

### Bot 身份与租户（单 Bot 合并，附录 A）

消息信封（envelope）将**来源 Bot 身份**作为**独立于租户（tenant）**的字段携带。租户是从事件自身的区分字段（Discord 的 `guild_id`、Telegram 的 `chat_id`、Webhook 路径/子域名）中解析出来的——**绝不**取决于由哪个 token、Socket 或进程投递该事件。这样就能让一个共享 Bot 在不重载现有字段的情况下，同时服务多个租户（第 6 阶段）。

### 作者优先解析与私信（DM）账号绑定路径（第 7 阶段）

第 7 阶段引入了**面向共享 Bot 的自助式单用户接入（per-user onboarding）**，这会改变路由入站消息时由*哪个*区分字段来解析目标实例，同时也增加了供用户绑定自身账号的管理路径。

**作者优先解析（多租户公会规则，D-7.2）。** 单个 Discord 公会（guild）中可能包含**多个**租户——不同成员各自绑定到自己的 Agent。因此，在消息投递时，连接器会通过**已认证的作者绑定关系**（`user_instance_binding`，以 `(tenant, platform, platform_user_id)` 为键，通过 `resolveByUser` 查询）来解析目标实例，**而非**通过“公会 → 实例”路由。具体而言：

- 由**已绑定**用户发送的路由消息**仅会到达该用户自己的**实例——即使**同一个公会**中的另一位已绑定用户由另一个实例服务也是如此（各自仅到达自己的实例）。
- 由**未绑定**用户发送的消息不会解析到**任何**实例，并会被直接丢弃（**默认拒绝 / fail-closed**——绝不会广播给该公会的其他租户）。
- 所使用的作者 ID 是**从观测到的事件中提取的真实 `user_id`**，即上文所述的同一个 `SessionSource.user_id`——绝不能使用由 Gateway 自行声明或在管理帧中携带的值。

这就是连接器在 `WsGatewayDelivery` 中强制执行的按 `user_id` 划分的仅限所有者（owner-only）路由（Gateway 侧的多租户公会端到端驱动脚本 `gateway_multitenant_guild_driver.py` 是跨仓库的一致性基准）。

**私信（DM）账号绑定路径。** 用户通过向共享 Bot 发送私信来兑换一次性绑定码，从而将自己的账号绑定到某个实例：

1. 所有者从门户（Portal）或自托管 CLI 发起绑定。连接器会为**已认证的**实例签发一个短时效的**绑定码**（`POST /manage/link`；`instanceId` 来自调用方的主体凭据——即由 NAS 签名的 `aud=agent:{instanceId}` token 或该实例自身的 per-gateway 密钥——**绝不**从请求体中获取）。
2. 用户使用待绑定的账号，向共享 Bot 发送一条**私信** `/link <code>`。
3. 连接器的入站观察器会**消费**该私信（不会将其路由到任何 Agent），并利用观测到的私信事件中的**真实 `user_id`** 写入 `user_instance_binding`。此后，作者优先解析就会将该用户的消息路由至所绑定的实例。

**退出机制由连接器权威控制。** 取消置备（deprovision）某个实例（`POST /manage/deprovision`）会移除其作者绑定关系（使其用户不再解析到该实例），**同时**吊销其 per-gateway 密钥（使其 Socket 无法再通过认证——下一次 WS 升级请求会被以 **4401** 关闭）。当 Gateway 在**先前已成功完成握手之后遇到 4401 关闭码**时，会将其视为不可恢复的吊销事件：停止重连，并将该中继（relay）平台报告为**已禁用（disabled）**（而非可重试错误）。如果在任何成功握手*之前*收到 4401，则仍视为可重试状态（属于冷启动 / 尚未完成置备的竞态，而非密钥吊销）。

### 3.2 进入空闲 / 缓冲切换原语（§5.3）

这是一种缩容至零（scale-to-zero）的**原语（PRIMITIVE）**（而非上层行为本身——此处没有任何逻辑决定何时休眠或挂起机器；后续工作流会消费这些控制帧）。它允许 Gateway 进入排空（drain）/ 空闲过渡状态，同时通过让连接器为该实例缓冲消息并在重连时重放，确保不会丢失在其离线期间到达的入站消息。

共包含三个控制帧（均以连接的**已认证**单实例 ID 为键——在 WS 升级时从已存储的密钥记录中读取，绝不信任帧中自行声明的值）：

- `{"type":"going_idle"}`（Gateway → 连接器）——作为 Gateway 现有排空过渡流程的一部分发出（适配器会在断开 Socket 前发送该帧）。请求连接器将该实例切换为**仅缓冲（buffered-only）**模式。
- `{"type":"going_idle_ack"}`（连接器 → Gateway）——表示连接器已完成切换：实时投递已停止，后续发往该实例的入站消息将进行持久化缓冲。Gateway **必须保持服务状态直到收到此 ack**（这样在切换窗口内到达的事件就能被实时投递而不会丢失——与总线的“先 SUBSCRIBE 再提供服务”排序原则相同）。只有在收到 ack 之后，关闭连接才是安全的。
- `{"type":"inbound_ack", "bufferId"}`（Gateway → 连接器）——对重连时重放的已缓冲 `inbound` 投递消息（其中携带其 `bufferId`）的持久化接收确认。连接器仅在收到此帧后才会确认该缓冲条目，从而在**投递链路（delivery leg）**上实现无重复排空（drain-without-dup）：在排空途中崩溃的实例会精确重投未确认的尾部消息；已确认的条目绝不会重复投递。

**缓冲与排空。** 在切换至仅缓冲模式期间，连接器会将入站消息追加到持久化的单实例投递链路缓冲区（`delivery:<instanceId>`），而不是实时推送。当 Gateway **重连**时（在非预期断开后，全新的重连循环重新拨号并重新握手），新的握手会触发连接器通过新 Socket **按序且受 ack 门控地**排空积压消息，随后清除切换标记以恢复实时投递。这复用了与 Discord → 连接器摄取链路（ingest leg）相同的 `drainWithoutDup` 机制，并将其应用于连接器 → Gateway 投递链路。全程由连接器权威控制：Gateway 只能切换或排空**其自身**的实例。

> 不在范围内（延迟实现的行为）：决定何时进入排空的自主空闲定时器、实际的机器挂起操作，以及 NAS 的挂起健康状态模型。本原语仅保证“当 Gateway 排空时，中继切换至缓冲模式并在重连时无丢失/无重复地重放”；**什么条件**触发排空不在本规范范围内。

### 3.3 唤醒触发（Wake poke，§5.2）

休眠/唤醒循环的另一半：已挂起（SUSPENDED）的 Gateway 如何获知有待处理的缓冲工作。这也是一种**原语（PRIMITIVE）**——此处没有任何逻辑会挂起机器；它负责接通唤醒**信号（SIGNAL）**，使未来的缩容至零行为层能够依赖“存在缓冲消息 ⇒ 触发唤醒”这一保证。

- **注册。** Gateway 在注册/置备（enroll/provision）阶段登记一个**唤醒 URL（wake URL）**——任何连接器可以通过 GET 请求触达以唤醒它的地址（例如 Fly 自动启动主机名或控制台主机）。自托管模式：`hermes gateway enroll --wake-url <url>`（或通过 `GATEWAY_RELAY_WAKE_URL` / `gateway.relay_wake_url` 配置）。托管/NAS 模式：随 `GATEWAY_RELAY_URL` 一同注入容器环境变量。该地址会在 `/relay/provision` 请求体中作为 `wakeUrl` 转发，并按实例保存在连接器的密钥记录中（由 Gateway 声明但安全作用域受限——与 `instanceId` 采用相同的安全策略；org/tenant 仍通过 token 验证，因此 Gateway 只能为**其自身**实例注册唤醒目标）。它与已废弃的 `gatewayEndpoint` **完全不同**：它是**唤醒触发目标（poke target）**，而非消息投递目标。
- **唤醒触发（poke）。** 当处于仅缓冲（going-idle）状态的目标收到其**第一条**缓冲事件时，连接器会**直接**向该实例注册的 `wakeUrl` 发起一次**无负载（payload-free）、未签名（unsigned）的 GET 请求**（**不**经过 NAS 中介——中继保持与 NAS 独立）。该请求不携带任何租户数据或入站消息内容，仅表示“你有已缓冲的工作，请重连”。租户权限会在 Gateway 重新拨号时通过正常方式重新建立（即经过认证的 WS 升级），因此即便唤醒 URL 泄露或被猜测，最坏情况下也只会触发其**自身**实例的一次多余重连。唤醒触发按实例进行速率限制（每个冷却窗口至多触发一次，而非每个事件触发一次），且采用尽力而为（best-effort）策略——失败的唤醒请求会被静默忽略；Gateway 在下次自行重连时仍会正常排空积压。这里不定义新的控制帧：唤醒是一次带外（out-of-band）的 HTTP GET 请求，而非中继 WS 消息（此时 Socket 处于断开状态——这正是该机制的意义所在）。

> 不在范围内（延迟实现的行为）：实际的机器挂起操作（Fly `autostop:"suspend"`）以及决定何时进入休眠的自主空闲定时器。本原语仅保证“发往休眠实例的缓冲事件 ⇒ 其 `wakeUrl` 被触发一次 GET 请求”；**什么机制**让实例进入休眠（以及唤醒提供服务）属于行为层的职责。

### 3.4 未来缩容至零行为层须遵守的约定

§3.2 和 §3.3 交付的是**原语**；本节则是**独立的缩容至零行为工作流为了安全消费这些原语而必须遵守的契约。** 行为层负责做出挂起*决策*、执行实际的机器挂起以及维护平台/健康状态模型——这些都不在本契约的实现范围内——但它**必须（MUST）**守住以下原语所依赖的保证：

1. **在实例可能被挂起之前，必须先注册 `wakeUrl`。** 一个未注册 `wakeUrl` 的已挂起实例就像一个黑洞——缓冲的入站消息永远无法触发唤醒，导致它在流量到来时依然保持休眠，直到其他机制使其重连。行为层**必须**确保已注册一个可达的唤醒目标（自托管：`--wake-url`；托管环境：由平台注入）作为允许挂起的前置条件。如果某个唤醒 URL 在机器挂起期间不可达（例如指向已挂起机器本身且前方没有平台自动启动代理），则等同于未注册。
2. **先通过 `going_idle` 完成排空 → 等待 `going_idle_ack`，然后再断开 Socket 或挂起机器。** 绝不能在切换请求尚未获得确认（un-acked）的情况下挂起。该 ack 是连接器发出的确认，表明该实例的投递已切换至仅缓冲模式；如果在发送 `going_idle` 后、收到 ack 前就挂起机器，可能会丢失在切换竞态窗口中到达的入站消息。Gateway 已经将断开 Socket 的操作置于收到 ack 之后（Q-5.3c）；挂起步骤**必须**位于一次干净的排空流程完成*之后*，绝不能与之竞态。
3. **将全新的重连循环保持在活跃状态，作为挂起的前置条件。** “唤醒 → 排空”的契约是“触发唤醒 ⇒ Gateway 重新拨号 ⇒ 连接器在重连握手上执行排空”。如果重连循环被禁用，唤醒请求就会落在永远不会重新拨号的机器上，导致缓冲区消息滞留。行为层绝不能挂起中继传输层在唤醒后不会自动重连的实例。
4. **在健康模型中将“已挂起”与“宕机”区分对待（Q-5.3b）。** 已挂起的实例处于“健康休眠”状态，而非故障状态。健康检查/监控层**必须**区分这两者（例如通过平台层的机器状态），以免将已挂起的实例误判为不健康而重启、告警或回收——那样不仅会破坏挂起机制，还可能与唤醒/排空流程产生竞态。
5. **唤醒触发是尽力而为且受速率限制的——不要假设它会精确一次（exactly-once）或立即生效。** 每个实例在每个冷却窗口内至多触发一次，且失败的触发会被静默忽略。行为层不能将唤醒触发作为有保障的即时信号来依赖；系统正确性依然建立在“Gateway 在下次重连时总会排空积压”这一基础上。是否设置双重保障的唤醒机制（例如同时配置定时任务触发重连）由行为层决定，而不属于原语的职责。
6. **仅在真正空闲时挂起——且“空闲”应当可由连接器观测，而非由 Gateway 自行猜测。** 什么算作空闲（无进行中的对话轮次且在 N 分钟内无入站消息）属于行为层的策略，但它必须与现有的排空机制（`gateway_state` 的 running → draining 转换）组合使用，而不是另起一套平行的、仅针对中继的空闲路径——这与 §3.2 对 `going_idle` 提出的集成约束一致。
7. **仅在所有消息连接均由中继托管时才允许挂起——且在挂起时刻必须重新检查，而不仅仅在启动时检查。** 任何直连平台（如 Photon iMessage 的 gRPC 流、BlueBubbles，或由 Gateway 自身直接拨号的 Bot token）都持有连接器无法为其缓冲或触发唤醒的 Socket；在存在此类活跃连接时挂起，会导致入站消息丢失且实例永远无法被唤醒。门控检查会统计已启用的 launch-agent 平台以及每个受服务 Agent 的活跃适配器（包括 `gateway.multiplex_profiles` 中的从属配置），且空闲观察器会在每次进入休眠序列前再次查询该门控，从而确保在启动之后才上线（agent reconcile）的直连适配器也能让实例保持唤醒状态。

以上是行为层**必须向原语提供**的保证；原语向行为层提供的承诺则仅限于 §3.2/§3.3 已明确规定的内容（收到 `going_idle` 时切换至缓冲模式、持久化的单实例缓冲 + 受 ack 门控的重连排空，以及针对已切换实例的首条缓冲事件触发唤醒请求）。

---
## 4. 出站：动作集合

Gateway 通过动作字典（action dict）调用传输层（transport）。权威实现：
`gateway/relay/transport.py` + `gateway/relay/adapter.py`。

| `op`            | 字段                                                                                                                                    | 返回结果                               |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `send`          | `chat_id`, `content`, `reply_to?`, `metadata?`                                                                                          | `{success: bool, message_id?, error?}` |
| `edit`          | `chat_id`, `message_id`, `content`, `metadata?`                                                                                         | `{success: bool, error?}`              |
| `typing`        | `chat_id`, `content?`, `metadata?`                                                                                                      | `{success: bool}`                      |
| `follow_up`     | `session_key`, `kind`, `content`, `metadata?`                                                                                           | `{success: bool, message_id?, error?}` |
| `send_media`    | `chat_id`, `media_kind`, `source_url`, `content?`（配文）, `filename?`, `reply_to?`, `metadata?`                                         | `{success: bool, message_id?, error?}` |
| `prompt`        | `chat_id`, `prompt_kind`, `prompt_id`, `content`（问题正文）, `options[]{id,label,style?}`, `timeout_s?`, `reply_to?`, `metadata?`       | `{success: bool, message_id?, error?}` |
| `react`         | `chat_id`, `message_id`, `emoji`, `remove?`, `metadata?`                                                                                | `{success: bool, error?}`              |
| `thread_create` | `chat_id`（父级）, `thread_name`, `message_id?`（锚点消息）, `metadata?`                                                                 | `{success: bool, thread_id?, error?}`  |
| `thread_rename` | `chat_id`（父级）, `message_id`（线程 ID）, `thread_name`, `only_if_current_name?`, `metadata?`                                          | `{success: bool, error?}`              |

`get_chat_info(chat_id)` 是一个独立的代理调用，至少返回 `{name, type}`。

**分段 `send` 无法报告分片丢失。** `send` 的返回结果没有部分投递字段，因此 Gateway 无法区分一次投递是完整送达，还是连接器在拆分内容后丢弃或截断了某个分片。因此，当执行审批卡片的命令预览被缩短时，仅在该命令能放进单条消息（`max_message_length`）的情况下才会在卡片前附带完整命令作为凭证；如果命令更长，则卡片将仅保留“拒绝（Deny-only）”选项。

**`metadata.profile`（多路复用往返透传）。** 每个面向聊天的出站帧，其 `metadata` 都会携带 Gateway 从入站事件捕获的租户区分字段（`scope_id`、`user_id`）；在多路复用的 Gateway 上，还会携带连接器将对应聊天入站事件路由到的 Hermes `profile`。而 `follow_up` 帧则会将所属 agent 编码在其 `session_key` 命名空间中。连接器必须（MUST）在针对同一聊天或交互的下一次 `passthrough_forward` / `inbound` 上标记相同的 `profile`，从而确保斜杠命令之后点击 Discord 按钮能落入同一个 agent 的会话（`gateway/relay/adapter.py::_with_scope`、`send_follow_up`）。单 agent Gateway 绝不会输出该键——帧格式保持逐字节一致。

**`send_media`（第 2 阶段媒体出站）。** 媒体资源在线路上**按引用**（BY REFERENCE）传输：`source_url` 要么是（a）**连接器转存地址**，即 Gateway 此前通过 `POST {connector}/relay/media` 上传的文件（请求体为原始字节，附带 `Content-Type` 及可选的 `X-Media-Filename` 请求头，使用按 Gateway 隔离的 HMAC Bearer 令牌——与 WS 升级握手采用相同的令牌方案；响应 `{id, size}` → 引用地址 `{connector}/relay/media/{id}`），要么是（b）**公开的 http(s) URL**（例如 fal.media 生成结果），由连接器直接下载。`media_kind` 取值为 `image` / `voice` / `audio` / `video` / `document` 之一，用于选择平台原生上传通道（Telegram `sendPhoto`/`sendVoice`/…、Discord multipart 附件、Slack 外部上传、WhatsApp 媒体上传 + 媒体消息）。配文通过 `content` 字段传输，并经由平台常规的 Markdown 通道渲染；不支持原生配文的平台会获得一次后续纯文本发送（由连接器端执行）。上述两条路径与该操作本身均受 `supported_ops` 是否声明了 `send_media` 控制——旧版连接器永远不会收到该操作（Gateway 的媒体发送会降级为支持媒体之前的文本回退方案）。大小上限为 25 MB（连接器 `mediaStore.ts` 中的 MEDIA_MAX_BYTES；超过上限的上传将被以 413 拒绝）。

**入站媒体（第 2 阶段媒体入站）。** 入站事件的 `media_urls` 携带可获取的资源引用：平台公开 URL 会直接透传（Discord CDN）；需要鉴权或会过期的平台 URL（Telegram 文件 API、Slack `url_private`、WhatsApp Graph 媒体）会由连接器端使用**平台凭证**下载并转存为 `{connector}/relay/media/{id}`——平台凭证绝不经过传输线路。转存引用可供任何已认证的 Gateway 读取（能力 URL 语义：id 为 128 位随机数，且此前已下发给每个准入接收方）；Gateway 使用自身专属的 Bearer 令牌下载各个引用，并向 agent 提供**本地文件路径**，与原生适配器保持一致。转存文件会过期（TTL 约 1 小时）——请在收到时立即下载，切勿延迟懒加载。与之顺序对应的并行 `media` 数组补充了 `kind`、`mime`、`size`、`filename`、`caption` 元数据；`message_type` 反映首个附件的类型（`image`/`audio`/`document`）。

**`prompt`（第 3 阶段交互式提示）。** 这一跨平台抽象操作使用**原生控件**来渲染 Gateway 中最关键的交互（执行审批、斜杠命令确认、澄清选择器）：Discord 按钮组件、Telegram 内联键盘、Slack Block Kit 动作、WhatsApp 按钮消息（≤3 个选项）/ 列表消息（4–10 个；>10 个时降级为编号文本回退方案）。`prompt_kind`（`approval`/`clarify`/`choice`）仅作为样式提示。`prompt_id` 由 Gateway 铸造生成，对连接器不透明；每个选项的回调载荷都携带令牌 `hp1:<prompt_id>:<option_id>`（≤64 字节——Telegram 的 `callback_data` 上限约束着所有通道；选项 id 为 `[A-Za-z0-9_.-]`，≤32 个字符）。Gateway 在同一字符集和长度预算内将 prompt id 铸造为 `<per-process nonce>.<8 hex>`：与普通消息仅发往准入实例集合不同，连接器会将透传转发（如一次 Discord 按钮点击）扇出广播到该租户的**每一个**在线 Gateway 会话，因此 Gateway 正是依靠该 nonce 来区分**自己的**提示与同租户兄弟实例的提示。`style` 按平台进行映射（primary/success/danger/secondary）。`timeout_s` 在线路上仅作参考——过期校验在 **Gateway 端**强制执行（待处理提示注册表会丢弃过期条目；所属 Gateway 随后会回复一条简短的“已不再等待”提示）。

**`prompt_response`（第 3 阶段入站响应）。** 用户的点击动作会作为一条常规入站 MessageEvent 回传，并携带 `prompt_response: {prompt_id, option_id, label?, prompt_message_id?}`——绝不直接传回裸的平台 `custom_id`。该事件的 `text` 会镜像为 `/{option_id}` 且 `message_type: "command"`，以便尚未支持该字段的旧版 Gateway 将按钮点击路由为手动输入的回复，而非直接丢弃。而**能够**理解该字段的 Gateway 则会直接消费此次点击：凡不是自己铸造的 prompt id，必然属于同一次扇出所触达的某个兄弟 Gateway；如果放任 `/{option_id}` 文本进入聊天通道，会导致每个兄弟实例都在所属实例单独确认的同时回复“Unknown command”。事件来源（SOURCE）是真实**触发点击**的用户（连接器观测：Telegram `callback_query.from`、Slack `block_actions.user`、WhatsApp `messages[].from`、Discord 交互 member/user），因此 Gateway 端的授权门控对按钮点击与手动输入 `/approve` 完全一致。接入通道如下：Telegram `callback_query`（轮询获取，已拓宽 `allowed_updates`；尽力调用 `answerCallbackQuery` 停止加载转圈）、Slack `POST /slack/interactions`（原始字节 HMAC + 重放窗口，安全态势与 `/slack/commands` 相同）、WhatsApp 交互式 `button_reply`/`list_reply`（Webhook 标准化分支）、Discord type-3 组件交互（§5.1 清洗后的透传转发；type-3 的边缘确认响应为 `DEFERRED_UPDATE`，因此不会产生可见的“thinking…”回复）。外部回调载荷（其他集成的按钮）绝不会转换为 prompt 事件：Telegram/Slack/WhatsApp 会在连接器端丢弃它们；Discord type-3 转发则保留旧版的 custom_id 转文本格式。

**`react`（第 3 阶段确认生命周期）。** 在 `message_id` 上添加/移除机器人自身的 `emoji` 表态反应——在中继链路上还原原生适配器的 👀→✅/❌ 处理生命周期确认。线路上传输 Unicode emoji；Slack 发送器会映射为 Slack 名称词表（`eyes`、`white_check_mark` 等），并将 `already_reacted`/`no_reaction` 视为成功（幂等）。Telegram 使用 `setMessageReaction`（空集合 = 移除；Telegram 的精选 emoji 限制可能会拒绝某些字符——该失败是结构化的，Gateway 将表态反应视为装饰性反馈）。WhatsApp 发送一条表态消息（空 emoji = 移除）。按契约约定，表态反应属于尽力而为的操作：`react` 失败绝不能导致整个对话轮次失败。

**`thread_create` / `thread_rename`（第 4 阶段线程生命周期）。** 这一对平台抽象操作涵盖交接线程、Telegram 私聊/论坛话题以及 LLM 标题语义重命名。`thread_create`：Discord 发布一个频道线程（type 11），或在设置了 `message_id` 时发布锚定于消息的线程；Telegram 调用 `createForumTopic`（返回话题 id）；Slack 发送一条**带名称**的种子根消息并返回其 `ts`（该平台的线程基于消息锚定——若显式指定 `message_id` 锚点则会原样回传）。创建出的 id 通过 `SendResult.thread_id` 返回。`thread_rename`：Discord 对线程频道执行 PATCH；Telegram 调用 `editForumTopic`。**`only_if_current_name` 防覆盖保护**体现了原生适配器“人工重命名优先”的语义，并在**连接器端**强制执行：Discord 会先读取当前名称，若不匹配则空操作返回（结构化的 `success:false`）；Telegram 没有读取话题名称的接口，因此**带保护条件**的重命名无法满足校验，会安全失败（不带保护条件的重命名正常执行）。Slack 不声明支持 `thread_rename`（根消息的文本是内容，而非名称）。WhatsApp 两者均不声明支持（无线程概念）。

**自动建线程标记 + Gateway 声明的命令清单（第 4 阶段入站/握手）。** 当连接器的自动建线程出站策略创建一个 Discord 线程时，后续来自该线程的入站事件会携带 `source.auto_thread_created: true` + `source.auto_thread_initial_name`——由连接器观测到的凭证，用于点亮 Gateway 的语义重命名通道（LLM 会话标题通过**带保护条件**的 `thread_rename` 重命名线程；状态保存在单实例内存中，因此在 N>1 的集群中若未命中，仅表现为不会点亮该通道）。Gateway 还可以在 Discord `hello` 帧中声明其斜杠命令集（`command_manifest: [{name, description, options?}]`）；连接器会据此协调同步 Discord 的**全局**应用命令注册表（GET → diff → 批量 PUT 覆盖；幂等、防抖、尽力而为——注册失败绝不会影响握手）。命令仍像以前一样通过透传平面分发；命令清单仅用于保持 Discord 注册表与 Gateway 分发器所处理命令的同步。

**入站 `reply_to` 上下文增强（第 4 阶段）。** 平台回复在携带 `reply_to_message_id` 的同时，还可附带 `reply_to: {text?, author?, is_own?}`——即用户**所引用的内容**，且仅利用连接器手头已有的现成数据填充（Discord 的内联 `referenced_message`、Telegram 的内联 `reply_to_message`、WhatsApp `context.from` + 用于文本部分的有界单实例入站文本缓存）。字段缺失意味着平台未附带该数据——绝不会触发额外的平台 API 调用。`is_own` = 被引用的消息由前端代理的机器人发出（与 `is_reply_to_bot` 相关性标记依据相同）。Gateway 会将这些字段映射到原生适配器填充的同一套 MessageEvent 回复上下文字段上。

**`typing` `content?`（Slack 状态清除）。** `typing` 帧通常会省略 `content`——连接器会渲染所在平台的活跃状态指示器（Slack 上为“is typing…” Assistant 状态，其他平台为一次性输入状态）。**空字符串** `content` 是一个显式的 *清除* 请求：在 Slack 上，连接器会将 Assistant 线程状态设为 `""` 以将其消除。Gateway 仅对 Slack（持久状态）发送清除帧；一次性平台绝不会收到它。这是 `contract_version` 1 内的增量扩展，但需注意部署顺序：早于 gateway-gateway #154 的连接器会忽略 `content`，并在收到清除帧时反而 *设置* “is typing…”状态——请先部署连接器。

**`follow_up`（A2 能力动作）。** 部分入站载荷会携带作用于**共享**机器人身份的凭证（例如 Discord 交互后续令牌）。根据 §6，连接器会在边缘侧将其剥离，并以会话为键绑定至自身的能力保管库中；它**绝不会到达 Gateway**。如需使用它，Gateway 会发出 `follow_up`，指明**当前所处的会话**（`session_key`）以及能力 `kind`（例如 `discord.interaction_token`）——**绝不传递令牌**。连接器会从保管库中解析真实值，强制执行租户匹配校验（租户 B 绝不能动用租户 A 的能力），然后出站发送。当能力缺失/过期或租户不匹配时返回 `success: false`——按设计 Gateway 没有任何可用于重试的凭据（即使 Gateway 泄露，其内部也持有零能力凭证材料）。权威实现：`gateway/relay/transport.py`（`send_follow_up`）+ `gateway/relay/adapter.py`。

---
## 5. 中断（`/stop`）路由

- **Gateway → 连接器：** `send_interrupt(session_key, reason?)` 通过出站 WS 发出轮次中途的 `/stop` 指令。连接器必须将其转发至正在运行该 `session_key` 的 Gateway 实例（即路由不变量）。
- **连接器 → Gateway：** 针对某个 `session_key` 的入站中断会作为 `interrupt_inbound` 帧沿 Gateway 的出站 WS 下发（参见 §3 传输说明）——通过中继总线跨实例路由到持有该套接字的实例——并由适配器的 `on_interrupt(session_key, chat_id)` 桥接到现有的按会话中断机制中，精确取消该轮次（同级会话不受影响）。

两个方向都复用 Gateway 的出站 WS：Gateway → 连接器的 `/stop` 经由其发出，而连接器 → Gateway 的中断则作为标准化事件通过同一 `inbound` 反向通道传输。

---

## 6. 信任边界与签名体处理（A2）

**连接器是唯一的加密/身份边界。Gateway 不再重复校验任何内容。**

Webhook 签名（Discord ed25519、Twilio HMAC、企业微信 BizMsgCrypt）都是基于精确的原始字节计算的，且部分载荷会使用共享密钥进行_加密_。连接器在前端为多个租户代理一个**共享**机器人，并持有每个租户的平台密钥，因此它会：

- **在边缘侧完成验证/解密**（密钥唯一存放的位置），
- 将载荷**标准化**为限定租户作用域的 `MessageEvent`（§3），
- 从载荷中**剥离任何共享身份凭证（capability）**，并以会话为键将其绑定到自身的能力保险库中（参见 §4 `follow_up`），
- **仅转发经过净化处理的 `MessageEvent`**——绝不转发原始签名请求体。

因此，Gateway 在中继路径上**不执行任何**平台签名/加密验证；它直接信任标准化后的事件。这是 Gateway 侧的一项强制不变量（`tests/gateway/relay/test_relay_sheds_crypto.py`：relay 包不导入也不调用任何平台加密逻辑）。

**为什么不“按字节原样转发签名体，让 Gateway 重新验证”？**
在面对不可信、可随时销毁的租户 Gateway 时，早期的这种模型在逻辑上无法自洽：

- 重新验证 Twilio HMAC / 企业微信加密需要把**共享签名密钥**交给 Gateway——这本身就是密钥泄露，而在共享机器人场景下，这更会造成_跨租户_泄露。
- 企业微信载荷使用共享密钥加密；连接器为了完成路由就必须在边缘侧解密，因此若转发密文，同样需要把密钥交给 Gateway。
- Discord 交互令牌（interaction token）直接位于已签名的 JSON 请求体**内部**——你无法既保留原始字节又剥离该凭证，因为它们本就是同一批字节。

因此，我们有意放弃了字节保留：连接器重新序列化净化后的事件，Gateway 则直接信任它。这也统一了直通（passthrough）和中继（relay）两个平面——两者都是“在边缘侧验证 → 发出标准化事件”，区别仅在于传输方式。关于完整的 A2 设计依据及连接器侧保险库，请参阅 `docs/capability-trust-boundary.md`（连接器仓库：`gateway-gateway`）。

### 6.1 通道认证（连接器 ⇄ Gateway 链路本身）

A2 使连接器成为平台密钥的唯一持有者，而 Gateway 可能是**由客户自行托管且暴露在公网上的**，因此连接器 ⇄ Gateway 通道本身必须经过身份认证。Gateway 持有一个在注册（enrollment）或预配（provision）时签发的**每 Gateway 独立密钥（per-gateway secret）**（通过 `hermes gateway enroll` → 连接器 `/relay/enroll`，或托管自助预配 → `/relay/provision` 获取），用于为其出站 WS 升级请求进行认证。该方案采用 HMAC-SHA256，并支持多密钥轮换验证列表（Gateway 侧：`gateway/relay/auth.py`；连接器侧：`src/core/relayAuthToken.ts`）。

| 链路方向 | 凭证 | 机制 |
| --- | --- | --- |
| Gateway → 连接器 WS 升级 | 每 Gateway 独立密钥 | 在 `/relay` 升级请求中携带 `Authorization` bearer 请求头。令牌格式为 `base64url(payload:exp:sig)`，其中 `payload = gatewayId` 且 `sig = HMAC(payload:exp, secret)`。若不匹配、缺失或已被吊销，连接器会校验并拒绝此次升级（**close 4401**）。认证后的租户身份来自连接器的存储，绝不采信 `hello` 帧中的声明。 |
| 连接器 → Gateway 入站（`inbound` / `interrupt_inbound` 帧） | —（复用已认证的 WS） | 入站消息通过 Gateway 已完成认证的出站套接字下推（§3），因此无需逐消息签名。注册/预配时仍会签发并保留一个**每租户投递密钥（per-tenant delivery key）**以保持向前兼容，但不再用于为入站消息签名。 |

这是**通道**认证器——与平台加密体系完全不同，中继路径依然彻底剥离了平台加密逻辑（§6）。Gateway 持有零个平台密钥；每 Gateway 独立密钥仅用于认证与连接器之间的链路。完整的威胁模型及注册/轮换/紧急熔断（kill-switch）设计，请参阅 `docs/connector-gateway-auth-design.md`（连接器仓库）。

---

## 7. 按实例投递与管理平面（第 6 阶段）

第 1–5 阶段将连接器视为单租户前端：属于某个租户的入站事件会扇出（fan out）到该租户的各个 Gateway 套接字。**第 6 阶段将投递粒度细化为按实例（per-INSTANCE）**——一个共享机器人可以在单个租户内（如同一个 Discord 服务器或同一个 Telegram 机器人）代理多个用户/智能体而不会发生串投——并新增了一个轻量级**管理平面**，供智能体（或托管 Portal）声明“谁能看到什么”以及“什么内容与我相关”。所有这些逻辑均驻留在**连接器侧**；Gateway 唯一新增的职责是在启动时**声明其相关性策略**（§7.3）。

### 7.1 投递闸门（连接器侧，仅供参考）

对于每条入站事件，连接器通过组合三个逻辑与（AND）过滤器来决定哪些实例将收到该事件。Gateway 并不实现这些过滤器——它们运行在连接器中——但它们定义了 Gateway 所依赖的投递语义：

| 层级 | 核心问题 | 权威数据源 |
| --- | --- | --- |
| **所有者 / 作用域 ∧ 主体（owner / scope ∧ principal）** | 该实例是否被允许在此处_看到_该作者？ | 按用户的 `user_id → instance` 绑定关系（所有者底线）+ 按实例的 `(guild, channel)` 作用域授权 + `owner-only` / `allow-list` / `any` 主体策略。 |
| **可见性底线（visibility floor）** | 该实例绑定的所有者在 Discord 中是否确实拥有 `VIEW_CHANNEL` 权限？ | 实时 Discord ACL（有效权限），遵循默认拒绝（fail-closed）原则。用于将过于宽泛的作用域授权向下收紧。 |
| **相关性（relevance）** | _在允许看到的前提下_，智能体是否应当响应？ | §7.3 中声明的相关性策略（寻址门控 / 自由响应 / 允许机器人）。 |

这种组合只会不断**收窄**投递范围（`deliver ⇔ authorized ∧ visible ∧ relevant`）；**所有者底线会绕过相关性层**（作者自己发送的消息总是会到达其绑定的实例——你不需要 @ 自己的智能体）。由未绑定用户发送的消息不会到达任何实例（默认拒绝）。完整设计与不变量位于连接器仓库（`NousResearch/gateway-gateway`）；本节为面向 Gateway 的摘要说明。

### 7.2 管理路由（连接器侧，需认证）

连接器挂载了需要认证的管理路由。它们与 WS 升级共享**同一套双重认证机制**：既可以使用由托管 NAS 签名的 `aud=agent:{instanceId}` RS256 JWT，**也可以**使用 Gateway 自身的每 Gateway 独立密钥 bearer 令牌（§6.1 `make_upgrade_token`）。无论采用哪种方式，连接器都会从其**已存储的**记录中解析出权威的 `{tenant, instanceId}`——**绝不**从请求体中读取（请求体中声称的 `instanceId` 会被直接忽略）。

| 路由 | 用途 |
| --- | --- |
| `POST /manage/link` | 签发一个短时效绑定码，用于将平台账号绑定到已认证的实例（即 `/link <code>` 流程；连接器直接从入站事件中读取真实的 `user_id`）。 |
| `POST /manage/scope`, `/manage/scope/release` | 为已认证的实例认领或释放 `(guild, channel)` 作用域。一个频道至多归属于一个实例（互不重叠是主键约束）。 |
| `POST /manage/principal` | 设置实例的主体策略（`owner-only` \| `allow-list` \| `any`）。 |
| `POST /manage/dm-default` | 设置用户的私信（DM）默认实例（当用户绑定了多个实例时用于私信路由消歧）。 |
| `POST /relay/policy` | 声明实例的**相关性策略**（§7.3）。 |

这些路由归连接器所有（管理平面不属于 Gateway 的智能体执行路径）；Gateway 仅调用 `POST /relay/policy`（§7.3）。其余路由由托管 Portal 或 `hermes` CLI 驱动。

### 7.3 相关性策略声明（Gateway 的职责）

相关性层（§7.1）是 Gateway 自身行为控制项（`require_mention`、`free_response_channels`、`{PLATFORM}_ALLOW_BOTS`）在多租户中继上的对等实现。为了确保中继投递遵循**相同的**行为逻辑，Gateway 会在启动时（解析出每 Gateway 独立密钥之后）将这些配置项投影为一套**平台无关的**策略，并通过 POST 请求发送至 `POST /relay/policy`。

请求体（`gateway/relay/__init__.py` 中的 `relay_relevance_policy()` → `send_relay_policy()`）：

| 字段 | 类型 | 映射来源 | 含义 |
| --- | --- | --- | --- |
| `platform` | string | 所代理的平台（`relay_platform_identity`） | 该策略所适用的平台。 |
| `requireAddress` | bool | `require_mention` | 非所有者发送的消息必须 @ 提及或回复机器人，才被视为具有相关性。 |
| `freeResponseScopes` | string[] | `free_response_channels` | 豁免 `requireAddress` 检查的作用域（频道）ID 列表。与 §7.1 的作用域授权使用相同的词汇表。 |
| `allowOtherBots` | bool | `{PLATFORM}_ALLOW_BOTS ∈ {mentions, all}` | 是否允许接收由其他机器人发送的消息（默认关闭）。 |

认证采用每 Gateway 独立升级令牌（§6.1），因此连接器会将该策略关联到已认证的实例上。Gateway 是该策略的**权威数据源**，并会在**每次启动时**重新声明（全量替换，与预配时的 `routeKeys` upsert 一致——具备自愈能力）。当投影出的策略全部为默认值时，Gateway 不会发送任何请求（因为连接器在缺失记录时的默认行为已经与之匹配）。该 POST 请求采用**软失败（fail-soft）**策略：请求失败时仅记录日志并继续启动流程——相关性是叠加在授权闸门（§7.1）之上的优化层，绝不作为启动依赖。这不会引入**新的 Gateway 入站暴露面**，也无需**新的凭证**——它直接复用每 Gateway 独立密钥以及与 `/relay/provision` 相同的主机地址。

> 相关性丢弃发生在连接器唤醒已缩容至零（scaled-to-zero）的智能体（第 5 阶段）**之前**，因此被排除的闲聊消息绝不会触发智能体启动——相关性既是正确性过滤器，也是实现缩容至零的核心调控手段。

---
## 8. Gateway 侧平台行为控制（企业版）

企业版部署在 Gateway 侧的 `platforms.relay.extra.<platform>` 下配置前端平台行为——即该平台原生选项的一个受支持子集。中继（relay）通道不会读取原生平台配置块（例如 `platforms.slack`）；连接器会以帧元数据（§4）的形式接收这些控制项的_执行结果_，并按指令机械执行——其自身不持有任何平台行为策略。

```yaml
platforms:
  relay:
    extra:
      slack:
        reply_in_thread: true # default
```

解析优先级：嵌套的 `extra.<platform>` 对象优先 → `extra` 上的旧版扁平键作为回退选项 → 默认值。真实来源：`RelayAdapter._effective_reply_in_thread`（`gateway/relay/adapter.py`）。值的类型强制转换规则与原生 Slack 适配器完全一致——`1/true/yes/on`（不区分大小写，去除首尾空白）视为开启（ON），其余任何值均视为关闭（OFF）——因此 YAML 中带引号的 `"false"` 会关闭该开关，而不会被误读为真值字符串。

当前控制项（Slack）：

| 键 | 默认值 | 效果 |
| --- | --- | --- |
| `reply_in_thread` | `true` | `true`：每条消息一个线程（thread-per-message）——每条顶层私信（DM）消息都会锚定到其自身的线程（状态、进度、提示和最终回复均携带该 `metadata.thread_id`）。`false`：扁平滚动私信（flat rolling DM）——发送通道帧不携带线程锚点（显式剥离而非省略），每个 DM 共用同一个会话。 |
| `dm_top_level_threads_as_sessions` | `true` | 原生对等兜底开关（与 `platforms.slack.extra.dm_top_level_threads_as_sessions` 对应）。`true`：在每条消息一个线程的模式下，每条顶层 DM 消息各自作为独立会话的键，因此并发消息会并行运行。`false`：保留线程化的回复位置，但跳过会话标记——保留单一滚动 DM 会话（旧版引导/排队策略）。在扁平模式下无效，该模式始终保持单一滚动会话。 |

当触发时间戳（triggering-ts）锚点已知时，输入状态/状态帧始终会携带该锚点（两种模式下活跃状态反馈均无条件启用）：Slack 的状态栏作用域限定在线程内，而在扁平模式下，发送端的锚点剥离机制可确保状态锚点绝不会泄露并影响回复的展示位置。原生配置键的语义请参阅 [Slack](../user-guide/messaging/slack.md)。

线程锚点解析通过同一个统一入口（`RelayAdapter._apply_slack_thread_anchor`）应用于所有发送通道——文本（`send`）和媒体（`send_media`）皆是如此。媒体帧通过相同的连接器侧 Slack 发送器流出，该发送器仅依据 `metadata.thread_id` 进行线程归属，因此附件解析其锚点的方式与文本回复完全一致：在每条消息一个线程的模式下将其提升至元数据中，在扁平模式下将其剥离。

更改在 Gateway 重启后生效；无需连接器介入。

---

## 9. 版本控制策略

- `contract_version` 为整数（int）；在实验阶段，**仅**在发生增量变更（新增可选字段、新增 `op`）时递增版本号。
- 破坏性变更（重命名/移除字段、更改语义）需要两个仓库协同更新并递增版本号。
- 连接器的首个 PR 会引用其所依据实现的本文件对应的提交 SHA。