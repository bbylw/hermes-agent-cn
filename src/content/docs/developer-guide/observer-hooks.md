---
title: "Observer Hooks"
description: "插件的只读 telemetry contract：event families、correlation IDs、payload safety"
---

# Hermes Observer Hooks

Hermes observer hooks 是 plugins 的 read-only telemetry contract，它们需要在不改变 runtime behavior 的情况下 reconstruct agent execution。This contract 支持 trace、metrics、audit、replay 和 export integrations，例如 Langfuse、OpenTelemetry-style collectors 和 NeMo Relay。

Observer hooks 故意 backend-neutral。它们暴露 stable lifecycle events、correlation IDs、sanitized payloads、timing、status 和 error fields。它们不替代 Hermes' planner、model providers、memory、tool registry、approval UX、CLI、gateway behavior 或 execution semantics。

Behavior-changing request 或 execution wrappers 超出这个 observer contract。Observer hooks 应该 report what happened；它们不应该 replace provider requests、tool arguments 或 execution callbacks。

Hermes 还有 first-party NeMo Relay shared-metrics path。It uses 这些 lifecycle boundaries directly，且不 require enabling an observability plugin。See [Relay shared metrics](relay-shared-metrics.md)。

## Contract

Plugins 从 `register(ctx)` 注册 observer callbacks：

```python
def register(ctx):
    ctx.register_hook("pre_api_request", on_pre_api_request)
    ctx.register_hook("post_api_request", on_post_api_request)
    ctx.register_hook("pre_tool_call", on_pre_tool_call)
    ctx.register_hook("post_tool_call", on_post_tool_call)
```

Every hook callback 接收 keyword arguments。Plugins 应该 accept `**kwargs`，这样 additive fields 保持 backward-compatible：

```python
def on_post_tool_call(**kwargs):
    tool_name = kwargs.get("tool_name")
    status = kwargs.get("status")
    result = kwargs.get("result")
```

plugin manager 为每个 hook payload 注入这个 field：

```text
telemetry_schema_version = "hermes.observer.v1"
```

Hook callbacks 是 fail-open。Hermes catches callback exceptions，logs a warning，and keeps agent loop running。

Most observer hook return values ignored。Exceptions 是 older behavior-affecting hooks：

| Hook                    | Return behavior                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pre_llm_call`          | May return string 或 `{"context": "..."}` to inject ephemeral context into current user message，或 `{"action": "block", "message": "..."}` to end turn before any inference request（message becomes reply and prompt stored as withheld placeholder; see [Event Hooks](../user-guide/features/hooks.md)）。A callback that raises or times out is skipped，so it never blocks。 |
| `pre_tool_call`         | May return `{"action": "block", "message": "..."}` to block tool before execution，或 `{"action": "modify", "args": {...}}` to transform tool's input arguments。                                                                                                                                                                                                                 |
| `transform_tool_result` | May return replacement tool result string after `post_tool_call`。                                                                                                                                                                                                                                                                                                                |
| `transform_llm_output`  | May return replacement final assistant text string。                                                                                                                                                                                                                                                                                                                              |

Telemetry plugins 应该 treat 这些 behavior-affecting returns as optional compatibility features，not observability requirements。

## Correlation IDs

Observer payloads 使用 stable IDs，这样 plugins 可以 join events，而不只依赖 callback order。

| Field                                      | Meaning                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `session_id`                               | Conversation/session identity。                                         |
| `task_id`                                  | Task identity，especially useful for subagents and isolated execution。 |
| `turn_id`                                  | User-turn identity shared by API attempts and tool calls in a turn。    |
| `api_request_id`                           | Opaque provider-attempt identity。Do not parse its string format。      |
| `api_call_count`                           | Numeric API attempt count within agent loop。                           |
| `tool_call_id`                             | Provider-supplied tool call ID when available。                         |
| `parent_session_id` / `child_session_id`   | Session link for delegated subagents。                                  |
| `parent_subagent_id` / `child_subagent_id` | Subagent link when available。                                          |
| `parent_turn_id`                           | Parent turn that spawned delegated work。                               |

Consumers 应该 prefer explicit fields over parsing compound IDs。In particular，`api_request_id` 是 opaque correlation value。

## Event Families

### Session Lifecycle

Session hooks describe conversation boundaries and resets：

| Hook                  | When it fires                                                               |
| --------------------- | --------------------------------------------------------------------------- |
| `on_session_start`    | A brand-new session starts after system prompt is built。                   |
| `on_session_end`      | A `run_conversation` call ends，including interrupted or incomplete turns。 |
| `on_session_finalize` | CLI 或 gateway tears down an active session identity。                      |
| `on_session_reset`    | CLI 或 gateway moves from old session identity to new one。                 |
| `on_session_delete`   | A session delete 或 deliberate archive committed (`reason` says which)。    |

Common fields include `session_id`、`completed`、`interrupted`、`reason`、`old_session_id` 和 `new_session_id` where available。

`on_session_end` is turn/run scoped。It is not necessarily final lifetime boundary for a chat identity。Use `on_session_finalize` and `on_session_reset` for lifecycle cleanup that must happen once per session identity。

### Turn-Scoped LLM Hooks

这些 hooks frame user turn，not individual provider API attempts：

| Hook            | When it fires                                      |
| --------------- | -------------------------------------------------- |
| `pre_llm_call`  | Before tool loop begins for a user turn。          |
| `post_llm_call` | After turn completes with final assistant output。 |

Common `pre_llm_call` fields include `session_id`、`turn_id`、`user_message`、`conversation_history`、`is_first_turn`、`model`、`platform` 和 `sender_id`。

Common `post_llm_call` fields include `session_id`、`turn_id`、`user_message`、`assistant_response`、`conversation_history`、`model` 和 `platform`。

Use request-scoped API hooks for LLM span telemetry。Use `pre_llm_call` and `post_llm_call` for turn-level context、compatibility 和 final turn summary。

### Request-Scoped API Hooks

API hooks describe provider attempts inside agent loop：

| Hook                  | When it fires                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pre_api_request`     | Immediately before provider API request。                                                                                                                        |
| `post_api_request`    | After successful provider response。                                                                                                                             |
| `api_request_error`   | After failed provider request 或 retryable error path。                                                                                                          |
| `pre_auxiliary_call`  | Before each provider attempt of auxiliary LLM call (titling、compression、MoA、vision、...)。Carries `aux_task`; the `*_api_request` hooks stay main-loop only。 |
| `post_auxiliary_call` | After that attempt returns 或 raises (`error` set on failure)。                                                                                                  |

`pre_api_request` includes:

- identity: `session_id`、`task_id`、`turn_id`、`api_request_id`
- runtime: `platform`、`model`、`provider`、`base_url`、`api_mode`
- attempt metadata: `api_call_count`、`message_count`、`tool_count`、`approx_input_tokens`、`request_char_count`、`max_tokens`
- timing: `started_at`
- sanitized request payload: `request`

`post_api_request` includes same identity/runtime fields plus:

- `api_duration`、`started_at`、`ended_at`
- `finish_reason`、`message_count`、`response_model`
- `usage`
- `assistant_content_chars`、`assistant_tool_call_count`
- sanitized response payload: `response`
- compatibility object: `assistant_message`

`api_request_error` includes same identity/runtime fields plus:

- `api_duration`、`started_at`、`ended_at`
- `status_code`、`retry_count`、`max_retries`、`retryable`、`reason`
- structured `error = {"type": ..., "message": ...}`
- sanitized failed request payload: `request`

sanitized `request`、`response` 和 `error` fields are canonical observer inputs for new consumers。

### Tool Lifecycle

Tool hooks describe individual tool calls：

| Hook                    | When it fires                                                     |
| ----------------------- | ----------------------------------------------------------------- |
| `pre_tool_call`         | Before guardrail-approved tool dispatch。                         |
| `post_tool_call`        | After tool dispatch、cancellation、block 或 error completion。    |
| `transform_tool_result` | After `post_tool_call`，before result appended to model context。 |

`pre_tool_call` includes `tool_name`、`args`、`task_id`、`session_id`、`tool_call_id`、`turn_id` 和 `api_request_id`。

`post_tool_call` includes same identity fields plus `result`、`duration_ms`、`status`、`error_type` 和 `error_message`。

`status` 是 observer-grade lifecycle outcome。Common values include：

| Status      | Meaning                                         |
| ----------- | ----------------------------------------------- |
| `ok`        | Tool completed normally。                       |
| `error`     | Tool ran and returned or raised error outcome。 |
| `blocked`   | A `pre_tool_call` hook blocked execution。      |
| `cancelled` | Execution cancelled before normal completion。  |

`post_tool_call` emitted for blocked and cancelled paths so telemetry plugins can close spans cleanly。

### Human Input Lifecycle

`on_human_input_request` / `on_human_input_resolved` fire around every point where agent blocks for a person: sudo password prompts (`kind="sudo"`)、`clarify` questions (`kind="clarify"`) 和 approval prompts (`kind="approval"`) on CLI、TUI/Desktop、ACP 和 gateway platforms。Fields: `kind`、`request_id`（shared by pair）、`session_id`、`session_key`、`platform`，以及 force-redacted `prompt`；resolved hook adds `outcome`。Typed password 或 answer never included。Smart (aux-LLM) approvals do not fire it。Source: `approval/human_input_hooks.py`。

### Session Prompt Lifecycle

`on_session_prompt` / `on_session_prompt_settled` fire in gateway when session owner opens a prompt that a person answers for session's viewers (CLI、Ink TUI、Desktop 或 phone app attached to that session)，and again when it stops being open。Unlike `on_human_input_request`，each call carries id that answers prompt：

| `kind`                                                                               | Opened when the owner                                                      | `prompt_id` answers it through                          |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------- |
| `approval`                                                                           | publishes an `approval.request` event                                      | `approval.respond`                                      |
| `clarify`                                                                            | publishes a `clarify.request` event                                        | `clarify.respond`                                       |
| `sudo`, `secret`, `clarify`, `vault.unlock_prompt`, `vault.code`, `vault.save_login` | writes that server-to-client request frame (`clarify` here is batch panel) | a response frame with that `srq-` id，or `clarify.lock` |

Window requests a client app answers on its own (`theme.*`、`tour`、`preview.*`、`window.read`、`terminal.read`、`setup_beat`) and requests never replayed to reconnecting viewer do not fire，and neither does a prompt nobody could be asked (no viewer attached)。

Fields: `session_id`、`kind`、`prompt_id`、`execution_generation` (turn's generation for `approval` / `clarify`，`None` for request frames)，and on opened hook `params`: deep copy of what viewers received，with every string force-redacted the way `on_human_input_request` redacts `prompt` (even with `security.redact_secrets: false`)。settled hook adds `reason`: `request.cancel` reason for a frame (`resolved`、`timeout`、`interrupted`) or `settled` for `approval.settled` / `clarify.settled` event。What person typed never included。Each prompt id gets exactly one opened and one settled call，in that order。

Calls queued and run in order on one worker thread，never under session's locks，on agent thread or event loop，and always in scope of agent that owns session，so on multi-agent gateway only that agent's plugins see them。Slow callback delays later calls of these two hooks，nothing else。

Use these hooks when you need to answer or track a specific prompt of a gateway session (notification someone answers in place); use `on_human_input_request` for surface-neutral "Hermes is waiting on you" signal，which also covers messaging platforms and CLI's in-process prompts but has no answerable id and fires once per `clarify` call。Source: `gateway/session_prompt_hooks.py`。

### Approval Lifecycle

Approval hooks describe dangerous-command approval prompts：

| Hook                     | When it fires                              |
| ------------------------ | ------------------------------------------ |
| `pre_approval_request`   | Before approval request shown or sent。    |
| `post_approval_response` | After user responds or request times out。 |

Common fields include `command`、`description`、`pattern_key`、`pattern_keys`、`session_key` 和 `surface`。

`post_approval_response` also includes `choice`，with values such as `once`、`session`、`always`、`deny`、`timeout` 和 `cancelled` (nobody answered: prompt withdrawn — turn interrupted or ended — or never reached user on CLI)。

Approval hooks observer-only。Plugins cannot pre-answer or veto approvals from these hooks。To prevent tool from reaching approval，use `pre_tool_call` blocking。

### Subagent Lifecycle

Subagent hooks describe delegated child-agent work：

| Hook             | When it fires                              |
| ---------------- | ------------------------------------------ |
| `subagent_start` | A delegated child agent is created。       |
| `subagent_stop`  | A delegated child agent returns or fails。 |

`subagent_start` fields include `parent_session_id`、`parent_turn_id`、`parent_subagent_id`、`child_session_id`、`child_subagent_id`、`child_role` 和 `child_goal`。

`subagent_stop` fields include parent/child session IDs、role/status fields、`child_summary`、`duration_ms` 和 metadata-only `tool_call_history`。Each history entry contains tool name、argument names、bounded side-effect targets、input/output byte counts 和 outcome。URL query strings and fragments removed; raw arguments、prompts、commands、contents、headers 和 results intentionally excluded。

Observers 可以用这些 hooks 来 model nested trajectories，同时保持 child agent execution linked to parent turn that spawned it。

## Payload Safety

Observer payloads designed for telemetry consumers，not raw object access。New consumers should use sanitized API payloads：

- `pre_api_request.request`
- `post_api_request.response`
- `api_request_error.request`
- `api_request_error.error`

Sanitization converts provider objects to JSON-compatible structures，bounds large payloads，redacts sensitive keys，and avoids exposing raw response objects in sanitized fields。

Legacy compatibility fields such as `request_messages`、`conversation_history` 和 `assistant_message` may still be present for existing plugins。New observability consumers should prefer sanitized payloads。

## Performance

Default uninstrumented path should stay cheap。Expensive request/response payload construction gated behind `has_hook(...)`，so Hermes only builds sanitized API telemetry payloads when at least one plugin registered relevant hook。

Plugin authors should preserve this property：

- Register only hooks plugin actually consumes。
- Avoid deep-copying or re-sanitizing already sanitized payloads。
- Keep hook callbacks fast and fail-open。
- Offload network export or batch writes when practical。

## Writing An Observer Plugin

Minimal observer plugin：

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

Use `session_id`、`turn_id`、`api_request_id` 和 `tool_call_id` for span correlation。Use subagent and approval hooks when export format supports nested agent work or security lifecycle events。

## Existing Consumers

official [Langfuse catalog plugin](https://github.com/NousResearch/hermes-official-plugins/tree/main/langfuse) demonstrates direct hook-based observability for turns、provider requests 和 tool calls。

native NeMo Relay SDK integration maps Hermes session、turn、LLM 和 tool lifecycles to Relay。Relay's discovered user and system configuration，或 explicit file selected with `HERMES_NEMO_RELAY_PLUGINS_TOML`，can add [ATOF, ATIF, or OTEL](https://docs.nvidia.com/nemo/relay/configure-plugins/observability/about) exporters and execution middleware; see [Relay shared metrics](relay-shared-metrics.md)。
