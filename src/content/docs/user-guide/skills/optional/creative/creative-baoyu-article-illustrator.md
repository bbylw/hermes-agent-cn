---
title: "Baoyu 文章配图 — 文章插图：类型 × 风格 × 配色一致性"
sidebar_label: "Baoyu 文章配图"
description: "文章插图：类型 × 风格 × 配色一致性"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Baoyu 文章配图

文章插图：保持类型 × 风格 × 配色方案的一致性。

## 技能元数据

|          |                                                                                             |
| -------- | ------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/creative/baoyu-article-illustrator` 安装        |
| 路径     | `optional-skills/creative/baoyu-article-illustrator`                                        |
| 版本     | `1.57.0`                                                                                    |
| 作者     | 宝玉 (JimLiu)                                                                               |
| 许可证   | MIT                                                                                         |
| 支持平台 | linux, macos, windows                                                                       |
| 标签     | `article-illustration`, `creative`, `image-generation`                                      |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 文章配图助手（Article Illustrator）

改编自 [baoyu-article-illustrator](https://github.com/JimLiu/baoyu-skills)，专为 Hermes Agent 的工具生态打造。

分析文章内容，定位配图位置，并生成在**类型 × 风格 × 配色方案**上保持一致的插图。

## 适用场景

当用户要求为文章配图、向文章添加图片、为内容生成插图，或使用“为文章配图”、“illustrate article”、“add images”等表述时触发此技能。用户提供文章（文件路径或粘贴的文本内容），并可选择指定配图类型、风格、配色方案或密度。

## 三个维度

| 维度                    | 控制项           | 示例                                                             |
| ----------------------- | ---------------- | ---------------------------------------------------------------- |
| **类型（Type）**        | 信息结构         | infographic, scene, flowchart, comparison, framework, timeline   |
| **风格（Style）**       | 视觉呈现方式     | notion, warm, minimal, blueprint, watercolor, elegant            |
| **配色方案（Palette）** | 色彩方案（可选） | macaron, warm, neon — 覆盖风格的默认配色                         |

自由组合：`type=infographic, style=vector-illustration, palette=macaron`。

或者使用预设：`edu-visual` → 一步确定类型 + 风格 + 配色方案。详见 [style-presets.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/style-presets.md)。

## 类型说明

| 类型          | 最适用于             |
| ------------- | -------------------- |
| `infographic` | 数据、指标、技术内容 |
| `scene`       | 叙事、情感类内容     |
| `flowchart`   | 流程、工作流         |
| `comparison`  | 并列对比、选项比较   |
| `framework`   | 模型、系统架构       |
| `timeline`    | 历史沿革、演进过程   |

## 风格说明

请参阅 [references/styles.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/styles.md)，了解核心风格、完整风格图库以及类型 × 风格的兼容性。

## 输出目录结构

<!-- ascii-guard-ignore -->

```
{output-dir}/
├── source-{slug}.{ext}    # Only for pasted content
├── outline.md
├── prompts/
│   └── NN-{type}-{slug}.md
└── NN-{type}-{slug}.png
```

<!-- ascii-guard-ignore-end -->

**默认输出目录**：

| 输入形式       | 输出目录                                    | Markdown 插入路径                                 |
| -------------- | ------------------------------------------- | ------------------------------------------------- |
| 文章文件路径   | `{article-dir}/imgs/`                       | `imgs/NN-{type}-{slug}.png`                       |
| 粘贴的文本内容 | `illustrations/{topic-slug}/`（当前工作目录） | `illustrations/{topic-slug}/NN-{type}-{slug}.png` |

如果用户要求采用不同的目录布局（例如将图片直接放在文章同级目录，或使用 `illustrations/` 子目录），请按用户要求执行。

**短标识符（Slug）**：2-4 个词，采用 kebab-case（短横线分隔小写）。**命名冲突**：在末尾追加 `-YYYYMMDD-HHMMSS`。

## 核心原则

- **可视化核心概念，而非字面隐喻** — 如果文章中使用了比喻（例如“电锯切西瓜”），应具象化其背后的核心概念，而不是直接画出比喻的字面画面。
- **标签使用文章真实数据** — 使用文章中实际出现的数字、术语和引述，避免使用通用的占位符文本。
- **提示词文件是可复现性记录** — 在生成任何图片之前，每张配图都必须在 `prompts/` 目录下保存对应的提示词文件。
- **清除敏感信息** — 在向磁盘写入任何内容前，先扫描源内容中是否包含 API 密钥、令牌（token）或凭据并予以剔除。

## 工作流程

```
- [ ] Step 1: Detect reference images (if provided)
- [ ] Step 2: Analyze content
- [ ] Step 3: Confirm settings (clarify tool)
- [ ] Step 4: Generate outline
- [ ] Step 5: Generate prompts
- [ ] Step 6: Generate images (image_generate)
- [ ] Step 7: Finalize
```

### 第 1 步：检测参考图片

如果用户提供了参考图片（内联粘贴的路径、附件或 URL）：

1. 针对每张参考图片，调用 `vision_analyze`，传入图片路径/URL 并询问其风格、配色方案、构图和主体内容。通过 `write_file` 将返回的描述记录到 `{output-dir}/references/NN-ref-{slug}.md`。
2. **切勿**尝试通过 `write_file` / `read_file` 复制二进制文件——这些工具仅支持纯文本。如需在本地保留副本作为记录，请使用 `terminal`（`cp "$src" "{output-dir}/references/NN-ref-{slug}.{ext}"`）。本技能本身无需读取二进制图像，仅依赖视觉分析描述即可工作。
3. 由于 `image_generate` 不接受图片作为输入，视觉分析描述将在第 5 步中嵌入到提示词里。

完整流程详见：[references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/workflow.md#step-1-detect-reference-images)。

### 第 2 步：内容分析

| 分析维度 | 输出内容                                                               |
| -------- | ---------------------------------------------------------------------- |
| 内容类型 | Technical（技术）/ Tutorial（教程）/ Methodology（方法论）/ Narrative（叙事） |
| 配图目的 | information（信息传递）/ visualization（可视化）/ imagination（意象呈现） |
| 核心论点 | 2-5 个主要观点                                                         |
| 配图位置 | 适合通过插图提升表达效果的段落位置                                     |

读取文章来源（文件路径 → `read_file`，或直接读取粘贴的文本），并使用 `write_file` 将分析结果写入 `{output-dir}/analysis.md`。

完整流程详见：[references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/workflow.md#step-2-analyze)。

### 第 3 步：确认参数设置

使用 `clarify` 工具。将相互独立的问题放在同一个 `questions` 数组中（最多 5 个）。若用户的请求中已包含某个问题的答案，则跳过该问题。

| 顺序 | 问题                                         | 选项                                                                                                     |
| ---- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Q1   | **预设或类型**                               | [推荐预设]、[备选预设]，或手动指定：infographic, scene, flowchart, comparison, framework, timeline, mixed |
| Q2   | **配图密度**                                 | minimal (1-2)、balanced (3-5)、per-section（推荐）、rich (6+)                                           |
| Q3   | **风格** _（若 Q1 已选预设则跳过）_          | [推荐]、minimal-flat、sci-fi、hand-drawn、editorial、scene、poster                                       |
| Q4   | **配色方案** _（可选）_                      | Default（风格默认配色）、macaron、warm、neon                                                             |
| Q5   | **语言** _（仅当文章语言不明确时询问）_      | 文章语言 / 用户语言                                                                                      |

连续使用 `clarify` 提问不要超过 2-3 个问题。如果用户在请求中已经指定了这些参数，则完全跳过此步骤。

完整流程详见：[references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/workflow.md#step-3-confirm-settings)。

### 第 4 步：生成大纲 → `outline.md`

使用 `write_file` 保存 `{output-dir}/outline.md`，其中包含 frontmatter（type、density、style、palette、image_count）以及每张配图的条目：

```yaml
## Illustration 1
**Position**: [section/paragraph]
**Purpose**: [why]
**Visual Content**: [what to show]
**Filename**: 01-infographic-concept-name.png
```

完整模板详见：[references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/workflow.md#step-4-generate-outline)。

### 第 5 步：生成提示词

**阻塞条件（BLOCKING）**：在生成任何图片之前，每张配图都必须先保存提示词文件——提示词文件是保证可复现性的记录。

针对每张配图：

1. 按照 [references/prompt-construction.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/prompt-construction.md) 创建提示词文件。
2. 使用 `write_file` 保存至 `{output-dir}/prompts/NN-{type}-{slug}.md`，并附带 YAML frontmatter。
3. 提示词**必须**使用对应类型的模板，并包含结构化分段（ZONES / LABELS / COLORS / STYLE / ASPECT）。
4. LABELS **必须**包含文章中的具体数据：实际数字、术语、指标、引述。
5. 根据提示词 frontmatter 处理参考图（`direct`/`style`/`palette`）——对于 `direct` 用法，需将参考图的文本描述嵌入提示词中（因为 `image_generate` 不支持直接传入参考图片）。

### 第 6 步：生成图片

针对每个提示词文件：

1. 调用 `image_generate(prompt=..., aspect_ratio=...)`。`image_generate` 会返回包含图片 URL 的 JSON 结果；它**不会**直接写入磁盘，也**不接受**输出路径参数。
2. 将提示词中的 `ASPECT` 映射到 `image_generate` 的枚举值：`16:9` → `landscape`，`9:16` → `portrait`，`1:1` → `square`。自定义比例 → 映射至最接近的命名宽高比。
3. 通过 `terminal` 将返回的 URL 下载到 `{output-dir}/NN-{type}-{slug}.png`（例如 `curl -sSL -o "{output-dir}/NN-{type}-{slug}.png" "{url}"`）。
4. 如果生成失败，自动重试一次。

注意：底层的图像生成后端由用户配置（默认：FAL FLUX 2 Klein 9B），无法通过 `image_generate` 由智能体自行切换。不要在提示词中写入模型名称并期望其进行路由选择。

### 第 7 步：完成收尾

在对应段落之后插入 `![description](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/{relative-path}/NN-{type}-{slug}.png)`。替代文本（Alt text）：使用文章所用语言编写简明描述。

输出完成报告：

```
Article Illustration Complete!
Article: [path] | Type: [type] | Density: [level] | Style: [style] | Palette: [palette or default]
Images: X/N generated
```

## 修改与调整

| 操作 | 步骤                                               |
| ---- | -------------------------------------------------- |
| 编辑 | 更新提示词 → 重新生成图片 → 更新图片引用           |
| 新增 | 确定位置 → 编写提示词 → 生成图片 → 更新大纲 → 插入文章 |
| 删除 | 删除文件 → 移除图片引用 → 更新大纲                 |

## 参考文档

| 文件                                                                                                                                                                             | 内容                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| [references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/workflow.md)                       | 详细操作流程                             |
| [references/usage.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/usage.md)                             | 调用示例                                 |
| [references/styles.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/styles.md)                           | 风格图库 + 配色图库                      |
| [references/style-presets.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/style-presets.md)             | 预设快捷方式（类型 + 风格 + 配色方案）   |
| [references/prompt-construction.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-article-illustrator/references/prompt-construction.md) | 提示词模板                               |
## 常见陷阱

1. **数据完整性至关重要** — 切勿总结、转述或篡改原始统计数据。“增长 73%”必须原样保留为“增长 73%”。
2. **清除敏感信息** — 在将源内容写入任何输出文件之前，先扫描其中的 API 密钥、令牌或凭据。
3. **不要按字面意思绘制隐喻** — 应将其背后的核心概念可视化。
4. **提示词文件不可或缺** — 未先保存提示词文件就不要生成图像。正是该文件让你日后能够重新生成或切换生成后端。
5. **`image_generate` 的宽高比** — 该工具支持 `landscape`、`portrait` 和 `square`。自定义比例会映射到最接近的选项。
6. **`image_generate` 返回的是 URL，而非本地文件** — 在向文章中插入本地图片路径之前，务必先通过 `terminal`（`curl`）下载图片。
7. **无法从 Agent 端选择后端** — `image_generate` 会直接使用用户配置的模型（默认为 FAL FLUX 2 Klein 9B）。不要在提示词中写入 `"use <model> to generate this"` 并指望它能路由到对应模型。
