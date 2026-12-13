---
title: "Middleware"
description: "Behavior-changing plugin middleware for LLM and tool calls: contract, execution order, examples"
---

# Hermes Middleware

Hermes middleware 是 behavior-changing companion to observer hooks。Observer hooks report what happened。Middleware can change what happens by rewriting request before execution 或 by wrapping execution callback itself。

This contract intentionally backend-neutral。plugin 可用它 for local policy、request shaping、tracing、adaptive routing、cache control、sandbox selection 或 handoff to runtimes such as NeMo Relay without changing Hermes' planner、model provider adapters、tool registry、memory 或 CLI UX。

With middleware enabled，plugins can：

- Rewrite LLM provider request kwargs before Hermes calls provider。
- Rewrite tool arguments before guardrails、approval checks、hooks 与 tool execution see them。
- Wrap actual LLM execution callback while preserving Hermes retry、streaming、interrupt 与 hook behavior。
- Wrap actual tool execution callback while preserving Hermes guardrails、approval、post-tool hooks 与 tool-result transformation。

## Contract

Plugins register middleware from `register(ctx)`：

```python
def register(ctx):
    ctx.register_middleware("llm_request", on_llm_request)
    ctx.register_middleware("llm_execution", on_llm_execution)
    ctx.register_middleware("tool_request", on_tool_request)
    ctx.register_middleware("tool_execution", on_tool_execution)
```

Every middleware callback receives：

- `telemetry_schema_version`：currently `hermes.observer.v1`
- `middleware_schema_version`：currently `hermes.middleware.v1`
- Runtime context such as `session_id`、`task_id`、`turn_id`、`api_request_id`、`provider`、`model`、`api_mode`、`tool_name` 与 `tool_call_id` when applicable。

Supported middleware kinds：

| Kind             | Payload                                           | Return shape          | Purpose                                                                        |
| ---------------- | ------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------ |
| `llm_request`    | `request`, `original_request`                     | `{"request": {...}}`  | Replace effective provider kwargs before provider execution。                  |
| `tool_request`   | `tool_name`, `args`, `original_args`              | `{"args": {...}}`     | Replace effective tool args before hooks、guardrails、approvals 与 execution。 |
| `llm_execution`  | `request`, `original_request`, `next_call`        | Any provider response | Wrap or replace actual provider call。                                         |
| `tool_execution` | `tool_name`, `args`, `original_args`, `next_call` | Any tool result       | Wrap or replace actual tool call。                                             |

Request middleware can return optional trace fields：

```python
return {
    "request": updated_request,
    "source": "my-plugin",
    "reason": "selected fallback model",
}
```

Hermes stores those trace entries in later observer hook payloads as `middleware_trace`。

Execution middleware receives a `next_call` callback。Call it to continue chain：

```python
def on_tool_execution(**kwargs):
    result = kwargs["next_call"](kwargs["args"])
    return result
```

As with hooks，a callback without `**kwargs` receives only fields its signature names，so a field added to payload later does not break it。

If multiple plugins register same execution middleware kind，Hermes runs them as nested chain in registration order。Middleware failures are fail-open：Hermes logs warning 并 continues with next middleware 或 base runtime path。A callback that fails same way on every call（typically signature naming a field middleware does not send）is reported **once** at WARNING——message lists fields it does provide——and identical repeats go to DEBUG，so mis-declared middleware cannot flood log；plugin reload resets report。

## Execution Order

### LLM Calls

For each provider request，Hermes applies middleware in this order：

1. Build provider kwargs from current conversation。
2. Apply `llm_request` middleware。
3. Emit `pre_api_request` observer hooks with effective request。
4. Run provider execution through `llm_execution` middleware。
5. Emit `post_api_request` or `api_request_error` observer hooks。

Request middleware sees full provider kwargs，including `messages` 或 Responses API `input`、model settings、tool definitions、stream options 与 provider-specific options。Execution middleware receives same effective request plus `next_call`。

### Tool Calls

For each tool call，Hermes applies middleware in this order：

1. Parse and coerce model-provided tool arguments。
2. Apply `tool_request` middleware。
3. Run normal Hermes pre-execution path against effective arguments：tool availability checks、observer block directives、guardrails 与 approval checks。
4. Run tool execution through `tool_execution` middleware。
5. Emit `post_tool_call` observer hooks。
6. Apply `transform_tool_result` hooks before result appended back into conversation context。

Tool request middleware runs before approval checks。Use it carefully：rewritten path、command 或 URL is value downstream policy will evaluate。

## Enablement

Middleware only runs for enabled plugins。For bundled plugin：

```bash
hermes plugins enable <plugin-name>
```

For isolated local testing，use one `HERMES_HOME` for plugin enablement and agent run：

```bash
export HERMES_HOME=$HOME/.hermes/cache/scratch/hermes-middleware-test
mkdir -p "$HERMES_HOME"
hermes plugins enable <plugin-name>
hermes chat --query 'Reply exactly ok'
```

For source checkouts，use [PM developer workflow](../reference/package-management.md#developer-workflow) 与 separate development home so runtime sees plugins and middleware from working tree：

```bash
export HERMES_HOME="$HOME/hermes-middleware-test"
export HERMES_RUNTIME_DIR="$HERMES_HOME/tools"
source ./activate
python hermes plugins enable <plugin-name>
python hermes chat --query 'Reply exactly ok'
```

## Generic Plugin Examples

Examples below intentionally small。They show middleware contract shape without depending on NeMo Relay。

### LLM Request Middleware

This plugin tags provider requests 并 records middleware trace entry：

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

Effective request passed to `pre_api_request`、provider execution 与 `post_api_request`。

### Tool Request Middleware

This plugin constrains `terminal` calls to known working directory：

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

Because this runs before hooks and approvals，downstream telemetry 与 policy observe rewritten `workdir`。

### LLM Execution Middleware

This plugin wraps provider call 并 preserves raw provider response：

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

Return same response shape Hermes expects from provider adapter。Do not wrap response in plugin-specific envelope unless rest of runtime expects that envelope。

### Tool Execution Middleware

This plugin wraps tool execution while preserving tool result：

```python
def register(ctx):
    ctx.register_middleware("tool_execution", annotate_tool_execution)


def annotate_tool_execution(**kwargs):
    result = kwargs["next_call"](kwargs["args"])
    # Metrics, logging, or external routing can happen here.
    return result
```

Execution middleware may call `next_call(modified_args)` to pass changed payload to later middleware and base tool dispatcher。

Plugin-specific examples should live with plugin that owns behavior。NeMo Relay execution middleware installed through Relay's discovered user and system configuration，或 through explicit `plugins.toml` selected with `HERMES_NEMO_RELAY_PLUGINS_TOML`；见 [Relay shared metrics](relay-shared-metrics.md)。

## Safety Notes

- Middleware should be deterministic for same input unless it explicitly routing to dynamic external system。
- Request middleware should return complete replacement payloads，not partial patches。
- Execution middleware should call `next_call(...)` exactly once unless intentionally short-circuiting execution。
- If execution middleware raises before calling `next_call(...)`，Hermes treats that as middleware failure 并 continues with remaining middleware chain and base execution。
- If execution middleware calls `next_call(...)` successfully and then raises during post-processing，Hermes preserves downstream result 并 does not run provider 或 tool a second time。
- If downstream provider 或 tool execution fails，middleware may let error propagate 或 translate it deliberately。Hermes does not convert downstream failure into successful `None` result。
- Tool request middleware runs before approvals。If it mutates file paths、commands、URLs 或 arguments，mutated values are what guardrails and approvals evaluate。
- Observer hooks remain right place for read-only telemetry。Use middleware only when plugin needs alter 或 wrap behavior。
