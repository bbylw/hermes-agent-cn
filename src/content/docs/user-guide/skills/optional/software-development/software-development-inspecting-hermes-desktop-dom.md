---
title: "Inspecting Hermes Desktop Dom — 通过 CDP 读取 live Hermes desktop DOM/CSS"
sidebar_label: "Inspecting Hermes Desktop Dom"
description: "Read the live Hermes desktop DOM/CSS over CDP"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Inspecting Hermes Desktop Dom

通过 CDP 读取 live Hermes desktop DOM/CSS。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                          |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/software-development/inspecting-hermes-desktop-dom` 安装                                                                                                                                                                                                    |
| 路径     | `optional-skills/software-development/inspecting-hermes-desktop-dom`                                                                                                                                                                                                                                     |
| 版本     | `1.0.0`                                                                                                                                                                                                                                                                                                  |
| 作者     | Hermes Agent                                                                                                                                                                                                                                                                                             |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                      |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                                                                    |
| 标签     | `desktop`、`electron`、`cdp`、`dom`、`ui-verification`、`self-inspection`                                                                                                                                                                                                                                |
| 相关技能 | [`node-inspect-debugger`](../../optional/software-development/software-development-node-inspect-debugger.md)、[`systematic-debugging`](../../bundled/software-development/software-development-systematic-debugging.md)、[`dogfood`](../../bundled/software-development/software-development-dogfood.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Inspecting the live Hermes desktop DOM

## Overview

当你在开发 `apps/desktop` 且用户在跑同一 app（`hgui` / `pnpm run dev`），你可以读取他们正在看的窗口的 **live rendered DOM**——computed styles、geometry、which CSS rule actually won、console output——而不是从 `.tsx` 推断而错。

Dev-server runs 自动在 `127.0.0.1:9222` 开 Chrome DevTools Protocol 端口。renderer 是 Chromium page，所以 DevTools 能读的，script 也能读。

**这不替代看它。** CDP 回答 _factual_ questions（"computed padding 是什么"、"这个 element 是否 render"、"which selector matches"）。它不能告诉你结果是否看起来好。Colour balance、spacing feel 与 "is this ugly" 仍需用户的眼睛或 screenshot。用 CDP 回答 facts；美学交给用户。

## When to Use

- 验证 UI change 真的在 running app 中生效
- "为什么这个 element 还是 X？" —— 编辑前先找 winning rule
- 定位你即将 change 的 component 的 stable selector
- 检查 design token 在 real node 上的 computed value
- 读取用户提到但无法 copy 出的 renderer console errors

**Don't use for:** perf profiling 或 heap work（`node-inspect-debugger`、`debugging-hermes-desktop`），或 real question 是 "does this look right" 的任何场景。

## The port

任何 dev-server run 在 `127.0.0.1:9222` 打开。仅两种情况关闭（`apps/desktop/electron/dev-cdp.ts`）：

- **packaged builds** —— always，无 environment value override；
- **no `HERMES_DESKTOP_DEV_SERVER`** —— unpackaged `electron .` against `dist/` 是 smoke test packaged app 的方式，所以它 behaves like one。

`HERMES_DESKTOP_CDP_PORT` 移动端口（`=9333`）或禁用（`=off`）。

先检查再做任何事：

```bash
curl -s --max-time 3 http://127.0.0.1:${HERMES_DESKTOP_CDP_PORT:-9222}/json/version
```

Empty → no port。不要 silently 猜另一个 port。

**永远不要 relaunch 用户的 app 来 get port。** 那破坏他们的 session 与 state。改为 launch 你自己的 isolated instance（below）。

## Reading the DOM

`apps/desktop/scripts/eval.mjs` 是 one-liner：

```bash
cd apps/desktop
node scripts/eval.mjs "document.querySelectorAll('[data-slot]').length"
```

multi-step work 用 shared client——它有 target discovery 与 promise-aware eval：

```js
import { CDP, SELECTORS } from "./scripts/perf/lib/cdp.mjs";

const cdp = await CDP.connect({ port: 9222, match: "5174" });
const out = await cdp.eval(`JSON.stringify({
  radius: getComputedStyle(document.documentElement).getPropertyValue('--radius-scalar').trim(),
  composer: !!document.querySelector('[data-slot="composer-rich-input"]')
})`);
cdp.close();
```

`scripts/perf/lib/cdp.mjs` 中的 `SELECTORS` 持有 stable `data-slot` hooks（composer、thread viewport、assistant message、turn pair、profile rail）。偏好它们而非 invent `querySelector`——components move 时它们作为 unit 更新。

## The question this is best at: which rule won?

每次 call site 都 edit 因为 style "isn't applying" 是 classic waste。先读 real node：

```js
const el = document.querySelector('[data-slot="aui_assistant-message-root"] a');
JSON.stringify({
  ownClasses: el.className,
  weight: getComputedStyle(el).fontWeight,
  parents: (() => {
    const out = [];
    let n = el;
    while ((n = n.parentElement) && out.length < 6) out.push(n.className);
    return out;
  })(),
});
```

如果 node 自己不 carry class，value 是 **inherited**——sweeping call sites 不会 fix，需要 ancestor rule。plugin stylesheet（如 `@tailwindcss/typography` 的 `prose a { font-weight: 500 }`）常 beat utility class；override 在 shared class，不在 each usage。

## Your own isolated instance

无 port 或 must not disturb 用户的 window：

```bash
cd apps/desktop
HERMES_HOME=$HOME/.hermes/cache/scratch/cdp-probe-home \
HERMES_DESKTOP_DEV_SERVER=http://127.0.0.1:5174 \
HERMES_DESKTOP_CDP_PORT=9333 \
  pnpm exec electron . --user-data-dir=$HOME/.hermes/cache/scratch/cdp-probe-userdata
```

separate `--user-data-dir` 躲开 Electron 的 single-instance lock，不能与 running `hgui` collide；separate `HERMES_HOME` 保持 away from real sessions。同样原因 pick port other than 9222。在 background 运行并 done 时 kill。

`pnpm run perf:serve` 做相同 with temp `HERMES_HOME` baked in，如果你也想要 perf harness。

## Pitfalls

- **永远不要 kill 用户的 dev server 或 app 来 "free" anything。** mid-serve kill nukes Chromium's socket pool，resulting `ERR_NETWORK_CHANGED` 被 blamed on 你刚 changed 的东西。
- **throwaway `HERMES_HOME` 没有 backend。** app logs `ECONNREFUSED` for `hermes:api` 并可能自行 exit。renderer 仍 mount 且 DOM 可读——promptly read，不要把 self-exited probe 当 broken port。Chromium logs `DevTools listening on ws://127.0.0.1:<port>/…` when it binds；该行是 port opened 的 proof。
- **Poll，don't probe once。** just-launched app 需要一两秒 before port answers。
- **永远不要 dump 整个 DOM。** desktop renders hundreds of nodes，`outerHTML` 会 bury context。把 evaluated expression 中 project down 到 small JSON object。
- **Pass `match` to `CDP.connect`。** 不然你可能 attach 到 pet overlay、quick-entry window 或 devtools target 而非 main window。
- **`cdp.eval` 返回 value；raw `Runtime.evaluate` double-nests it**（`.result.result.value`）。用 wrapper。
- **`import.meta.env.DEV` 在此 repo `vite dev` 下是 `true`。** `apps/desktop/scripts/profile-typing-lag.md` 中 claiming otherwise 的 note 是 stale。
