---
title: Gateway 本地会话
description: 本地 CLI/TUI 会话作为规范的 Gateway 准入
---

# Gateway 持有的全新本地会话

组合式 Gateway 监听器无需启动 `tui_gateway` 独立的 Agent 运行时，即可创建全新的本地 **CLI、TUI 或 GUI 策略**会话。现有的 `GatewayRunner` / `TurnRunner` 负责执行、审批等待器、工具调用、会话存储以及规范事件的投递。

具有 `session:create` 权限且经服务端认证的身份可以调用：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "session.create",
  "params": { "request_id": "stable-client-create-id", "source": "cli" }
}
```

返回结果保留了 `session_id`、`stored_session_id`、`messages`、`message_count` 和 `info`，并包含授权方常规的恢复快照字段。这两个会话 ID 对应同一个稳定的持久化**逻辑** ID。压缩和重置操作可能会轮换私有的物理记录目标，但不会改变客户端持有的任何一个 ID。创建操作对 Agent 而言是惰性的，但在返回之前会先预留真实的已存储会话（stored-session）/SessionStore 身份。单个规范的 SQLite 事务会提交会话行、路由以及私有的 `gateway.local_policy.v1:<stored-id>` 创建回执。针对同一主体和 Agent 重复使用相同的请求 ID，将复用该身份和冻结的策略，即使在守护进程终止后也是如此。若要创建新会话，请省略该 ID；需要防 ACK 丢失重试保护的客户端则必须保留它。失败的事务不会发布任何活跃会话。

### 命名客户端

客户端可以在 `session.create` 中通过可选的 `client` 对象声明自身身份，例如 `"client": {"name": "my-client", "version": "1.2.0", "kind": "desktop"}`。`name` 为 1–64 个字符，由 `a-z`、`0-9`、`.`、`_` 和 `-` 组成，且必须以字母或数字开头；`version` 为可选项，由 1–64 个不含空格的可打印 ASCII 字符组成；`kind` 为可选项，为 1–32 个字符的字符串。已知的类型包括 `desktop`、`webapp`、`tui` 和 `mobile`；未知类型不会报错，系统会保留该标签并在忽略该字段的情况下读取它。任何其他格式都会被拒绝并返回 `invalid_params`（字段为 `client`）。仅当持有者的 `runtime.describe` 在 `session_create.parameters` 中列出了 `client`（即 `session-client-v1` 能力）时，才应发送 `name` 和 `version`；旧版本持有者会拒绝该未知键。仅当持有者的能力列表中同时包含 `client-identity-v1` 时，才可附加 `kind`：仅具备 `session-client-v1` 的持有者会拒绝携带 `kind` 的标签。

该名称会随冻结的创建请求一同存储，因此属于精确重试身份的一部分，且在重启后依然保留。`session.info` 会将其作为 `client` 返回（未发送时则省略该字段），插件则通过 `hermes_cli.plugin_session.session_client()` 以及提示词分段会话信息中的 `client` / `client_version` 键来读取它。它仅用于归因标识：`source` 仍然决定会话策略（若需终端客户端行为，请发送 `source: "tui"`），且没有任何工具集、审批、权限、提示词文本或遥测会读取 `client`。Hermes 不会校验该名称，因此任何客户端都可以声明任意名称：切勿基于此名称授予任何权限或资源。

同一标签也可用于命名整个连接，而不仅限于单个会话：在调用 `client.capabilities {server_requests: true}` 之后，客户端需单独发起一次 `client.capabilities {"client": {...}}` 调用（每次建立连接时发送一次，并在每次重连后重新发送），且应忽略错误回复（旧版本持有者仅针对该次调用拒绝未知参数）。在 `runtime.describe` 能力中列出 `client-identity-v1` 的持有者会在连接的整个生命周期内保留该标签；若标签格式有误，则会保留先前的标签并返回 `4001`（若其中包含未知键则返回 `4000`，与处理任何未知参数一致）。桌面应用会发送 `hermes-desktop` / `desktop`，而 Web 应用会发送 `hermes-webapp` / `webapp`。

列出 `client-activity-v1` 的持有者会在保持在线状态的连接（即 WebSocket；stdio 会返回 `false`）上向 `client.capabilities` 回复 `client_activity: true`，客户端仅在收到该回复后才发送 `client.activity {sessions, idle_seconds, basis, can_alert?, away?}`：其中包含客户端当前视图中的会话（最多 16 个 ID，每个最多 256 个字符）、用户距上次输入过去的时间、该时间是源自操作系统空闲时钟（`basis: "system"`）还是 Hermes 窗口内的输入（`"page"`）、客户端自身能否就这些会话向用户发出提醒，以及锁屏时的 `away: true`。持有者会按连接和会话在内存中（仅限内存）保留该上报与其自身观测到的输入（提示词、对其请求的回答、中断、引导指令）中最新的一项，且仅在连接附加到该会话期间计入统计。每次上报均代表该连接的完整状态声明：持有者会丢弃该连接中未在本次上报里列出的所有会话记录（包括其自身观测到的输入），因此当客户端切换到另一个会话（或切换到不含任何会话的页面）时，只需上报其当前展示的内容即可撤回旧记录，而发送 `sessions: []` 会撤回全部按会话记录的状态。对于整个 Gateway 范围内的连接级在线状态（`active_clients()`），非空上报或显式带有 `can_alert: true` 的空 `sessions: []` 上报会维持连接级活跃状态，而省略 `can_alert` 或设为 `false` 的 `sessions: []`（或带有 `away: true`）则会清除该状态；从会话断开附加仅会丢弃该会话的上报记录。持有者在上报之后观测到的新输入会重新计入活跃度。上报仅通过 ID 命名会话；在服务多个 Agent 的套接字上，该上报仅对连接当前所附加的该 ID 所属的那个 Agent 生效，若同时附加到多个 Agent 中同 ID 的会话，则对所有 Agent 均不生效。通知插件会读取该状态，以便在用户正使用电脑时保持静默。与客户端名称一样，它仅用于归因标识，不授予任何权限。

连接提交的每个轮次都会打上其标签（位于准入记录的 `surface_v1.client` 上，绝非 `prompt.submit` 的字段；来自其他标签或无标签的重试仍视为同一请求）。插件可通过 `hermes_cli.plugin_session.turn_client()` 读取该轮次的标签，通过 `turn_origin()` 读取非连接提交轮次（如进程通知或委派结果）的 Hermes 生成来源，通过 `session_viewers()` 读取当前调用会话的已附加连接，以及通过 `active_clients()` 读取整个 Gateway 中所有活跃的客户端连接。

使用 `session.resume({session_id})` 可附加另一个已认证的查看器，并通过 `prompt.submit({session_id, submission_id, text})` 提交输入。已接受的回执代表持久化准入，而非推理完成。即使关闭所有查看器，当前执行及其待处理的审批仍会继续保持活跃。新的查看器可以恢复同一身份，并通过 `approval.respond({session_id, execution_generation, prompt_id, choice})` 进行响应。

## 刻意设计的行为变更：共享操作员访问权限

同一 Agent 所属 Gateway 经过验证的操作员，可以附加到通过另一条操作员认证路径创建的规范本地会话中。这为这些操作员替代了仅限创建者主体的访问隔离栅栏：现有的控制面板闸门已授予操作员访问权限，因此从原生 CLI/TUI 切换到已认证的控制面板时，不应仅仅因为原始身份不同而创建第二个运行时或阻止附加。这属于共享访问权限，而非共享身份：创建回执仍保留原始持有者，准入记录和重试操作也仍保留提交时的主体信息。

服务端仅在以下现有的可信边界处签发 `session:operator`：

- 原生交互式引导凭据兑换（不包括工作节点接管凭据）。
- 控制面板 WebSocket 升级闸门，包括已认证的控制面板登录凭据、服务端派生的 PTY 客户端的进程生命周期内部凭证，以及在启用该认证路径时经过验证的旧版会话令牌。启用 `webapp.enabled` 后，该会话令牌即作为浏览器托管桌面端的凭证：Gateway 会将其保存在自己的主目录中，使 Webapp 标签页在重启后依然有效；仅通过为同用户控制套接字对等端签发的一次性链接分发该令牌；并在执行 `hermes webapp --sign-out` 或 Webapp 监听器未能启动时（因为此时其端口属于其他进程）替换该令牌。在登录闸门之后，Webapp 登录通过 `hermes_webapp_signin_<gateway>` Cookie（以该令牌为密钥对 `webapp-sign-in` 计算的 HMAC-SHA256）与该令牌绑定，因此替换该令牌也会一并终止这些登录状态；退出登录会关闭由该令牌或已绑定的登录所打开的每一个套接字，包括桌面端 Agents 视图的查看器。Webapp 监听器以相同方式命名其设置的每一个登录 Cookie（`hermes_session_at_<gateway>` 及其余 Cookie；`<gateway>` 源自 Gateway 主目录的摘要），从而使同一主机名下两个 Gateway 的 Webapp 无论使用何种登录提供程序都能各自维持独立登录状态，且不会干扰独立控制面板的 Cookie。此类登录在 Cookie 中保存的提供程序令牌本身绝不能直接在该处使用：Webapp 监听器仅在曾将该令牌授予原生应用的 RFC 8252 登录时（摘要保存在 Gateway 主目录的 `webapp/native-sign-in-tokens.json` 中直至过期），才会接受承载令牌（bearer token）或套接字的 `?token=` 并续期刷新令牌，因此原生应用在退出登录和重启后仍能保持登录状态。在启用会话令牌提供程序期间，部署会话令牌（`HERMES_DASHBOARD_SESSION_TOKEN`）也可在此处用作承载令牌或 `?token=`；它没有刷新令牌。
- HTTP 变更闸门，在已接受经过验证的控制面板会话、原生 HTTP 持有者授权或受允许的旧版会话令牌之后。

客户端无法在 RPC 参数或身份能力列表中请求此作用域。操作员作用域不会替代 Agent、实例、单次操作能力、订阅、修订版本或执行代际（generation）检查。它不会提升消息、房间、工作节点或服务凭证的权限，也不允许远程首次认领无主的历史记录。如果后续引入受限的控制面板身份，这些签发闸门必须体现相应限制，而不能将所有已接受的控制面板凭证一概视为操作员。

跨主体的本地提交会携带一个由服务端写入的私有 Agent/会话/主体绑定，用于排队执行与恢复。该绑定不会暴露在模型请求或公开会话快照中。此变更未实现 OpenAI API 到本地会话的亲和性。除非 `webapp.host` 绑定了通配地址或本机的某个 IP 地址，否则 Gateway 监听器仍保持在回环地址上运行。绑定特定地址时，还会在同一端口上创建一个回环套接字，在相同的边界状态下提供同一应用（即 `gateway/webapp_listener.py` 中的 `loopback_companion`），因为原生客户端仅接受回环来源；其 Host 检查仅接受该地址、回环名称和 Webapp 的公开主机名，不接受其他任何值。当监听器绑定通配地址或特定地址，或在任何绑定下设置了 `webapp.public_url` 时，Webapp 监听器均会启用控制面板登录闸门，此时一次性启动链接会被关闭。`dashboard.public_url` 绝不会应用于 Webapp 监听器；Gateway 面向原生客户端的私有监听器会与主监听器一样读取该配置，因此该监听器上的托管登录仍可正常工作。
## Deliberately limited compatibility

- `source` 接受 `cli`（默认值）、`tui`、`gui`、`acp`、`tool` 和 `oneshot`（`gateway.session_policy.SURFACES`）。它们分别对应 Agent 平台 `cli`、`tui`、`desktop`、`acp`、`cli` 和 `cli`；`tool`（第三方集成）和 `oneshot`（有限次运行的 `chat -q` / `-z`）会保留各自的存储标签，以便人工选择器将其隐藏。原生本地路由身份仍由服务端持有的 `Platform.LOCAL` 担任；`source` 绝不会授予消息传递或原生信任权限。默认 TUI 选择会合并入 `project`；GUI 会合并入客户端界面工具集（`project`、`desktop_ui`、`catalog`）。GUI 策略独立于 `HERMES_DESKTOP`，也独立于挂载查看端的身份。在未显式指定 `toolsets` 时，Gateway 会根据 `session.create` 指定的 `cwd` 应用编码姿态（在代码工作区中为 `agent.coding_context: focus`，见 `agent/coding_context.py`），该决定在创建时一次性做出，客户端从不将其作为可选项发送。仅 `session.create` 会应用该策略，且绝不适用于 `source: tool`：Kanban worker、cron 任务、A2A、托管房间以及迁移的旧版记录均保留 Agent 自身的工具集。
- 可选的扁平化创建字段包括：`cwd`（Gateway 本地已存在的绝对路径目录）、`model`（守护进程已配置提供商下的非空模型标识符），以及 `toolsets`（由既有工具集名称组成的显式数组，允许为空数组）。未知或被策略过滤的工具集将直接拒绝，而不会静默忽略。显式指定的工具集将覆盖默认的界面附加项；CLI/TUI 不能显式请求 `desktop_ui`。`cwd`、模型选择、`source` 以及生效的工具集均在创建时固化，挂载操作无法修改它们。若重复使用存在冲突的 `request_id`，将返回 `invalid_params`。
- 其他固化的启动字段（`CREATE_FIELDS`）包括：`provider`、`base_url`（http(s) 协议，不得包含凭据、查询参数或片段）、`api_key`（仅保存在持有者内存中，绝不持久化）、`reasoning`、`max_turns`、`skills`（一次性渲染至固化提示词中；若与 bypass 启动共用则会被拒绝）、布尔值字段 `yolo`、`checkpoints`、`accept_hooks`、`pass_session_id`、`ignore_rules`、`safe_mode`、`ignore_user_config`（安全模式隐含 ignore-user-config，并在隔离的 worker 中运行轮次）、`editor`（仅限 ACP），以及 `title`（解析或创建）和 `hidden`。格式错误的值将返回 `invalid_params`。任何其他字段、`cwd` worktree 创建、预置历史记录、Agent 切换以及服务层级选择仍会返回 `invalid_params`。所有受支持的启动字段均不会修改守护进程全局配置或进程环境变量。
- 全新创建会话需要由受控控制台或原生引导路径提供的、经服务端认证且具备 `session:create` 权限的身份。经验证的旧版 `?token=` 路由会签发 session-token 身份，同样支持创建会话。调用方不得在 RPC 参数中提供身份信息，且 operator 作用域不会将仅限恢复（resume-only）的能力提升为 `session:create`。
- `session.list({limit})` 返回经过授权的**活跃**权威会话（`scope: "live"`）。原生 TUI 选择器还会请求 `session.list({limit, scope: "stored"})`，以获取引入权威机制前的 CLI/TUI/GUI 历史记录。该只读数据源沿用原生旧版恢复的所有权检查，排除隐藏、已归档、内部及外部所有的记录，且绝不会仅因列出某个会话就将其纳管。只有显式恢复才会执行纳管；默认的活跃会话列表行为保持不变。
  两个作用域均支持 `workspace` 参数：仅返回首行记录位于该文件夹内的会话，判断依据遵循 `hermes -c` 的规则（`persistence.conversation.sessions.workspace_key`）：即该行的 Git 仓库根目录等于该文件夹，或（在未记录根目录时）其 `cwd` 等于该文件夹或位于其子目录下。请传入调用方的仓库根目录（若无则传入其 `cwd`）。
  当设置 `picker: true` 时，每行还会附带选择器所需的展示字段（`gateway/session_picker_fields.py`）：来自过滤器所读取的同一首行记录的 `cwd` 与 `workspace`，以及来自对话当前分段（即存储列表所投影的压缩链末端）的 `preview`（该段的首条提示词）、`last_reply`（该段的最新回复，按与 `preview` 相同的方式截断；纯压缩交接不算作回复，摘要载体则展示其包装的回复）、`git_branch`、`last_active_at` 和 `pinned`。该选项默认关闭，因此每 1.5 秒一次的活跃列表轮询无需承担任何额外开销；开启后，每页仅执行一次批量存储读取。
  `stored` 作用域还支持分页和搜索（`gateway/session_listing.py`）；提供此能力的运行时会在 `runtime.describe.capabilities` 中声明 `session-list-cursor-v1`：
  - `query`：仅匹配标题或 ID 包含该文本的对话（不区分大小写；移除 `-`、`_`、`.` 和空格后的标题也会参与匹配，且压缩链中的每个分段均计入匹配）。此规则与 `hermes sessions list --search` 相同。其长度必须为 1 到 200 个字符，且不能全为空格。
  - 每个 `stored` 结果都会携带 `next_cursor`：当后续可能还有记录时为一个不透明字符串；当列表耗尽时为 `null`。最后一页可能为空。将该值作为 `cursor` 传回即可读取下一页。`live` 作用域不分页：其返回结果不包含 `next_cursor`。
  - 游标仅在与返回该游标时相同的 `workspace`、`query` 和 `include_hidden` 参数搭配使用时才有效；`limit` 和 `picker` 可以在翻页之间更改。任何其他游标、非本方法签发的游标，或在 `live` 作用域或带有 `title` 参数时传入 `query` / `cursor`，均会返回 `invalid_params`。
  - 在存储未发生变化的情况下，持续追踪 `next_cursor` 直至其为 `null`，会按单次未分页读取的顺序不重不漏地列出所有对话。由于两次调用之间存储可能发生变化（收到新消息的对话会移至最前），后续页面可能会重复出现先前页面已列出的记录：请以 `session_id` 作为记录主键。每次调用 200 条记录的上限保持不变。
- `session.transcript({session_id, subagent_id?, cursor?, limit?, order?, inline_images?})` 可在不挂载会话的情况下读取对话内容（`gateway/session_stored_reads.py`）。其权限校验与 `session.resume` 的读取操作一致（`SessionAuthority.authorize`，`session:read`：Agent、所有者或操作员）。与 `session.info` 类似，当 `authority.sessions` 中尚无该对话的路由条目时，该校验会发布该路由条目；但它不会构建任何 Agent，也不会订阅任何对象，且已结束的本地对话仍不会出现在活跃列表中。对于没有回执或路由的旧版 CLI/TUI/GUI 记录，无论请求的是哪个谱系 ID，都会按 `stored` 数据源自身的规则在其压缩链末端进行权限判定，且绝不执行纳管。该操作在 socket 的并发读通道上运行，因此提示词或中断请求绝不会排在它后面阻塞。提供此能力的运行时会在 `runtime.describe.capabilities` 中声明 `session-transcript-v1`（以及用于上述 `session.list` 选项的 `session-list-picker-v1`）。
  它返回 `{session_id, rows, next_cursor, reset}`：即横跨整个压缩谱系（包括活跃分段与压缩归档分段，每条逻辑消息只出现一次）的显示行，页内按从旧到新排序。每一行都带有 `row_kind`（`gateway/session_transcript_rows.py`）：`"message"` 对应 `session.resume` 的 `display_messages` 行；`"compaction"` 对应所在位置的压缩交接行，包含 `role: "system"`、`text`（面向阅读者的摘要内容，不含写给模型的前导语、结束标记、重引的用户消息、恢复页脚以及排序行）、`compacted_messages`（页脚中标注的消息数量，否则为 `null`）、`timestamp` 以及存储的 `row_id`。即便后续压缩携带、重新包装或解包了摘要载体，无论分页从何处开始，较早的交接行仍会在整个转录记录中首次包含它的那一行之前各展示一次。
  单页最多包含 `limit`（1-500，默认 100）行（含压缩行在内），外加分页边界处所属调用的最多 64 条工具结果（同一行的交接信息与该行自身可能落在两个分页中，各自仅发送一次），且 JSON 体积不超过 2 MiB，按工具组边界切分（即使某条工具结果的调用位于另一页，仍会根据该调用为其标注）；若单行体积超过上限，则仅保留其角色、类型、时间、ID 以及文本开头部分，并附带 `truncated: true`。除非设置 `inline_images: true`，否则图片均显示为 `[image]`。
  游标是不透明的，且与会话、子会话及排序方式绑定。
  `order: "oldest"`（默认）同时也作为轮询模式：`next_cursor` 永不为 `null`；持续读取直至返回空页，随后保留该游标并再次传入，即可获取此后新写入的行。该游标记录了其所读取的分段以及所覆盖行的 `SessionDB.transcript_cursor_state`（该分段中截至最新读取行的活跃行、所有更早分段的全部活跃行、谱系中的非活跃行，以及累加的 `transcript_revision`）。只要这两项仍成立，说明期间仅发生了追加写入，分页将从游标之后继续（`reset: false`）。除此之外的任何情况（包括原地压缩、轮转至新分段、回退、对已覆盖行或更早分段中任意行的改写或删除，也包括两次轮询之间发生追加并随即被压缩的情况），都会从第一页重新返回并置为 `reset: true`：调用方应替换本地持有的全部内容。状态检查、分页读取以及下一游标所保存的状态均在同一个读事务（`SessionDB.transcript_read_snapshot`）中完成，因此游标能够精确担保其对应分页所包含的行。若存储没有连接池读取器（非 WAL 模式、只读模式，或已达到连接池上限），则不会在多次读取间持有事务：此时仅当数据库期间没有写入发生时读取才有效，否则会重读一次；若重读期间仍与写入重叠，则返回从第一页开始且 `reset: true` 的响应，并附带一个在下次轮询时仍会触发重置的游标。不带游标的响应同样视为 `reset: true`。
  `order: "latest"` 从最新行开始，向更旧的方向分页，直到 `next_cursor` 为 `null`；其游标以每条消息的首个持久化行作为键值，因此分页边界在后续发生压缩时依然保持稳定。对于单分段对话，系统会在单个读事务中按显示索引在 SQL 中分页，并应用恢复流程的对话规范化逻辑（仅读取当前页的消息体；当某行缺少槽位时，会在事务外回填该索引——与 REST `/messages` 的做法一致——然后再重新读取）；对于已发生轮转的谱系，则先整体去重，且在超过 `sessions.max_resume_messages` 后仅对当前分段分页。游标还会记录其分页采用的是上述哪种方式：当追加写入使谱系超出该阈值上限时，无论使用哪种排序，响应都会从各自的第一页返回并置为 `reset: true`。基于当前分段的从新到旧游标还会绑定该分段标识：一旦压缩将其轮转至新分段，下次响应就会从最新页返回并置为 `reset: true`。
  传入 `subagent_id` 时，改为读取 `session_id` 下的委派子会话（`gateway/session_transcript_subagent.py`）；返回结果会增加 `subagent_id`、`available`、`running` 和 `child_session_id` 字段。该父会话必须在当前持有者上处于活跃状态（否则返回 `not_found`），且调用方须具备读取权限。运行中的子会话必须位于父会话的活跃花名册中（遵循 `subagent.list` 规则，包含嵌套子会话）。已结束的子会话通过派生时写入其记录上的 `_subagent_id` 查找，且仅当其 `parent_session_id` 链通过委派子会话或压缩续接跳数能够追溯到当前对话时才有效；对话分支不会出借其子会话。对于外部或未知的子会话，将返回 `available: false`、`rows: []`、`next_cursor: null`、`reset: true`。子会话拥有独立的谱系（排队的子会话绝不会展示委派方的消息行），且每次读取均在 `owner_scope` 下使用所属 Agent 自身的存储。
  `session.info({session_id})` 是一个轻量级且经过授权的视图，用于查看 `source`、当前模型、惰性 Agent 状态以及 Agent ID。
- `ping({})` 返回 `{pong: true}`。`runtime.describe({})` 仅暴露权威身份、纪元（epoch）、能力列表以及创建契约（`session_create.sources` 和 `session_create.parameters`，客户端会在发送启动选项前检查它们）。它既不声明完整的运行时协议已就绪，也不会泄露凭据/路径、启动 Agent 或续期轮次租约。
- 冷重启会在执行前恢复有效的私有本地策略及服务端持有的路由。创建回执仍保持与经过认证的创建主体及 Agent 的绑定关系；该 Agent 中经验证的操作员可以访问规范会话，而不会替换该绑定关系。调用方的 `source` 或原生上下文无法重建或授权本地路由。缺失、格式错误、跨 Agent 或不匹配的策略/身份均以 fail-closed 方式拒绝，包括预认领检查在内；没有回执的历史遗留（扩展前）会话不会被静默视为 CLI。
- 从未启动的本地排队输入会在引导就绪后通过同一个权威 FIFO 队列恢复执行。已启动但被中断的输入会变为 `unknown` 状态，绝不会被重放，并会暂停其后续排队输入。重新挂载时可以检查该 `unknown` 快照，而不会触发运行。
- 压缩发布过程会以原子方式将回执的私有 `entry.session_id` 与路由连同子转录记录一并推进。回执会保留其创建时的 `session_id`、策略、主体/Agent 绑定以及显式批准的 `lineage`。恢复流程使用既有的规范子会话选择器验证压缩步骤，并使用既有的 `_reset_from` 边界验证重置步骤；它绝不会纳管任意分支或复制来的外部回执。
- 规范的 `SessionStore` 本地重置会在修改内存中的条目之前，先提交新行、旧行关闭状态、回执以及路由。重置会刻意从空历史记录开始，同时保留固化的启动策略以及队列准入持有者。它既不会重放被中断的执行，也不会取消随后已受理的输入。创建独立的对话仍需通过带有新请求 ID 的 `session.create` 完成；这并不是新的带版本隔离的重置 RPC，也不改变多视图 `/new` 契约。
- 准入目标、摘要值、认领代次、订阅者身份以及不确定结果均保留在稳定的逻辑行上。因此，无论是经过哪种状态转换，丢失 ACK 后的重试都会保留其既有回执，而共享控制项与流式回调也会保持相同的执行持有者。客户端继续通过创建 ID 进行恢复，而非内部物理续接 ID。
## 验证

`tests/gateway/test_operator_cross_surface.py` 在一个一次性网关进程中，通过真实的引导流程以及控制台（dashboard）登录/回调/Cookie/Ticket 路径，对原生创建并由控制台附着、以及控制台创建并由原生客户端附着的会话进行测试。身份提供商和模型端点均为测试夹具（test fixtures）。该测试验证了客户端断开与重连、FIFO 准入与重试、保留的归属信息与模型上下文、保持不变的系统消息，以及从公开响应和模型请求中剔除的私有操作员来源信息。该测试**不会**终止并重启网关进程、直接对比同步实时扇出（live fanout），或在两种认证方式之间测试共享审批与澄清流程。

`tests/gateway/test_session_operator_scope.py` 使用桩执行器（stub executor）和处于暂停状态的调度器，覆盖跨越新权威纪元（authority epoch）的排队操作员输入。这属于单元级别的恢复验证，而非真实的跨端冷进程重启认证。下文介绍的现有恢复夹具提供独立覆盖；不得将其结果表述为新的端到端跨认证网关崩溃测试。

`tests/gateway/test_local_session.py` 使用临时的 HOME 与 HERMES_HOME、生产环境组合的 HTTP/WS 监听器、真实的一次性认证 Ticket、回环 OpenAI 兼容模型、真实的 TurnRunner/AIAgent 以及真实的终端工具启动一次性进程。该测试证明了持久化的身份与同一 Agent 的重新附着；在审批待处理期间关闭两个查看端；在重新连接并同意后仅删除归属自身的临时目录；检查规范历史记录；并拒绝伪造的认证/来源/Agent 信息以及不受支持的启动字段。第二个用例运行真实的澄清工具，在所有查看端关闭后重新附着，并验证回答能够送达下一次回环模型请求。执行过程不依赖任何原生消息全部放行（allow-all）凭据授权；另设有一个阴性对照组，仅在启用消息全部放行时验证重建后的本地来源/Agent 对象仍遵循失败关闭（fail-closed）原则。

`tests/gateway/test_session_policy.py` 针对自有回环模型新增了三个并发的 CLI/TUI/GUI 轮次（turn）。测试通过屏障（barrier）并发拦截它们的首个请求；真实的终端调用会在三个各自归属的工作目录中写入独立文件。后续请求会呈现正确的 cwd 结果、各自请求的模型以及特定于交互表面的工具 Schema。重连后每个 Agent 均得以保留；启动器环境载体与配置字节均保持不变。这属于回环集成验证，而非原生启动器或厂商环境验证。
`tests/gateway/test_local_session_recovery.py` 验证了发布前（publication）回滚与冷回执复用，随后使用真实的控制套接字 Ticket 与已认证的 WebSocket，在同一个临时数据库上启动独立的常规守护进程。仅用于夹具的调度器屏障会在输入提交后、认领（claim）前终止第一个守护进程；另一个模型请求则在完成真实认领后被拦截挂起。新启动的守护进程仅执行经过授权的排队输入，即使默认配置已更改也会保留历史记录/来源/模型/工具集，并拒绝未知、外部（foreign）、缺失及损坏策略的情况。再次重启后，不会有任何操作被重复执行。所有推理均仅在回环环境下进行；这并非原生启动器或压缩传输验证。

`tests/gateway/test_local_session_lineage.py` 补充了回滚与隔离不变量验证，并涉及三个独立的常规守护进程。其首个进程夹具会在真实缓存的 AIAgent 上调用生产环境 Agent 轮换发布逻辑，以及生产环境 SessionStore 重置逻辑，随后在持久化的排队准入完成后终止该守护进程。冷启动的未修改守护进程会保留压缩后的历史记录、重置的空历史边界、策略/cwd、准入身份以及未知状态阻塞机制。无关的分支（fork）任务与外部回执均保持未认领状态。模型对端会在实际提示词以及冻结的模型/工具集中验证恢复后的 cwd；该夹具不会执行重启后的 cwd 工具效果、生成压缩摘要或测试原生启动器。它证明的是生产环境的发布/恢复边界，而非上述独立交互表面。
