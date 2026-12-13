---
title: "Opencode — 将编码委派给 OpenCode CLI（功能、PR review）"
sidebar_label: "Opencode"
description: "Delegate coding to OpenCode CLI (features, PR review)"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Opencode

将编码委派给 OpenCode CLI（功能、PR review）。

[Hermes Agent vs OpenCode](https://hermesagent.com/compare/opencode) 的完整对照。

## 技能元数据

|          |                                                                                                                                                                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/autonomous-ai-agents/opencode` 安装                                                                                                                                                                                |
| 路径     | `optional-skills/autonomous-ai-agents/opencode`                                                                                                                                                                                                                 |
| 版本     | `1.2.0`                                                                                                                                                                                                                                                         |
| 作者     | Hermes Agent                                                                                                                                                                                                                                                    |
| 许可证   | MIT                                                                                                                                                                                                                                                             |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                           |
| 标签     | `Coding-Agent`、`OpenCode`、`Autonomous`、`Refactoring`、`Code-Review`                                                                                                                                                                                          |
| 相关技能 | [`claude-code`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-claude-code.md)、[`codex`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-codex.md)、[`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# OpenCode CLI

用 [OpenCode](https://opencode.ai) 作为由 Hermes terminal/process tools 编排的 autonomous coding worker。OpenCode 是 provider-agnostic、open-source 的 AI coding agent，带 TUI 与 CLI。

## 何时使用

- 用户明确要求用 OpenCode
- 想让外部 coding agent 实现/重构/审查代码
- 需要 long-running coding sessions 与进度检查
- 想在 isolated workdirs/worktrees 中并行执行任务

## 前置条件

- OpenCode 已安装：`npm i -g opencode-ai@latest` 或 `brew install anomalyco/tap/opencode`
- Auth 已配置：`opencode auth login` 或设置 provider env vars（OPENROUTER_API_KEY 等）
- 验证：`opencode auth list` 应至少显示一个 provider
- 代码任务需要 Git repository（推荐）
- 交互式 TUI sessions 需 `pty=true`

## Binary Resolution（重要）

Shell environments 可能解析到不同的 OpenCode binaries。如果 terminal 与 Hermes 行为不同，检查：

```
terminal(command="which -a opencode")
terminal(command="opencode --version")
```

需要时 pin 显式 binary path：

```
terminal(command="$HOME/.opencode/bin/opencode run '...'", workdir="~/project", pty=true)
```

## One-Shot Tasks

bounded、non-interactive tasks 用 `opencode run`：

```
terminal(command="opencode run 'Add retry logic to API calls and update tests'", workdir="~/project")
```

用 `-f` 附加 context files：

```
terminal(command="opencode run 'Review this config for security issues' -f config.yaml -f .env.example", workdir="~/project")
```

用 `--thinking` 显示 model thinking：

```
terminal(command="opencode run 'Debug why tests fail in CI' --thinking", workdir="~/project")
```

强制指定 model：

```
terminal(command="opencode run 'Refactor auth module' --model openrouter/anthropic/claude-sonnet-4", workdir="~/project")
```

## Interactive Sessions（Background）

需要多次交换的 iterative work，启动 TUI 在 background：

```
terminal(command="opencode", workdir="~/project", background=true, pty=true)
# 返回 session_id

# 发送 prompt
process(action="submit", session_id="<id>", data="Implement OAuth refresh flow and add tests")

# 监控进度
process(action="poll", session_id="<id>")
process(action="log", session_id="<id>")

# 发送 follow-up 输入
process(action="submit", session_id="<id>", data="Now add error handling for token expiry")

# 优雅退出 — Ctrl+C
process(action="write", session_id="<id>", data="\x03")
# 或直接 kill 进程
process(action="kill", session_id="<id>")
```

**重要：** 不要用 `/exit`——它不是有效 OpenCode 命令，反而会打开 agent selector dialog。用 Ctrl+C（`\x03`）或 `process(action="kill")` 退出。

### TUI Keybindings

| Key        | Action                         |
| ---------- | ------------------------------ |
| `Enter`    | 提交消息（必要时按两次）       |
| `Tab`      | 在 agents 间切换（build/plan） |
| `Ctrl+P`   | 打开 command palette           |
| `Ctrl+X L` | 切换 session                   |
| `Ctrl+X M` | 切换 model                     |
| `Ctrl+X N` | 新 session                     |
| `Ctrl+X E` | 打开 editor                    |
| `Ctrl+C`   | 退出 OpenCode                  |

### Resuming Sessions

退出后 OpenCode 打印 session ID。恢复：

```
terminal(command="opencode -c", workdir="~/project", background=true, pty=true)  # 继续 last session
terminal(command="opencode -s ses_abc123", workdir="~/project", background=true, pty=true)  # specific session
```

## Common Flags

| Flag                     | 用途                                   |
| ------------------------ | -------------------------------------- |
| `run 'prompt'`           | one-shot 执行并退出                    |
| `--continue` / `-c`      | 继续 last OpenCode session             |
| `--session <id>` / `-s`  | 继续 specific session                  |
| `--agent <name>`         | 选择 OpenCode agent（build 或 plan）   |
| `--model provider/model` | 强制 specific model                    |
| `--format json`          | machine-readable output/events         |
| `--file <path>` / `-f`   | 附加 file(s) 到消息                    |
| `--thinking`             | 显示 model thinking blocks             |
| `--variant <level>`      | reasoning effort（high、max、minimal） |
| `--title <name>`         | 命名 session                           |
| `--attach <url>`         | 连接到 running opencode server         |

## Procedure

1. 验证 tool readiness：
   - `terminal(command="opencode --version")`
   - `terminal(command="opencode auth list")`
2. bounded tasks 用 `opencode run '...'`（不需要 pty）。
3. iterative tasks 启动 `opencode` with `background=true, pty=true`。
4. long tasks 用 `process(action="poll"|"log")` 监控。
5. OpenCode 请求输入时，通过 `process(action="submit", ...)` 响应。
6. 用 `process(action="write", data="\x03")` 或 `process(action="kill")` 退出。
7. 向用户总结 file changes、test results 与 next steps。

## PR Review Workflow

OpenCode 有 built-in PR command：

```
terminal(command="opencode pr 42", workdir="~/project", pty=true)
```

或在临时 clone 中隔离 review：

```
terminal(command="REVIEW=$(mktemp -d) && git clone https://github.com/user/repo.git $REVIEW && cd $REVIEW && opencode run 'Review this PR vs main. Report bugs, security risks, test gaps, and style issues.' -f $(git diff origin/main --name-only | head -20 | tr '\n' ' ')", pty=true)
```

## Parallel Work Pattern

用 separate workdirs/worktrees 避免 collisions：

```
terminal(command="opencode run 'Fix issue #101 and commit'", workdir="~/.hermes/cache/scratch/issue-101", background=true, pty=true)
terminal(command="opencode run 'Add parser regression tests and commit'", workdir="~/.hermes/cache/scratch/issue-102", background=true, pty=true)
process(action="list")
```

## Session & Cost Management

列出 past sessions：

```
terminal(command="opencode session list")
```

检查 token usage 与 costs：

```
terminal(command="opencode stats")
terminal(command="opencode stats --days 7 --models anthropic/claude-sonnet-4")
```

## Pitfalls

- 交互式 `opencode`（TUI）sessions 需要 `pty=true`。`opencode run` 不需要 pty。
- `/exit` 不是有效命令——它打开 agent selector。用 Ctrl+C 退出 TUI。
- PATH mismatch 可能选到 wrong OpenCode binary/model config。
- OpenCode 看起来卡住时，kill 前先 inspect logs：
  - `process(action="log", session_id="<id>")`
- 避免在 parallel OpenCode sessions 间共享一个 working directory。
- 在 TUI 中 Enter 可能需要按两次提交（一次 finalize text，一次 send）。

## Verification

Smoke test：

```
terminal(command="opencode run 'Respond with exactly: OPENCODE_SMOKE_OK'")
```

Success criteria：

- 输出包含 `OPENCODE_SMOKE_OK`
- 命令退出无 provider/model errors
- 代码任务：预期 files changed 与 tests pass

## Rules

1. 优先 `opencode run` 做 one-shot automation——更简单，不需要 pty。
2. 仅在需要迭代时用交互式 background mode。
3. 始终将 OpenCode sessions scope 到单个 repo/workdir。
4. long tasks 从 `process` logs 提供进度更新。
5. 报告 concrete outcomes（files changed、tests、remaining risks）。
6. 用 Ctrl+C 或 kill 退出交互式 sessions，永远不要 `/exit`。
