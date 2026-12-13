---
title: "Pr Lens — 将代码变更绘制成动画架构/数据流 SVG"
sidebar_label: "Pr Lens"
description: "将代码变更绘制成动画架构/数据流 SVG"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Pr Lens

将代码变更绘制成动画架构/数据流 SVG。

## Skill metadata

|           |                                                                                       |
| --------- | ------------------------------------------------------------------------------------- |
| Source    | Optional — install with `hermes skills install official/software-development/pr-lens` |
| Path      | `optional-skills/software-development/pr-lens`                                        |
| Version   | `1.0.0`                                                                               |
| Author    | Coldtea AI (adapted by Nous Research)                                                 |
| License   | MIT                                                                                   |
| Platforms | linux, macos                                                                          |
| Tags      | `diagrams`, `pull-requests`, `code-review`, `svg`                                     |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# PR Lens Skill

PR Lens 把代码画成视觉丰富的动画图：diff、架构、数据流。你把 diff 或代码库描述为一个 JSON 文档（泳道、节点、边、有序流程），CLI 就把它渲染成动画 SVG。这里没有发现视角——PR Lens 是理解层，不是审查机器人。没有任何字段用于 bug、风险或安全说明；发明此类字段的文档会被拒绝。

## When to Use

- 被要求为代码变更或系统画图、可视化或解释。
- Pull request 应附带架构或数据流图。
- 关键词：PR Lens、diagram、architecture、data flow、visualise、pull request。

## Prerequisites

- 带有 `npx` 的 Node.js（CLI 通过 `npx @coldtea/pr-lens-cli@latest` 运行；无需安装步骤）。
- `gh`（GitHub CLI）——可选，仅在把图附加到 PR 时需要。
- 可选的画布发布会调用第三方服务 prlens.dev（见步骤 4b）。

## How to Run

使用 terminal 工具从仓库根目录运行所有命令。

1. **读取 diff。** 表示代码变更时：`git diff --find-renames <base>...<head>`。base 是合并基点，不是 base 分支的尖端。如果不表示 diff，则读取要可视化的代码。

2. **写出文档** 到 `.pr-lens/graph.json`，遵循 `references/graph-document.md`。`references/example.graph.json` 是一个包含三条泳道、四种 delta 状态、一条 hero 边、七步流程、嵌套下钻树和六步漫游的有效参考。在写出第一份文档前先读它——比读参考更快。

3. **验证并修复。**

   ```bash
   npx @coldtea/pr-lens-cli@latest validate .pr-lens/graph.json
   ```

   修复每个失败并重新运行。不要渲染无效文档；不要通过删除它所指名的元素来"绕过"失败。

4. **渲染。**

   ```bash
   npx @coldtea/pr-lens-cli@latest render .pr-lens/graph.json --theme light
   ```

   默认渲染 light，除非用户要求其他主题。SVG、manifest 和 `drawn.graph.json` 落在 `.pr-lens/`，CLI 会把它加入仓库的 .gitignore。不要提交其中任何内容——这些文件按需从 diff 重建。每个 SVG 以视图、主题和内容哈希命名；`manifest.json` 按视角和视图列出它们。

4b. **画布推送——可选，opt-in。** 仅当用户明确要求可分享链接时。这会把 `.pr-lens/drawn.graph.json` 发布到第三方服务 prlens.dev：

```bash
npx @coldtea/pr-lens-cli@latest canvas push
```

它打印三个链接。给用户**视图链接**（`https://prlens.dev/c/{id}`）：全屏图，所有视图一页展示，无需登录。**编辑链接**（以 `#w=…` 结尾）让持有者覆盖画布——它是一个秘密：除非被要求，不要把它放在回复里，永远不要粘贴到任何公开处。嵌入链接把顶层视图作为 SVG 提供给 README。再次推送同一文件会更新同一画布，所以"把那个节点改名"是：编辑、验证、渲染、推送——链接保持不变。如果推送失败，说明情况并告诉用户本地 SVG 在哪里以及哪个是顶层视图。

5. **附加到 PR，如果有。** 上游文档写 `gh pr create/edit/comment --attach <path>`，但 `--attach` 是 GitHub CLI 2.99 才有的——先检查 `gh --version`（例如 gh 2.97 没有它）。gh ≥ 2.99：用 Markdown 图片写正文 `![alt](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/pr-lens/.pr-lens/<view>.svg)`（HTML `<img>` 会被原样留下并把文件追加到底部；alt 文本是没有图片的读者得到的一行说明），然后每个引用的图重复 `--attach <path>`：

   ```bash
   gh pr create --title "…" --body-file .pr-lens/body.md --attach .pr-lens/overview-light-<hash>.svg
   ```

   没有 `--attach` 时，使用免提交路径：
   - 把 SVG 上传到 gist：`gh gist create .pr-lens/<view>.svg`，然后在 PR 正文/评论中引用 raw gist URL，或
   - 通过画布链接发布（步骤 4b，经用户同意）并链接视图 URL，或
   - 在 PR 正文注明本地 `.pr-lens/` 路径，以便审查者重建。

   一旦发布到某个持久位置，让 CLI 组合评论 markdown：

   ```bash
   npx @coldtea/pr-lens-cli@latest comment \
     --graph .pr-lens/drawn.graph.json \
     --manifest .pr-lens/manifest.json \
     --asset-base-url <where you published the SVGs>
   ```

   `--graph` 接收 `drawn.graph.json`，不是你写的文档——CLI 会拒绝其 manifest 未描述的文档。省略 `--asset-base-url`，markdown 指向读者无法获取的本地路径。markdown 输出到 stdout；发布由你负责。

   附加审查者需要的视图，其余留在 `.pr-lens/`：先顶层架构视图，然后如果变更有值得跟随的序列，再加数据流。两张图通常胜过四张。

6. **可选自动化：** `npx @coldtea/pr-lens-cli@latest analyze --base <ref>` 通过向提供商（Gemini、OpenAI 或任何 `/chat/completions` 端点）提问来完成步骤 1–2，使用你自己的密钥。这是这里唯一需要密钥的路径；通常你自行编写文档。

## What makes a document worth reading

- **包含未变更的内容。** 变更所触及的未变更邻居是上下文；把它们标记为 `delta: "unchanged"`。
- **泳道是读者的心智模型**（运行时、层级、边界），不是文件夹树。
- **一条 hero 边**，最多两条：变更真正关于的连接。
- **仅当有值得动画化的序列时才加 flow。** 一个好 flow 胜过三个单薄的。
- **附加文件引用**：它们成为审查者点击的永久链接。
- 架构视图是 C4 风格的决策树：系统上下文 → 容器 → 组件，每个子级明显更窄。跳过空的或重复的层级；把数据流视图作为独立根；在最有用的架构视图上设置 `defaultOpen: true`。
- **漫游**（2–12 步，目标 3–7）：任何非平凡内容都写一个。每步 = 一个变更（新增/删除/移动），先 headline 变更，最后 overview。标题 ≤48 字符，由变更词构成；正文 ≤140 字符，关于行为，必填。为聪明的十二岁孩子而写；不用 "leverages"/"orchestrates"。保持连续步骤在同一阶段。漫游字段需要 CLI ≥ 0.4.0（契约 0.1.1）。
- **修正错误的地图：** 永远不要编辑生成的文档——把纠正写入 `.github/pr-lens.yml`（见 `references/config.md`），然后验证它：`npx @coldtea/pr-lens-cli@latest validate .github/pr-lens.yml`。优先使用路径 glob 而非 `id:` 匹配。

## Quick Reference

| 命令                                                                                | 用途                                         |
| ----------------------------------------------------------------------------------- | -------------------------------------------- |
| `npx @coldtea/pr-lens-cli@latest validate .pr-lens/graph.json`                      | 验证文档（也验证 `.github/pr-lens.yml`）     |
| `npx @coldtea/pr-lens-cli@latest render .pr-lens/graph.json --theme light`          | 把 SVG + manifest 渲染到 `.pr-lens/`         |
| `npx @coldtea/pr-lens-cli@latest canvas push`                                       | 可选：发布到 prlens.dev（仅 opt-in）         |
| `npx @coldtea/pr-lens-cli@latest comment --graph … --manifest … --asset-base-url …` | 把 PR 评论 markdown 组合到 stdout            |
| `npx @coldtea/pr-lens-cli@latest analyze --base <ref>`                              | 通过 LLM 提供商自动编写文档（需要 API 密钥） |

验证器失败代码：

| 代码                         | 你做了什么                                          |
| ---------------------------- | --------------------------------------------------- |
| `BROKEN_REFERENCE`           | 某条边、流程步骤、视图或漫游步骤引用了从未声明的 id |
| `INVALID_DOCUMENT`           | 发明了字段；schema 严格，未知键被拒绝               |
| `DUPLICATE_ID`               | 两个节点、边或视图共享同一 id                       |
| `UNSUPPORTED_SCHEMA_VERSION` | `schemaVersion` 不是已安装的契约版本                |

## Pitfalls

- 六条规则仅由解析器执行，不在 JSON Schema 中（引用完整性、反向行范围、不一致的 `self` 端点、相同的 patch 提交、manifest 视图过多、flow 步骤聚焦在错误阶段）——始终运行 `validate`，结构化输出本身不够。
- 不要提交 `.pr-lens/` 中的任何内容；它按需重建且被 CLI 加入 gitignore。
- `--attach` gh 标志需要 gh ≥ 2.99；旧版 gh 静默缺少它——在围绕它编写正文前先检查。
- 画布编辑链接（`#w=…`）是写入凭证——除非被要求，不要分享，也不要公开粘贴。
- 存储的地图从不携带漫游；漫游讲述一个变更的故事。
- `pr-lens render` 会报告 `.github/pr-lens.yml` 中未匹配的纠正——这是值得修复的漂移，不是错误。

## Verification

冒烟测试（2026-09-12 用 `@coldtea/pr-lens-cli` 通过 npx 在 Linux 上实时验证）：

```bash
cp references/example.graph.json ~/.hermes/cache/scratch/prlens-smoke/ && cd ~/.hermes/cache/scratch/prlens-smoke
npx -y @coldtea/pr-lens-cli@latest validate example.graph.json
# ✓ example.graph.json — graph document · 3 lanes, 10 nodes, 13 edges, 1 flow · 6 walkthrough steps
npx -y @coldtea/pr-lens-cli@latest render example.graph.json --theme light
# ✓ .pr-lens/manifest.json — 4 SVGs across 4 diagrams
```

期望两次都以 exit 0 结束，并在 `.pr-lens/` 中生成四个 `*-light-<hash>.svg` 文件以及 `manifest.json` 和 `drawn.graph.json`。

---

Adapted from [coldteadotai/pr-lens](https://github.com/coldteadotai/pr-lens) (packages/agent-skill, pinned 0993b4d), MIT License, Copyright (c) 2026 Coldtea AI. See LICENSE.txt.
