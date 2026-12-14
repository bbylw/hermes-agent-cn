---
title: "Design Md — 编写、校验与导出 Google 的 DESIGN.md Token 规范文件"
sidebar_label: "Design Md"
description: "编写、校验与导出 Google 的 DESIGN.md Token 规范文件"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Design Md

编写、校验与导出 Google 的 DESIGN.md Token 规范文件。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/creative/design-md` 安装                                                                                                                                                                                                                                    |
| 路径     | `optional-skills/creative/design-md`                                                                                                                                                                                                                                                                    |
| 版本     | `1.1.0`                                                                                                                                                                                                                                                                                                 |
| 作者     | Hermes Agent                                                                                                                                                                                                                                                                                            |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                     |
| 支持平台 | linux, macos, windows                                                                                                                                                                                                                                                                                   |
| 标签     | `design`, `design-system`, `tokens`, `ui`, `accessibility`, `wcag`, `tailwind`, `dtcg`, `google`                                                                                                                                                                                                        |
| 相关技能 | [`popular-web-designs`](../../bundled/creative/creative-popular-web-designs.md), [`claude-design`](../../bundled/creative/creative-claude-design.md), [`excalidraw`](../../optional/creative/creative-excalidraw.md), [`architecture-diagram`](../../bundled/creative/creative-architecture-diagram.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# DESIGN.md 技能

DESIGN.md 是 Google 推出的开放规范（Apache-2.0 协议，`google-labs-code/design.md`），用于向编程智能体描述视觉识别系统。单个文件结合了以下两部分内容：

- **YAML Front Matter** — 机器可读的设计 Token（规范化数值）
- **Markdown 正文** — 人类可读的设计原理，按标准章节组织

Token 给出精确数值，正文则告诉智能体这些数值*为何*存在以及如何应用。CLI 工具（`npx @google/design.md`）可对结构与 WCAG 对比度进行检查、比对版本差异以防退化，并导出为 Tailwind 或 W3C DTCG JSON 格式。

## 何时使用此技能

- 用户要求生成 DESIGN.md 文件、设计 Token 或设计系统规范
- 用户希望在多个项目或工具之间保持一致的 UI 与品牌风格
- 用户粘贴了现有的 DESIGN.md，并要求对其进行检查（lint）、对比差异（diff）、导出或扩展
- 用户要求将风格指南迁移为智能体可消费的格式
- 用户希望对其调色板进行对比度或 WCAG 无障碍访问性校验

如果仅需纯粹的视觉灵感或布局示例，请改用 `popular-web-designs`。如果是在从零设计一次性 HTML 工件（原型、演示文稿、落地页、组件实验室）时需要关注*设计流程与审美品味*，请使用 `claude-design`。本技能专注于*正式的规范文件*本身。

## 文件结构

```md
---
version: alpha
name: Heritage
description: Architectural minimalism meets journalistic gravitas.
colors:
  primary: "#1A1C1E"
  secondary: "#6C7278"
  tertiary: "#B8422E"
  neutral: "#F7F5F2"
typography:
  h1:
    fontFamily: Public Sans
    fontSize: 3rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  body-md:
    fontFamily: Public Sans
    fontSize: 1rem
rounded:
  sm: 4px
  md: 8px
  lg: 16px
spacing:
  sm: 8px
  md: 16px
  lg: 24px
components:
  button-primary:
    backgroundColor: "{colors.tertiary}"
    textColor: "#FFFFFF"
    rounded: "{rounded.sm}"
    padding: 12px
  button-primary-hover:
    backgroundColor: "{colors.primary}"
---

## Overview

Architectural Minimalism meets Journalistic Gravitas...

## Colors

- **Primary (#1A1C1E):** Deep ink for headlines and core text.
- **Tertiary (#B8422E):** "Boston Clay" — the sole driver for interaction.

## Typography

Public Sans for everything except small all-caps labels...

## Components

`button-primary` is the only high-emphasis action on a page...
```

## Token 类型

| 类型       | 格式                                                                                                                 | 示例                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 颜色       | 任意 CSS 颜色（hex、`rgb()`、`oklch()`、命名颜色）                                                                   | `"#1A1C1E"`, `"oklch(62% 0.18 250)"` |
| 尺寸       | 数字 + 单位（`px`、`em`、`rem`）                                                                                     | `48px`, `-0.02em`                    |
| Token 引用 | `{path.to.token}`                                                                                                    | `{colors.primary}`                   |
| 字体排版   | 包含 `fontFamily`、`fontSize`、`fontWeight`、`lineHeight`、`letterSpacing`、`fontFeature`、`fontVariation` 的对象    | 见上文示例                           |

组件属性白名单：`backgroundColor`、`textColor`、`typography`、`rounded`、`padding`、`size`、`height`、`width`。状态变体（hover、active、pressed）应作为**独立的组件条目**，使用相关联的键名（如 `button-primary-hover`），而不要嵌套编写。

## 标准章节顺序

各章节均为可选，但存在的章节应按以下顺序排列。校验器（linter）会标记顺序错误的章节（`section-order` 警告）以及重复的标题——遵循规范的消费端会拒绝重复标题，因此在交付文件前请先修复这两类问题。

1. Overview（别名：Brand & Style）
2. Colors
3. Typography
4. Layout（别名：Layout & Spacing）
5. Elevation & Depth（别名：Elevation）
6. Shapes
7. Components
8. Do's and Don'ts

未知章节会被保留，不会报错。未知的 Token 名称只要值类型有效即可被接受。未知的组件属性会触发警告。

## 工作流：编写新的 DESIGN.md

1. **向用户询问**（或推断）品牌基调、强调色与字体排版方向。如果用户提供了网站、图片或风格参考，请将其转换为上述 Token 结构。
2. **使用 `write_file` 在项目根目录写入 `DESIGN.md`**。务必包含 `name:` 和 `colors:`；其他部分虽为可选，但强烈建议包含。
3. **在 `components:` 部分使用 Token 引用**（`{colors.primary}`），而不是重复填写十六进制颜色值，以保持调色板的单一数据源。
4. **运行检查**（见下文）。在返回结果前修复所有失效引用或 WCAG 不合规问题。
5. **如果用户已有现有项目**，请一并在同级目录下生成 Tailwind 或 DTCG 导出文件（`tailwind.theme.json`、`tokens.json`）。

## 工作流：检查 / 对比差异 / 导出

CLI 工具为 `@google/design.md`（Node）。使用 `npx` 即可运行，无需全局安装。

```bash
# Validate structure + token references + WCAG contrast
npx -y @google/design.md lint DESIGN.md

# Compare two versions, fail on regression (exit 1 = regression)
npx -y @google/design.md diff DESIGN.md DESIGN-v2.md

# Export to Tailwind v3 theme JSON (`tailwind` is a back-compat alias)
npx -y @google/design.md export --format json-tailwind DESIGN.md > tailwind.theme.json

# Export to a Tailwind v4 CSS @theme block (--color-*, --text-*, --radius-*, ...)
npx -y @google/design.md export --format css-tailwind DESIGN.md > theme.css

# Export to W3C DTCG (Design Tokens Format Module) JSON
npx -y @google/design.md export --format dtcg DESIGN.md > tokens.json

# Print the spec itself — useful when injecting into an agent prompt
npx -y @google/design.md spec --rules-only --format json
```

所有命令均支持使用 `-` 从标准输入读取。`lint` 在发现错误时返回退出码 1（仅有警告时退出码为 0）。只要导出成功，无论源文件中是否存在 lint 问题，`export` 都会返回退出码 0——请单独运行 `lint` 作为质量门禁。默认输出格式为 JSON；如需以结构化方式报告检测结果，可对其进行解析。

在 Windows 上，`design.md` 可执行文件名可能与 `.md` 文件关联发生冲突（表现为静默无操作或在编辑器中打开该文件）。请改用无点号的别名：`npx -y -p @google/design.md designmd lint DESIGN.md`。

### Lint 规则参考（共 9 条规则，截至 CLI 0.3.0）

- `broken-ref`（error）— `{colors.missing}` 指向了不存在的 Token
- `contrast-ratio`（warning）— 组件的 `textColor` 与 `backgroundColor` 对比度低于 WCAG AA 标准（4.5:1）
- `missing-primary`（warning）— 定义了颜色，但缺少 `primary` Token
- `missing-typography`（warning）— 定义了颜色，但缺少字体排版 Token
- `orphaned-tokens`（warning）— 存在从未被任何组件引用的颜色 Token
- `section-order`（warning）— 章节未按标准顺序排列
- `unknown-key`（warning）— 顶层 YAML 键名疑似模式键的拼写错误（如 `colours:` → `colors:`）；自定义扩展键名则保持静默不报错
- `token-summary`、`missing-sections`（info）— 统计数量及缺失的可选章节

当用户关注无障碍访问性时，请在总结中明确指出相关结果——WCAG 校验结果是使用该 CLI 最核心的价值所在。

## 常见陷阱

- **不要嵌套组件变体。** `button-primary.hover` 是错误的写法；应使用同级键名 `button-primary-hover`。
- **十六进制颜色值必须加引号作为字符串。** 否则 YAML 会将 `#` 解析为注释，或异常截断诸如 `#1A1C1E` 的值。
- **负数尺寸同样需要加引号。** `letterSpacing: -0.02em` 会被按 YAML 流式语法异常解析——请写作 `letterSpacing: "-0.02em"`。
- **尽管校验器仅报警告，章节顺序依然重要。** 如果用户提供了顺序杂乱的正文，请在保存前按标准列表重新排序——遵循规范的消费端会依赖该顺序。
- **字体排版子属性的拼写错误会被静默忽略。** 截至 CLI 0.3.0，像 `fontwight:` 这样的拼写错误不会产生任何告警，而其数值会在导出时直接丢失——请对照模式仔细核对子属性名称（`fontFamily`、`fontSize`、`fontWeight`、`lineHeight`、`letterSpacing`、`fontFeature`、`fontVariation`）。
- **`version: alpha` 是当前规范版本**（截至 2026 年 7 月，CLI 0.3.0）。该规范目前标记为 alpha 阶段，请注意可能出现的破坏性变更。
- **Token 引用按点分路径解析。** `{colors.primary}` 有效，而 `{primary}` 无效。

## 规范权威来源

- 代码仓库：https://github.com/google-labs-code/design.md（Apache-2.0）
- CLI 包名：npm 上的 `@google/design.md`
- 生成的 DESIGN.md 文件许可证：沿用用户所在项目的许可证；规范本身采用 Apache-2.0 协议。
