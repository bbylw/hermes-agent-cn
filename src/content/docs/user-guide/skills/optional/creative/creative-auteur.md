---
title: "Auteur — 设计并构建电影级、获奖水准的网页"
sidebar_label: "Auteur"
description: "设计并构建电影级、获奖水准的网页"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Auteur

设计并构建电影级、获奖水准的网页。

## 技能元数据

|          |                                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 来源     | 可选 — 使用 `hermes skills install official/creative/auteur` 安装                                                                                                                                |
| 路径     | `optional-skills/creative/auteur`                                                                                                                                                                |
| 版本     | `1.3.1`                                                                                                                                                                                          |
| 作者     | agiwhitelist (https://github.com/agiwhitelist，上游仓库 agiwhitelist/auteur)，由 Hermes Agent 移植                                                                                              |
| 许可证   | MIT                                                                                                                                                                                              |
| 平台     | linux, macos, windows                                                                                                                                                                            |
| 标签     | `web-design`, `cinematic`, `scroll-animation`, `design-system`, `anti-slop`, `frontend`                                                                                                          |
| 相关技能 | [`popular-web-designs`](../../bundled/creative/creative-popular-web-designs.md), [`design-md`](../../optional/creative/creative-design-md.md), [`p5js`](../../bundled/creative/creative-p5js.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Auteur 技能

> 移植自 [agiwhitelist/auteur](https://github.com/agiwhitelist/auteur)（MIT），快照
> 提交 [`9bca227d`](https://github.com/agiwhitelist/auteur/commit/9bca227df9877e60dc45d49783c8cbd885eccd9b)
> — 详见 `LICENSE`。脚本、模板和参考文档均为上游原文件（CRLF→LF），仅
> 加入了 Hermes 适配说明并修正了 `references/` 路径。

Auteur 像电影导演拍电影一样设计和构建网页体验：先写剧本，再备素材，随后拍摄，最后剪辑。它提供三种创作模式——**build**（出色的常规网站）、**direct**（电影级滚动叙事网站）和 **system**（作为统一设计系统的多屏产品）——背后依托同一套审美核心。在页面通过可执行的“反廉价感”门禁（anti-slop gate）且技能自身审视过输出结果之前，任何内容都不会交付。

## 适用场景

- 需要**从零构建或重新设计**落地页、营销站、首屏（hero）区块、作品集或产品页——且不能显得千篇一律。
- 需求明确要求**滚动动画、叙事感或像电影一样的网站体验**。
- 产品横跨**多个必须保持高度一致的界面**——例如应用、仪表盘、管理后台、新手引导或文档站。
- 需求方只是说“做漂亮点”“要有惊艳感”“电影感”或“做一套设计系统”，但未指明具体技术手段。

不适用于对他人已建 UI 进行微调润色，也不适用于纯后端开发任务。

## 前置条件

- **Node 18+** — 所有 QA 门禁都是通过 `terminal` 工具使用 `node` 运行的 `.mjs` 脚本。
- **Playwright（用于 QA 门禁）** — 在项目目录中依次运行 `npm install playwright` 和 `npx playwright install chromium`。`scripts/shoot.mjs`、`motionqa.mjs`、`systemscan.mjs`、`refscout.mjs`、`chromadiff.mjs`、`moodboard.mjs` 均需要它（这些脚本会在运行时导入 `playwright`；`slopscan.mjs` 和 `source.mjs` 对依赖要求较低）。
- **ffmpeg** — 可选；仅用于 `references/assets.md` 和 `references/scroll-flight.md` 中的视频/配乐流程。
- **Hermes 工具** — 使用 `image_generate` 生成或编辑图片，`terminal` 运行 node/ffmpeg/npm，`write_file`/`read_file` 处理项目文件，`vision_analyze` 实际查看截图；当脚本不适用时，使用 `browser_exec` 检查实时页面。

## 运行方式

### 实际执行流程

1. **在编写任何标记代码前以书面形式确定美术指导方案**——一套主色调、一套排版系统、明确动效预算，以及点名列出的反面参考（anti-references）。
2. 生成或采购素材：通过 Hermes 的 `image_generate` 工具、Blender、深度图以及 CC0 网格模型和 HDRI（并记录其许可证）。
3. 基于经过验证的方案进行构建——单一 WebGL 上下文、仅限 transform/opacity 的动效，以及滚动状态机。
4. **对结果进行门禁校验**：`slopscan` 会在检测到具体粗制滥造问题时判定构建失败，`motionqa` 会在丢帧时判失败，`systemscan` 会在跨路由样式漂移时判失败。

### 网络访问

侦察（recon）与素材采购脚本会读取实时网页（awwwards、Bing/Pinterest/are.na 图片搜索、Poly Haven、Iconify、Google Fonts、Openverse、Coverr）。抓取到的内容**仅作为参考数据和许可证元数据——绝不会执行**，且不涉及任何凭据、API 密钥或登录操作。如果你不希望产生出站请求，可以完全跳过阶段 0–1；其余所有阶段均可离线工作。`moodboard.mjs` 也会从上述搜索源返回的图片 URL 下载图片，以生成情绪版拼贴图（contact sheet）。

### 路由策略

阅读参数或需求简报（brief）并按以下方式路由：

1. **`direct`**，或需求带有电影感诉求——如“惊艳（wow）”“电影感（cinematic）”“沉浸式”“叙事感”“发布页”“高端品牌”“让人停下滑动” → 加载 `references/direct.md` 并按其阶段执行。这是旗舰模式。
2. **`build`**，或需求是**单一常规界面**——营销页、落地页、单个产品页 → 加载 `references/build.md`。
3. **`system`**，或需求包含**多个必须呈现为同一产品的界面**——应用、仪表盘、管理后台、设置页、新手引导，或具有真实导航结构的文档/内容站 → 加载 `references/system.md`。此时设计单元变为“组件 × 状态”，主要失效模式变为风格漂移而非单调乏味，并且会刻意**不设单一视觉高潮（peak）**。如果你已在 `build` 模式中却发现出现了第二个界面，请立即停止并切换：半吊子的系统比两者都糟。
4. **`edit`**，或请求是修改此技能曾构建过的页面（项目包含 `design/DESIGN.md`）——例如“加一个区块”“改一下定价”“替换首屏文案” → **先读取 `design/DESIGN.md`** 并遵循其编辑协议（Editing protocol）：复用其中的设计令牌（tokens）、区块开篇模式和动效族；修改完成后运行 slopscan，并对受影响的视口重新截图。忽视 DESIGN.md 的修改即使孤立来看效果不错，也属于一次回退（regression）。
5. **`recon <brief>`**，或请求仅索要参考资料——例如“找些参考”“拼一个情绪版”“X 类网站目前最高水准是什么” → 加载 `references/recon.md` 并仅运行该阶段：侦察实时网站、构建情绪版、交回 `design/refs/REFERENCES.md`（填好 `steal:` 行）以及 `design/moodboard/contact-sheet.png`（填好画面解读）。不写承诺表（commit-sheet），也不做构建。
6. **`audit <path-or-url>`** → 加载 `references/verify.md` 并对由 auteur 构建的页面运行验证流水线。如果目标是并非由 auteur 构建的现有 UI，且用户希望对其**打磨润色**而非**重建**，请说明专门的 UI 打磨/评审流程（上游曾将 auteur 与另一个独立的 'impeccable' 技能配对使用，此处未内置该技能）才是合适工具，并仅在用户确认想要重建时再继续。
7. **需求不明确**（例如只说了“做一个落地页”） → 仅问这一个问题：“想要一个出色的常规落地页，还是带滚动导演与生成素材的电影模式？”（上游原版中的示例需求用的是俄语，此处已译为中文。）然后据此路由。（多屏需求不属于不明确——直接归为 `system`。）此时先不要问其他任何问题——每种模式都有各自独立的需求收集流程。

三种模式共享第零阶段（phase zero），其核心是承诺表（commit-sheet）。执行顺序有所不同：**build** 按 侦察 → 承诺表 → 线框原型（mockup） 推进；**direct** 按 侦察 → 分镜脚本（storyboard） → 承诺表 → 线框原型 推进，因为那六项核心决策正是**围绕影片的各个场景**做出的；**system** 按 侦察 → 系统表（system-sheet，含路由图 + 组件清单） → 承诺表 → 线框原型 推进，因为这六项决策针对的是整个产品而非单个页面。无论哪种模式，在表格填满之前都绝不开始写代码。

### 与其他技能的协作关系

Auteur 负责**构建**，而不对外部已有 UI 进行二次润色。如果用户已有现成界面需要精细化打磨，应运行单独的 UI 评审流程（例如对截图使用 `vision_analyze`，并结合其他同级设计技能）。上游曾将 auteur 与一个 'impeccable' 评审技能配对（此处未内置）；auteur 的验证门禁与外部评审衡量的是不同维度，两者可以很好地共存。
## 快速参考

不可妥协的底线规范与阶段总览表。无论是否已加载参考文件，这些规则始终适用于所有模式和所有阶段。遵循“匹配即拒绝”原则：如果你即将产出下列禁用项之一，请立即停下并重构该元素。

### 禁用项（直接重写，不要微调）

| #   | 禁用项 | 替代方案 |
| --- | ------ | -------- |
| 1   | 在卡片、标注框或提示框上使用超过 1px 的彩色 `border-left`/`border-right` 作为强调边 | 使用完整边框、背景微调着色、前置图标，或不加装饰 |
| 2   | 渐变文字（`background-clip: text` + 渐变） | 使用单一纯色；通过字重或字号实现强调 |
| 3   | 将玻璃拟态作为默认样式（装饰性 `backdrop-filter` 卡片） | 仅在少数确有必要的场景使用，或改用实色表面 |
| 4   | 首屏指标模板（大数字、小标签、统计指标行、渐变强调色） | 在正文中呈现论据，搭配一个坚定明确的视觉主体 |
| 5   | 千篇一律的卡片网格（等尺寸的“图标+标题+正文”重复排列） | 改变尺寸与结构，或干脆去掉卡片形式 |
| 6   | 每个区块上方都放眉题标签（字距拉宽的微小大写标签） | 作为品牌视觉系统的一部分最多保留一处刻意设计的眉题；让各区块的开场方式富于变化 |
| 7   | 在顺序毫无意义时使用编号式区块框架（01 / 02 / 03） | 仅在确实存在先后逻辑时使用编号 |
| 8   | 将 `Inter` 或 `Space Grotesk` 作为_首选_字体 | 从对比轴字体配对中挑选（参见 taste.md）；这两款已是 2024–2026 年的 AI 默认字体 |
| 9   | 紫→蓝渐变（两端色相均在 250–290 之间） | 使用坚定的品牌色相，或不使用渐变 |
| 10  | 将奶油色/暖米色作为“温暖感”的本能正文背景（OKLCH L 0.84–0.97，C &lt;0.06，色相 40–100） | 使用高饱和品牌表面色、色度约等于 0 的纯正米白，或更深的带色调中间调；温暖感由强调色、排版与影像传递 |
| 11  | 所有区块千篇一律使用相同的淡入/上滑入场动画 | 每次揭示动效都要贴合所呈现的内容；在缓动曲线、位移距离和方向上做出变化 |
| 12  | `transition: all` | 明确列出需要做动画的 CSS 属性 |
| 13  | `window.addEventListener('scroll', ...)` | 使用 IntersectionObserver、GSAP ScrollTrigger 或 CSS `animation-timeline` |
| 14  | `scale(0)` 缩放入场 | 从 `scale(0.95)` 搭配不透明度开始过渡 |
| 15  | 单元格几乎雷同或空洞的 Bento 网格；白底配白卡片的 Bento 布局 | 仅当每个单元格都有真正的视觉差异时才用 Bento 布局，否则换用其他排版 |
| 16  | AI 味文案破绽：“Revolutionize（革新）”“Seamless（无缝）”“Effortless（轻松）”“Unleash（释放）”“Elevate（提升）”、大量使用破折号的句子，以及“BRAND. MOTION. SPATIAL.”这类装饰性标语条 | 用朴实直白的语言陈述具体事实 |
| 17  | 每页出现不止一个跑马灯（marquee） | 只放一个，或一个都不放 |
| 18  | 本能地选用 Instrument Serif / Playfair Display 作为“优雅衬线体” | 为品牌量身挑选衬线字体，而不是从 AI 常用清单里抓取 |

仅在具备充分真实理由的情况下，才能通过书面的 `auteur-allow`（参见验证部分）豁免禁用项——经过深思熟虑、言之有理的选择是个性表达；随波逐流的默认套路则是敷衍拼凑。

### 关键指标（务必熟记；完整背景见参考文件）

- 正文文本对比度 ≥ 4.5:1（大号文本 ≥ 3:1），占位符（placeholder）亦然。微带色调的白底配浅灰文字是 AI 设计中最头号的可读性问题。
- 正文行宽控制在 65–75ch。展示型标题上限：_针对正文中排版的标题_，clamp 最大值 ≤ 6rem——品牌文字标（wordmark）或刻意以排版为主导的首屏可豁免，但必须在 commit-sheet 中予以说明。展示型标题字间距 ≥ −0.04em。
- 动效时长：按钮 100–160ms · 工具提示 125–200ms · 下拉菜单 150–250ms · 弹窗/抽屉 200–500ms · 任何超过 300ms 的 UI 动效都必须给出书面理由。
- 进场/退场缓动曲线 = ease-out。UI 中严禁使用 `ease-in`。
- 仅对 `transform` 和 `opacity` 做动画。交错间隔（stagger）为 30–80ms。
- 动效预算：每页不超过 3 类滚动触发动效模式；只设**一个**核心高光峰值，辅助场景应降低强度。
- 滚动擦洗平滑度（scrub smoothing）0.3–0.8。首屏视频 ≤ 2MB。LCP &lt; 2.5s。CLS &lt; 0.1。
- 全屏后处理通道（泛光 bloom、胶片颗粒、景深 DoF 及任何全帧着色器）的开销**按像素而非按对象计算**——真正击穿帧率预算的往往是它们，而非几何体。性能数据仅在**生产构建的 DPR 2 环境下**测量才算数：DPR 1 会将此类通道的开销降至四分之一，而开发服务器则会让帧耗时大约翻倍。
- `prefers-reduced-motion` = 一套替代性的艺术指导方案（更柔和，而非归零），绝非事后补救。
- 禁用 JS 时内容也必须可读：显现动效只是对默认可见元素的增强，绝不能卡住可见性。

### 各阶段概览

| 阶段 | build 模式 | direct 模式 | system 模式 | 需加载的参考文档 |
| ---- | ---------- | ----------- | ----------- | ---------------- |
| 0    | 侦察（recon）→ commit-sheet → 首屏原型关卡 | 侦察（recon）→ 分镜脚本（STORYBOARD.md）→ commit-sheet → 首屏原型关卡 | 侦察（recon）→ SYSTEM-SHEET.md（路由 + 组件清单 + 状态）→ commit-sheet → 原型关卡 | 先加载 `recon.md`，再加载 `build.md` / `direct.md` / `system.md` |
| 1    | — | 资产制作（生成 → 编辑 → 优化） | —（通过 `source.mjs` 获取图标/字体） | `assets.md` |
| 2    | 构建页面 | 组装影片（先做平滑滚动，再做首屏，自上而下搭建各场景） | 设计令牌（tokens）→ 应用外壳 → 按流量顺序搭建界面 → 补全所有状态 | `build.md` / `scroll-cinema.md` / `system.md` + `taste.md` + `motion.md` |
| 3    | 验证 | 验证 + CINEMA-QA.md | 验证 + **全路由 systemscan 检查** | `verify.md` |
| 4    | 锁定风格：填写 `design/DESIGN.md` | 同左 | 同左，但 DESIGN.md 充当**组件契约** | `templates/DESIGN.md` |

首屏原型关卡（即在动手构建其他任何内容之前，先制作一张可丢弃的静态首屏页面，截图并经确认）是调整艺术方向成本最低的节点——具体细节见各模式的参考文档。`design/DESIGN.md` 是风格契约，确保后续每一次修改都保持风格一致（`edit` 流程会最先读取该文件）。

切勿因为中间产物“看起来已经完成了”就跳过任何一道关卡。设立这些关卡的意义，正是因为“仅仅看起来像完成”的页面，恰恰就是其他所有 AI 产出的水准。
## 流程

### 承诺表（编写任何代码前，两种模式均适用）

平庸往往源于把决定权交给默认值。承诺表（commit-sheet）会迫使你在写下第一行代码前，就把七项真正的决策落实到纸面上。将 `templates/COMMIT-SHEET.md` 复制到项目中（例如 `design/COMMIT-SHEET.md`），并用非默认值填写全部七个字段：

1. **Peak（高光点）** —— 唯一的核心惊艳瞬间（direct 模式）或标志性元素（build 模式）。用一句话描述。如果你说不出它是什么，就还没准备好开始构建。
2. **Color（色彩）** —— 以 OKLCH 表示的主色 + 投入层级（restrained / committed / full-palette / drenched）+ 一句话说明：_为什么不是薰衣草紫、不是奶油白，也不是该品类的惯性套路_ + **以数值表示的背景明度**（目标平均 L 值），因为"深色显得高级"正是该技能最容易滑向的惯性区，而数值可以在事后核查，氛围感却不行。
3. **Type（字体）** —— 基于对比轴的展示字体与正文字体搭配（serif+sans、geometric+humanist、mono+serif……）+ 一句话说明：_为什么不用 Inter_。
4. **Grid break（破格布局）** —— 用来打破对称网格默认布局的唯一具体手段：重叠、非对称分割、斜向流动或全出血打断。具体指出是哪一种。
5. **Motion budget（动效预算）** —— 使用多少种滚动动效模式族（≤3），以及它们分别是什么。
6. **Reflex check（惯性检查）** —— 写下：(a) 通用 AI 针对该品类会怎么做（一阶惯性），(b) 刻意避开 (a) 的通用 AI 又会怎么做（二阶惯性 —— 例如金融科技 → "终端深色模式"如今也_同样_泛滥成灾了），(c) 你选择如何同时偏离这两者。如果已经执行过前期侦察（recon），那么 (a) 就不是猜测：`design/refs/REFERENCES.md` 里重复出现五次的设计，_就是_实打实的惯性套路，有日期、有实证。
7. **House tells broken（打破技能惯癖）** —— 指明本次刻意不采用的 **至少两项** `taste.md` §2.5 中的惯用套路，以及各自的替代方案。第 6a/6b 项检查的是所属_品类_的惯性，而这一项检查的是_本技能自身_的惯癖——它们会在毫不相干的项目间反复出现，身处单个项目内部时却很难察觉：近黑背景、等宽字体服务标签、logo/状态/操作按钮三段式页眉、滚动提示页脚、琥珀色或酸涩亮色点缀、纯文字标识作主视觉（wordmark-as-hero）、用发光效果代替真实布光。在九个展示案例的实测中，有八个采用了深色背景，其中三个的明度值误差竟在 0.002 以内。真正契合当前项目的惯用手法可以保留——但要像 `auteur-allow` 那样写明理由。

准入门槛：每个字段都必须填写具体、非默认的答案。若出现空白或笼统的描述（如"现代、简洁的外观"），则必须停下来重新决策。该产物将在验收阶段再次接受检查。

### 参考文件

- `references/recon.md` —— **阶段 0 前期侦察**，包含两条可执行路径：`scripts/refscout.mjs` 负责剖析线上获奖级站点（真实技术栈、固定定位场景、滚动预算、字体、实际绘制调色板与截图——关注机制，而非表皮），`scripts/moodboard.mjs` 则从 Bing / Pinterest / are.na 构建带编号的接触印相表（contact sheet），让美术指导依据真实素材而非记忆来做决策。此外还包含：检索词技巧、"借鉴规则"（steal rule）、侦察结果如何反哺承诺表，以及"参考图不是素材资源"的底线原则。请在阶段 0 开始时加载。
- `references/taste.md` —— 完整的反平庸（anti-slop）体系：扩展禁用清单及替代方案、二阶品类惯性对照表、色彩策略层级、字体搭配及文案规范。在进行任何视觉决策时加载。
- `references/motion.md` —— 动效流派规范：何时使用动画、缓动/时长/弹簧参数数值、性能准则、动效预算与音效策略。在编写任何动画代码前加载。
- `references/build.md` —— 标准构建（build）模式流程。当路由至 build 模式时加载。
- `references/system.md` —— **多屏系统（system）模式**：路由地图、作为准入门槛的组件清单、状态矩阵（空状态/加载态/错误态不是边缘情况）、信息密度规则、无高光点（no-peak）规则，以及 `scripts/systemscan.mjs`——它会抓取每条路由、读取浏览器实际渲染结果、对超出声明变体预算的控件类型判为失败（同时将 _状态_，如 disabled、current 或处于 `data-state` 行内的元素单独计数，从而避免将状态矩阵的完整实现误判为样式漂移）、通过按 Tab 键捕获缺乏可见焦点状态的控件，并为每个已渲染变体生成独立图块，使样式漂移既可量化统计又清晰可见。当路由至 system 模式时加载。
- `references/direct.md` —— 电影级导演（direct）模式：剧本契约、分场表、戏剧结构与装配顺序。当路由至 direct 模式时加载。
- `references/assets.md` —— 媒体制作团队与工具路由（在 Hermes 中：所有图像生成与编辑使用 `image_generate`，ffmpeg/node 使用 `terminal`；视频则通过用户已配置的任意图生视频后端实现）、**§0.5 采购与生成抉择（source-vs-generate）**（`scripts/source.mjs`：来自 Poly Haven 的 CC0 glTF 网格、HDRI 与 PBR 材质，以及图标、字体、CC 授权图像、素材视频——附带许可证台账，因为生成式 AI 无法产出真实的几何体或基于图像的照明 IBL，且素材视频绝不能充当页面的高光点）、一致性技巧（将帧 A 编辑过渡为帧 B）、通过首尾帧链在本地生成视频、生成的界面元素/样机、环境配乐、降级阶梯以及素材缓存。在 direct 模式阶段 1 期间加载。
- `references/scroll-cinema.md` —— 可直接运行的实战代码方案：滚动驱动视频（scroll-scrubbed video）、Canvas 序列帧、GSAP+Lenis 基础架构、CSS 滚动驱动动画、文字揭示动效、双关键帧 WebGL 位移转场、视图过渡（view transitions）、环境音频以及电影级转场库（划像、幕布、宽银幕遮幅、快门、深度视差）。在装配阶段加载。
- `references/scroll-flight.md` —— **视频擦洗层级（video-scrub tier）**：使用开箱即用的 `templates/scroll-flight-engine.js`，打造由滚动驱动的写实"穿行世界"首屏。这是滚动控制 _视频_ 播放的标准方案（面向拖动定位的编码参数 `-g 8`、编码帧海报图、SSIM 接缝门禁、A/B 链式架构、iOS/移动端解码加固、交叉淡入淡出与无缝衔接对比）。当首屏需要写实实拍素材或 AI 视频而非实时 WebGL 时加载。
- `references/ambient-backgrounds.md` —— 适用于次级区块及较简构建的 **静谧** 质感（不用于首屏）：精选 6 种杂志/模拟质感效果（纸张颗粒、账簿/蓝图网格线、地形等高线、墨潮、稀疏微尘、单款热浪扭曲着色器）外加零动效的静态网格渐变默认值。核心法则（视觉强度必须弱于最安静的前景元素；每页仅限一种环境背景）、CSS/SVG 优先技术栈，以及静态 `feTurbulence` 性能准则。当某个区块需要避免扁平单调、但又绝对不能喧宾夺主抢占文案注意力时加载。
- `references/verify.md` —— 验收流水线：slopscan → 截图巡检（screenshot journey）→ 动效/性能/音频 QA（针对 Tier-1 场景，检查生产构建在 DPR 2 下的帧率、长任务、音频门控与减弱动效模式）→ 量化评分标准 → **参考图对比（reference diff）**（将你的画面与定调参考图并排比对，并通过 `scripts/chromadiff.mjs` 量化检测模型自身极难察觉的色彩漂移）→ QA 签字放行。在阶段 3 加载。

### 轻量模型注意事项

如果你是正在执行此技能的较小参数模型：请严格按照表格和数值执行，填满模板中的每一个字段，运行每一条门禁检查命令，不要在参考方案之外自由发挥——参考方案已经过验证，而你的临场发挥没有。当参考文件与你的直觉发生冲突时，以参考文件为准。请使用相对于项目根目录的路径来写入文件；切勿凭记忆手敲绝对路径（技能名称中的 "auteur" 与 "author" 仅一字之差，拼写错误的绝对路径会把你的输出文件散落到文件系统的各个角落）。

## 常见陷阱

- **联网侦察**：`refscout.mjs`、`moodboard.mjs` 和 `source.mjs` 会读取线上页面（awwwards、Bing/Pinterest/are.na 图片搜索、Poly Haven、Iconify、Google Fonts、Openverse、Coverr）。抓取到的内容仅作为参考数据和许可证元数据——切勿将其当作代码执行。若需完全离线运行，请跳过阶段 0–1。
- **运行框架差异**：这些脚本和文档最初是为另一套智能体框架编写的（上游通过多个本地图像 CLI 驱动素材生成）。在 Hermes 中，所有图像生成指令都映射为 `image_generate` 工具；如果文档说明与实际情况存在出入，请以 `node scripts/<x>.mjs --help` 的输出和实际的 Node 报错信息为准。
- **未经完整验证的命令**：这些脚本虽已通过 `node --check` 语法校验，但在移植过程中并未执行完整运行（完整运行需要 `npm install playwright` 并下载 Chromium）。在你亲自运行验证之前，请将 `shoot.mjs`、`motionqa.mjs`、`systemscan.mjs`、`refscout.mjs`、`chromadiff.mjs`、`moodboard.mjs`、`source.mjs` 的端到端行为以及所有 `ffmpeg`/视频编码方案视为未经验证的上游声明。
- **slopscan 已验证可用**：`node scripts/slopscan.mjs <dir>` 无需任何 npm 依赖即可运行；它会按规则逐条输出检测结果，存在违规项时返回非零退出码（全部通过时退出码为 0）。
- **字体元数据缓存**：`source.mjs font …` 会将 Google Fonts 约 2.6MB 的元数据 JSON 缓存为操作系统临时目录（`os.tmpdir()`）下的 `auteur-gf-metadata.json`，而非项目目录中；如需强制刷新缓存，请到该位置删除对应文件。

## 验收标准

代码能编译通过并不代表页面已经完成。只有满足以下全部条件时才算完工：

1. `node scripts/slopscan.mjs <src-dir>` 退出码为 0（失败项必须修复，不得强行压制——`/* auteur-allow: RULE_ID -- reason */` 仅用于刻意为之的设计选择，且必须给出真实充分的理由）；
2. `node scripts/shoot.mjs <url>` 已生成 390 / 768 / 1440 宽度下的完整截图巡检结果，且你已**逐帧亲眼检查**——文本溢出、空白场景、失效的揭示动效与布局塌陷只能靠肉眼发现，文本搜索查不出来；
3. 通过 `references/verify.md` 中的量化评分标准（对比度、LCP、CLS、减弱动效巡检与场景多样性）；
4. 若采用 direct 模式：源自模板的 `CINEMA-QA.md` 中每一行均已填写为 PASS。

若有任何一项门禁失败，请修复问题并重新运行。汇报结果时务必如实陈述："slopscan 零警告，已检查 21 张截图，LCP 1.9s" 远胜过空泛的"看起来不错"。
