---
title: "Archify — 验证过的交互式 HTML 图表，上游维护"
sidebar_label: "Archify"
description: "Validated interactive HTML diagrams, upstream-maintained"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Archify

Validated interactive HTML diagrams, upstream-maintained.

## 技能元数据

|          |                                                                                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/creative/archify` 安装                                                                                                                                                           |
| 路径     | `optional-skills/creative/archify`                                                                                                                                                                                            |
| 版本     | `2.17.0`                                                                                                                                                                                                                      |
| 作者     | tt-a1i                                                                                                                                                                                                                        |
| 许可证   | MIT                                                                                                                                                                                                                           |
| 平台     | linux, macos, windows                                                                                                                                                                                                         |
| 标签     | `diagram`、`architecture`、`workflow`、`sequence`、`dataflow`、`state-machine`、`mermaid`、`html`、`svg`                                                                                                                      |
| 相关技能 | [`architecture-diagram`](../../bundled/creative/creative-architecture-diagram.md)、[`excalidraw`](../../optional/creative/creative-excalidraw.md)、[`concept-diagrams`](../../optional/creative/creative-concept-diagrams.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Archify（上游维护）

> **目录占位。** 此条目由上游 [tt-a1i/archify](https://github.com/tt-a1i/archify) 维护：该项目发布自包含的技能目录（`archify/`），内含 Node CLI、schema、渲染器、示例与参考。`hermes skills install official/creative/archify` 会从该仓库实时拉取当前树（像其他 hub 安装一样经过隔离与扫描）——本目录只保存目录元数据，因此 vendored 副本永远不会过时。

Archify 把一个小型类型化 JSON 规范转成自包含、可探索的 HTML 图表：支持 `architecture`、`workflow`、`sequence`、`dataflow` 和 `lifecycle`（状态机）五种类型，支持深色/浅色主题、平移/缩放、搜索、关系追踪、可选的追踪动画，以及 PNG/JPEG/WebP/SVG/WebM 导出。它接受自然语言需求或粘贴的 Mermaid（`flowchart`、`sequenceDiagram`、`stateDiagram`），当图表必须反映真实代码时还能读取仓库证据。每个候选都会经过 9 项检查的 `validate` / `deliver` 凭证，因此输出是可验证的，而非靠肉眼判断。

## 前置条件

- `PATH` 上有 Node.js 18+（`node bin/archify.mjs doctor` 确认安装；技能包内无需 `npm install`）。
- 安装会从 GitHub 拉取约 200 个文件（约 8 MB，主要是上游测试与示例）；拉取固定到一个 tree SHA，记录在包元数据中。
- 上游的"更新感知"步骤会运行 `scripts/check-update.mjs`，从 GitHub 读取发布清单并只打印通知——它不会下载或安装任何内容。如果不需要对外调用，可以跳过。

安装后，内置的 `architecture-diagram` 技能仍作为零依赖回退（它源自 Archify 所继承的同一 Cocoon AI 血统）；当用户需要验证凭证、Mermaid 转换、sequence/lifecycle 类型或单个 HTML 文件之外的导出时，优先使用 archify。

完整文档：https://github.com/tt-a1i/archify#readme
