---
title: "Mono Color — 生成单色或双色编辑印刷海报图像"
sidebar_label: "Mono Color"
description: "Generate one- or two-ink editorial print poster images"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Mono Color

生成单色或双色编辑印刷海报图像。

## 技能元数据

|          |                                                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/creative/mono-color` 安装                                                                                                                                              |
| 路径     | `optional-skills/creative/mono-color`                                                                                                                                                                               |
| 版本     | `1.0.0`                                                                                                                                                                                                             |
| 作者     | Yan Liu (adapted by Nous Research)                                                                                                                                                                                  |
| 许可证   | MIT                                                                                                                                                                                                                 |
| 平台     | linux, macos, windows                                                                                                                                                                                               |
| 标签     | `design`、`poster`、`print`、`duotone`、`risograph`、`editorial`、`image-generation`                                                                                                                                |
| 相关技能 | [`baoyu-infographic`](../../bundled/creative/creative-baoyu-infographic.md)、[`meme-generation`](../../optional/creative/creative-meme-generation.md)、[`pixel-art`](../../optional/creative/creative-pixel-art.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 单色编辑印刷技能

把任何用户主题、句子或参考照片转为原创印刷编辑工件，稳定视觉语言：自适应中性基底 + 一或两墨 + 机械复制图像 + 排版张力 + 简洁人声。

本技能设计并生成图像；不模仿任何单一参考、不复制源构图、措辞、logo 或 artwork，且从不使用超过两种印刷墨。

## 何时使用

用户要求单色编辑海报、双色调印刷、risograph/zine 海报、半调照片处理、单墨或双墨封面，或点名 mono-color 风格。中文触发词汇包括 单色海报、双色印刷、单色调视觉、蓝色/绿色孔版印刷、网点照片、复古或当代编辑排版。仅因请求提到颜色而触发不算。

## 前置条件

- Hermes `image_generate` 工具（若未加载，通过 deferred-tool catalog 搜索/描述）。若图像生成不可用，仅交付 prompt 并说明。
- 本技能捆绑的 `design-system/` catalogs（见 Quick Reference）。

## 快速参考

印刷模式：

| 模式        | 何时                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------- |
| 纯单墨      | 用户显式请求一墨、单色或一个具名墨而无第二色                                                      |
| 彩色墨 + 黑 | 安静、观察、自然、建筑、长篇主题；彩色板承载图像，碳/炭黑承载文本                                 |
| 互补双色调  | 通用默认；主板 70–85%，强调 15–30% 带特定角色；回退配对 Cobalt + Terracotta `#2148B8` + `#C65F38` |
| 叠印双色调  | 两板故意重叠；更深的混合区不是第三墨                                                              |

Catalogs（真相源——**确切值冲突时，catalog 胜过任何 prose**；只读与当前决策相关的 catalog）：

| 文件                               | 提供                                             |
| ---------------------------------- | ------------------------------------------------ |
| `design-system/colors.json`        | 基底 ID + 精确 hex、单墨调色板、批准的双墨配对   |
| `design-system/compositions.json`  | 布局家族 ID 与几何                               |
| `design-system/typography.json`    | 排版层级 role ID                                 |
| `design-system/rhythm.json`        | 视觉张力 profile、focal events、unresolved edges |
| `design-system/imperfections.json` | 受控印刷瑕疵 effect ID 与范围                    |
| `design-system/carriers.json`      | 载体信号（海报、期刊页、封面等）                 |

参考：

- `references/visual-language.md` —— 完整 color/space/image-treatment/typography/tone 规则
- `references/composition.md` —— 布局决策流程、布局家族、构图语法、节奏
- `references/quality-gate.md` —— 原创性防火墙、hard avoids、检查清单

## 流程

1. **读取输入。** 提取五件事：
   - **Subject：** 必须保持可识别的一个人、物体、场景或想法。
   - **Intent：** 诗意观察、公告、field note、个人陈述、文化海报或 specimen 页。
   - **Words：** 保留精确提供的文本，原文语言原样——从不翻译或重写。若无文本，发明一句 2-8 词英文 display phrase 且在重试中保持稳定。仅在显式请求时省略文本。
   - **Image role：** hero photograph、isolated specimen、cropped fragment、texture source 或 none。
   - **Representation：** faithful reproduction（默认）或 abstract symbol extraction（用户要求 abstract、artistic、loose、experimental、less realistic 或 less photographic 处理时）。

   对复杂主题，选一个具体视觉比喻；不要图解每一点。若用户提供图像，保留其身份与事实内容——crop/isolate/halftone 它，从不替换 subject 或编造品牌细节。

2. **解析 recipe manifest。** 填满每个字段；不要跳过任何，除非用户要求流程细节否则不暴露 manifest。在 `design-system/` 查找 ID 与精确值。

   ```yaml
   subject: <one recognizable subject>
   intent: <one intent from Input Reading>
   exact_text: <user text, generated 2-8 word phrase, or none>
   text_language: <language of supplied text, otherwise English>
   representation: <faithful reproduction or abstract symbol extraction>
   ratio: <explicit ratio or 3:4>
   carrier: <one carrier ID from design-system/carriers.json or none>
   substrate: <one substrate ID and exact hex from design-system/colors.json>
   mode: <pure one-ink, chromatic + black, complementary duotone, or overprint duotone>
   palette: <one palette ID from design-system/colors.json>
   inks: <the palette's named ink or approved pair with exact hex values>
   plate_roles: <one explicit role per ink plate>
   layout: <one composition ID from design-system/compositions.json>
   empty_paper: <explicit percentage>
   visual_tension: <relaxed, balanced, or assertive from design-system/rhythm.json>
   focal_event: <one strong visual event from design-system/rhythm.json>
   release_zone: <one deliberately quiet region that gives the focal event room>
   unresolved_edge: <one optional edge behavior from design-system/rhythm.json or none>
   image_treatment: <one mechanical reproduction process>
   type_hierarchy: <one role ID from design-system/typography.json>
   disruption: <one deliberate disruption>
   imperfection_seed: <stable hash derived from the resolved recipe>
   imperfections: <0-2 restrained effect IDs for contemporary work, or 2-3 for tactile/vintage work>
   ```

   用户未选时的默认：ratio `3:4`；substrate Neutral White `#FAFAF7`（建筑/技术/克制用 Cool Gray `#E9E9E5`；Pale Beige `#F5F1E8` 仅用于 tactile/archival/nostalgic 主题——不要仅因作品使用 halftone 或 risograph 语言就假设 beige）；mode complementary duotone with Cobalt + Terracotta；empty paper `35%`；tension 反思/休闲/未指定文化主题用 `relaxed`，编辑信息用 `balanced`，仅强制声明用 `assertive`；disruption = 一个 off-center image crop，或无图像时一个 oversized word。显式用户选择覆盖默认，除非违反 two-ink 限制或原创性防火墙。相同输入必须解析到相同 manifest——从不为新奇变化 palette、layout、百分比或 process。

   一致解析通用颜色词：blue→Cobalt，green→Botanical Green，orange→Terracotta Orange，red→Signal Red，purple→Aubergine，black→Charcoal；green+black→Mint Green + Charcoal；blue+orange→Cobalt + Terracotta。精确具名墨始终优先。

3. **选择布局。** 自上而下走 `references/composition.md` 的决策流程，取第一个匹配（events→ruled information poster；botanical→archival plate；repeated object→object field；crossing layers→overprint collage；supplied photo→image field 或 editorial cover；isolated objects→specimen annotation；phrase-as-subject→type-led declaration；essay-like→editorial journal；否则 editorial cover）。

4. **编译 prompt** 为五个紧凑段落，按顺序：
   1. **Canvas and ink：** ratio、精确 substrate hex 与原因、精确 one/two-ink palette hexes、print mode、plate roles、flat front-facing page（无 mockup、frame、desk 或 shadow）。
   2. **Original composition：** layout family、tension profile、one focal event、one release zone、margins（5-9%）、empty-paper percentage（25-55%）、grid、dominant object scale（页面 45-80%）与 edge crop、optional unresolved edge、one manual gesture。
   3. **Subject：** 出现什么；faithful reproduction 时 preservation/crop/halftone/paper exposure；abstract extraction 时 2-4 identity anchors、dominant mass、structural contour、repeated rhythm 与 exposed paper 切过之处。
   4. **Typography and words：** hierarchy、type voices、精确短 display text、以及 headline 与 dominant object 之间显式的 overlap/crossing/split/tight alignment。
   5. **Material and avoids：** dots、fibers、bleed、misregistration，加上 `references/quality-gate.md` 的 hard negative constraints。

   仅描述可见 outcome。从不提及参考艺术家、工作室、sample posters 或 "in the style of"。

5. **生成与检查。** 用编译 prompt 调用 `image_generate`。在 full 与 thumbnail 尺寸下按 `references/quality-gate.md` 的 checklist 检查；失败时重新生成一次（extra ink、缺失 plate roles、empty paper 超出 25-55%、不可识别 subject、无 ≥5x type scale jump、乱码文本、构图复制参考、无可识别 focal event）。若精确文本重试后仍错，生成 text-light base image 并说明 typography 应在 layout tool 中叠加——从不假装扭曲文本正确。

6. **交付。** 保存输出到用户工作目录下的 `./mono-color-output/`（需要时创建），或用户指定的其他位置。呈现：
   1. 生成的图像（路径或渲染）；
   2. 最终 prompt 在 fenced `text` block；
   3. 简短 recipe note：Mode、Ink（精确 hexes）、Layout、Type（editorial + utility voice）、Process，以及一句 Originality sentence 命名与任何提供参考的结构差异。

   仅当用户显式要求或图像生成不可用时停在 prompt-only。

## 陷阱

- **从不使用超过两种印刷墨。** 基底不是墨；叠印混合与密度变化不是额外墨。渐变、彩虹强调与全彩摄影始终 out。
- **Catalog 胜过 prose。** 当 `design-system/` 中的 hex、ID、范围或几何与任何 prose 描述冲突，用 catalog 值。
- **逐字保留提供的文本**——原文语言、确切措辞，除非被要求不翻译。从不因瑕疵效果扭曲 microcopy 或事实文本。
- **从不复制源构图、措辞、logo 或 artwork。** 对任何提供参考，改变至少四项结构特征（见原创性防火墙）。无假签名、masthead、赞助商、URL 或编造品牌。
- **默认当代。** 不要仅因作品使用 halftone 或 limited inks 就加黄纸、sepia、做旧边框或复古道具——仅当用户要求 vintage/archival 氛围时。
- **一个 focal event，一个 release zone。** 从不居中一切，从不像模板一样均匀分布元素，从不在 quiet zone 填装饰。

## 验证

- Manifest 完全解析，所有 ID 存在于 `design-system/` catalogs。
- 结果使用一个有意的 white/gray/pale-beige 基底与 ≤2 墨，plate roles 清晰。
- 25-55% 可见空纸；一个 dominant object 45-80%；headline 明显交叉或锁定它。
- 排版层级显示 5-12x scale jump，≤3 type voices。
- 提供的 subject 与文本精确保留；与每个提供参考 ≥4 结构特征差异。
- 生成了图像（除非请求 prompt-only）并保存在输出目录，且 recipe note 已交付。

## 通知

上游示例 artwork 未包含：源仓库的 `examples/` 为 all-rights-reserved（见上游 ASSET-LICENSE.md）；仅 MIT 许可的文本与 design-system catalogs 被 vendored。代码与文本为 MIT（见 `LICENSE.txt`）。
