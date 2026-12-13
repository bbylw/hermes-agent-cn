---
title: "中间件"
description: "用于 LLM 与工具调用的可变更行为插件中间件：契约、执行顺序与示例"
---

# Hermes 中间件

Hermes 中间件是观测钩子（observer hooks）的行为变更搭档。观测钩子用于报告发生了什么，而中间件则可以在执行前重写请求，或直接包装执行回调本身，从而改变实际发生的行为。

这一契约在设计上保持后端中立。插件无需修改 Hermes 的规划器、模型提供商适配器、工具注册表、记忆模块或 CLI 用户体验，即可将其用于本地策略、请求塑形、链路追踪、自适应路由、缓存控制、沙盒选择，或将请求移交至诸如 NeMo Relay 等运行时。

启用中间件后，插件可以：

- 在 Hermes 调用提供商之前，重写 LLM 提供商请求的 kwargs 参数。
- 在护栏（guardrails）、审批检查、钩子与工具执行读取参数之前，重写工具参数。
- 包装实际的 LLM 执行回调，同时保留 Hermes 的重试、流式传输、中断及钩子行为。
- 包装实际的工具执行回调，同时保留 Hermes 的护栏、审批、工具执行后钩子及工具结果转换逻辑。

## 契约

插件通过 `register(ctx)` 注册中间件：

```python
def register(ctx):
    ctx.register_middleware("llm_request", on_llm_request)
    ctx.register_middleware("llm_execution", on_llm_execution)
    ctx.register_middleware("tool_request", on_tool_request)
    ctx.register_middleware("tool_execution", on_tool_execution)
```

每个中间件回调都会接收以下参数：

- `telemetry_schema_version`：当前为 `hermes.observer.v1`
- `middleware_schema_version`：当前为 `hermes.middleware.v1`
- 运行时上下文，在适用时包括 `session_id`、`task_id`、`turn_id`、`api_request_id`、`provider`、`model`、`api_mode`、`tool_name` 与 `tool_call_id`。

支持的中间件类型：

| 类型             | 载荷                                              | 返回结构              | 用途                                               |
| ---------------- | ------------------------------------------------- | --------------------- | -------------------------------------------------- |
| `llm_request`    | `request`, `original_request`                     | `{"request": {...}}`  | 在提供商执行前替换实际生效的提供商 kwargs。        |
| `tool_request`   | `tool_name`, `args`, `original_args`              | `{"args": {...}}`     | 在钩子、护栏、审批与执行前替换实际生效的工具参数。 |
| `llm_execution`  | `request`, `original_request`, `next_call`        | 任意提供商响应        | 包装或替换实际的提供商调用。                       |
| `tool_execution` | `tool_name`, `args`, `original_args`, `next_call` | 任意工具结果          | 包装或替换实际的工具调用。                         |

请求中间件可以返回可选的追踪字段：

```python
return {
    "request": updated_request,
    "source": "my-plugin",
    "reason": "selected fallback model",
}
```

Hermes 会将这些追踪条目作为 `middleware_trace` 保存在后续观测钩子的载荷中。

执行中间件会接收一个 `next_call` 回调。调用它以继续执行链：

```python
def on_tool_execution(**kwargs):
    result = kwargs["next_call"](kwargs["args"])
    return result
```

与钩子相同，未声明 `**kwargs` 的回调只会接收其函数签名中列出的字段，因此后续在载荷中新增字段不会破坏现有回调。

如果多个插件注册了同一种执行中间件类型，Hermes 会按注册顺序将其作为嵌套链运行。中间件故障采用故障开放（fail-open）策略：Hermes 会记录警告日志，并继续执行下一个中间件或基础运行时路径。如果某个回调在每次调用时都以相同方式失败（通常是函数签名引用了中间件并未传入的字段），系统仅会以 WARNING 级别报告**一次**——日志消息中会列出实际提供的字段——后续完全相同的重复错误则会降级为 DEBUG 级别，从而避免声明有误的中间件刷爆日志；重新加载插件后会重置该报告计数。

## 执行顺序

### LLM 调用

对于每次提供商请求，Hermes 按以下顺序应用中间件：

1. 根据当前对话构建提供商 kwargs。
2. 应用 `llm_request` 中间件。
3. 使用实际生效的请求触发 `pre_api_request` 观测钩子。
4. 通过 `llm_execution` 中间件运行提供商执行。
5. 触发 `post_api_request` 或 `api_request_error` 观测钩子。

请求中间件可查看完整的提供商 kwargs，包括 `messages` 或 Responses API 的 `input`、模型设置、工具定义、流式选项以及提供商特定选项。执行中间件会接收相同的生效请求以及 `next_call`。

### 工具调用

对于每次工具调用，Hermes 按以下顺序应用中间件：

1. 解析并强制转换模型提供的工具参数。
2. 应用 `tool_request` 中间件。
3. 针对实际生效的参数运行常规的 Hermes 预执行路径：工具可用性检查、观测器阻断指令、护栏及审批检查。
4. 通过 `tool_execution` 中间件运行工具执行。
5. 触发 `post_tool_call` 观测钩子。
6. 在将结果追加回对话上下文之前，应用 `transform_tool_result` 钩子。

工具请求中间件在审批检查之前运行。请谨慎使用：重写后的路径、命令或 URL 将是下游策略直接评估的值。

## 启用方法

中间件仅对已启用的插件生效。对于内置插件：

```bash
hermes plugins enable <plugin-name>
```

如需进行隔离的本地测试，可为插件启用和智能体运行指定同一个 `HERMES_HOME`：

```bash
export HERMES_HOME=$HOME/.hermes/cache/scratch/hermes-middleware-test
mkdir -p "$HERMES_HOME"
hermes plugins enable <plugin-name>
hermes chat --query 'Reply exactly ok'
```

对于源码检出环境，请使用 [PM 开发者工作流](../reference/package-management.md#developer-workflow) 并配置独立的开发主目录，以确保运行时从工作树中加载插件与中间件：

```bash
export HERMES_HOME="$HOME/hermes-middleware-test"
export HERMES_RUNTIME_DIR="$HERMES_HOME/tools"
source ./activate
python hermes plugins enable <plugin-name>
python hermes chat --query 'Reply exactly ok'
```

## 通用插件示例

以下示例刻意保持精简，旨在不依赖 NeMo Relay 的情况下展示中间件的契约形态。

### LLM 请求中间件

该插件会为提供商请求打上标签，并记录中间件追踪条目：

```python
def register(ctx):
    ctx.register_middleware("llm_request", tag_llm_request)


def tag_llm_request(**kwargs):
    request = dict(kwargs["request"])
    extra_body = dict(request.get("extra_body") or {})
    extra_body.setdefault("metadata", {})["hermes_middleware_demo"] = True
    request["extra_body"] = extra_body
    return {
        "request": request,
        "source": "middleware-demo",
        "reason": "tagged provider request",
    }
```

实际生效的请求会传递给 `pre_api_request`、提供商执行以及 `post_api_request`。

### 工具请求中间件

该插件将 `terminal` 调用限制在已知的工作目录中：

```python
from pathlib import Path


def register(ctx):
    ctx.register_middleware("tool_request", normalize_terminal_workdir)


def normalize_terminal_workdir(**kwargs):
    if kwargs.get("tool_name") != "terminal":
        return None
    args = dict(kwargs["args"])
    args.setdefault("workdir", str(Path.home() / ".hermes" / "cache" / "scratch" / "hermes-middleware-demo"))
    return {
        "args": args,
        "source": "middleware-demo",
        "reason": "defaulted terminal workdir",
    }
```

由于该中间件在钩子和审批之前运行，下游遥测与策略将会观测到重写后的 `workdir`。

### LLM 执行中间件

该插件用于包装提供商调用，同时保留原始提供商响应：

```python
import time


def register(ctx):
    ctx.register_middleware("llm_execution", time_llm_execution)


def time_llm_execution(**kwargs):
    started = time.monotonic()
    response = kwargs["next_call"](kwargs["request"])
    elapsed_ms = int((time.monotonic() - started) * 1000)
    print(f"llm_execution elapsed_ms={elapsed_ms}")
    return response
```

请返回 Hermes 期望从提供商适配器获得的相同响应结构。除非其余运行时组件明确预期该封装格式，否则不要将响应包装在插件自定义的信封结构（envelope）中。

### 工具执行中间件

该插件用于包装工具执行，同时保留工具结果：

```python
def register(ctx):
    ctx.register_middleware("tool_execution", annotate_tool_execution)


def annotate_tool_execution(**kwargs):
    result = kwargs["next_call"](kwargs["args"])
    # Metrics, logging, or external routing can happen here.
    return result
```

执行中间件可以调用 `next_call(modified_args)`，将修改后的载荷传递给后续中间件和基础工具分发器。

特定于插件的示例应存放在对应行为所属的插件中。NeMo Relay 执行中间件可通过 Relay 发现的用户与系统配置安装，也可通过 `HERMES_NEMO_RELAY_PLUGINS_TOML` 指定的显式 `plugins.toml` 进行安装；参见 [Relay 共享指标](relay-shared-metrics.md)。

## 安全注意事项

- 除非明确要路由到动态外部系统，否则中间件对于相同的输入应当保持确定性。
- 请求中间件应返回完整的替换载荷，而非部分补丁。
- 除非有意短路执行流程，否则执行中间件应恰好调用一次 `next_call(...)`。
- 如果执行中间件在调用 `next_call(...)` 之前抛出异常，Hermes 会将其视为中间件故障，并继续执行剩余的中间件链与基础执行逻辑。
- 如果执行中间件成功调用 `next_call(...)` 后在后处理阶段抛出异常，Hermes 会保留下游结果，且不会再次运行提供商或工具。
- 如果下游提供商或工具执行失败，中间件既可以让错误继续传播，也可以主动将其转换。Hermes 不会将下游失败转化为成功的 `None` 结果。
- 工具请求中间件在审批之前运行。如果它修改了文件路径、命令、URL 或参数，护栏与审批机制评估的将是修改后的值。
- 观测钩子依然是收集只读遥测数据的最佳位置。仅当插件需要变更或包装行为时，才应使用中间件。
