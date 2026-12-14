---
title: "Pretext — 使用无 DOM 文本布局构建创意浏览器演示"
sidebar_label: "Pretext"
description: "使用无 DOM 文本布局构建创意浏览器演示"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Pretext

使用无 DOM 文本布局构建创意浏览器演示。

## 技能元数据

|          |                                                                                                                                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/creative/pretext` 安装                                                                                                                                                                                                        |
| 路径     | `optional-skills/creative/pretext`                                                                                                                                                                                                                                        |
| 版本     | `1.0.0`                                                                                                                                                                                                                                                                   |
| 作者     | Hermes Agent                                                                                                                                                                                                                                                              |
| 许可证   | MIT                                                                                                                                                                                                                                                                       |
| 支持平台 | linux, macos, windows                                                                                                                                                                                                                                                     |
| 标签     | `creative-coding`, `typography`, `pretext`, `ascii-art`, `canvas`, `generative`, `text-layout`, `kinetic-typography`                                                                                                                                                      |
| 相关技能 | [`p5js`](../../bundled/creative/creative-p5js.md), [`claude-design`](../../bundled/creative/creative-claude-design.md), [`excalidraw`](../../optional/creative/creative-excalidraw.md), [`architecture-diagram`](../../bundled/creative/creative-architecture-diagram.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Pretext 创意演示

## 概述

[`@chenglou/pretext`](https://github.com/chenglou/pretext) 是 Cheng Lou（React 核心团队、ReasonML、Midjourney 成员）开发的 15KB 零依赖 TypeScript 库，用于**无 DOM 的多行文本测量与布局**。它只做一件事：给定 `(text, font, width)`，返回换行位置、每行宽度、每个字素（grapheme）位置以及总高度——全部通过 Canvas 测量完成，不会触发重排（reflow）。

这听起来像是底层基础设施，但其实不然。正因为它速度快且具备几何特性，它是一种**创意原语（creative primitive）**：你可以让段落以 60fps 围绕移动的精灵图（sprite）实时重排，构建由真实单词组成场地、障碍物或砖块的游戏，用散文文本驱动 ASCII 标志，将文本击碎成带有精确逐字素起始位置的粒子，或者在不触发任何 `getBoundingClientRect` 抖动的情况下打包紧凑贴合（shrink-wrapped）的多行 UI。

这个技能的存在是为了让 Hermes 能够用它制作**炫酷演示**——就是那种人们会分享到 X（原 Twitter）上的惊艳作品。可在 `pretext.cool` 和 `chenglou.me/pretext` 查看社区演示作品集。

## 适用场景

当用户需要以下内容时使用：

- “pretext demo” / “cool pretext thing” / “text-as-X”（以文字作为载体）
- 文本围绕移动形状流动的效果（首屏 Hero 区域、杂志排版布局、动态长文章页面）
- 使用**真实单词或散文**而非等宽字符光栅的 ASCII 艺术效果
- 场地、障碍物或砖块由文本构成的游戏（如字母组成的俄罗斯方块、散文组成的打砖块）
- 带有逐字形物理效果的动态字体排印（碎裂、散射、集群、流动）
- 字体排印生成艺术，尤其是非拉丁文字或混合文字脚本
- 多行“紧凑包裹（shrink-wrap）”UI（仍能容纳全部文本的最小容器宽度）
- 任何需要在渲染前就确切知道换行位置的场景

不适用场景：

- CSS 已经能够解决布局的静态 SVG/HTML 页面——直接使用 CSS 即可
- 富文本编辑器、通用行内格式化引擎（pretext 有意保持功能专注且精简）
- 图像转文本（请使用 `ascii-art` / `ascii-video` 技能）
- 不含文本元素的纯 Canvas 生成艺术——请使用 `p5js`

## 创作标准

这是在浏览器中渲染的视觉艺术。Pretext 负责返回测量数值，而**由你**负责绘制最终画面。

- **不要交付“hello world”级别的演示。** `hello-orb-flow.html` 模板只是一个*起点*。每个交付的演示都必须加入经过深思熟虑的色彩搭配、动效、构图，以及至少一处用户虽未明确要求但会倍感惊喜的视觉细节。
- **深色背景、温暖核心与考究的配色方案。** 经典的黑底琥珀色（CRT / 终端风格）效果很好，炭灰底冷白色（杂志编辑风格）或低饱和度粉彩色（孔版印刷 Risograph 风格）同样出色。选定一种风格并贯彻到底。
- **比例字体才是核心魅力。** Pretext 的全部精髓就在于“非等宽字体”——请充分利用这一点。选用 Iowan Old Style、Inter、JetBrains Mono、Helvetica Neue 或可变字体（variable font），绝不要使用浏览器默认的无衬线字体。
- **使用真实的文本素材，而非 lorem ipsum。** 语料应当言之有物：短篇宣言、诗歌、真实源代码、现成文献，或是库本身的 README——绝不能使用 `lorem ipsum`。
- **首帧即惊艳。** 不要有加载状态，也不要有空白帧。演示页面打开的那一刻，画面就必须达到可交付的水准。

## 技术栈

每个演示都是一个独立自包含的 HTML 文件，无需构建步骤。

| 层级          | 工具                                      | 用途                                                      |
| ------------- | ----------------------------------------- | --------------------------------------------------------- |
| 核心层        | 通过 `esm.sh` CDN 引入 `@chenglou/pretext` | 文本测量与行布局                                          |
| 渲染层        | HTML5 Canvas 2D                           | 字形渲染与逐帧合成                                        |
| 分词/切分层   | `Intl.Segmenter`（浏览器内置）             | 针对 Emoji、中日韩（CJK）字符及组合标记的字素拆分         |
| 交互层        | 原生 DOM 事件                             | 鼠标 / 触控 / 滚轮交互——无需前端框架                      |

```html
<script type="module">
  import {
    prepare,
    layout, // use-case 1: simple height
    prepareWithSegments,
    layoutWithLines, // use-case 2a: fixed-width lines
    layoutNextLineRange,
    materializeLineRange, // use-case 2b: streaming / variable width
    measureLineStats,
    walkLineRanges, // stats without string allocation
  } from "https://esm.sh/@chenglou/pretext@0.0.6";
</script>
```

请锁定版本号。撰写本文档时最新版本为 `@0.0.6`——如果演示效果出现异常，请前往 [npm](https://www.npmjs.com/package/@chenglou/pretext) 查看最新版本。

## 两种核心用法

几乎所有应用场景都可以归结为以下两种模式，请务必掌握。

### 用法一：先测量，再通过 CSS/DOM 渲染

```js
const prepared = prepare(text, "16px Inter");
const { height, lineCount } = layout(prepared, 320, 20);
```

文本依然交由浏览器绘制。Pretext 仅在不读取 DOM 的情况下告诉你该容器在给定宽度下的高度。适用于：

- 包含自动换行文本行的虚拟化长列表
- 需要精确计算卡片高度的瀑布流布局（Masonry）
- 开发阶段的“该标签是否放得下？”检测
- 在远程文本加载时防止页面布局偏移（CLS）

**务必保持 `font` 和 `letterSpacing` 与你的 CSS 完全一致。** Canvas 的 `ctx.font` 格式（例如 `"16px Inter"`、`"500 17px 'JetBrains Mono'"`）必须与实际渲染的 CSS 匹配，否则测量结果会产生偏差。

### 用法二：自行测量并渲染

```js
const prepared = prepareWithSegments(text, FONT);
const { lines } = layoutWithLines(prepared, 320, 26);
for (let i = 0; i < lines.length; i++) {
  ctx.fillText(lines[i].text, 0, i * 26);
}
```

这正是创意大展身手的地方。由于绘制完全由你掌控，你可以：

- 渲染到 Canvas、SVG、WebGL 或任意坐标系中
- 应用逐字形变换（旋转、抖动、缩放、透明度变化）
- 将行元数据（行宽、字素位置）直接用作几何图形数据

对于**每行宽度可变**的流式排版（围绕形状环绕的文本、圆环带内的文本、非矩形栏内的文本）：

```js
let cursor = { segmentIndex: 0, graphemeIndex: 0 };
let y = 0;
while (true) {
  const lineWidth = widthAtY(y); // your function: how wide is the corridor at this y?
  const range = layoutNextLineRange(prepared, cursor, lineWidth);
  if (!range) break;
  const line = materializeLineRange(prepared, range);
  ctx.fillText(line.text, leftEdgeAtY(y), y);
  cursor = range.end;
  y += lineHeight;
}
```

这是整个库中最核心的模式。正是它解锁了“文本围绕被拖动的精灵图流式重排”这一在 X 上爆火的经典演示效果。

### 值得了解的辅助工具

- `measureLineStats(prepared, maxWidth)` → `{ lineCount, maxLineWidth }` —— 获取最宽一行的宽度，即多行文本紧凑包裹（shrink-wrap）所需的最小宽度。
- `walkLineRanges(prepared, maxWidth, callback)` —— 在不分配新字符串的情况下遍历每一行。当你只需要统计字素或计算物理效果而不需要具体字符内容时非常有用。
- `@chenglou/pretext/rich-inline` —— 同一套底层机制，但支持混排字体、标签芯片（chips）或提及（mentions）的段落。需从该子路径导入。

## 演示配方模式

社区作品集（参见 `references/patterns.md`）主要集中在以下几种经典模式中。挑选其中一种进行即兴创作即可——除非用户要求，否则不要凭空发明新的分类。

| 模式                 | 核心 API                                               | 示例创意                                                                   |
| -------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| **绕障流式重排**     | `layoutNextLineRange` + 逐行宽度函数                   | 杂志风格段落围绕可拖动的光标精灵图自动避让分开                             |
| **文本即几何体的游戏** | `layoutWithLines` + 逐行碰撞矩形                       | 每块砖块都是一个经过精确测量的单词的打砖块游戏                             |
| **碎裂 / 粒子化**    | `walkLineRanges` → 逐字素 `(x,y)` 坐标 → 物理模拟      | 点击后整句话爆裂成飞散字母的交互效果                                       |
| **ASCII 障碍物排版** | `layoutNextLineRange` + 测量的逐行障碍物跨度           | 位图 ASCII 标志、形状变形以及可拖动线框物体，让文本围绕其实际几何轮廓散开 |
| **杂志多栏排版**     | 每栏调用 `layoutNextLineRange` + 共享游标              | 带有动态摘录引语（pull quotes）的杂志跨页排版                              |
| **动态字体排印**     | `layoutWithLines` + 随时间变化的逐行变换               | 《星球大战》式片头滚屏、波浪起伏、弹跳、故障（Glitch）特效                 |
| **多行紧凑包裹**     | `measureLineStats`                                     | 自动将容器尺寸收缩到最紧凑状态的引语卡片                                   |

可参考 `templates/donut-orbit.html` 和 `templates/hello-orb-flow.html` 获取可运行的单文件起步模板。

## 工作流程

1. **选择模式**：根据用户的需求简述，从上表中挑选一种模式。
2. **从模板起步**：
   - `templates/hello-orb-flow.html` —— 文本围绕移动光球流式重排（绕障流式重排模式）
   - `templates/donut-orbit.html` —— 进阶示例：包含测量后的 ASCII 标志障碍物、可拖动线框球体/立方体、变形几何场、可选中的 DOM 文本以及仅限开发调试用的控制面板
   - 使用 `write_file` 在 `~/.hermes/cache/scratch/` 或用户的工作区中新建一个 `.html` 文件。
3. **替换语料**：换上契合需求主题的文本内容。使用 10–100 句真实的散文，切勿使用 lorem ipsum。
4. **打磨视觉美学**：仔细调整字体、配色方案、构图与交互体验。这正是作品的核心价值所在，切勿跳过。
5. **本地验证**：
   ```sh
   cd <dir-with-html> && python -m http.server --bind 127.0.0.1 8765
   # then open http://127.0.0.1:8765/<file>.html
   ```
6. **检查控制台**：如果向 `prepareWithSegments` 传入了无效的字体字符串，pretext 会抛出异常；现代浏览器均已内置 `Intl.Segmenter`。
7. **向用户展示文件路径**，而不仅仅是贴出代码——用户希望直接打开预览它。
## 性能注意事项

- `prepare()` / `prepareWithSegments()` 是开销最大的调用。每组“文本 + 字体”组合只需执行**一次**，并缓存返回的句柄。
- 调整窗口大小时，只需重新运行 `layout()` / `layoutWithLines()`，切勿重新执行 prepare。
- 对于文本不变但几何形状变化的逐帧动画，在紧凑循环中调用 `layoutNextLineRange` 的开销足够低，普通长度的段落可以以 60fps 逐帧运行。
- 逐帧渲染 ASCII 遮罩时，请维护一个单元格缓冲区（`Uint8Array` / 类型化数组），从单元格或投影几何体推导出每行实测的障碍物跨度（obstacle span），合并跨度后再在绘制文本前将其传入 `layoutNextLineRange`。
- 保持视觉动画与布局动画同步。如果球体变形为立方体，请使用同一个缓动值同时对渲染的单元格缓冲区和障碍物跨度做补间动画；否则演示效果看起来会像是直接涂在画面上，而不是真正的物理重排。
- 对于淡入淡出效果，优先调整图层不透明度，而不是改变字形强度或障碍物缩放比例。将临时的 ASCII 精灵放在独立的 canvas 上，并用 CSS/GSAP 的 opacity 控制淡出，以免几何体看起来像是在缩小。
- Canvas 中设置 `ctx.font` 出奇地慢；如果字体不变，每帧只需设置**一次**，不要在每次调用 `fillText` 时重复设置。

## 常见陷阱

1. **CSS 与 canvas 字体字符串不一致。** 测量时使用 `ctx.font = "16px Inter"`，但 CSS 写的是 `font-family: Inter, sans-serif; font-size: 16px`。_只要_ Inter 成功加载就没问题；一旦 Inter 返回 404，CSS 就会回退到 sans-serif，导致测量结果出现 5%–20% 的偏差。务必通过 `preload` 预加载字体或使用 Web 安全字体族。

2. **在动画循环中重复执行 prepare。** 只有 `layout*` 是低开销操作。每帧重新调用 `prepare` 会严重拖垮性能。请将预处理好的句柄保存在模块作用域中。

3. **忘记使用 `Intl.Segmenter` 拆分字素簇（grapheme）。** Emoji、组合变音符号、CJK 字符——`"é".split("")` 会拆成两个字符。采样单个可见字形时，请使用 `new Intl.Segmenter(undefined, { granularity: "grapheme" })`。

4. **`break: 'never'` 的标签（chip）未设置 `extraWidth`。** 在 `rich-inline` 中，如果对原子级标签或提及（mention）元素使用 `break: 'never'`，就必须同时提供包含胶囊内边距的 `extraWidth`，否则标签边框会溢出容器。

5. **从 `unpkg` 引入仅含 TypeScript 入口的 `@chenglou/pretext`。** 请改用 `esm.sh`——它会自动将 TS 导出编译为浏览器可直接使用的 ESM 模块。`unpkg` 会返回 404 或直接提供原始 TS 文件。

6. **等宽字体回退悄然毁掉整个演示的意义。** 看到输出像等宽字体的用户，往往是因为 CSS 的 `font-family` 回退到了 `monospace`。请通过 DevTools 确认实际渲染的字体。

7. **环绕图形排布时，应跳过行而不是硬缩宽度。** 如果当前行的通道过窄而无法容纳一行文本，请直接_跳过该行_（`y += lineHeight; continue;`），不要把极小的 maxWidth 传给 `layoutNextLineRange`——否则 pretext 会返回单个字素的折行结果，看起来支离破碎。

8. **交付一个干瘪的演示。** 默认首屏渲染效果看起来像入门教程。请加上：暗角（vignette）、细微扫描线、静止时的自动微动，以及一项精心挑选的交互响应（拖拽、悬停、滚动、点击）。少了这些，“酷炫的 pretext 演示”就会变成“实习生照抄 README 的复现版”。

## 验证清单

- [ ] 演示为单个自包含 `.html` 文件——双击或通过 `python -m http.server --bind 127.0.0.1` 即可打开
- [ ] 通过 `esm.sh` 引入固定版本的 `@chenglou/pretext`
- [ ] 语料为真实文本而非 lorem ipsum 占位符，且契合演示主题
- [ ] 传给 `prepare` 的字体字符串与 CSS 字体完全一致
- [ ] `prepare()` / `prepareWithSegments()` 仅调用一次，而非每帧调用
- [ ] 采用深色背景与经过推敲的配色方案——而非默认的白色画布
- [ ] 至少包含一项交互响应（拖拽 / 悬停 / 滚动 / 点击）或静止自动动画
- [ ] 已通过 `python -m http.server --bind 127.0.0.1` 在本地测试，确认无控制台报错
- [ ] 在中端笔记本上可稳定运行在 60fps（或已记录优雅降级方案）
- [ ] 包含一项用户未要求但能提升体验的“加分细节”

## 参考：社区演示项目

可克隆以下项目获取灵感或参考实现模式（均采用类似 MIT 的开源协议，收录于 [pretext.cool](https://www.pretext.cool/)）：

- **Pretext Breaker** — 以单词为砖块的打砖块游戏 — `github.com/rinesh/pretext-breaker`
- **Tetris × Pretext** — `github.com/shinichimochizuki/tetris-pretext`
- **飞龙动画（Dragon animation）** — `github.com/qtakmalay/PreTextExperiments`
- **Somnai 编排引擎（Somnai editorial engine）** — `github.com/somnai-dreams/pretext-demos`
- **Bad Apple!! ASCII** — `github.com/frmlinn/bad-apple-pretext`
- **拖拽精灵重排（Drag-sprite reflow）** — `github.com/dokobot/pretext-demo`
- **Alarmy 报刊风时钟（Alarmy editorial clock）** — `github.com/SmisLee/alarmy-pretext-demo`

官方演示场：[chenglou.me/pretext](https://chenglou.me/pretext/) — 包含 accordion、bubbles、dynamic-layout、editorial-engine、justification-comparison、masonry、markdown-chat、rich-note。
