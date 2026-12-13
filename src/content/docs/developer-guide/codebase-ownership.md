---
title: "代码库归属地图"
description: "各目录属于哪个子系统，以及每个子系统应从哪里开始阅读文档"
---

# 代码库归属地图

Hermes 是一个大型仓库，大多数贡献只触及一个子系统。本页把每个子系统映射到其源目录和应先阅读的文档入口。用它来找到正确的起始文档、修改位置，以及对应的测试目录（测试镜像源码：`tools/` 中的代码在 `tests/tools/` 中测试，插件在 `tests/plugins/<type>/`，依此类推）。

| 子系统                         | 源目录                                                                                                                                           | 文档入口                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| 智能体核心（循环、传输、压缩） | `agent/`、`run_agent.py`                                                                                                                         | [智能体循环](agent-loop.md)、[上下文压缩与缓存](context-compression-and-caching.md)                                |
| 提示词组装                     | `agent/prompt_builder.py`、`agent/system_prompt.py`                                                                                              | [提示词组装](prompt-assembly.md)                                                                                   |
| 模型提供商与传输               | `agent/transports/`、`plugins/model-providers/`、`hermes_cli/models.py`                                                                          | [添加提供商](adding-providers.md)、[模型提供商插件](model-provider-plugin.md)、[提供商运行时](provider-runtime.md) |
| 内置工具                       | `tools/`                                                                                                                                         | [添加工具](adding-tools.md)、[工具运行时](tools-runtime.md)                                                        |
| 消息网关                       | `gateway/`、`plugins/platforms/`                                                                                                                 | [网关内部](gateway-internals.md)、[添加平台适配器](adding-platform-adapters.md)                                    |
| CLI                            | `hermes_cli/`                                                                                                                                    | [扩展 CLI](extending-the-cli.md)                                                                                   |
| 插件系统                       | `plugins/`                                                                                                                                       | [构建 Hermes 插件](plugins/index.md)                                                                               |
| 技能（内置与可选）             | `skills/`、`optional-skills/`                                                                                                                    | [创建技能](creating-skills.md)                                                                                     |
| Cron / 定时任务                | `cron/`                                                                                                                                          | [Cron 内部](cron-internals.md)                                                                                     |
| 会话存储                       | `persistence/`、`persistence/sqlite/`、`persistence_assembly.py`                                                                                 | [会话存储](session-storage.md)                                                                                     |
| 浏览器栈                       | `tools/browser_use_cli.py`（`browser_exec`）、`browser/session*.py`、`browser/launcher.py`、`browser/supervisor.py`、`tools/browser_cdp_tool.py` | [浏览器监管器](browser-supervisor.md)                                                                              |
| 出站防火墙                     | `agent/proxy_sources/iron_proxy.py`                                                                                                              | [出站内部](egress-internals.md)                                                                                    |
| ACP（IDE 集成）                | `acp_adapter/`                                                                                                                                   | [ACP 内部](acp-internals.md)                                                                                       |
| 桌面应用                       | `apps/desktop/`                                                                                                                                  | [桌面插件 SDK](desktop-plugin-sdk.md)、[工作树 UI 开发](worktree-ui-dev.md)                                        |
| TUI                            | `ui-tui/`、`tui_gateway/`                                                                                                                        | [工作树 UI 开发](worktree-ui-dev.md)                                                                               |
| 文档站                         | `apps/docs/`                                                                                                                                     | [贡献](contributing.md)                                                                                            |
| 测试                           | `tests/`、`tests-js/`                                                                                                                            | [贡献 → 提交前](contributing.md#before-submitting)                                                                 |

从这张地图引申出几条约定：

- **改动应留在其子系统内。** 需要修改核心文件的插件是设计异味——应拓宽通用插件表面（参见仓库 `AGENTS.md` 中的贡献评审标准）。
- **你触碰的每个源目录都要跑对应的镜像测试目录。** 修改 `plugins/platforms/telegram/` 需要 `tests/plugins/platforms/` 通过，而不只是你想到的那个测试文件。
- **当两个子系统都涉及时，更窄的那个拥有改动。** 优先在适配器或插件中修复，而不是在智能体核心分支；核心是狭窄的腰部，其中每处新增都要在每次 API 调用中付出代价。
