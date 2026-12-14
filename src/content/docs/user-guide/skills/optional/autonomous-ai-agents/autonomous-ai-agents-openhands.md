---
title: "Openhands — 将编码任务委派给 OpenHands CLI（模型无关、LiteLLM）"
sidebar_label: "Openhands"
description: "将编码任务委派给 OpenHands CLI（模型无关、LiteLLM）"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Openhands

将编码任务委派给 OpenHands CLI（模型无关、LiteLLM）。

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

通过 `terminal` 工具将编码任务委派给 [OpenHands CLI](https://github.com/All-Hands-AI/OpenHands)。OpenHands 与具体模型无关，支持任何 LiteLLM 兼容的提供商（OpenAI、Anthropic、OpenRouter、DeepSeek、Ollama、vLLM 等）。

此技能是用于批量或一次性任务委派的无头模式（headless）封装，不会在 Hermes 中使用其交互式文本界面。

## 适用场景

- 用户明确希望将编码任务委派给 OpenHands。
- 用户希望编码智能体运行在非 Anthropic / 非 OpenAI 提供商上（如 DeepSeek、Qwen、Ollama、vLLM、Nous 等）—— 同类技能 `claude-code` 与 `codex` 均绑定单一供应商。
- 需要在工作区（workspace）内执行多步文件编辑和 shell 命令。

对于 Claude 原生场景请优先使用 `claude-code`，OpenAI 原生场景优先使用 `codex`，Hermes 原生子智能体请使用 `delegate_task`。

## 前置条件

1. 安装上游工具（需要 Python 3.12+ 与 `uv`）：

   ```
   terminal(command="uv tool install openhands --python 3.12")
   ```

   验证安装：`openhands --version`（撰写本文时当前版本为 `OpenHands CLI 1.16.0` / `SDK v1.21.0`）。

2. 选择模型并为 `--override-with-envs` 设置环境变量：

   ```
   export LLM_MODEL=openrouter/openai/gpt-4o-mini       # or any LiteLLM slug
   export LLM_API_KEY=$OPENROUTER_API_KEY
   export LLM_BASE_URL=https://openrouter.ai/api/v1     # omit for native OpenAI
   ```

   `LLM_MODEL` 需使用 LiteLLM 的完整标识符（slug）。当提供商为 OpenRouter 时，标识符采用双前缀格式：`openrouter/<vendor>/<model>`（例如 `openrouter/anthropic/claude-sonnet-4.5`）。原生 Anthropic 格式为 `anthropic/claude-sonnet-4-5`，原生 OpenAI 格式为 `openai/gpt-4o-mini`。

3. 禁用启动横幅（banner），避免 JSON 输出前出现 ASCII 字符画：

   ```
   export OPENHANDS_SUPPRESS_BANNER=1
   ```

## 运行方式

始终通过 `terminal` 工具调用。自动化执行时，务必传入 `--headless --json --override-with-envs --exit-without-confirmation`。

### 一次性任务

```
terminal(
  command="OPENHANDS_SUPPRESS_BANNER=1 LLM_MODEL=openrouter/openai/gpt-4o-mini LLM_API_KEY=$OPENROUTER_API_KEY LLM_BASE_URL=https://openrouter.ai/api/v1 openhands --headless --json --override-with-envs --exit-without-confirmation -t 'Add error handling to all API calls in src/'",
  workdir="/path/to/project",
  timeout=600
)
```

### 后台运行长耗时任务

```
terminal(command="<same as above>", workdir="/path/to/project", background=true, notify_on_complete=true)
process(action="poll", session_id="<id>")
process(action="log", session_id="<id>")
```

### 恢复先前的对话

OpenHands 会在结尾输出 `Conversation ID: <32-hex>` 以及提示行 `Hint: openhands --resume <dashed-uuid>`。请使用带连字符的 UUID 格式恢复对话：

```
terminal(
  command="OPENHANDS_SUPPRESS_BANNER=1 LLM_MODEL=... openhands --headless --json --override-with-envs --exit-without-confirmation --resume <dashed-uuid> -t 'Now fix the bug you found'",
  workdir="/path/to/project"
)
```

## 实际参数列表

已对照 `openhands --help`（CLI 1.16.0）核实。未列于下表的选项均非命令行参数——请改用环境变量或配置文件传入。

| 参数                          | 作用                                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `--headless`                  | 无界面模式，需配合 `-t` 或 `-f` 使用。自动批准所有操作（此模式下不支持 `--llm-approve`）。                                                |
| `--json`                      | 输出 JSONL 事件流（需配合 `--headless`）。                                                                                              |
| `-t TEXT`                     | 任务提示词。                                                                                                                            |
| `-f PATH`                     | 从文件读取任务提示词。                                                                                                                  |
| `--resume [ID]`               | 恢复对话。若未指定 ID 则列出最近的对话。                                                                                                |
| `--last`                      | 恢复最近一次对话（需配合 `--resume`）。                                                                                                 |
| `--override-with-envs`        | 应用 `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` 环境变量。若不启用此参数，OpenHands 将读取 `~/.openhands/settings.json` 并忽略环境变量。 |
| `--exit-without-confirmation` | 退出时不显示确认提示框。                                                                                                                |
| `--always-approve` / `--yolo` | 自动批准所有操作（`--headless` 模式下默认启用）。                                                                                       |
| `--llm-approve`               | 基于 LLM 的安全审批机制（仅限交互模式——在无头模式下不可用）。                                                                           |
| `--version` / `-v`            | 打印版本号并退出。                                                                                                                      |

**注意：不存在 `--model`、`--max-iterations`、`--workspace`、`--sandbox` 或 `--sandbox-type` 参数。** 模型通过 `LLM_MODEL` 指定；工作区通过 `terminal` 工具的 `workdir` 参数指定；沙箱/运行时通过 `RUNTIME` 和 `SANDBOX_VOLUMES` 环境变量配置。

## JSON 事件格式

使用 `--json --headless` 时，OpenHands 会输出 JSONL 格式（每行一个 JSON 对象），同时还会穿插少量非 JSON 状态行（如 `Initializing agent...`、`Agent is working`、`Agent finished`、最终摘要框、`Goodbye!`、`Conversation ID:`、`Hint:`）。解析时请筛选以 `{` 开头的行。

顶层的 `kind` 字段用于区分事件类型：

- `MessageEvent` —— 用户或智能体的文本对话轮次。`source` 为 `user` 或 `agent`。
- `ActionEvent` —— 智能体调用了工具。可读取 `tool_name`（如 `file_editor`、`terminal`、`finish`）与 `action.kind`（如 `FileEditorAction`、`TerminalAction`、`FinishAction`）。
- `ObservationEvent` —— 工具执行结果。`observation.is_error` 表示是否出错（成功标志）。`source` 为 `environment`。
- 位于 `ActionEvent` 内部的 `FinishAction` 会在 `action.message` 中携带智能体的最终消息。

CLI 会先输出所有来自 LiteLLM/Authlib 的 stderr 信息——详见下方“常见陷阱”。请仅逐行解析 stdout，并忽略所有不以 `{` 开头的行。

## 常见陷阱

- **每次调用都会输出 LiteLLM 警告。** 由于未安装 `botocore`，CLI 会向 stderr 打印 `bedrock-runtime` 和 `sagemaker-runtime` 警告，同时还有 Authlib 弃用提示。这些属于无害干扰信息而非执行失败，向用户展示前请将 stderr 重定向至 `/dev/null` 或过滤掉。
- **横幅刷屏。** 若未设置 `OPENHANDS_SUPPRESS_BANNER=1`，每次运行开头都会输出多行 `+--+` ASCII 边框的 SDK 宣传横幅。请务必导出该环境变量。
- **自动化场景必须使用 `--override-with-envs`。** 若不传入此参数，OpenHands 会忽略 `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` 并回退读取 `~/.openhands/settings.json`。在全新安装环境下该文件不存在，CLI 会挂起等待首次运行向导配置。
- **模型标识符（slug）遵循 LiteLLM 规范而非提供商规范。** 指向 OpenRouter 时，`openrouter/openai/gpt-4o-mini` 可正常工作，而 `openai/gpt-4o-mini` 则无法工作。原生 Anthropic 为 `anthropic/claude-sonnet-4-5`（连字符），而通过 OpenRouter 调用时为 `openrouter/anthropic/claude-sonnet-4.5`（小数点）。格式写错会直接导致难以排查的 LiteLLM 400 错误。
- **`pip install openhands-ai` 是错误的包。** 那是旧版 V0 SDK。新版 CLI 应通过 `uv tool install openhands --python 3.12` 安装，目前没有官方维护的 conda 包。
- **恢复会话 ID 的格式容易混淆。** CLI 结束时会先后输出 `Conversation ID: f46573d9cfdb45e492ca189bde40019b`（无连字符）和 `Hint: openhands --resume f46573d9-cfdb-45e4-92ca-189bde40019b`（带连字符）。请务必使用带连字符的格式。
- **无头模式不支持 `--llm-approve`。** 如果传入该参数会直接报 argparse 参数解析错误。无头模式固定使用自动批准（always-approve）。
- **上游暂不支持原生 Windows。** OpenHands 官方文档要求在 Windows 上通过 WSL 运行，因此本技能的平台限制为 `[linux, macos]`。
- **`~/.openhands/conversations/<id>/` 目录会持续累积。** 每次运行都会持久化保存执行轨迹（trajectory）。如果大批量运行任务，请注意定期清理。
- **安装体积较大（约 200 个依赖包）。** 请使用 `uv tool install`（独立的虚拟环境）进行安装，以避免与当前项目的依赖发生冲突。

## 验证

```
terminal(
  command="OPENHANDS_SUPPRESS_BANNER=1 LLM_MODEL=openrouter/openai/gpt-4o-mini LLM_API_KEY=$OPENROUTER_API_KEY LLM_BASE_URL=https://openrouter.ai/api/v1 openhands --headless --json --override-with-envs --exit-without-confirmation -t 'Print the string OPENHANDS_OK to stdout via the terminal tool.'",
  workdir="~/.hermes/cache/scratch",
  timeout=120
)
```

如果 JSONL 事件流以包含 `FinishAction` 的事件结尾，且其 `action.message` 中提及 `OPENHANDS_OK`，则表明安装正常。

## 相关资源

- [OpenHands GitHub](https://github.com/All-Hands-AI/OpenHands)
- [OpenHands CLI 命令参考](https://docs.openhands.dev/openhands/usage/cli/command-reference)
- 同类技能：`claude-code`（仅限 Anthropic）、`codex`（仅限 OpenAI）、`opencode`（通过 OpenCode 支持多提供商）、`hermes-agent`（通过 `delegate_task` 调用 Hermes 子智能体）。
