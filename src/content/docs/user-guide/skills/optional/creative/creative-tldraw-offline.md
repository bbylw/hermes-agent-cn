---
title: "Tldraw Offline — 用 agent 驱动和脚本化 tldraw 离线画布"
sidebar_label: "Tldraw Offline"
description: "用 agent 驱动和脚本化 tldraw 离线画布"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Tldraw Offline

用 agent 驱动和脚本化 tldraw 离线画布。

## Skill metadata

|           |                                                                                  |
| --------- | -------------------------------------------------------------------------------- |
| Source    | Optional — install with `hermes skills install official/creative/tldraw-offline` |
| Path      | `optional-skills/creative/tldraw-offline`                                        |
| Version   | `1.0.0`                                                                          |
| Author    | Teknium + Hermes Agent                                                           |
| License   | MIT                                                                              |
| Platforms | linux, macos, windows                                                            |
| Tags      | `tldraw`, `canvas`, `whiteboard`, `document-script`, `diagramming`               |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# tldraw offline Skill

与 tldraw 离线桌面应用（offline.tldraw.com）工作：读取打开的画布、做编辑，并写出 **document scripts** —— 嵌入在 `.tldraw` 文件中的 JavaScript，在加载时运行，给文件持久行为。应用运行一个 **本地 HTTP API**（默认 `localhost:7236`），编码 agent 用终端里的普通 `curl` 驱动它 —— 这正是应用自己的主页 demo（Codex 实时编辑画布）工作方式。agent **不** 使用 computer-use / GUI 点击，也 **不** 直接手编 `.tldraw` 文件。工作时保持 tldraw 离线打开。

## When to Use

- 用户已打开 tldraw 离线并要求你构建或修改画布（图、线框、布局）。
- 你想通过嵌入的 document script 为绘图添加持久行为（反应式形状、交互按钮、动画、连接逻辑）。

不要手放形状来模仿绘图 —— 写生成它们的代码。Agent 远比在画布上画更擅长脚本化画布。

## Prerequisites

- **tldraw 离线已安装并运行**，有打开的文档。发布：https://github.com/tldraw/tldraw-offline/releases/latest（macOS DMG、Windows x64/Arm64、Linux `x86_64`/`arm64` AppImage 或 amd64/arm64 `.deb`）。
- **应用中安装 Agent skills**：`Develop → Install Agent Skills`。应用把它自己的 tldraw skill 写入 `~/.codex/skills/`、`~/.claude/skills/`、`~/.cursor/skills/` 和 `~/.gemini/skills/` —— 教那个 agent 下面的 `curl` 配方。（此 Hermes skill 为 Hermes 镜像该指导。）
- **本地控制 API。** 启动时应用把 `server.json` 写入其配置目录（Linux `~/.config/tldraw/`、macOS `~/Library/Application Support/tldraw/`、Windows `%APPDATA%\tldraw\`），带 `port`（默认 `7236`）、bearer `token`、`pid` 和 `startedAt`。除 `GET /` 外每个请求需要 `Authorization: Bearer <token>`。干净退出移除 `server.json`；如果它存在但端口不回答，应用未干净退出 —— 视为未运行。
- **每次 shell 调用都重新读取 port + token。** 每个终端调用是新 shell，因此 `export`ed token 不持久 —— "export 一次并重用" 发送空 token 并 401。每次调用顶部内联读取两者：`PORT=$(jq -r .port <server.json>); TOKEN=$(jq -r .token <server.json>)`。
- 本地编辑不需要账户或网络。

## How to Run

两个不同工作流。按变更是否必须在 reload 后存活选择。

**A. 一次性画布编辑 (`/exec`)** —— 布局、生成形状、清理。这是 live edit，不是保存的脚本：

```bash
BASE=http://localhost:7236
TOKEN=$(python -c "import json;print(json.load(open('$HOME/.config/tldraw/server.json'))['token'])")
# 找到聚焦的文档 id
DOC=$(curl -s "$BASE/api/search" -X POST -H 'content-type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"code":"return (await api.getFocusedDoc()).id"}' | python -c "import sys,json;print(json.load(sys.stdin)['result'])")
# 用 live 的 `editor` + `helpers` 在 scope 中运行代码
curl -s "$BASE/api/doc/$DOC/exec" -X POST -H 'content-type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"code":"const {createShapeId,toRichText}=await import(\"tldraw\"); editor.createShape({id:createShapeId(),type:\"geo\",x:0,y:0,props:{geo:\"rectangle\",w:200,h:100,color:\"blue\",fill:\"solid\",richText:toRichText(\"hello\")}}); return editor.getCurrentPageShapes().length"}'
```

**B. 持久行为 (`script/main.js`)** —— 必须在 reload 后存活的反应式/交互逻辑。在磁盘编辑文件；应用的 watcher 应用它：

```bash
# 获取文档的 live script 文件路径
curl -s "$BASE/api/doc/$DOC/script-workspace" -X POST \
  -H "Authorization: Bearer $TOKEN"          # -> result.mainJsPath, result.isDefaultScript
# 用 read_file / patch / write_file 编辑 result.mainJsPath（见 scripts/main.js）
# 然后确认 watcher 应用了它：
curl -s "$BASE/api/doc/$DOC/script-status" -H "Authorization: Bearer $TOKEN"
```

随时可用的 document script 是 `scripts/main.js`。

## Quick Reference

document-script 契约（对照应用捆绑的 `script-context.d.ts` 验证）：

```js
import { createShapeId, toRichText } from "tldraw"; // primitives: import，而非 globals

export default function ({ editor, helpers, signal }) {
  editor.run(() => {
    // batch = one undo step
    helpers.createShapeIfMissing({
      // idempotent furniture
      id: createShapeId("node-1"),
      type: "geo",
      x: 0,
      y: 0,
      props: { geo: "rectangle", w: 200, h: 100, richText: toRichText("hi") },
    });
  });

  const stop = editor.store.listen(() => {
    /* react */
  }); // 在 commit 之后触发 tick
  signal.addEventListener("abort", () => stop()); // rerun/close 时 REQUIRED 清理
}
```

- `ctx.editor` — live `Editor`（`createShape`、`updateShape`、`deleteShapes`、`getCurrentPageShapes`、`getShape`、`getBindingsFromShape`、`zoomToFit`、`on('tick'|'event', fn)`、`run(fn, { history: 'ignore' })`）。
- `ctx.helpers` — `createShapeIfMissing`、`createShapesIfMissing`、`createArrowBetweenShapes(from, to, { arrowheadEnd })`、`translateShapes`、`onShapeTranslate(id, fn, { signal })`、`richTextToPlainText`、`boxShapes`、`getLints`。
- `ctx.signal` — `AbortSignal`；把每个 listener/interval teardown 附加到它。
- `config.js`（单独文件）注册自定义 shape/tool/component utils 并在 mount 前运行；`main.js` 针对已 mount 的 editor 运行并在 save 时 rerun。

## Interactive UI (clickable buttons that drive state)

绘制的形状可以表现得像真实应用 —— 静态白板做不到的事。完整示例：`scripts/counter.js`（数字显示 + MINUS/RESET/PLUS 按钮）。

验证边界 —— 在声称交互工作或不工作前读这个。应用的 **自己的** agent playbook 说用 `/exec`（`editor.dispatch` 一个 pointer 事件，await 一个 tick，读取形状状态）做 "一次模拟点击和一次状态读取" 来验证可点击 UI —— **不是** 通过驱动真实鼠标。按该标准 counter 已验证：dispatched clicks 把它 stepping `0 → 1 → 2 → 1 → 0`。两个值得注意的 caveat：

- **脚本只在应用的 file-watcher 应用它后运行。** 在 Linux 上 watcher 使用 inotify；host 的 `fs.inotify.max_user_instances` 耗尽时日志 `inotify_add_watch ... No space left on device`，`script-status` 显示 `state: "not-watching"` / `hasEntry: false`，脚本从不执行。这是 host 限制，不是脚本 bug —— 正常桌面不受影响。
- **用 computer-use 驱动画布需要 FOREGROUND delivery，不是 background。** cua-driver 的默认 `background` delivery 对 Electron 的 occluded renderer 返回 `background_unavailable` —— 但这只是第一阶梯，不是墙。cua-driver 返回 `escalation: "foreground"` 提示；设置 `delivery_mode: "foreground"`（配合 `bring_to_front`），其 X11 XTest 路径（`x11_xtest_fg`）点击落地 —— 这会关闭 "Run Script" 同意对话框并点击画布。Cua 团队在此确切 v1.11.0 AppImage（Linux/X11）上验证。**不要** 在 background 模式下得出 "Electron rejects synthetic clicks" 并放弃 —— 爬到 foreground。（真正的 product 路径仍是 `/exec`，不是点击；此 note 仅用于 computer-use 驱动的测试。）

模式：

```js
export default function ({ editor, helpers, signal }) {
  // 1. idempotently build buttons; tag each with meta so handler finds them.
  //    Give buttons a visible label AND a meta.action.
  // 2. Hit-test pointer_down in PAGE coordinates against the button bounds:
  const inside = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  function onEvent(info) {
    if (!info || info.name !== "pointer_down") return;
    let p = null;
    try {
      if (info.point && editor.screenToPage) p = editor.screenToPage(info.point);
    } catch {}
    p = p ?? editor.inputs?.currentPagePoint;
    if (!p) return;
    const hit = editor
      .getCurrentPageShapes()
      .find(
        (s) => s.meta?.ui === "button" && inside({ x: s.x, y: s.y, w: s.props.w, h: s.props.h }, p),
      );
    if (hit) runAction(hit.meta.action); // mutate state; store it in a shape's meta
  }
  editor.on("event", onEvent);
  signal.addEventListener("abort", () => editor.off("event", onEvent)); // REQUIRED
}
```

- 通过 `meta`（或通过 `helpers.richTextToPlainText` 的可见标签）找按钮，而不是硬编码坐标。
- **一个脚本同时拥有 build 和 read。** 如果形状由一个代码路径创建（带 `meta.action: 'inc'`）而 handler 读取另一个约定（`meta.action === 'PLUS'`），点击静默什么都不做。随处理它们的同一脚本一起 ship 按钮，或 ship 空画布以便脚本 fresh build —— 永远不要把不匹配的形状 pre-bake 进文件的 db。
- 把 app state 保存在形状的 `meta`（例如 `meta.count`）并渲染为该形状的 `richText` 标签，以便它在 save 后存活并可读用于验证。
- **在 `signal` abort 时 detach listener。** 跳过这个不是 cosmetic：下次 save 时旧的 `onEvent` 与新的并存，因此每个点击触发两次，计数器按 2 跳而不是 1。
- 连续运动用 `editor.on('tick', fn)`；移动 anchor 与附着 pieces 用 `helpers.onShapeTranslate(id, fn, { signal })`。

### Shipping a self-running scripted `.tldraw`

`.tldraw` 是 `metadata.json` + `session.json` + `db.sqlite` + `assets/` + `script/`（只有这些条目可 pack）的 zip。为了让脚本无需 "This document contains a script → Run Script" 同意对话框就自动运行：

- `metadata.json` 必须携带 `script` manifest：`{ "sha256": "<digest>" }`，digest 是对每个排序的 `script/` 路径计算的 `sha256`，格式为 `` `${path}\0${sha256hex(bytes)}\n` ``。不匹配被拒绝为 tampered。
- 通过把 digest 加入 `~/.tldraw/script-trust.json`（`{ "trusted": ["<digest>"] }`，或 `$TLDRAW_SCRIPT_TRUST`）预信任它。当 `isScriptTrusted(digest)` 为 true 时，应用跳过 consent。

## Procedure

1. 从 `server.json` 读取当前 token/port。用 `api.getFocusedDoc()`（或 `api.getDocs()`）找到目标 doc；打开多个时显式命名它。
2. 对布局/生成，使用 `/exec`。对持久行为，通过 `/script-workspace` 编辑 `script/main.js`。
3. 让脚本幂等：用 `helpers.createShapeIfMissing` 和稳定的 `createShapeId('name')` ids 创建持久形状。脚本每次 load rerun。
4. 保持脚本拥有的写入离开用户的 undo stack：`editor.run(fn, { history: 'ignore' })`（或 `helpers.translateShapes`，它已经这样做）。
5. 对反应式，`editor.store.listen(cb)` 并在 `signal` abort 时 teardown。对交互，`editor.on('event', h)`（在 page coords hit-test `pointer_down`）；对动画，`editor.on('tick', h)`。
6. 对单个移动 anchor + 附着 internals，优先 `helpers.onShapeTranslate(anchorId, fn, { signal })` 而非 broad store listener —— broad listener 可以把你的写入变成反馈循环。

## Shape props (validated against tldraw SDK v5 schema)

`editor.createShape` / `createShapeIfMissing` 接受 partial props（shape utils 填默认）。当为文件快照构建 **raw records** 时，下面每个 prop 都是必需的（运行 `scripts/validate_shapes.mjs`）：

| Shape   | Required props                                                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `note`  | `richText`, `color`, `labelColor`, `size`, `font`, `align`, `verticalAlign`, `growY`, `fontSizeAdjustment`, `url`, `scale`, `textLastEditedBy` |
| `text`  | `richText`, `color`, `size`, `font`, `textAlign`, `w`, `scale`, `autoSize`                                                                     |
| `frame` | `w`, `h`, `name`, `color`                                                                                                                      |
| `geo`   | `geo`, `w`, `h`, `color`, `fill`, `richText` (+ dash/size/etc. defaulted)                                                                      |

`richText` 必须是 `toRichText('...')` —— 裸字符串被拒绝。`color` enum：`black grey light-violet violet blue light-blue yellow orange green light-green light-red red white`。`font` enum：`draw sans serif mono`。

## Pitfalls

- **`store.listen` 在 commit 之后的 tick 触发，不是同步。** 如果你写入形状并立即读取状态期望 listener 已运行，它没有。Live 验证：turn 内读显示 0 fires；一个 `setTimeout` tick 后显示 1。同样原因应用 notes `editor.dispatch` 是 async —— 验证前 await 一个 tick。
- **`ctx`，不是 globals。** 入口是 `export default function ({ editor, helpers, signal })`。document script 中没有裸 `editor` global。`createShapeId` / `toRichText` / `Vec` 来自 `import ... from 'tldraw'`。
- **`richText`，不是 `text`。** 文本/note/geo 标签使用 `richText: toRichText(s)`。
- **Raw records 需要每个 prop；`createShape` 不需要。** 应用内只传你关心的 props；手建 `.tldraw` 快照需要完整集合（表）。
- **脚本每次 load rerun —— 要幂等。** 用 `createShapeIfMissing` 和稳定的 ids，或你重复内容并 clobber 用户编辑。
- **在 `signal` 上清理。** 每个 `store.listen` / `editor.on` / `setInterval` 的 `signal.addEventListener('abort', () => stop())`；signal 在 rerun 前和 close 时触发。
- **保持脚本写入离开 undo：** `editor.run(fn, { history: 'ignore' })`。
- **`editor.on('tick')` 在窗口隐藏时暂停**（它是 RAF 循环）；`setInterval` 继续触发但 Electron 在后台把它节流到 ~1/s。
- **API 需要 bearer token** 来自 `server.json`；端口可能非默认（`server.listen(0)` 选一个）—— 总是读文件，不要硬编码 `7236`。
- **只 `tldraw` / `react` / `react-dom` import** —— 不是 Node 项目。

## Verification

- **Shape schema（离线，无 app）：** `node scripts/validate_shapes.mjs` —— 构建真实 tldraw schema 并验证 note/text/frame。通过打印 `3/3`。
- **Live 画布编辑：** `/exec` 后，用 `/api/search` → `api.getShapes(docId)`（返回 `{ page, viewport, shapes }`）和 `api.getBindings(docId)`（数组）读回。确认预期 shapes/bindings 存在。抓取 `api.getScreenshot(docId)`（返回 `{ filePath, ... }`）并用 `vision_analyze` 检查 PNG/JPEG。
- **持久脚本已应用：** `GET /api/doc/:id/script-status`。成功是 `state: "applied"`（`currentDiskDigest === lastAppliedDigest === manifestSha256`，`pendingApply === false`，`lastApplyError === null`）。如果短重试后仍 `\"pending\"`，报告而非声称成功；`\"error\"` 意味 apply 失败 —— 读 `errorLogPath`。
