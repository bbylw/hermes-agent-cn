---
title: "Pretext — Build creative browser demos with DOM-free text layout"
sidebar_label: "Pretext"
description: "Build creative browser demos with DOM-free text layout"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Pretext

Build creative browser demos with DOM-free text layout.

## Skill metadata

|                |                                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source         | Optional — install with `hermes skills install official/creative/pretext`                                                                                                                                                                                                 |
| Path           | `optional-skills/creative/pretext`                                                                                                                                                                                                                                        |
| Version        | `1.0.0`                                                                                                                                                                                                                                                                   |
| Author         | Hermes Agent                                                                                                                                                                                                                                                              |
| License        | MIT                                                                                                                                                                                                                                                                       |
| Platforms      | linux, macos, windows                                                                                                                                                                                                                                                     |
| Tags           | `creative-coding`, `typography`, `pretext`, `ascii-art`, `canvas`, `generative`, `text-layout`, `kinetic-typography`                                                                                                                                                      |
| Related skills | [`p5js`](../../bundled/creative/creative-p5js.md), [`claude-design`](../../bundled/creative/creative-claude-design.md), [`excalidraw`](../../optional/creative/creative-excalidraw.md), [`architecture-diagram`](../../bundled/creative/creative-architecture-diagram.md) |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Pretext Creative Demos

## Overview

[`@chenglou/pretext`](https://github.com/chenglou/pretext) 是 Cheng Lou（React core、ReasonML、Midjourney）开发的 15KB 零依赖 TypeScript 库，用于 **DOM-free 多行文本测量与 layout**。它做一件事：给定 `(text, font, width)`，返回 line breaks、每行宽度、每 grapheme 位置和总高度 —— 全部通过 canvas 测量完成，没有 reflow。

这听起来像 plumbing。但它不是。因为它快速且几何化，它是 **creative primitive**：你可以让段落围绕移动 sprite 以 60fps reflow，构建 playfield / 障碍物 / 砖块由真实单词组成的 games，让 ASCII logo 通过 prose 驱动，把 text shatter 成 particles 并拥有 exact per-grapheme 起始位置，或打包 shrink-wrapped multiline UI 而没有任何 `getBoundingClientRect` thrash。

这个 skill 的存在是为了让 Hermes 可以用它制作 **cool demos** —— 那种人们会发到 X 上的类型。参见 `pretext.cool` 和 `chenglou.me/pretext` 获取 community demo corpus。

## When to Use

当用户要求：

- "pretext demo" / "cool pretext thing" / "text-as-X"
- 文本围绕移动 shape 流动（hero sections、editorial layouts、animated long-form pages）
- 使用 **real words or prose** 的 ASCII-art effects，不是 monospace rasters
- playfield / obstacles / bricks 由 text 构成的 games（letters 组成的 Tetris、prose 组成的 Breakout）
- 带 per-glyph physics 的 kinetic typography（shatter、scatter、flock、flow）
- typographic generative art，尤其是 non-Latin scripts 或 mixed scripts
- multiline "shrink-wrap" UI（仍然能容纳 text 的最小 container width）
- 任何需要在渲染前就知道 line breaks 的东西

不要用于：

- CSS 已经解决 layout 的 static SVG/HTML 页面 —— 直接用 CSS
- rich text editors、通用 inline formatting engines（pretext 故意很窄）
- image → text（使用 `ascii-art` / `ascii-video` skills）
- 没有 text role 的纯 canvas generative art —— 使用 `p5js`

## Creative Standard

这是在 browser 中渲染的 visual art。Pretext 返回 numbers；**你** 来 draw the thing。

- **不要 ship "hello world" demo。** `hello-orb-flow.html` template 是 _starting point_。每个 delivered demo 必须添加 intentional color、motion、composition，以及一个用户没要求但会欣赏的 visual detail。
- **Dark backgrounds, warm cores, considered palette。** Classic amber-on-black (CRT / terminal) works，但 cold-white-on-charcoal (editorial) 和 desaturated pastels (risograph) 也可以。选一个并 commit。
- **Proportional fonts are the point。** Pretext 的 whole vibe 是 "not monospaced" —— lean into it。使用 Iowan Old Style、Inter、JetBrains Mono、Helvetica Neue 或 variable font。永远不要 default sans。
- **Real source/text，not lorem ipsum。** corpus 应该 meaning something。Short manifestos、poetry、real source code、found text、library 自己的 README —— 绝不是 `lorem ipsum`。
- **First-paint excellence。** 没有 loading states，没有 blank frames。demo 打开的 instant 就必须看起来 shippable。

## Stack

每个 demo 一个 self-contained HTML file。没有 build step。

| Layer        | Tool                                 | Purpose                                              |
| ------------ | ------------------------------------ | ---------------------------------------------------- |
| Core         | `@chenglou/pretext` via `esm.sh` CDN | Text measurement + line layout                       |
| Render       | HTML5 Canvas 2D                      | Glyph rendering、per-frame composition               |
| Segmentation | `Intl.Segmenter` (built-in)          | Grapheme splitting for emoji / CJK / combining marks |
| Interaction  | Raw DOM events                       | Mouse / touch / wheel — no framework                 |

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

Pin the version。writing 时是 `@0.0.6` —— 如果 demo behavior off，check [npm](https://www.npmjs.com/package/@chenglou/pretext) for latest。

## The Two Use Cases

几乎 everything reduces to one of these two shapes。Learn both。

### Use-case 1 — measure, then render with CSS/DOM

```js
const prepared = prepare(text, "16px Inter");
const { height, lineCount } = layout(prepared, 320, 20);
```

你仍然让 browser draw text。Pretext 只告诉你 box 在给定 width 下有多 tall，**without** DOM read。用于：

- Virtualized lists where rows contain wrapping text
- Masonry with precise card heights
- "Does this label fit?" dev-time checks
- Preventing layout shift when remote text loads

**Keep `font` and `letterSpacing` exactly in sync with your CSS。** canvas `ctx.font` format（如 `"16px Inter"`、`"500 17px 'JetBrains Mono'"`）必须 match rendered CSS，否则 measurements drift。

### Use-case 2 — measure _and_ render yourself

```js
const prepared = prepareWithSegments(text, FONT);
const { lines } = layoutWithLines(prepared, 320, 26);
for (let i = 0; i < lines.length; i++) {
  ctx.fillText(lines[i].text, 0, i * 26);
}
```

这是 creative work lives 的地方。You own drawing，所以你可以：

- Render to canvas、SVG、WebGL 或任何 coordinate system
- Substitute per-glyph transforms（rotation、jitter、scale、opacity）
- Use line metadata（width、grapheme positions）as geometry

For **variable-width-per-line** flow（text around a shape、text in a donut band、text in a non-rectangular column）：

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

这是整个 library 中最重要的 pattern。它 unlocks "text flowing around a dragged sprite" —— the demo that went viral on X。

### Helpers worth knowing

- `measureLineStats(prepared, maxWidth)` → `{ lineCount, maxLineWidth }` — widest line，即 multiline shrink-wrap width。
- `walkLineRanges(prepared, maxWidth, callback)` — iterate lines without allocating strings。用于 stats/physics over graphemes when you don't need characters。
- `@chenglou/pretext/rich-inline` — same system but for paragraphs mixing fonts / chips / mentions。Import from subpath。

## Demo Recipe Patterns

community corpus（see `references/patterns.md`）clusters into a handful of strong patterns。Pick one and riff — don't invent a new category unless asked。

| Pattern                       | Key API                                                 | Example idea                                                                                                 |
| ----------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Reflow around obstacle**    | `layoutNextLineRange` + per-row width function          | Editorial paragraph that parts around a dragged cursor sprite                                                |
| **Text-as-geometry game**     | `layoutWithLines` + per-line collision rects            | Breakout where each brick is a measured word                                                                 |
| **Shatter / particles**       | `walkLineRanges` → per-grapheme (x,y) → physics         | Sentence that explodes into letters on click                                                                 |
| **ASCII obstacle typography** | `layoutNextLineRange` + measured per-row obstacle spans | Bitmap ASCII logo, shape morphs, and draggable wire objects that make text open around their actual geometry |
| **Editorial multi-column**    | `layoutNextLineRange` per column + shared cursor        | Animated magazine spread with pull quotes                                                                    |
| **Kinetic type**              | `layoutWithLines` + per-line transform over time        | Star Wars crawl, wave, bounce, glitch                                                                        |
| **Multiline shrink-wrap**     | `measureLineStats`                                      | Quote card that auto-sizes to its tightest container                                                         |

See `templates/donut-orbit.html` and `templates/hello-orb-flow.html` for working single-file starters。

## Workflow

1. **Pick a pattern** from table above based on user's brief。
2. **Start from a template**:
   - `templates/hello-orb-flow.html` — text reflowing around a moving orb（reflow-around-obstacle pattern）
   - `templates/donut-orbit.html` — advanced example: measured ASCII logo obstacles, draggable wire sphere/cube, morphing shape fields, selectable DOM text, and dev-only controls
   - `write_file` to a new `.html` in `~/.hermes/cache/scratch/` or user's workspace。
3. **Swap the corpus** for something intentional to the brief。Real prose, 10-100 sentences, no lorem。
4. **Tune the aesthetic** — font、palette、composition、interaction。This is the work; don't skip it。
5. **Verify locally**:
   ```sh
   cd <dir-with-html> && python -m http.server --bind 127.0.0.1 8765
   # then open http://127.0.0.1:8765/<file>.html
   ```
6. **Check the console** — pretext will throw if `prepareWithSegments` is called with a bad font string; `Intl.Segmenter` is available in every modern browser。
7. **Show the user the file path**, not just the code — they want to open it。

## Performance Notes

- `prepare()` / `prepareWithSegments()` is the expensive call。Do it **once** per text+font pair。Cache the handle。
- On resize, only rerun `layout()` / `layoutWithLines()` — never re-prepare。
- For per-frame animations where text doesn't change but geometry does, `layoutNextLineRange` in a tight loop is cheap enough to do every frame at 60fps for normal-length paragraphs。
- When rendering ASCII masks per frame, keep a cell buffer (`Uint8Array`/typed arrays), derive measured per-row obstacle spans from the cells or projected geometry, merge spans, then feed those spans into `layoutNextLineRange` before drawing text。
- Keep visual animation and layout animation coupled。If a sphere morphs into a cube, tween both the rendered cell buffer and the obstacle spans with the same value; otherwise the demo looks painted-on instead of physically reflowed。
- For fades, prefer layer opacity over changing glyph intensity or obstacle scale。Put transient ASCII sprites on their own canvas and fade the canvas with CSS/GSAP opacity so geometry does not appear to shrink。
- Canvas `ctx.font` setting is surprisingly slow; set it **once** per frame if font doesn't vary, not per `fillText` call。

## Common Pitfalls

1. **Drifting CSS/canvas font strings。** `ctx.font = "16px Inter"` measured，but CSS says `font-family: Inter, sans-serif; font-size: 16px`。Fine _if_ Inter loads。If Inter 404s，CSS falls back to sans-serif and measurements drift by 5-20%。Always `preload` the font or use a web-safe family。

2. **Re-preparing inside the animation loop。** Only `layout*` is cheap。Re-calling `prepare` every frame will tank perf。Keep the prepared handle in module scope。

3. **Forgetting `Intl.Segmenter` for grapheme splits。** Emoji、combining marks、CJK — `"é".split("")` gives you two chars。Use `new Intl.Segmenter(undefined, { granularity: "grapheme" })` when sampling individual visible glyphs。

4. **`break: 'never'` chips without `extraWidth`。** In `rich-inline`，if you use `break: 'never'` for an atomic chip/mention，you must also supply `extraWidth` for the pill padding — otherwise chip chrome overflows the container。

5. **Using `@chenglou/pretext` from `unpkg` with TypeScript-only entry。** Use `esm.sh` — it compiles the TS exports to browser-ready ESM automatically。`unpkg` will 404 or serve raw TS。

6. **Monospace fallbacks silently erasing the whole point。** Users seeing monospace-looking output often have a CSS `font-family` that fell through to `monospace`。Verify the actual rendered font via DevTools。

7. **Skipping rows vs adjusting width** when flowing around a shape。If the corridor on this row is too narrow to fit a line，_skip the row_（`y += lineHeight; continue;`）rather than passing a tiny maxWidth to `layoutNextLineRange` — pretext will return one-grapheme lines that look broken。

8. **Shipping a cold demo。** The default first-paint looks tutorial-grade。Add: vignette、subtle scanline、idle auto-motion、one carefully chosen interactive response (drag、hover、scroll、click)。Without these，"cool pretext demo" lands as "intern repro of the README。"

## Verification Checklist

- [ ] Demo is a single self-contained `.html` file — opens by double-click or `python -m http.server --bind 127.0.0.1`
- [ ] `@chenglou/pretext` imported via `esm.sh` with pinned version
- [ ] Corpus is real prose, not lorem ipsum, and matches the demo's concept
- [ ] Font string passed to `prepare` matches the CSS font exactly
- [ ] `prepare()` / `prepareWithSegments()` called once, not per frame
- [ ] Dark background + considered palette — not the default white canvas
- [ ] At least one interactive response (drag / hover / scroll / click) or idle auto-motion
- [ ] Tested locally with `python -m http.server --bind 127.0.0.1` and confirmed no console errors
- [ ] 60fps on a mid-tier laptop (or graceful degradation documented)
- [ ] One "extra mile" detail the user didn't ask for

## Reference: Community Demos

Clone these for inspiration / patterns (all MIT-ish, linked from [pretext.cool](https://www.pretext.cool/)):

- **Pretext Breaker** — breakout with word-bricks — `github.com/rinesh/pretext-breaker`
- **Tetris × Pretext** — `github.com/shinichimochizuki/tetris-pretext`
- **Dragon animation** — `github.com/qtakmalay/PreTextExperiments`
- **Somnai editorial engine** — `github.com/somnai-dreams/pretext-demos`
- **Bad Apple!! ASCII** — `github.com/frmlinn/bad-apple-pretext`
- **Drag-sprite reflow** — `github.com/dokobot/pretext-demo`
- **Alarmy editorial clock** — `github.com/SmisLee/alarmy-pretext-demo`

Official playground: [chenglou.me/pretext](https://chenglou.me/pretext/) — accordion, bubbles, dynamic-layout, editorial-engine, justification-comparison, masonry, markdown-chat, rich-note.
