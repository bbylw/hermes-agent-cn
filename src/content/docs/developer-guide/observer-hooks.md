---
title: "观察器钩子"
description: "插件的只读遥测契约：事件族、关联 ID 与载荷安全"
---

# Hermes 观察器钩子

Hermes 观察器钩子（observer hooks）是面向插件的只读遥测契约，供插件在不改变运行时行为的前提下重构智能体的执行过程。该契约支持追踪、指标、审计、回放以及导出集成，例如 Langfuse、OpenTelemetry 风格的收集器和 NeMo Relay。

观察器钩子在设计上保持后端中立。它们暴露稳定的生命周期事件、关联 ID、脱敏后的载荷、耗时、状态和错误字段，而不会替代 Hermes 的规划器、模型提供商、记忆系统、工具注册表、审批交互体验、CLI、Gateway 行为或执行语义。

会改变行为的请求或执行包装器超出了此观察器契约的范围。观察器钩子应当报告已经发生的事情，而不应替换提供商请求、工具参数或执行回调。

Hermes 还内置了原生的 NeMo Relay 共享指标路径。它直接使用这些生命周期边界，无需启用可观测性插件。请参阅 [Relay 共享指标](relay-shared-metrics.md)。

## 契约规范

插件通过 `register(ctx)` 注册观察器回调：

```python
def register(ctx):
    ctx.register_hook("pre_api_request", on_pre_api_request)
    ctx.register_hook("post_api_request", on_post_api_request)
    ctx.register_hook("pre_tool_call", on_pre_tool_call)
    ctx.register_hook("post_tool_call", on_post_tool_call)
```

每个钩子回调都会接收关键字参数。插件应当接受 `**kwargs`，以便在后续新增字段时保持向后兼容：

```python
def on_post_tool_call(**kwargs):
    tool_name = kwargs.get("tool_name")
    status = kwargs.get("status")
    result = kwargs.get("result")
```

插件管理器会为每个钩子载荷注入以下字段：

```text
telemetry_schema_version = "hermes.observer.v1"
```

钩子回调采用故障开放（fail-open）机制。Hermes 会捕获回调异常、记录警告日志，并让智能体循环继续运行。

大多数观察器钩子的返回值都会被忽略。以下早期引入、会影响行为的钩子除外：

| 钩子 | 返回行为 |
| --- | --- |
| `pre_llm_call` | 可返回字符串或 `{"context": "..."}` 向当前用户消息中注入临时上下文，或返回 `{"action": "block", "message": "..."}` 在发起任何推理请求前结束当前轮次（`message` 将作为回复返回，而提示词会以已扣留占位符的形式存储；请参阅 [事件钩子](../user-guide/features/hooks.md)）。若回调抛出异常或超时，则会被跳过，因此绝不会造成阻塞。 |
| `pre_tool_call` | 可返回 `{"action": "block", "message": "..."}` 在执行前拦截工具调用，或返回 `{"action": "modify", "args": {...}}` 修改工具的输入参数。 |
| `transform_tool_result` | 可在 `post_tool_call` 之后返回替换后的工具结果字符串。 |
| `transform_llm_output` | 可返回替换后的最终助手文本字符串。 |

遥测插件应当将这些会影响行为的返回值视为可选的兼容特性，而非可观测性的必需能力。

## 关联 ID

观察器载荷使用稳定的 ID，使插件能够关联各个事件，而无需仅依赖回调的调用顺序。

| 字段 | 含义 |
| --- | --- |
| `session_id` | 对话/会话标识。 |
| `task_id` | 任务标识，对于子智能体和隔离执行尤为有用。 |
| `turn_id` | 同一轮次内 API 请求尝试与工具调用共享的用户轮次标识。 |
| `api_request_id` | 不透明的提供商请求尝试标识。请勿解析其字符串格式。 |
| `api_call_count` | 智能体循环内的数值型 API 请求尝试计数。 |
| `tool_call_id` | 提供商返回的工具调用 ID（若可用）。 |
| `parent_session_id` / `child_session_id` | 委派子智能体的会话关联标识。 |
| `parent_subagent_id` / `child_subagent_id` | 子智能体关联标识（若可用）。 |
| `parent_turn_id` | 派生出委派任务的父轮次标识。 |

消费方应当优先使用显式字段，而不是解析复合 ID。特别是 `api_request_id`，它属于不透明的关联值。
## 事件族

### 会话生命周期

会话钩子（Session hooks）用于描述对话边界和重置行为：

| 钩子 | 触发时机 |
| --- | --- |
| `on_session_start` | 在系统提示词构建完成后启动全新会话时触发。 |
| `on_session_end` | `run_conversation` 调用结束时触发，包括被中断或未完成的轮次。 |
| `on_session_finalize` | CLI 或 Gateway 销毁当前活跃会话身份时触发。 |
| `on_session_reset` | CLI 或 Gateway 从旧会话身份切换到新会话身份时触发。 |
| `on_session_delete` | 会话删除或主动归档提交时触发（`reason` 字段说明具体原因）。 |

常见字段包括 `session_id`、`completed`、`interrupted`、`reason`、`old_session_id` 以及 `new_session_id`（若可用）。

`on_session_end` 的作用域为单次轮次/运行（turn/run），并不一定是聊天身份的最终生命周期边界。对于每个会话身份只需执行一次的生命周期清理操作，请使用 `on_session_finalize` 和 `on_session_reset`。

### 轮次级 LLM 钩子

这些钩子围绕整个用户轮次（user turn），而非单次提供商 API 请求：

| 钩子 | 触发时机 |
| --- | --- |
| `pre_llm_call` | 用户轮次的工具循环开始之前。 |
| `post_llm_call` | 轮次完成并生成最终助手输出之后。 |

`pre_llm_call` 的常见字段包括 `session_id`、`turn_id`、`user_message`、`conversation_history`、`is_first_turn`、`model`、`platform` 和 `sender_id`。

`post_llm_call` 的常见字段包括 `session_id`、`turn_id`、`user_message`、`assistant_response`、`conversation_history`、`model` 和 `platform`。

如需获取 LLM 跨度（span）遥测数据，请使用请求级 API 钩子；如需获取轮次级上下文、兼容性支持以及最终轮次摘要，请使用 `pre_llm_call` 和 `post_llm_call`。

### 请求级 API 钩子

API 钩子用于描述智能体循环（agent loop）中的单次提供商请求尝试：

| 钩子 | 触发时机 |
| --- | --- |
| `pre_api_request` | 发起提供商 API 请求之前立即触发。 |
| `post_api_request` | 收到成功的提供商响应之后触发。 |
| `api_request_error` | 提供商请求失败或进入可重试错误路径之后触发。 |
| `pre_auxiliary_call` | 每次辅助 LLM 调用（如标题生成、压缩、MoA、视觉等）发起提供商请求前触发。携带 `aux_task` 字段；`*_api_request` 钩子仅限主循环使用。 |
| `post_auxiliary_call` | 该次请求返回或抛出异常之后触发（失败时会设置 `error`）。 |

`pre_api_request` 包含以下字段：

- 身份标识：`session_id`、`task_id`、`turn_id`、`api_request_id`
- 运行时环境：`platform`、`model`、`provider`、`base_url`、`api_mode`
- 请求尝试元数据：`api_call_count`、`message_count`、`tool_count`、`approx_input_tokens`、`request_char_count`、`max_tokens`
- 时间信息：`started_at`
- 脱敏后的请求负载：`request`

`post_api_request` 包含相同的身份标识与运行时字段，并额外包含：

- `api_duration`、`started_at`、`ended_at`
- `finish_reason`、`message_count`、`response_model`
- `usage`
- `assistant_content_chars`、`assistant_tool_call_count`
- 脱敏后的响应负载：`response`
- 兼容性对象：`assistant_message`

`api_request_error` 包含相同的身份标识与运行时字段，并额外包含：

- `api_duration`、`started_at`、`ended_at`
- `status_code`、`retry_count`、`max_retries`、`retryable`、`reason`
- 结构化错误信息 `error = {"type": ..., "message": ...}`
- 脱敏后的失败请求负载：`request`

对于新的消费端而言，脱敏后的 `request`、`response` 和 `error` 字段是标准的观察者（observer）输入。

### 工具生命周期

工具钩子用于描述单次工具调用：

| 钩子 | 触发时机 |
| --- | --- |
| `pre_tool_call` | 通过护栏（guardrail）校验并准备派发工具调用之前。 |
| `post_tool_call` | 工具派发、取消、拦截或异常结束之后。 |
| `transform_tool_result` | 在 `post_tool_call` 之后、结果追加到模型上下文之前。 |

`pre_tool_call` 包含 `tool_name`、`args`、`task_id`、`session_id`、`tool_call_id`、`turn_id` 和 `api_request_id`。

`post_tool_call` 包含相同的身份标识字段，并额外包含 `result`、`duration_ms`、`status`、`error_type` 和 `error_message`。

`status` 是观察者级别的生命周期结果状态，常见取值包括：

| 状态 | 含义 |
| --- | --- |
| `ok` | 工具正常执行完成。 |
| `error` | 工具已运行，但返回或抛出了错误结果。 |
| `blocked` | 某条 `pre_tool_call` 钩子拦截了执行。 |
| `cancelled` | 执行在正常完成前被取消。 |

即使在被拦截（blocked）和被取消（cancelled）的路径上也会触发 `post_tool_call`，以便遥测插件能够干净地关闭 span。

### 人工输入生命周期

`on_human_input_request` / `on_human_input_resolved` 会在智能体因等待人工输入而阻塞的每一个节点前后触发，涵盖 CLI、TUI/Desktop、ACP 以及 Gateway 平台上的 sudo 密码提示（`kind="sudo"`）、`clarify` 提问（`kind="clarify"`）和审批提示（`kind="approval"`）。字段包括 `kind`、`request_id`（成对钩子共享）、`session_id`、`session_key`、`platform` 以及强制脱敏后的 `prompt`；resolved 钩子还会额外包含 `outcome`。用户输入的具体密码或回答内容永远不会被包含在内。智能（辅助 LLM）审批不会触发该组钩子。源码位置：`approval/human_input_hooks.py`。

### 会话提示生命周期

当会话所有者在 Gateway 中打开一个需要人工为会话查看者（连接至该会话的 CLI、Ink TUI、Desktop 或手机应用）作答的提示时，会触发 `on_session_prompt`；当该提示结束打开状态时，会触发 `on_session_prompt_settled`。与 `on_human_input_request` 不同，每次调用都会携带用于应答该提示的 ID：

| `kind` | 会话所有者打开提示的条件 | `prompt_id` 的应答方式 |
| --- | --- | --- |
| `approval` | 发布 `approval.request` 事件时 | 通过 `approval.respond` 应答 |
| `clarify` | 发布 `clarify.request` 事件时 | 通过 `clarify.respond` 应答 |
| `sudo`, `secret`, `clarify`, `vault.unlock_prompt`, `vault.code`, `vault.save_login` | 写入相应的服务端到客户端请求帧（此处的 `clarify` 指批量面板） | 携带该 `srq-` ID 的响应帧，或 `clarify.lock` |

由客户端应用自行应答的窗口请求（`theme.*`、`tour`、`preview.*`、`window.read`、`terminal.read`、`setup_beat`）以及从不向重连查看者重放的请求不会触发该钩子；没有任何查看者连接、因而无人可被询问的提示同样不会触发。

字段包括：`session_id`、`kind`、`prompt_id`、`execution_generation`（对于 `approval` / `clarify` 为当前轮次的 generation，对于请求帧则为 `None`）；在打开钩子中还包含 `params`，即查看者所接收内容的深拷贝，其中每个字符串都以与 `on_human_input_request` 脱敏 `prompt` 相同的方式进行强制脱敏（即使配置了 `security.redact_secrets: false`）。已解决钩子会额外包含 `reason`：对于请求帧为 `request.cancel` 的原因（`resolved`、`timeout`、`interrupted`），对于 `approval.settled` / `clarify.settled` 事件则为 `settled`。用户输入的内容永远不会被包含在内。每个提示 ID 都会严格按顺序触发一次打开调用和一次已解决调用。

这些调用会在单个工作线程上排队并按顺序执行，绝不会持有会话锁，也不会阻塞在智能体线程或事件循环中，并且始终限定在拥有该会话的智能体作用域内（因此在多智能体 Gateway 中只有该智能体的插件能看到它们）。回调较慢只会延迟这两个钩子的后续调用，不会影响其他流程。

当你需要直接应答或追踪 Gateway 会话中的某个具体提示（例如就地作答的通知）时，请使用这两个钩子；如果需要一个与界面无关的“Hermes 正在等待你的输入”信号（同样覆盖消息平台与 CLI 的进程内提示，但没有可应答的 ID 且每次 `clarify` 调用仅触发一次），请使用 `on_human_input_request`。源码位置：`gateway/session_prompt_hooks.py`。

### 审批生命周期

审批钩子用于描述危险命令的审批提示：

| 钩子 | 触发时机 |
| --- | --- |
| `pre_approval_request` | 在审批请求显示或发送之前。 |
| `post_approval_response` | 在用户响应或请求超时之后。 |

常见字段包括 `command`、`description`、`pattern_key`、`pattern_keys`、`session_key` 和 `surface`。

`post_approval_response` 还包含 `choice` 字段，其取值包括 `once`、`session`、`always`、`deny`、`timeout` 和 `cancelled`（无人作答：提示因轮次被中断或结束而撤回，或在 CLI 中从未触达用户）。

审批钩子仅为只读观察者（observer-only）。插件不能通过这些钩子提前应答或否决审批。若要阻止工具进入审批流程，请使用 `pre_tool_call` 进行拦截。

### 子智能体生命周期

子智能体钩子用于描述委派给子智能体（child-agent）的工作：

| 钩子 | 触发时机 |
| --- | --- |
| `subagent_start` | 创建委派的子智能体时。 |
| `subagent_stop` | 委派的子智能体返回或失败时。 |

`subagent_start` 的字段包括 `parent_session_id`、`parent_turn_id`、`parent_subagent_id`、`child_session_id`、`child_subagent_id`、`child_role` 和 `child_goal`。

`subagent_stop` 的字段包括父/子会话 ID、角色/状态字段、`child_summary`、`duration_ms` 以及仅含元数据的 `tool_call_history`。每条历史记录包含工具名称、参数名称、受限的副作用目标、输入/输出字节数以及执行结果。URL 查询字符串和片段已被移除；原始参数、提示词、命令、内容、请求头和结果均被刻意排除。

观察者可以利用这些钩子对嵌套轨迹进行建模，同时使子智能体的执行与其生成来源的父轮次保持关联。

## 负载安全性

观察者负载专为遥测消费端设计，而非用于直接访问原始对象。新的消费端应使用脱敏后的 API 负载：

- `pre_api_request.request`
- `post_api_request.response`
- `api_request_error.request`
- `api_request_error.error`

脱敏处理会将提供商对象转换为兼容 JSON 的结构，限制大负载的大小，对敏感键进行脱敏遮罩，并避免在脱敏字段中暴露原始响应对象。

诸如 `request_messages`、`conversation_history` 和 `assistant_message` 等旧版兼容性字段可能仍会为现有插件保留，但新的可观测性消费端应优先使用脱敏后的负载。

## 性能

默认的未插桩（uninstrumented）路径应保持低开销。高开销的请求/响应负载构建受 `has_hook(...)` 门控保护，因此只有在至少有一个插件注册了相关钩子时，Hermes 才会构建脱敏后的 API 遥测负载。

插件作者应维护这一特性：

- 仅注册插件实际消费的钩子。
- 避免对已脱敏的负载进行深拷贝或重复脱敏。
- 保持钩子回调轻量快速且具备失败开放（fail-open）特性。
- 在可行时将网络导出或批量写入操作卸载至后台执行。
## 编写观测器插件

最简观测器插件示例：

```python
def register(ctx):
    ctx.register_hook("pre_api_request", on_pre_api_request)
    ctx.register_hook("post_api_request", on_post_api_request)
    ctx.register_hook("pre_tool_call", on_pre_tool_call)
    ctx.register_hook("post_tool_call", on_post_tool_call)


def on_pre_api_request(**kwargs):
    start_llm_span(
        request_id=kwargs.get("api_request_id"),
        turn_id=kwargs.get("turn_id"),
        request=kwargs.get("request"),
        model=kwargs.get("model"),
    )


def on_post_api_request(**kwargs):
    finish_llm_span(
        request_id=kwargs.get("api_request_id"),
        response=kwargs.get("response"),
        usage=kwargs.get("usage"),
        duration=kwargs.get("api_duration"),
    )


def on_pre_tool_call(**kwargs):
    start_tool_span(
        call_id=kwargs.get("tool_call_id"),
        name=kwargs.get("tool_name"),
        args=kwargs.get("args"),
    )


def on_post_tool_call(**kwargs):
    finish_tool_span(
        call_id=kwargs.get("tool_call_id"),
        result=kwargs.get("result"),
        status=kwargs.get("status"),
        duration_ms=kwargs.get("duration_ms"),
    )
```

使用 `session_id`、`turn_id`、`api_request_id` 和 `tool_call_id` 进行 Span 关联。当导出格式支持嵌套智能体任务或安全生命周期事件时，可使用子智能体和审批钩子。

## 现有集成示例

官方的 [Langfuse 目录插件](https://github.com/NousResearch/hermes-official-plugins/tree/main/langfuse) 展示了如何直接基于钩子实现对话轮次、模型提供商请求和工具调用的可观测性。

原生 NeMo Relay SDK 集成会将 Hermes 的会话、轮次、LLM 和工具生命周期映射到 Relay。Relay 自动发现的用户级和系统级配置，或通过 `HERMES_NEMO_RELAY_PLUGINS_TOML` 显式指定的配置文件，可添加 [ATOF、ATIF 或 OTEL](https://docs.nvidia.com/nemo/relay/configure-plugins/observability/about) 导出器及执行中间件；请参阅 [Relay 共享指标](relay-shared-metrics.md)。