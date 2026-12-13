---
title: "Excalidraw — 手绘 Excalidraw JSON 图表（arch、flow、seq）"
sidebar_label: "Excalidraw"
description: "Hand-drawn Excalidraw JSON diagrams (arch, flow, seq)"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Excalidraw

手绘 Excalidraw JSON 图表（arch、flow、seq）。

## 技能元数据

|        |                                                                                 |
| ------ | ------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/creative/excalidraw` 安装          |
| 路径   | `optional-skills/creative/excalidraw`                                           |
| 版本   | `1.0.1`                                                                         |
| 作者   | Hermes Agent                                                                    |
| 许可证 | MIT                                                                             |
| 平台   | linux, macos, windows                                                           |
| 标签   | `Excalidraw`、`Diagrams`、`Flowcharts`、`Architecture`、`Visualization`、`JSON` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Excalidraw Diagram Skill

通过编写标准 Excalidraw element JSON 并保存为 `.excalidraw` 文件来创建图表。这些文件可拖放到 [excalidraw.com](https://excalidraw.com) 查看和编辑。无需 accounts、API keys、渲染库——只需 JSON。

## 何时使用

为 architecture diagrams、flowcharts、sequence diagrams、concept maps 等生成 `.excalidraw` 文件。文件可在 excalidraw.com 打开或上传获取 shareable links。

## Workflow

1. **Load this skill**（你已做了）
2. **Write the elements JSON** —— Excalidraw element objects 数组
3. **Save the file** —— 用 `write_file` 创建 `.excalidraw` 文件
4. **Optionally upload** —— 通过 `terminal` 用 `scripts/upload.py` 获取 shareable link

### 保存图表

用标准 `.excalidraw` envelope 包装 elements array 并用 `write_file` 保存：

```json
{
  "type": "excalidraw",
  "version": 2,
  "source": "hermes-agent",
  "elements": [ ...your elements array here... ],
  "appState": {
    "viewBackgroundColor": "#ffffff"
  }
}
```

保存到任意路径，如 `~/diagrams/my_diagram.excalidraw`。

### 上传获取 Shareable Link

通过 terminal 运行 upload script（位于此 skill 的 `scripts/` 目录）：

```bash
python skills/creative/excalidraw/scripts/upload.py ~/diagrams/my_diagram.excalidraw
```

上传到 excalidraw.com（无需 account）并打印 shareable URL。需要 `cryptography` pip package（`pip install cryptography`）。

---

## Element Format Reference

### Required Fields（所有 elements）

`type`、`id`（unique string）、`x`、`y`、`width`、`height`

### Defaults（跳过这些——自动应用）

- `strokeColor`：`"#1e1e1e"`
- `backgroundColor`：`"transparent"`
- `fillStyle`：`"solid"`
- `strokeWidth`：`2`
- `roughness`：`1`（hand-drawn look）
- `opacity`：`100`

Canvas background 为 white。

### Element Types

**Rectangle**：

```json
{ "type": "rectangle", "id": "r1", "x": 100, "y": 100, "width": 200, "height": 100 }
```

- `roundness: { "type": 3 }` 圆角
- `backgroundColor: "#a5d8ff"`、`fillStyle: "solid"` 填充

**Ellipse**：

```json
{ "type": "ellipse", "id": "e1", "x": 100, "y": 100, "width": 150, "height": 150 }
```

**Diamond**：

```json
{ "type": "diamond", "id": "d1", "x": 100, "y": 100, "width": 150, "height": 150 }
```

**Labeled shape（container binding）** —— 创建 bound 到 shape 的 text element：

> **WARNING：** 不要在 shapes 上用 `"label": { "text": "..." }`。这不是有效 Excalidraw property，会被 silently ignored，产生 blank shapes。必须用下面的 container binding approach。

shape 需要 `boundElements` 列出 text，text 需要 `containerId` 指回：

```json
{ "type": "rectangle", "id": "r1", "x": 100, "y": 100, "width": 200, "height": 80,
  "roundness": { "type": 3 }, "backgroundColor": "#a5d8ff", "fillStyle": "solid",
  "boundElements": [{ "id": "t_r1", "type": "text" }] },
{ "type": "text", "id": "t_r1", "x": 105, "y": 110, "width": 190, "height": 25,
  "text": "Hello", "fontSize": 20, "fontFamily": 1, "strokeColor": "#1e1e1e",
  "textAlign": "center", "verticalAlign": "middle",
  "containerId": "r1", "originalText": "Hello", "autoResize": true }
```

- 适用于 rectangle、ellipse、diamond
- `containerId` 设置时，Excalidraw 自动 center text
- text 的 `x`/`y`/`width`/`height` 是 approximate——Excalidraw load 时重算
- `originalText` 应与 `text` 匹配
- 始终包含 `fontFamily: 1`（Virgil/hand-drawn font）

**Labeled arrow** —— 同样 container binding approach：

```json
{ "type": "arrow", "id": "a1", "x": 300, "y": 150, "width": 200, "height": 0,
  "points": [[0,0],[200,0]], "endArrowhead": "arrow",
  "boundElements": [{ "id": "t_a1", "type": "text" }] },
{ "type": "text", "id": "t_a1", "x": 370, "y": 130, "width": 60, "height": 20,
  "text": "connects", "fontSize": 16, "fontFamily": 1, "strokeColor": "#1e1e1e",
  "textAlign": "center", "verticalAlign": "middle",
  "containerId": "a1", "originalText": "connects", "autoResize": true }
```

**Standalone text**（仅 titles 与 annotations——无 container）：

```json
{
  "type": "text",
  "id": "t1",
  "x": 150,
  "y": 138,
  "text": "Hello",
  "fontSize": 20,
  "fontFamily": 1,
  "strokeColor": "#1e1e1e",
  "originalText": "Hello",
  "autoResize": true
}
```

- `x` 是 LEFT edge。center at `cx`：`x = cx - (text.length * fontSize * 0.5) / 2`
- 不要依赖 `textAlign` 或 `width` 定位

**Arrow**：

```json
{
  "type": "arrow",
  "id": "a1",
  "x": 300,
  "y": 150,
  "width": 200,
  "height": 0,
  "points": [
    [0, 0],
    [200, 0]
  ],
  "endArrowhead": "arrow"
}
```

- `points`：element `x`、`y` 的 `[dx, dy]` offsets
- `endArrowhead`：`null` | `"arrow"` | `"bar"` | `"dot"` | `"triangle"`
- `strokeStyle`：`"solid"`（default）| `"dashed"` | `"dotted"`

### Arrow Bindings（把 arrows 连到 shapes）

```json
{
  "type": "arrow",
  "id": "a1",
  "x": 300,
  "y": 150,
  "width": 150,
  "height": 0,
  "points": [
    [0, 0],
    [150, 0]
  ],
  "endArrowhead": "arrow",
  "startBinding": { "elementId": "r1", "fixedPoint": [1, 0.5] },
  "endBinding": { "elementId": "r2", "fixedPoint": [0, 0.5] }
}
```

`fixedPoint` coordinates：`top=[0.5,0]`、`bottom=[0.5,1]`、`left=[0,0.5]`、`right=[1,0.5]`

### Drawing Order（z-order）

- Array order = z-order（first = back，last = front）
- 渐进 emit：background zones → shape → its bound text → its arrows → next shape
- BAD：所有 rectangles，然后所有 texts，然后所有 arrows
- GOOD：bg_zone → shape1 → text_for_shape1 → arrow1 → arrow_label_text → shape2 → text_for_shape2 → ...
- 始终把 bound text element 紧跟其 container shape 之后

### Sizing Guidelines

**Font sizes：**

- body text、labels、descriptions 最小 `fontSize`：**16**
- titles 与 headings 最小 `fontSize`：**20**
- secondary annotations 最小 `fontSize`：**14**（sparingly）
- 永远不要用低于 14 的 `fontSize`

**Element sizes：**

- labeled rectangles/ellipses 最小 shape size：120x60
- elements 间至少留 20-30px gaps
- 偏好 fewer、larger elements 而非 many tiny ones

### Color Palette

完整 color tables 见 `references/colors.md`。Quick reference：

| Use                  | Fill Color   | Hex       |
| -------------------- | ------------ | --------- |
| Primary / Input      | Light Blue   | `#a5d8ff` |
| Success / Output     | Light Green  | `#b2f2bb` |
| Warning / External   | Light Orange | `#ffd8a8` |
| Processing / Special | Light Purple | `#d0bfff` |
| Error / Critical     | Light Red    | `#ffc9c9` |
| Notes / Decisions    | Light Yellow | `#fff3bf` |
| Storage / Data       | Light Teal   | `#c3fae8` |

### Tips

- 在 diagram 中一致使用 color palette
- **Text contrast is CRITICAL**——永远不要在 white backgrounds 上用 light gray。white 上最小 text color：`#757575`
- 不要在 text 中用 emoji——它们不会在 Excalidraw 的 font 中渲染
- dark mode diagrams 见 `references/dark-mode.md`
- 更大 examples 见 `references/examples.md`
