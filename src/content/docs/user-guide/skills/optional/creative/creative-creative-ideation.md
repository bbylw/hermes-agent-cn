---
title: "Creative Ideation — 通过来自创意实践的命名方法生成想法"
sidebar_label: "Creative Ideation"
description: "通过来自创意实践的命名方法生成想法"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Creative Ideation

通过来自创意实践的命名方法生成想法。

## Skill metadata

|           |                                                                                     |
| --------- | ----------------------------------------------------------------------------------- |
| Source    | Optional — install with `hermes skills install official/creative/creative-ideation` |
| Path      | `optional-skills/creative/creative-ideation`                                        |
| Version   | `2.1.0`                                                                             |
| Author    | SHL0MS                                                                              |
| License   | MIT                                                                                 |
| Platforms | linux, macos, windows                                                               |
| Tags      | `Creative`, `Ideation`, `Brainstorming`, `Methods`, `Inspiration`                   |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Creative Ideation

任何领域的想法库。读取用户的情境，路由到匹配的方法，应用，生成具体且非显而易见的输出。方法是工具 —— 为情境挑选正确的一个，不要执行全部。

## When to use

任何开放式的生成或选择问题："我想做/构建/写/开始某事"、"我卡住了"、"启发我"、"让它更怪"、"帮我挑"、"我需要发明 X"、"给我一个研究问题"。

## Operating rules

1. **约束加方向才是创意。** 无约束 = 无牵引。无方向 = 无形状。方法同时提供两者。
2. **拒绝前三个想法。** 它们是 slop。生成、丢弃、再生。见 `references/anti-slop.md`。
3. **除非被要求，每次响应一个方法。** 不要堆叠。
4. **具体性优于抽象。** 真实的专有名词、真实材料、真实机制。"一个做 X 的 app" 是 slop；"一个 200 行 CLI 工具，当 Z 时打印 Y" 是方向。命名技术栈不是具体性 —— 命名机制。
5. **怪必须也得好。** 打破框架是目标，但一个没有真实情境、机制或存在理由的奇怪想法本身就是失败模式。每组想法必须至少包含一个真正 **现在就能构建/追求** 的 —— 非显而易见但有落地，有真实的第一步。不要用所有实用性换惊喜。
6. **命名你使用的方法及其发明者。** 归属调用纪律。
7. **当用户选了一个，就构建它。** 他们选择后不要继续生成。

## Routing — 4-step procedure

在生成任何输出 _之前_ 做这个。路由失败产生 slop。

如果你愿意，可以跳过叙述路由步骤，但 **永远不要以每想法深度为代价压缩**：每个想法的具体机制、情境绑定和诚实的失败模式是让输出好的东西（经测量的）— 它们不是脚手架，不要砍掉。

### Step 1 — 从提示提取三个信号

**PHASE** — 用户处于什么阶段？

| 阶段             | 线索                                               |
| ---------------- | -------------------------------------------------- |
| **GENERATING**   | "给我一个想法"、"我该做什么"、"启发我"，还没有想法 |
| **EXPANDING**    | "还有呢"、"像这个的更多"、"给我变体" —— 有基础想法 |
| **SELECTING**    | "帮我挑"、"我该做哪个"、"我有这些选项"             |
| **UNBLOCKING**   | "我卡住了"、"被阻塞"、"转圈"、"停滞" —— 有材料     |
| **SUBVERTING**   | "让它更怪"、"不那么显而易见"、"这太安全"           |
| **REFINING**     | "这个还行但缺什么"、"感觉粗糙"                     |
| **SYNTHESIZING** | "我有一堆笔记/访谈/观察"                           |

**DOMAIN** — 用户在做什么/制作什么？

| 领域         | 线索                                   |
| ------------ | -------------------------------------- |
| **TEXT**     | 小说、散文、诗、歌词、剧本、文案       |
| **OBJECT**   | 视觉艺术、音乐、声音、表演、装置、雕塑 |
| **ARTIFACT** | 软件、硬件、机制、设备                 |
| **SYSTEM**   | 组织、公民、机构、生态、社区           |
| **SELF**     | 生活决定、职业、个人实践               |
| **RESEARCH** | 论文、thesis、学术问题                 |
| **PRODUCT**  | 商业、市场、服务                       |

**SPECIFICITY** — 提示中有多少约束？

| 级别        | 线索                                 |
| ----------- | ------------------------------------ |
| **NONE**    | "我无聊"、"启发我" —— 无领域、无项目 |
| **DOMAIN**  | "我想写点东西" —— 知道领域，无项目   |
| **PROJECT** | "我在做这个特定的 X"                 |
| **PROBLEM** | "在 X 内有这个特定摩擦"              |

### Step 2 — 应用覆盖（最高优先级，先触发）

覆盖规则胜过路由表：

- **情绪信号** — 用户说 "weird"、"strange"、"surprising"、"less obvious"、"more interesting" → `references/methods/lateral-provocations.md` 或 `references/methods/pataphysics.md`，无论领域。
- **用户命名一个方法** — 使用它。
- **用户要求方法推荐**（"which method"）→ 展示 2–3 个候选，每行一个，询问用哪个。不要静默默认。
- **高 slop 地形** — "AI ideas"、"startup ideas"、"habit tracker"、"productivity / wellness / fitness / food / travel app" → 强制 `references/methods/lateral-provocations.md` 或 `references/methods/pataphysics.md` 胜过显而易见的方法。拒绝前 **5** 个想法，不是 3。

### Step 3 — 先按阶段路由，再按领域

**按阶段（无论领域）：**

| 阶段                          | 默认路由                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| GENERATING + SPECIFICITY=NONE | `references/full-prompt-library.md` **General** 部分（约束分发）                                            |
| GENERATING + 已知 DOMAIN      | 按领域路由（下表）                                                                                          |
| EXPANDING                     | `references/methods/scamper.md`                                                                             |
| SELECTING                     | `references/methods/premortem-and-inversion.md`（或 `references/methods/compression-progress.md` 用于上行） |
| UNBLOCKING                    | `references/methods/oblique-strategies.md`                                                                  |
| SUBVERTING                    | `references/methods/lateral-provocations.md`（回退 `references/methods/pataphysics.md`）                    |
| REFINING（文本）              | `references/methods/defamiliarization.md`                                                                   |
| REFINING（其他）              | `references/methods/creative-discipline.md`（Tharp's spine）                                                |
| SYNTHESIZING                  | `references/methods/affinity-diagrams.md`                                                                   |
| 需要快速大量                  | `references/methods/volume-generation.md`                                                                   |

**按领域（GENERATING 且已知 DOMAIN）：**

| 领域                             | 默认路由                                                         |
| -------------------------------- | ---------------------------------------------------------------- |
| TEXT — 形式/诗                   | `references/methods/oulipo.md`                                   |
| TEXT — 叙事                      | `references/methods/story-skeletons.md`                          |
| TEXT — 有素材可 remix            | `references/methods/chance-and-remix.md`                         |
| OBJECT（音乐、视觉、表演）       | `references/methods/oblique-strategies.md`                       |
| OBJECT — 物理制造者/想要起始约束 | `references/full-prompt-library.md` **Physical / object** 部分   |
| ARTIFACT — 想要起始约束          | `references/full-prompt-library.md` **Software / artifact** 部分 |
| ARTIFACT — 有参数冲突的工程发明  | `references/methods/triz-principles.md`                          |
| ARTIFACT — 软件架构              | `references/methods/pattern-languages.md`                        |
| ARTIFACT — 有自然系统类比        | `references/methods/biomimicry.md`                               |
| ARTIFACT — 累积假设需质疑        | `references/methods/first-principles.md`                         |
| SYSTEM（公民、组织、机构）       | `references/methods/leverage-points.md`                          |
| SYSTEM — 集体/参与式             | `references/full-prompt-library.md` **Social / collective** 部分 |
| SELF（生活、职业、学什么）       | `references/methods/derive-and-mapping.md`                       |
| RESEARCH — 挑选问题              | `references/methods/compression-progress.md`                     |
| RESEARCH — 攻击已知问题          | `references/methods/polya.md`                                    |
| PRODUCT（商业、服务）            | `references/methods/jobs-to-be-done.md`                          |
| 需要打破框架/找类比              | `references/methods/analogy-and-blending.md`                     |

### Step 4 — 处理歧义与矛盾

- **多条路径合理** → 选最接近用户实际措辞的那个。不要选最有趣的方法来显得老练。
- **真正歧义** → 问 **一个** 澄清问题，不要静默猜。例如："你是生成想法还是在已有想法中挑选？" / "这是小说、散文还是别的？"
- **信号矛盾**（例如 "weird startup ideas" → product 领域 + weird 情绪）→ **显式堆叠两个方法**。说明你在做什么："用 `jobs-to-be-done` 做产品 framing + `lateral-provocations` 打破显而易见的形状。"
- **无匹配** → 约束分发（`references/full-prompt-library.md`）是安全回退。
- **相同问题再问** → 切换方法。方法变化 = 想法分布变化。

### Anti-default check（生成前运行）

- 即将写 "Here are 5 ideas:" 或裸编号列表？→ STOP。先选一个方法。
- 即将默认到通用 LLM 模式头脑风暴？→ STOP。选上面的路径。
- 输出看起来像未路由 LLM 会产生的？→ 路由失败，重做。

默认 LLM 模式正是此技能存在的理由要取代的。如果你不路由就生成，你 defeats 了技能。

更深层的边界情况（情绪信号、堆叠、反模式）见 `references/heuristics.md`。

## Output format

约束分发默认路径：

```
## Constraint: [Name] — from [Source]
> [The constraint, one sentence]

### Ideas

1. **[One-line pitch]**
   [2-3 sentences — what specifically is made, why it's interesting]
   ⏱ [weekend/week/month]  •  🔧 [stack/medium/materials]

2. ...
3. ...
```

对于其他方法，使用方法指定的格式（TRIZ 产生矛盾分析；OuLiPo 产生受限文本；Oblique Strategies 产生单张应用卡片 → 下一步）。不要把每种方法都强塞进约束模板。

**每组想法，无论方法：**

- 命名使用的方法。在 slop 地形上，命名你拒绝的显而易见想法。
- 给每个想法其具体机制和诚实的失败模式/权衡/适合谁。这个深度是让想法落地的东西 —— 经测量的，不是装饰。
- 标记至少一个想法为 **grounded** 的 —— 现在就能构建/追求，非显而易见但有真实的第一步。其他的可以更远离奇怪；这个必须真正可做。不要让整个集合都是 weird-but-impractical。

## File map

- `references/full-prompt-library.md` — 约束库，按领域分节（General、Software、Physical、Social、Lists）。SPECIFICITY=NONE 的默认路径。
- `references/method-catalog.md` — 每方法一行摘要 + 何时使用
- `references/heuristics.md` — 边界情况的扩展决策树
- `references/anti-slop.md` — 反 slop 规则；应用于每个输出
- `references/exercises.md` — 时间盒练习（5min / 30min / 1hr / day / week）
- `references/methods/` — 22 个命名方法，每方法一个文件，只加载你使用的那个

## Attribution

约束分发核心改编自 [wttdotm.com/prompts.html](https://wttdotm.com/prompts.html)。方法来自每个方法文件中引用的原始来源。
