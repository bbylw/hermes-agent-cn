---
title: "System Atlas — 构建可探索的等距架构图集 HTML"
sidebar_label: "System Atlas"
description: "构建可探索的等距架构图集 HTML"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# System Atlas

构建可探索的等距架构图集 HTML。

## Skill metadata

|                |                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source         | Optional — install with `hermes skills install official/creative/system-atlas`                                                                    |
| Path           | `optional-skills/creative/system-atlas`                                                                                                           |
| Version        | `1.0.0`                                                                                                                                           |
| Author         | Harshyt Goel (adapted by Nous Research)                                                                                                           |
| License        | MIT                                                                                                                                               |
| Platforms      | linux, macos                                                                                                                                      |
| Tags           | `architecture`, `diagrams`, `isometric`, `documentation`                                                                                          |
| Related skills | [`architecture-diagram`](../../bundled/creative/creative-architecture-diagram.md), [`excalidraw`](../../optional/creative/creative-excalidraw.md) |

## Reference: full SKILL.md

:::info
The following is the complete skill definition that Hermes loads when this skill is triggered. This is what the agent sees as instructions when the skill is active.
:::

# System Atlas Skill

图集是一个数据文件（`data.mjs`），渲染两个视图：一个 **交互式等距地图**（单个自包含的 `atlas.html` — 悬停阅读、点击固定、进入查看步骤、可检查的移动数据包、一次揭示系统几部分的章节），以及一个 **生成的文本孪生**（`SYSTEM.md`），包含决策表、每个结构、流程和按 ID 的开放问题。数据文件是唯一需要编辑的东西；两个视图都从它重建。它位于手写词汇表（`CONTEXT.md`）和 ADR 旁边。

**做：** 交互式架构地图与渐进式披露、跨反馈轮次的问题追踪、生成的文本孪生、可重复的更新循环。
**不做：** 静态一次性图（使用 architecture-diagram 或 excalidraw 技能）、只需 README 的已完成系统，或 PR 的单张图。

## When to Use

每当有人想在视觉上讨论、设计、审查或解释架构时使用 — "做一个图集"、"映射系统"、"让架构可探索"、"把代码库/agent/流水线可视化以便讨论"、"我可以点击的图"、"带我了解它如何组合" — 或当架构讨论产生一堆开放问题需要跨反馈轮次追踪时。也用于在决策变化后更新现有图集。最适合系统还很新、词汇、决策和问题仍在变化且会有不止一轮反馈的情况。

## Prerequisites

- Node.js（任何近期版本；构建仅使用 `node:fs`、`node:path`、`node:url` — 无需 npm install）。
- 用于验证的静态服务器，绑定到 loopback（`npx serve -l tcp://127.0.0.1:3000` 或 `python3 -m http.server --bind 127.0.0.1`）。

## How to Run

```bash
mkdir -p <atlas home>/atlas
cp <skill>/assets/{template.html,build.mjs} <atlas home>/atlas/
cp <skill>/assets/data.example.mjs <atlas home>/atlas/data.mjs   # 然后填充
node <atlas home>/atlas/build.mjs   # 写入 ../SYSTEM.md 和 ../atlas.html
```

数据文件的每个字段都在 `assets/data.example.mjs` 中记录。

## Quick Reference

| 文件                                      | 角色                                             | 是否编辑   |
| ----------------------------------------- | ------------------------------------------------ | ---------- |
| `atlas/data.mjs`                          | 单一事实来源：结构、流程、章节、决策、问题、散文 | 是         |
| `atlas/template.html` + `atlas/build.mjs` | 渲染器 + 生成器                                  | 仅表现层   |
| `atlas.html`                              | 构建的图集；每次重建后在同一 URL 重新发布        | 否（生成） |
| `SYSTEM.md`                               | 构建的文本孪生                                   | 否（生成） |
| `CONTEXT.md`                              | 词汇表，每名词一行                               | 手动       |
| `adr/`                                    | 难以逆转的决策                                   | 手动       |
| `research/`                               | 深入证据                                         | 仅追加     |

## Procedure

按顺序遵循 — 每一步都来自第一轮的修正。

1. **在绘制前阅读输入。** 愿景文档、仓库的现有表面，以及用户允许的任何先前艺术（先问 — 他们可能禁止某个分支或来源）。如果你将在框架上构建，先读其文档；把长文档交给子 agent，通过 `delegate_task` 提出你的具体设计问题，让它返回带 gotcha 和"它不给我们什么"列表的入门。在此之前绘制会产生与任何真实事物都不对应的框。
2. **在绘制前讨论。** 在聊天中提出结构，映射到运行时的真实原语，并只问你无法从仓库推导的问题。其余取默认并说明取了哪些。
3. **第一份图集 — 整个系统。** 把 `assets/` 复制到图集主目录（把 `data.example.mjs` 重命名为 `data.mjs`），填充数据，用 `node` 构建，发布。**图集主目录在哪里取决于仓库的文档策略** — 提交任何东西前先问。文档友好的仓库：树内的 `docs/{system}/atlas/`。只提交 ADR 和 `CONTEXT.md` 的仓库：把图集、`SYSTEM.md` 和 `research/` 放在 git-ignored 的临时目录，并在发布时把 `SYSTEM.md` + research 附加到 spec issue。（提交整个集合曾产生一个 3,900 行的 docs PR 和四个审查轮次，用来调和同一设计的三种重述。）如需要，通过 skill_view 加载 design-md 或 architecture-diagram 技能以获取 HTML 产物指导；无论如何都读 `references/design-language.md` 获取视觉规则。
4. **渐进式披露。** 一次看整个系统读起来像噪声。约十个章节；每个最多增加三个结构并运行一个只触及已揭示结构的小流程；最后一章显示一切并带流程选择器。未揭示的结构留在索引中，变暗，并标其章节号。面板摘要优先：一句话，然后折叠 _Read more_ 和 _Steps_。
5. **形状与标签。** 框上的字母不够。给每个角色一个形状，并在每个结构下的画布上放一个可读的名称标签 — 见 design-language。
6. **文本孪生。** `CONTEXT.md` 是词汇表且仅此而已（名词，每行一个）；ADR 仅用于难以逆转、无上下文就令人惊讶、且真正权衡结果的决策 — 这两样是树内部分。`SYSTEM.md` 是生成的，`research/` 保存证据；两者都与图集同在（临时目录或 `docs/`，按步骤 3）。除非被要求，不要开 issue。
7. **按问题 ID 反馈。** 每个问题都是 `Q-<code><n>`，带状态：开放（字符串）、已解决 `{q, r}`（答案 + 日期）或路由 `{q, to}`（交给具名的下一步）。记录用户的话。如果他们说某事"不是问题"，丢弃；如果他们说"我不懂这个"，在解决前用具体例子解释。每轮之后：重建、重新发布、更新 memory。
8. **深入研究反馈。** 用子 agent（`delegate_task`）针对一个共享简报进行研究（我们拥有的接口、区分候选的需求、用于成本的使用模型、固定的交付形状）。写带标准化 cost/fit 网格的综合。把 resolution 折叠进数据，作为 `{q, r: '… (from the deep dive, date)'}`。如果用户拒绝某个提案，清理 _每个_ 文件并重写 — 仅在顶部加横幅不够。
9. **保持最新。** 一个来源，每次变更后重建并重新发布，从不手编生成文件，并在 docs 文件夹留一个 `README.md` 解释集合（见 `references/process-and-lessons.md` 中的表格）。

## Publishing

`atlas.html` 除了 Google Fonts 样式表外是自包含的。本地预览时，在 loopback 提供文件夹（`npx serve -l tcp://127.0.0.1:3000` 或 `python3 -m http.server --bind 127.0.0.1`）。要分享图集，把它发布到仓库的 pages 主机或其他批准的主机并交出该 URL。每次数据变更后在同一 URL 重新发布，并把它放在 `META.artifactUrl` 中，以便 `SYSTEM.md` 链接到已发布的图集。

## Pitfalls

- 保持 `<!doctype html>` 在最前，`<meta charset="utf-8">` 紧随其后 — 否则 quirks mode 和 mojibake 箭头。
- 渲染器每次绘制都重建整个场景：悬停处理器中 stray 的 `render()` 会分离光标下的元素，浏览器停止合成点击 — 地图在截图中看起来完美而什么也不响应。
- 某些应用内浏览器把 `file://` 渲染为静态快照；通过静态服务器验证，不要从磁盘。
- 永远不要删除问题 — 解决或标记为 dropped，以便 ID 保持稳定。
- 每个决策后，用 `search_files` 在输出中搜索过时词（`pending`、旧模型名、被拒绝的设计）— 读者会读一切。
- 通过 shell heredoc 传递大型 HTML/JS 很脆弱；使用 `write_file` 并保持数据块 JSON 可序列化。

## Verification

- `node <atlas home>/atlas/build.mjs` 以 0 退出并写入 `SYSTEM.md` 和 `atlas.html`。
- 语法检查构建的脚本（`new Function(js)`），然后在真实浏览器中以 ~1280×800 打开服务的页面；检查第一个章节、中间章节、最后一章、内部视图和浅色主题。
- 点击一个结构并确认面板显示 **pinned** 并提供 _Go inside_；点击一个数据包点并确认 payload 打开。
- 每个结构都有 `one`、`what`、`how`、`short` 标签、角色 `kind` 和其问题；ghosts 被标记；章节存在且带每章节流程；最后一章是整个系统。
- `SYSTEM.md` 包含决策表、带 ID 和状态的问题索引，以及 "how this file is maintained" 页脚。
- 项目 memory 记录图集 URL、docs 路径、带日期的锁定决策、用户拒绝了什么以及为什么，以及下一步。
