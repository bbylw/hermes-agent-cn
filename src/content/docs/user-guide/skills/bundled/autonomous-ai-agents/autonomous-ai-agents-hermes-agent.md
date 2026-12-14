---
title: "Hermes Agent — 使用、配置与扩展 Hermes Agent"
sidebar_label: "Hermes Agent"
description: "使用、配置、定制主题、扩展并编排 Hermes Agent"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Hermes Agent

使用、配置、定制主题、扩展并编排 Hermes Agent。

## Skill 元数据

|          |                                                                                                                                                                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 内置（默认安装）                                                                                                                                                                                                                                                                       |
| 路径     | `skills/autonomous-ai-agents/hermes-agent`                                                                                                                                                                                                                                             |
| 版本     | `3.2.0`                                                                                                                                                                                                                                                                                |
| 作者     | Hermes Agent + Teknium                                                                                                                                                                                                                                                                 |
| 许可证   | MIT                                                                                                                                                                                                                                                                                    |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                                                  |
| 标签     | `hermes`, `setup`, `configuration`, `multi-agent`, `spawning`, `cli`, `gateway`, `bots`, `bot-mode`, `features`, `themes`, `skins`, `desktop-plugins`, `tui-widgets`, `petdex`, `development`                                                                                          |
| 相关技能 | [`claude-code`](/user-guide/skills/bundled/autonomous-ai-agents/autonomous-ai-agents-claude-code), [`codex`](/user-guide/skills/bundled/autonomous-ai-agents/autonomous-ai-agents-codex), [`opencode`](/user-guide/skills/optional/autonomous-ai-agents/autonomous-ai-agents-opencode) |

## 参考：当前 SKILL.md 英文原文

:::info
以下定义由当前 SKILL.md 生成，保留英文原文以与 agent 实际加载的指令一致。旧版译文中的 pip 安装和 Windows 测试绕过方案已移除；开发与测试请按原文链接读取当前 contributor-guide 和 windows-quirks 参考。
:::

# Hermes Agent

Hermes Agent 是由 Nous Research 推出的开源 AI 智能体框架，可运行在终端、原生桌面应用、消息平台以及 IDE 中。它与 Claude Code（Anthropic）、Codex（OpenAI）和 OpenClaw 同属一类——都是通过工具调用与系统交互的自主编程与任务执行智能体。Hermes 支持任意 LLM 提供商（包括 OpenRouter、Anthropic、OpenAI、Google、DeepSeek、xAI、本地模型以及其他 20 多种提供商），并可运行在 Linux、macOS、Windows 和 WSL 上。

Hermes 的独特之处：

- **通过技能实现自我改进** —— Hermes 会从经验中学习，将可复用的流程保存为技能，并在后续会话中加载使用。
- **跨会话持久化记忆** —— 能够记住你的身份、偏好、环境详情以及总结的经验教训，并支持可插拔的记忆后端。
- **多平台 Gateway** —— 同一个智能体可运行在 Telegram、Discord、Slack、WhatsApp、iMessage、Signal、Matrix、Teams、Email 以及十余个其他平台上，且不仅能聊天，还拥有完整的工具调用权限。
- **多种交互界面** —— 同一个智能体核心同时驱动 CLI、Ink TUI、原生 Electron 桌面应用、浏览器 Webapp、Web 控制台，以及面向 IDE（VS Code / Zed / JetBrains）的 ACP 服务器。
- **与提供商解耦** —— 可在工作流中途切换模型和提供商；凭证池会在多个 API 密钥之间自动轮换。
- **多配置文件（Profiles）** —— 运行多个相互独立的 Hermes 实例，各自拥有隔离的配置、会话、技能和记忆。
- **可扩展且可定制主题** —— 支持插件、MCP 服务器、自定义工具、Webhook 触发器、Cron 定时任务、可作用于所有界面的皮肤、桌面应用 UI 插件、TUI 微件以及桌面宠物吉祥物。

**本技能是一个总览入口。** 正文涵盖身份定位、快速开始、派生/编排以及硬性不变量。其余所有内容均位于参考文件中——**在回答之前请先加载对应的参考文件（见下文）**；不要仅凭正文内容回答细节问题。

**文档：** https://hermesagent.com/docs/

## 适用范围与核验

本技能是一份简明的操作指南，而非涵盖 Hermes 全部功能的完整权威来源。如果某项 Hermes 功能、命令或设置未在此处或参考文件中提及，请勿将其视为“不存在”的依据。在给出否定回答前，请先查阅实时代码仓库和官方文档。

推荐按开销从低到高的顺序核验以下目标：

- **每一项已发布功能的单行索引：https://hermesagent.com/docs/llms.txt。** 遇到任何“Hermes 能否实现 X？”或“如何实现 X？”的问题时，都应先从这里开始查找——它为整套文档建立了索引，并附有解答该问题页面的链接。该文件在每次构建时根据文档目录树生成，因此永远不会落后于产品版本。可使用 `web_extract` 获取它，或在关闭网页工具时运行 `curl -s https://hermesagent.com/docs/llms.txt`。合并为单个文件的完整文档集位于 `/docs/llms-full.txt`。
- CLI 命令：`hermes --help`、`hermes <command> --help` 以及 `hermes_cli/main.py`
- 源码仓库：https://github.com/NousResearch/hermes-agent

切勿凭记忆回答“Hermes 做不到这一点”。Hermes 实际提供的功能远多于本技能正文所描述的内容，设立索引正是为了确保任何否定回答都可以随时核查。

## 快速开始

```bash
# Install (shell installer — bootstraps PM, Python, dependencies, and the launcher)
curl -fsSL https://hermesagent.com/install.sh | bash

# Interactive chat (default surface; set display.interface: tui to launch the Ink TUI instead)
hermes

# Single query
hermes chat -q "What is the capital of France?"

# Setup wizard  /  pick model+provider  /  health check
hermes setup
hermes model
hermes doctor

# Other surfaces
hermes desktop                 # launch the native desktop app (alias: hermes gui)
hermes webapp                  # serve the Desktop/Webapp workspace in a browser
hermes dashboard               # web admin panel + embedded chat
hermes proxy                   # OpenAI-compatible local proxy backed by your OAuth provider
```

## 关键路径

```
~/.hermes/config.yaml       Main configuration (settings — never secrets)
~/.hermes/.env              API keys and secrets ONLY (under $HERMES_HOME if set)
$HERMES_HOME/skills/        Installed skills
~/.hermes/skins/            Custom themes (see references/themes.md)
~/.hermes/desktop-plugins/  Desktop app UI plugins (see references/desktop-plugins.md)
~/.hermes/tui-widgets/      TUI widget apps (see references/tui-widgets.md)
~/.hermes/pets/             Installed pet mascots (see references/petdex.md)
~/.hermes/state.db          Canonical session store (SQLite + FTS5)
~/.hermes/sessions/         Gateway routing index, request dumps, *.jsonl transcripts
~/.hermes/logs/             Gateway and error logs
~/.hermes/auth.json         OAuth tokens and credential pools
~/.hermes/hermes-agent/     Source code (if git-installed)
```

配置文件使用 `~/.hermes/profiles/<name>/`，并采用相同的目录结构。当某个配置文件处于激活状态时，请从 `$HERMES_HOME` 解析真实的主目录路径——切勿硬编码 `~/.hermes`。

## 路由表 —— 按任务加载对应参考文件

| 用户需求……                                                                                                                               | 加载目标                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| **下文未列出的任何问题 —— “Hermes 能否实现 X？”、“如何配置 X？”**                                                                        | **https://hermesagent.com/docs/llms.txt**               |
| Bot Mode：能够聊天、运行例行任务、共享群聊或互相发消息的智能体（桌面端和 Webapp 中的 Agents 侧边栏；经典版 Bots 标签页）                 | 文档：`/user-guide/bot-mode`                            |
| CLI 命令、子命令、参数标志、“如何运行 X”                                                                                                 | `references/cli-reference.md`                           |
| 会话内斜杠命令                                                                                                                           | `references/slash-commands.md`                          |
| 提供商配置、API 密钥、OAuth                                                                                                              | `references/providers-and-models.md`                    |
| config.yaml 配置节、工具集、语音/STT/TTS                                                                                                 | `references/configuration.md`                           |
| AGENTS.md / .hermes.md / CLAUDE.md 项目规则                                                                                              | `references/project-context-files.md`                   |
| 密钥脱敏、PII、审批模式、“重置权限”                                                                                                      | `references/security-privacy.md`                        |
| 任务委派、Cron 定时任务、Curator、看板（Kanban）                                                                                         | `references/background-systems.md`                      |
| MCP 服务器（添加、配置、`hermes mcp`）                                                                                                   | `references/native-mcp.md`                              |
| Webhook 路由与事件驱动运行                                                                                                               | `references/webhooks.md`                                |
| 自定义主题/皮肤（“synthwave 主题”、“修改金色的 ●”）                                                                                      | `references/themes.md` + `templates/skin.yaml`          |
| 桌面应用 UI 元素（面板、微件、⌘K 命令、页面）                                                                                            | `references/desktop-plugins.md` + `templates/plugin.js` |
| 实时 TUI 面板或模态微件（行情滚动条、时钟、仪表盘）                                                                                      | `references/tui-widgets.md` + `templates/clock.mjs`     |
| 宠物吉祥物 —— 安装、选择、缩放、故障诊断                                                                                                 | `references/petdex.md`                                  |
| Windows 特定问题（快捷键绑定、WinError 10106、BOM）                                                                                      | `references/windows-quirks.md`                          |
| 调试排障：语音、工具缺失、Gateway、辅助模型                                                                                              | `references/troubleshooting.md`                         |
| 贡献代码：添加工具、斜杠命令、测试                                                                                                       | `references/contributor-guide.md`                       |
| delegate_task 报告“capped at N”                                                                                                          | `references/delegate-task-concurrency-diagnosis.md`     |
| “应用 X 能否使用我的 Nous Portal 订阅/OAuth？”                                                                                         | `references/portal-auth-for-third-party-apps.md`        |
| 连接消息平台（Telegram、Discord、Slack、WhatsApp……）                                                                                     | 文档：`/user-guide/messaging`                           |

上面的参考列表并不是功能清单，而是那些在文档页面之外还需要进一步说明的主题集合。对于 Hermes 提供的其他所有功能，请获取 `llms.txt`，它会将你的问题映射到对应的解答页面。

即使尚未加载参考文件，以下两条主题规则也始终适用：**由你亲自应用皮肤**（执行 `hermes config set display.skin <name>` —— 所有界面会在约 1 秒内实时重绘；不要让用户自己运行 `/skin`），以及**要微调某一种颜色时，请编辑当前激活（ACTIVE）的皮肤**（`hermes skin set <key> <hex>`）—— 切勿基于 `default` 派生副本，否则会丢失调色板并重置背景。
## 启动额外的 Hermes 实例

将额外的 Hermes 进程作为完全独立的子进程运行——拥有独立的会话、工具和环境。

### 此方式与 delegate_task 的对比

|          | `delegate_task`    | 启动 `hermes` 进程 |
| -------- | ------------------ | ------------------ |
| 隔离性   | 独立对话，共享进程 | 完全独立的进程     |
| 持续时间 | 分钟级（受限于父循环） | 小时级/天级    |
| 工具权限 | 父进程工具的子集   | 完整工具权限       |
| 交互性   | 否                 | 是（PTY 模式）     |
| 适用场景 | 快速的并行子任务   | 长时间自主运行任务 |

### 单次执行模式

```
terminal(command="hermes chat -q 'Research GRPO papers and write summary to ~/research/grpo.md'", timeout=300)

# Background for long tasks:
terminal(command="hermes chat -q 'Set up CI/CD for ~/myapp'", background=true)
```

### 交互式 PTY 模式（通过 tmux）

Hermes 使用 prompt_toolkit，它需要一个真实的终端。请使用 tmux 进行交互式启动：

```
# Start
terminal(command="tmux new-session -d -s agent1 -x 120 -y 40 'hermes'", timeout=10)

# Wait for startup, then send a message
terminal(command="sleep 8 && tmux send-keys -t agent1 'Build a FastAPI auth service' Enter", timeout=15)

# Read output
terminal(command="sleep 20 && tmux capture-pane -t agent1 -p", timeout=5)

# Send follow-up
terminal(command="tmux send-keys -t agent1 'Add rate limiting middleware' Enter", timeout=5)

# Exit
terminal(command="tmux send-keys -t agent1 '/exit' Enter && sleep 2 && tmux kill-session -t agent1", timeout=10)
```

### 多智能体协作

```
# Agent A: backend
terminal(command="tmux new-session -d -s backend -x 120 -y 40 'hermes -w'", timeout=10)
terminal(command="sleep 8 && tmux send-keys -t backend 'Build REST API for user management' Enter", timeout=15)

# Agent B: frontend
terminal(command="tmux new-session -d -s frontend -x 120 -y 40 'hermes -w'", timeout=10)
terminal(command="sleep 8 && tmux send-keys -t frontend 'Build React dashboard for user management' Enter", timeout=15)

# Check progress, relay context between them
terminal(command="tmux capture-pane -t backend -p | tail -30", timeout=5)
terminal(command="tmux send-keys -t frontend 'Here is the API schema from the backend agent: ...' Enter", timeout=5)
```

### 会话恢复

```
# Resume most recent session
terminal(command="tmux new-session -d -s resumed 'hermes --continue'", timeout=10)

# Resume specific session
terminal(command="tmux new-session -d -s resumed 'hermes --resume 20260225_143052_a1b2c3'", timeout=10)
```

### 实用技巧

- **快速子任务优先使用 `delegate_task`** — 开销比启动完整进程更低
- **启动需要编辑代码的智能体时使用 `-w`（worktree 模式）** — 可防止 Git 冲突
- **为单次执行模式设置超时时间** — 复杂任务可能需要 5-10 分钟
- **即发即弃型任务使用 `hermes chat -q`** — 无需 PTY
- **交互式会话使用 tmux** — 原始 PTY 模式在 prompt_toolkit 中存在 `\r` 与 `\n` 的兼容问题
- **对于定时任务**，请使用 `cronjob` 工具而非手动启动进程 — 它会自动处理消息投递和重试
- **关于“delegate_task 存在 N 个并发上限”的报告** — 请参阅 `references/delegate-task-concurrency-diagnosis.md`。Hermes 中有三条实际的上限路径；如果均未触发，则是模型在自我限制并强行解释为“运行时上限”。
- **“$external_app 可以使用我的 Nous Portal 订阅 / OAuth 吗？”** — 请参阅 `references/portal-auth-for-third-party-apps.md`。引导用户了解三个层面（插件与应用的区别、Portal 实际暴露的内容、本地代理中转选项）。

## 界面与入口（快速概览）

- **桌面应用**（`hermes desktop` / `hermes gui`）— 适用于 macOS/Linux/Windows 的原生 Electron 应用：支持流式对话、会话列表、Cmd+K 命令面板、文件拖放、原生通知以及按配置（profile）登录远程网关。可通过 UI 插件进行扩展 — 详见 `references/desktop-plugins.md`。
- **Web 应用**（`hermes webapp`）— 由 Gateway 在浏览器中提供的同款全新设计的桌面工作区（包含 Bot 模式：侧边栏中的 **Agents** 和 **Group chats**、**Routines**、**Library**、**Hermes Market**、文件树、Git 审阅、预览以及宿主机终端 — 并非独立的 Web 仪表盘）。原生专属功能（全局快捷键、HUD/置顶悬浮窗、操作系统窗口检查、外部终端启动、更新器）仍保留在 Electron 中；Agent Screen 及麦克风/剪贴板功能需要 HTTPS 或 `127.0.0.1`（`localhost`）。
- **Web 仪表盘**（`hermes dashboard`）— 完整的管理面板：包含消息渠道、MCP 服务器、Webhook、记忆、配置构建器，以及内嵌的 `hermes --tui` 对话界面。受 OAuth/令牌门控保护。
- **Ink TUI**（`hermes --tui` 或 `display.interface: tui`）— 带有停靠微件应用的终端 UI — 详见 `references/tui-widgets.md`。
- **OpenAI 兼容代理**（`hermes proxy`）— 由你当前已登录的任意 OAuth 提供商提供支持的本地 OpenAI API。可使用 `hermes proxy start` 输出的 API 密钥（也保存在 `$HERMES_HOME/proxy_token` 中）将 Codex CLI、Aider、Cline 或任意脚本指向该代理。

## 硬性不变量（无论加载了什么内容，绝不可违反）

- **绝不破坏提示词缓存（Prompt Caching）** — 不要在对话中途更改历史上下文、工具集或系统提示词。唯一的例外是上下文压缩。
- **消息角色交替** — 绝不能连续出现两条 assistant 或两条 user 消息；只有 `tool` 结果可以连续重复。
- **密钥存放在 `.env`，设置存放在 `config.yaml`** — 绝不要让用户将非凭据类的设置放入 `.env` 中。
- **配置隔离安全的路径** — 在代码中使用 `get_hermes_home()`，在会话中解析路径时使用 `$HERMES_HOME`。
- **绝不替用户手动编辑 `config.yaml`** — 请使用 `hermes config set KEY VAL`；一个多余的缩进都可能损坏文件并导致运行中的 Gateway 中断。
