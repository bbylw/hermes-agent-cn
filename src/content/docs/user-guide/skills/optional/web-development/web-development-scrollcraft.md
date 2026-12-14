---
title: "Scrollcraft — 高级滚动驱动着陆页；滚动即时间轴"
sidebar_label: "Scrollcraft"
description: "高级滚动驱动着陆页；滚动即时间轴"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Scrollcraft

高级滚动驱动着陆页；滚动即时间轴。

## 技能元数据

|      |                                                                                      |
| ---- | ------------------------------------------------------------------------------------ |
| 来源 | 可选 — 使用 `hermes skills install official/web-development/scrollcraft` 安装        |
| 路径 | `optional-skills/web-development/scrollcraft`                                        |
| 版本 | `1.0.0`                                                                              |
| 作者 | nateherkai（上游 scroll-craft），由 Hermes Agent 移植                                |
| 许可证 | MIT                                                                                 |
| 平台 | linux, macos, windows                                                                |
| 标签 | `web-development`, `landing-page`, `scrollytelling`, `animation`, `design`, `frontend` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# scrollcraft

滚动是每位访客都已熟知的唯一输入方式。此技能将滚动当作时间轴：滚轮是进度条拖拽器，页面是叠加了真实文本的影片，而且每个区块的交互足够各具变化，从而吸引访客持续向下浏览。

**你的产出包括：** 访谈简报、页面语法、客户旅程图、带有单一精心设计高潮的情感曲线、滚动分镜脚本、一个标志性交互动作、素材资源、构建在基于设计令牌（token）的设计基底上的真实 HTML 页面，以及证明页面在每个滚动位置都表现稳健的截图长条。

适用场景：“滚动叙事（scrollytelling）”、“滚动动画网站”、“滚动时播放视频的网站”、“Apple 风格着陆页”、“3D 滚动世界”、“把我的品牌打造成滚动体验”、“这看起来太像模板了”，或任何希望网站读起来更像沉浸式体验而非普通文档的需求。

## 这不是什么

它不是“生成一段穿行动画再往上面堆文字”。那种做法只是把同一种机制套用到整个页面，一眼就能看穿套路。四条核心支柱规则：

1. **多样性本身就是产品。** 至少使用四个机制族，绝不在连续两个区块中重复使用同一机制。请阅读 [references/devices.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/devices.md)。
2. **视觉世界默认采用写实摄影风格**，除非品牌本身确实属于插画风格。禁止将黏土/低多边形微缩模型（clay/low-poly diorama）作为默认风格。请阅读 [references/worlds.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/worlds.md)。
3. **不要做成单一连续长镜头链**，除非简报中明确要求“一段连续旅程”（若是如此，请参阅 [references/worldflight.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/worldflight.md)）。
4. **换个视觉世界不等于换了个页面。** 结构是独立的维度；必须有意识地加以决策。请阅读 [references/uniqueness.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/uniqueness.md)。

## 第 0 步：需求访谈

**在构建任何内容之前，务必先在对话中向用户提问。** 要在对话中真实地提问并获得回答，随后记录下来——绝不能仅凭品牌名称自行脑补简报。一次性提出以下八个问题：

1. **用三到五个词概括整体氛围**，并附带最多三个来自任意媒介的参考对象（电影、专辑封面、实体店、杂志、游戏——不要只说“你喜欢的网站”）。
2. **用用户自己的话，逐个区块描述整段滚动旅程。**
3. **能量曲线**——哪里需要平静舒缓，哪里需要强烈张力。
4. **访客在滚动过程中各个阶段应有怎样的感受，以及最该记住的“那唯一瞬间”是什么？** 这将形成情感曲线与情感高潮。请参阅 [references/feel.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/feel.md)。
5. **这个网站应该做到哪件“他们从未在别的网站上见过”的事**——这是标志性交互动作的创意种子。
6. **距离“高端极简（premium-minimal）”有多远？** 可提供 [references/uniqueness.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/uniqueness.md) §5 中的风格光谱供选择：粗野主义（brutalist）、极繁主义（maximalist）、俏皮灵动（playful）、复古（retro）、高密度信息（dense）、杂志编辑风（editorial）、高端极简（premium-minimal）。
7. **是连贯统一的单一世界，还是彼此分明的独立场景？** 这是最大的结构分叉点，由用户做主。
8. **用户目前已经有哪些素材？** 视频片段、照片、产品实拍图、品牌视觉套件。“什么都没有”也完全可以，这意味着需要从头完整生成整个视觉世界。

在规划任何幕（act）之前，先使用 write_file 将回答逐字写入 `<workspace>/builds/<name>/BRIEF.md`。BRIEF.md 必须包含上述八个问题的回答、情感曲线（每一幕占一行：先写情绪，再写触发原因）、高潮时刻（写成访客会向朋友转述的一句话）、补全后的“这是一个会___的网站”句式，以及所有刻意留白的设计。如果在全自主运行模式下确实无法联系到用户，请自行撰写 BRIEF.md，标注为 `Self-authored, not interviewed`，并在最终报告中说明。

## 环境初始化

请运行预检脚本而非手动排查（它能捕捉到被精简过的 ffmpeg 将缺失滤镜误报为语法错误的问题）：

```bash
node <skill>/scripts/doctor.mjs
node <skill>/scripts/workspace.mjs --ensure   # prints workspace, seeds registry
```

工作区解析顺序：`SCROLLCRAFT_HOME` 环境变量；从当前工作目录向上查找最近的 `.scrollcraft.json`（`{ "workspace": "..." }`）；`<project root>/scrollcraft`。构建产物存放在 `<workspace>/builds/<name>/`，指纹登记表位于 `<workspace>/FINGERPRINTS.md`（由 [templates/FINGERPRINTS.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/templates/FINGERPRINTS.md) 初始化，初始为空——该门禁用于防止你不断重复**自己**）。

将 `engine/scrollcraft.js` 和 `engine/scrollcraft.css` 复制到构建目录中。**切勿针对单个项目修改引擎代码。** 通过设计令牌（token）定制主题，自行编写 HTML 结构。所有定制交互行为都应写在页面自身的专用 JS 中，基于 `--sc-p` 和你自己的 `data-sc-*` 属性来驱动。

## 第 1 步：确定简报，旅程优先

用自然平实的语言开放式地了解主题。随后只补充询问第 0 步尚未覆盖的内容：这是什么以及面向谁；页面要植入人心的一句话；唯一的下一步行动（统一使用同一个按钮文案）；他们手头已有哪些素材；以及参照 [references/worlds.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/worlds.md) 确定的美术方向。接着写出**用户旅程**：包含四到七个节拍（beat），每个节拍都代表访客认知或感受上的一次转折。节拍是整页的脊梁；任何不服务于某个节拍的区块都应砍掉。在生成素材之前先与用户确认旅程——素材生成才是最昂贵的环节。

## 第 2 步：页面语法、指纹门禁与分镜脚本

完整细节请参阅 [references/uniqueness.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/uniqueness.md)。

- **选定一种页面语法。** 共八种，彼此互斥。如果选择了电影式一镜到底（filmic one-shot），必须在报告中说明为何其余七种落选。导航栏、首屏（hero）和收尾设计都应顺应所选语法。
- **构思标志性交互动作。** 在页面中编写一个专属的定制交互，而不是仅仅改动现成组件机制的几个参数。访谈第 5 题就是它的创意种子。
- **执行指纹门禁检查。** 计划中的构建方案必须在以下 6 个维度中至少有 4 项与 `<workspace>/FINGERPRINTS.md` 中的每一行都不同：页面语法、导航处理方式、首屏机制、幕序形态、收尾模式、标志性交互动作。如果未通过，请修改方案，而不是篡改记录。
- **先写情感曲线，再列分镜表**（方法见 [references/feel.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/feel.md)）。随后在书面表格中为每个节拍分配一种机制（节拍 / 机制 / 理由）。

构建前自检清单：满足所选语法的禁用约束；使用 4 种以上机制族；绝不连续两次使用同一机制；最多包含两个 `scrub` 幕；相邻两幕的情感不能相同；仅设一个高潮幕且其滚动跨度最大；页面总高度控制在 8–14 个视口高度之间。

## 第 3 步：制作素材

完整流水线、提示词脚手架与模型说明请参阅 [references/assets.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/assets.md)。

**优先采用 Hermes 原生路径：**

- **用户提供的视频片段与照片**——无需 API 密钥、零成本，属于一等公民路径。对其进行调色与编码即可。
- **使用 `image_generate` 工具**生成静帧图片：在每条提示词中一字不差地复用同一段风格前导词，才能让六张图看起来像是同一次实拍的成片。使用前务必用 `vision_analyze` 逐一检查每份素材；宁可重抽，也不要放行有瑕疵的画面。

**可选上游路径 — kie.ai**（已原样内置于 [scripts/kie.mjs](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/scripts/kie.mjs)）：用于生成照片级写实静帧与运镜视频片段。需要配置 `KIE_AI_API_KEY` 环境变量（请在 shell 中 export；此移植版本未附带默认 env 文件）。可通过 `node <skill>/scripts/kie.mjs probe` 查询余额；单张静帧仅需几美分，5 秒视频片段费用稍高。

```bash
node <skill>/scripts/kie.mjs still "<style preamble>\n\n<scene>" out/01-hero.png --ar 16:9
node <skill>/scripts/kie.mjs shot  "<camera move>" out/01-hero.png out/01.mp4 --dur 5
bash  <skill>/scripts/encode.sh out/01.mp4 assets/01.mp4
bash  <skill>/scripts/encode.sh out/01.mp4 assets/01-m.mp4 mobile
```

**按滚动擦洗（scrubbing）而非普通播放来编码。** `encode.sh` 会设置高密度关键帧间隔（GOP），因为进度定位需要从上一个关键帧开始解码；普通网页视频编码在滚动擦洗时会卡顿得像陷在泥里一样。该脚本同时还会剥离音轨。

## 第 4 步：构建页面

编写语义化的真实 HTML——真实的 `<h1>`、真实的 `<p>` 以及真实的阅读顺序。引擎会从你的标记中读取 `data-sc-*` 属性并加以驱动，而绝不会自动生成 DOM。请以 [references/template.html](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/template.html) 作为起点。机制模式见 [references/devices.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/devices.md)。间距、排版、景深与配色规范见 [references/taste.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/taste.md)——编写 HTML 前请先通读。通过覆盖六个颜色令牌与两个字体令牌来定制主题：

```css
:root {
  --sc-canvas: #0a0806;
  --sc-surface: #16110e;
  --sc-ink: #f5ebdd;
  --sc-ink-soft: #a2968a;
  --sc-accent: #ff5a3d;
  --sc-accent-ink: #15110f;
  --sc-font-display: "Archivo", system-ui, sans-serif;
  --sc-font-text: "Geist", system-ui, sans-serif;
}
```

## 第 5 步：通过实际滚动进行验证

这一步绝非可选。每一个滚动位置都是一帧不同的画面；问题往往就藏在你刚好看漏的那两帧之间。完整流程见 [references/verify.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/verify.md)。

```bash
cd <build project> && npm i playwright-core     # once
node <skill>/scripts/serve.mjs --root . --port 4500 &
node <skill>/scripts/shoot.mjs --url http://127.0.0.1:4500 --out lab/shots
node <skill>/scripts/shoot.mjs --url http://127.0.0.1:4500 --out lab/mobile --width 390 --height 844
node <skill>/scripts/shoot.mjs --url http://127.0.0.1:4500 --out lab/reduced --reduced-motion
```

测试工具会在每一幕的六个位置依次滚动、等待擦洗视频帧稳定、报告无效滚动区间、未能达到完全不透明度的提示元素以及合成后的对比度问题，并生成一张拼版联系表。之后请用 `vision_analyze` 亲自检查 `sheet.png`——测试脚本只能证明视频片段在推进，并不能证明页面传达出了应有的意义。接着执行观感校验（[references/feel.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/feel.md) §6）：以初次访问的冷视角从头滚动浏览，为每一幕写下一个词的感受，并与 BRIEF.md 逐项比对。若两者出现偏差，错在页面而非简报。

桌面端测试全部通过并不代表真机手机没问题（涉及视频解码器、自动播放策略、低电量模式等差异）。一旦出现任何移动端问题报告，请在首轮排查时就将 [references/device-diag.html](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/web-development/scrollcraft/references/device-diag.html) 部署到站点旁，让真机直接给出诊断结果。

## 硬性规则（发布阻断项）

禁止将黏土微缩模型作为默认风格；禁止出现“向下滚动探索”类提示语或动态鼠标图标；禁止使用 `01 / 06` 式的区块编号；每三个区块最多只能有一个眉题（eyebrow）；正文界面中不得出现可见的破折号（em dash）；变换文案锚点位置；绝不连续两次使用同一机制；访谈完成前绝不动手构建；只设一个精心设计的高潮，既不能没有也不能有三个；页面收尾必须给出明确收束而非草草淡出到页脚；先定曲线再选机制；必须有一个定制的标志性交互动作；与指纹表每一行在 6 个维度中至少有 4 项差异；绝不修改引擎代码；禁止为提升对比度而铺设全屏暗色遮罩（仅在文字所在局部加垫底暗层）；禁止将文字烘焙进图片中；禁止杜撰统计数据；禁止使用 `transition: all` 或对 width/height/top/left 做动画（仅使用 `transform`/`opacity`，擦除转场用 `clip-path`）；禁止渐变文字或霓虹发光效果；擦洗视频片段不得包含音轨；未完成第 5 步绝不交付。

## 交付产物

交付包含 BRIEF.md 的完整构建目录，并附上一份简明报告：所选语法及另外七种落选的原因、标志性交互动作、针对指纹表每一行的门禁比对结果、用户旅程、情感曲线与高潮设计、观感校验差异对比、分镜表、你生成的内容、通过截图验证过的内容，以及未能验证的部分。最后将本次构建的记录行追加到 `<workspace>/FINGERPRINTS.md`。
## 常见陷阱

- `scripts/shoot.mjs` 需要 Playwright（通过 `npm install playwright` 或 `playwright-core` 安装，并配合 Chrome 浏览器）。Hermes 的 `browser_exec` 工具是进行滚动截图验证的更轻量替代方案：启动构建产物服务，分段滚动页面，截取屏幕截图并亲自检查效果。
- `scripts/kie.mjs` 需要配置 `KIE_AI_API_KEY` 并消耗付费额度；当预算不明确时，优先使用 `image_generate` 或用户提供的素材。
- `encode.sh` 和 `doctor.mjs` 依赖完整版 ffmpeg 构建；某些发行版提供的精简版 ffmpeg 会将缺失滤镜报错为命令语法错误——请先运行 `scripts/doctor.mjs` 进行检查。
- 上述上游脚本调用方式均复制自上游文档，本移植版本仅通过了 `node --check` 语法校验，未作进一步验证——若与实际存在差异，请以 `--help` 输出或源码为准。
- 上游仓库还包含完整示例和更新日志，但本移植版本未内置这些内容；如有需要，请查阅上游仓库。
