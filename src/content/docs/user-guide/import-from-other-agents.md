---
sidebar_position: 9
title: "从其他 Agent 导入"
description: "一键将 OpenClaw (~/.openclaw)、Claude Code (~/.claude)、OpenAI Codex CLI (~/.codex)、Cursor (~/.cursor)、Grok Bot 或 OpenBot 的配置导入 Hermes——包括指令、规则、白名单、MCP 服务器、技能、记忆以及 Grok Bot / OpenBot 例程。"
---

# 从其他 Agent 导入

`hermes import-agent` 可以通过一条命令将你现有的 **OpenClaw**、**Claude Code**、**OpenAI Codex CLI**、**Cursor**、**Grok Bot** 或 **OpenBot** 配置导入 Hermes。在写入任何内容之前，你都会先看到逐项列出的迁移计划，而使用 `--dry-run` 则绝对不会修改磁盘文件。

该命令来自[插件目录](./features/plugins.md)中的官方 **`agent-importers` 插件**，由 Nous Research 在 [NousResearch/hermes-official-plugins](https://github.com/NousResearch/hermes-official-plugins/tree/main/agent-importers) 中维护。

## 简便方式：`hermes setup`

在全新安装时，`hermes setup` 会首先检查是否存在 `~/.openclaw`（或旧版 `~/.clawdbot` / `~/.moltbot`）、`~/.claude`、`~/.codex`、`~/.cursor`、Grok Bot 桌面应用（或 `~/Downloads` 中的 `grok-bot-export*` 文件）以及 OpenBot。当检测到其中一个时，它会询问 **“Import your setup from Claude Code?”（是否从 Claude Code 导入你的配置？）**（具体名称随检测结果而定）；如果检测到多个，则会显示一个默认全选的复选框列表供你勾选。选择确认后，安装向导会从插件目录安装 `agent-importers` 插件（若尚未安装），并对每个选中项执行下文的导入流程（包括预览与确认步骤）。对于 OpenClaw，它会像 Hermes 过去内置的 OpenClaw 迁移步骤那样传入 `--migrate-secrets`，从而一并迁移你的 API 密钥和 Bot Token，使后续的模型提供商和消息平台配置部分自动填好。如果导入同时带入了模型及其密钥，那么在“How do you want to power Hermes?”（你想如何为 Hermes 提供模型能力？）的第一个选项中会保留该模型（设为默认）。如果选择否，或系统上不存在这些目录，则不会安装任何插件。已经完成过初始化？你可以运行 `hermes migrate` 获得相同的引导，运行 `hermes migrate <agent>`（支持 `openclaw`、`claude-code`、`codex`、`cursor`、`grok-bot`、`openbot`）从指定 Agent 导入（缺少插件时会自动安装），或者使用下方的手动命令。

## 手动导入

每个 Agent 只需安装一次插件：

```bash
hermes plugins install agent-importers
```

```bash
hermes import-agent                    # 自动检测 ~/.openclaw、~/.claude、~/.codex 或 ~/.cursor
hermes import-agent openclaw           # 从 ~/.openclaw 导入（参阅 OpenClaw 迁移指南）
hermes import-agent claude-code        # 从 ~/.claude 导入
hermes import-agent codex              # 从 ~/.codex 导入
hermes import-agent cursor             # 从 ~/.cursor 导入
hermes import-agent claude-code --dry-run          # 仅预览
hermes import-agent codex --source /path/to/.codex # 自定义路径
hermes import-agent claude-code --overwrite --yes  # 覆盖冲突项并跳过提示
```

## 会导入哪些内容

### OpenClaw (`~/.openclaw`)

OpenClaw 有专门的指南——**[从 OpenClaw 迁移](../guides/migrate-from-openclaw.md)**，其中详细说明了完整的映射关系（人设、记忆、技能、模型提供商、消息平台、Agent 行为、MCP 服务器等）、`--preset`、`--migrate-secrets`、`--workspace-target` 和 `--skill-conflict` 等参数，以及迁移前备份和 `hermes claw cleanup`。旧命令拼写 `hermes claw migrate` 仍然可用，且执行完全相同的导入流程。

### Claude Code (`~/.claude`)

| Claude Code                                               | Hermes                                   |
| --------------------------------------------------------- | ---------------------------------------- |
| `CLAUDE.md`（全局指令）                                   | `~/.hermes/memories/MEMORY.md` 中的记忆条目 |
| `settings.json` → `permissions.allow`（`Bash(...)` 规则） | `config.yaml` 中的 `command_allowlist`    |
| `settings.json` → `permissions.deny`（`Bash(...)` 规则）  | `config.yaml` 中的 `approvals.deny`       |
| `mcpServers`（来自 `~/.claude.json` 和 `settings.json`）   | `config.yaml` 中的 `mcp_servers`          |
| `skills/<name>/`（包含 `SKILL.md` 的目录）                | `~/.hermes/skills/claude-code-imports/<name>/` |
| `commands/*.md`（斜杠命令）                               | 跳过并附带提示——请手动将其转换为技能      |

Claude 的 `Bash(npm run test:*)` 前缀规则会转换为 `npm run test*` 通配符模式。非 `Bash` 的权限规则（如 `Read(...)`、`WebFetch` 等）用于控制 Claude 专属工具，不会导入，而是作为未映射项在报告中列出。

### Codex CLI (`~/.codex`)

| Codex CLI                                | Hermes                                   |
| ---------------------------------------- | ---------------------------------------- |
| `AGENTS.md`（全局指令）                   | `~/.hermes/memories/MEMORY.md` 中的记忆条目 |
| `config.toml` → `[mcp_servers.*]`        | `config.yaml` 中的 `mcp_servers`          |
| `memories/*.md`                          | `~/.hermes/memories/MEMORY.md` 中的记忆条目 |
| `skills/<name>/`（包含 `SKILL.md` 的目录） | `~/.hermes/skills/codex-imports/<name>/`  |

### Cursor (`~/.cursor`)

| Cursor                                                                | Hermes                                   |
| --------------------------------------------------------------------- | ---------------------------------------- |
| `AGENTS.md`（全局指令）                                                | `~/.hermes/memories/MEMORY.md` 中的记忆条目 |
| `rules/*.md`、`rules/*.mdc`（用户规则）                                | `~/.hermes/memories/MEMORY.md` 中的记忆条目 |
| `mcp.json` → `mcpServers`                                             | `config.yaml` 中的 `mcp_servers`          |
| `skills/**/<name>/`（包含 `SKILL.md` 的目录，允许嵌套分类文件夹）       | `~/.hermes/skills/cursor-imports/<name>/` |

`.mdc` 文件中的 frontmatter（`description`、`globs`、`alwaysApply`）属于 Cursor 规则引擎的路由元数据，导入时会被剥离，仅导入规则正文。一个技能是指包含 `SKILL.md` 的目录，因此 `skills/shipping/land-it/` 会导入为 `cursor-imports/land-it/`；如果不同文件夹中存在同名技能，系统会将其报告为冲突。

### Grok Bot

Grok Bot 将你的 Bot、例程和技能保存在云端账户中，且没有导出按钮，因此需要让每个 Bot 自行导出。运行 `hermes migrate grok-bot`（或 `hermes import-agent grok-bot`）：如果尚未有导出文件，它会打印一段提示词，让你粘贴到 Bot 的对话中。Bot 会在不改动任何现有配置的情况下生成 `grok-bot-export.json`（或回复一个 JSON 代码块）；将其下载后运行 `hermes import-agent grok-bot --source <file>`。保存在 `~/Downloads/grok-bot-export*` 下的文件无需指定 `--source` 即可自动找到。如有多个 Bot，可针对希望接管其工作的 Hermes Agent 重复此操作（`hermes -p <profile> ...`）。

| Grok Bot                                                 | Hermes                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 按计划定时触发的例程                                      | [定时任务](./features/cron.md) `<Bot>: <routine>`，保留相同的调度计划、时区和技能，创建时默认为 **已暂停** 状态        |
| 由事件触发的例程（Slack、GitHub、邮件、Webhook 等）       | 将其指令与触发器保存至 `grok-bot-import/<bot>-event-routines.md` 以便重建                                           |
| 技能（Skills）                                            | `skills/grok-bot-imports/<name>/`                                                                                  |
| Bot 记住的内容 / 关于你的事实                             | `memories/MEMORY.md` / `memories/USER.md`                                                                          |
| Bot 的角色设定                                            | 若 `SOUL.md` 仍为 Hermes 默认内容则写入该文件，否则作为记忆条目导入                                                  |
| 带远程 MCP URL 的应用                                     | `config.yaml` 中的 `mcp_servers`                                                                                   |

例程导入时默认处于暂停状态，以免在 Grok 端仍开启时重复运行：你可以在 Grok Bot 中关闭原例程后执行 `hermes cron resume <id>`（导入过程会打印每个任务的 ID），或者在导入时直接传入 `--activate-routines`。使用 `hermes cron edit <id> --deliver telegram` 可指定任务的输出投递目标。若导出文件中包含疑似凭据的键，系统会拒绝导入，同时对 Token 格式的文本进行脱敏处理。

### OpenBot

`hermes migrate openbot`（或 `hermes import-agent openbot`）会读取 OpenBot 桌面应用的本地数据库（位于 `~/Library/Application Support/OpenBot`、`~/.config/OpenBot` 或 `%APPDATA%\OpenBot` 中的 `openbot.db`；以只读方式打开，因此无需关闭 OpenBot）以及 `~/OpenBot/Agents` 下各 Agent 的工作区。例程会转换为保留相同调度计划和时区的已暂停定时任务，Agent 的描述会写入 `SOUL.md`（或作为记忆条目），记忆存入 `memories/MEMORY.md`，工作区技能导入到 `skills/openbot-imports/`，MCP 服务器写入 `config.yaml` 并剥离疑似密钥的环境变量。可通过 `--bot <name>` 选择特定 Agent，或使用 `hermes -p <profile> ...` 为某个 OpenBot Agent 分配独立的 Hermes Agent。聊天记录和模型提供商账户仍保留在 OpenBot 中。

## 绝对不会导入的内容

**API 密钥与凭据。**（OpenClaw 是唯一例外：仅当你显式传入 `--migrate-secrets` 时，其白名单内的 API 密钥和 Bot Token 才会被迁移过来。）系统绝不会读取凭据文件（`~/.claude/.credentials.json`、`~/.codex/auth.json`、`~/.cursor/cli-config.json`），且所有名称疑似密钥的 MCP 服务器环境变量或请求头（`*_TOKEN`、`*_API_KEY`、`Authorization` 等）都会被剥离并在报告中列出，以便你按需手动重新添加。请运行 `hermes setup` 配置模型提供商，或将密钥写入 `~/.hermes/.env`。

## 行为说明

- **始终先预览。** 命令会在应用更改前打印完整计划；在非交互式会话中，除非传入 `--yes`，否则命令会在预览后停止，不会实际写入。
- **合并而非替换。** 记忆条目会与现有的 `MEMORY.md` 去重合并；白名单/黑名单模式会与 `config.yaml` 中已有的规则合并。
- **默认跳过冲突项。** 如果 Hermes 中已存在同名的 MCP 服务器或技能，会将其报告为冲突；传入 `--overwrite` 可强制覆盖替换。
- **格式错误的文件不会中断整个流程。** 损坏的 `settings.json` 或 `config.toml` 只会在报告中记为单项错误，其余有效项目仍会正常导入。

## 保持导入配置同步

每次成功从 Claude Code、Codex CLI 或 Cursor 导入后，系统都会在 `~/.hermes/import-sync.json` 中记录其来源路径（以及所读取全部内容的摘要）。当外部 Agent 的配置日后发生变化时——例如新增了技能、编辑了 `CLAUDE.md`/`AGENTS.md` 或添加了 MCP 服务器——可以通过以下命令拉取更新：

```bash
hermes import-agent --sync            # 重新导入所有发生变更的源
hermes import-agent --sync --dry-run  # 预览同步将执行的操作
```

同步过程无需交互提示且开销极低：通过摘要比对，文件未发生变化的源会被直接跳过，因此可以安全地定期运行（例如配置为每日[定时任务](features/cron.md)）。同步遵循以下规则：

- **记忆与配置合并继续保持去重**——同步永远不会重复写入你已经拥有的条目或规则模式。
- **此前由 `import-agent` 导入的技能在源文件变更时会原地刷新**。
- **你在导入分类目录下自行创建或修改的技能绝不会被覆盖**——它们保留常规的冲突处理语义（如需强制覆盖，请在手动运行时使用 `--overwrite`）。
- **凭据文件绝不会触发同步**——`~/.claude/.credentials.json` 或 `~/.codex/auth.json` 中的 Token 刷新会被摘要计算忽略，且所有导入内容中的密钥仍会被剥离。

这一机制与 ChatGPT Work 中 _Settings > Import_ 的自动更新类似，但改为显式且可检视的命令形式，而非后台驻留服务。

该同步清单按 Agent 独立保存。通过 `hermes profile create <name> --clone --sync-imports` 创建的 Agent 会继承这份清单，因此 `hermes -p <name> import-agent --sync` 会继续从相同的外部目录树拉取更新（请参阅 [Agents](./profiles.md#keep-a-clones-imported-agent-setups-synced---sync-imports)）。

## 从内置 `import-agent` 的旧版本升级

过去 `hermes import-agent` 和 `hermes claw` 内置于 Hermes 核心中。迁移至插件后，这些命令、参数以及 `import-sync.json` 清单格式均保持不变：

- **已注册同步源的 Agent**（即存在供定时 `--sync` 读取的 `import-sync.json`）会在运行 `hermes update` 时或更新后的首次启动时自动安装该插件（受 `security.allow_lazy_installs` 配置控制）。如果你之后手动卸载该插件（`hermes plugins remove agent-importers`），它会保持卸载状态，不会自动装回。
- **其他用户**会在下次需要时按需安装：全新运行 `hermes setup` 并在检测到上述 Agent 时会提示安装；未安装插件时直接运行 `hermes import-agent` 或 `hermes claw` 也会打印出安装命令。
