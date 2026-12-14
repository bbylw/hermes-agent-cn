---
title: "多路复用 Gateway 内部原理"
description: "单网关服务全部智能体模式的设计：作用域组合、密钥作用域、入站路由与持久化"
---

# 多路复用 Gateway

单个 Gateway 进程可以服务当前安装中的所有智能体。该模式默认开启（`gateway.multiplex_profiles`，默认为 `true`），一旦关闭该标志，它所做的所有变更都会回退。若该标志*未设置*，则在启动时由 `hermes_cli/gateway_multiplex_mode.py::resolve_multiplex_mode` 决定：它会运行 `hermes gateway migrate` 预检，并在次级智能体仍在运行各自的 Gateway、存在阻塞项或宿主机无法迁移时保持 Gateway 独立运行（参见“模式标志”一节）。本文档即 `agent/secret_scope.py`（“Workstream A”）所引用的设计说明：阐述了哪些内容按智能体隔离、实现隔离的机制，以及哪些内容是有意保持进程全局的。

## 概述

在没有多路复用的情况下，一个 Gateway 进程仅服务一个智能体——即它的 `.env`、会话、技能和平台适配器——多智能体安装需要为每个智能体运行一个进程。多路复用将其收敛到单个进程中：默认智能体以及每个受服务的具名智能体各自拥有独立的适配器、密钥、会话和 cron 定时任务触发（cron tick），同时共享同一个事件循环、同一个 HTTP 监听器、同一个进程锁以及同一个状态面板。

贯穿下文所有设计的约束条件是：**智能体 A 的轮次绝不能观察到智能体 B 的状态**。密钥、主目录、会话和适配器通道均按智能体隔离；任何尚无法隔离的内容都会采取故障关闭（fail closed）策略，或在本文末尾作为已知限制加以说明。

## 模式标志

- 配置：`gateway.multiplex_profiles`（也支持放在顶层）。在 `gateway/config.py` 中解析，优先级为环境变量 > 配置文件 > 未设置。`GatewayConfig` 会将未设置的标志保留为 `None`（读取方通过真值判断，因此会视为关闭）；随后 `load_gateway_config_for_runner` 调用 `resolve_multiplex_mode`，写入启动判定结果——在无异常的多智能体默认安装上为 `True`，否则为 `False` 并记录原因。显式指定的值会原样透传；直接注入 `GatewayRunner(config=...)` 的配置不会再经过解析。
- 其他进程会优先读取运行中 Gateway 的 `served_profiles` 记录，其次才读取显式标志（`gateway_multiplex_mode.default_gateway_multiplexes` / `explicit_multiplex_flag`），而绝不会读取合并后的默认值：包括 `named_profile_served_by_running_multiplexer`、注册警告、仪表盘的监听器守卫、cron 触发端口解析器、容器启动以及迁移计划（`_read_multiplex_flag`，因此未设置的默认值会被视为“尚未多路复用”，从而继续执行合并流程）。
- 环境变量覆盖：`GATEWAY_MULTIPLEX_PROFILES` 仅接受明确的真值/假值标记；空白或无法识别的值会返回“无覆盖”，以免空的部署密钥掩盖配置中的显式开启项。
- 启动时，`GatewayRunner.__init__` 会调用一次 `agent.secret_scope.set_multiplex_active(...)`。`_MULTIPLEX_ACTIVE` 是一个普通的模块全局变量，而非 contextvar：它描述的是部署模式，而不是按任务区分的值。它唯一的职责是在 `get_secret()` 中启用故障关闭行为。
- 仪表盘 / 远程桌面后端（`hermes serve`）没有该标志，因此 `hermes_cli/web_server.py::start_server` 会在启动的**最后一步**调用 `tui_gateway.launch_profile_policy.activate_multi_profile_hosting_eagerly()`：当机器上存在多个可服务的智能体主目录时，宿主进程会立即激活守卫，而不是等到首个 `?profile=<other>` 请求到来时才激活。激活是单向的，且后端在此之前已经执行过的一切操作（空闲回收器转录落盘、托管房间、cron）都不会重新限定作用域。之所以放在最后运行，是因为激活操作还会将 `os.environ` 冻结为启动智能体的凭据，而对于没有 `.env` 可供重建的启动密钥（systemd `Environment=`、`op run`、Compose），该快照是唯一来源——在冻结之后注入或轮换的密钥在进程生命周期内都将不可见。真正的单智能体宿主机绝不会激活该守卫；`gateway.multiplex_profiles: false` 已被废弃，此处**故意不予参考**（若遵循它，会导致用启动智能体的凭据去服务第二个智能体）；若 `profiles/` 目录不可读，则会故障关闭（直接激活）并记录一条 WARNING 日志。
- 守卫启用后，**启动智能体同样是一个租户**：未路由到具体智能体的执行体会绑定 `launch_profile_scope_if_multiplexed()`，而不是在无作用域的环境变量 `os.environ` 上运行。请注意该作用域内部的优先级：启动主目录的 **`.env` 优先级高于冻结后的环境变量**，因此激活对启动租户而言并非单纯更严格——对于同时设置在 `os.environ` 和 `<launch home>/.env` 中的密钥，激活前的无作用域读取会返回环境中的值，而激活后会返回 `.env` 中的值。仅存在于环境变量中的密钥不受影响。
- 如果执行体所路由的智能体名称已无法解析（在运行途中被删除或重命名），则**不绑定任何内容**：其凭据读取会抛出 `UnscopedSecretError`，而不会回退到启动智能体的凭据。对于“这是谁的？”没有答案的情况，必须触发故障关闭，绝不允许借用。

## 作用域组合

在任何智能体所属的代码运行之前，每个入站事件都会组合出相同的两个上下文局部（context-local）作用域：

```
platform event
   │
   ▼
profile_routes match ──► served-set check ──► SessionSource.profile stamped
   │                                           (gateway/profile_routing.py)
   ▼
_profile_runtime_scope(profile_home)           (gateway/run.py)
   ├── set_hermes_home_override(home)          config / state.db / skills /
   │                                           memory / sessions resolve here
   └── set_secret_scope(profile .env + secret sources)
   │                                           provider keys, platform tokens
   ▼
agent turn (worker thread via copy_context())
   │
   ▼
scope unwound in finally
```

`_profile_runtime_scope` 包裹了智能体所属代码执行的每一处边界：次级适配器启动、连接与重连、主平台事件处理器、入站预处理、`/model` 与会话信息解析、后台任务以及智能体轮次本身。配置重载在默认智能体的作用域下运行，以确保全局 Gateway 设置（`#64674`）能够一致地解析。

两个作用域均为 `contextvars`，因此它们会通过 `copy_context()` 传播到执行器（executor）工作线程中，并确定性地解除绑定——绝不会向 `os.environ` 写入任何内容。

### 单一作用域值

作用域、主目录覆盖、密钥作用域以及终端策略构成了一个不可变值 `hermes_scope.ScopeState`，保存在单个 contextvar 中。该作用域为 `hermes_scope.Scope(tenant, agent, actor, owner=, can_administer=)`：

- `actor` 是 `Principal(id)`（自然人）或 `System(reason)`（cron、看板、内务清理）。
- `owner` 是该智能体的唯一所有者：对于个人智能体是 `Principal`，对于共享智能体则是 `Group`。当所有者将个人智能体分享给他人时，其他人也可以使用它。
- `can_administer` 表示当前活动是否可以更改智能体本身（密钥、设置、插件、cron、删除）。不过，每个轮次仍会更新智能体的记忆与技能。托管作用域必须依据签名声明同时明确这两项；本地作用域默认由本地用户担任所有者并具有管理权限。
- `TurnScope` 额外包含 `session`、`turn` 和 `fence`：即准入该轮次时所声明的 `Fence(epoch, generation)`（`agent.runtime_scope.claim_fence(row)`）。

`agent/runtime_scope.py` 是唯一将作用域转换为智能体状态的模块：

- `bind_profile_scope(home)` 将作用域及上述全部三项作为一次原子变更进行绑定，并在退出时移除。进程自身的主目录保留其启动语义；任何其他主目录都会从该智能体的来源中水合（hydrate）并标记为已路由。在托管作用域内调用该函数会被拒绝。
- `bind_state(scope, ...)` 返回变更对应的 token，供跨调用持有该 token 的宿主（如 TUI 轮次、托管工作进程）或有意仅绑定部分内容的场景使用。
- `bind_turn(session_id, turn_id, fence)` 在已绑定的作用域内标记一个轮次。

在托管作用域内部，任何绑定都必须保留原有的 tenant、agent、actor、owner 和管理权限；否则都会抛出 `ScopeSwitchRefused`。

重置操作会移除其自身的变更并重放之后的变更，但那些在当前结果已不再拥有的作用域内所做的变更除外。因此，过期、重复、乱序或基于已复制上下文执行的重置，最终都会落回到完整绑定所产生的状态上，绝不会出现一个智能体的主目录旁边混用另一个智能体密钥的情况。在托管智能体中，若通过除进入它的那次绑定以外的任何重置方式离开，都会抛出 `ScopeSwitchRefused`。

旧版设置器（`set_hermes_home_override`、`set_secret_scope`、`set_terminal_scope`、`install_profile_terminal_scope`）仍可继续工作。在已绑定的作用域内部，如果调用中指定了另一个智能体，在本地安装中会切换整个作用域，而在托管安装中则会抛出 `ScopeSwitchRefused`。试图清除已绑定作用域中的某一部分（`set_secret_scope(None)`、`set_terminal_scope(None)`）会被拒绝。原始终端策略（即会话冻结的策略）需经由 `bind_terminal_policy(policy, profile_home=...)` 处理，它在已绑定作用域内仅接受归属于当前绑定智能体的策略。代码健康规则 HX016 禁止新增直接调用（包括通过相对导入）；现有调用将在下次修改其所在函数时进行迁移。

## Workstream A：上下文局部密钥作用域

`agent/secret_scope.py` 之所以存在，是因为最直观的实现方式——将所有智能体的 `.env` 文件合并到 `os.environ`——会把智能体 A 的密钥泄漏给智能体 B 的轮次，以及每一个通过 `env=dict(os.environ)` 启动的子进程。

- `build_profile_secret_scope(home)` 返回该智能体的密钥映射，由 `hermes_cli/secret_snapshot.py` 按照 `PROFILE_SECRET_PRECEDENCE` 顺序（优先级从低到高）构建：`config.yaml` 中的 allow-all 授权（仅限进程自身的智能体）、该智能体的 `.env`、其配置的密钥源，最后是管理员托管的 `.env`。密钥源与托管层本身不会添加任何进程全局名称。启动智能体的 `launch_secret_scope` 会将其启动环境垫在所有这些层之下。
- `set_secret_scope(mapping)` 为当前任务安装该映射。
- `get_secret(name)` 按以下顺序解析：全局白名单 → 活动作用域 → 回退路径。
  其中回退路径是关键所在：
  - **关闭**多路复用：读取 `os.environ`，因此单智能体 Gateway 和所有非 Gateway 调用方的行为与此前完全一致；
  - **开启**多路复用，但未安装作用域：**抛出 `UnscopedSecretError`**，而不是静默读取进程环境。未迁移的调用点会在那一行直接报错退出，而不会泄漏另一个智能体的值。
- 一小部分白名单（`HERMES_HOME`、`HERMES_PROFILE`、代理设置、`API_SERVER_*` 监听设置——但故意排除了 `API_SERVER_KEY`）保持全局，因为它们描述的是进程本身，而非某个智能体。
- 云 SDK 的*默认凭据链*在设计上具有环境全局性（`google.auth.default()`、`DefaultAzureCredential`、不传密钥的 `boto3.Session()`）：它们遍历的每一个来源——进程环境、CLI 缓存、实例元数据——都是启动上下文的身份。在多路复用模式下，如果受服务的智能体自身没有完整的凭据，Vertex、Entra ID 和 Bedrock 适配器会**拒绝**其请求，而不是用该身份去访问该智能体自己的 `base_url`；独立运行模式则保留原有凭据链。

由于在多路复用模式下每轮的 `.env` 重载都是空操作（no-op），轮换后的凭据会在下一轮通过智能体作用域被读取——绝不经过 `os.environ`。这一规则在加载器边界生效，而不仅仅是在 Gateway 的重载辅助函数中：`hermes_cli.env_loader.load_hermes_dotenv` 会在多路复用激活*且*已安装智能体主目录覆盖时跳过进程全局加载（导入时调用方和 cron 调用方会在轮次中途触发它），同时仍会将该智能体的外部密钥源水合到其私有快照中（`#77562`）。未绑定作用域的启动加载逻辑保持不变。

同样的“以作用域为权威”规则也覆盖了路由轮次可能触及的其他 `os.environ` 边界：智能体 `config.yaml` 中的 `${VAR}` / `${env:VAR}` 引用在已安装作用域时会通过 `get_secret` 解析（`#84079`），而在作用域下执行的 `.env` 写入（`save_env_value`，例如 `/pair` 授权镜像）会更新已安装的作用域映射，而非进程环境（`#88441`）。

## HERMES_HOME 覆盖

`hermes_constants.py` 维护了一个上下文局部覆盖项，`get_hermes_home()` 会在读取 `HERMES_HOME` 环境变量之前先查询它。所有通过它解析路径的功能——配置、`state.db`、技能、记忆、SOUL、会话、看板、目标、插件发现、MCP 启动——都会自动跟随当前活动的智能体。对于少数绝不能跟随覆盖的机器级资产，系统提供了 `get_process_hermes_home()`。`hermes_home_key()` 为按主目录划分的注册表提供了稳定的作用域键。如果预期应有智能体作用域的代码在未设置该覆盖项的情况下运行，则会触发一次性的告警（`#18594`）。

## 入站路由

`gateway.profile_routes` 将 `(platform, user_id, guild_id, chat_id, thread_id)` 映射到某个智能体；匹配采用合取（conjunctive）方式，最具体者优先，并对话题（thread）支持父级会话链匹配。路由仅在多路复用激活时运行，且若匹配到的路由目标不在受服务集合内，则会被拒绝（事件将被丢弃，而不会误投递）。完整的架构与匹配规则请参阅：[将共享机器人聊天路由到智能体](../user-guide/multi-profile-gateways.md#routing-shared-bot-chats-to-profiles-profile_routes)。

## 服务选定的智能体 [#serving-selected-profiles]

`hermes_cli/profiles.py` 中的 `profiles_to_serve(multiplex, profile_allowlist)` 是控制多路复用器服务哪些智能体的唯一卡点：包含默认智能体以及每个有效的智能体目录，并可按白名单进行过滤。格式错误的白名单会安全降级为仅服务默认智能体。受服务集合控制着适配器启动、cron 定时触发（`#69377`）、`/p/<profile>/` HTTP 准入、路由资格以及运行时状态面板。被排除的智能体仍保持安装状态，依然可以运行各自独立的 Gateway。
## 按 Agent 持久化 [#per-profile-persistence]

`SessionStore` 在构造时不绑定数据库句柄（`#88532`）。会话数据库句柄在调用时通过当前生效的 HERMES_HOME 覆盖配置进行解析——每个解析出的 `profiles/<name>/state.db` 对应一个缓存句柄——因此即使 store 对象本身是共享的，会话依然会落入所属 Agent 的存储中。配对存储按所服务的每个 Agent 分别构建。

## 按 Bot 划分会话通道

会话键按 Agent 进行命名空间隔离（默认 Agent 为 `agent:main`，具名 Agent 为 `agent:<name>`）。每个入站事件都携带**唯一一个**不可变的 `RoutingIdentity`（`gateway/session_identity.py`），由 runner 的入口处理器通过 `resolve_identity()` 解析，并作为线上不可见（wire-invisible）属性固定在事件源上：包括 `transport_profile`（接收该事件的 Bot——对应凭证、允许列表、`authorization_home`）、`runtime_profile`（负责执行的路由目标 Agent——对应 `runtime_home`、键 `namespace`、`store_path`），以及指向接收适配器的弱引用 `transport`。默认标识必须显式写为 `"default"`；`None` 永远不代表默认。在多路复用模式下，路由到未提供服务的 Agent 会抛出 `IdentityUnresolved` 并丢弃该事件。

适配器还带有 `_owner_profile`（在配置适配器时设置，早于任何入站事件）。每条入口路径都会**首先**对身份进行规范化——`BasePlatformAdapter._canonicalize` 会在 `handle_message`、文本/图片/相册批处理、忙碌路径以及所有由适配器派生的会话键生成处运行；runner 的按 Agent 处理器与默认处理器、鉴权检查回调以及共享的 `_handle_message` 入口闸门同样如此——从而确保在明确接收 Bot 之前，不会为任何通道生成会话键。文本/媒体批处理、活跃会话追踪、忙碌会话保护、`/stop` `/new` `/reset` 以及澄清回复均按通道分别键控，因此共享同一个聊天的两个 Bot 不会共享会话通道，在其中一个 Bot 上发送的控制命令也无法触及另一个 Bot 的运行实例。路由到未提供服务的 Agent 时，事件会在抵达的第一个接缝处记录一条 WARNING 并被丢弃，绝不会被归入 `agent:main`。复制事件源时请使用 `session_identity.replace_source`，切勿使用 `dataclasses.replace`，否则副本会丢失其 transport 与身份信息。

## 接收与投递：由哪个 Bot 处理事件

在多路复用 Gateway 中，有两个问题常常容易混淆，而 runner 的以下两个接缝分别给出了明确答案（`gateway/authz_mixin.py`）：

- `_intake_adapter_for(source)` —— **接收**该事件的 Bot。仅依据实时来源（live provenance）：即 `build_source` 固定的 transport 引用、针对通过 Relay 投递的事件的进程级 relay 适配器，或在重连后当前为该身份的 `transport_profile` 注册的适配器。它负责把控接收策略（Slack 忽略频道、relay 前置代理、排队中实时事件的重新分发），并且对于没有实时来源的事件源会返回 `None`——任何情况下都不允许基于猜测的 Bot 重新接纳已恢复的记录行。
- `_delivery_adapter_for(source)` —— **回复**该事件的 Bot：负责发送、编辑、正在输入状态、进度更新、选择器以及待处理消息槽位。只要接收 Bot 已知，就使用接收 Bot；否则使用 `(platform, runtime_profile)` 的唯一归属方——即辅助 Agent 自身的适配器、共享 Bot 附属 Agent 对应的主适配器，而对于自身 Bot 已断开连接的辅助 Agent 则返回 `None`（绝不会借用默认 Bot）。

| 拓扑结构 | 运行时（`runtime_profile`、键命名空间、主目录） | 接收（Intake） | 投递（Delivery） |
| --- | --- | --- | --- |
| 按凭证独立配置的 Bot，无路由 | 该 Bot 自身的 Agent | 归属适配器 | 归属适配器 |
| 共享凭证 → 通过 `profile_routes` 路由到附属 Agent | 路由目标 Agent | 接收（共享）适配器 | 接收适配器；重启后附属 Agent 仍通过主适配器完成积压排空 |
| 共享 Bot → 拥有独立 Bot 的 Agent | 路由目标 Agent | 接收适配器 | 接收适配器——对话保留在用户发消息的那个 Bot 上 |
| 辅助 Agent 拥有的 Bot → `default`（`bot_profile: <secondary>`） | `default`（`agent:main`，默认主目录） | 接收（辅助 Agent）适配器 | 接收适配器 |
| 已恢复 / 合成的事件源，无实时来源 | 存储的 `source.profile` | **None**（失败关闭） | `(platform, runtime)` 的唯一归属适配器；若无，且该 Agent 映射中的 Relay 代理了该平台，则为该 Relay；否则为 `None` |

在非多路复用模式下，每个平台只有一个适配器，因此两个接缝都会返回该适配器。`tests/gateway/test_multiplex_transport_matrix.py` 对上表中的每一行都进行了断言测试。

### 恢复、Relay、回调与线程切换

路由条目会在键旁持久化 `transport_profile`（以及 `state.db` 中的 `sessions.transport_profile` 列），因此在重启后，恢复的通道仍然知道当初是哪个 Bot 接收了它：`_restored_source(entry)` 会重新固定一个不带实时适配器的 `RoutingIdentity`，而 `_delivery_adapter_for` 会通过该 Bot 的适配器投递或执行失败关闭（fail closed）——通过默认 Bot 路由的附属 Agent 会继续使用默认 Bot 回复，而由辅助 Agent 拥有的通道绝不会回退到默认 Bot 的凭证。在该列存在之前写入的条目该值为 `null`，并保留共享 Bot 的启发式逻辑。Relay 投递标记从不持久化，因此通过 Relay 到达的恢复通道无法为其逻辑平台找到原生适配器；此时投递会回退到该 Agent 映射中注册的 Relay，前提是其 transport 声明支持该平台（与 `resolve_delivery_transport` 规则相同）。只有主 Agent 提供 Relay 服务，因此辅助 Agent 的通道仍会失败关闭。自动恢复、心跳与插件注入会在分发前根据已恢复的事件源预热 Relay 的按聊天出站路由，而重新连接的 Relay 会恢复其代理的所有平台的会话。
在 Relay 链路中，每个出站帧的 `metadata.profile`（以及 `follow_up` 的键命名空间）会告知连接器在下一次 `passthrough_forward` 上标记哪个 Agent，从而确保路由后的斜杠命令之后发生的按钮点击仍停留在同一个 Agent 中。延迟回调（`/model` 选择器）会在执行命令时捕获路由后的主目录，并且 Gateway 的执行器跨线程切换时会复制 ContextVar 作用域。

## 控制平面

桌面端插件只能通过 ws JSON-RPC 入口访问 Gateway，因此 Agent 的枚举与配置接口位于 `tui_gateway/methods_profiles.py`：`profiles.list`、`profiles.create`、`profiles.describe`、`profiles.configure`、`profiles.set_asset`、`profiles.get_asset`。读写操作均在目标 Agent 的 HERMES_HOME 覆盖作用域下执行。资产写入具有原子性，并受类型与大小上限限制。

## 故障模式

- 启动时致命错误：多路复用配置错误，以及辅助 Agent 启用需要绑定端口的平台（`MultiplexConfigError`、`SecondaryPortBindingConfigError`）——唯一的共享 HTTP 监听器归默认 Agent 所有。
- 跳过而非致命错误：单个配置错误的辅助适配器会发出警告并被跳过，而不会拖垮整个多路复用器。
- 失败关闭（Fail-closed）：在多路复用模式下调用无作用域的 `get_secret()` 会抛出异常；指向未提供服务的 Agent 的路由事件会被丢弃；无作用域的 `/p/` 请求会进入默认 Agent 的作用域（`#61276`），而非进入未定义的作用域。
- 按 Agent 粒度的失败关闭：如果远程 MCP 服务器在所属 Agent 作用域下渲染后，其 `url` / `headers` 仍保留字面量 `${VAR}`，则不会建立连接（`MCP server 'x': ${VAR} in url/headers is not set in this profile's .env or secret source`）；每次连接和重连时都会在所属 Agent 的最新作用域下重新渲染该引用，因此一旦该 Agent 的 `.env` 或密钥源提供了对应值即可自动恢复。启动 Agent 的映射仍包含其冻结的启动环境变量（可解析 systemd `Environment=` / `op run` 凭证）；辅助 Agent 则仅从其自身文件中解析。
- 作用域隔离的平台开关：A2A（`A2A_PORT`）与 Buzz 的启用状态会通过 Agent 自身的作用域 / `platforms.<name>` 配置节读取，因此启动 Agent 的环境变量不再会在每个辅助 Agent 中启用入站监听器。
- 回退机制：外部 `cron.provider` 不支持多路复用，会发出警告并回退到内置定时器。

## 已知限制

以下进程级全局状态目前尚未按 Agent 隔离作用域：

| 模块/接口 | 撰写时的当前状态 |
| --- | --- |
| MCP 发现与工具注册 | 进程级全局共享；最先启动的 Agent 占用发现槽位。完整的按 Agent 隔离的 MCP 注册表正在 `#67605` 中跟进。 |
| 终端 / 沙盒环境（`TERMINAL_*`） | 按允许列表全局共享；工具直接从进程环境中读取。 |
| 内置工具注册表 | 内置工具为进程级全局共享；插件注册的工具则通过 `hermes_home_key()` 按 Agent 进行叠加。 |
| 提供商 / 能力注册表 | 采用相同的混合叠加模式（浏览器、图像生成、TTS、语音转录、视频生成、网页搜索、密钥源）。 |
| HTTP 监听器、Relay 入口、进程锁 | 每个进程仅一份，归默认/当前激活的 Agent 所有。各 Agent 仍会各自写入 `runtime_status.json`。 |

## 非目标

多路复用隔离的是 **Agent**，它并不负责对**终端用户**进行认证或授权。Agent 是一组配置，而非自然人：Gateway 信任其传输层和路由表来决定事件归属于哪个 Agent。位于 Agent 层之上的请求级身份认证与按用户授权机制不在本文档的讨论范围内。

## 相关文档

- [多 Agent Gateway](../user-guide/multi-profile-gateways.md) —— 面向用户的指南，包含 `profile_routes` 以及独立运行的单 Gateway 单 Agent 替代方案。
- `agent/secret_scope.py`、`hermes_constants.py`、`gateway/profile_routing.py`、`gateway/run.py`（`_profile_runtime_scope`）、`hermes_cli/profiles.py`（`profiles_to_serve`）、`gateway/session.py`、`tui_gateway/methods_profiles.py`。
