---
title: "Sketch — 一次性 HTML 原型草图：提供 2-3 种设计变体以供对比"
sidebar_label: "Sketch"
description: "一次性 HTML 原型草图：提供 2-3 种设计变体以供对比"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Sketch

一次性 HTML 原型草图：提供 2-3 种设计变体以供对比。

## 技能元数据

| | |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源 | 可选 — 使用 `hermes skills install official/creative/sketch` 安装 |
| 路径 | `optional-skills/creative/sketch` |
| 版本 | `1.0.1` |
| 作者 | Hermes Agent（改编自 gsd-build/get-shit-done） |
| 许可证 | MIT |
| 支持平台 | linux, macos, windows |
| 标签 | `sketch`, `mockup`, `design`, `ui`, `prototype`, `html`, `variants`, `exploration`, `wireframe`, `comparison` |
| 相关技能 | [`spike`](../../bundled/software-development/software-development-spike.md)、[`claude-design`](../../bundled/creative/creative-claude-design.md)、[`popular-web-designs`](../../bundled/creative/creative-popular-web-designs.md)、[`excalidraw`](../../optional/creative/creative-excalidraw.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Sketch

当用户希望**在敲定某个设计方向之前先看到直观效果**——即将 UI/UX 想法探索为一次性 HTML 原型草图时，使用此技能。重点在于生成 2-3 个可交互的变体，方便用户并排对比视觉方向，而不是产出可直接上线交付的生产代码。

当用户说出类似“画一下这个页面的草图”、“给我看看 X 可能长什么样”、“对比一下布局 A 和 B”、“针对这个 UI 给 2-3 种思路”、“让我看几个变体”、“在我动手开发前先出个原型”等指令时，加载此技能。

## 何时不应使用此技能

- 用户想要生产级组件——请使用 `claude-design` 或按规范正式编写
- 用户想要打磨精致的单次 HTML 成品（落地页、演示文稿）——请使用 `claude-design`
- 用户想要图表——请使用 `excalidraw`、`architecture-diagram`
- 设计方案已经敲定——直接开始构建即可

## 如果用户已安装完整的 GSD 系统

如果 `gsd-sketch` 作为同级技能存在（通过 `npx get-shit-done-cc --hermes` 安装），你可以使用 **`gsd-sketch`** 来执行更完整的工作流：带 MANIFEST 的持久化 `.planning/sketches/`、前沿模式（frontier mode）分析、跨历史草图的一致性审计，以及与 GSD 其余部分的集成。当前技能是轻量级的独立版本——只做单次草图绘制，不带状态管理机制。

> **注意：** 上游 GSD 项目（[gsd-build/get-shit-done](https://github.com/gsd-build/get-shit-done)）在 GitHub 上已**归档 / 不再维护**。npm 包（`get-shit-done-cc`）仍可安装，但应将其视为已归档的社区项目——这个独立的 `sketch` 技能才是当前持续维护的方案，且无需任何额外依赖。

## 核心方法

```
intake  →  variants  →  head-to-head  →  pick winner (or iterate)
```

### 1. 需求采集（如果用户已经提供足够信息则跳过）

在生成变体之前，先收集以下三点信息——每次只问一个问题，不要一股脑全抛出：

1. **感受（Feel）。** “这应该给人什么感觉？用几个形容词、情绪词或整体氛围来描述。”——_“沉稳、杂志感，像 Linear 那样”_ 比 _“极简”_ 能传达多得多的信息。
2. **参考（References）。** “有哪些应用、网站或产品符合你想象中的那种感觉？”——真实参考胜过抽象描述。
3. **核心操作（Core action）。** “用户在这个界面上做的最重要的一件事是什么？”——所有变体都必须很好地服务于这个核心操作；否则就只是花架子装饰。

在问下一个问题前，先简短复述并确认用户的上一个回答。如果用户在最开始就已经把这三点全给出了，直接跳到生成变体。

### 2. 变体（2-3 个，绝不只有 1 个，极少超过 4 个）

一次性产出 **2-3 个变体**。每个变体都是一个完整、独立的 HTML 文件。不要只用文字描述变体——直接把它们做出来。关键在于对比。

每个变体都应当采取**不同的设计立场（design stance）**，而不仅仅是微调像素数值。以下提供几个不错的变体区分维度：

- **信息密度（Density）：** 紧凑 / 通透 / 超高密度（挑选两个对比鲜明的两端）
- **视觉重心（Emphasis）：** 内容优先 / 操作优先 / 工具优先
- **美学风格（Aesthetic）：** 杂志编辑风 / 实用主义风 / 活泼趣味风
- **页面布局（Layout）：** 单栏 / 侧边栏 / 分栏面板
- **内容承载（Grounding）：** 卡片式 / 裸内容（无边框承载）/ 文档流式

选定一个维度并向两端拉开差距。如果两个变体仅仅是强调色不同，那就是白费功夫——用户根本区分不出实质差异。

**变体命名：** 描述设计立场，而不是只写编号。

<!-- ascii-guard-ignore -->

```
sketches/
├── 001-calm-editorial/
│   ├── index.html
│   └── README.md
├── 001-utilitarian-dense/
│   ├── index.html
│   └── README.md
└── 001-playful-split/
    ├── index.html
    └── README.md
```

<!-- ascii-guard-ignore-end -->

### 3. 将其做成真正的 HTML

每个变体都是一个**单文件自包含 HTML**：

- 内联 `<style>`——无需构建步骤，无需外部 CSS
- 使用系统字体，或通过 `<link>` 引入单一 Google Font
- 可以使用通过 CDN 引入的 Tailwind（`<script src="https://cdn.tailwindcss.com"></script>`）
- 逼真的模拟内容——真实句子、真实人名，不要用 “Lorem ipsum”
- **可交互性**：链接可点击、悬停效果真实可用，且至少包含一种状态切换（展开/收起、筛选、开关切换）。一张僵死的静态图比一个略显粗糙但能动起来的原型还要糟糕。

在浏览器中打开它。如果看起来有错位或异常，先修好再展示给用户。

**视觉验证变体——使用 Hermes 的 `browser_exec`。** 不要只是写完 HTML 就指望它能正常渲染；逐个加载每个变体并实际查看效果：

```
browser_exec(code='''
# Checking sketch 001 renders cleanly
new_tab("file:///absolute/path/to/sketches/001-calm-editorial/index.html")
wait_for_load()
capture_screenshot()
''')
```

查看附带的截图并自问：这个布局看起来是否整洁易读，有没有可见的缺陷（文字重叠、样式丢失的元素、破损的图片）？（非视觉模型：用这个问题对输出的路径调用 `vision_analyze`）。这能捕获纯看源码容易漏掉的布局问题（例如字体静默加载失败、flex 容器塌陷）。修复问题并重新加载（使用相同 URL 调用 `goto_url(...)`），直到每个变体都看起来正常。

**默认 CSS 重置 + 系统字体栈**，方便快速起步：

```html
<style>
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  body {
    font-family:
      -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    color: #1a1a1a;
    background: #fafafa;
    line-height: 1.5;
  }
</style>
```

### 4. 变体 README

每个变体的 `README.md` 需回答以下内容：

```markdown
## Variant: {stance name}

### Design stance

One sentence on the principle driving this variant.

### Key choices

- Layout: ...
- Typography: ...
- Color: ...
- Interaction: ...

### Trade-offs

- Strong at: ...
- Weak at: ...

### Best for

- The kind of user or use case this variant actually serves
```

### 5. 正面对比（Head-to-head）

所有变体构建完成后，将它们以对比形式呈现出来。不要只是干巴巴地罗列——**给出你的明确观点**：

```markdown
## Three takes on the home screen

| Dimension                 | Calm editorial | Utilitarian dense | Playful split       |
| ------------------------- | -------------- | ----------------- | ------------------- |
| Density                   | Low            | High              | Medium              |
| Primary action visibility | Low            | High              | Medium              |
| Scan-ability              | High           | Medium            | Low                 |
| Feel                      | Calm, trusted  | Sharp, tool-like  | Inviting, energetic |

**My take:** Utilitarian dense for power users, calm editorial for content-forward audiences. Playful split is weakest — tries to do both and commits to neither.
```

让用户挑选胜出方案、将其中两个融合成混合方案，或者要求再迭代一轮。

## 主题化（当项目已有视觉规范时）

如果用户已经有一套主题（配色、字体、设计 tokens），请将共享 tokens 放入 `sketches/themes/tokens.css`，并在每个变体中通过 `@import` 引入。保持 tokens 精简：

```css
/* sketches/themes/tokens.css */
:root {
  --color-bg: #fafafa;
  --color-fg: #1a1a1a;
  --color-accent: #0066ff;
  --color-muted: #666;
  --radius: 8px;
  --font-display: "Inter", sans-serif;
  --font-body: -apple-system, BlinkMacSystemFont, sans-serif;
}
```

不要为一个一次性草图过度拆解设计 token——三种颜色加一种字体通常就足够了。

## 交互性标准线

当用户可以完成以下操作时，草图的交互性就够用了：

1. **点击主要操作按钮**并看到可见反馈（状态变更、弹窗、Toast 提示、模拟跳转）
2. **看到一次有意义的状态转换**（筛选列表、切换模式、打开/关闭面板）
3. **悬停在可识别的交互控件上时有反馈**（按钮、列表行、标签页）

超出这些范围就是对一次性草图过度设计；达不到这些标准则只是一张静态截图。

## 前沿探索模式（选择接下来画什么草图）

如果已有草图，且用户问“接下来应该画什么草图？”：

- **一致性缺口（Consistency gaps）**——来自不同草图的两个胜出变体各自做了独立决策，尚未组合到一起验证
- **未绘制的页面（Unsketched screens）**——在流程中被提及但从未探索过的界面
- **状态覆盖度（State coverage）**——正常成功路径已画，但缺少空状态 / 加载中 / 错误态 / 1000 条数据时的表现
- **响应式缺口（Responsive gaps）**——仅在单个视口尺寸下验证过；在移动端 / 超宽屏下是否依然成立？
- **交互模式（Interaction patterns）**——已有静态布局，但缺乏过渡动画、拖拽或滚动行为

提出 2-4 个带命名的候选方向，让用户挑选。

## 输出规范

- 在仓库根目录创建 `sketches/`（如果用户正在使用 GSD 约定，则使用 `.planning/sketches/`）
- 每个变体独占一个子目录：`NNN-stance-name/index.html` + `README.md`
- 告诉用户如何打开它们：macOS 上用 `open sketches/001-calm-editorial/index.html`，Linux 上用 `xdg-open`，Windows 上用 `start`
- 保持变体的一次性定位——如果你觉得某个草图值得保留，应该把它提升并重构为真正的项目代码，而不是当成长期资产去维护

**单个变体的典型工具调用序列：**

```
terminal("mkdir -p sketches/001-calm-editorial")
write_file("sketches/001-calm-editorial/index.html", "<!doctype html>...")
write_file("sketches/001-calm-editorial/README.md", "## Variant: Calm editorial\n...")
browser_exec(code='new_tab("file:///abs/path/sketches/001-calm-editorial/index.html"); wait_for_load(); capture_screenshot()')
# then check the screenshot: any obvious layout issues?
```

为每个变体重复以上流程，然后呈现对比表格。

## 来源归属

改编自 GSD（Get Shit Done）项目的 `/gsd-sketch` 工作流——MIT © 2025 Lex Christopherson（[gsd-build/get-shit-done](https://github.com/gsd-build/get-shit-done)）。上游 GSD 仓库在 GitHub 上现已**归档/停止维护**；`get-shit-done-cc` npm 包仍可安装（`npx get-shit-done-cc --hermes --global`），并自带持久化的草图状态、主题/变体模式参考以及一致性审计工作流，但请将其视为已归档的社区项目。
