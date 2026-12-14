---
title: "Gateway 监控"
description: "健康状态导出、结构化诊断、集群查询以及如何扩展监控平面"
---

# Gateway 监控

为 Hermes Gateway 守护进程提供服务健康监控与结构化运维诊断，并通过 OTLP/HTTP 导出到由运维人员配置的端点（OpenTelemetry Collector、DataDog 或任意 OTLP 接收器）。

该监控平面在设计上完全不包含业务内容（content-free）。它仅导出 Gateway 和 Cron 的生命周期状态、平台连接器健康状态，以及不含具体内容的警告/错误诊断信息。它绝不会导出提示词、消息、工具参数或结果、任务名称、目标地址、调度计划、原始错误、会话历史、用量分析、审计日志或详细的执行追踪。运行/模型/工具的轨迹捕获属于另一个独立平面，由 Hermes 原生的 NeMo Relay SDK 集成以及显式配置的 Relay 订阅端或导出器负责。

## 导出内容

| 信号 | OTLP 路由 | 内容 |
| --- | --- | --- |
| Gateway 仪表盘指标 | `/v1/metrics` | `hermes.gateway.up/state/busy/drainable/active_agents/background_work/background_delegations/restart_requested`、`hermes.platform.up/degraded`，附带有界的 `error_code` 属性 |
| 健康状态/生命周期事件 | `/v1/traces` | `gateway.lifecycle` 状态转换（`starting -> running -> draining -> stopped`、`startup_failed`、退出）、`gateway.health_snapshot`、平台状态变更 |
| 诊断信息 | `/v1/logs` | 警告/错误级别的 Gateway 事件，包含固定正文以及有界的子系统、严重级别、错误类别和错误代码属性；绝不导出渲染后的日志消息 |
| Gateway 内存指标 | `/v1/metrics` | `hermes.gateway.previous_exit` = 1，其中 `hermes.previous_exit` 取值为 `none`、`unclean`、`suspected_oom`、`oom_kill_host`、`watchdog`、`watchdog_memory_starved`、`oom_kill_cgroup`、`unknown`（记录上一轮 Gateway 生命周期如何终止的最强证据；每次启动一条时间序列）；`hermes.gateway.memory_pressure` = 1，其中 `hermes.memory_pressure` 取值为 `ok`、`elevated`、`critical`、`unknown`（来自 30 秒心跳的实时宿主机内存压力） |
| Cron 调度器指标 | `/v1/metrics` | 定时器心跳和距上次成功的时间（不可用时省略）、来自调度器过期窗口分支的单调追赶（catch-up）触发次数计数、已启用/运行中的任务数量，以及基于持久化的 `next_run_at` 与调度器现有宽限规则计算出的逾期任务数 |
| Cron 执行生命周期 | `/v1/traces` | 持久化的 `claimed/running/completed/failed/unknown` 状态、有界的来源与错误类别、不透明的哈希任务键、存在时间戳时的耗时，以及调度器已知的投递结果；终止状态会执行一次故障开放（fail-open）的刷新尝试，最多可能使完成延迟 1 秒 |

信号会携带 `service.name`、版本、托管模式以及安装 ID 的稳定单向哈希值，使运维人员能够在不导出账号/智能体身份或原始安装标识符的前提下区分不同实例。

`hermes.gateway.active_agents`、`hermes.gateway.background_work` 和 `hermes.gateway.background_delegations` 三者互为补充。`active_agents` 统计前台消息轮次、正在执行的 Cron 任务以及 API 运行任务——即 Gateway 在关闭时需要排空（drain）的工作。`background_work` 统计 `active_agents` 从未涵盖的脱离主流程的后台工作：后台运行的 `delegate_task` 子智能体、`terminal(background=true)` 进程以及看板（kanban）工作器；它是**按任务粒度**计数的（一次扇出 N 个子智能体的批次计为 N），从而反映真实的并发子智能体负载。`background_delegations` 仅统计异步委派**单元**（每次 `delegate_task` 调度计为 1，一次扇出批次计为 1），与异步池的容量核算相匹配；将其与 `delegation.max_concurrent_children` 对比告警即可查看槽位压力。将 `active_agents` 与 `background_work` 相加可得到每个实例的总活跃工作量；使用 `background_delegations` 则用于监控异步池饱和度。

`hermes.gateway.previous_exit` 和 `hermes.gateway.memory_pressure` 来自与 `/api/status` 中 `memory` 块相同的生命周期账本和心跳文件。`previous_exit` 按以下优先级顺序列出上一生命周期所记录的最强证据：

- `oom_kill_cgroup`：Gateway 非正常终止，且在其最后一次心跳至本次启动期间，内核因 OOM 终止了 Gateway 所在 cgroup 中的某个进程（可能是 Gateway 自身或其下的工具子进程；该计数器不区分具体进程）；
- `watchdog_memory_starved`：当宿主机内存压力为 `critical` 时，被看门狗（watchdog）终止；
- `watchdog`；
- `oom_kill_host`：Gateway 非正常终止，且在该时间窗口内，内核因 OOM 终止了宿主机上的某个进程（任意进程，不一定是 Gateway）；
- `suspected_oom`：非正常终止，且其最后一次心跳已显示处于临界（critical）压力状态；
- `unclean`；
- `none`：未记录到异常证据（包括首次启动）；
- `unknown`：当前生命周期没有账本记录。

OOM 终止的作用域来自内核的 `oom_kill` 计数器（cgroup v2 的 `memory.events` 以及 `/proc/vmstat`），仅当已终止生命周期的最后一次心跳属于同一生命周期且距今不超过 15 分钟时才会进行对比。systemd 服务单元或容器重启会重新创建 cgroup 并将其计数器归零，因此经过服务管理器重启后，对比通常为宿主机作用域（`oom_kill_host`）；只有当 Gateway 在未销毁的 cgroup 内重启时，才会触发 `oom_kill_cgroup`。该值仅在下次启动时更新。看门狗触发时不会导出任何信号：进程随后会立即硬退出，而发送器是异步的，因此记录来不及发出；下一轮启动的 `previous_exit` 会承载这一信息。当心跳距今超过 150 秒时，`memory_pressure` 显示为 `unknown`。

## 启用监控

```yaml
# config.yaml
monitoring:
  gateway_health_export:
    enabled: true
  export:
    otlp:
      enabled: true
      endpoint: http://collector-host:4318/v1/traces # metrics/logs derive
      headers_env: {} # header name -> ENV VAR NAME (values never stored)
```

可随时检查当前配置状态：

```bash
hermes monitoring status
```

OpenTelemetry SDK 属于 `otlp` 可选依赖组（extra），在策略允许的情况下会在首次使用时自动安装。如需在已准备好的代码检出目录中显式安装，请运行 `python -c "import pm; pm.sync_venv(['otlp'], explicit=True)"`。当缺少 SDK 或端点不可用时，Gateway 仍可正常运行而不受影响：指标采集与常规事件导出均不在关键热路径上，而终止状态的 Cron 事件会进行一次最长 1 秒的有界故障开放（fail-open）刷新尝试，以降低丢失最终状态的概率。

在 systemd/launchd/s6 托管、容器、tmux 或直接运行 `hermes gateway run` 下表现完全一致：导出器内置于 Gateway 进程中，因此宿主机上无需部署额外的 sidecar、代理或采集器。

## 接入 DataDog

运行用户自管的 OpenTelemetry Collector 并进行转发：

```yaml
# otel-collector config
receivers:
  otlp:
    protocols:
      http:
exporters:
  datadog:
    api:
      key: ${env:DD_API_KEY}
service:
  pipelines:
    metrics: { receivers: [otlp], exporters: [datadog] }
    traces: { receivers: [otlp], exporters: [datadog] }
    logs: { receivers: [otlp], exporters: [datadog] }
```

将 `monitoring.export.otlp.endpoint` 指向该 Collector。建议针对 `hermes.gateway.up`、`hermes.platform.up` 和 `hermes.platform.degraded` 配置告警。

## 通用集群查询与告警

具体语法取决于所使用的可观测性后端。以下示例采用 PromQL 风格表达式，并刻意避免包含特定厂商的路由、目标地址或客户资产信息。

按不透明的 `service.instance.id` 资源属性对集群视图进行分组。已终止的进程无法主动上报 0 值，因此每次部署都需要同时配置显式状态检测和序列缺失检测。

```promql
# Explicit gateway failure.
hermes_gateway_up == 0

# Box disappeared or stopped exporting. Choose a window longer than the
# configured export interval and collector retry allowance.
absent_over_time(hermes_gateway_up[5m])

# Locally owned bridge is explicitly down.
hermes_platform_up == 0

# Scheduler thread is stale even though the gateway may still be alive.
hermes_cron_scheduler_heartbeat_age_seconds > 180

# Ticker loops but has not completed a successful tick recently.
hermes_cron_scheduler_last_success_age_seconds > 300

# One or more jobs are beyond their existing scheduler grace window.
hermes_cron_jobs_overdue > 0

# Catch-up counter increased, proving at least one stale occurrence was
# collapsed and run once after a delay.
increase(hermes_cron_scheduler_catch_up_occurrences[15m]) > 0

# The previous gateway life died uncleanly while the kernel OOM-killed a process
# in its cgroup, or a watchdog killed it while the host was out of memory.
hermes_gateway_previous_exit{hermes_previous_exit=~"oom_kill_cgroup|watchdog_memory_starved"} == 1
```

在导出器前端配置了指标名称白名单的 Collector，必须添加 `hermes.gateway.previous_exit` 和 `hermes.gateway.memory_pressure`（参见下文“添加新的仪表盘指标”中的第 4 步）。

Cron 执行生命周期记录以 `hermes.cron_execution` span 的形式上报。可基于以下有界属性配置告警或派生事件：

```text
hermes.status = failed|unknown
hermes.delivery_outcome = failed|not_configured
hermes.error_class = auth_failed|rate_limited|timeout|network_error|
                     dispatch_failed|interrupted|empty_response|
                     invalid_config|unknown
```

推荐的运维视图：

1. 按每个 `service.instance.id` 展示一行，包含 Gateway 状态及已配置的本地平台状态；
2. 调度器心跳、距上次成功时间、运行中任务数、逾期任务数以及追赶（catch-up）触发增量；
3. 仅以不透明 `hermes.job_key` 作为键的 Cron 生命周期事件流；
4. 分别针对节点失联、本地桥接器中断、调度器停滞、Cron 失败/未知、投递失败以及逾期/追赶活动设置独立告警。

请将告警阈值和路由规则保留在部署自有的配置中。切勿仅仅为了便于阅读仪表盘而添加任务名称、提示词、输出内容、调度计划、目标地址、原始错误、智能体名称或账号身份信息。

## 发布验证场景

在验收部署前，请通过真实的 Collector 与后端强制触发并验证以下全部五种场景：

1. **Cron 成功：** 观察到 `claimed -> running -> completed` 状态流转、耗时以及准确的投递结果。
2. **Cron 失败：** 观察到 `failed` 状态及有界的错误类别，且解码后的 OTLP 载荷中不包含任何原始异常或业务内容。
3. **Cron 中断：** 在任务执行期间停止所属 Gateway，随后重启，并观察状态恢复为 `unknown`。
4. **本地托管桥接器中断：** 破坏一个原生连接器，观察其有界的断开/重试/致命错误状态及恢复过程，并验证未受影响的节点仍保持健康。
5. **Gateway 被强杀：** 终止一个金丝雀实例，验证序列缺失检测是否触发，随后重启该实例，并确认返回相同的不透明实例标识。

由 Hermes Agent 托管的 Relay 传输健康状态仍在监控范围内。独立的 Gateway 或连接器服务仍对其所拥有的任何共享已连接平台状态具有权威性，并应通过自身的遥测路径导出该状态。

针对上述每种场景，请验证恢复后信号与告警能够自动清除、其他节点不受影响、Collector 故障时保持故障开放（fail-open），且解码后的指标、span、日志与资源属性均保持不含业务内容。

## 本地冒烟测试（无需 Docker）

```bash
# terminal 1: capture collector on :4318
python scripts/observability/otel_capture_collector.py \
  --host 127.0.0.1 --port 4318 --log ~/.hermes/cache/scratch/hermes_otel_capture.jsonl

# terminal 2: drive the real exporter through lifecycle transitions,
# a fatal platform, and a structured warning event, then flush
python scripts/observability/gateway_health_export_probe.py \
  --endpoint http://127.0.0.1:4318/v1/traces \
  --log ~/.hermes/cache/scratch/hermes_otel_capture.jsonl --wait 8
# exit 0 prints: {"requests": 6, "paths": ["/v1/logs", "/v1/metrics", "/v1/traces"]}
```
## 维护与扩展该监控平面

该监控平面在设计上采用**固定、枚举且不含内容的词表**。添加信号不仅仅是“发出一个新指标”——每一个新名称和属性都必须在强制校验该有界词表的每一层中声明，否则下游会静默丢弃它。请根据你正在进行的变更遵循下方检查清单。黄金法则是：**一个已发出但未在每一层中声明的新信号，看起来像是代码 Bug，实则是词表注册 Bug——不会报任何错误，只是信号永远不会到达。**

### 不含内容不变式（适用于所有变更）

在添加任何内容之前，请先确认它不会携带业务内容。数字、布尔值、存在时间（age）、持续时间（duration）、单调递增计数以及单向哈希都是安全的。**切勿**添加可能保存任务名称、提示词（prompt）、输出、调度计划、目标地址、原始异常文本、文件路径、Agent 名称、账户 ID 或自由格式字符串的属性。当你必须将记录关联到某个任务或实体时，请对其进行哈希处理（`sha256(...)[:24]`，参见 `agent/monitoring/cron_health.py` 中的 `_job_key`）——切勿直接发出原始 ID。所有可能接触到用户输入的字符串属性，都必须经过 `redaction.redact_for_export` 脱敏处理并截断（参见 `agent/monitoring/otlp_exporter.py` 中的 `_span_attrs`）。

### 添加新的仪表指标（gauge/metric）

1. 在快照构建器中发出该指标（`agent/monitoring/gateway_health.py` 中的 `build_gateway_health_snapshot`、`cron_health.py` 中的 `build_cron_health_snapshot`，或接入 `gateway_health_export.py` 中 `_read_runtime_snapshot` 的同级读取器）。采用尽最大努力（best-effort）原则：切勿让读取器向采集循环抛出异常——请将其捕获，并仅记录一条**仅包含异常类型（TYPE）名称、不含内容的 WARNING**（即 cron 和后台任务读取器所使用的模式），这样未来的回归问题才能可见，而不是静默丢失信号。
2. 在 `gateway_health_export.py::_start_metric_provider` 的可观测仪表 `metric_names` 列表中注册带点分隔的指标名称。**在快照中发出但未在此处注册的仪表指标永远不会被观测到。**
3. 在本文档中添加导出表行及一条告警示例。
4. 如果部署环境在导出器前端使用了带指标名称白名单的 OpenTelemetry Collector（即带有 `name != "..."` 守卫条件的 `filter/...` 处理器），也请将新名称添加到该配置中——否则 Collector 会在到达后端之前将其丢弃。这并非仓库代码的一部分，但却是正确发出的新指标未能出现的最常见原因；请在 PR 中明确指出，以便负责部署的运维人员更新其 Collector 配置。

### 添加新子系统（一组新的信号族）

参照 cron 模式（`cron_health.py` 及其接线方式）：将读取/投影逻辑放入独立模块中，暴露一个返回有界 `GatewayMetric`（以及事件，如有）的 `build_<subsystem>_health_snapshot()` 函数，并使用相同的尽最大努力 try/except-WARNING 守卫将其接入 `_read_runtime_snapshot`。随后，为每个新名称执行“添加指标”检查清单，并为每个新事件属性执行“添加属性”检查清单。在下方为该子系统的故障模式添加一条发布验证场景。

### 扩展 error-class / status / source / state 词表

这些是保持该平面有界性的封闭枚举集合。请先扩展集合（SET），再扩展分类器，切勿只改其一：

- **Cron**（`agent/monitoring/cron_health.py`）：`_KNOWN_STATUSES`、`_KNOWN_SOURCES`、`_KNOWN_DELIVERY_OUTCOMES` 以及 `classify_cron_error` 关键字分桶。任何不在集合中的值在输出时都会被强制转换为 `unknown`，因此未加入集合的新值是不可见的。
- **Gateway/platform**（`agent/monitoring/gateway_health.py`）：`_KNOWN_GATEWAY_STATES`、`_KNOWN_PLATFORM_STATES` 和 `classify_gateway_error`。

规则：保持词表精简且具备运维意义（一个错误分类应对应一项运维操作，而不是对应某个异常子类）；新分桶必须基于稳定的关键字匹配，而非可能变化的消息文本；同时更新本文档告警章节中的 `hermes.error_class = ...` 列表以及该枚举的单元测试，确保契约受到断言校验，而不是仅把数量写死。

### 向现有事件/Span 添加不含内容属性

将该键添加到 `agent/monitoring/otlp_exporter.py::_span_attrs` 中导出器按类型划分的 `keep_by_kind` 白名单中（未列出的键会被丢弃）；如果它可能是字符串形式，请先经过脱敏处理；并且——与指标同理——如果部署环境的 Collector 配置了 Span 属性的 `keep_keys(...)` 白名单，也请在该处添加此属性，否则它会在传输过程中被剥离。

### 验证完整链路，而非仅验证发出环节

发出信号只是必要条件，而非充分条件。请确认信号能够一路顺利抵达后端，因为枚举集合、`metric_names` 注册表、导出器属性白名单以及任何 Collector 白名单都会在不报错的情况下直接丢弃未列出的值：

```bash
hermes monitoring status                 # posture
python scripts/observability/gateway_health_export_probe.py \
  --endpoint http://127.0.0.1:4318/v1/traces \
  --log ~/.hermes/cache/scratch/cap.jsonl --wait 8          # drive the real exporter
```

解码捕获到的 OTLP 载荷，断言新名称/属性存在，并且没有内容泄漏。如果前端部署有真实的 Collector，请添加其白名单条目并针对后端重新验证，而不要只验证本地捕获结果。

## 向部署 URL 上报状态

这与上述 OTLP 导出相互独立，除非托管部署环境主动开启，否则默认关闭。希望在不轮询 Gateway 的情况下获知其是否存活的部署环境，会在 Gateway 的启动环境中注入 `GATEWAY_STATUS_REPORT_URL`。随后，Gateway 大约每两分钟向该 URL POST 一份简短报告（`beat`）。当它在缩容至零（scale-to-zero）机制下挂起自身所在机器时，会在请求挂起之前立即发起最后一次上报（`goodbye`），且不会等待其完成。在发出 `goodbye` 后最多一分钟内不会再有 `beat`，以免在机器关机过程中有迟到的 `beat` 与之产生矛盾。如果 Gateway 的挂起请求未被接受，或者在机器恢复运行时检测到墙上时钟发生跳跃，它会立即发送下一次 `beat`，而不会等待满一分钟。

- **仅部署环境可开启。** 没有默认 URL，也没有 `config.yaml` 配置项。该变量仅限启动时传入：Agent 的 `.env` 文件或凭据源中的值会被忽略，且 `.env` 写入器也会拒绝写入该变量。
- **URL 格式。** 一个绝对 `https` URL，其查询参数 `t` 中携带凭据，格式与 `GATEWAY_RELAY_SLEEP_URL` 相同。Gateway 会将凭据移入 `Authorization: Bearer` 请求头中，并向移除该参数后的 URL 发送请求。URL 和凭据绝不会被写入日志。
- **每台机器与每个上报 URL 仅对应一个发送者。** 只有默认 Agent 的 Gateway 会进行上报，并且在上报期间会持有针对该 URL 的本机局部锁，因此一台机器上即使为每个 Agent 运行一个 Gateway，也只会发送单一的上报流。
- **不会向下传递。** 与 `GATEWAY_RELAY_SLEEP_URL` 一样，该 URL 会从 Gateway 为 Agent 启动的进程（终端工具、Agent 及投递工作进程）的环境变量中移除。由它启动或重启的 Gateway 会继承其最初启动时所带有的这些变量，执行 `hermes update` 重启 Gateway 时亦然。Agent 自身的 `GATEWAY_RELAY_SLEEP_URL` 仍对该 Agent 的 Gateway 优先有效。从终端工具中手动启动的 Gateway 不会继承上述任一变量；它仍会加载其 Agent 的 `.env` 中设置的休眠 URL。
- **上报间隔。** 默认为两分钟并附带 10% 的随机抖动，除非接收端另有指定。已接收存储的响应可以携带 `Report-Interval: <seconds>`（一个正整数）；之后 Gateway 将按该间隔进行上报，限制在 60 到 600 秒之间，并保留相同的抖动。如果已接收存储的响应未携带有效的该请求头，间隔将重置为两分钟；任何其他响应上的该请求头都会被忽略。该间隔仅保存在内存中，绝不会写入文件、`config.yaml` 或环境变量：每个 Gateway 进程都以两分钟作为初始间隔，并立即发送第一份报告。
- **响应处理。** `2xx` 表示已接收存储。`429`/`503` 会按照 `Retry-After` 等待，最长 10 分钟。`401`/`403` 会依次退避 2、4、8、16、32 分钟，之后维持 60 分钟，直到再次有报告被接收存储为止。网络错误或其他 `5xx` 会在几秒后重试一次。`goodbye` 绝不会重试，但其响应中要求等待的指令会推迟下一次 `beat`。响应体永远不会被读取：接收端可以设置上报间隔并请求等待，不能以任何其他方式操控 Gateway。
- **停止。** 无论是为了重启还是永久停止，Gateway 在开始停止时都会尝试发送最后一次 `beat`，表明自己已不再运行，状态为 `draining`。仅尝试一次，超时限制为 3 秒，绝不重试；如果当前正在执行等待、退避，或处于 `goodbye` 之后的静默期内，则会跳过。停止流程本身不会等待该请求完成，但进程退出时会等待，因此当发送者锁、状态读取或接收端响应缓慢时，已停止的 Gateway 可能会在大约 3 秒后才退出。未经正常停止流程而直接终止的 Gateway（如收到 `SIGKILL` 或发生崩溃）不会发送该报告。

报告仅包含以下内容，除此之外别无其他：

| 字段 | 内容 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `v`, `kind`, `seq`, `boot_id` | 契约版本 `1`，`beat` 或 `goodbye`，每个进程的递增计数器，以及每次 Gateway 启动生成的随机 ID |
| `status.gateway_running` | `true`；在正在停止的 Gateway 的最后一次 `beat` 中为 `false` |
| `status.gateway_state` | 生命周期状态码 |
| `status.gateway_exit_reason` | 有界状态码或 `null`，绝非自由文本 |
| `status.gateway_platforms` | 按平台键划分：`state`，以及在已设置时的 `error_code` |
| `status.nous_session_valid` | `valid`、`terminal` 或 `unknown`；当 Gateway 无法读取时省略该字段 |
| `status.version` | 发行版本号，与 `/api/status` 中显示的一致；当 Gateway 无法读取时省略该字段 |
| `status.memory` | `pressure`（`ok`、`elevated`、`critical` 或 `unknown`）、`system_total_mb`、`system_available_mb`、`last_boot_suspected_oom` 以及 `boot_id`（当前 Gateway 生命周期启动时）；当 Gateway 无法读取时省略该字段 |
| `status.disk` | 存放 Hermes 主目录所在卷的 `pressure`，同样为上述四个级别；当 Gateway 无法读取时省略该字段 |

`status` 沿用了仪表盘公开接口 `/api/status` 响应体既有的结构，但裁剪至仅保留上述字段。平台键与该接口展示的一致：为 `<platform>`，或者当 Gateway 为其他 Agent 提供平台服务时为 `<profile>:<platform>`。`memory` 和 `disk` 仅包含该响应体中的提示性读数，不包含其中的其他数值：不会发送进程内存大小、交换分区（swap）、磁盘总容量或可用空间。也不会发送安装 ID、Agent 列表、会话计数、消息、提示词、配置、错误文本、路径或提交哈希。

契约及其测试向量位于 `tests/fixtures/status_report/v1/`；实现代码位于 `gateway/status_report/`。

## 边界与路线图

`hermes monitoring` CLI 有意仅暴露 `status` 子命令。首个版本仅涵盖 Hermes Agent 自身负责的服务健康状况与运维诊断信号，包括由 Hermes Agent 管理的 Relay 传输健康状况。Team Gateway 权威的共享连接器/平台状态明确不在覆盖范围内，产品分析、审计/质量报告以及详细的执行追踪亦然。共享客户端用量指标与企业级追踪遥测正在基于 NeMo Relay 集成进行设计，它们拥有各自独立的授权许可、策略及导出边界；当前监控平面保持精简，以便运维人员能够在不触及任何包含业务内容信号的情况下启用它。随着上述功能落地，遥测接口表面可能会随之重组。
