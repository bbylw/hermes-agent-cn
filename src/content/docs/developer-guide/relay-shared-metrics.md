---
title: "Relay 共享指标"
description: "NeMo Relay 共享指标：导出内容、同意与保留策略、预发布验证"
---

# NeMo Relay 共享指标

在 Relay 发布原生 wheel 的平台上，Hermes 会将 NeMo Relay 作为常规运行时依赖包含在内。共享指标集成内置于 Hermes 中，不需要额外的 Hermes 可观测性插件。在其他原生目标平台上，即使没有 Relay，Hermes 仍可正常导入。这些目标平台会使用一个显式的降级无操作（no-op）宿主：Hermes 执行功能依然可用，但 Relay 作用域（scopes）、中间件、插件和订阅器不可用。`hermes-agent[nemo-relay]` 可选依赖项作为无操作兼容别名保留，以兼容现有的安装命令。

> [!WARNING]
> 此变更移除了 Hermes 的 `observability/nemo_relay` 插件。现有用户必须从 `plugins.enabled` 中移除 `observability/nemo_relay`（或其旧版别名 `nemo_relay`），并将导出器配置迁移至 Relay 的 `plugins.toml` 中。可以通过 `HERMES_NEMO_RELAY_PLUGINS_TOML` 指定明确的文件路径；在迁移旧版 `HERMES_NEMO_RELAY_ATOF_*` 和 `HERMES_NEMO_RELAY_ATIF_*` 设置时，`hermes update` 或 `hermes migrate relay` 会自动创建一个该文件。这些旧版环境变量本身不再用于配置 Relay 导出器。

在受支持的平台上，Hermes 需要 NeMo Relay 0.11 来管理模型提供商调用和工具调用。

## 运行时依赖与数据边界

Hermes 会从受限的 `>=0.11,<0.12` 依赖范围内安装特定平台的 `nemo-relay` 原生 wheel。已发布的软件包构建自 [NVIDIA NeMo Relay 仓库](https://github.com/NVIDIA/NeMo-Relay)。不受支持的平台会使用上述显式的无操作运行时，而不会下载其他实现。

Relay 0.10 引入了可观测性配置 `version = 4`。自定义 Python LLM 执行拦截器接收 `(name, request, context, next_call)`；其中上下文会公开所选的请求编解码器（codec），对于非流式执行还会公开响应编解码器。原生插件必须针对 Relay 0.10 的 ABI v7 重新构建，并将其 `compat.relay` 下限设为 `0.10.0`。注册了 LLM 执行拦截器的工作进程（worker）必须更新其回调函数并重新生成协议绑定。完整的升级检查清单请参阅 Relay 的 [0.10 迁移指南](https://github.com/NVIDIA/NeMo-Relay/blob/0.10.0/docs/reference/migration-guides.mdx)。

当处于激活状态的 Relay 配置在 Hermes 进程环境中遇到非空的 `OTEL_EXPORTER_OTLP_ENDPOINT`（或按信号区分的 `OTEL_EXPORTER_OTLP_*_ENDPOINT`）时，Relay 0.10 还会自行启动 OpenTelemetry 导出。这些 `gen_ai` span 会携带提示词和响应消息。由 `hermes migrate relay` 生成的文件会设置 `[components.config.opentelemetry] enabled = false` 以保留 0.9 版本的行为；除非你确实需要该导出功能，否则请在手写配置文件中添加相同的配置节，或设置 `OTEL_SDK_DISABLED=true`。

Relay 0.11 保留了相同的配置版本和 Python 拦截器回调签名。如果你配置了 Relay 插件或导出器，请在升级前查阅 [0.11 迁移指南](https://github.com/NVIDIA/NeMo-Relay/blob/0.11.0/docs/reference/migration-guides.mdx)。除非明确将远程目标主机加入白名单，否则自动 OTLP 链路追踪（trace）、日志和指标导出器均要求远程目标使用 HTTPS。

当启用 Relay 托管执行时，模型提供商的请求和响应会流经 Hermes 进程中的该原生模块，以便已配置的拦截器能够对真实调用进行处理。这与共享指标数据契约是相互独立的。共享指标模式不会安装富可观测性网络导出器，其订阅器也仅接受下文所述的带版本号、经过白名单筛选的投影数据。附录 A 中描述的可选数据包发送器是唯一的出站路径：除非用户同时启用 `enabled` 和 `send`，否则它不会传输任何数据，并且它发送的是完整的数据包而非实时 span。启用单独配置的富可观测性插件或动态插件可能会创建不同的数据路径，需要单独进行策略审查。

除非 Hermes 策略明确启用，否则数据收集默认处于关闭状态：

```yaml
telemetry:
  shared_metrics:
    enabled: true
```

该配置项从智能体自身的 `config.yaml` 中读取。机器托管的配置覆盖层无法代智能体启用或禁用共享指标。

Hermes 使用 Relay 常规的进程级插件发现机制。Relay 按优先级从低到高依次读取以下文件：

| 层级 | Linux 和 macOS | Windows |
| ---- | -------------- | ------- |
| 用户 | `$XDG_CONFIG_HOME/nemo-relay/plugins.toml`，或 `~/.config/nemo-relay/plugins.toml` | `%USERPROFILE%\.config\nemo-relay\plugins.toml`（若已设置，则 `XDG_CONFIG_HOME` 优先，其次 `HOME`） |
| 系统 | `/etc/nemo-relay/plugins.toml` | `%ProgramData%\nemo-relay\plugins.toml` |

`HERMES_NEMO_RELAY_PLUGINS_TOML` 会用指定文件替换用户级配置文件；系统级文件仍会在其之上生效。仓库本地配置会被忽略。如果显式指定的文件无法加载，Hermes 会报告错误并在不加载 Relay 插件的情况下继续运行，而不会回退到其他配置。

运行 `hermes doctor` 可查看当前生效的文件。其中的 **NeMo Relay Plugins** 部分会列出 Relay 解析的每个文件、是否有插件处于启用状态，以及 Relay 报告的任何问题，且不会实际加载插件代码。

## 持续会话的会话 Span 分段

Relay 会在作用域关闭时导出 span。持续运行的 Gateway 会话可能会保持打开状态数天，因此即使每个轮次（turn）的 span 都会正常导出，其会话 span 仍会一直处于未关闭状态。可选的分段功能仅在轮次边界处轮转会话作用域：

```yaml
gateway:
  telemetry:
    session_segments:
      on_compaction: false # rotate after context compaction
      max_turns: 0 # 0 = unlimited; N = turns per segment
```

| 配置键 | 默认值 | 行为说明 |
| ------ | -----: | -------- |
| `on_compaction` | `false` | 在压缩完成后、下一个轮次边界处进行轮转。 |
| `max_turns` | `0` | 每完成 N 个轮次后进行轮转；设为 `0` 表示不限制。 |

两个默认值都会在整个会话期间保留单个会话作用域。轮转后的 span 会保留相同的 `session_id`，并新增 `hermes.session.segment` 以及 `hermes.session.segment_reason`（值为 `compaction` 或 `max_turns`）。

## 工作目录作用域数据

当 Hermes 已知会话或任务的逻辑工作目录时，其 `hermes.session` 和 `hermes.turn` 起始作用域会在 ATOF 中将其作为 `data.cwd` 包含在内。因此，在任务 worktree 中运行的轮次可能会与其所属会话的目录不同。未知目录会被省略，作用域结束数据仍保留用于记录执行结果。

工作目录属于 Relay 作用域输入，因此对所有已启用的 Relay 订阅器均可见，而不仅仅是 ATOF。路径可能会暴露用户名、仓库名称或挂载布局。Relay 不会按工作目录过滤事件；如果某个路径绝不能离开本机，请使用受信任的本地收集器，或不要为该进程启用远程导出器。
## 压缩标记

当 Relay 运行时处于活跃状态时，Hermes 会为以下每个来源发出一条带有 `data_schema: {"name": "hermes.compaction", "version": "1"}` 的 Relay 标记：

- 每次返回的 `compress_context` 尝试，包括被拦截（blocked）、路由至 Codex（Codex-routed）以及已中止（aborted）的尝试；
- 每次微压缩轮次；
- 每次已提交的主动工具结果裁剪；
- 每次由 Codex 自行运行且被 Hermes 观测到的 Codex app-server 线程压缩。

该标记无需额外设置，因为 Relay 导出器是单独配置的。其他历史与请求重写暂不发出标记：OpenAI Responses 原生压缩及其检查点前条目裁剪、提供商拒绝请求后的图像缩小、仅针对请求的截断，以及回合以 `compression_exhausted` 结束后 Gateway 的自动会话重置（该操作会用一个新的空会话替换原会话，而不是对其压缩）。

| 标记 | 触发时机 | Relay 效果 |
| -------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `compaction` | `outcome: committed` 且 `scope: history` 或 `provider` | 重置该会话智能体作用域的 LLM 历史新鲜度，使下一次 LLM 启动时记录完整的压缩后历史 |
| `compaction.attempt` | 任何其他结果（`aborted`、`failed`、`skipped`、`blocked`、`other`） | 无 |

如果某次提交在已经存储压缩后的历史之后才发生会话拆分失败，其结果仍为 `committed`（模型接下来将看到压缩后的历史），同时带有 `failure_class: session_split_failed` 和 `split_status: failed_not_indexed`。

该标记的父级为同一会话中当前活跃的 `hermes.turn`；当压缩在回合之外运行（Gateway 清理）时，其父级为 `hermes.session` 作用域。在 `compression.in_place: false` 时，轮转提交会将智能体切换到一个子会话，该子会话在后续由 Relay 托管的 LLM 调用或下一回合为其打开作用域之前，没有自身的 Relay 作用域。在此期间，子会话中发生的压缩（第二次预检轮次，或回合结束前运行的微压缩轮次）会以智能体最初所在的活跃 `hermes.turn` 作为父级，而 `data.session_id` 仍指向该子会话。Relay 未插桩的回合（同一会话上的第二个并发回合）或脱离持久化的分支（例如后台审查）不会发出标记：它们的压缩仅重写各自独立的对话记录。

`data` 采用扁平结构，因此 OpenTelemetry 会将每个字段展平为 `nemo_relay.mark.data.<key>`。每条标记都会包含全部 v1 键；不适用的取值则为 `null`。除两个摘要器标识符外，分类字段均来自以下封闭集合：

| 字段 | v1 取值 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind` | `summarize`、`micro_summarize`、`prune_tool_results`、`provider_native` |
| `scope` | `history`、`provider` |
| `official` | 仅在 `compress_context` 尝试时为 `true` |
| `method` | `llm_summary`、`aux_fallback_main`、`deterministic_fallback`、`deterministic_prune`、`provider`、`none` |
| `trigger` | `manual`、`turn_start_threshold`、`pre_api`、`post_tool`、`idle`、`engine_preflight`、`overflow`、`gateway_hygiene`、`between_turns`、`proactive_prune`、`provider`、`unknown` |
| `trigger_class` | `auto`、`manual`、`overflow`、`provider`、`unknown` |
| `outcome` | `committed`、`aborted`、`failed`、`skipped`、`blocked` |
| `split_status` | `not_applicable`、`in_place_committed`、`rotated_committed`、`failed_not_indexed`、`aborted` 或 `null` |
| `token_count_method` | `estimate_rough` 或 `null` |
| `overflow_reason` | `context_overflow`、`payload_too_large`、`long_context_tier`（错误分类器对 `trigger: overflow` 尝试所恢复的提供商拒绝错误的原因），对于其他所有触发器均为 `null` |
| `summarizer_provider`, `summarizer_model` | 自由格式，非封闭集合：Hermes 为摘要调用解析出的提供商与模型标识符；若本次尝试未记录则为 `null`。微压缩标记仅包含 `summarizer_model`，即配置的摘要模型 |

不在封闭集合内的取值记为 `other`。`failure_class` 使用 `hermes.compression.count` 的类别以及仅限尝试的类别（守卫退出如 `blocked:cooldown`，Codex 路由退出如 `codex_auto_native`，租约退出 `session_ownership_lost`、`session_ownership_unreadable` 和 `cooldown_state_unreadable`，`empty_transcript`（上下文引擎未返回任何消息）、`summary_model_benched` 以及微压缩结果）；无类别时为 `none`，其余情况为 `other`。未传入触发标签的自动调用方会记录为 `trigger: unknown` 且 `trigger_class: auto`；完全没有触发器的记录在这两项上均记为 `unknown`。仅当 `split_status` 为 `in_place_committed` 或 `rotated_committed` 时才设置 `in_place` 和 `session_rotated`；当 `scope: provider` 时，`cache_break` 为 `null`。

数值字段记录压缩效果（`tokens_before`、`tokens_after`、`tokens_reclaimed`、`messages_before`、`messages_after`、`items_dropped`）和耗时（`duration_ms`、`summary_generation_ms`、`aux_call_duration_ms`、`queue_wait_ms`、`commit_ms`）。Token 计数为仅针对消息的粗略估算值（`token_count_method: estimate_rough`）。数据载荷绝不包含消息文本、摘要文本、聚焦主题（仅包含 `has_focus_topic`）、错误文本或文件路径。`attempt_id` 和 `session_id` 仅用于关联追踪，请勿将其用作指标标签。

Codex app-server 回合的模型调用在 Codex 内部运行，因此 Relay 不会为其记录 LLM 启动。其 `compaction` 标记负责记录本次重写；该标记触发的新鲜度重置仅影响同一会话作用域中后续由 Hermes 侧发起的 LLM 调用。Hermes 强制执行的压缩只会通过其 `compress_context` 尝试记录一次：下一个 Codex 回合会丢弃来自该压缩回合的通知，因此不会重复上报同一次压缩。

v1 版本中的已知局限：

- 当启用 `gateway.telemetry.session_segments.on_compaction: true` 时，在回合之外执行的轮转提交会在标记发出前关闭旧的 Relay 会话，从而导致该标记被丢弃。目前没有任何调用方会这样做：手动 `/compress` 会将该通知推迟到标记发出之后，而 Gateway 清理则采用原地压缩。
- 以下字段值保留给后续版本，在 v1 中绝不会发出：`kind` 的 `request_truncation` / `window_reduction`、`scope: request`、`trigger: recovery`、`outcome: noop` 以及 `token_count_method: provider_usage`。

## 进程级插件策略与智能体隔离 [#process-wide-plugin-policy-and-profile-isolation]

Relay 插件配置属于进程级部署决策，而非 Hermes 智能体的配置项。首个托管的智能体会触发延迟初始化，此后同一 Hermes 进程所托管的每个新增智能体都会共享由此生成的静态中间件、动态插件、订阅者、导出器以及护栏策略。初始化成功后，Hermes 会记录其加载的配置文件：

```text
The Relay plugin host is active process-wide and applies to all profiles hosted by this Hermes process. Configuration files: /home/user/.config/nemo-relay/plugins.toml; /etc/nemo-relay/plugins.toml
```

在这一共享策略下，各智能体的独立作用域仍然保持因果隔离。ATIF 会按顶层 Agent 作用域对事件进行分组，因此同时运行的不同智能体会话会生成各自独立的轨迹，而不会混杂为单一轨迹。ATOF 及其他全局订阅者会观测来自所有托管智能体的事件。静态和动态中间件同样会对每个智能体的托管调用执行处理。

在独立工作进程中运行的 Worker 插件并不会建立按智能体划分的安全边界。进程级的单次激活会将所有托管智能体的调用分发至该 Worker，同时保留发起调用的智能体的 Relay 作用域栈。原生动态插件会被加载到 Hermes 进程中，并共享同一策略边界。

当不同智能体需要不同的信任级别、插件凭据、导出器目标或护栏策略时，请将它们运行在各自独立的 Hermes 进程中。这项进程级插件约定不会改变每个智能体各自独立的共享指标同意状态、本地 SQLite 状态或 ATIF 轨迹分组。

Hermes 核心为每个 Hermes 会话维护一个 Relay 宿主及一个隔离的 Relay 会话作用域。核心生命周期生产者通过 `agent.relay_runtime` 获取共享会话句柄，或在该会话上下文中运行 Relay 作用域、LLM、工具及标记 API。新增产品标记无需进行 Hermes 插件注册。共享指标标记仍必须仅包含经带版本控制的白名单批准的字段；这种强依赖关系不会改变数据收集或隐私策略。
## 当前纵向切片

当前的纵向切片记录假名化的 Agent 活动、逻辑模型调用、顶层任务运行、工具与审批结果，以及技能生命周期与复用情况：

```text
Hermes turn, API, tool, and approval hooks
  -> Relay session, task, LLM, tool, and mark lifecycle
  -> Hermes shared-metrics subscriber
  -> SQLite counters
  -> immutable JSON delta package
```

Hermes 会向指标系统所属的生命周期中发送一个空的 `LLMRequest`。这并不描述上文所述的通过原生运行时进行的独立托管执行调用。终止阶段的指标事件包含 Hermes 在该逻辑调用中使用的模型标识符和提供商路由，例如通过 `openrouter` 调用 `nvidia/nemotron-3-ultra`。这些标识符会被转为小写并进行结构化边界限制，但不会通过代码库内置的模型目录进行归一化处理。定价和模型家族分类由指标后端负责。提示词、响应内容、端点、错误文本、会话 ID、任务 ID 和请求 ID 均不会包含在指标事件或数据包中。新调用使用 `hermes.model_route.count`。自数据包 schema v3 起，每条路由记录还会携带 `call_role`（`primary` 或 `auxiliary`）、`outcome`（`success`、`failed`、`cancelled`）以及 `error_class`：即错误分类器针对该逻辑调用最后一次失败尝试给出的 `FailoverReason` 值（`rate_limit`、`auth`、`context_overflow` 等），或为 `none`。一条 `outcome` 为 `success` 且 `error_class` 不为 `none` 的记录，表示该调用在遭遇该错误后成功恢复。辅助调用（标题生成、上下文压缩、视觉理解等）遵循相同的规则：无论经历了多少次后备重试，每次逻辑调用仅记录一行，并由同一分类器进行分类（携带提供商 `error` 对象的 HTTP-200 响应体会依据该对象进行分类）；当由 Hermes 中止时（`/stop`、Ctrl+C、中断或关闭）记为 `cancelled` 且错误类别为 `none`；仅当分类器无法识别失败原因时才记为 `unknown`。与当前轮次并行运行（如标题生成）并在该轮次自身的活跃作用域下完成的辅助调用仍会被计入：当轮次排空这些异步结果时，其结果会关闭对应的作用域。辅助调用记录的 `ttft_bucket` 报告为 `unknown`：因为大多数辅助调用不是流式传输的。保留对旧版 `hermes.model_call.count` 契约的只读支持，仅用于确保旧版本构建产生的待处理本地计数器能够导出而不丢失数据。

在获得用户同意后的首次会话启动时，会发出一个空的 `hermes.client.active` Relay 标记。Agent 作用域的订阅器会生成一个随机的 UUID 安装标识，并使用事务性的比较并交换（compare-and-set）操作，确保在任意滚动的 24 小时窗口内最多记录一次客户端活跃计数器。该指标不包含任何维度；Hermes 版本、操作系统家族、架构和安装方式仍作为有界的数据包资源保留。并发的 Hermes 进程会共享 SQLite 锁存器，因此同时启动不会对同一安装重复计数。后续的会话或任务可以再次尝试发出该标记，但在滚动时间窗口过期之前，订阅器会将其抑制。

每次任务运行都是一个名为 `hermes.task_run` 的 Relay `Function` 作用域，其父级为所属的 Hermes 会话。启动计数器仅包含有界的执行界面（execution surface）和入口点（entrypoint）值，对于 Gateway 任务，还会包含内置消息传递 `platform`（`telegram`、`discord`、`slack` 等；Hermes 在 `plugins/platforms/` 下内置的平台使用其名称；`plugin-catalog/` 中的平台仅在安装器自身记录证实为目录安装时才使用其目录条目名称；其他所有插件平台均记为 `plugin`，其他所有执行界面均记为 `none`）。终止计数器（`hermes.task_run.finished`）包含启动字段以及有界的结果、结束原因、终止状态，以及针对失败任务的 `failure_class`：当轮次因已分类的 API 错误而终止时，该值为提供商的 `FailoverReason`，否则为本地分类（`empty_response`、`context_compression`、`repeated_errors`、`exception`、`other` 等）。同一个结束事件还会向 `hermes.task_run.duration` 提供执行界面、结果、耗时分桶（duration bucket）以及提供商重试次数分桶。数据包 v2 曾将耗时、重试次数和单任务的模型/工具调用次数直接放在终止行本身，这导致几乎每个任务都独占一行；如今每轮次的调用次数记录在 `hermes.task_cost.count` 中。原始退出原因绝不会离开本地机器。重试指的是针对同一个 Hermes API 请求 ID 的额外提供商尝试；它们不会使逻辑模型调用次数虚增。在观察到终止阶段的工具结果后，工具调用会按其 Hermes 工具调用 ID 进行去重。无论是正常返回、提前返回、异常还是取消，外层的 `AIAgent` 执行边界都会负责关闭任务。如果 Hermes 在上下文压缩期间轮换了对话会话，活跃任务的所有权仍会跟随任务 ID。

`entrypoint` 维度（位于 `hermes.task_run.started`、`hermes.task_run.finished` 和 `hermes.session.count` 上）指明是谁派发了本次运行，其取值来自一个封闭集合：

| 值 | 含义 |
| --- | --- |
| `interactive` | 在聊天 UI 中操作的用户：`hermes` REPL、在 TTY 上启动 REPL 的 `hermes chat -q`、`--tui`、Desktop、ACP 编辑器。 |
| `one_shot` | 回答单个提示词后即退出的有限 CLI 运行：`hermes -z` / `--oneshot`、在非 TTY 环境或带有 `--oneshot` 参数的 `hermes chat -q`、`-Q` / `--quiet`。用户在 shell 中执行单行命令与脚本循环调用在表现上相同，因此两者均记为 `one_shot`。Bot Chat 投递轮次（`hermes -p <profile> chat -c "Bot Chat" -Q`）也属于单次运行（one-shot）：尽管其发起者可能是另一条连接上的用户。执行界面仍保持为 `cli`。 |
| `background` | 由 Hermes 调度器派发的无人值守运行：看板工作进程（`HERMES_SESSION_SOURCE=kanban`）或 A2A 转发（`--source a2a`）。 |
| `delegated` | 在父任务或父会话下运行的子 Agent（优先级高于上述取值）。 |
| `gateway_message` | 来自消息平台的消息。 |
| `scheduled_task`, `batch`, `api`, `python` | Cron 定时任务、批处理运行器、API 服务器、Python 嵌入式调用。 |
| `other`, `unknown` | 无法归属来源。 |

当进程带有单次路径所设置的 `HERMES_SINGLE_QUERY_SESSION` 标记（会话来源和 `cache_ttl: auto` 读取的也是同一标记）时，该运行会被判定为 `one_shot` 或 `background`。参与度指标（`hermes.engagement.*`）以及仅限有人值守的记录行（任务成本、每会话工具使用量、模型阻力）会像该值出现之前一样将 `one_shot` 视为 `interactive`；而 `background` 和 `delegated` 运行属于无人值守，会被排除在这些统计之外。在 `one_shot` 值引入之前生成的数据包会将此类运行记录为 `interactive`，且依然能够通过校验。`hermes -z` 通过 `os._exit` 退出，因此它会在退出前主动关闭指标会话，而不依赖 atexit 钩子。Gateway、compute-host、收到 SIGTERM 的看板工作进程以及孤立斜杠工作进程（slash-worker）的优雅停止也会通过 `os._exit` 退出，并执行相同的刷新流程，超时上限为 3 秒。每个运行时的退出刷新、导出和发送阶段都会绑定该运行时所属的 Agent，因此同时服务多个 Agent 的进程会各自应用每个 Agent 自身的收集与发送同意状态：自上一轮次后关闭了收集开关的 Agent 会直接丢弃其内存中的记录，而不会将其写入。

每次工具调用都由名为 `hermes.tool_call` 的 Relay 工具生命周期表示。终止计数器仅包含有界的工具类别、结果和审批结果；同一个事件还会向 `hermes.tool_call.latency` 提供工具类别、延迟分桶和显式重试次数分桶（数据包 v2 曾将延迟和重试次数放在终止行中，导致每隔几次调用就会产生一行）。Hermes 从其运行时注册表中已声明的工具集中推导工具类别；自定义和未识别的工具集会被归并为 `other`，而不会导出具体的工具或插件名称。同一个终止事件还会向 `hermes.tool.usage.count` 提供 `tool_name`、`outcome` 和 `error_class`。仅当工具声明在代码库静态的 `tools.toolsets.TOOLSETS`（`tools.toolsets.BUILTIN_TOOL_NAMES`，在创建任何运行时自定义工具集之前捕获）中，或属于 Tool Search 桥接工具（`tool_search`、`tool_describe`、`tool_call`）时，才会导出其 `tool_name`；MCP 工具统一报告为 `mcp`，托管连接器工具（`connectors__*`）报告为 `connector` 且工具类别为 `connector`，而所有插件或自定义工具均报告为 `plugin`。连接器 slug 和具体工具名称绝不会被导出。在批量连接器调用 `tool_call` 中的每个条目都会作为独立调用进行统计：每个条目占一行，且外层的 `tool_call` 包装器不会额外叠加计数（如果在任何条目执行前整个批次就被拒绝，则仍按 `tool_call` 计一次）。`error_class` 会映射 Hermes 自身的 `error_type` 值（`tool_error`、`timeout`、`interrupted`、`invalid_arguments`、`blocked`、`contract_violation`）；任何其他值（例如异常类名）都会归并为 `exception`。失败的连接器条目会根据其结果中的工具网关错误码进行分类：`connection_required`（需要连接或连接已过期）、`not_allowed`、`alias`（需要别名或未知别名）、`invalid_arguments`，以及针对所有后端家族错误码（供应商错误、速率限制、超时、策略或网关故障）的 `connector_backend`；其他错误码保持为 `tool_error`。Hermes 自身的文件输入拒绝也按同样方式归类：被拒绝的路径记为 `not_allowed`，缺失或超大的文件记为 `invalid_arguments`，上传失败记为 `connector_backend`。Hermes 不会根据重复的工具名称或相邻调用来推断重试；当钩子未提供显式的重试关联关系时，重试分桶为 `unknown`。审批决策会作为 `hermes.tool_approval` 标记发出，并记录为归属于某次工具调用或显式标记为 `unattributed`。非内置工具名称、调用 ID、参数、结果、命令、描述和错误文本均不会包含在共享指标事件或数据包中。在所属任务终止时仍处于开启状态的已启动工具，会按失败、超时或取消状态关闭，并保留在任务的工具计数分桶中。

成功的技能变更会发出 `hermes.skill.lifecycle` 标记，其中仅包含有界的操作类型和来源信息。成功的加载会发出 `hermes.skill.load` 标记，包含有界的来源信息、首次使用或复用状态、补丁后复用状态、使用次数分桶以及 `skill_name`：仅当该技能为 Hermes 内置提供（位于 `skills/` 或 `optional-skills/`）时才记录技能名称，否则记为 `custom`。Hermes 在其现有的 `skills/.usage.json` 状态中以事务方式推导复用和补丁代际的连续性；本地或 Agent 创建的技能名称、精确使用次数或代际编号绝不会进入 Relay 指标事件、SQLite 维度或数据包中。在新补丁发布后的首次使用会计数一次为 `reused_after_patch`；随后的使用则保持为普通复用，直到下一次补丁发布。在定义好窗口期与多技能语义之前，补丁后的任务结果归因仍暂缓实现。
每滚动 24 小时内的首次激活还会发送一条 `hermes.install.snapshot` 标记，用于描述智能体的配置方式：记忆提供方（内置捆绑的提供方名称、`builtin` 或 `plugin`）、MCP 服务器、已启用插件、已安装技能、已启用定时任务、智能体及已连接消息平台的数量分桶计数、主提供方 ID、终端后端（`local`、`docker`、`ssh` 等或 `other`）、显示语言（内置区域设置或 `other`）以及 `install_age_bucket`（该智能体有史以来第一个会话开始于多久之前）。安装时长使后端能够区分新用户与刚刚选择加入的现有用户。服务器、插件、技能、任务和智能体的名称绝不会被读取到事件中。与 `hermes.client.active` 相同的比较并设置（compare-and-set）锁存机制将其限制为每个安装实例每天仅生成一行记录，且生成方会在遍历技能树之前先检查该锁存器。
与此同时，还会伴随生成一行 `hermes.config.off_default` 记录，列出该智能体 `config.yaml` 中被设为非默认值的每一项内置设置（仅含键路径；请参阅“新手引导与功能信号”下的表格）。

<!-- ---- v4 install ---- -->

该快照还携带六个关于版本滞后、发布通道和硬件的字段，全部离线读取（不发起网络请求，也不启动子进程）：

- `release_channel`（`stable`、`main`、`dev`、`unknown`）：打包构建中内嵌的通道（main 分支的 canary 构建读取为 `main`）、源码安装记录的通道，或检出代码所在的分支（main/master 对应 `main`，其他任意分支对应 `dev`）。Git 远程 URL 和分支名称绝不会被读取到事件中。
- `version_age_bucket`（`lt_7d` … `gte_90d`、`unknown`）：_已安装_版本的存在时长，取自安装标记或检出代码自身的提交日期。
- `behind_bucket`（`0`、`1`、`2`、`3_to_5`、`6_to_10`、`gte_11`、`unknown`）：落后的提交数或发布版本数，仅取自更新检查针对当前精确修订版且保存不满 7 天的缓存结果；否则为 `unknown`。
- `ram_bucket`（`lt_8g` … `gte_128g`、`unknown`）：已安装内存按标称容量取整后的大小（操作系统报告的总量乘以 1.1 以计入固件预留内存）。
- `gpu_class`（`nvidia`、`amd`、`intel`、`apple_silicon`、`none`、`unknown`）：优先级最高的 GPU 厂商，在 Linux 上取自 `/proc/driver/nvidia` 或 DRM PCI 厂商 ID，在 Windows 上取自显示适配器注册表类，在 macOS 上通过原生 arm64 判定。绝不记录型号名称、驱动版本或显存大小。
- `local_model_provider_used`（`yes`/`no`）：主模型或任何辅助任务是否运行在本地或自托管服务器上（例如 Ollama/LM Studio/llama.cpp 等本地提供方 ID，或环回地址/私有网络的基础 URL）。URL 本身仅保留在本地。
- `compression_prepare_ahead`（`on`/`off`）：智能体配置是否开启了 `compression.prepare_ahead`（预备压缩），采用与智能体相同的布尔真值判定规则读取（未配置时读取为默认值 `on`；设为 false 时读取为 `off`），与其他快照字段一样直接从智能体自身的 `config.yaml` 读取（不会读取托管作用域叠加层）。在该字段存在之前统计的快照不会携带该字段的值，且仍可正常打包。
- 群聊，共四个规模分桶（`0` … `gte_251`）：`group_chat_count_bucket`（现存且未解散的群聊数）、`group_chat_active_7d_count_bucket`（过去 7 天内由人类或定时消息发送过消息的群聊数；仅机器人回复不计入）、`group_chat_created_7d_count_bucket`（过去 7 天内创建的群聊数）以及 `group_chat_peer_count_bucket`（包含由其他 Gateway 提供服务的成员的群聊数）。
  每个智能体的快照会统计其 Gateway 所托管的群聊（位于其 `state.db` 中）；根智能体的快照还会统计尚未被其 Gateway 接管的独立 `hermes serve` 后端中的群聊（位于根目录 `shared-state.db` 中），从而确保每个群聊只被统计一次。
  这些存储库只读不建：不存在存储库时读取为 `0`，而无法读取的存储库则会省略这四个字段，而非上报虚假的零值。
  对于当前没有进程打开的存储库，此读取操作不会新增 `-wal`/`-shm` 文件；但如果复制来的存储库带有 `-wal` 而缺少 `-shm`，则会生成 SQLite 读取该 `-wal` 所需的 `-shm` 文件。
  在时间窗口内创建并随后解散的群聊不计入已创建数。
  房间 ID、名称、成员、链接目标以及消息文本绝不会被读取到事件中。
- `hosting`（`self_hosted`、`nous_cloud`）：该安装实例的托管方。
  仅当 `HERMES_HOSTING` 环境变量指定为对应值时才读取为 `nous_cloud`（Hermes Cloud 会在其运行的智能体上设置该变量）；其他任意值或未设置时均读取为 `self_hosted`，且绝不记录该环境变量的原始值。
  该字段不携带任何账号、智能体或机器标识符。
### 决策数据指标

这些指标用于回答活跃度计数器无法解答的产品问题：是什么让用户留存、新用户在哪个环节流失、哪些界面和模型承载了真实使用量，以及哪些扩展值得投入资源。每个维度均为封闭枚举、分桶区间、提供商/模型标识符（与模型路由中一致），或 Nous 自身发布的公开名称。
| 指标 | 维度 | 回答的问题 |
| --- | --- | --- |
| `hermes.session.count` | 入口（entrypoint）、交互界面（surface）、平台、轮次/失败轮次分桶、活跃时长分桶、最终结果、消息 / 模型调用 / 工具调用次数分桶（`0` … `101_to_250`、`251_to_1000`、`gte_1001`） | 各交互界面的实际使用深度如何；会话是否会在失败后立即结束？每个对话记录一行，在交互界面关闭该对话时写入：压缩轮转交接的会话 ID 会合并为同一行（已退役的 ID 会在其进行中的轮次结束后立即关闭）；Gateway 重置、空闲过期、`/new` 或 `/branch` 会开启一个新对话，尽管它仍会将旧会话记录为父会话。复用同一会话 ID 的后台审查分支不会增加轮次、调用或消息数。消息数指用户轮次 + 主模型回复 + 工具结果之和；模型调用次数指逻辑上的主模型 API 请求数（不含重试）。 |
| `hermes.install.milestone` | 里程碑（milestone）、安装时长分桶 | 从安装到首次成功、首次发送 Gateway 消息、首次执行 cron 任务、首次任务委派、首次创建技能（Hermes 后台审查创建的技能不计入）、首次长会话分别耗时多久？每次安装仅记录一次。 |
| `hermes.setup.completed` | 交互界面（`cli`/`desktop`）、提供商 | 用户在初始化配置时选择了哪些提供商，以及是在哪个交互界面上完成的。 |
| `hermes.model_tokens.sum` | 调用角色、模型、提供商、辅助任务、Token 类型 | 各模型/提供商的 Token 用量、提示词缓存占比，以及辅助任务（上下文压缩、标题生成、视觉理解等）的消耗情况。该指标的值为 Token 总和，而非事件计数。 |
| `hermes.model_route.count` `ttft_bucket` | 首 Token 延迟 | 各提供商/模型的用户感知延迟。 |
| `hermes.compression.count` | 触发方式、结果、上下文填充率分桶、失败类别 | 压缩机制运行的频率、上下文达到的满载程度，以及是否发生失败。`skipped` 表示未进入可能失败的流程：锁被其他操作持有、没有可摘要的内容（未发起模型调用）、用户停止，或被更新的尝试所取代。自包架构（package schema）v4 起，该行还携带 `failure_class`，即来自封闭列表的尝试日志自有类别名称：跳过行对应跳过原因（`lock_contended`、`insufficient_messages`、`no_compressible_window`、`empty_post_handoff_window`、`explicit_interrupt`、`attempt_superseded`、`snapshot_stale`）；失败行对应失败原因（`summary_auth_failure`、`summary_network_failure`、`summary_truncated_failure`、`summary_empty_content_failure`、`summary_overload_failure`、`summary_generation_aborted`、`summary_generation_failed`、`summary_overload_degraded`、`aux_model_fallback`、`feasibility_skip`、`stall_deterministic_fallback`、`stall_interrupted`、`would_grow`、`no_progress`、`commit_fence_cancelled`、`pool_saturated`、`session_split_failed`、`empty_transcript`、`exception`、`rollback`）；完全成功则为 `none`。通过回退机制提交的成功会保留该行的类别，因此 `success` 行上非 `none` 的 `failure_class` 表示“通过回退完成提交”：既可能是确定性摘要（`summary_generation_failed`、`summary_overload_degraded`、`stall_deterministic_fallback`，或 `feasibility_skip`，后者也涵盖在多次回退后被暂时停用的摘要模型），也可能是由主模型替代失败的摘要模型（`aux_model_fallback`）。异常或回滚的 Python 类型名称会被丢弃（`exception:TimeoutError` 会记为 `exception`），其他值均记为 `other`，无类别的失败记为 `unknown`。 |
| `hermes.model_switch.count` | 源/目标提供商、交互界面 | 用户从哪些提供商迁出，又迁移到了哪些提供商。 |
| `hermes.fallback.count` | 源/目标提供商、错误类别 | 备用提供商挽救对话轮次的频率，以及是因何种错误触发的。 |
| `hermes.slash_command.count` | 命令、交互界面 | 哪些内置命令被使用（`/retry`、`/undo`、`/new` 属于体验摩擦信号）。技能和插件命令会上报为 `skill`/`plugin`。 |
| `hermes.extension.install.count` | 类型（kind）、来源（source）、名称、结果 | 哪些目录技能、MCP 服务器和插件被安装。`name` 为内置/可选技能或 `plugin-catalog/` 条目，其余情况均为 `custom`（所有 MCP 服务器均记为 `custom`）。 |
| `hermes.memory.op.count` | 操作（`add`/`replace`/`remove`/`read`/`search`/`other`）、提供商（`builtin`、内置记忆插件，否则为 `plugin`）、来源（`foreground`/`background_review`）、结果（`success`/`failed`/`rejected`）、失败类别 | 学习循环是否在写入记忆、由谁发起请求（用户轮次还是后台审查），以及写入被拒绝或失败的频率及原因。自包架构（package schema）v4 起，`failure_class` 从一个封闭列表中命名原因，该列表映射自内置存储的各类拒绝/失败返回值：`no_match`（old_text 未匹配到任何条目）、`ambiguous`（匹配到多个条目）、`over_budget`（写入将超出字符上限）、`would_empty`（批处理将移除最后一条条目）、`drift`（文件包含存储无法无损往返解析的文本）、`read_failed`（文件存在但无法读取）、`retry_cap`（单轮重试配额已耗尽）、`scan_blocked`（内容匹配到威胁模式）、`missing_content`、`missing_old_text`、`invalid_args`、`stale_entry`（暂存写入对应的条目已变更）、`disabled`（配置中已关闭该目标）、`staged`（已挂起等待用户审批）、`gate_refused`（写入审批门控阻止了该操作）；对于插件提供商的工具返回错误或抛出异常的情况，记为 `provider_error` / `exception`；成功时为 `none`；其余情况为 `other`/`unknown`。批处理采用全有或全无的应用方式，因此被拒绝的批处理中的每一条操作行都会携带导致其中止的操作类别。绝不包含记忆正文、old_text 或错误消息内容。 |
| `hermes.curator.run.count` | 触发方式（`scheduled`/`manual`）、结果（`success`/`failed`/`skipped`）、已归档/合并/修补/新建数量分桶 | 技能策展器（skill curator）是否运行，以及它是否真正完成了整合工作。试运行（dry run）会上报为 `skipped`；定时检查若发现已有其他进程正在执行该轮任务，则不会记录任何内容。绝不包含技能名称。 |
| `hermes.delegation.run.count` | 子智能体数量分桶、深度（`1`–`3`、`gte_4`）、模式（`foreground`/`background`）、结果（`success`/`partial`/`failed`/`cancelled`） | delegate_task 扇出（fan-out）的广度和深度如何，以及所有子任务全部完成的频率。无论拆分为多少个完成单元，每次调用均只记录一行。 |
| `hermes.execution_backend.count` | 类型（`terminal`/`browser`/`code`）、后端、结果、错误类别 | 哪些沙盒承担了实际工作，以及各自的可靠性如何。终端后端对应 `terminal.backend` 的取值（否则为 `other`）；浏览器后端为 `local`、`lightpanda`、`cdp` 或内置云提供商（否则为 `other`；`camofox` 和 `extension` 作为历史兼容标签保留在架构中）；execute_code 为 `local` 或 `remote`。命令自身返回非零退出码仍算作后端成功，但前台命令触发超时会记为 `failed`/`timeout`；在到达后端前即被安全守卫拒绝的终端和 execute_code 调用、Hermes 自身用于 TUI/Desktop 路径补全的目录枚举，以及后台审查和策展器分支发起的调用均不计入。 |
| `hermes.platform.health` | 平台、事件（`connect_ok`/`connect_failed`/`reconnect`/`disconnect`）、错误类别（`auth`/`network`/`rate_limited`/`config`/`other`） | 哪些消息平台出现连接失败或断连，以及原因是什么。`connect_failed` 按每个智能体、平台和 UTC 自然日对一次连续连接失败过程只计数一次（重连监视器的重试不会生成新行；下一次连接成功会结束该次故障过程，若次日该平台仍处于失败状态则会重新计数），并记录该过程首次失败的错误类别。分类依据为异常类型、HTTP 状态码及 Hermes 自身的致命错误码，绝不采集错误文本。 |
| `hermes.platform.delivery` | 平台、结果（`sent`/`failed`）、失败类别（`rate_limited`/`too_long`/`auth`/`network`/`forbidden`/`other`） | 各平台上回复未能送达用户的频率（每次逻辑回复计数一次，包含重试）。 |
| `hermes.gateway.reply_latency` | 平台、首响延迟分桶（`lt_2s` … `gte_60s`） | 从接收一条入站消息到输出首个可见回复文本（流式首块或最终消息）所经历的时间。 |
| `hermes.cron.run` | 结果（`success`/`failed`/`missed`/`skipped`）、投递类型（`local`/`platform`/`webhook`/`none`/`other`）、时长分桶 | 定时任务是否正常执行、是否失败、是否因门控或重叠而被跳过，或是否在 Hermes 停机期间被错过。绝不包含任务名称、提示词、调度表达式和投递目标。 |
| `hermes.startup.latency` | 交互界面（`cli`、`tui`、`desktop_attach`、`gateway_boot`、`serve_boot`）、延迟分桶（`lt_500ms` … `gte_10s`） | 各交互界面从启动到可用所需的时间，以便按界面和发行版本识别启动性能退化。每次进程启动记录一行：CLI = 从进程启动到首次渲染提示符（或派发 `-q` 查询；不含看板工作进程）；TUI = 从 Ink 进程启动到 Gateway 就绪；Desktop = 从应用启动到附加后端；gateway = 从进程启动到适配器全部连接；`hermes serve` = 从进程启动到开始监听。以下情况不计入：原地重新 exec 的进程（例如 `hermes sessions browse` 恢复会话）以及仪表盘中每个 Chat 标签页的终端；TUI/Desktop 重连到同一个后端时也绝不会重复计数。 |
| `hermes.update.run` | 类型（kind）、结果（outcome）、failed_stage、duration_bucket、from_version_age_bucket、apply_mode | 更新是否成功、耗时多久、在哪个阶段失败，以及更新前的版本有多陈旧。`outcome` 取值为 `success`、`noop`、`failed`、`refused` 或 `partial`（已提交更新，但随后被中断或留下了用户暂存的改动未恢复；仅限 `hermes update` 行）。在按用户统计的更新成功率中，`partial` 运行既计为一次尝试，也计为一次失败（此前此类运行均记为 `failed`，因此趋势保持连续），其失败原因归类在“已应用代码但后续步骤失败”的运行中。`hermes update` 行根据最终更新回执生成，每次运行记录一次（当由 Desktop 的源码检出交接流程触发时，`kind` 为 `desktop`）；对于由更新前解释器完成、或在依赖准备失败后由裸引导解释器完成（此时无法加载配置读取器）的运行，会仅将行所需的有限字段暂存在本地，待下次启动时统计，若此时采集处于关闭状态则会直接清除且不予记录（若该解释器当时已能判断采集处于关闭状态，则根本不会暂存）；Desktop 打包自更新（`apply_mode=package`）由应用在重启应用更新后上报一次。由 Desktop 交接启动的更新子进程（更新标记将其自身或其父进程指定为交接委派方）遇到的锁拒绝（`lock_held`）会记为 `failed` 而非 `refused`：这是因为 Desktop 已为此退出以执行该更新，并将其视为一次失败的更新。这不仅包括正在运行的另一个更新，也包括由其他变更操作（例如 Desktop 构建、venv 同步）持有的检出锁。 |
| `hermes.update.stage` | 阶段（stage）、结果（outcome）、duration_bucket | 来自回执各阶段时间戳的 `hermes update` 分阶段结果与挂钟耗时（plan、snapshot、apply、deps、build、restart、verify）。 |
| `hermes.process.exit` | process_kind、exit_kind、crash_class | CLI / TUI / gateway / serve / cron-tick 进程的结束方式（`clean`、仅含异常族名的 `crash`、`killed`、`watchdog`），由同一智能体的下次启动根据本地标记文件上报（若启动时采集处于关闭状态，则会直接删除这些标记以及待上报的 `provider_setup` 标记且不予上报）。因轮次看门狗（turn watchdog）而中止的轮次同样计为 `exit_kind=watchdog`。 |
| `hermes.gateway.busy_arrival.count` | 平台、处置方式（`queued`/`steered`/`interrupted`/`merged`/`dropped`/`other`）、等待时长分桶（`lt_5s`、`5s_to_30s`、`30s_to_2m`、`2m_to_10m`、`gte_10m`、`never`） | 用户在对话中智能体仍处于忙碌状态时发送消息的频率，以及该消息在智能体看到它之前等待的时间。对话轮次正在运行时到达的每条人工消息记录一行（包括在前一条排队消息的轮次运行期间到达的消息），归入运行该对话的智能体名下统计（由该智能体的采集设置决定），并在其去向明确后记录：`queued`（随后作为独立轮次运行）、`steered`（直接送入当前运行中的轮次：`busy_input_mode: steer`，或用于重定向当前轮次的中断模式纠偏）、`interrupted`（中止当前运行中的轮次，随后作为下一轮次运行）、`merged`（合并到同一波突发到达的另一条忙碌消息中；其等待时间计算至该合并消息送达智能体为止）、`dropped`（从未运行：被 `/stop` 或 `/new` 清空、被拒绝、随所属对话一并删除，或超出队列上限）。等待时间从消息到达起算，直至其自身轮次启动或 steer 注入生效；若被丢弃则为 `never`。命令、审批回复、内部事件及后台进程通知均不计入。Gateway 重启时仍处于排队状态的消息不予计数：其保存的记录将在下一个进程中运行。保存在已暂停队列之后的消息同理（系统会提示用户该消息已保存）：仅当当前进程后续实际运行该消息时才计为 `queued`，绝不计为 `dropped`。 |
中继连接器传输的回复会报告对话所在的平台（优先采用入站消息的平台；若未知，且连接器仅代理单一平台，则采用该平台），而不会报告为 `relay`；仅当两者均未知时，才保留 `relay`。若某轮对话的入站消息未被连接器标记平台，它仍属于网关消息（`execution_surface=gateway`，任务/会话 `platform=relay`）。中继连接器的 `hermes.platform.health` 保持为 `relay`：它的单个套接字代理了多个平台，因此连接建立或断开都不单独归属于其中任何一个平台。

<!-- ---- v5 desktop ---- -->

#### 桌面应用：哪些功能被使用、哪些造成阻碍、哪些被关闭

仅当当前聚焦智能体（focused agent）的采集开关处于开启状态时，桌面应用才会将记录写入该智能体的存储中。开关关闭时，应用不保留任何本地记录（关闭开关会删除先前已保留的记录），也不发送任何数据。应用按每台机器连接与每个智能体维护一份本地记录，并由该智能体的所有窗口共享；切换智能体后，在读取到新智能体的开关状态之前，不会保留或发送任何数据，并且每当窗口重新获得焦点时都会重新读取该开关（因此从 CLI 或其他窗口执行的选择退出操作也会在此生效）。在设置中关闭**新版界面（Redesigned interface）**后，用户可自愿选择一个预设原因；无需填写必填评分或自由文本反馈。
每个值均是在应用代码中定义的封闭 ID（area、action、notice、flow、toggle、step）、已公开的配置键或分桶值。消息正文、提示弹窗文本、会话/智能体名称、路径以及设置值绝不会离开本地。
| 指标 | 维度 | 回答的问题 |
| --- | --- | --- |
| `hermes.desktop.feature_use` | area（窗格、命令面板、模型/会话选择器、语音、Agents 视图、皮肤、项目、外观模式 `appearance_mode_auto`/`appearance_mode_light`/`appearance_mode_dark`、背景插画 `appearance_art_default`/`appearance_art_custom`/`appearance_art_none`、界面模式 `interface_mode_simple`/`interface_mode_advanced`、Chats 侧边栏消息功能使用状态 `sidebar_messaging_eligible`/`sidebar_messaging_hidden`/`sidebar_messaging_tooltip_shown`、各设置页面、全页面、`other`） | 桌面端有哪些区域和外观状态被实际使用过，每个智能体每个 UTC 自然日对每个区域最多计数一次（锁存在智能体的本地数据库中，因此打开第二个窗口或重启后端都不会重复计数）。状态类区域在应用使用期间进行采样：颜色模式在任一外壳中采样；界面模式在任一外壳中采样；背景插画仅在使用自带皮肤的 Portal 外壳中采样（自定义皮肤会替换背景插画，因此不上报插画状态）。消息侧边栏状态仅在启用了消息功能或存在消息历史时才记录。 |
| `hermes.desktop.action_use` | action（应用内置的命令/快捷键 ID 以及少量具名按钮；插件命令和数字槽位快捷键归为 `other`，在应用内保留任何数据之前即会合并归类）、via（`click`/`shortcut`/`palette`/`menu`/`state`）、次数分桶 | 用户按下了哪些按钮和命令，以及触发方式：按智能体在应用内聚合，并在每个完整自然日结束后上报一次（不记录单次按键明细）。数据行归属于其所描述的日期周期，而非发送当天；无论有多少个窗口或后端重启上报同一天的数据，每个智能体每天只记录一次，且超过 8 天的历史日期数据会被丢弃。 |
| `hermes.desktop.mode_use` | mode（`sessions`/`bots`）、活跃分钟数分桶、发送消息数分桶、智能体数量分桶 | 桌面端使用时间在 Agents 视图与常规 Sessions 之间的分配情况。当天每使用一种模式记一行数据，归入当天的统计周期（采用与 `action_use` 相同的每智能体每日一次锁存机制）；活跃时间按两次交互之间不超过 5 分钟的间隔累加计算。 |
| `hermes.desktop.friction` | kind（`notice_dismissed`、`error_toast`、`renderer_crash`、`backend_disconnect`、`slow_frame`）、detail（通知 ID、错误类别、崩溃原因、断连原因、帧耗时分桶） | 哪些问题在阻碍使用体验。错误提示（error toast）仅携带代码中定义的错误类别；仅当崩溃窗口所属智能体开启了采集时，应用外壳才会记录渲染进程崩溃，并在该智能体的窗口恢复后由其窗口上报；慢帧指窗口可见期间出现的高耗时帧，每日上报设有上限。 |
| `hermes.desktop.long_frames.sum` | 帧耗时分桶（`50ms_to_100ms`、`100ms_to_250ms`、`250ms_to_1s`、`1s_to_5s`、`gte_5s` 或 `none`）、可见分钟数分桶、桌面操作系统（`windows`、`macos`、`linux`；当应用无法判断时省略） | 桌面端窗口卡顿的频率。窗口可见期间发生的每一个长动画帧（根据浏览器报告，耗时 50 ms 及以上）都会按智能体在应用内累计，并在每个完整自然日结束后通过独立调用上报一次，从而确保尚未支持该指标的旧版后端仍能正常接收当天的其他上报（采用与 `action_use` 相同但独立保存的每智能体每日一次锁存机制）。指标值为该分桶内当天的帧数，不设上限；每行都会附带当天的窗口可见时长以便计算卡顿率，而当天窗口可见但未发生任何长帧时会上报一条 `none` 行。桌面操作系统指窗口实际运行的系统，由应用直接读取：上报包中的 OS family 字段反映的是后端所在系统，当应用连接远程、SSH 或云端后端时两者会有所不同。该字段仅取与 OS family 相同的三个值，因此不会引入新的数据类型。 |
| `hermes.desktop.connections` | 已保存连接数量分桶（含本地连接在内的总数、SSH、远程 URL、Hermes Cloud）、去重后端数量分桶（报告相同后端安装的已保存连接仅计一次）、已使用连接数分桶、各类型是否使用过（`local`、`ssh`、`remote`、`cloud` 的是/否标记）、主连接类型、启动模式（`primary`/`last_used`）、远程登录方式（`token`/`oauth`/`mixed`/`none`）、Cloud 来源（`synced`/`manual`/`mixed`/`none`）、是否配置访问请求头（是/否） | 桌面端连接到多少台机器、各属于什么类型，以及当天实际使用了哪些类型（仅当用户在绑定到该连接且开启采集期间与客户端有过交互时，才算作已使用；仅打开窗口而未操作则不计入）。该指标在应用内按每个桌面端保留一条记录（而非按智能体），因此连接三台机器的桌面端只会被统计一次。每个完整自然日会固定绑定到首次通过其发送数据的已启用采集智能体，且仅向该智能体重试（该绑定在该智能体关闭后依然保留，随后该日记录过期失效），从而确保即使响应丢失也不会发送到第二个后端（该智能体的每日锁存器与 `action_use` 分开保存，用于吸收重试）。已保存连接计数描述的是整个桌面端的已保存连接，在上报该日数据时读取。每一天仅保留各个智能体在开启采集期间贡献的使用记录和连接结果；当某个智能体读取到采集关闭或关闭了采集、被重命名后关闭或被删除时，其贡献的部分会被移除，而在绑定的智能体处于关闭、未决定或不可读状态期间记录的结果也会被丢弃。绝不包含连接标签、主机名、URL、用户名、密钥路径或 ID。 |
| `hermes.desktop.connection_switch` | 连接类型、trigger（`launch` = 应用启动时恢复的已保存连接，`switch` = 用户手动切换到其他连接）、outcome（`ok`、`failed_dial`、`failed_sign_in`、`failed_activate`、`timed_out`）、次数分桶 | 连接各类机器是否成功。outcome 标明了失败所在的阶段：`failed_dial` = 建立连接阶段（SSH 或令牌登录被拒绝会归入此类，应用在启动恢复时因报告机器离线而放弃的情况也归入此类），`failed_sign_in` = 仅 OAuth 远程连接和 Cloud 连接执行的登录检查阶段，`failed_activate` = 已建立连接但未能成为当前活动机器，`timed_out` = 任一阶段超时。该指标按完整自然日在应用内与 `hermes.desktop.connections` 一起统计并随之一并发送；用户放弃的选择或被更新的选择覆盖的操作不予计数。 |
| `hermes.desktop.dislike` | signal（`quick_close`、`cancelled`、`setting_off_default`、`rage_click`、`undo`、`feature_disabled`）、target、setting、direction | 表明某项功能不受欢迎的信号：打开窗格后 5 秒内即关闭、退出对话框/操作流程、将某项设置修改为偏离或恢复默认值（仅上报键名，由后端自行将保存值与默认值比对）、1 秒内连续点击同一控件三次、执行撤销操作、关闭随附发布的功能。每种信号每日均设有上报上限。 |
| `hermes.desktop.onboarding` | step（首次运行步骤：提供商选择、登录、API 密钥、本地端点、模型选择、稍后选择、免费额度界面、引导设置卡片、同意授权、首条消息）、event（`reached`/`completed`/`abandoned`） | 首次引导流程在何处中断。每个步骤事件对每个智能体仅记录一次（锁存在一个按智能体保存的小型文件中）；`abandoned` 指应用下次启动时仍处于打开状态的步骤。首次引导发生在询问用户是否同意采集之前，因此在用户作答前，应用仅将这些步骤事件保存在内存中（绝不写入磁盘，绝不发送），若用户在该应用会话期间选择加入才会记录；若选择“否”或提前退出，则会丢弃这些事件。在桌面端关闭采集时，这些锁存记录会随应用自身的副本一并删除。 |
已登录的免费方案限额卡片会在 `hermes.desktop.friction` 下记录 `kind=limit_card_shown`、`detail=free_plan_limit`。其中的 **查看方案** 按钮以及对应的输入框链接均计为 `action=view_plans`、`via=click`。这些选择加入的聚合指标既不包含被拦截的提示词，也不包含账号或组织 ID，无法识别后续是谁完成了订阅。

桌面端的可见时长区间会在进行日切或发送前，按 UTC 午夜进行拆分。当启用选择加入或切换 Agent 时，计时器会重新开始；隐藏状态和挂起状态的时长不计入其中。每个渲染进程都维护各自的日志。已结束一天的报告会汇总所有窗口的帧数和可见时长；相互重叠的可见窗口会分别计入。上报过程会等待所有午夜前的游标关闭，或**超过** 11 分钟的挂起上限（恰好等于 11 分钟仍符合条件）。已持久化的帧数和已记录检查点的时长在渲染进程崩溃后仍会保留；绝不会凭空捏造未观测到的崩溃或挂起尾部时长。使用日由 UTC 挂钟时间决定。高水位线可防止时钟回拨校正后重复计算时长；对已关闭日期的观测会被忽略，而不会重新归入其他日期。

发布、报告冻结、确认回执、撤回同意以及 Agent 迁移共用同一个短暂的所有权阶段：在支持 Web Locks 时使用 Web Locks，否则使用 IndexedDB 读写事务。网络请求在该阶段之外执行。常规每日聚合指标的完整“读取/修改/写入”流程同样共享这一阶段，因此被取消调度的写入方无法在重建的 Agent 名称下恢复旧数据。每日 RPC 确认回执始终绑定到其原始分组（cohort）。常规计数器在发布时进行 UTC 日切；帧时间戳则保留其实际观测到的日期。首次帧报告是一个经过验证的持久化快照；并发发送和丢失确认回执时，会针对后端的首日锁存器（latch）重放相同的总计值，而不是发送旧版后端会忽略的修正值。不支持帧 RPC 的后端仍会收到当天的其他报告。每日活跃度报告失败不会阻塞已完成的帧日志，其后续重试也不会重新发送已确认的帧数据。在冻结该日志之前，必须先将待处理的旧版帧贡献数据持久化接管。

日志和待处理报告在七天后过期。日志已被清理的渲染进程无法恢复其旧的所有权：必须通过现有的聚焦时间（focus-time）后端同意状态刷新明确授权替换收集器。协调或持久化失败同样会停止该收集器，而不会保留一个没有可见时长的纯帧上报器。

同意状态的所有权会在异步状态读取或保存之前捕获。在发起 RPC 之前会分配一个新的不可变本地分组许可（cohort permit）；它本身并不构成收集同意。只有被接受的肯定后端结果才能启动收集器。陈旧的保存/读取回调在经历焦点切换和重命名后仍会保留其原始分组。关闭状态的结果会撤销该分组已转移的测量数据，但不能响应新重建 Agent 的请求，也不能覆盖更新的所有者的 UI 状态。如果聚焦刷新使首次运行或“设置”保存操作的分组失效，对应界面会重新捕获所有权，并在应用前重新读取后端同意状态，绝不会用旧的已保存选择加入状态去覆盖更新的撤回操作。这些本地键绝不会作为遥测维度或 RPC 字段发送。

重命名操作会先等待遥测协调完成，再更改本地标签页/会话所有权。在停用源名称之前，会先存储一份完整且经过校验的隔离副本。如果目标写入被中断，重试时仅使用该不可变副本，绝不使用新重建的源 Agent 收集的数据。如果存储无法保留隔离副本，仅会丢弃这些可选测量数据；会话及其他用户内容不受影响。协调器或存储不可用绝不会导致成功的后端重命名或同意保存操作在 UI 上显示为失败。

当协调失败时，撤回操作只能移除其先前已捕获的不可变许可，绝不能解析或替换当前所有者的令牌。新的授权会使用不同的许可。如果浏览器也拒绝该移除操作，则无法保证持久化删除；受影响的渲染进程将保持禁用状态。在既没有 Web Locks 也没有可用 IndexedDB 的情况下，可选收集会保持暂停。

##### 新版界面上线

新版界面默认开启；可在 **设置 → 外观 → 高级 → 新版界面** 中关闭（经典版中位于 **外观 → 窗口布局 → 新版界面**）。其指标 ID 仍保留 `simplified_sidebar` 名称。这些指标使用现有的已同意收集的 Agent `install_id`，而非账号或个人标识符。同一用户使用多个 Agent 时可能会被多次计数；侧边栏偏好设置本身会在渲染进程中的各 Agent 之间共享。请将统计报告限定在客户端和 Gateway 均支持这些 ID 的版本中：较旧的后端会将未知 ID 归一化为 `other` 或直接丢弃未知信号。

- **活跃采用率：** 在同一时间窗口内，具有 `feature_use.area=simplified_sidebar` 的去重 Agent 数量除以具有 `classic_sidebar` 或 `simplified_sidebar` 的 Agent 数量。这些事件需要发生真实的应用交互，且每个 UTC 自然日记录一次。这也包括继承了已启用偏好的 Agent。
- **重新启用：** 动作 `sidebar.simplified.enable_settings` 记录用户在“设置”中重新开启新版界面的操作。应用内没有引导弹窗或提示，因此没有对应的接受或拒绝指标。
- **第 7 日 / 第 30 日留存率（D7/D30 retention）：** 在某一分组中首次被观测到 `feature_use.area=simplified_sidebar` 的 Agent 里，在之后的第 7 个 / 第 30 个 UTC 自然日再次出现该使用记录的比例。仅统计已满完整观测天数（能够观测整天）的分组。这里的含义是“再次使用”，而非“持续保持开启”。未回访并不等同于确认关闭。
- **关闭操作：** `sidebar.simplified.disable` 和 `dislike(signal=feature_disabled, target=simplified_sidebar)` 记录从启用到禁用的状态切换。可选的内联反馈会发送 `dislike(signal=sidebar_disabled_reason)`，其原因仅限于 `missing_chats`、`hard_to_navigate`、`missing_features`、`prefer_classic`、`performance` 或 `other`。在汇报具体原因时应同时汇报反馈响应率；未填写反馈不能算作一种原因。关闭数据收集时，该反馈入口会被隐藏。

计算百分比时应使用去重后的 Agent 出现次数，而不是动作计数分桶。动作事件会随下一份已结束一天的报告一起到达，且可能会延迟到应用再次运行时才上报；统计时请使用事件所属周期而非上传日期，并为数据延迟预留余量。撤回同意会停止观测，且绝不能计为拒绝使用新版侧边栏。不会新增任何 Agent 名称、机器地址、会话内容或新的身份字段。

##### 聊天侧边栏消息来源与筛选器采用情况（HADESK-611）

用于衡量已同意收集数据的 Desktop 和 Webapp 安装实例对聊天侧边栏中消息平台图标、悬浮提示以及 **来源 → 隐藏消息聊天** 筛选器的使用情况。

- **统计主体单位（须明确标注——为匿名安装实例，而非自然人）：**
  此处的每项指标均以现有的已同意收集数据的 Agent `install_id` 为键，**而非**账号或个人标识符。同一人运行多个 Agent 时会被计数多次，而共用同一个后端 Agent 的 Desktop 与 Webapp 会共享该 Agent 的 `install_id`。在汇报这些计数时，请明确标注为**已同意收集的匿名安装实例（Agent）**，并与其它界面的任何账号级人数统计分开报告，不要将其称为“人数”或“用户数”。
- **符合条件的分母（`sidebar_messaging_eligible`）：** 在启用了消息功能或存在消息聊天历史（包括断开某个平台连接之后）的情况下查看过聊天侧边栏的去重已同意 `install_id`。不符合条件的安装实例（未启用消息功能且无消息历史）不会上报任何数据，并从分母中排除。
- **隐藏筛选器活跃采用率（`sidebar_messaging_hidden`）：** 在 **隐藏消息聊天** 实际生效的状态下查看过聊天侧边栏的去重符合条件 `install_id`，包括从偏好设置中加载的先前已保存选择。同一 UTC 自然日内的重复查看对每个 `install_id` 仅计数一次。
- **平台悬浮提示触达率（`sidebar_messaging_tooltip_shown`）：** 在鼠标悬停或键盘聚焦时实际打开过消息平台悬浮提示的去重符合条件 `install_id`（每个 `install_id` 每个 UTC 自然日锁定触发一次；指针移动绝不会重复发送事件）。
- **显式筛选器变更（`ia.messaging_filter.hidden`、`ia.messaging_filter.shown`、`ia.messaging_filter.tooltip_shown`）：** 仅在发生真实的用户状态切换时才记录到 `hermes.desktop.action_use` 中（复选框切换，或点击 **恢复默认设置** 使状态从 `true → false`；绝不在水合或重新渲染时记录）。零个人身份信息（PII）：任何消息内容、聊天标题、聊天/频道 ID 或消息账号标识符均不会离开客户端。
- **统计报告规则：** 仅限支持这些 ID 的版本；按事件所属周期的 UTC 周（而非上传日期）分组，并为已结束一天的动作报告延迟预留余量。撤回同意会停止观测，绝不会被计为关闭该筛选器。

针对导出的 `hermes.shared_metrics.v4` 行数据（表 `shared_metrics_rows`，包含 `install_id`、`period_start`、`name`、`dimensions`、`hermes_version` 列）的周报查询：

```sql
WITH weekly_feature AS (
  SELECT
    DATE_TRUNC('week', CAST(period_start AS TIMESTAMP)) AS utc_week,
    install_id,
    dimensions ->> 'area' AS area
  FROM shared_metrics_rows
  WHERE name = 'hermes.desktop.feature_use'
    AND (dimensions ->> 'area') IN (
      'sidebar_messaging_eligible',
      'sidebar_messaging_hidden',
      'sidebar_messaging_tooltip_shown'
    )
),
weekly_actions AS (
  SELECT
    DATE_TRUNC('week', CAST(period_start AS TIMESTAMP)) AS utc_week,
    install_id,
    dimensions ->> 'action' AS action
  FROM shared_metrics_rows
  WHERE name = 'hermes.desktop.action_use'
    AND (dimensions ->> 'action') IN (
      'ia.messaging_filter.hidden',
      'ia.messaging_filter.shown'
    )
),
eligible AS (
  SELECT DISTINCT utc_week, install_id
  FROM weekly_feature
  WHERE area = 'sidebar_messaging_eligible'
)
SELECT
  e.utc_week,
  -- Anonymous consenting agent install_ids (NOT deduplicated people).
  COUNT(DISTINCT e.install_id) AS eligible_installs,
  COUNT(DISTINCT CASE WHEN f.area = 'sidebar_messaging_hidden' THEN e.install_id END)
    AS hidden_state_installs,
  ROUND(
    100.0 * COUNT(DISTINCT CASE WHEN f.area = 'sidebar_messaging_hidden' THEN e.install_id END)
      / NULLIF(COUNT(DISTINCT e.install_id), 0),
    2
  ) AS hidden_state_pct_of_eligible_installs,
  COUNT(DISTINCT CASE WHEN f.area = 'sidebar_messaging_tooltip_shown' THEN e.install_id END)
    AS tooltip_reach_installs,
  ROUND(
    100.0 * COUNT(DISTINCT CASE WHEN f.area = 'sidebar_messaging_tooltip_shown' THEN e.install_id END)
      / NULLIF(COUNT(DISTINCT e.install_id), 0),
    2
  ) AS tooltip_reach_pct_of_eligible_installs,
  COUNT(DISTINCT CASE WHEN a.action = 'ia.messaging_filter.hidden' THEN e.install_id END)
    AS explicit_hide_installs,
  COUNT(DISTINCT CASE WHEN a.action = 'ia.messaging_filter.shown' THEN e.install_id END)
    AS explicit_show_installs
FROM eligible e
LEFT JOIN weekly_feature f
  ON f.utc_week = e.utc_week AND f.install_id = e.install_id
LEFT JOIN weekly_actions a
  ON a.utc_week = e.utc_week AND a.install_id = e.install_id
GROUP BY e.utc_week
ORDER BY e.utc_week DESC;
```

##### 信息架构（IA）改版交互计数器

启用 **新版界面** 后，`hermes.desktop.action_use` 还会接受封闭枚举的 `ia.*` 动作代码。这些计数器复用相同的按 Agent 粒度的收集门控、已结束日聚合逻辑、计数分桶、保留策略以及选择加入数据包发送器。这里没有新增任何端点、账号标识符或分析 SDK。数据收集需要开启 `enabled`；外发数据包仍然同时需要 `send`。开启新版界面并不会授予这两项权限中的任何一项。未知代码在客户端和服务端都会归并到 `other`。不会新增任何消息内容、搜索字符串、聊天标题、会话 ID、Agent 名称、机器地址、插件名称或自由文本原因。在同意状态、作用范围或界面设置发生变化后，异步置顶（pin）操作的结果会被丢弃。
| 操作族 | 测量内容 |
| --- | --- |
| `ia.rail.*`, `ia.drawer.settings` | 导航栏目标点击以及导航栏中的设置齿轮图标点击。所有插件目标共用同一个 `plugin` 代码。现有的快捷键绑定操作计数器仍保留快捷键/命令面板来源归因。 |
| `ia.view.*`, `ia.transition.*` | 可见访问以及从上一区域到当前区域的切换，包括获得焦点的聊天平铺窗口。设置页面和插件页面按粗粒度分类记录，而非具体路由。 |
| `ia.backtrack.*` | 在 B 页面停留不到 5 秒的 A→B→A 往返跳转。这仅表示一种导航模式，而非对功能不满意的判定。 |
| `ia.dwell.*` | 可见访问时长分桶：小于 5 秒、5–30 秒、30 秒–5 分钟、不少于 5 分钟。在离开区域或文档隐藏时记录，隐藏时间不计入。这并非活跃阅读时间或精确的秒数总和。应用崩溃可能会导致未完成的访问记录丢失。 |
| `ia.session.*` | 从已置顶（Pinned）、Agent 列表或搜索发起的会话打开请求，包括配合修饰键点击打开的情况。不保证加载最终完成。 |
| `ia.section.*` | 用户主动触发的“已置顶（Pinned）”和 Agent 分区展开与折叠操作；自动展开显示已置顶聊天不计入。 |
| `ia.search.*` | 聚焦、稳定后的非空搜索、有结果/无结果/部分失败状态、结果选择以及清除搜索。查询需在请求完成后稳定 500ms 才计数。包含本地匹配结果。`early` 表示在侧边栏挂载后 10 秒内完成的稳定搜索，它仅作为功能发现程度的代理指标，而非用户困惑的证明。 |
| `ia.pin.*` | 请求来源以及已确认的置顶/取消置顶或写入失败。在写入请求进行期间重复点击不会产生额外的结果记录。写入已被确认后的刷新失败不视为置顶失败。 |
| `ia.pin_count.*`, `ia.profile_pin_count.*` | 侧边栏加载成功时的快照分桶计数：`zero`、`one`、`two`、`three`、`overflow`（4 个及以上）。前者统计完整加载的侧边栏响应；后者仅统计所在机器上已授权的当前活跃 Agent。置顶行会突破近期时间范围限制进行回填，并跨分片按机器/Agent/谱系去重。已隐藏/已归档的聊天会被排除。部分失败会抑制总计上报；失败的 Agent 绝不会被记为零值样本。不会传输任何 Agent 名称。 |
| `ia.new_session.*` | 侧边栏/命令/Agent 行入口点；选择器打开、在未聚焦任何已存储聊天时打开、选择 Agent/默认项，或显式关闭。命令入口包含快捷键和命令派发；现有的 `session.new` 计数器用于区分快捷键/命令面板来源。 |
| `ia.gateway.*` | 弹窗打开状态、系统/日志点击、重连请求，以及针对已知离线机器的 Agent 设置点击。 |
| `ia.splash.*` | 重命名引导页（“Hermes got a new look”，前缀 `rename_`）：向改版前使用过 Hermes 的用户自动展示、从通知托盘重新打开，以及关闭方式：`nav`（点击导航栏或聊天侧边栏中的任意位置）、`button` 或 `escape`。首次启动引导页（“Welcome to Hermes Agent”，前缀 `first_time_`）：向新安装用户自动展示、从托盘重新打开，以及关闭方式：`closed_nav`、`closed_close`（其 × 按钮或自身的关闭按钮）、`closed_escape` 或 `closed_signup`（其注册按钮）。 |
| `ia.splash_row.*` | 单次展示中引导页每一行的首次悬停、聚焦或点击：重命名引导页的 `rename_chats`、`rename_agents`、`rename_library`、`rename_routines`、`rename_machines`、`rename_notifications`；首次启动引导页的 `first_time_chats`、`first_time_routines`、`first_time_agents`、`first_time_connections`、`first_time_library`、`first_time_theme`（“Make it yours”）。卡片打开时没有任何行处于高亮状态；某一行在首次被悬停、聚焦或点击时计数一次。 |
| `ia.starter_chip.*` | 新用户发送了输入框下方的四个入门灵感提示之一，按其代码（`morning_briefing`、`research_options`、`summarize_document`、`clean_inbox`）记录；绝不记录具体文本内容。 |
| `ia.starter_chips.*` | 入门灵感提示在两个包含已完成任务的聊天后自动消失（`hidden_auto`）、被用户手动隐藏（`hidden_user`），或通过“Show ideas”重新显示（`shown_again`）。 |
| `ia.sign_up.*` | 从以下位置发起注册：首次启动引导页（`splash`）、通知托盘（`tray`）、在注册前暂存的消息或输入框链接（`chat`）、聊天侧边栏的“Create an Account”卡片（`sidebar`），或者注册未能成功登录访客后返回到的页面（`recovery`）。仅在需要注册且已通过用户同意门控的情况下记录。 |
| `ia.theme_pick.*` | 在“Make it yours”和 Settings › Appearance 中选择颜色模式或背景，或在命令面板中选择颜色模式项：`mode_auto` / `mode_light` / `mode_dark`；背景选项 `art_default`（重新开启默认轮播背景）、`art_custom`（选择内置插画）或 `art_none`（无背景）；或八种配色之一：`color_blue`、`color_violet`、`color_pink`、`color_red`、`color_orange`、`color_yellow`、`color_green`、`color_cyan`。重新选择当前屏幕已处于的模式不会触发任何事件。 |
| `ia.interface_mode.*` | 从设置、布局选择器、命令面板或快捷键/键位绑定显式切换为简洁模式（`simple`）或高级模式（`advanced`）。仅在发生实际模式变更时计数；启动时的状态恢复和由 Agent 应用的布局不计为用户选择。 |
| `ia.messaging_filter.*` | 聊天侧边栏的消息来源筛选器与平台图标提示框（HADESK-611）：通过 **Source → Hide messaging chats** 复选框或 **Reset to defaults** 触发的显式 `hidden` / `shown` 状态切换（仅当值实际发生变化时记录；状态恢复或重新渲染时不记录），以及在悬停或键盘聚焦实际打开平台图标提示框时记录的 `tooltip_shown`（仅指针移动时不记录）。 |
| `ia.check_in.*` | 在两个包含已完成任务的聊天之后，在新用户的聊天中出现的回访卡片（“How's Hermes going so far?”）：回答 `going_well` 或 `could_be_better`、被关闭（`dismissed`）、从通知托盘重新打开（`reopened`），或采纳的建议（`try_video`、`try_weekly`、`open_tour`）。仅记录预设封闭代码；不会询问或发送任何自由文本。 |
| `ia.developer_view.*` | 当聊天回复中包含长代码块时提供的开发者视图提示：`offered`（已展示）、`previewed`（其预览行被悬停或聚焦）、`accepted`（已开启）或 `declined`（暂不）。 |
| `ia.alias_search.*` | 在命令面板中输入的查询恰好是旧版经典词汇之一（`sessions`、`profiles`、`artifacts`、`cron`（包含“cron jobs”）、`gateways`），每次打开命令面板最多记录一次。该代码仅标识对应词汇所属类别；绝不记录查询文本本身。 |
| `ia.sign_in.*` | 免费版的登录对话框：`shown`（由后端定时推送或“Sign in”按钮打开）、尝试发起方式（`from_offer`、`from_button`；失败后的重试不计为新的发起）、`completed`，或失败时的预设原因代码（`failed_busy`、`failed_error`、`failed_timed_out`、`failed_unavailable`、`failed_unreachable`）。绝不记录账号、地址、设备代码或错误文本。账号本身的登录方式在账户页面选择，绝不会传回应用程序。 |
| `ia.first_result.*` | 新用户的首次成果指标：`instance_ready`（在用户的任何任务完成之前已连接且引导设置界面已关闭；每次页面加载记录一次）、`message`（在任何任务完成之前发送的第一条消息；每次页面加载记录一次）、`task_finished`（用户的任务首次完成所在的聊天）、`proactive`（在原本为空的收件箱中首次出现的已完成例行任务运行结果，由触发收件箱提醒的窗口计数）。“首次”状态直接读取应用已有状态；若在明确关闭数据采集期间已经历过“首次”，则该次机会已消耗，后续重新开启采集时不会补计。 |
| `ia.sticking.*` | `first_routine`：在列表为空时于 Routines 面板创建的例行任务，按保存开始时的授权状态和所属 Agent 计数。`first_skill`：通过 `skill_manage` 调用创建技能，且此时由 Agent 创建的技能（来源 `agent`）总数不超过其本次创建的数量时计数（仅计数，因列表会显示技能声明的名称）；仅统计当前聚焦 Agent 的实时流，仅在采集开启时读取技能列表，且不含来源字段的旧版后端不计数。绝不记录任何例行任务或技能的名称或内容。 |
| `ia.update.*` | 桌面端更新：通知弹窗的 `offered`（新的展示，而非对已展示弹窗的重复检查）和 `opened`（点击“See what's new”；弹窗的 ✕ 按钮已归入 `notice_dismissed` 摩擦事件），随后记录每台机器的应用更新 `started` 及其结束状态（`finished`，包括更新程序关闭窗口后的重启交接，若重启交接被拒绝则记为 `failed`；`manual`，留待用户手动执行命令或重装；`failed`）。Web 应用标签页检测到新版本构建：`web_offered`、`web_refresh`（点击 Refresh now）、`web_later`。 |
`via=state` 用于将观测结果和异步结果与用户点击区分开来；这些观测不会计入愤怒点击（rage-click）检测。报告依然保持按天分桶计数，而不是事件时间线或精确的点击总数。不支持将特定导航与特定快捷键进行配对。请使用版本匹配的客户端与 Gateway 发行版。如果旧版 Gateway 拒绝了 `via=state`，客户端会在不附带 IA 计数器的情况下重试一次每日报告，以保留现有指标；该兼容路径不会重试网络错误。若用户授权（consent）或作用域（scope）发生变化，则会取消此次重试。其他未知代码仍会归一化为 `other`。

置顶（Pin）分桶是对已确认列表响应的观测，独立于搜索、折叠状态和乐观置顶写入（optimistic pin writes）。它们并非对离线机器的全集群普查。一个 Agent 在一天内可能落入多个分桶；计算每日分布时，请使用去重后的 Agent 出现次数（或观测到的最高分桶），而不是刷新次数。没有置顶标记的旧记录不会被计为已确认的零。Agent 仅在处于活跃状态且已获得授权时才会上报自己的计数；采集机制不会代表非活跃 Agent 自动加入。

暂缓实现项：重连成功/持续时间（当前处理程序可能会在未建立连接的情况下完成解析）、首条消息延迟、空白会话放弃及随后的 Agent 切换（需要草稿/磁贴生命周期关联），以及“死胡同（dead end）”分类（只阅读页面而不点击未必代表失败）。不会为了估算这些指标而增加跨 Agent 追踪。不保证对现有页面内每个分区操作的覆盖率；侧边栏（rail）和设置齿轮计数衡量的是导航行为，而非目标页面上的每一个控件。

会话在关闭时进行汇总（结束、重置或进程退出）；委派的子会话不会单独计数。里程碑状态会锁存在本地数据库中，因此无论有多少个进程触发到它，每个里程碑在每次安装中都只会触发一次。

#### 按模型划分的质量、摩擦与上下文压力

提供商（provider）和模型（model）遵循模型路由规则：Hermes 自带的提供商（内置提供商、代码树内 `plugins/model-providers/` 中的配置，或公开的 models.dev ID）及其模型 ID 会保留原值；自定义端点、安装在 `$HERMES_HOME/plugins/model-providers/` 下或通过 pip 安装的提供商插件（包括其名称和别名）、`custom` 的本地服务器别名（`ollama`、`local`、`vllm`、`llamacpp`、`llama-cpp`、`llama.cpp`）以及回环（loopback）服务器都会被记录为 `custom`。若某个自带提供商的端点是回环服务器（例如使用任意别名的 `lmstudio`），它会保留自己的提供商名称，但其模型会记录为 `custom`。如果某个模型的提供商未知，或其 ID 是 URL、文件路径、网络地址（`host:port`、IP 地址、`localhost`）或 AWS ARN（其中包含账号 ID），则模型记录为 `custom`。在 Azure 提供商上，模型 ID 是由其所有者自定义的部署名称，因此仅当它属于公开模型 ID（位于 Hermes 的模型目录或本地 models.dev 缓存中，例如 `gpt-4o`）时才会放行；像 `acme-legal-prod` 这样的名称会记录为 `custom`。本地订阅器（subscriber）会对每条标记（mark）的 provider/model 字段重新执行这些规则，并丢弃会被规则改写的记录行。

| 指标 | 维度 | 解答的问题 |
| --- | --- | --- |
| `hermes.model_tool_quality.count` | provider、model、call role、issue（`none`、`invalid_json`、`unknown_tool`、`schema_mismatch`、`empty_arguments`、`repaired`） | 哪些模型会输出损坏的工具调用，以及 Hermes 需要修复它们的频率。每次发出的调用计数一次（正常调用计为 `none`），因此该值可用作比率分母。`empty_arguments` 仅针对包含必填参数的工具计数；`repaired` 表示 Hermes 修复了工具名称或参数 JSON 并执行了该调用。 |
| `hermes.model_friction.count` | provider、model、signal（`retry`、`undo`、`interrupt`、`quick_abandon`、`switch_away`） | 用户在使用哪些模型时会频繁遇到阻力。归因于生成该轮次（turn）的模型：在执行 `/retry` 和 `/undo` 时记录、用户在交互轮次中手动中断、会话在失败轮次后 60 秒内结束，以及通过 `/model` 切换到其他模型。 |
| `hermes.context_peak.count` | provider、model、peak fill bucket、window bucket（`lt_32k` … `gte_1m`）、limit hit（`yes`/`no`） | 会话有多接近各模型的上下文窗口，以及它们溢出的频率。每个已关闭的对话记录一行：压缩轮换（compression rotation）交接的各个会话 ID 会以其占用最满的片段上报一次；`limit_hit` 表示主调用因过大而被拒绝（上下文溢出或 HTTP 413），Hermes 会通过强制压缩来响应这类拒绝。 |

#### 工具搜索（Tool Search）与连接器

在包架构（package schema）v4 中新增。任何维度中都不会出现连接器 slug、工具名称或查询文本。

| 指标 | 维度 | 解答的问题 |
| --- | --- | --- |
| `hermes.tool_search.count` | scope（`local`、`connector`、`both`：搜索读取了哪些目录）、hits bucket（`0` … `gte_11`，返回的去重工具数）、outcome（`hits`、`no_hits`、`connector_unavailable`、`error`） | `tool_search` 是否找到了工具，以及托管连接器分支失败的频率。每次 `tool_search` 调用记录一行。 |
| `hermes.tool_batch.count` | provider、model、size bucket（逻辑调用数；每个 `tool_call` 条目计一次）、connector share（`none`、`some`、`all`） | 模型在单次回复中打包了多少次调用，以及其中连接器工作占多少。每次调用工具的模型回复记录一行。 |
| `hermes.connector_chain.count` | searches-before bucket（自上次连接器执行以来的 `tool_search` 调用次数）、described first（`yes`/`no`：该工具是否在对话中更早的 `tool_describe` 中被提及）、outcome（工具结果） | 模型在执行连接器工具前是否会先进行搜索和描述，以及跳过这一步是否会导致更多失败。每次执行的连接器条目记录一行。 |

#### 预备压缩（Prepared compaction）

在包架构（package schema）v4 中新增。用于解答开启 `compression.prepare_ahead`（见快照中的 `compression_prepare_ahead`）的安装实例是否获得了可用的摘要，还是为未被使用的轮次付出了代价、陷入等待，或遇到了拼接压缩（spliced compaction）失败。任何维度中都不会出现对话记录文本、窗口索引、摘要或未命中（miss）文本：自由文本形式的拼接未命中原因会被归约为封闭代码。
| 指标 | 维度 | 回答的问题 |
| --- | --- | --- |
| `hermes.prepared_compaction.count` | 事件（`pass_started`、`pass_completed`、`pass_failed`、`pass_cancelled`、`used`、`discarded`、`saved`、`compaction_failed`、`auto_disabled`、`skipped_busy`、`internal_error`）、来源（`tool_batch`、`turn_end`：启动该预处理轮次的钩子；对于已关闭对话所保存摘要的压缩侧事件为 `restored`；其他压缩侧事件为 `none`）、原因（`none`、`fresh_required`、`provider_context`、`other_session`、`head_moved`、`transcript_shorter`、`shape_changed`、`rewound`、`text_changed`、`running_not_fit`、`wait_timeout`、`host_cancelled`、`pass_failed_while_waiting`、`would_grow`、`superseded`、`user_reset`、`chat_closed`、`session_boundary`（旧版：拆分为 `user_reset` 和 `chat_closed` 之前发出的值）、`agent_released`、`compaction_aborted`、`aux_fallback_main`）、失败类别（沿用 `hermes.compression.count` 的词汇表；除非事件为失败，否则为 `none`）、等待分桶（`none`、`lt_1s`、`1s_to_5s`、`5s_to_30s`、`30s_to_120s`、`gte_120s`：压缩过程等待运行中预处理轮次的时长） | 预准备的压缩轮次是否带来收益；若没有，原因是什么。预处理侧（来自后台线程）：`pass_started`、`pass_completed`（摘要已发布）、`pass_failed`（摘要生成器未返回内容；其失败类别与内联尝试时记录的类别一致，优先记录终止性摘要失败）、`pass_cancelled`（该轮次检测到取消事件；原因由取消方设为 `superseded`、`session_boundary`、`agent_released`、`wait_timeout` 或 `host_cancelled`）、`skipped_busy`（进程级最多两个并发轮次的上限拒绝了该轮次；按每个被拒绝的窗口计数一次，而非按每个工具批次计数）以及 `internal_error`（失败类别为 `exception`）。压缩侧：`used`（摘要已拼接到压缩后的对话记录中，在拼接发生时计数；当预处理轮次从摘要模型回退到主模型时，原因为 `aux_fallback_main`）、`discarded`（压缩过程未使用的已完成或运行中摘要，附带未命中拼接的原因码及等待情况；/new 或 /reset 丢弃摘要时记录为 `user_reset`，对话关闭时仅存在运行中轮次记录为 `chat_closed`，释放 Agent（缓存逐出、回退、关闭，或一次性任务/托管工作节点回合结束）记录为 `agent_released`，压缩过程已取用但在拼接前中止或空转的摘要记录为 `compaction_aborted`；若摘要体积不小于其拟替换的消息，则记录为 `would_grow`，且该次压缩会以内联方式对新窗口重新生成摘要）、`saved`（对话关闭时存在已完成的摘要，保存在会话行中供下一个 Agent 使用：会话结束或重新绑定时原因为 `chat_closed`，释放 Agent 时原因为 `agent_released`；该摘要后续会以 `restored` 来源计入 `used` 或 `discarded`，因此 `saved` 并不代表浪费）、`compaction_failed`（拼接了预准备摘要但未能提交的压缩过程，附带其尝试类别）以及 `auto_disabled`（首次需要记忆提供方上下文的压缩过程为该 Agent 关闭了预处理轮次）。单次轮次可能在两侧同时计数，因此切勿将两侧数值直接相加：对于未能适配或在边界处被丢弃的运行中轮次，会同时产生 `discarded` + `pass_cancelled`（若边界唤醒了正在等待的压缩过程，则仅从边界侧记录一次 `discarded`）。 |

<!-- ---- v5 harness ---- -->

#### Agent 运行框架准确性

这些指标用于调优 Agent 循环本身。Hermes 自身的后台审查和策展（curator）循环绝不计入；委派的子 Agent 则会计入（它们的工具调用、循环与回复同样属于模型行为）。命令文本、文件路径、工具参数和回复文本绝不会传出——仅包含下方列出的封闭值。
| 指标                             | 维度                                                                                                                                                                                                                                                                                                                                                      | 回答的问题                                                                                                                                                                                                                                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hermes.file_edit.count`         | 工具（`patch`、`write_file`）、模式（`replace`、`v4a`、`whole_file`）、结果（`applied`、`already_applied`、`no_match`、`ambiguous`、`failed`）、匹配策略（patch 工具的模糊匹配链：`exact`、`line_trimmed`、`whitespace_normalized`、`indentation_flexible`、`escape_normalized`、`trimmed_boundary`、`unicode_normalized`、`whitespace_collapsed`、`block_anchor`、`context_aware`；未匹配任何内容时为 `none`） | 哪些模糊匹配策略真正发挥了作用，以及编辑操作未命中或存在歧义的频率。每次编辑工具调用记录一行；包含多个代码块（hunk）的 V4A 补丁会报告其中任一代码块所需的最宽松策略。                                                                                                                                |
| `hermes.loop_guard.count`        | 提供商、模型、信号（`repeated_tool_call`、`loop_detected`、`iteration_cap`）、检测器（`exact_failure`、`idempotent_no_progress`、`same_tool_failure`、`identical_call_streak`、`identical_cycle`、`web_search_cap`、`subagent_cap`、`iteration_budget`）                                                                                                     | 按模型统计各类死循环防护机制的触发频率。`repeated_tool_call` 表示触发了警告但调用仍继续执行，`loop_detected` 表示被拦截或中止，`iteration_cap` 表示该轮次已耗尽迭代预算。每个轮次中，每种信号与检测器的组合最多记录一次。                                                                        |
| `hermes.tool_recovery.count`     | 提供商、模型、工具（内置名称，否则为 `mcp` / `plugin`）、后续工具（`same`、`different`、`none`）、后续结果（`success`、`error`、`no_tool_call`、`gave_up`）                                                                                                                                                                                               | 模型在工具调用失败后是否能够恢复。每次失败调用记录一行，并依据模型在下一轮的行为来判定结果：优先看其对同一工具的下一次调用，否则看其首次工具调用；若模型改用纯文本回复则为 `no_tool_call`，若该轮次在模型未回复的情况下结束（如被中止、预算耗尽、被中断或出错）则为 `gave_up`。                    |
| `hermes.terminal.outcome.count`  | 后端（各类终端后端）、命令类别（`git`、`package_manager`、`build`、`test_runner`、`python`、`node`、`shell_builtin`、`shell`、`file_ops`、`network`、`container`、`other`）、结果（`ok`、`nonzero`、`timeout`、`killed`）                                                                                                                                    | 按后端统计哪些类型的命令更容易失败或超时。命令类别根据（环境变量赋值和 `sudo` 类包装器之后的）首个程序词对照固定映射表确定。每个执行到退出状态的前台命令记录一行；`timeout` / `killed` 来自 Hermes 自身的超时截止和中断标志，因此命令自身返回的 `exit 124` 仍计为 `nonzero`。`hermes.execution_backend.count` 按后端是否成功提供服务来统计同一批调用——二者是正交维度，并非对结果的重复计数。 |
| `hermes.model_reply_issue.count` | 提供商、模型、问题类型（`none`、`empty`、`reasoning_only`、`refusal`、`truncated_length`）                                                                                                                                                                                                                                                                | 哪些模型会返回不可用的回复。每次主模型响应记录一行（可用回复记为 `none`，作为计算异常率的分母）。`refusal` 和 `truncated_length` 仅来自结构化的结束原因（`content_filter`、`length`）；`empty` 指响应本身有效但不包含任何可见文本、工具调用或推理内容。                                              |

<!-- ---- end v5 harness ---- -->

<!-- ---- v5 efficiency ---- -->

#### 效率：轮次开销、资源浪费、工具开销与提示词缓存失效

提供商和模型遵循上文的模型路由规则。“用户轮次”（user turn）是指从一条用户消息开始到其最终回复为止的完整过程；由 Hermes 自主触发的工作（后台记忆/技能回顾、策展器 curator、委派子智能体自身的轮次）不属于用户轮次。`cache_break` 和 `tool_output_truncation` 用于描述模型和工具的行为，因此委派子智能体会计入这两项指标；但后台回顾与策展器绝不会计入。
| 指标 | 维度 | 所解答的问题 |
| --- | --- | --- |
| `hermes.task_cost.count` | provider、model、token 分桶（`lt_2k` … `gte_1m`、`unknown`）、工具调用次数分桶、API 调用次数分桶（`0` … `51_to_100`、`gte_101`）、outcome（`completed`、`interrupted`、`failed`） | 按模型统计单次用户交互轮次的开销。Token 数为该轮次所有主调用的提示词（含缓存读取/写入）与补全 token 之和；若提供商未上报用量，则记为 `unknown`。用户每看到一个交互轮次结束记录一行（会话关闭时的中止不算作一个轮次）。 |
| `hermes.wasted_tokens.count` | provider、model、reason（`interrupt`、`retry`、`undo`）、token 分桶 | 用户浪费了多少 token。每次因中断、`/retry` 或 `/undo` 丢弃的轮次记录一行（`/undo N` 计为 N 个轮次），归因于生成该轮次的模型；先被中断随后又被撤销的轮次仅计数一次。若当前进程从未见过该轮次（例如进程重启或来自远程主机），则记为 `unknown`。 |
| `hermes.tool_output_truncation.count` | tool（内置工具名称，否则为 `mcp` / `plugin`）、truncated（`yes`/`no`）、原始大小分桶（字符数：`lt_1k` … `gte_500k`） | 哪些工具产生了过长而无法内联保留的输出。每个工具结果记录一行；当工具自行截断其输出（终端、`execute_code` 以及 MCP 的首尾截断；此时大小统计为截断前的原始大小），或因超出单次结果上限或单轮预算而溢出写入磁盘时，记为 `yes`。 |
| `hermes.tool_overhead.count` | 已启用工具数量分桶、工具 schema token 分桶（`0`、`lt_2k` … `gte_40k`）、执行入口 | 携带工具定义所产生的开销。每个已结束的交互式会话记录一行：记录其启用的工具，以及 Hermes 对这些工具定义在每次请求中所增加 token 数的自身估算值。 |
| `hermes.tool_enabled_unused.count` | toolset（Hermes 内置的工具集；MCP 服务器、插件与用户工具集记为 `custom`）、used（`yes`/`no`） | 哪些默认工具集占用了开销却从未被使用。每个已结束的交互式会话中，每个已启用的工具集记录一行（范围限定为 Hermes 内置的工具集）。 |
| `hermes.cache_break.count` | provider、model、cause（`compression`、`model_switch`、`toolset_change`、`system_prompt_rebuild`、`provider_reported_miss`、`cache_expired`）、prefix_diverged_at（`none`、`tools`、`system`、`user`、`assistant`、`tool`、`model`、`other`、`truncated`、`unknown`、`not_measured`） | Hermes 丢弃已预热提示词缓存的频率及原因。`compression` 属于预期行为；`model_switch`、`toolset_change`（会话中途工具数组发生变化）与 `system_prompt_rebuild`（继续进行的会话重建了系统提示词，而非重放已存储的字节）属于 Hermes 已知的原因；`provider_reported_miss` 指在同一模型上发生过缓存命中读取之后，紧接着出现一次缓存读取 token 为零的主调用且无任何 Hermes 已知原因；`cache_expired` 与之相同，但发生在至少五分钟空闲之后。已知原因不会再重复计为一次 miss。`prefix_diverged_at` 说明冷读取是否由 Hermes 引起（适用于 `provider_reported_miss` 与 `cache_expired`；在 Hermes 已知并声明的原因中记为 `not_measured`）：其值为提示词中首个与前一次已应答请求不同的部分类别（工具数组、系统提示词或按角色区分的消息），若请求变短则为 `truncated`，若 Hermes 完整重发了前一次的全部提示词（即由提供商丢弃了缓存）则为 `none`，若无前一次请求可供比对则为 `unknown`。Hermes 仅比对各部分的 16 字节摘要；不会发送任何提示词文本、角色序列或位置信息。 |

<!-- ---- end v5 efficiency ---- -->

<!-- ---- v5 engagement ---- -->

#### 用户参与度与隐式模型满意度
| 指标                                  | 维度                                                                                                                                                                                                     | 回答的问题                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hermes.engagement.surface_day.count` | 交互面（`cli`、`tui`、`desktop`、`gateway`、`acp`）、活跃分钟数分桶（`0`、`lt_5m`、`5m_to_30m`、`30m_to_2h`、`2h_to_6h`、`gte_6h`）                                                                     | 每个交互面每天的实际使用时长。每个已结束 UTC 日中每个使用过的交互面对应一行。                                                                                                                                                                                                                                                                                                                                                        |
| `hermes.engagement.day.count`         | 活跃分钟数分桶、使用过的交互面数量（`0`–`3`、`gte_4`）、主提供商、主模型、活跃智能体数量分桶、Gateway 峰值并发聊天数分桶（`0`、`1`、`2`、`3_to_5`、`6_to_10`、`gte_11`）                              | 每周活跃天数、多交互面使用情况、按模型划分的次日/次周留存，以及某个安装实例是否曾同时运行多个聊天。人员在某个已结束 UTC 日使用过 Hermes 时对应一行。在仅其他智能体活跃的日期，根（默认）智能体也会写入一条主机行：`surfaces_used_count` 为 `0`，活跃分钟数为 `0`，携带活跃智能体数量；统计活跃天数时需排除 `surfaces_used_count=0` 的行。 |
| `hermes.model_switch_after.count`     | 提供商、模型（被切换离开的模型）、切换前轮次分桶（`1`、`2_to_3`、`4_to_10`、`11_to_30`、`gte_31`）                                                                                                      | 用户在通过 `/model` 切换离开前在某个模型上停留了多长时间。统计对话中在旧模型上发送的用户轮次（包含压缩分段；失败后故障转移到备用模型的轮次仍计入最初发送的目标模型；后台复盘分叉不计为轮次）；在当前模型尚无任何轮次前就进行切换的情况不予计数。                                                                                                                                           |

活跃时间按 UTC 日在本地累加：即连续交互之间间隔的总和（交互指在交互式交互面或 Gateway 消息上开始或结束的用户轮次；无人值守的 cron 运行——由 `hermes.cron.run` 计数——以及委派子任务、后台复盘、整理器、批处理和 API 服务器 / Python 嵌入均不计入），每次间隔上限为 5 分钟。当天的记录会在该日结束后的下一个日期发生首次交互时，在一个数据库事务中统一落盘，因此无论有多少个进程感知到跨日切换，每个智能体每天都只会上报一次；记录日期归属于其所描述的那一天。主模型是指当天服务了最多此类用户轮次的模型（当没有此类轮次时为 `none`），并按模型路由规则命名。每周活跃天数和按模型划分的留存率由服务端根据这些按日记录和现有的 `install_id` 推导得出：Hermes 本地不会为此保留周时间窗口，也不会保留 `install_id` 之外的标识符。

`active_profile_count_bucket` 统计该 UTC 日内主机上发生过用户发起轮次（即上述交互）的不重复智能体数量。每个智能体都会将其轮次汇总到根（默认）智能体数据库中维护的单一主机累加器中，形式为各智能体主目录的不透明本地哈希，且永不离开本地，因此无论由哪个进程或复用运行时提供服务，每个智能体都只会被计数一次。仅根智能体的日记录会携带该计数值（即使根智能体自身处于空闲状态，它也会上报一行记录，其活跃分钟数和交互面数为 `0`）；其他所有智能体的记录中该值均为 `0`。当根智能体关闭采集时，不会向其数据库写入任何内容，也不会上报该计数值。

`gateway_peak_busy_chats_bucket` 表示在该 UTC 日内，服务于该智能体的 Gateway 进程所观测到的、同一时刻正在运行轮次的最大不重复聊天（会话键）数量。Gateway 会在内存中按所属智能体（即其作用域认领了该轮次的智能体，或启动时自动恢复聊天的会话所属智能体；而非启动智能体）维护正在运行的集合以及当日最大值，并在每次交互时将该最大值汇总到智能体的日状态中；在午夜之后才结束的日期仍会读取其自身的最大值；不会存储或发送任何聊天 ID 或会话键。未由 Gateway 服务的智能体该字段值为 `0`；在该字段存在之前记录的行则会省略该字段。
<!-- ---- end v5 engagement ---- -->

<!-- ---- v5 signals ---- -->

#### 新手引导与功能信号
| 指标 | 维度 | 回答的问题 |
| --- | --- | --- |
| `hermes.tool_unavailable.count` | 提供商、模型、工具名称（仅限随附的内置工具） | 哪些工具集应当默认开启：模型调用了 Hermes 随附但当前会话未启用的工具。其他任何未知名称（插件、MCP 或模型幻觉产生的名称）仅记录为 `model_tool_quality` 的 `unknown_tool` 问题。会话已启用但延迟加载在 `tool_search` 之后（可通过 `tool_call` 访问）的内置工具不属于不可用。后台审查、委派的子任务以及定时任务（cron jobs）的工具集是被有意收窄的，因此不计入此指标。 |
| `hermes.provider_setup.count` | 提供商（目录名称；自定义端点记为 `custom`）、界面（`cli_setup`、`cli_model`、`tui`、`desktop`、`dashboard`）、事件（`started`、`completed`、`failed`、`abandoned`）、失败类别（`auth`、`network`、`no_models`、`other`；未失败时为 `none`；不再记录 `cancelled`，取消操作记为 `abandoned`） | 连接提供商的流程在何处中断。选定提供商后即计数一次 `started`；流程的结束状态由运行该流程的界面记录。用户主动离开的流程记为 `abandoned`，绝不记为 `failed`：包括在 CLI 选择器中按下 Esc 或 Ctrl-C、在 Desktop 或控制台登录界面点击 Cancel/Back、在提供商页面拒绝授权，以及任一提供商的登录验证码超时未用。在 CLI 中按 Back（左方向键）会保持流程处于开启状态，因此再次选择同一提供商将继续该流程（仍只算一次 `started`），而选择其他提供商或退出该命令则以 `abandoned` 结束当前流程。未完成的流程会留下一个本地标记，代理在下一次启动配置或启动 Hermes 时会将其上报为 `abandoned`（前提是对应进程已退出，或已挂起超过一小时）。Desktop 或控制台登录在轮询中途失败时，会保留导致终止的错误类别（连接断开为 `network`，拒绝授权为 `auth`），而非笼统地记为 `other`。通过表单（TUI/Desktop/控制台）保存新增或修改的提供商 API 密钥，以及新添加自定义端点时，开始和完成会在同一动作内完成；清空密钥、重复保存相同密钥、编辑现有端点、生态令牌（`GITHUB_TOKEN`、`GH_TOKEN`、`HF_TOKEN`），以及工具设置面板同样会请求的密钥（例如 `GEMINI_API_KEY`、`XAI_API_KEY`、`DEEPINFRA_API_KEY`），均不会从通用密钥表单中计数（Desktop 的引导流程和模型设置会将其保存操作明确标记为提供商连接，因此这些情况会计数）。绝不上报密钥、令牌、基础 URL 或错误文本。在选择任何提供商之前就退出选择器不予计数。 |
| `hermes.feature_adoption.count` | 功能（`memory`、`skills_created`、`delegation`、`cron`、`gateway_platform`、`desktop`、`tui`、`mcp`、`plugins`、`browser`、`voice`、`kanban`、`projects`、`bot_mode`、`curator`）、安装至今的天数（`same_day`、`1d_to_7d`、`7d_to_30d`、`30d_to_90d`、`gte_90d`、`unknown`） | 各项主要功能在安装后多久首次被真正使用。每个安装实例的每项功能仅上报一次，状态锁定保存在本地数据库中，数据源自上述计数器（前台记忆写入、应用户请求而非 Hermes 后台审查创建的技能、成功的 MCP/插件/浏览器/TTS/看板工具调用、Desktop/TUI/Gateway 任务、cron 运行、手动 curator 运行；定时自动执行的 curator 轮次不计入），外加针对 Agents 视图消息和项目创建的直接首次使用上报。时长按所属代理的使用时长计算（以其首次会话为准）。 |
| `hermes.feature_disabled.count` | 类型（`toolset`、`skill`、`plugin`、`platform`、`setting`、`memory`、`curator`、`compression`）、名称、界面（`cli_tools`、`cli_config`、`cli_slash`、`tui`、`desktop`、`dashboard`）、事件（`disabled`、`re_enabled`） | 用户关闭了哪些功能。在写入配置时直接进行差异比对：默认开启的工具集被移除、技能或插件被加入禁用列表、默认为 `true` 的设置项被设为 `false`（以及上述各项被改回启用的情况）。仅当名称属于随附或官方目录项时才公开上报具体名称——包括工具集键名、内置/目录技能、内置/目录插件（消息平台插件上报为 `platform`）、`DEFAULT_CONFIG` 键路径（绝不上报值）——否则一律记为 `custom`。卸载目录技能记为 `disabled`。仅用户操作入口会触发记录（`hermes tools` / `config` / `skills` / `plugins`、聊天斜杠命令、TUI/Desktop、控制台）；初始化配置和迁移操作不会记录，即便迁移是在上述某个入口中触发的也是如此（如 `hermes config migrate`、从控制台创建代理）。值为 `${VAR}` 模板的设置项不参与比对。差异比对与记录会在写入完成后的后台线程中执行，位于所有配置锁之外。每个 `(kind, name, event)` 组合每天最多上报一次。 |
| `hermes.config.off_default` | 设置项（随附的 `DEFAULT_CONFIG` 键路径）、来源（`custom`、`former_default`） | 哪些设置项应当保留、隐藏或移除：随每日安装快照一起上报，代理自身的 `config.yaml` 中每有一个随附设置项处于非默认值，就对应一行记录，无论它是通过何种方式修改的（CLI、`hermes config set`、手动编辑、Desktop、初始化配置）。仅上报键路径，绝不发送值；契约会拒绝任何非随附路径的 `setting`。有两种情况确实会间接体现值：对于开关类设置，路径本身就说明了状态（即非默认的那一侧）；而 `origin=former_default` 表示该值是旧版 Hermes 曾随附或预设写入的值（对于只有一个历史旧值的路径，即指该值）。这两种情况均已在用户同意文案中明确说明。随附的空配置节下由用户命名的条目（如自定义提供商、人格设定）会上报为该配置节的路径（`providers`、`personalities`）；非 Hermes 随附的键（包括 MCP 服务器）会被跳过。不予上报的内容包括：按运行时解析逻辑等价于默认值的值（例如用 `"yes"`/`1` 表示 `true`、用 `""` 表示 `null`）、`${VAR}` 模板、Hermes 自行写入的记账字段（`onboarding`、`monitoring.install_id`）以及 `telemetry` 配置节。当该值属于 Hermes 本身曾写入其中的旧值时（记录在由 `scripts/gen_former_config_defaults.py` 生成的 `hermes_cli/data/former_config_defaults.json` 中：包括 `save_config` 在停止物化默认值之前写入文件的默认值，以及 `cli-config.yaml.example` 预设的值），`origin` 记为 `former_default`，因为这类条目可能来自未曾动过的旧配置文件；其他情况一律记为 `custom`。其每日上报的安装实例数除以 `hermes.install.snapshot` 的安装实例数，即为修改过该设置项的活跃代理占比。每个 `(setting, origin)` 组合每天最多上报一次，每次最多 200 行。 |

<!-- ---- end v5 signals ---- -->

<!-- ---- iuf c1 ---- -->
#### 安装与更新失败原因

自数据包模式 v4（就地扩展；仅作增量添加，因此此前已发送的所有结构依然有效）起，
两项现有指标会说明失败原因。在此次变更之前记录的数据行会保留其原有的字段集，且仍可正常打包。
| 指标 | 新增维度 | 回答的问题 |
| --- | --- | --- |
| `hermes.extension.install.count` | 失败类别、注册表 | 解释技能（skill）、插件（plugin）和 MCP 安装失败的原因，以及具体是哪个 skills-hub 来源失败。成功时 `failure_class` 为 `none`，否则为用于表示中止此次安装的失败退出的封闭枚举名称。技能（Skills）：`ambiguous`、`auth_rejected`、`fetch_failed`、`invalid_bundle`、`invalid_name`、`not_found`、`rate_limited`、`scan_blocked`、`stale_index`。插件（Plugins）：`already_installed`、`clone_failed`、`deps_declined`、`deps_failed`、`git_missing`、`incompatible`、`invalid_source`、`manifest_invalid`、`non_interactive`、`removed_from_catalog`、`scan_blocked`。MCP 服务器（MCP servers）：`auth_required`、`bootstrap_failed`、`clone_failed`、`config_invalid`、`config_rejected`、`connect_failed`、`git_missing`、`missing_credentials`、`server_start_failed`（`bootstrap_failed`、`clone_failed` 和 `git_missing` 仍保留在模式中，但不再发出；此前仅在已移除的 MCP 目录的 git 安装流程中才会触发这些值）。所有类别也可能记录为 `exception`、`filesystem_error`、`network`、`other`、`permission`。若抛出的错误没有具名失败类别，则仅按其 Python 异常类型分类（`PermissionError` 记为 `permission`，连接和超时错误记为 `network`，其他 `OSError` 记为 `filesystem_error`，其余情况一律记为 `exception`，且丢弃其异常类型名）。仅在技能（skill）数据行中设置 `registry`：表示解析或提供该技能的 skills-hub 适配器，取值为 `browse-sh`、`clawhub`、`github`、`hermes-index`、`lobehub`、`official`、`skills-sh`、`url`、`well-known` 之一（即 `tools/skills_hub_search.py::create_source_router` 构建的适配器 ID）；当没有任何适配器响应时为 `unresolved`；内置恢复操作以及所有插件/MCP 数据行均为 `none`；其余情况为 `other`。如果某行数据的 `failure_class` 超出其所属类别的取值集合、在失败时仍为 `none` 或在成功时被设为非 `none` 值，或者在插件/MCP 数据行中指定了 `registry`，则该行数据无效。绝不包含标识符、URL、错误文本或路径；`name` 保持现有的“目录名或 `custom`”规则。 |
| `hermes.update.run` | 失败类别 | 解释 `hermes update` 失败的原因，并与失败位置（`failed_stage`）并列记录。除非结果为 `failed`、`refused` 或 `partial`，否则均为 `none`。仅从最终更新回执（update receipt）中提取：`build_failed`、`deps_failed`、`exception`、`fleet_stale`、`fleet_unverified`、`git_failed`、`interrupted`、`lock_held`、`managed_install`、`os_error`、`disk_full`、`permission_denied`、`restart_failed`、`subprocess_failed`，其余为 `other`；Desktop 打包版本的自更新上报为 `unknown`（其 RPC 仅携带阶段信息，从不携带原因）。导致本次运行终止的异常仅读取其类型名，绝不读取异常消息（`PermissionError` 记为 `permission_denied`，errno 为 ENOSPC 的 `OSError` 记为 `disk_full`）；更新后 Windows Gateway 恢复失败记为 `restart_failed`。在 apply 阶段标记之前中止运行的每一个退出点，都会在退出处本身记录一个封闭词元（token），并由本次运行读取（其中少数几个，如 `syntax_rollback`、`stash_restore_rejected`、`unexpected_branch`、`head_moved`，是在 git 移动工作树后将其还原，或留待下次启动时恢复后才触发的）：`fetch_failed`、`git_timeout`（网络 git 调用触发了更新器的超时限制）、`channel_unresolved`（也包括 config.yaml 中无效的渠道名称）、`gateway_pause_failed`（Windows：在移动 venv 前无法安全暂停各 Gateway）、`git_in_progress`（已有 merge/rebase/... 正在进行中）、`git_index_locked`、`merge_conflict`（自定义分支上存在本地提交）、`checkout_move_failed`、`branch_missing`、`parked_branch_blocked`、`detached_head`、`unexpected_branch`、`head_moved`（更新中途某个 ref 发生移动）、`target_unresolved`、`target_syntax_error`（在移动前即被拒绝）、`syntax_rollback`（已移动，但语法检查未通过并已回滚）、`commit_point_refused`（提交点无法就绪；未移动任何内容）、`downgrade_refused`（目标版本早于某个智能体 `state.db` 中已存历史记录所对应的 Gateway 运行时版本；未移动任何内容）、`venv_foreign_owner`、`local_changes_blocked`（git 无法 stash 的本地更改，或 ZIP 回退方案拒绝覆盖的脏工作树）、`stash_restore_rejected`、`not_git_checkout`、`old_version_handoff`（旧版更新器的交接未能完成）、`branch_unsupported`、`download_failed`、`zip_failed`、`disk_full`、`lock_held`、`managed_install`。现在，`aborted_before_apply` 仅用作此类退出未记录词元时的兜底值。启动语法预检会从 git 对象库读取目标版本的关键文件；当该读取超时时（无 blob 安装会按需惰性拉取每个 blob），预检会像对待不存在的文件一样跳过它们，交由移动后的语法检查决定结果，因此运行不再以 `subprocess_failed` 失败。更新锁拒绝、Git 操作拒绝和受管安装拒绝会在本次运行的回执开启之前触发；它们依然不写入回执（回执存储区归持有锁的更新所有），而是直接记录一条带有对应词元的数据行，并且仅当更新标记指定了本次运行的 Desktop 交接（作为其委托方或交接对端）时才将 `kind` 设为 `desktop`，绝不会仅因另一项更新持有该标记而如此设置。导致检出移动终止的 git 错误，仅在 git 报告索引锁已存在时才记为 `git_index_locked`；若 git 拒绝写入该锁文件（或任何文件）的权限，则记为 `permission_denied`。仅当运行尚未产生 apply 标记时才会读取词元，因此某个原因绝不会超出记录它的那次退出而继续生效。在提交之后被中断的运行，或暂存（stash）的本地更改未能重新应用的运行，其结果记为 `partial`（分别为 `interrupted` / `local_changes_parked`，后者的 `failed_stage` 为 `apply`），绝不记为 `failed`；仅存在待完成后续操作时，运行结果仍保持为 `success`（契约 C3）。由更新前解释器收尾的运行在暂存时会附带词元、退出码、停止原因的首个异常类型（或 Hermes 的两个固定短语之一）以及重启/用户操作标志（绝不包含 argv、路径或消息），因此其分类结果与在进程内完成相同运行完全一致。所有阶段标记均已通过的失败运行，现在会将 `failed_stage` 记为 `verify`（重启后验证写入了 `partial`）或 `restart`（跳过的重启导致集群仍欠缺一次重启），而不再记为 `other`；带有失败的 build 或 restart 标记的 `partial` 运行会保留该阶段，且仅当集群中存在过期（stale）或宕机（down）记录行时，其 verify 阶段数据行才会标记为失败。 |
<!-- ---- end iuf c1 ---- -->
<!-- ---- iuf c2 ---- -->

#### 全新安装

| 指标 | 维度 | 所解答的问题 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hermes.install.run` | installer（`install_sh`、`install_ps1`、`other`）、outcome（`success`、`failed`）、failed_stage（`prerequisites`、`repository`、`venv`、`python_deps`、`config`、`products`、`setup`、`gateway`、`complete`、`other`；成功时为 `none`）、failure_class（`unsupported_platform`、`download_failed`、`download_digest_mismatch`、`uv_unusable`、`git_missing`、`curl_missing`、`libstdcxx_missing`、`git_extract_failed`、`dir_not_checkout`、`git_clone_failed`、`git_fetch_failed`、`local_changes_blocked`、`git_checkout_failed`、`git_reset_failed`、`commit_not_on_branch`、`filesystem_error`、`python_install_failed`、`deps_install_failed`、`products_build_failed`、`setup_failed`、`gateway_failed`、`interrupted`、`other`；成功时为 `none`）、耗时分桶（`lt_30s` … `gte_15m`） | 全新运行 `install.sh` / `install.ps1` 成功的频率，以及在哪个阶段、因何种封闭枚举原因失败。安装程序在征询用户同意之前运行，且从不发送任何数据：一次完整运行（而非单次 `--stage` / `-Stage` 调用，因此 Desktop 引导安装程序按阶段发起的调用不会被计入）会在 `$HERMES_HOME/telemetry/shared_metrics/pending_installs/` 下留下一个很小的本地文件，仅包含这些枚举标记、一个随机 ID 以及开始/结束时间（绝不包含错误文本、路径、URL 或主机名）。后续该 Agent 中的 Hermes 启动会在当前采集处于开启状态时对其计数一次；若启动时采集处于关闭状态，或用户给出了任何选择退出（opt-out）的回答，则会直接删除这些文件而不予上报。当发送功能开启时，该行记录仅在发送同意门控能够放行其数据包的 UTC 日期才会被写入，也就是说发送同意窗口必须在当天 00:00 UTC 或之前开启：如果在安装过程中（setup 阶段）才选择加入（opt-in），窗口是在当天中途开启的，因此该回执会等待后续某天的首次启动时再记录，而不会落入 opt-in 当天的数据包（该数据包永远不会被发送）。当采集开启而发送关闭时，该行记录会在首次启动时写入并保留在本机。若回执在 7 天内未被任何启动计数，则会直接删除而不予上报，从而确保旧的安装记录绝不会被计入后续的 Hermes 版本下；无法读取的回执同样会被删除。因 Ctrl-C、SIGTERM 或关闭终端（SIGHUP）而中断的安装会记为 `interrupted`，即使该阶段的子进程捕获了该信号并以自身的错误退出码退出也是如此；而被某阶段捕获并恢复的 Ctrl-C（如 setup 中的提供商选择器）不会中止安装。因此，失败的安装只有在同一个 Agent 中后续有一次安装或 Hermes 启动在采集开启的状态下成功运行后才会被计数；之后再无成功运行的失败安装则永远不会被计数。 |

<!-- ---- end iuf c2 ---- -->

本地状态写入以下路径：

```text
$HERMES_HOME/telemetry/shared_metrics/metrics.sqlite3
$HERMES_HOME/telemetry/shared_metrics/outbox/*.json
```

数据库保存事务性的聚合状态和发件箱（outbox）数据包状态。数据包文件是符合封闭 JSON Schema 的不可变增量文档，采用原子替换方式写入为紧凑格式 JSON（可用 `jq .` 格式化输出）。一旦数据接收端（ingest）接受或拒绝某个数据包，数据库仅保留其发送状态并丢弃其正文副本；该文件即作为本地历史副本留存。每个数据包都将 Hermes 版本、操作系统家族、架构和安装方式作为有界客户端资源进行记录。Termux 会将其操作系统家族上报为 `android`（其 Python 会报告为 Linux）。无法识别的平台或安装方式值会导出为 `unknown`；绝不会包含原始平台字符串、主机名和路径。已完全打包的聚合行以及已成功导出的数据包行和文件会在本地保留 30 天。待处理的数据包行以及含有未导出增量的计数器绝不会被清理。对于已有的发件箱文件，数据包 Schema v1、v2 和 v3 保持不变。新数据包使用 v4，它在 `hermes.compression.count` 和 `hermes.memory.op.count` 中新增了 `failure_class`，同时仍然兼容它们的 v3 字段集（此外，在 v4 随稳定版发布之后，还以仅追加值的方式进行了就地扩展：`hermes.extension.install.count` / `hermes.update.run` 新增了 `failure_class`，前者还新增了 `registry`，同时仍兼容早期的 v4 字段集；`hermes.prepared_compaction.count` 以及快照中的可选字段 `compression_prepare_ahead`、`group_chat_*` 计数和 `hosting` 也是以同样方式加入的），正如 v3 兼容 `hermes.model_route.count`、`hermes.tool_call.count` 及任务计数器的 v2 字段集一样，从而确保升级前记录的计数器可以安全排出。源自仓库内注册表的词表（工具名称、平台、记忆提供商、错误类别）在 JSON Schema 中通过模式匹配进行约束；权威白名单为 `shared_metrics_contract.py`。Hermes 不再发出的值仍会作为历史遗留值被接受，以确保旧版本记录的计数器依然能够排出：已移除的内置浏览器工具（`browser_navigate`、`browser_snapshot`、`browser_click`、`browser_type`、`browser_scroll`、`browser_back`、`browser_press`、`browser_console`、`browser_get_images`、`browser_vision`）仍然是有效的工具名称，`camofox` 也仍然是有效的浏览器后端标签。Camofox 现已作为 `camofox` 目录插件发布，因此其工具会上报为 `plugin`。同样的规则也适用于已合并为单个 `browser_vault` 工具的五个 `browser_vault_*` 工具，以及现已作为 `spotify` 目录插件发布并上报为 `plugin` / `custom` 的 `spotify` 工具集及其 `spotify_*` 工具。稳定版曾发布过的任何值都永远不会从契约中移除。

每个数据包都包含一个生成为随机 UUID 的 `install_id`。尽管 Schema 中的字段名为此，但它当前的作用域是单个 `HERMES_HOME`，因此更准确地说是一个持久化的假名 Agent 标识符。它并非由硬件、账号、主机、路径或凭据数据派生而来。它在来自该 Agent 的各个数据包之间保持稳定，因此能够关联这些本地数据包。删除 `$HERMES_HOME/telemetry/shared_metrics` 会将该标识符连同所有聚合数据和数据包文件一并重置。

远程投递采用选择加入（opt-in）机制，默认处于关闭状态。在远程复用该持久化本地标识符此前需要一项涵盖用户同意、身份作用域、重置行为、保留期限和删除机制的独立产品与隐私决策——该决策目前已经确定。

> 这些决策记录在[附录 A](#appendix-a-remote-exporter-decisions-phase-2)中，且实现这些决策的导出器已随版本发布。仅开启采集仍不会传输任何内容：只有当 `telemetry.shared_metrics.send` 也为 true 时，发送器才会运行。每个传输的数据包都会原样携带稳定的 `install_id`（2026-08-27 的产品决策——相关记录及已被取代的 HMAC 假名设计见 A.2）。

安装身份的作用域限定在单个 `HERMES_HOME` 内。如需重置，请停止 Hermes 进程并删除 `$HERMES_HOME/telemetry/shared_metrics`。此操作会刻意将旧身份、聚合数据库和排队中的本地数据包一并移除；下一个获得同意的会话将创建一个新身份。禁用共享指标会停止新的采集，但不会静默删除此前已采集的本地状态。

## 冒烟测试

针对确定性本地模型服务器运行一次真实的 Hermes CLI 对话轮次：

```bash
./.venv/bin/python scripts/smoke_nemo_relay_shared_metrics.py
```

该脚本默认使用已安装的 `nemo-relay` 依赖。仅在测试本地构建的 Relay 绑定时才需要传入 `--relay-python ../nemo-relay/python`。

该冒烟测试会让本地模型在生成最终回复前发起一次真实的 `read_file` 工具调用，随后通过已安装的 Relay 绑定依次驱动技能的创建、加载、复用、修补、编辑、过期、归档、恢复与安装等状态流转。它会校验 SQLite 中的模型、提供商、任务、工具和技能计数器，对照封闭 Schema 验证所有导出的增量数据包，验证假名客户端活跃计数器，并检查提示词、响应、工具调用 ID、工具结果以及技能名称的金丝雀测试标记均未出现在数据包中。
## 附录 A：远程导出器决策（第 2 阶段）

状态：**已实现。** 本附录解答了“当前分片（Current Slices）”部分留待未来远程导出器解决的产品与隐私问题，记录了最终决策及其原因，以便在实现之外保留完整的设计依据。

数据发送默认处于关闭状态，需要同时启用 `telemetry.shared_metrics.enabled` 和 `telemetry.shared_metrics.send`。

导出器会将已写入 `$HERMES_HOME/telemetry/shared_metrics/outbox/` 目录下的包文件发送至 Hermes 遥测接收服务。该服务仅校验信封字段（`schema_version` 以及 UUID 格式的 `package_id`），并将报文主体原封不动地存储在 S3 中。

### A.1 用户同意

数据传输是独立于数据采集的**单独选择加入（opt-in）项**，由一个新的配置键控制：

```yaml
telemetry:
  shared_metrics:
    enabled: false # 本地采集
    send: false # 新增：发送至 Nous 遥测服务
```

- `send` 默认为 **false**。仅开启采集绝不会触发传输。
- `send` 依赖于 `enabled`，但并**不**隐含启用它：传输开关绝不能静默开启采集。若设置 `send: true` 而 `enabled: false`，系统会发出警告且不执行任何操作。
- 与 `enabled` 一样，`send` 归属于各个 Agent，不会被托管作用域（managed-scope）的配置覆盖。

这两个配置键对每个 Agent 只询问一次，且在所有界面中均提供相同的两个选项（“与 Nous 共享” / “不用了，谢谢”）。无论选择哪一项，都会同时设置这两个键：选择“与 Nous 共享”会写入 `enabled: true, send: true`；选择“不用了，谢谢”则将两者均设为 false。保留两个独立的键是为了让发送器拥有自己独立的开关门控。界面中不再提供“仅采集不发送”的选项，但仍可通过手动编辑配置文件来设置该模式。

| 界面                      | 提示出现的位置                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `hermes setup`            | 每个配置流程（Quick、Full、Blank Slate、Portal、`--quick`）的末尾。                                                       |
| `hermes` / `hermes --tui` | 首次启动交互式对话之前提示一次。使用 `-q`、管道输出或 JSON 输出、派生动作（spawned actions）以及由 Desktop 托管的窗格时会跳过。 |
| Hermes Desktop            | 首次运行引导完成后，显示在输入框上方的一条提示栏。它绝不会阻塞输入框或抢占焦点。                                          |
| Web 仪表盘                | 针对当前管理的 Agent，在每个页面上方显示一条横幅。                                                                        |

在终端中，“不用了，谢谢”为默认选项，因此直接按 Enter 绝不会让用户意外开启共享。在终端中按 Esc 或点击仪表盘横幅上的 ✕ 会使该问题保持未决状态，并在下次继续询问。Desktop 提示栏仅在首次运行引导完成或跳过后才会出现。在任一界面做出选择后，系统都会将这两个键以及 `offer_version` 写入该 Agent 的 `config.yaml`；已包含其中任一键的 Agent 不会再被询问。托管安装（managed install）环境绝不会弹出此提示。

只有一个例外：在修复预输入（type-ahead）问题之前，用户在 `hermes chat` 启动过程中按下的 Enter 键可能会在提示出现前就将选择保存为“不用了，谢谢”。因此，对于未记录 `offer_version` 的“不用了，谢谢”记录，各个界面会再次询问一次，并附带说明原因的提示。此后任何响应（包括按 Esc 或点击横幅上的 ✕，这两种操作会保留“不用了，谢谢”）都会彻底确定状态。此前已选择同意共享的 Agent 绝不会被再次询问。

该提示过去曾提供第三个选项，即仅采集但不发送（“仅限本地” / “保留在此计算机上”）。此前选择该选项的 Agent 会保留原设置且不会再被询问，也不会发送任何数据。对于这类 Agent，Desktop 中的开关显示为关闭状态，`hermes tools` 中的对应行显示为“仅本地采集（collecting locally）”。如果日后需要更改选择，可使用 `hermes setup telemetry`、`hermes tools`，或前往 Desktop 的“设置 › 安全 › 隐私与网络”；这些入口均提供相同的单一开/关选项。

**只有当某个数据包的完整时间周期都落在已记录的同意窗口（consent window）内时，才会将其发送。** 同意状态作为显式时间区间存储在共享指标的 SQLite 数据库（`send_consent_windows`）中：当首次检测到 `send: true` 时开启一个窗口，随后的每次检测都会向前确认延续该窗口，而当检测到 `send: false` 时则会关闭该窗口——关闭时间点取最后一次*已确认*的时刻，绝不取当前挂钟时间（wall clock）。每次进程启动时，都会由同一个协调器（reconciler）根据配置推导出这张表，因此无论是通过向导修改、手动编辑 `config.yaml`，还是在传输轮次中途撤销同意，都会走完全相同的路径，任何一种方式都不会遗漏状态转换。

任何周期早于首个窗口、落在两个窗口之间，或超出最新已确认时刻的数据包都会被排除在外——门控采用“故障安全关闭（fail-closed）”策略。因此，新生成的数据包在其周期结束后，最多只需等待一次进程启动即可满足发送条件。

门控判断的是**时间周期（period）**，而不是数据包的创建时间。同一个时间周期可能会被拆分到不同日期创建的多个数据包中：当天的首个数据包在当天写入，而同一周期的尾部数据包通常会在次日生成。如果按创建时间进行门控，就可能出现丢弃周期头部却发送了尾部的情况，从而导致上报该日数据时发生**静默漏计**。按周期门控既能确保同意仅对后续时间生效，又能保证每个上报周期的数据完整性。

本地历史记录最多可保留 30 天，而这些数据是在“不会上传任何内容”的承诺下采集的。仅向前生效地履行用户同意，最多只会放弃那 30 天我们原本就无权发送的积压数据。

### A.2 身份标识作用域 —— 稳定的 install_id 原样传输

**决策记录。** 本导出器的最初设计（以及本附录的第 1–8 版）在传输时使用的并不是原始标识符，而是基于密钥的假名：`HMAC-SHA256(key = locally-held rotating salt, message = install_id)`，其中盐值每 30 天轮换一次。在 **2026-08-27** 该功能正式发布前（当时同意用户数为零、生产环境传输为零），产品负责人确定分析需求需要一个**跨时间窗口的稳定身份标识**——用于留存率曲线和长期安装行为分析——而盐值轮换在设计上恰恰会破坏这种连续性。因此，该假名化层被完整移除，而没有在原地做弱化折衷。

目前实际传输的内容：

- 每个数据包均原样携带 `install_id`：即前文所述的持久化、Agent 作用域的随机 UUID。
- 它在本地生成（`uuid4`），不包含任何硬件、账户、用户或机器衍生信息，且仅标识一个 *Agent*，而非个人。
- 在用户删除 shared-metrics 目录之前，该标识保持稳定；删除该目录后会重新生成（见 A.4）。

以下直白说明由此带来的影响，不作粉饰：

- 来自同一个 Agent 的数据包将**无限期**互相关联，而非按时间窗口隔离。单个安装实例每日信封序列的长期可关联性现已成为刻意设计的行为，而非设计残留。
- 原先 A.3 中针对旧设计的残留关联分析（稳定的 `resource` 元组 + 跨轮换窗口的连续周期）已不再适用——因为已不存在需要跨越的窗口边界。
- 安装向导中的同意声明文案已明确说明了该身份模型；该文案与移除派生机制的改动同步更新，因此任何已发布版本中都不存在按旧文案收集的用户同意记录。

**字节级一致的重传保障依然有效。** 首次准备数据包时，所传输的 ID 会记录在该行数据的 `sent_install_id` 字段中，且后续网络报文主体始终基于该记录值重建，从而确保重试时生成完全相同的字节序列。这是契约所要求的：使用相同的 `package_id` 重新发送不同内容属于未定义行为。（在采用稳定 ID 后，该记录副本不再需要承担抵抗轮换的职责，但它仍作为审计字段保留，并作为未来身份语义发生任何变更时的低成本保险。）

### A.3 轮换机制 —— 已移除（决策记录）

盐值轮换已随假名派生机制一并删除（产品决策，2026-08-27）。保留本节以记录早期设计的做法以及同意移除它的原因：

- 轮换机制原本旨在限制长期可关联性：每个 30 天窗口对应一个身份标识，跨窗口的身份标识彼此无关。
- 已知的残留风险（完整分析见 git 历史记录）：信封中稳定且低熵的 `resource` 元组加上连续的每日周期，对于某些罕见配置而言仍可能桥接不同窗口，因此该边界只是提高了关联成本，而非绝对隔离墙。
- 导致其被取消的产品需求：跨窗口的连续性正是留存分析所需要的。一旦稳定身份成为明确需求，一个主要给正常分析带来不便、对执意关联的分析者却仅能提高些许成本的边界机制，便被认定为不合理的权衡。

存储中不再包含盐值，没有任何轮换计划，整条流水线中也不再存在任何派生标识符。

### A.4 重置行为

删除 `$HERMES_HOME/telemetry/shared_metrics` 仍会重置本地身份标识、聚合数据以及数据包文件，与前文所述完全一致。但现在有两点需要如实说明的限定条件：

- 重置会重新生成 `install_id`，因此后续数据包会传输一个**新的**身份标识。本地重置确实会带来新的远程身份标识。
- 重置**无法撤回已发送的数据**。已经传输的数据包仍会按发送时使用的标识符保留在接收服务的存储中。v1 契约中不包含回读或删除 API。

设置 `send: false` 会立即停止传输：系统在发送每个数据包之前都会重新读取同意状态，因此正在进行的发送轮次会在当前数据包发送完成后立即中止，而不会继续发完整个批次。该操作不会删除先前已传输的数据包，也不会停止本地采集。

关闭发送同时也会**关闭同意窗口**——其结束时间点取最后一次实际观测到同意的时刻，而非当前挂钟时间。周期落在前一个窗口与下一个窗口之间的数据包绝不会被传输，即使日后重新启用发送也是如此；这一机制在任意次数的开关循环、无进程运行时的手动编辑配置，以及系统时钟向任意方向跳变的情况下均成立（窗口开启时间会被钳制在存储中所有已有时间戳之上；每次调用时观测标记推进的步长受限，避免单次异常超前采样将确认边界拖向多年之后；关闭时间绝不会晚于执行关闭观测时自身的时钟时刻）。
与早先单一移动式选择加入日期的方案不同，关闭后重新开启**不会**丢弃前一个已同意窗口中尚未投递的积压数据——这些数据包仍位于各自的窗口区间内，依然符合发送条件。

由此产生的一个有意为之的升级路径结果是：在引入时间区间同意模型之前（即 `send_consent_windows` 尚不存在时）导出的数据包，其时间早于首个已记录的窗口，因此在升级后绝不会被传输。这符合“故障安全关闭”的原则——若通过重新导入旧的移动日期戳来放行这些数据包，就会把经过五轮评审证明存在缺陷的旧语义重新引入——而且这样做最多只会损失尚未投递的积压包，绝不会丢失已采集的本地数据。

### A.5 数据保留

- **本地：** 保持不变——成功导出的历史记录保留 30 天，待处理的增量数据则会保留至导出完成。发送状态**不会**延长本地保留期限：即使某个数据包始终未能发送，在满 30 天后仍会被清理。与一个故障长达一个月的安装实例丢失部分指标相比，因目标端点永久不可达而导致本地存储无限膨胀是更严重的故障。
- **远程：** 原始数据包在生产环境的 S3 中无限期保留，在预发布（staging）环境中保留 30 天。

### A.6 数据删除

v1 契约中没有提供远程删除途径，本附录也不会凭空设计一个。用户可以采取的操作如下：

| 操作                        | 效果                                                             |
| --------------------------- | ---------------------------------------------------------------- |
| `send: false`               | 不再有新的数据包离开本机                                         |
| `enabled: false`            | 停止采集；现有本地状态仍保留                                     |
| 删除 `.../shared_metrics`   | 重置本地身份标识、聚合数据与文件；后续发送将使用新的 install_id |
| 删除已发送的数据            | 无法自助操作——需要由运维人员在 S3 存储桶中处理                   |

如果将来需要承担按请求删除数据的义务，如今的检索路径非常直接：用户的 `install_id`（可从其本地存储中读取）正是其数据存储所使用的键值。构建服务端删除 API 仍属于新的产品决策，而非纯粹的实现细节。

### A.7 outbox 目录的真实含义

特此记录这一点，因为在制定第 2 阶段规划时曾对其产生过误解，险些导致删除用户数据。

该目录是**本地历史记录，而非发送队列**。`package_outbox` 是 SQLite 中的表，其中的 `exported_at` 列表示“已写入磁盘”，而非“已发送”。这些文件是不可变的，并且**仅按留存时间**进行清理。

接收契约中写到发送方在收到 `202` 响应后应从其 outbox 中删除该数据包。**本导出器不会这样做。** 若在收到确认后立即删除，就会把承诺给用户的 30 天本地历史记录变成单纯的传输队列并破坏已有状态。相反，发送状态记录在 `package_outbox` 表的新增列中；传输过程不会修改或删除这些文件。

### A.8 作用域说明

数据包主体中的 `install_id` 字段会按生成器写入的原样进行传输（由行记录中冻结的 `sent_install_id` 重新写入，其值完全相同）。其他载荷字段均不作修改，也不新增任何字段，接收服务会将整个报文主体视为不透明数据。因此，载荷模式（schema）的演进仍如以往一样由发送端负责。
