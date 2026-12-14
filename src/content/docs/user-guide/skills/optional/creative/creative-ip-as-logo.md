---
title: "IP 作为 Logo — 设计在 32px 下依然清晰可辨的极简可爱 IP 吉祥物标志"
sidebar_label: "IP 作为 Logo"
description: "设计在 32px 下依然清晰可辨的极简可爱 IP 吉祥物标志"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# IP 作为 Logo

设计在 32px 尺寸下依然清晰可辨的极简可爱 IP 吉祥物标志。

## 技能元数据

|                |                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------- |
| 来源           | 可选技能 — 使用 `hermes skills install official/creative/ip-as-logo` 安装                        |
| 路径           | `optional-skills/creative/ip-as-logo`                                                           |
| 版本           | `1.0.0`                                                                                         |
| 作者           | s1dashu（https://github.com/s1dashu，上游仓库 s1dashu/ip-as-logo-skill），由 Hermes Agent 移植   |
| 许可证         | MIT                                                                                             |
| 适用平台       | linux, macos, windows                                                                           |
| 标签           | `logo`, `mascot`, `branding`, `ip-character`, `image-generation`, `creative`                    |
| 相关技能       | [`pixel-art`](../../optional/creative/creative-pixel-art.md)                                    |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# IP 作为 Logo 技能

打造尽可能简洁的可爱 IP 角色：一个在 `32 × 32` 尺寸下依然具有辨识度的紧凑、讨喜的符号，而非细节繁复的角色插画。

> **Hermes 适配说明**（本文档其余部分保留上游工作流程原貌——快照源自
> [s1dashu/ip-as-logo-skill](https://github.com/s1dashu/ip-as-logo-skill)
> 提交 [`b1bf517c`](https://github.com/s1dashu/ip-as-logo-skill/commit/b1bf517c54a407452cfaca98a54668cd052f8e63)，
> 2026 年 8 月 20 日，MIT 协议——详见 `LICENSE`）：
>
> - **图像生成路径**：使用内置的 `image_generate` 工具并设置
>   `aspect_ratio="square"`。当前启用的后端由用户配置——切勿自行挑选或
>   切换模型。现代指令遵循型后端（GPT Image、Seedream、FLUX、Grok Imagine）
>   会接收带有自然语言 `Constraints:` 行的完整提示词骨架；`image_generate`
>   不提供 `negative_prompt` 参数，因此请始终采用下文所述的主提示词约束
>   模式。
> - **并行候选方案**：当上游文本提到“subagents（子智能体）”时，仅在用户
>   追求速度且批次较大时使用 `delegate_task`（每个候选方案对应一个任务）；
>   否则在同一轮次中依次调用 `image_generate` 更为简单，且能将所有结果
>   保留在当前对话中。
> - **保存结果**：`image_generate` 会返回 URL 或文件路径。将每个候选方案
>   连同其标签一并交付给用户（遵循平台的文件交付规范）；不要重新托管或
>   进行后处理。
> - **质量检查（QA）**：按照下文的交付规则，切勿自动检查、重试或过滤
>   候选结果。仅在用户明确要求进行合规性检查时，才对结果运行
>   `vision_analyze`。

## 适用场景

当用户希望为产品、代码仓库、应用或社区制作吉祥物、IP 角色、品牌形象或“可爱 Logo”时使用。

## 前置条件

- 已为内置 `image_generate` 工具配置图像生成后端；可通过 `hermes tools` 检查，如果工具提示没有后端，则在其中启用一个。
- `vision_analyze` 仅用于用户明确要求的合规性检查；`delegate_task` 仅用于用户追求速度的大批量生成场景。

## 操作流程

1. 解析请求，提取明确的 IP 主体以及可用的产品上下文。除非用户明确希望控制色彩模式，否则不要让用户选择色彩模式。
2. 当用户未指定 IP 主体且当前工作区为产品代码仓库时，在提问前先查阅相关的只读上下文。优先查看 README、产品文档、包或应用元数据、落地页文案、清单文件以及设计令牌（design tokens）。当能够以合理的把握推断出产品用途、主要受众及预期个性时，即可视为上下文充足。
3. 当产品上下文不足时，合并发起一轮背景提问，涵盖产品功能、服务对象及期望气质。不要发起第二轮背景问卷调查。收到答复后，即按照最有依据的理解继续推进。
4. 一旦上下文充足，在生成前务必先提出三个简明方向，并明确提议在同一批次中生成六个独立候选方案。在用户同意之前不要开始生成，除非当前请求已明确授权六个输出或要求智能体无需再次确认直接执行。
5. 有针对性地拟定这三个备选方向：
   - 当用户已明确指定 IP 主体时，保留该主体，并围绕轮廓处理、辅助色区域、核心特征或性格侧重点，提出三种截然不同的设计处理方案。
   - 当用户未指定 IP 主体时，提出三个真正不同的 IP 主体或隐喻概念。将每个方向与不同的产品属性或品牌承诺关联起来；不要给出三个毫无理据的随意动物形象。
6. 严格准确地理解用户的回复：
   - 如果用户接受全部三个方向及六图方案，则为每个方向生成两个独立变体，分别标注为 `A1`、`A2`、`B1`、`B2`、`C1` 和 `C2`。将 `A1`、`B1` 和 `C1` 置于左下角，将 `A2`、`B2` 和 `C2` 置于右下角，使每个方向都在左右两侧各测试一次。
   - 如果用户仅选择了一个方向但接受生成六张图，则为该方向生成六个受控变体，标注为 `A1` 至 `A6`。将奇数编号的变体置于左下角，偶数编号的变体置于右下角。
   - 如果用户拒绝提议的数量、方向或布局分布，请遵循用户的替代指示，不要为默认方案辩解。
   - 对于预先授权的缩减批次（例如“正好生成 2 张”）且用户未挑选方向的情况，优先采用单一方向配 N 个变体，标注为 `A1..AN`；在报告中说明所选方向及理由。每当请求已授权特定批次并禁止进一步确认时，跳过三方向提议环节——第 4 步中“务必提出三个方向”的规则仅适用于可以进行提议环节的场景。
   - 对于其他任何偶数默认批次大小，将候选方案均分至左下角和右下角。对于奇数批次，有意识地将多出的一个候选方案分配到其中一侧并记录这种不对称分配。除非用户明确要求，否则不要使用底部居中构图。
7. 默认每个候选方案在整张图像中严格使用三种语义颜色：严格两种 IP 主体基础色加严格一种背景色。面部标记请复用这两种 IP 颜色，不要引入额外的语义颜色。若用户明确要求其他颜色数量，则遵从用户要求。保持必需的产品线索、辨识特征、复杂度上限以及任何提供的配色方案足够一致，以便进行有效对比。
8. 在承诺产出之前，先确认可用的图像生成路径。在 Hermes 中即 `image_generate` 工具；如果其提示未配置后端，请要求用户启用一个（`hermes tools`），而不要捏造结果。
9. 如果批次较大且用户追求速度，可通过 `delegate_task` 并行生成候选方案（每个任务负责一个候选方案，共享相同的产品简报与通用约束，各自承担一个指定方向或变体）。否则，通过单独调用 `image_generate` 来生成候选方案。
10. 如果用户提供了背景色板，除非用户另有明确说明，否则将提供的每一种颜色都专用于背景。除非用户同时也指定了主体颜色，否则根据主体与上下文独立选定严格两种 IP 基础色。不要将任何历史色板或示例色板视为允许使用的封闭背景色列表。
11. 使用下方的复杂度预算对每个主体进行抽象简化。将每个候选方案生成为独立的全分辨率正方形素材；切勿让图像模型拼合接触表（contact sheet）、网格图或多图合集。在测试纯提示词的可复现性时，不要将先前的候选图像用作参考图。
12. 将每个批次视为一次性的创意抽卡。对每个请求的候选方案仅生成一次，随后按原样保留并交付返回的每一个结果。不要为了拦截交付而检查输出，也不要将其归类为推荐或不推荐、自动重试或通过后处理进行修补。
13. 保留并标注每一个生成结果。报告每个结果的标签、IP 方向及设计理由、分配的角落位置、保存路径、提示词/色彩映射以及尺寸（当后端仅返回 URL 而无像素尺寸时，报告为“backend-native square”〔后端原生正方形〕——不要仅仅为了测量尺寸而去检查图像）。将所有结果一并呈现；仅在用户明确要求重新生成一轮时，才制作微调或替换方案。

在生成前提出方向建议时，用简洁的一行描述每个方向：`<IP subject> — <product connection> — <defining silhouette>`（即“IP 主体 — 产品关联 — 核心轮廓”）。结尾直接提议按照上述分布生成六张图像。除非用户主动要求，否则不要把需求探索阶段变成漫长的品牌研讨会。

## 复杂度预算

- 用大约 `4–7` 个大型基本几何形状构建一个占主导地位的连续外轮廓。合并或删除任何不承担身份识别、表情传达或辨识作用的形状。
- 最多使用一个物种定义特征：例如一个大囊袋喙、一对卷角或一个宽面罩。对于无四肢或无明显外貌特征的主体（如蛇、幽灵、史莱姆团块），该定义特征可以是一种轮廓姿态——例如一圈圆润的盘绕、一道波浪形下摆——此时成对特征规则简化为双眼。
- 最多使用两个大面积内部色块区域，分别对应两种 IP 基础色。面部仅保留双眼，且仅在表达神情所必需时添加一个极小的嘴巴。除非是识别所必需，否则省略眉毛、高光、鼻孔、纹理、描边及装饰性标记。
- 移除重复的羽毛、鳞片、毛簇、甲片、纽扣、螺丝、数字、标签以及其他插画式细节。
- 将极简、可爱以及讨喜的幼态个性作为决定性品质。在符合主体特征的前提下，优先采用大头、紧凑比例、柔和双颊、间距较宽的简练双眼以及平和友好的表情。
- 要求在黑色剪影状态下以及 `32 × 32` 尺寸下均具备清晰的可读性与辨识度。如果某个特征在该尺寸下消失或变成噪点，请将其放大、合并或移除。

## 造型语言与构图

- 使用粗厚、圆润、有分量感的轮廓线与大面积色块。
- 禁止尖角、尖耳朵或尖喙、针状尾巴、细触角、细长微笑线、狭窄缝隙以及锐利的火焰或羽毛尖端。将每一个必要的尖端替换为明显钝化的圆角末端。
- 成对的辨识特征必须成双展现，例如耳朵、角、翅膀、鳃或铃铛。
- 让角色保持直立并从指定的左下角或右下角探出，占据画布约 `85–95%` 的面积，使 IP 形象在视觉上占据绝对主导地位。
- 当底边或指定侧边的裁切能增强从角落探出的视觉感受时，欢迎进行裁切，但不要规定死板的边缘接触位置或固定裁切比例。
- 除非用户明确要求，否则切勿将角色置于画面正中或底部居中。
- 在可见构图范围内完整保留成对辨识特征的两个部分。
- 保持画面直立；未经明确要求，切勿旋转画布或倾斜主标志。

## 简洁度与视觉处理

- 从大块、干净的语义形状以及最强的极简轮廓出发。在观众注意到任何内部细节之前，角色形象就应当被瞬间读懂。
- 宁可采用更少、更大、更柔和的形体，也不要堆砌多余的细节刻画。不要仅仅为了解释解剖结构或材质而添加特征。
- 保持面部标记微小、简单且处于从属地位。不要给眼睛、嘴巴、鼻子或其他小特征添加高光反光点或精细的腔体渲染。
- 保持指定的背景色在视觉上呈纯色且均匀一致，不带任何场景、纹理、光晕、暗角或光照变化。
- 仅使用提示词骨架中的那一句话来要求轻微的立体感。不要将其扩展为数值化的强度描述，也不要添加关于渐变、高光或阴影的指令。图像生成器附带返回的轻微渐变、明暗过渡或温和立体感是可以接受的，且绝不能因此触发过滤或重试。
- 保持所请求的视觉方向呈平面图形化且简洁，而不要要求黏土、充气、塑料、毛绒、玩具质感或写实渲染效果。
## 色彩与画布

- 整张图像默认严格使用三种语义色彩：恰好两种 IP 基础色加恰好一种背景色。
- 根据产品语境、主体身份、预期个性与用户需求来选择这两种 IP 色彩。将两种色彩组织为大块且有明确目的的色域；其中一种复用于面部特征标识，另一种则保留在单一连续的标志性区域内，避免零散分布的装饰性碎片。
- 独立于背景选择两种主体色彩。在合适时倾向选择清晰、明快的主体色彩，但不要对 IP 强加全局饱和度、OKLCH、色相偏移或色度区间限制。
- 根据语境或用户提供的调色板自由选择背景色。除非用户要求高饱和度的鲜艳色彩，否则适当降低背景饱和度使其略显柔和；保持色彩明确、有设计感，避免过于刺眼、灰暗或浑浊。历史调色板和示例仅供参考，绝非白名单或强制默认调色板。
- 在 IP 主体轮廓、面部特征标识与背景之间保持清晰的视觉区分。若用户指定的背景导致区分度不足，应优先调整主体色彩，而非替换用户请求的背景。
- 在同一批次生成中，刻意变化两种 IP 色彩的搭配策略，避免重复使用高度依赖中性色的组合。
- 将这两种角色色彩视为语义色系。同一色系内的细微色调变化不影响输出的有效性。
- 直接点明预期的纯色背景颜色。要求背景填满所有空白区域及未被角色占据的角落，同时确保指定的出画角落由角色占据。切勿在生成提示词中使用 `opaque`、`alpha` 或 `transparency` 等图像模式术语。
- 直接生成带有直角外缘的 `1:1` 正方形图像（在 `image_generate` 中设置 `aspect_ratio="square"`）。直接采用后端生成的原生正方形分辨率，切勿仅为凑齐特定像素尺寸而进行重采样。

## 提示词骨架

仅以普通图像的方式描述所需画面。绝不要告诉图像生成器该图像是 `logo`、`brand mark`、`app icon`、`icon asset`，或用于上述任何用途。不要在前面加上会暴露此类用途的场景或资产类型框架词。此规则仅适用于生成提示词；外部的用户对话和技能名称仍可描述更广泛的项目背景。

`image_generate` 仅接收单个提示词字符串，因此请始终将自然语言的 `Constraints:` 行保留在主提示词内部（没有独立的负向提示词通道）。在生成报告中记录每个候选方案所使用的提示词与色彩映射。

```text
Create one complete full-bleed 1:1 square image.
Background: fill the entire square with solid <background>. Keep <background> visible in every open area and in the corners not occupied by the character; the assigned emergence corner must be occupied by the character.
Subject: place one extremely simplified, cute, endearing <subject> IP character on the background, reduced to one soft rounded continuous silhouette and one defining feature.
Complexity: use only 4–7 large basic shapes and at most two broad internal color regions. Use two simple eyes and add one tiny mouth only when it helps the expression. Remove every nonessential line, outline, anatomical detail, texture, and decoration. Keep the character readable at 32 × 32.
Color behavior: use exactly three semantic colors in the complete image: exactly two IP base colors plus the background color. Choose the two IP colors from the subject and context, organize both into broad purposeful masses, and reuse them for facial marks. Choose the background independently or follow the user's supplied background. Unless the user asks for vivid color, lower the background saturation slightly so it feels gently muted and restrained while remaining clearly chromatic, clean, and intentional rather than gray or muddy. Keep the IP, facial marks, and background clearly separated. Treat any example palette as optional inspiration, never as an allowlist.
Composition: keep the character upright and emerging from the assigned <lower-left or lower-right>, filling about 85–95% of the square so it remains visually dominant. Cropping at the bottom or assigned side is welcome when it strengthens the corner emergence. Preserve both paired identifying features. Never center or bottom-center the character.
Style: make simplification, cuteness, and lovable baby-like appeal the strongest qualities. Use large soft forms, compact proportions, thick rounded contours, and an ultra-clean graphic treatment. Prefer one clear shape over several explanatory details. Add an extremely, extremely subtle, almost imperceptible sense of depth through a barely-there neo-skeuomorphic treatment.
Finish: show only the character on the full-canvas background, with clean surfaces and normal square outer corners.
Constraints: Use no text or watermark. Add no borders, frames, cards, or presentation masks. Include one character only, with no extra subjects or scenery. Use no fragile lines, sharp tips, unnecessary outlines, tiny details, or decorative marks. Add no photorealistic material, dramatic bevel, glossy hotspot, deep occlusion, extrusion, strong three-dimensional rendering, or external cast shadow. Keep the background solid and uniform, with no texture, vignette, or lighting variation.
```

## 交付行为

- 将图像生成视为随机采样过程，而非合规性测试。
- 一次性生成所请求数量的独立候选图，并将返回的每张图像全部交付。
- 默认情况下不要检查或报告 Alpha 通道、透明度或背景模式。
- 不要因为结果的背景、色彩、细节、构图、渐变、明暗或立体感而拦截交付、将候选图评级为合规或不合规、标记为推荐或不推荐，或自动重试任何结果。
- 不要对结果进行后处理以使其显得更符合规范。如果用户后续要求换个方向或替换某张图，再响应其明确要求生成新的独立候选图。

## 常见陷阱

- 最大的失败模式是细节蔓延（detail creep）：模型会自行添加描边、纹理、多余色彩和背景景物。提示词骨架中的 `Constraints:` 行起着关键承重作用——切勿删减。
- 在生成提示词中将该资产称为“logo”或“icon”会触发展示性装裱效果（徽章、卡片、样机）。务必保持提示词纯粹描述画面本身。
- 在单次调用中请求生成多变体的网格/联系表，会导致角色变小且风格不一致。始终坚持每次调用只生成一个候选图。
- 如果同一批次中的两个候选图几乎一模一样，这属于正常的随机采样行为——将两张图都交付给用户，不要私下重新生成。

## 验证

- 最终报告中的每个交付候选图都应包含标签、方向理由、指定出画角落、提示词/色彩映射以及文件路径或 URL。
- 批次数量与用户批准的数量一致；没有任何候选图被扣留、重试或进行后处理。
