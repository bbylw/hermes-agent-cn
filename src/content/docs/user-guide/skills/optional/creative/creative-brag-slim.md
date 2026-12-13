---
title: "Brag Slim — 从项目或 URL 生成启动视频，上游维护"
sidebar_label: "Brag Slim"
description: "从项目或 URL 生成启动视频，上游维护"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Brag Slim

从项目或 URL 生成启动视频，上游维护。

## 技能元数据

|          |                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/creative/brag-slim` 安装                                                |
| 路径     | `optional-skills/creative/brag-slim`                                                                                 |
| 版本     | `0.4.0`                                                                                                              |
| 作者     | Shunit Haviv Hakimi (shunithaviv)                                                                                    |
| 许可证   | MIT                                                                                                                  |
| 平台     | linux, macos, windows                                                                                                |
| 标签     | `video`、`launch-video`、`marketing`、`motion-graphics`、`share-copy`                                                |
| 相关技能 | [`brag`](../../optional/creative/creative-brag.md)、[`hyperframes`](../../optional/creative/creative-hyperframes.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Brag Slim（上游维护）

> **目录占位。** 此条目由上游 [latent-spaces/brag](https://github.com/latent-spaces/brag) 维护：该项目在 `skills/brag-slim/` 下发布单个 `SKILL.md`。`hermes skills install official/creative/brag-slim` 会从该仓库实时拉取当前文件（像其他 hub 安装一样经过隔离与扫描）——本目录只保存目录元数据，因此 vendored 副本永远不会过时。

`/brag-slim` 是精简版 `/brag`，为 Claude Opus 5.5 编写：不依赖 Hyperframes，也不捆绑资源。模型用机器上已有的工具自己完成整个启动视频（故事、视觉、音乐、音效、混音与渲染）。它接受当前项目目录或网站 URL，复用源代码中的真实 UI、字体和资源，而不是重新绘制，并生成 `brag-output/` 目录，包含计划、渲染后的视频和分享文案。选项：`--tone`、`--format landscape|vertical|square`、`--duration`。

`brag` 增加了经典 Hyperframes 工作流、捆绑的配乐和音效，以及 `--voice` 旁白（参见其前置条件）。它包含此技能，并在 Opus 5.5 上交由它处理。

## 前置条件

- 没有固定工具链：模型用已安装的工具构建。实际意味着需要 FFmpeg 做音频混音与编码，以及无头浏览器（带 Playwright 或 Puppeteer 的 Node，或 Chrome）来从 HTML 绘制帧并抓取 JavaScript 渲染的网站。

完整文档：https://github.com/latent-spaces/brag#readme
