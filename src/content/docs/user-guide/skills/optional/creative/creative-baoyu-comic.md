---
title: "Baoyu Comic — 知识漫画：科普教育、人物传记、教程指南"
sidebar_label: "Baoyu Comic"
description: "知识漫画：科普教育、人物传记、教程指南"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Baoyu Comic

知识漫画：科普教育、人物传记与教程指南。

## 技能元数据

| | |
| --------- | ------------------------------------------------------------------------------- |
| 来源 | 可选 — 使用 `hermes skills install official/creative/baoyu-comic` 安装 |
| 路径 | `optional-skills/creative/baoyu-comic` |
| 版本 | `1.56.1` |
| 作者 | 宝玉 (JimLiu) |
| 许可证 | MIT |
| 支持平台 | linux, macos, windows |
| 标签 | `comic`, `knowledge-comic`, `creative`, `image-generation` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 知识漫画生成器

改编自 [baoyu-comic](https://github.com/JimLiu/baoyu-skills)，专为 Hermes Agent 的工具生态打造。

通过灵活的“画风 × 基调”组合创作原创知识漫画。

## 适用场景

当用户要求创作知识漫画、科普教育漫画、人物传记漫画或教程漫画，或使用“知识漫画”、“教育漫画”、“Logicomix-style”等表述时触发此技能。用户提供内容（文本、文件路径、URL 或主题），并可选择指定画风、基调、版面布局、宽高比或语言。

## 参考图像

Hermes 的 `image_generate` 工具**仅支持提示词（prompt-only）**——它只接收文本提示词和宽高比并返回图片 URL，**不**接收参考图像。当用户提供参考图像时，请从中**以文本形式提取特征**，并将其嵌入每一页的提示词中：

**接收输入**：接收用户提供的文件路径（或在对话中粘贴的图片）。

- 提供文件路径 → 将其复制到漫画输出目录旁的 `refs/NN-ref-{slug}.{ext}`，以便溯源
- 粘贴了图片但无路径 → 通过 `clarify` 向用户询问文件路径，或以文本形式提取画风特征作为兜底方案
- 无参考图 → 跳过此部分

**使用模式**（针对每张参考图）：

| 用途 | 效果 |
| --------- | ------------------------------------------------------------ |
| `style` | 提取画风特征（线条处理、质感、氛围）并附加到每一页的提示词正文中 |
| `palette` | 提取十六进制配色并附加到每一页的提示词正文中 |
| `scene` | 提取场景构图或主体说明并附加到相关页面的提示词中 |

当存在参考图时，**记录在每页提示词的 frontmatter 中**：

```yaml
references:
  - ref_id: 01
    filename: 01-ref-scene.png
    usage: style
    traits: "muted earth tones, soft-edged ink wash, low-contrast backgrounds"
```

角色一致性通过 `characters/characters.md`（在步骤 3 编写）中的**文本描述**来保障，这些描述会直接内联嵌入到每一页的提示词（步骤 5）中。步骤 7.1 生成的可选 PNG 角色设定表是供人工审阅的产物，而非 `image_generate` 的输入。

## 选项

### 视觉维度

| 选项 | 可选值 | 说明 |
| ----------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Art（画风） | ligne-claire（默认）、manga、realistic、ink-brush、chalk、minimalist | 画风与渲染技法 |
| Tone（基调） | neutral（默认）、warm、dramatic、romantic、energetic、vintage、action | 情绪与氛围 |
| Layout（版面） | standard（默认）、cinematic、dense、splash、mixed、webtoon、four-panel | 分格排布方式 |
| Aspect（宽高比） | 3:4（默认，竖版）、4:3（横版）、16:9（宽屏） | 页面宽高比 |
| Language（语言） | auto（默认）、zh、en、ja 等 | 输出语言 |
| Refs（参考图） | 文件路径 | 用于提取画风/配色特征的参考图像（不会传给生图模型）。参见上文[参考图像](#参考图像)。 |

### 局部工作流选项

| 选项 | 说明 |
| --------------- | ----------------------------------------------- |
| Storyboard only | 仅生成分镜脚本，跳过提示词与图像生成 |
| Prompts only | 生成分镜脚本和提示词，跳过图像生成 |
| Images only | 根据已有提示词目录直接生成图像 |
| Regenerate N | 仅重新生成指定页面（例如 `3` 或 `2,5,8`） |

详情见：[references/partial-workflows.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/partial-workflows.md)

### 画风、基调与预设目录

- **画风（Art styles）**（6 种）：`ligne-claire`、`manga`、`realistic`、`ink-brush`、`chalk`、`minimalist`。完整定义位于 `references/art-styles/<style>.md`。
- **基调（Tones）**（7 种）：`neutral`、`warm`、`dramatic`、`romantic`、`energetic`、`vintage`、`action`。完整定义位于 `references/tones/<tone>.md`。
- **预设（Presets）**（5 种），除常规的“画风 + 基调”外还包含专属规则：

  | 预设 | 等效组合 | 核心特色 |
  | --------------- | ---------------------------------------- | ------------------------------------------------------------- |
  | `ohmsha` | manga + neutral | 视觉隐喻、避免单调的人头特写（talking heads）、机械/原理拆解展示 |
  | `wuxia` | ink-brush + action | 气韵特效、动作打斗画面、浓郁氛围感 |
  | `shoujo` | manga + romantic | 装饰性元素、细腻眼部刻画、浪漫情感节拍 |
  | `concept-story` | manga + warm | 视觉符号体系、成长弧光、对话与动作平衡 |
  | `four-panel` | minimalist + neutral + four-panel layout | 起承转合结构、黑白 + 局部点缀色、火柴人式简笔角色 |

  完整规则位于 `references/presets/<preset>.md`——选用预设时请加载对应文件。

- **兼容性矩阵**与**内容信号 → 预设**对照表位于 [references/auto-selection.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/auto-selection.md)。在步骤 2 推荐组合前请先阅读该文件。

## 文件结构

输出目录：`comic/{topic-slug}/`

- Slug：由主题提炼的 2–4 个单词的 kebab-case 标识（例如 `alan-turing-bio`）
- 命名冲突时：追加时间戳（例如 `turing-story-20260118-143052`）

**目录内容**：

| 文件 | 说明 |
| ------------------------------------ | ------------------------------------------------------------- |
| `source-{slug}.md` | 保存的源内容（kebab-case 形式的 slug 与输出目录一致） |
| `analysis.md` | 内容分析 |
| `storyboard.md` | 含分格拆解的分镜脚本 |
| `characters/characters.md` | 角色定义 |
| `characters/characters.png` | 角色设定参考表（从 `image_generate` 下载） |
| `prompts/NN-{cover\|page}-[slug].md` | 图像生成提示词 |
| `NN-{cover\|page}-[slug].png` | 生成的图像（从 `image_generate` 下载） |
| `refs/NN-ref-{slug}.{ext}` | 用户提供的参考图像（可选，用于溯源） |

## 语言处理

**检测优先级**：

1. 用户指定的语言（显式选项）
2. 用户的对话语言
3. 源内容的语言

**规则**：所有交互均使用用户的输入语言：

- 分镜大纲与场景描述
- 图像生成提示词
- 用户选择项与确认提示
- 进度更新、提问、报错信息与总结

技术术语保持英文。
## 工作流程

### 进度检查清单

```
Comic Progress:
- [ ] Step 1: Setup & Analyze
  - [ ] 1.1 Analyze content
  - [ ] 1.2 Check existing directory
- [ ] Step 2: Confirmation - Style & options ⚠️ REQUIRED
- [ ] Step 3: Generate storyboard + characters
- [ ] Step 4: Review outline (conditional)
- [ ] Step 5: Generate prompts
- [ ] Step 6: Review prompts (conditional)
- [ ] Step 7: Generate images
  - [ ] 7.1 Generate character sheet (if needed) → characters/characters.png
  - [ ] 7.2 Generate pages (with character descriptions embedded in prompt)
- [ ] Step 8: Completion report
```

### 流程图

```
Input → Analyze → [Check Existing?] → [Confirm: Style + Reviews] → Storyboard → [Review?] → Prompts → [Review?] → Images → Complete
```

### 步骤摘要

| 步骤 | 操作 | 核心输出 |
| ---- | --------------------------------------- | --------------------------------- |
| 1.1 | 分析内容 | `analysis.md`、`source-{slug}.md` |
| 1.2 | 检查现有目录 | 处理冲突 |
| 2 | 确认风格、重点、受众及审核选项 | 用户偏好设置 |
| 3 | 生成分镜脚本与角色设定 | `storyboard.md`、`characters/` |
| 4 | 审核大纲（若用户要求） | 用户确认 |
| 5 | 生成提示词 | `prompts/*.md` |
| 6 | 审核提示词（若用户要求） | 用户确认 |
| 7.1 | 生成角色设定图（如需要） | `characters/characters.png` |
| 7.2 | 生成漫画页面 | `*.png` 文件 |
| 8 | 完成报告 | 摘要 |

### 向用户确认选项

使用 `clarify` 工具确认选项。将彼此独立的问题放入同一个 `questions` 数组中（最多 5 个）；如果某个问题的选项依赖于先前的回答，则单独提问。完整的第 2 步问题集合请参阅 [references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/workflow.md)。

**超时处理（关键）**：`clarify` 可能会返回 `"outcome": "timed_out"`，且回复标记为 `"status": "unanswered"`——这并不代表用户同意对所有项采用默认值。

- 仅对**未回答的问题**按默认值处理。每个问题都是独立的确认点。
- 在下一条消息中**向用户明确展示所使用的默认值**，以便用户有机会纠正：例如 `"Style: defaulted to ohmsha preset (clarify timed out). Say the word to switch."`——未向用户说明的默认值与从未提问毫无区别。
- 不要在单次超时后将第 2 步合并为一次“全部使用默认值”的处理。如果用户确实不在场，虽然五个问题都会处于未作答状态，但用户回来后可以修正明确展示出来的默认值，却无法修正隐式生效的默认值。

### 第 7 步：图像生成

所有图像渲染均使用 Hermes 内置的 `image_generate` 工具。其参数结构仅接受 `prompt` 和 `aspect_ratio`（`landscape` | `portrait` | `square`），且**返回的是 URL**，而非本地文件。因此，每张生成的页面或角色设定图都必须下载到输出目录中。

**提示词文件要求（硬性规定）**：在调用 `image_generate` 之前，必须先将每张图像的完整最终提示词写入 `prompts/` 下的独立文件（命名格式：`NN-{type}-[slug].md`）。提示词文件是用于复现结果的记录。

**宽高比映射** —— 分镜脚本中的 `aspect_ratio` 字段与 `image_generate` 格式的映射关系如下：

| 分镜宽高比 | `image_generate` 格式 |
| -------------------- | ----------------------- |
| `3:4`, `9:16`, `2:3` | `portrait` |
| `4:3`, `16:9`, `3:2` | `landscape` |
| `1:1` | `square` |

**下载步骤** —— 每次调用 `image_generate` 之后：

1. 从工具返回结果中读取 URL
2. 使用**绝对**输出路径拉取图像字节数据，例如 `curl -fsSL "<url>" -o /abs/path/to/comic/<slug>/NN-page-<slug>.png`
3. 在继续生成下一页之前，验证该精确路径下的文件存在且非空

**切勿依赖 shell 的 CWD 持久性来指定 `-o` 路径。** terminal 工具的持久性 shell CWD 可能会在不同批次之间发生变化（会话过期、`TERMINAL_LIFETIME_SECONDS`、失败的 `cd` 导致停留在错误目录）。`curl -o relative/path.png` 是一个隐蔽的陷阱：如果 CWD 发生偏移，文件会写入其他位置而不会报错。**务必向 `-o` 传入完整的绝对路径**，或向 terminal 工具传入 `workdir=<abs path>`。2026 年 4 月的故障案例：由于第 3 批继承了第 2 批的过期 CWD，且命令使用了 `curl -o 06-page-skills.png` 写入了错误目录，导致一部 10 页漫画的第 06–09 页落在了仓库根目录而非 `comic/<slug>/`。Agent 随后花费了数轮对话声称文件已存在，而实际上目标路径中根本没有这些文件。

**7.1 角色设定图** —— 当漫画为包含重复出现角色的多页作品时，生成角色设定图（保存至 `characters/characters.png`，宽高比为 `landscape`）。对于简单预设（例如四格极简漫画）或单页漫画则跳过此步。调用 `image_generate` 之前，`characters/characters.md` 提示词文件必须已存在。渲染出的 PNG 是**面向人工审核的产物**（方便用户直观验证角色设计），并可作为后续重新生成或手动编辑提示词时的参考——它并**不**直接驱动第 7.2 步。各页提示词已于第 5 步根据 `characters/characters.md` 中的**文本描述**编写完成；`image_generate` 无法接受图像作为视觉输入。

**7.2 漫画页面** —— 调用 `image_generate` 之前，每一页的提示词都必须已存在于 `prompts/NN-{cover|page}-[slug].md`。由于 `image_generate` 仅支持文本提示词，角色一致性是通过**在第 5 步将（来自 `characters/characters.md` 的）角色描述内联嵌入到每一页的提示词中**来保证的。无论 7.1 是否生成了 PNG 设定图，都会统一执行该内联嵌入；PNG 仅用于审核与重新生成辅助。

**备份规则**：对于已存在的 `prompts/…md` 和 `…png` 文件，在重新生成之前需先重命名并添加 `-backup-YYYYMMDD-HHMMSS` 后缀。

完整的分步工作流程（分析、分镜、审核关卡、重新生成变体）请参阅：[references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/workflow.md)。

## 参考资料

**核心模板**：

- [analysis-framework.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/analysis-framework.md) - 深度内容分析
- [character-template.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/character-template.md) - 角色定义格式
- [storyboard-template.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/storyboard-template.md) - 分镜结构
- [ohmsha-guide.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/ohmsha-guide.md) - Ohmsha 漫画规范

**风格定义**：

- `references/art-styles/` - 绘画风格（ligne-claire、manga、realistic、ink-brush、chalk、minimalist）
- `references/tones/` - 色调与氛围（neutral、warm、dramatic、romantic、energetic、vintage、action）
- `references/presets/` - 包含特殊规则的预设（ohmsha、wuxia、shoujo、concept-story、four-panel）
- `references/layouts/` - 版式布局（standard、cinematic、dense、splash、mixed、webtoon、four-panel）

**工作流程**：

- [workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/workflow.md) - 完整工作流程详情
- [auto-selection.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/auto-selection.md) - 内容信号分析
- [partial-workflows.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/partial-workflows.md) - 局部工作流程选项

## 页面修改

| 操作 | 步骤 |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| **编辑** | **先更新提示词文件** → 重新生成图像 → 下载新的 PNG |
| **新增** | 在指定位置创建提示词 → 嵌入角色描述并生成图像 → 重新编号后续页面 → 更新分镜脚本 |
| **删除** | 移除对应文件 → 重新编号后续页面 → 更新分镜脚本 |

**重要提示**：更新页面时，务必**先**更新提示词文件（`prompts/NN-{cover\|page}-[slug].md`），再重新生成图像。这样可以确保所有更改均有记录且可复现。

## 常见陷阱与注意事项

- 图像生成耗时：每页约 10–30 秒；失败时自动重试一次
- **务必下载**：将 `image_generate` 返回的 URL 下载为本地 PNG —— 下游工具（以及用户审核）都需要输出目录中的实际文件，而非临时 URL
- **对 `curl -o` 使用绝对路径**：切勿跨批次依赖持久性 shell 的 CWD。隐蔽的陷阱：文件会落入错误目录，随后在目标路径执行 `ls` 时什么也看不到。参见第 7 步“下载步骤”。
- 对敏感公众人物使用风格化替代形象
- **第 2 步确认为必选项** - 请勿跳过
- **第 4/6 步为条件步骤** - 仅当用户在第 2 步要求时才执行
- **第 7.1 步角色设定图** - 建议用于多页漫画，简单预设可选。PNG 仅用于审核与重新生成辅助；页面提示词（在第 5 步编写）使用的是 `characters/characters.md` 中的文本描述，而非 PNG。`image_generate` 不接受图像作为视觉输入
- **清除敏感信息** — 在写入任何输出文件之前，扫描源内容中是否包含 API 密钥、令牌或凭据
