---
title: "Brag — 通过 Hyperframes 生成项目启动视频，上游维护"
sidebar_label: "Brag"
description: "通过 Hyperframes 生成项目启动视频，上游维护"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Brag

通过 Hyperframes 生成项目启动视频，上游维护。

## 技能元数据

|          |                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 来源     | 可选 —— 通过 `hermes skills install official/creative/brag` 安装                                                               |
| 路径     | `optional-skills/creative/brag`                                                                                                |
| 版本     | `0.4.0`                                                                                                                        |
| 作者     | Shunit Haviv Hakimi (shunithaviv)                                                                                              |
| 许可证   | MIT                                                                                                                            |
| 平台     | linux, macos, windows                                                                                                          |
| 标签     | `video`、`launch-video`、`marketing`、`hyperframes`、`motion-graphics`、`share-copy`                                           |
| 相关技能 | [`brag-slim`](../../optional/creative/creative-brag-slim.md)、[`hyperframes`](../../optional/creative/creative-hyperframes.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Brag（上游维护）

> **目录占位。** 此条目由上游 [latent-spaces/brag](https://github.com/latent-spaces/brag) 维护：该项目发布技能目录（`skills/brag/`），内含步骤参考、语气预设、捆绑配乐与音效库以及节奏分析脚本。`hermes skills install official/creative/brag` 会从该仓库实时拉取当前树（像其他 hub 安装一样经过隔离与扫描）——本目录只保存目录元数据，因此 vendored 副本永远不会过时。

`/brag` 读取当前目录中的项目，确定角度和语气（`default`、`polished`、`yc-parody`、`chaotic`、`deadpan`、`cinematic`、`app-store`，或自由方向），分镜一个 15–25 秒的视频，把组合 brief 交给 Hyperframes，并渲染 `brag-output/brag.mp4`，同时生成最佳帧海报和分享文案。选项：`--tone`、`--format landscape|vertical|square`、`--duration`、`--title`、`--no-music`、`--no-sfx` 和 `--voice`（Kokoro 旁白，默认关闭）。

在 Claude Opus 5.5 上，除非调用要求 `--full` 或 `--voice`，否则它会交由捆绑的 `brag-slim` 处理。

## 前置条件

- `PATH` 上有 Node.js 22+、FFmpeg，以及 Hyperframes CLI（`npx hyperframes doctor` 确认环境）。
- Hyperframes 路径（`--full`、`--voice`，或除 Opus 5.5 之外的任何模型）按名称加载 HeyGen 的领域技能：`hyperframes-core`、`hyperframes-animation`、`hyperframes-creative`、`hyperframes-keyframes` 和 `hyperframes-cli`，通过 `hermes skills install heygen-com/hyperframes/skills/<name>` 安装。技能防护目前因 HTML 注释和凭证文档会拦截其中四个（`hyperframes-creative` 评分为危险，`--force` 也无法覆盖），因此该路径暂不能完整安装。`brag-slim` 没有此依赖。本目录中的可选 `hyperframes` 技能是单文件移植版，不提供这些名称。
- `uv` 在自定义音轨需要节拍同步 cues 时运行 `scripts/analyze_music_cues.py`；捆绑音轨附带预计算的 cues。
- 安装通过 GitHub contents API 拉取约 290 个文件（约 16 MB，主要是捆绑的音乐和音效）。先设置 `GITHUB_TOKEN` 或用 `gh` CLI 登录；匿名限制每小时 60 次请求，对此包远远不够。

完整文档：https://github.com/latent-spaces/brag#readme
