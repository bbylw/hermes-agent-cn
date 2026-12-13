---
title: "Openhands — 将编码委派给 OpenHands CLI（model-agnostic、LiteLLM）"
sidebar_label: "Openhands"
description: "Delegate coding to OpenHands CLI (model-agnostic, LiteLLM)"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Openhands

将编码委派给 OpenHands CLI（model-agnostic、LiteLLM）。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                                                                     |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/autonomous-ai-agents/openhands` 安装                                                                                                                                                                                                                                                                   |
| 路径     | `optional-skills/autonomous-ai-agents/openhands`                                                                                                                                                                                                                                                                                                    |
| 版本     | `0.1.0`                                                                                                                                                                                                                                                                                                                                             |
| 作者     | Tim Koepsel (xzessmedia), Hermes Agent                                                                                                                                                                                                                                                                                                              |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                                                                 |
| 平台     | linux, macos                                                                                                                                                                                                                                                                                                                                        |
| 标签     | `Coding-Agent`、`OpenHands`、`Model-Agnostic`、`LiteLLM`                                                                                                                                                                                                                                                                                            |
| 相关技能 | [`claude-code`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-claude-code.md)、[`codex`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-codex.md)、[`opencode`](../../optional/autonomous-ai-agents/autonomous-ai-agents-opencode.md)、[`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# OpenHands CLI

通过 `terminal` tool 把 coding tasks 委派给 [OpenHands CLI](https://github.com/All-Hands-AI/OpenHands)。OpenHands model-agnostic：任何 LiteLLM-supported provider（OpenAI、Anthropic、OpenRouter、DeepSeek、Ollama、vLLM 等）。

此 skill 是 batch / one-shot delegation 的 headless-mode wrapper。interactive textual UI 不从 Hermes 使用。

## When to Use

- 用户想 coding task specifically 委派给 OpenHands。
- 用户想 coding agent 能跑在 non-Anthropic / non-OpenAI provider（DeepSeek、Qwen、Ollama、vLLM、Nous 等）—— sibling skills `claude-code` 与 `codex` 绑定 single vendor。
- workspace 内 multi-step file edits + shell commands。

Claude-native 优先 `claude-code`。OpenAI-native 优先 `codex`。Hermes-native subagents 用 `delegate_task`。

## Prerequisites

1. 安装 upstream（需要 Python 3.12+ 与 `uv`）：

   ```
   terminal(command="uv tool install openhands --python 3.12")
   ```

   Verify：`openhands --version`（currently `OpenHands CLI 1.16.0` / `SDK v1.21.0` at time of writing）。

2. 选 model 并为 `--override-with-envs` 设 env vars：

   ```
   export LLM_MODEL=openrouter/openai/gpt-4o-mini       # or any LiteLLM slug
   export LLM_API_KEY=$OPENROUTER_API_KEY
   export LLM_BASE_URL=https://openrouter.ai/api/v1     # omit for native OpenAI
   ```

   `LLM_MODEL` 用 LiteLLM 的 full slug。provider 是 OpenRouter 时 slug doubly-prefixed：`openrouter/<vendor>/<model>`（例如 `openrouter/anthropic/claude-sonnet-4.5`）。native Anthropic：`anthropic/claude-sonnet-4-5`。native OpenAI：`openai/gpt-4o-mini`。

3. Suppress startup banner so JSON output 不 precede ASCII art：

   ```
   export OPENHANDS_SUPPRESS_BANNER=1
   ```

## How to Run

始终通过 `terminal` tool invoke。automation 始终 pass `--headless --json --override-with-envs --exit-without-confirmation`。

### One-shot task

```
terminal(
  command="OPENHANDS_SUPPRESS_BANNER=1 LLM_MODEL=openrouter/openai/gpt-4o-mini LLM_API_KEY=$OPENROUTER_API_KEY LLM_BASE_URL=https://openrouter.ai/api/v1 openhands --headless --json --override-with-envs --exit-without-confirmation -t 'Add error handling to all API calls in src/'",
  workdir="/path/to/project",
  timeout=600
)
```

### Background for long tasks

```
terminal(command="<same as above>", workdir="/path/to/project", background=true, notify_on_complete=true)
process(action="poll", session_id="<id>")
process(action="log", session_id="<id>")
```

### Resume a previous conversation

OpenHands prints `Conversation ID: <32-hex>` 与 final 的 `Hint: openhands --resume <dashed-uuid>` line。用 dashed form resume：

```
terminal(
  command="OPENHANDS_SUPPRESS_BANNER=1 LLM_MODEL=... openhands --headless --json --override-with-envs --exit-without-confirmation --resume <dashed-uuid> -t 'Now fix the bug you found'",
  workdir="/path/to/project"
)
```

## Real Flag List

Verified against `openhands --help`（CLI 1.16.0）。Anything not in this table is not a flag——pass via env var 或 settings file。

| Flag                          | Effect                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `--headless`                  | No UI，requires `-t` or `-f`。Auto-approves all actions（no `--llm-approve` in this mode）。                                          |
| `--json`                      | JSONL event stream（requires `--headless`）。                                                                                         |
| `-t TEXT`                     | Task prompt。                                                                                                                         |
| `-f PATH`                     | Read task from file。                                                                                                                 |
| `--resume [ID]`               | Resume conversation。No ID → list recent。                                                                                            |
| `--last`                      | Resume most recent（with `--resume`）。                                                                                               |
| `--override-with-envs`        | Apply `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` env vars。Without this，OpenHands 用 `~/.openhands/settings.json` 并 ignores env。 |
| `--exit-without-confirmation` | Don't show "are you sure" exit dialog。                                                                                               |
| `--always-approve` / `--yolo` | Auto-approve every action（default in `--headless`）。                                                                                |
| `--llm-approve`               | LLM-based security gate（interactive only——does NOT work in headless）。                                                              |
| `--version` / `-v`            | Print version and exit。                                                                                                              |

**There is no `--model`、`--max-iterations`、`--workspace`、`--sandbox`、`--sandbox-type` flag。** Model 是 `LLM_MODEL`。Workspace 是 `terminal` tool 的 `workdir`。Sandbox / runtime 是 `RUNTIME` 与 `SANDBOX_VOLUMES` env vars。

## JSON Event Schema

With `--json --headless`，OpenHands emits JSONL——one JSON object per line，plus a handful of non-JSON status lines（`Initializing agent...`、`Agent is working`、`Agent finished`、final summary box、`Goodbye!`、`Conversation ID:`、`Hint:`）。Filter for lines starting with `{`。

Top-level `kind` field discriminates events：

- `MessageEvent` — user / agent text turn。`source` is `user` or `agent`。
- `ActionEvent` — agent picked a tool。Read `tool_name`（`file_editor`、`terminal`、`finish`）与 `action.kind`（`FileEditorAction`、`TerminalAction`、`FinishAction`）。
- `ObservationEvent` — tool result。`observation.is_error` is success flag。`source` is `environment`。
- `FinishAction` inside an `ActionEvent` carries agent's final message in `action.message`。

cli prints all stderr from LiteLLM/Authlib first——see Pitfalls。Parse only stdout，line by line，ignoring lines that don't start with `{`。

## Pitfalls

- **LiteLLM warnings on every invocation。** CLI prints `bedrock-runtime` 与 `sagemaker-runtime` warnings to stderr because `botocore` isn't installed。Plus Authlib deprecation。These are noise，not failures。Pipe stderr to `/dev/null` 或 filter out before showing user。
- **Banner spam。** Without `OPENHANDS_SUPPRESS_BANNER=1`，every run starts with multi-line `+--+` ASCII box advertising SDK。Always export it。
- **`--override-with-envs` is mandatory for automation。** Without it，OpenHands ignores `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` 并 falls back to `~/.openhands/settings.json`。fresh install 这个 file 不存在且 CLI hangs waiting for first-run setup。
- **Model slug 是 LiteLLM's，不是 provider's。** `openrouter/openai/gpt-4o-mini` works；`openai/gpt-4o-mini` while pointed at OpenRouter does not。`anthropic/claude-sonnet-4-5`（hyphen）是 native Anthropic；`openrouter/anthropic/claude-sonnet-4.5`（dot）是 via OpenRouter。Get it wrong → cryptic LiteLLM 400。
- **`pip install openhands-ai` 是 wrong package。** That's legacy V0 SDK。New CLI 是 `uv tool install openhands --python 3.12`。No maintained conda package。
- **Resume ID format is fiddly。** CLI ends with `Conversation ID: f46573d9cfdb45e492ca189bde40019b`（no dashes）then `Hint: openhands --resume f46573d9-cfdb-45e4-92ca-189bde40019b`（with dashes）。Use dashed form。
- **Headless ignores `--llm-approve`。** If you pass it，得到 argparse error。Headless mode hardcodes always-approve。
- **No Windows support upstream。** OpenHands docs require WSL on Windows。此 skill gated `[linux, macos]` accordingly。
- **`~/.openhands/conversations/<id>/` accumulates。** Each run persists trajectory。Clean it up if running batches。
- **Heavy install（~200 packages）。** Use `uv tool install`（isolated venv）to avoid dependency conflicts with active project。

## Verification

```
terminal(
  command="OPENHANDS_SUPPRESS_BANNER=1 LLM_MODEL=openrouter/openai/gpt-4o-mini LLM_API_KEY=$OPENROUTER_API_KEY LLM_BASE_URL=https://openrouter.ai/api/v1 openhands --headless --json --override-with-envs --exit-without-confirmation -t 'Print the string OPENHANDS_OK to stdout via the terminal tool.'",
  workdir="~/.hermes/cache/scratch",
  timeout=120
)
```

如果 JSONL stream ends with `FinishAction` whose `action.message` mentions `OPENHANDS_OK`，install working。

## Related

- [OpenHands GitHub](https://github.com/All-Hands-AI/OpenHands)
- [OpenHands CLI command reference](https://docs.openhands.dev/openhands/usage/cli/command-reference)
- Sibling skills：`claude-code`（Anthropic-only）、`codex`（OpenAI-only）、`opencode`（multi-provider via OpenCode）、`hermes-agent`（Hermes subagents via `delegate_task`）。
