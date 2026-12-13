---
title: "Grok — 将编码委托给 xAI Grok Build CLI（功能、PR）"
sidebar_label: "Grok"
description: "将编码委托给 xAI Grok Build CLI（功能、PR）"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Grok

将编码委托给 xAI Grok Build CLI（功能、PR）。

## Skill metadata

|                |                                                                                                                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source         | Optional — install with `hermes skills install official/autonomous-ai-agents/grok`                                                                                                                                                                              |
| Path           | `optional-skills/autonomous-ai-agents/grok`                                                                                                                                                                                                                     |
| Version        | `0.1.1`                                                                                                                                                                                                                                                         |
| Author         | Matt Maximo (MattMaximo), Hermes Agent                                                                                                                                                                                                                          |
| License        | MIT                                                                                                                                                                                                                                                             |
| Platforms      | linux, macos, windows                                                                                                                                                                                                                                           |
| Tags           | `Coding-Agent`, `Grok`, `xAI`, `Code-Review`, `Refactoring`, `Automation`                                                                                                                                                                                       |
| Related skills | [`codex`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-codex.md), [`claude-code`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-claude-code.md), [`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md) |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Grok Build CLI — Hermes 编排指南

通过 Hermes 终端把编码任务委托给 [Grok Build](https://docs.x.ai/build/overview)（xAI 的自主编码 agent CLI，`grok` 命令）。Grok 可以读取文件、写代码、运行 shell 命令、生成子 agent 并管理 git 工作流。它以三种方式运行：交互式 TUI、**无头**（`-p`）和作为 **ACP agent** 通过 JSON-RPC。

这是 `codex` 和 `claude-code` 的第三个兄弟。编排模式几乎相同 — **单次任务优先使用无头 `-p`**，交互式会话使用 PTY。

## When to use

- 构建功能
- 重构
- PR 审查
- 批量 issue 修复
- 任何你本来会用 Codex / Claude Code 但想用 Grok 的任务

## Prerequisites

- **安装（首选）：** `npm install -g @xai-official/grok`
  - 官方安装器 `curl -fsSL https://x.ai/cli/install.sh | bash` 也行，但 `x.ai` 主机在某些环境被 Cloudflare 拦截。npm 路径完全避开该依赖。
- **认证 — SuperGrok / X Premium+ 订阅（主路径）：**
  - 运行一次 `grok login` → 打开浏览器进行 OAuth → 令牌缓存在 `~/.grok/auth.json`。这使用你的 **SuperGrok 或 X Premium+** 订阅（无按 token 的 API 计费）。
  - 通过查找 `~/.grok/auth.json` 或运行便宜的无头冒烟测试检查登录状态：`grok --no-auto-update -p "Say ok."`
  - 在 TUI 中，`/logout` 登出，`/login`（或重新启动）登录。
- **无需 git 仓库** — 与 Codex 不同，Grok 在 git 目录外也能运行（适合临时/一次性任务）。
- **Claude Code / AGENTS.md 零配置兼容** — Grok 自动读取 `CLAUDE.md`、`.claude/`（skills、agents、MCPs、hooks、rules）和 `AGENTS.md` 系列。现有项目上下文直接可用。

> **API 密钥回退（不是此用户的默认）：** Grok 也支持设置 `XAI_API_KEY` 环境变量，通过 `api.x.ai` 按量计费。仅在 `grok login` / SuperGrok 认证不可用时使用。订阅路径（`grok login`）是这里预期的设置。

## Two Orchestration Modes

### Mode 1: Headless (`-p`) — Non-Interactive (PREFERRED)

运行一次性任务，打印结果并退出。无 PTY，无需要导航的交互对话。这是最干净的集成路径 — 类似 `claude -p` 和 `codex exec`。

```
terminal(command="grok --no-auto-update -p 'Add a dark mode toggle to settings'", workdir="/path/to/project", timeout=180)
```

在自动化中始终传递 `--no-auto-update` 以跳过后台更新检查。

**何时使用 headless：**

- 一次性编码任务（修 bug、加功能、重构）
- CI/CD 自动化与脚本
- 使用 `--output-format json` 解析结构化输出
- 任何不需要多轮对话的任务

### Mode 2: Interactive PTY — Multi-Turn TUI Sessions

TUI 是全屏、鼠标交互的应用。用 `pty=true` 驱动。要稳健地监控/输入，使用 tmux（与 `claude-code` 技能相同的模式）。

```
# 在 tmux 会话中启动以便 capture-pane 监控
terminal(command="tmux new-session -d -s grok-work -x 140 -y 40")
terminal(command="tmux send-keys -t grok-work 'cd /path/to/project && grok' Enter")

# 等待启动，然后发送任务
terminal(command="sleep 5 && tmux send-keys -t grok-work 'Refactor the auth module to use JWT' Enter")

# 监控进度
terminal(command="sleep 15 && tmux capture-pane -t grok-work -p -S -50")

# 完成后退出
terminal(command="tmux send-keys -t grok-work '/quit' Enter && sleep 1 && tmux kill-session -t grok-work")
```

**内联输出的 headless 提示：** 如果你想要 TUI 风格输出但不全屏 alt-screen 接管（例如更干净的日志），加 `--no-alt-screen`。纯自动化中，headless `-p` 仍比 TUI 更干净。

## Headless Deep Dive

### Common Flags

| 标志                      | 效果                                                                                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-p, --single <PROMPT>`   | 发送一个提示，无头运行，退出                                                                                                                                      |
| `-m, --model <MODEL>`     | 选择模型                                                                                                                                                          |
| `-s, --session-id <UUID>` | 为新对话分配一个 **新的** 有效 UUID（必须尚不存在）。**不**恢复 — 用 `--resume`/`--continue`。仅在与 `--fork-session` 配对时才与 `--resume`/`--continue` 一起有效 |
| `-r, --resume [<UUID>]`   | 按 UUID 恢复现有会话（省略则最近）                                                                                                                                |
| `-c, --continue`          | 继续当前目录的最近会话                                                                                                                                            |
| `--fork-session`          | 恢复时创建新会话 ID 而非重用原始                                                                                                                                  |
| `--max-turns <N>`         | 限制最大 agent 轮数                                                                                                                                               |
| `--cwd <PATH>`            | 设置工作目录                                                                                                                                                      |
| `--output-format <FMT>`   | `plain`（默认）、`json` 或 `streaming-json`                                                                                                                       |
| `--always-approve`        | 自动批准所有工具执行（`--full-auto` / `--yolo` 等价）                                                                                                             |
| `--no-alt-screen`         | 内联运行，无全屏 TUI 接管                                                                                                                                         |
| `--no-auto-update`        | 跳过后台更新检查（在所有自动化中使用；隐藏自 `--help` 但仍有效）                                                                                                  |

### Output Formats

- `plain` — 人类可读文本（默认）
- `json` — 运行结束时一个 JSON 对象（干净解析结果）
- `streaming-json` — 到达时的换行分隔 JSON 事件

```
# 用于解析的结构化结果
terminal(command="grok --no-auto-update -p 'List all TODO comments in src/' --output-format json", workdir="/project", timeout=120)

# 自主构建时自动批准
terminal(command="grok --no-auto-update --always-approve -p 'Refactor the database layer and run the tests'", workdir="/project", timeout=300)
```

### Background Mode (Long Tasks)

```
# 在后台启动 headless
terminal(command="grok --no-auto-update --always-approve -p 'Refactor the auth module'", workdir="/project", background=true, notify_on_complete=true)
# 返回 session_id

# 监控
process(action="poll", session_id="<id>")
process(action="log", session_id="<id>")

# 需要时终止
process(action="kill", session_id="<id>")
```

对于交互式（TUI）后台会话，使用 `pty=true` + tmux 并用 `tmux capture-pane` 监控，与 `claude-code` / `codex` 技能完全相同。

### Session Continuation

会话按键 **UUID**，而非名称。`--session-id` 为新运行分配一个 _新的_ UUID（它 **不** 恢复）；`--resume` 接受现有会话的 UUID（或省略值以恢复最近）。

```
# 用自分配 UUID 启动会话（必须是有效且未使用的 UUID）
SID=$(uuidgen)
terminal(command="grok --no-auto-update -s $SID -p 'Start refactoring the database layer' --always-approve", workdir="/project", timeout=240)

# 稍后按 UUID 恢复该确切会话
terminal(command="grok --no-auto-update -r $SID -p 'Now add connection pooling' --always-approve", workdir="/project", timeout=180)

# 或仅继续该目录的最近会话（无需 UUID）
terminal(command="grok --no-auto-update -c -p 'What did you change last time?'", workdir="/project", timeout=60)
```

## Read-Only Audit → Markdown Note Pattern

让 Grok 审查本地产物并返回干净的 markdown 笔记（用于 Obsidian 或仓库），而不修改任何东西：

1. 先用 Hermes 工具（`read_file`、`write_file`）准备稳定的输入文件。把相关上下文快照到临时文件，而不是转储原始路径。
2. 无头运行 Grok **不加** `--always-approve`，以便它不能自动写入，并要求 `markdown only, no preamble`。
3. 用 `write_file()` 把 Grok 的 stdout 直接保存到目标笔记。

```
grok --no-auto-update -p "Read ~/.hermes/cache/scratch/current.md and ~/.hermes/cache/scratch/inventory.md. Produce markdown only, no preamble. Output a clean note titled 'Cleanup Review'." --output-format plain
```

**陷阱（与 Claude Code 相同）：** 对于文档重写，模糊的 "rewrite this" 提示可能返回变更摘要而非完整文件。改为：把文件管道进去，并要求 `Return ONLY the full revised markdown document. No intro, no explanation, no code fences. Start immediately with '# Title'.` 在覆盖目标前用 `read_file()` 验证前几行。

## PR Review Patterns

### Quick Review (Headless)

```
terminal(command="cd /path/to/repo && git diff main...feature-branch | grok --no-auto-update -p 'Review this diff for bugs, security issues, and style problems. Be thorough.'", timeout=120)
```

### Clone-to-temp Review (safe, no repo mutation)

```
terminal(command="REVIEW=$(mktemp -d) && git clone https://github.com/user/repo.git $REVIEW && cd $REVIEW && gh pr checkout 42 && grok --no-auto-update -p 'Review the changes vs origin/main. Check bugs, security, race conditions, missing tests.'", pty=true, timeout=300)
```

### Post the review

```
terminal(command="gh pr comment 42 --body '<review text>'", workdir="/path/to/repo")
```

## Parallel Issue Fixing with Worktrees

```
# 创建 worktrees
terminal(command="git worktree add -b fix/issue-78 ~/.hermes/cache/scratch/issue-78 main", workdir="~/project")
terminal(command="git worktree add -b fix/issue-99 ~/.hermes/cache/scratch/issue-99 main", workdir="~/project")

# 在每个中启动 Grok headless（后台）
terminal(command="grok --no-auto-update --always-approve -p 'Fix issue #78: <description>. Commit when done.'", workdir="~/.hermes/cache/scratch/issue-78", background=true, notify_on_complete=true)
terminal(command="grok --no-auto-update --always-approve -p 'Fix issue #99: <description>. Commit when done.'", workdir="~/.hermes/cache/scratch/issue-99", background=true, notify_on_complete=true)

# 监控
process(action="list")

# 完成后：推送并打开 PR
terminal(command="cd ~/.hermes/cache/scratch/issue-78 && git push -u origin fix/issue-78")
terminal(command="gh pr create --repo user/repo --head fix/issue-78 --title 'fix: ...' --body '...'")

# 清理
terminal(command="git worktree remove ~/.hermes/cache/scratch/issue-78", workdir="~/project")
```

## Useful Subcommands & TUI Commands

| 命令                         | 用途                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `grok`                       | 启动交互式 TUI                                                                  |
| `grok -p "query"`            | 无头单次                                                                        |
| `grok login` / `grok logout` | 登录/登出（SuperGrok / X Premium+ OAuth）                                       |
| `grok inspect`               | 显示 Grok 在 cwd 发现的内容：配置来源、指令、skills、plugins、hooks、MCP 服务器 |
| `grok agent stdio`           | 作为 ACP agent 通过 JSON-RPC 运行（用于 IDE/工具集成）                          |
| `grok update`                | 更新 CLI（需要 `x.ai` 主机；自动化中跳过）                                      |

TUI 斜杠命令（仅交互式）：`/model <name>`、`/always-approve`、`/plan`、`/context`、`/compact`、`/resume`、`/sessions`、`/fork`、`/usage`、`/quit`。`Shift+Tab` 循环会话模式（包括 Plan 模式，它阻止写入工具，除会话计划文件外）。

## Config (`~/.grok/config.toml`)

```toml
[cli]
auto_update = false # 持久跳过后台更新检查

[ui]
permission_mode = "ask" # 或 "always-approve" 默认跳过工具提示

[models]
default = "grok-build-0.1"
```

把全局偏好放在 `~/.grok/config.toml`（不是项目范围的 `.grok/config.toml`）。`permission_mode` 取代旧的 `approval_mode` / `yolo = true` 键。

## Pitfalls & Gotchas

1. **认证受订阅门控。** `grok login` 需要 SuperGrok 或 X Premium+ 订阅。如果登录失败或没有 `~/.grok/auth.json`，在回退到 `XAI_API_KEY` 前先确认订阅有效。
2. **不要混淆 Hermes 的 xAI 认证与 `grok` CLI 的认证。** Hermes 的 `x_search` 使用它自己的 xAI OAuth；独立的 `grok` CLI 在 `~/.grok/auth.json` 有单独令牌。工作的 `x_search` **不** 意味着 `grok` 已登录。
3. **自动化中始终传递 `--no-auto-update`** — 否则 Grok 会为更新检查联网（且 `x.ai`/`storage.googleapis.com` 可能不可达）。
4. **优先 npm 安装而非 curl 安装器** — `npm install -g @xai-official/grok` 避开被 Cloudflare 拦截的 `x.ai` 主机。
5. **`--always-approve` 是自主构建开关。** 没有它，headless 运行可能停滞等待工具批准提示。对只读审查/审计工作有意省略它，以便 Grok 不能修改文件。
6. **Headless `-p` 跳过 TUI 对话**；TUI 需要 `pty=true`（+ tmux 监控），就像 Claude Code。
7. **使用 `--no-alt-screen`** 如果你内联运行 TUI 且全屏 alt-screen 接管扭曲了捕获输出。
8. **无需 git 仓库**，但 PR/提交工作流仍需要一个 — 对临时提交任务使用 `mktemp -d && git init`。
9. **用 `tmux kill-session -t <name>` 清理 tmux 会话**。

## Rules for Hermes Agents

1. **单任务优先使用 headless `-p`** — 最干净的集成，通过 `--output-format json` 得到结构化输出。
2. **始终设置 `workdir`**（或 `--cwd`），以便 Grok 针对正确项目。
3. **每次自动化调用都传递 `--no-auto-update`。**
4. **仅当 Grok 应自主写入时使用 `--always-approve`**；只读审查和审计省略。
5. **用 `background=true, notify_on_complete=true` 后台化长任务**，并通过 `process` 工具监控。
6. **多轮交互工作使用 tmux**，并用 `tmux capture-pane -t <session> -p -S -50` 监控。
7. **在依赖认证前验证** — 检查 `~/.grok/auth.json` 或运行便宜的 `grok -p "Say ok."` 冒烟测试；不要假设 Hermes 的 xAI 认证会传递。
8. **向用户报告结果** — 概括 Grok 改了什么以及还剩什么。
