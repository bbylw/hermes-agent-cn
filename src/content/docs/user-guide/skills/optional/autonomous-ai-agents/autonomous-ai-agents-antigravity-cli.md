---
title: "Antigravity Cli — 操作 Antigravity CLI (agy)：插件、认证与沙箱"
sidebar_label: "Antigravity Cli"
description: "操作 Antigravity CLI (agy)：插件、认证与沙箱"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Antigravity Cli

操作 Antigravity CLI (agy)：插件、认证与沙箱。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/autonomous-ai-agents/antigravity-cli` 安装                                                                                                                                                                                                                                                      |
| 路径     | `optional-skills/autonomous-ai-agents/antigravity-cli`                                                                                                                                                                                                                                                                                      |
| 版本     | `0.2.0`                                                                                                                                                                                                                                                                                                                                     |
| 作者     | Tony Simons (asimons81), Hermes Agent                                                                                                                                                                                                                                                                                                       |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                                                         |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                                                                                                       |
| 标签     | `Coding-Agent`, `Antigravity`, `CLI`, `Auth`, `Plugins`, `Sandbox`                                                                                                                                                                                                                                                                          |
| 相关技能 | [`grok`](../../optional/autonomous-ai-agents/autonomous-ai-agents-grok.md), [`codex`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-codex.md), [`claude-code`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-claude-code.md), [`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Antigravity CLI (`agy`)

Antigravity CLI（以 `agy` 调用）的操作指南。请通过 Hermes 的 `terminal` 工具运行所有 `agy` 命令，并使用 `read_file` 查看其配置和日志。本技能仅提供参考资料与操作流程，不封装任何网络 API，因此无需在 Hermes 本身进行身份认证。

## 适用场景

- 安装、更新或冒烟测试 `agy` 二进制文件
- 执行非交互式的 `agy --print` / `agy -p` 单次任务
- 排查 Antigravity 的认证、沙箱、权限或插件状态问题
- 读取 Antigravity 的设置、快捷键绑定、对话记录或日志

## 心智模型

Antigravity 包含两个层级，务必将它们区分清楚，否则会导致操作指导出错：

1. **Shell 包装命令** — `agy help`、`agy install`、`agy plugin`、`agy update`、`agy changelog`。这些命令通过 `terminal` 工具运行。
2. **会话内交互式斜杠命令** — `/config`、`/permissions`、`/skills`、`/agents` 等。这些命令仅在运行中的 `agy` TUI 会话内部有效，不能作为 Shell 包装命令直接执行。

`agy help` 显示的是 Shell 包装命令界面，**而非**会话内斜杠命令。

## 前置条件

- `PATH` 中需包含 `agy` 二进制文件。可通过 `terminal` 工具验证：`command -v agy && agy --version`。
- 本技能无需环境变量或 API 密钥——Antigravity 会通过操作系统密钥环或浏览器登录自行管理认证（参见下文“认证行为”）。

## 运行方式

所有 `agy` 命令都应通过 `terminal` 工具调用。示例：

```
terminal(command="agy --version")
terminal(command="agy help")
terminal(command="agy plugin list")
terminal(command="agy --print 'Summarize the repo in 3 bullets'", workdir="/path/to/project")
```

如需交互式多轮 TUI 会话，请使用 `pty=true` 启动 `agy`（并配合 tmux 进行画面捕获与监控），其模式与 `codex` / `claude-code` 技能相同。对于单次冒烟测试和脚本化提示词，优先使用 `agy --print`（非交互模式）。

如需查看 Antigravity 自身的文件，请对下文“核心路径”中的路径使用 `read_file`——不要在终端中使用 `cat` 读取。

## 委派模式

`agy` 与 `codex` / `claude-code` 同属于编程智能体后端，因此适用相同的委派模式。当需要将实际工作（功能开发、缺陷修复、代码审查、交叉复核等）交给 Antigravity 而不仅仅是做冒烟测试时，可采用以下方式。

### 单次执行（适用于脚本化提示词和交叉复核）

```
terminal(command="agy -p 'Review this diff for bugs and security issues' --model 'Gemini 3.1 Pro (High)'", workdir="/path/to/repo", timeout=300)
```

`-p` 为非交互模式：它会执行提示词并在完成后退出。可通过 `--model` 指定模型引擎（运行 `agy models` 查看精确的模型显示名称，例如 `'Gemini 3.1 Pro (High)'`、`'Claude Opus 4.6 (Thinking)'`）。可使用可重复的 `--add-dir` 参数添加额外的上下文根目录。

### 长时 / 有界运行（测试、构建、多文件修改）

放到后台运行并在完成后接收通知，做法与 `codex` 技能一致：

```
terminal(command="agy -p 'Implement the change described in TASK.md and run the tests' --dangerously-skip-permissions", workdir="/path/to/repo", background=true, notify_on_complete=true)
# then: process(action="poll"/"log"/"wait", session_id=<id>)
```

### 交互式多轮对话（PTY + tmux）

如需多轮对话式会话，可在 `pty=true` 下启动 `agy -i`（或直接运行 `agy`），并配合 tmux 的 `capture-pane` / `send-keys`，具体模式与 `codex` / `claude-code` 技能文档中的说明完全一致。后续可通过 `--continue` / `-c` 或指定 `--conversation <id>` 恢复会话。

### 并行实例（批量子任务 / worktree 扇出）

为每个任务创建一个 git worktree，并在每个目录中后台启动独立的 `agy -p` 实例，最后汇总结果——这与 `codex` 技能批量修复问题时使用的 worktree 扇出模式相同。并发度应控制在机器性能和你的代码审查能力可承受的范围内。

### 输出格式与运行上限注意事项（与 Claude Code 的差异）

- `agy -p` 仅返回**纯文本**——**没有 `--output-format json`**，也没有包含 `session_id` / 费用 / 轮次数的结果封装结构。请直接解析 stdout，不要期待 JSON 对象。
- **没有 `--max-turns`** 参数。print 模式的运行时间由 **`--print-timeout`** 控制（默认 `5m`）。对于长任务可适当调高，例如 `--print-timeout 20m`，并同步配置 `terminal` 的 `timeout=` 参数，以免外层调用提前中断任务。

### 编排边界

Antigravity 是**执行后端（worker execution backend）或第三方审查者**——属于任务执行智能体/配置自身掌握的执行细节，而**不是**一等编排原语（first-class orchestration primitive）。不要在看板上将 `agy` 单独列为卡片，也不要把它当作协调层；请按常规任务图路由工作，由被指派的执行者自行决定选择 `agy`（或 codex / claude-code / 直接工具）作为实现手段。仅当用户明确要求、某执行者配置为封装调用它，或者需要用 Gemini 系列模型对其他智能体的方案或 diff 进行交叉验证时，才显式使用它。

## 核心路径

- 二进制文件 / 入口：`agy`
- 应用数据目录：`~/.gemini/antigravity-cli/`
- 设置文件：`~/.gemini/antigravity-cli/settings.json`
- 快捷键绑定文件：`~/.gemini/antigravity-cli/keybindings.json`
- 日志：`~/.gemini/antigravity-cli/log/cli-*.log`
- 对话记录：`~/.gemini/antigravity-cli/conversations/`
- Brain 产物：`~/.gemini/antigravity-cli/brain/`
- 历史记录：`~/.gemini/antigravity-cli/history.jsonl`
- 插件暂存目录：`~/.gemini/antigravity-cli/plugins/<plugin_name>/`

## 快速参考

### 包装命令

- `agy changelog`
- `agy help`
- `agy install`
- `agy plugin` / `agy plugins`
- `agy update`

### 常用参数

- `--add-dir`
- `--continue` / `-c`
- `--conversation`
- `--dangerously-skip-permissions`
- `--print` / `-p`
- `--print-timeout`
- `--prompt`
- `--prompt-interactive` / `-i`
- `--sandbox`
- `--log-file`
- `--version`

### 插件子命令（`agy plugin --help`）

- `list`、`import [source]`、`install <target>`、`uninstall <name>`、`enable <name>`、`disable <name>`、`validate [path]`、`link <mp> <target>`、`help`

### 安装参数（`agy install --help`）

- `--dir`、`--skip-aliases`、`--skip-path`

### 会话内斜杠命令

- **对话控制：**`/resume`（`/switch`）、`/rewind`（`/undo`）、`/rename <name>`、`/clear`、`/fork`、`/reset`、`/new`
- **设置与工具：**`/config`、`/settings`、`/permissions`、`/model`、`/keybindings`、`/statusline`、`/tasks`、`/skills`、`/mcp`、`/open <path>`、`/usage`、`/logout`、`/agents`
- **提示词辅助：**`@` 路径自动补全、`esc esc` 清空提示词（未处于流式输出时）、`!` 直接运行终端命令、`?` 打开帮助

## 设置与权限

### 常见设置键（`settings.json`）

- `allowNonWorkspaceAccess`
- `colorScheme`
- `permissions.allow`
- `trustedWorkspaces`

### 权限模式

`request-review`、`always-proceed`、`strict`、`proceed-in-sandbox`。

### 沙箱行为

- `enableTerminalSandbox` 是 `settings.json` 中的一个布尔值；默认为 `false`。
- 启动时传入的覆盖参数（`--sandbox`、`--dangerously-skip-permissions`）可在当前会话中覆盖持久化设置。

## 认证行为

- CLI 会优先尝试使用操作系统的安全密钥环。
- 如果没有已保存的会话，则会回退到基于浏览器的 Google 登录流程。
- 在本地环境中会打开默认浏览器；在 SSH 环境下会打印授权 URL，并等待你将授权码粘贴回终端。
- `/logout` 会清除已保存的凭据。

## 插件

- 插件暂存在 `~/.gemini/antigravity-cli/plugins/<plugin_name>/` 目录下。
- 插件可以打包技能（skills）、智能体（agents）、规则（rules）、MCP 服务器以及钩子（hooks）。
- `agy plugin list` 返回“无已导入插件”属于正常的空状态。

## 常见陷阱

- `agy help` 显示的是包装命令，而不是交互式斜杠命令。
- `agy --version` 是安全的非交互式版本检查方式；`agy version` 是交互式的，在没有真实 TTY 时可能会失败。
- 排查失败问题的第一处切入点：`~/.gemini/antigravity-cli/log/cli-*.log`（使用 `read_file` 读取）。
- 不要混淆持久化 JSON 设置与启动时的命令行覆盖参数。
- `~/.gemini/antigravity-cli/bin/agentapi` 是指向 `agy agentapi` 的轻量级包装脚本。
- 在 WSL 环境中，令牌存储基于文件系统，因此认证问题通常是本地文件或会话状态问题，而不只是浏览器问题。
- 工作区标识可能取决于启动目录以及 `.antigravitycli` 项目标记文件。
- `agy -p` 仅打印纯文本——没有 `--output-format json`，也没有结果封装结构。不要尝试从中解析 JSON 对象（这与 `claude-code` 不同）。
- 限制 print 模式运行的上限应使用 `--print-timeout`（默认 `5m`），而不是 `--max-turns`（`agy` 不存在该参数）。

## 验证步骤

通过 `terminal` 工具确认安装真实有效且可正常使用（读取文件请使用 `read_file`）：

1. `terminal(command="command -v agy")`
2. `terminal(command="agy --version")`
3. `terminal(command="agy help")`
4. `terminal(command="agy plugin list")`
5. 对 `~/.gemini/antigravity-cli/settings.json` 执行 `read_file`
6. 对最新的 `~/.gemini/antigravity-cli/log/cli-*.log` 执行 `read_file`
7. 如有需要，对 `~/.gemini/antigravity-cli/keybindings.json` 执行 `read_file`

## 辅助文件

- `references/cli-docs.md` — 摘自入门指南、用法及功能文档的精简笔记。
