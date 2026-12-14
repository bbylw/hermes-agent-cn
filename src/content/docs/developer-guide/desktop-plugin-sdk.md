---
sidebar_label: "桌面插件 SDK"
title: "桌面插件 SDK (@hermes/plugin-sdk)"
description: "通过单次导入且无需构建步骤，扩展原生 Hermes Desktop 应用——包括面板、页面、侧边栏导航、状态栏、命令面板指令、快捷键、主题以及限定作用域的后端命名空间。"
---

# 桌面插件 SDK

原生的 [Hermes Desktop](../user-guide/desktop.md) 应用采用贡献点驱动架构：窗口中的每一个界面元素——面板、路由、侧边栏导航、状态栏项、命令面板条目、快捷键、主题——都注册到同一个中心注册表中。核心功能也是以与插件完全相同的方式注册其界面的，因此插件机制是应用真正的一等公民，而非事后附加的功能。

**桌面插件**是一个默认导出 `HermesPlugin` 的单个 ESM 文件。它只需导入一个模块——`@hermes/plugin-sdk`——即可获得全部能力：应用的实时状态、Gateway JSON-RPC 通道、限定作用域的 REST/socket 后端命名空间、React Query，以及应用自身的 UI 套件，从而让插件界面默认就具有原生外观。无需克隆仓库，无需运行 `pnpm run build`，也无需修改应用源码。只需将文件放入 `$HERMES_HOME/desktop-plugins/<id>/plugin.js`，应用便会在数秒内加载它，并在每次保存时热重载。

:::warning[这不是 Web 仪表板插件 SDK]
“插件（Plugin）”在 Hermes 中指代几种互不相关的机制。本页介绍的是**原生桌面应用**（`hermes desktop`）的 SDK——即 `@hermes/plugin-sdk` 模块和 `$HERMES_HOME/desktop-plugins/`。**Web 仪表板**（`hermes dashboard`）拥有另一套互不相关的插件系统，基于 `window.__HERMES_PLUGIN_SDK__` 和 `manifest.json`，详见[扩展仪表板](../user-guide/features/extending-the-dashboard.md)。Python CLI/Gateway 插件则详见[构建 Hermes 插件](./plugins/index.md)。这三者之间不共享代码、API 或分发方式。桌面版与仪表板 SDK 之间唯一共享的只有后端的 `plugin_api.py` 命名空间（`/api/plugins/<id>`）。
:::

## 心智模型

该 SDK 遵循 VS Code 模块模型。插件作者只需导入一个模块，且永远不会直接接触应用内部实现（内部模块通过 lint 规则被隔离在内置插件之外，在磁盘插件中也会解析失败）。能力按层级提供：

- **`host.state.*`** —— 对应用实时状态（nanostore atoms）的只读视图：当前会话、按会话区分的轮次繁忙状态（turn-busy）、工作目录（cwd）、Gateway WebSocket 状态、模型、Agent、视口。其中 `gateway` 指的是 WebSocket 连接状态，而非轮次繁忙状态。
- **`host.*` 操作** —— 经过筛选的安全操作接口：提示消息（toast）、页面导航、跟踪日志、重启 Gateway、订阅 Gateway 事件流。
- **`ctx.preview`** —— 在当前聚焦会话的预览浏览器页面中运行 JavaScript。默认关闭：插件需声明 `capabilities: ['preview.executeJavaScript']`，且用户需按页面来源（origin）授予权限（[预览页面脚本](#preview-page-scripts)）。
- **`host.request`** —— Gateway JSON-RPC 通道：会话、配置、技能、定时任务（cron）——应用本身调用的一切接口皆可通过此通道访问。
- **`captureGatewayFileDownload()`** —— 在发起 REST 读取操作前立即捕获一个 Gateway 文件保存动作，并将其与返回的数据一同保留。该动作 `(storedPath, suggestedName) => Promise<void>` 会保留此次读取的连接/Agent 作用域，即使用户在点击保存前切换了宿主连接也不受影响。仅在用户明确执行下载手势时调用它，并使用后端持久化的文件路径，切勿使用猜测的工作区路径。Electron 会处理带身份验证的流式传输、原生保存对话框以及旧版 Gateway 的回退逻辑；插件永远不会获取凭据，也不会使用 `file://` 打开远程路径。宿主会显示与 Files 面板相同的 "Saved" / "Download failed" 提示消息，并在取消时保持静默；该 Promise 会在保存完成时落定，且永远不会 reject。
- **`ctx.rest` / `ctx.socket`** —— 当你附带提供 `plugin_api.py` 时，供插件使用的专属后端命名空间（`/api/plugins/<id>`）。
- **`ui.*`** —— 设计语言：应用真实的组件、主题变量、图标和格式化工具，使你的插件界面与原生应用在像素级上保持一致。

## 两种分发模式

| 模式 | 位置 | 适用对象 | 构建步骤 |
| --- | --- | --- | --- |
| **磁盘插件**（推荐） | `$HERMES_HOME/desktop-plugins/<id>/plugin.js` | 用户、Agent | 无 —— 纯 ESM，未经编译直接加载 |
| **统一包** | `$HERMES_HOME/plugins/<id>/desktop/plugin.js` | 同时附带 Agent 端代码的插件 | 无 —— 与磁盘插件相同的加载管线 |
| **内置插件** | `apps/desktop/src/plugins/<id>/plugin.tsx` | 仓库内代码，随应用一同发布 | 应用自身的 Vite 构建 |

这三种模式都遵循相同的 `HermesPlugin` 契约，都会显示在 **Capabilities → Plugins** 中，并支持实时启用/禁用。统一包本质上只是磁盘入口扫描你 Agent 插件文件夹内部的结果——详见[一个包，两套 SDK](#one-package-both-sdks)。本页的所有内容均面向磁盘入口编写（即你和 Agent 编写插件时使用的方式）；[内置插件](#bundled-plugins)一节说明了两者之间的两处差异。Radio 作为一个仅使用 SDK 的内置插件随应用发布，默认处于关闭状态。在 **Capabilities → Plugins** 中启用它，即可获得免费直播音频流、电台搜索以及带音频响应波形的状态栏播放控制。它复用现有的插件开关，禁用时不会贡献任何界面元素。参考示例位于配套仓库 [`hermes-example-plugins`](https://github.com/NousResearch/hermes-example-plugins) 中。
## 两套界面壳层——经典版与新版界面 [#two-shells]

应用会渲染两套界面壳层之一。默认使用**新版界面（redesign）**；通过 **Settings → Appearance → Redesigned interface**（设置 → 外观 → 重新设计的界面）可将窗口切换回**经典版（classic）**，其呈现方式与改版前完全一致。两套壳层还各自提供**简洁（Simple）**和**高级（Advanced）**界面模式。插件无需针对这些模式编写任何分支逻辑：下文列出的每个扩展区域都会在两套壳层中渲染，具体渲染到哪里由核心层决定。发生变化的只是它们最终落脚的位置：

| 区域 | 经典版 | 新版界面 |
| --- | --- | --- |
| `panes` | 面板树：面板会堆叠到其 `placement` 角色对应的区域（左侧位于 Sessions 旁、右侧位于右栏、底部位于对话下方），或停靠在 `dock` 指定的位置。 | 沿用相同的面板树与定位规则。 |
| 带有 `collapsible: true` 的 `panes` | 窗口宽度低于 640px 时离开网格布局，并以边缘浮层形式展开。 | 窗口宽度低于 1024px 时离开网格布局，并在导航栏外侧以抽屉（sheet）形式打开；插件面板的抽屉会保留其声明的 `width`（不超过抽屉允许占用的最大空间）。 |
| `routes` | 在工作区面板中占满整页。 | 覆盖绘制在保留的对话视图之上（对话组件会在下方保持挂载）。 |
| 页面尺寸 | 页面会获得一个具有明确高度的块级容器。 | 相同。请使用 `h-full` 设置根元素尺寸；在两套壳层中，`flex-1 min-h-0` 的根元素都会收缩至其内容高度。 |
| `sidebar.nav` | 侧边栏中的一个导航行。 | 位于 60px 全局导航栏上的一个按钮：显示你的 `codicon`，将你的 `label` 作为悬浮提示，在你的路由及其子路由下点亮；右键点击会打开对应的 Settings ▸ Plugins 页面。 |
| `sidebarNav.prefs` | 隐藏/排序导航行。 | 在全局导航栏上沿用相同的 ID（`capabilities`、`artifacts`、`cron`、插件页面）。Chats 和 Agents 位于顶部，Settings 固定在底部；`new-session` 和 `messaging` 没有导航栏按钮。 |
| `sessionRow.leading` / `.trailing` | 位于会话行状态点之后 / 操作按钮之前。 | 位于会话行唯一的按钮内部：标题之前 / 时间之前。[仅将其用作装饰元素](#session-rows--decorations--the-session-list-api)。 |
| `sidebar.profileGroup.header` | 展开的配置组（按配置分组的 Sessions）顶部。 | 位于 Agents 分区中每个已展开智能体的标题下方；`route.connectionId` 即该智能体所在的机器。 |
| `titleBar.left` / `.center` / `.right`、`titleBar.tools.*` | 标题栏的各功能组；当打开覆盖页面（Settings、Agents 等）时会卸载。 | 顶部栏的各功能组；当打开 Agents、Routines 或 Settings 时保持挂载（仅隐藏），因为这些属于日常高频目的地。 |
| `workspace.pageHeader` | 工作区页面标题栏。 | 相同。 |
| `statusBar.left` / `.right` | 状态栏（高级模式显示；简洁模式仅在状态栏包含必须保持可触达的内容时显示）。 | **当前受限**：没有状态栏。相关项仅在高级模式下，列于全局导航栏 **System** 弹出框内折叠的 System 展开面板下。 |
| `themes` | 列入列表并渲染。 | 列入列表；新版界面会在主题之上覆盖自身的布局 token，因此**针对经典版 DOM 结构编写的主题 CSS 在此当前受限**。 |
| 输入区（Composer）各区域、`modelMenu.row`、`palette`、`keybinds`、`chat.empty`、`transcript.*`、`kanban.card.badges`、`appearance.extra`、Settings ▸ Plugins 页面、`layouts`、`host.openWorkspace` | 各自对应的表面区域。 | 在新版界面框架中对应的相同表面区域。 |

不随界面壳层改变的契约：

- 在两套壳层中，视口宽度低于 640px 时 `host.state.viewport.narrow` 均为 true。
- `ctx.runAction` 会执行相同的处理函数；在当前壳层中没有可作用对象的操作（例如新版界面中的状态栏切换）会返回 `{ ok: false, reason: 'unavailable' }`。
- **Hermes Market → Plugins**（新版界面；例如 Agents 插件对应 **Agents**）/ **Capabilities → Plugins**（经典版；同一插件对应 **Bots**）：一个开关即可整体启停插件包——同时控制所选智能体的桌面端部分与智能体端部分（以及 Kanban 的智能体工具及其面板）。在新版界面中，智能体自身的设置页面可以单独切换该智能体的智能体端部分。
- 你插件自身的文案字符串可以携带一个[新版界面文案层](#plugin-strings)。

要让插件页面呈现出新版界面的视觉风格，可通过 ⌘K 打开 **Design system**（`/design-system` 路由，仅限新版界面）：它会列出每个新版界面 token 在当前主题下的取值，并渲染各种变体的共享基础组件，两者均直接来自应用自身源码。该路径为内置路由，因此 `routes` 扩展无法声明占用它。

## 快速开始——你的第一个插件

创建 `$HERMES_HOME/desktop-plugins/hello/plugin.js`（默认路径为 `~/.hermes/...`）。桌面插件是应用级别的——无论窗口连接到哪一个智能体、本地还是远程机器，都共用同一个根目录。文件夹名称必须与插件 `id` 一致。

```javascript
// ~/.hermes/desktop-plugins/hello/plugin.js
import { host, haptic, useValue } from "@hermes/plugin-sdk";
import { jsx, jsxs } from "react/jsx-runtime";

function HelloPane() {
  const gateway = useValue(host.state.gateway);

  return jsxs("div", {
    className: "flex h-full flex-col gap-2 p-3 text-sm",
    children: [
      jsx("div", { className: "font-medium", children: "Hello, Hermes" }),
      jsx("div", {
        className: "text-(--ui-text-tertiary)",
        children: `gateway: ${gateway}`,
      }),
    ],
  });
}

export default {
  id: "hello", // must match the folder name
  name: "Hello",
  register(ctx) {
    ctx.register({
      id: "pane",
      area: "panes",
      title: "hello",
      data: { placement: "right", width: "260px" },
      render: () => jsx(HelloPane, {}),
    });
    ctx.register({
      id: "chip",
      area: "statusBar.right",
      order: 130,
      render: () =>
        jsx("button", {
          type: "button",
          className: "px-1.5 text-[0.6875rem] text-(--ui-text-tertiary)",
          onClick: () => {
            haptic("tap");
            host.notify({ kind: "info", message: "Hello from my plugin!" });
          },
          children: "hello",
        }),
    });
  },
};
```

保存文件。应用会监听 `desktop-plugins/` 目录，在几秒内加载该文件，并在后续每次保存时进行原地热重载。如果未生效，请执行 ⌘K → **Reload desktop plugins**。如果加载失败，提示框（toast）会指出错误原因——修复后再次保存即可。

:::note[无 JSX，无需构建]
磁盘上的文件会以**未编译**状态直接加载，因此无法解析 JSX 语法。请使用来自 `react/jsx-runtime` 的 `jsx()` / `jsxs()` 调用（或 `React.createElement`）编写 UI。唯一可导入的模块标识符仅有 `@hermes/plugin-sdk`、`react` 和 `react/jsx-runtime`——导入其他任何模块都会被刻意拦截并导致解析失败。
:::
## 插件契约

插件默认导出一个 `HermesPlugin` 对象：

```ts
interface HermesPlugin {
  /** Stable slug — becomes the `plugin:<id>` source and the id namespace. */
  id: string;
  /** Human name for Settings / about UI. Defaults to `id`. */
  name?: string;
  /** Registers on load when the user hasn't chosen (default true). Set false
   *  for opt-in plugins: they inventory in Capabilities ▸ Plugins, off until the
   *  user flips the switch. */
  defaultEnabled?: boolean;
  /** Sensitive doors this plugin uses, declared up front. Today:
   *  'preview.executeJavaScript' (ctx.preview). An undeclared door refuses. */
  capabilities?: readonly string[];
  /** Called once at load; wire contributions through `ctx`. */
  register: (ctx: PluginContext) => void;
}
```

`register` 会接收一个**作用域受限的（scoped）** `PluginContext`。它从不直接操作注册表——上下文会自动标记来源（`source: 'plugin:<id>'`），并为每个贡献项 ID 添加命名空间（`<id>:<localId>`），从而确保两个插件之间永远不会发生冲突。

```ts
interface PluginContext {
  /** Resolved source tag, e.g. `'plugin:hello'`. */
  readonly source: string;
  /** Register one contribution (id namespaced, source stamped). Returns a disposer. */
  register: (c: PluginContribution) => () => void;
  /** Register several at once; the returned disposer removes all of them. */
  registerMany: (cs: PluginContribution[]) => () => void;
  /** Own entry (+ sub-pages) under Settings → Plugins. Removed on disable/unload. */
  registerSettingsPage: (page: PluginSettingsPage) => () => void;
  /** REST to this plugin's own backend namespace (`/api/plugins/<id>`). */
  rest: <T>(path: string, opts?: PluginRestOptions) => Promise<T>;
  /** Live WebSocket to this plugin's own namespace. Returns a disposer. */
  socket: (path: string, onMessage: (data: unknown) => void) => () => void;
  /** Gateway event stream by type (`'*'` = all). Tracked: removed on unload/reload/disable. */
  onEvent: (type: string, listener: (event: GatewayEvent) => void) => () => void;
  /** Answer your own Python half's `ctx.request_client(...)` (see "Answering your Python half"). */
  onRequest: (name: string, handler: (request: PluginRequest) => unknown) => () => void;
  /** Any other cleanup to run on unload/reload/disable (store subscriptions, injected DOM). */
  onDispose: (fn: () => void) => void;
  /** Scoped timers and DOM listeners — cleared with the plugin. Each returns a disposer. */
  setTimeout: (fn: () => void, ms: number) => () => void;
  setInterval: (fn: () => void, ms: number) => () => void;
  addEventListener: (
    target: EventTarget,
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions | boolean,
  ) => () => void;
  /** The curated OS door: native notification, open-external, reveal-in-file-manager, clipboard. */
  os: PluginOs;
  /** Lines in the core pet's speech bubble, attributed to this plugin (see "Pet bubble"). */
  pet: PluginPet;
  /** Script in the preview Browser page — declared capability + per-origin user consent
   *  (see "Preview page scripts"). */
  preview: PluginPreview;
  /** Plugin-scoped JSON persistence (keys live under `hermes.plugin.<id>.`). */
  storage: PluginStorage;
}
```

**贡献项（contribution）**是所有扩展界面共享的核心原语：

```ts
interface Contribution {
  id: string; // you write the local id; the host namespaces it
  area: string; // WHERE it goes (a contribution-area constant)
  title?: string;
  order?: number; // sort within the area (lower = earlier)
  when?: () => boolean; // dynamic visibility; re-evaluated by the area
  enabled?: boolean;
  render?: () => ReactNode; // the component to mount
  data?: unknown; // area-specific payload (see the cookbook)
}
```

你可以根据具体区域的需求提供 `render`、`data`，或同时提供两者。
## 贡献区域 — 实用指南

从 SDK 导入区域常量；每个区域都有其各自的 `data` 载荷。

| 界面位置 | `area` | 你需要提供的内容 |
| --- | --- | --- |
| 布局窗格 | `PANES_AREA` (`'panes'`) | `title` + `render` + `data: { placement, dock?, width?, height? }` |
| 完整页面 | `ROUTES_AREA` | `data: { path }` + `render` |
| 侧边栏导航 | `SIDEBAR_NAV_AREA` | `data: { path, label, codicon }` |
| 状态栏 | `STATUSBAR_AREAS.left` / `.right` | `render`（或作为 `StatusbarItem` 的 `data`） |
| 标题栏 | `TITLEBAR_AREAS.left` / `.center` / `.right` | 作为 `TitlebarTool` 的 `data`，或挂载作用域的 `<Contribute>` |
| 页面页眉 | `WORKSPACE_PAGE_HEADER_AREA` | 页面内的 `<WorkspacePageHeaderControl>`（在分屏图块中内联显示） |
| ⌘K 命令面板 | `PALETTE_AREA` | `data: PaletteContribution` |
| 快捷键 | `KEYBINDS_AREA` | `data: KeybindContribution` |
| 主题 | `THEMES_AREA` | 作为 `DesktopTheme` 的 `data` |
| 消息编辑器 | `COMPOSER_AREAS.*` | 渲染插槽，或中间件 / 附件提供器 |
| 模型菜单行 | `MODEL_MENU_ROW_AREA` | `data: ModelMenuRowContribution` — 每个模型的前置图标 / 后置徽章 |
| 看板卡片徽章 | `KANBAN_CARD_AREAS.badges` | `data: KanbanCardBadgeContribution` — 每张卡片的简短文本标签，由看板绘制 |
| 外观设置 | `APPEARANCE_AREAS.extra` | `render` — 追加到“设置 → 外观”的控件 |
| 工具媒体 | `TOOL_MEDIA_RENDERER_AREA` (`'transcript.toolMedia'`) | `data: { tools, render }` — 绘制你的包自有工具生成的 `MEDIA:` 文件（[工具媒体渲染器](#tool-media-renderers)） |
| 插件设置页 | `SETTINGS_PLUGINS_AREA` (`'settings.plugins'`) | 使用 `ctx.registerSettingsPage({ id, title, render, icon?, order?, children? })` — 你在“设置 → 插件”下的专属入口（可含子页面） |

### 窗格

窗格（pane）是布局树中的一个图块。`placement` 表示语义角色——该窗格会与同角色的现有窗格（以标签页形式）堆叠在一起；用户之后可以将其拖拽到任意位置。

```javascript
ctx.register({
  id: "pane",
  area: "panes",
  title: "my pane",
  data: { placement: "right", width: "260px" },
  render: () => jsx(MyPane, {}),
});
```

`placement` 的取值为 `'main' | 'left' | 'right' | 'top' | 'bottom'`。如果想停靠到特定**边缘**而不是堆叠，可以添加 `dock` 停靠指令——效果等同于将窗格拖拽到某个窗格的放置提示块上：

```javascript
// Below the conversation, 200px tall.
data: {
  placement: 'bottom',
  dock: { pane: 'workspace', pos: 'bottom' },
  height: '200px'
}
```

`dock.pane` 可以是任意窗格 ID（`workspace` 是主对话区；此外还有 `sessions`、`terminal`、`files`、`review`、`logs`）；`dock.pos` 为 `'top' | 'bottom' | 'left' | 'right' | 'center'`。请声明 `width`/`height`，以免窗格直接占据该区域的一半空间。

关闭插件所贡献的唯一窗格会禁用该插件，之后可以在**功能 → 插件**（Capabilities → Plugins）中重新启用。当插件贡献了多个窗格时，关闭其中一个只会隐藏该窗格，插件的其他窗格、命令和中间件仍保持激活状态。点击**重置布局**（Reset layout）可恢复已隐藏的贡献窗格。

### 页面与侧边栏导航

路由会在工作区窗格中挂载一个完整页面，就像任何内置视图一样。将其与侧边栏导航项（和/或命令面板命令）搭配使用，即可让用户访问该页面。

```javascript
import { ROUTES_AREA, SIDEBAR_NAV_AREA } from "@hermes/plugin-sdk";

ctx.registerMany([
  {
    id: "page",
    area: ROUTES_AREA,
    data: { path: "/my-page" },
    render: () => jsx(MyPage, {}),
  },
  {
    id: "nav",
    area: SIDEBAR_NAV_AREA,
    data: { path: "/my-page", label: "My Page", codicon: "project" },
  },
]);
```

`codicon` 是一个 [VS Code codicon](https://microsoft.github.io/vscode-codicons/dist/codicon.html) 图标 ID。你可以在任意位置调用 `host.navigate('/my-page')` 跳转到某个路由。

### 状态栏与标题栏

状态栏项目会渲染到底部栏的左侧或右侧区域。最简单的写法是提供 `render` 函数；如果只需要一个普通按钮，则可将 `data` 设为 `StatusbarItem`（`{ id, label?, icon?, detail?, variant?, menuItems?, … }`）。

```javascript
import { STATUSBAR_AREAS, TITLEBAR_AREAS } from "@hermes/plugin-sdk";

ctx.register({
  id: "count",
  area: STATUSBAR_AREAS.right,
  order: 120,
  render: () => jsx(MyStatus, {}),
});
```

标题栏工具位于 `TITLEBAR_AREAS.left | .center | .right` 中，其 `data` 为 `TitlebarTool` 对象（`{ id, label, icon, active?, onSelect? }`）。

标题栏插槽是**持久挂载点**：你在其中注册的组件在用户在对话视图与各个完整页面（如功能、消息、产物及插件贡献的路由页面）之间切换时始终保持挂载状态。因此，用于注入全局副作用（例如 `<style>` 标签、`html[data-*]` 属性或 `MutationObserver`）的 `useEffect` 只会在注册时执行一次初始化，并在销毁（dispose）时执行一次清理，绝不会在页面导航切换中途反复触发。

仅属于**单个**页面的控件（例如看板切换器）则应放入 `WORKSPACE_PAGE_HEADER_AREA`：当该页面显示在屏幕上时，它会渲染在工作区面板的标签页页眉行中，否则为空。请在页面自身的页眉行内用 `<WorkspacePageHeaderControl>`（见下文）包裹该控件。在工作区窗格中，它会被投射到页面页眉；当页面在分屏路由图块中打开（分屏图块没有页面页眉）时，它会在你放置的位置内联渲染。而直接使用原始的 `<Contribute area={WORKSPACE_PAGE_HEADER_AREA}>` 只会在工作区窗格中显示。

### 命令面板指令与快捷键

```javascript
import { PALETTE_AREA, KEYBINDS_AREA } from "@hermes/plugin-sdk";

ctx.registerMany([
  {
    id: "open",
    area: PALETTE_AREA,
    data: {
      id: "my-page.open",
      label: "Open My Page",
      keywords: ["my", "page"],
      run: () => host.navigate("/my-page"),
    },
  },
  {
    id: "refresh",
    area: KEYBINDS_AREA,
    data: {
      id: "my-page.refresh",
      label: "Refresh My Page",
      category: "My Plugin",
      defaults: ["mod+shift+r"],
      run: () => void doRefresh(),
    },
  },
]);
```

用户可以在设置中重新绑定快捷键；`defaults` 只是初始默认按键。

要触发应用**自身**的操作（如切换浏览器面板、打开设置、聚焦消息编辑器），切勿为其快捷键派发模拟的 `KeyboardEvent`——因为用户可能已经修改了按键绑定。请改用 [`ctx.runAction(id)`](#run-app-actions)。

### 主题

主题贡献项以完整的 `DesktopTheme` 对象作为其 `data`（包含 name、label、colors 等）。注册后，它会像内置主题一样出现在主题选择器中。

```javascript
import { THEMES_AREA } from "@hermes/plugin-sdk";

ctx.register({ id: "noir", area: THEMES_AREA, data: myDesktopTheme });
```

注册主题只会将其加入列表，并不会自动选中它。在组件中，可以通过 `useTheme()` 读取当前渲染的外观状态（`theme`、`themeName`、`availableThemes`、`resolvedMode`），并调用相应方法修改外观（`setTheme`、`setMode`、`previewTheme`）：

```javascript
import { Button, useTheme } from "@hermes/plugin-sdk";

function ThemePicker() {
  const { availableThemes, setTheme, themeName } = useTheme();

  return availableThemes.map((t) => (
    <Button key={t.name} disabled={t.name === themeName} onClick={() => setTheme(t.name)}>
      {t.label}
    </Button>
  ));
}
```

如果主题切换是由非渲染逻辑触发的——例如 Gateway 连接成功、Socket 事件或任意 `host.onEvent` 回调——此时没有组件可以挂载 Hook，请使用 `requestTheme(name)`。无法解析的主题名称会被直接拒绝，而不会回退强制应用默认皮肤，因此其返回值也兼具可用性检查的作用，错误的名称绝不会静默重置用户的界面外观：

```javascript
import { host, requestTheme } from "@hermes/plugin-sdk";

host.onEvent("gateway.ready", () => {
  if (!requestTheme("noir")) {
    host.notifyError("Connected, but the noir theme is not installed.");
  }
});
```

这两种方式都会按 Agent 持久化保存，因此由插件触发的切换会像手动选择一样保持生效。如果只想为当前*激活*的主题调整强调色，而不是替换整个主题，请使用 `setAccentOverride(hex)` 并在 `ctx.onDispose` 中将其清除——官方的 [Accent Picker](https://github.com/NousResearch/hermes-official-plugins/tree/main/accent-picker) 插件就是一个完整示例（同时也是一个可直接安装的本地磁盘插件）。

#### 为对话切换过程设置样式 — `data-session-switching`

打开一段对话时，消息记录是分步呈现的：先加载会话，再渲染消息行，几帧之后恢复的滚动位置才稳定下来。如果主题希望在此期间隐藏（或淡入）内容，只需匹配一个文档化的属性即可，无需监听路由或观察 DOM：核心层会在切换开始的那一帧起，在对话表面根节点（`[data-chat-surface]`）上设置 `data-session-switching="true"`，直到新对话的消息行渲染到屏幕上且滚动位置稳定后再将其移除。

```css
/* Hide the transcript while it is being placed, fade it in when it lands. */
:root[data-hermes-theme="noir"] [data-chat-surface] [data-slot="aui_thread-viewport"] {
  transition: opacity 0.12s ease-out;
}
:root[data-hermes-theme="noir"]
  [data-chat-surface][data-session-switching]
  [data-slot="aui_thread-viewport"] {
  opacity: 0;
  transition: none;
}
```

- **按表面独立标记。** 主对话区和每个分屏图块都有各自的 `[data-chat-surface]`；该属性只会标记正在切换的那个表面。如需仅限定主窗格，可配合 `[data-composer-target="main"]` 选择器。
- **必定结束。** 该属性由核心层自身的加载阶段与滚动恢复阶段共同控制：当消息记录到达或恢复流程放弃时，加载阶段结束；当位置稳定（经过有限帧数）或收到首次用户滚动/按键/指针输入时，恢复阶段结束；组件卸载时两阶段都会终止——因此依赖该属性隐藏内容的主题绝不会让对话界面永久卡在隐藏状态。新建的空白草稿永远不会设置该属性。
- **属性即契约。** 请针对 `[data-session-switching]` 以及 `data-chat-surface` / `data-slot` 钩子编写样式；内部类名不属于契约，可能会在无通知的情况下变更。请勿自行切换该属性，也不要通过路由监听器或 `MutationObserver` 来复现此机制（目录规则 8）。

这取代了 t3-code-theme 的 `installSwitchFade` 模式（此前需要通过 focus-store 监听器配合 `requestAnimationFrame` 循环轮询消息行与滚动位置，再切换自定义的根属性）：上述 CSS 即为全部迁移代码。

### 消息编辑器扩展

`COMPOSER_AREAS`（`top`、`bottom`、`underside`、`leading`、`actions`、`attachments`、`middleware`、`contextMenu`）允许插件在消息编辑器周围添加控件、提供附件来源，或在发送前转换草稿内容（使用带 `handler(draft) => draft | null` 的 `ComposerMiddleware`）。`top` 是输入框上方的横幅条，`bottom` 是输入网格下方的一行，两者均位于编辑器外框内部；`underside` 则是位于整个编辑器**下方**的浮动条，本身不带边框装饰——适合放置应置于输入框外侧的建议胶囊按钮或状态提示（next-prompt 插件即在此处渲染其“下一步提示”胶囊）。
### 输入框右键菜单——在输入框中右键点击时的菜单项 [#composer-context-menu]

`COMPOSER_AREAS.contextMenu` 用于向用户右键点击**输入框**（主输入框或消息编辑输入框）时应用打开的菜单中添加菜单项。
其贡献内容为数据：一个由应用在每次右键点击时调用一次的 `items(context)` 函数。应用会使用自身的菜单项组件来渲染这些行，因此它们的焦点状态、样式和键盘导航都与内置菜单项完全一致；插件永远不会直接接触菜单的 DOM。

```javascript
import { COMPOSER_AREAS, host } from "@hermes/plugin-sdk";

ctx.register({
  id: "spelling",
  area: COMPOSER_AREAS.contextMenu,
  data: {
    // context = { word: string | null, selection: string } — nothing else.
    items: ({ word }) => {
      if (!word || isKnown(word)) return [];

      return [
        ...suggest(word)
          .slice(0, 5)
          .map((suggestion) => ({
            label: suggestion,
            // Runs after the menu closed, with the caret back in the composer.
            onSelect: (action) => action.replaceWord(suggestion),
          })),
        {
          label: ctx.i18n.t("addToDictionary"),
          onSelect: () => void host.spellcheck.addWord(word),
        },
      ];
    },
  },
});
```

```ts
interface ComposerContextMenuContext {
  word: string | null; // the word under the caret (or at the selection's start)
  selection: string; // the selected composer text, '' when the caret is collapsed
}

interface ComposerContextMenuItem {
  label: string; // plain text: controls/bidi overrides stripped, clamped to 80 chars
  disabled?: boolean;
  onSelect: (action: ComposerContextMenuAction) => void;
}

interface ComposerContextMenuAction extends ComposerContextMenuContext {
  replaceWord(text: string): boolean; // one line, <= 200 chars
}
```

**应用的控制范围。** 由应用判定右键点击是否落在输入框上；任何其他区域（设置输入框、API 密钥、弹窗、对话记录）都不会查询提供者。提供者只能看到两个字符串——当前单词和输入框选区文本（上限 2,000 个字符）——永远无法访问元素、`Range` 或其他文本。
`replaceWord` 是它唯一提供的编辑操作：它通过 Chromium 自身的编辑命令精确替换用户右键点击的那个单词，仅可生效一次，并且当输入框在该位置不再包含该单词时返回 `false`（不做任何更改）。如需执行其他操作，请使用 [`host.composer`](#composer-draft-api--read-and-write-the-live-input)。

**仲裁规则。** 每个插件拥有独立的菜单分组，位于应用自身的拼写检查项之后、剪切 / 复制 / 粘贴之前。插件按插件 id 排序（先按码位顺序，再按贡献 id）；加载顺序与 `order` 均不参与排序。
单个插件的所有贡献合计最多显示 **6 行**；超出的行将被丢弃。若某个提供者抛出异常、返回非数组值，或某一行缺少字符串类型的 label 或 `onSelect` 函数，则该贡献不生成任何内容，同时不影响其他所有正常行；抛出异常的 `onSelect` 会被记录日志，而不会向上抛出。通过 `ctx.register` 注册的菜单项会在插件卸载或禁用时消失——包括从当前已打开的菜单中移除。

#### 拼写检查词典——`host.spellcheck`

```ts
host.spellcheck.addWord(word: string): Promise<boolean>
host.spellcheck.removeWord(word: string): Promise<boolean>
```

在应用的 Chromium 拼写检查词典中添加或移除一个单词，从而在应用各处清除（或恢复）红色下划线。主进程仅接受符合边界条件的单个单词：仅限字母、组合标记、数字及词内的 `'` / `-`，至少包含一个字母，最多 64 个字符。其他任何输入都会在不修改词典的情况下解析为 `false`；较旧版本的桌面端外壳也会如此。此外，没有方法可以列出或读取词典内容。
### Composer 草稿 API —— 读写实时输入

对于 Composer 区域无法完成的操作——向输入框填入文本、替换现有内容、读取当前草稿或将其发送——请使用 `host.composer`。这是官方支持的入口；直接操作 ProseMirror DOM、查找 `[data-composer-target]` 或派发合成 `InputEvent` 均超出插件接口范围（目录规则 8），一旦应用的标记结构发生变化就会立即失效。寻址规则：`null` 表示用户当前正在输入的 Composer；会话 ID（已存储或运行时 ID）表示该会话在主窗格或分块窗格中对应的 Composer；`'new'` 表示尚未分配会话 ID 的全新草稿。

```javascript
import { host } from "@hermes/plugin-sdk";

// Append to the active composer (modes: 'block' | 'inline' | 'prefix';
// 'prefix' seats a slash command at the start). Acknowledged like setDraft:
// true when a mounted surface applied the text, false when the text is blank
// or no live surface answers for the address.
const inserted = await host.composer.insertText(null, "draft note", { mode: "inline" });

// Replace a session's whole draft — '@'-ref and '/command' tokens hydrate
// into chips exactly like an official paste. False when no mounted surface
// answers (an unmounted session is never half-written).
const ok = await host.composer.setDraft("sess-1", "plan:\n- @file:src/app.ts");

// Read the live draft: the mounted surface's in-DOM text (unsaved keystrokes
// included), falling back to the debounced persisted stash. Null when nothing
// holds it.
const text = await host.composer.getDraft("sess-1");

// Send as if the user typed + pressed Enter. Fail-closed like the app's own
// panels: no visible surface for the address → false, never a broadcast.
const sent = host.composer.submit("sess-1", "ship it");

// Put the caret in a composer (same addressing). insertText/setDraft already
// focus a visible surface they paint; use this to return the caret after a
// plugin popover closes or from a "go to input" keybind.
host.composer.focus(null);
```

```ts
host.composer: {
  getDraft(sessionId: string | null): Promise<string | null>
  setDraft(sessionId: string | null, text: string): Promise<boolean>
  insertText(sessionId: string | null, text: string, opts?: { mode?: 'block' | 'inline' | 'prefix' }): Promise<boolean>
  submit(sessionId: string | null, text: string): boolean
  focus(sessionId: string | null): void
}
```

**仲裁机制。** 每个操作动词对其地址均采用“失败即关闭”（fail-closed）策略：请求仅由拥有该会话的已挂载 Composer 响应（即该会话的分块窗格，或当前正在显示该会话的主窗格）；`null` 仅由应用焦点总线当前路由到的界面响应；`'new'` 仅在主窗格未显示任何会话时由主窗格响应——绝不会降级回退到当前活跃的 Composer。如果没有精确匹配的界面，则返回 `null` 或 `false`，绝不向碰巧已挂载的任意窗格广播。写入操作会走应用自身的渲染路径，因此 `@` 引用和 `/` 命令词元会水合为 chip，最终结果与用户手动粘贴完全逐字节一致。这些操作属于与手动输入同等权限的离散用户触发行为——之后没有任何插件“拥有”该草稿，因此在禁用插件时**无需进行任何清理**；如果插件希望在输入框周围保持常驻展示，请改用 `COMPOSER_AREAS` 插槽。

多会话插件应在自身侧维护每个会话的状态（即其面板当前正在编辑哪个会话），并将该 ID 传入此处；总线机制保证某个插件的写入绝不会落入另一个会话的 Composer 中。

**从直接操作 DOM 迁移**（以下为促成此 API 及其配套接口的暂留目录插件；`pet-wallet` 一行使用了[宠物气泡](#pet-bubble)入口）：

| 插件 | 旧方式 | 新方式 |
| --- | --- | --- |
| next-prompt (#120660) | `window.dispatchEvent(new CustomEvent('hermes:composer-insert', …))` 加上通过 `setTimeout` 触发 `hermes:composer-focus`；扫描 `[data-composer-target]`/`[data-pane-hidden]` 以寻找可见目标 | `await host.composer.insertText(null, suggestion.text, { mode: 'block' })`，如果胶囊标签导致光标丢失，再调用 `host.composer.focus(null)` |
| prompt-snippets (#116030) | 相同的 `hermes:composer-insert` 事件；读取 `[data-slot="composer-input"]`/ProseMirror 的 `textContent` 并回退使用合成 `InputEvent`；调用 `surfaceEditorEl().focus()` | `host.composer.insertText(sid, text, { mode: 'block' })`；用 `setDraft(sid, (await getDraft(sid) ?? '') + '\n' + text)` 替代回退方案；调用 `host.composer.focus(sid)`——其中 `sid = host.state.focusedSessionId.get()` |
| prompt-enhancer (#116031) | 遍历编辑器的子节点进行序列化、重建 chip DOM、调用 `replaceChildren` 并派发合成 `InputEvent` | `const draft = await host.composer.getDraft(sid)` → 转换内容 → `await host.composer.setDraft(sid, enhanced)`（chip 会在应用侧自动水合）；撤回只需再调用一次 `setDraft` |
| memory-review (#115966) | 对 `/memory …` 使用 `host.request('slash.exec', { session_id, command })`——已完全基于 SDK | 可选：使用 `host.composer.insertText(sid, '/memory pending', { mode: 'prefix' })` 为用户预置该命令，而非直接执行 |
| intelligent-tool-break (#115964) | “Message”按钮仅弹出“type /break”提示（未写入 Composer） | 先调用 `host.composer.setDraft(host.state.focusedSessionId.get(), '/break ')`，再调用 `host.composer.focus(null)` 以恢复预期行为 |
| pet-wallet (#135178) | 通过 `document.querySelector('canvas[aria-label$=" pet"]')` 查找核心宠物，在 `document.body` 上挂载每帧跟随的 `position:fixed; z-index:9999` 浮层，并绑定文档级捕获阶段指针监听器 | `ctx.pet.say(text, { id: 'balance', tone?, ttlMs? })`——核心气泡会在宠物上方显示该内容（无论在窗口内还是独立弹出窗口中），并标注插件名称；`ctx.pet.visible` 可告知当前是否存在宠物，以便在无宠物时回退到状态栏 chip |
| browser-toggle | 通过 `document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'L', ctrlKey: true, shiftKey: true, … }))` 模拟内置浏览器面板快捷键；当用户重新绑定或解绑该快捷键时会静默失效 | `ctx.runAction('view.showBrowser')`——无论快捷键如何绑定，都会执行与快捷键及命令面板条目相同的处理程序（[运行应用操作](#run-app-actions)） |

表中的 `sessionId` 是插件 UI 所绑定的会话 ID；对于 Composer 插槽渲染而言，该值即为 `host.state.focusedSessionId.get()`。

**自带输入能力的自定义界面。** 带有独立输入框的插件窗格（例如群组房间）在用户于其中操作时，会持有应用的“当前活跃 Composer”令牌。此时，发往“当前活跃 Composer”的请求将送达该输入框，而非分屏中旁边的聊天窗口：包括按 Escape 停止、键入即聚焦、聚焦与听写快捷键、地址为 `null` 的 `host.composer` 操作，以及未聚焦状态下的图片粘贴。

```tsx
import { DictationStrip, useActiveComposerClaim, useSurfaceDictation } from "@hermes/plugin-sdk";

// owner: the connection and profile your surface belongs to (recording, STT settings, transcription)
const dictation = useSurfaceDictation({ focusInput, onTranscript: (text) => append(text), owner });

const { holds } = useActiveComposerClaim(surfaceRef, {
  target: "my-plugin:room-1",
  focus: (typeChar) => {
    input.focus();
    if (typeChar) append(typeChar);
  },
  insert: (text, mode) => {
    append(text);
    return true;
  },
  draft: {
    read: () => draft,
    write: (text) => {
      setDraft(text);
      return true;
    },
  },
  dictate: dictation.dictate,
  escape: true, // your own Escape handler stops or dismisses
  available: (feature) => !locked, // withdraw a feature for a moment
});

{
  dictation.status !== "idle" && (
    <DictationStrip
      activity={dictation.activity}
      cancel={dictation.cancel}
      onStop={dictation.dictate}
      onStopAndSend={dictation.stopAndSend}
    />
  );
}
```

在 `surfaceRef` 内部点击或获得焦点时会申领该令牌，而在其外部任何位置点击或聚焦则会归还令牌。在界面上方打开的对话框、菜单、弹出框或命令面板不会被视为离开该界面。当元素卸载或处于隐藏窗格中时，令牌也会自动失效。你传入的每个处理函数都对应令牌所接管的一项功能。未提供的功能或被 `available` 暂时撤回的功能，会继续传递给申领前持有令牌的聊天窗口，从而确保发往当前活跃 Composer 的任何操作都不会落空。语音对话、提交操作、引用 chip、模型菜单、截图、审批快捷键以及 HUD 始终发送至该聊天窗口。
`holds()` 用于判断用户最后一次点击或聚焦是否位于该界面内。对于稍后才完成的工作（例如语音转写），仅当其仍持有令牌时才应将焦点移回。`useSurfaceDictation` 会运行 Composer 自身的录音器与转写流程。若未提供 `onTranscriptAndSend`，听写条上的 ↑ 按钮会通过 `onTranscript` 将文字填入输入框。只要其 `status` 不为 `idle`，就应渲染 `DictationStrip`，以确保开启的麦克风状态始终可见。

对于你自己的按键处理程序，`OVERLAY_SURFACE_SELECTOR` 是应用在对话框、菜单、列表框或 popper 浮层打开时用于暂停响应的选择器，`isEditableTarget` 用于区分文本输入区域与其他目标元素，`isImeComposing` 用于标记属于输入法（IME）组合输入过程中的按键事件。
### 会话行 — 装饰与会话列表 API

`SESSION_ROW_AREAS`（`leading`、`trailing`）允许插件装饰侧边栏的会话行。注册一个 `data` 贡献项，其 `render({ sessionId })` 为你所归属的行返回一个小型元素（例如徽章、色块、标签），或者对你不归属的行返回 `null` —— 注册本身对其他所有行均无额外开销：

```ts
import { SESSION_ROW_AREAS, type SessionRowSlotContribution } from '@hermes/plugin-sdk'

ctx.register({
  area: SESSION_ROW_AREAS.trailing,
  id: 'my-tag',
  data: {
    render: ({ sessionId }) => (owned.has(sessionId) ? <span className="my-tag">★</span> : null)
  } satisfies SessionRowSlotContribution
})
```

两种界面外壳都会渲染这些插槽。经典版将 `leading` 放在行状态圆点之后、将 `trailing` 放在悬停操作之前。新版侧边栏的整行是一个按钮：`leading` 位于标题之前（置顶行圆点之后），`trailing` 位于标题之后、时间之前，两者都位于该按钮内部，并会随按钮一起应用悬停和选中状态的样式阶梯。在那里请让装饰保持单纯的装饰性质：嵌套控件不会成为独立的 Tab 焦点停留位，因此任何可点击元素都必须调用 `stopPropagation()`（否则点击会打开对应聊天），并且应当提供另一种访问入口。渲染 `null` 的插槽不占空间 —— 插件放弃装饰的行会保留其原本的精确几何布局。

将其与会话列表 API 搭配使用，该 API 会写入与应用自身控件相同的状态存储（因此插件操作与手动点击永远不会出现不一致）：

```ts
host.sessions.pin(storedSessionId: string, pinned?: boolean, index?: number): void
host.sessions.reorder(storedSessionIds: string[]): void   // Recents; [] = clear manual order → default sort
host.sessions.reorderPinned(storedSessionIds: string[]): void  // Pinned section; omitted pins keep their slot
host.sessions.setColor(storedSessionId: string, color: string | null): void
```

这些 ID 均为**存储的**会话 ID：实时 ID 会被解析为其持久化的谱系根 ID，从而使置顶状态和颜色在上下文压缩导致的 ID 轮换后依然保留 —— 行装饰插槽传给 `render` 函数的也正是这个持久 ID（`_lineage_root_id ?? id`），绝不会是实时 ID。解析过程会遍历当前窗口已加载的行；未能匹配到任何已加载行的 ID 会按原样写入，因此对于可能已滚动出列表的会话，请务必传入插槽提供的持久 ID（而不是你记住的实时 ID）。`reorder` 接受相同的 ID，并在内部将每个 ID 映射到其对应行的实时 ID —— 最近会话（Recents）顺序存储以实时 ID 为键，这与拖拽路径一致。`pin(id, true, index)` 会将置顶项插入到置顶（Pinned）列表的指定位置（即两个置顶项之间的拖放目标位置）；如果不传 `index`，则会追加到末尾，就像按住 ⇧ 并点击行一样。

**仲裁机制。** 这些操作动词是对用户数据的离散、由用户触发的编辑 —— 采用“最后写入者胜出”原则，与用户亲自点击的效果完全一致，事后没有任何插件拥有该结果的所有权。所有插槽贡献项都会被**全部挂载**（按注册顺序，而非先到者胜出），且各自包裹在独立的错误边界中：对某一行抛出异常或返回 `null` 的插件不会抑制其他插件在该行上的装饰，同一行上的两个装饰会并排渲染。核心层会保留行的布局、手势与标题 —— 插槽只做增强，绝不替换。

**清理机制。** 操作动词无需清理。插槽贡献项由 `ctx.register` 返回的释放器移除（禁用或重载插件会将其移除，对应行随后会重新渲染并不再显示该装饰）。

暂缓收录的目录插件迁移指引：

- **drag-to-pin-session** — 将遍历 `__reactFiber$*` 获取 `onTogglePin` / `onReorderSessions` / `session._lineage_root_id` 的做法替换为使用行插槽的 ID（`SESSION_ROW_AREAS.leading` 下的 `render: ({ sessionId }) => …` 会为每行提供持久 ID），然后拖入置顶区时调用 `host.sessions.pin(sessionId, true, dropIndex)`，拖回最近会话区时调用 `host.sessions.pin(sessionId, false)`，在置顶区内拖拽排序时调用 `host.sessions.reorderPinned(ids)`，而在其“重置手动排序”路径中调用 `host.sessions.reorder([])`。
- **better-session-appearance** — 将写入 `localStorage` 中 `hermes.desktop.sessionColors` 以及从 fiber 节点提取 `onChange` 的做法替换为 `host.sessions.setColor(sessionId, hex)`（传 `null` 清除颜色），并通过 `SESSION_ROW_AREAS.leading` 渲染每行图标，而不是修改行自身的状态圆点（它原本需要从 `_lineage_root_id` 获取的持久 ID 就是插槽提供的 `sessionId`）。

`COMPOSER_AREAS.modelPill` 用于覆盖模型胶囊的**标签** —— 提供者（`{ label: (ctx: ComposerModelPillContext) => string | null }`）接收 `{ model, reasoningEffort, compact }` 并返回要显示的文本，或返回 `null` 让下一个提供者（最终回退到核心默认标签）生效。该胶囊会保留其外观边框、置顶圆点和菜单，仅变更标签文本 —— 这是替代当前插件使用 `MutationObserver` 重写文本这一做法的官方规范方案。

#### 模型胶囊标签提供者

```ts
import {
  COMPOSER_AREAS,
  type ComposerModelPillContext,
  type ComposerModelPillProvider,
} from "@hermes/plugin-sdk";

interface ComposerModelPillContext {
  model: string; // the model slug the pill would show
  reasoningEffort: string; // the session's live effort level, '' when the model has none
  compact: boolean; // floating-composer mode: chevron only, providers are NOT consulted
}
interface ComposerModelPillProvider {
  label: (ctx: ComposerModelPillContext) => string | null;
}

ctx.register({
  area: COMPOSER_AREAS.modelPill,
  id: "my-label",
  data: {
    label: ({ model, reasoningEffort }) =>
      reasoningEffort ? `${model} · ${reasoningEffort}` : null,
  } satisfies ComposerModelPillProvider,
});
```

**仲裁机制。** 系统会按注册表顺序依次询问提供者，*第一个非空字符串胜出*；后续提供者不会被调用。其他任何返回值均视为放弃，系统将继续询问下一个提供者：包括 `null`、`''`、纯空白字符串以及任何非字符串值（对象、数组或数字绝不会被渲染 —— 该标签会直接放入 JSX）。**抛出异常**的提供者也视为放弃 —— 异常会被静默捕获，胶囊会继续回退到下一个提供者乃至核心默认标签，从而确保损坏的插件绝不会导致胶囊空白。`reasoningEffort` 始终为 `string`（当模型没有推理强度等级时为 `''`，绝不会是 `undefined`）。在紧凑（浮动）模式下，胶囊仅渲染折叠箭头，不会调用任何提供者。`label()` 仅在注册表、模型、推理强度等级或紧凑模式标志发生变化时重新求值。

**清理机制。** 该提供者属于普通的数据贡献项：`ctx.register` 会返回其释放器，当插件被禁用或重载时加载器会将其移除，此时核心默认标签随即恢复。无需在 `ctx.onDispose` 中执行任何撤销操作。

**迁移 compact-reasoning-label。** 该插件过去通过 `[data-slot="composer-root"] button span.truncate` 查找胶囊，用正则表达式从 `span.textContent` 末尾剥离推理强度词汇，并通过全局 `body` 范围的 `MutationObserver` 加上每秒一次的 `setInterval` 反复执行清理。在当前版本中，核心标签已不再包含推理强度词汇（该等级已有独立的 `ReasoningPill`），因此原先的剥离逻辑实际上不会起效；官方规范的做法是根据上下文计算标签，而不是去修改已渲染的文本：

```js
register(ctx) {
  ctx.register({
    area: COMPOSER_AREAS.modelPill,
    id: 'compact-reasoning-label',
    // Decline (null) whenever there is nothing to change so the core label wins.
    data: { label: ({ model }) => shorten(model) ?? null }
  })
  // No MutationObserver, no setInterval, no injected <style>: the contribution is
  // disposed with the plugin.
}
```

该插件同时注入的推理强度胶囊可见性 CSS 没有对应的钩子；只有当应用在窄屏宽度下隐藏该标签时才需要它。

#### 模型菜单行装饰

`MODEL_MENU_ROW_AREA` 用于在原生模型菜单中为每个模型添加标记 —— 既包括输入框胶囊打开的菜单，也包括渲染 `ModelCatalogMenu` 的所有其他界面。贡献项提供 `decorate(row)`；核心层会将其返回值绘制在菜单行的两个固定插槽中：模型名称前的**前置图标**，以及核心自带标签后的**后置徽章**。行的 DOM 结构、名称、星标、子菜单及点击行为仍由核心层管理。

```ts
import { MODEL_MENU_ROW_AREA, type ModelMenuRowContribution } from '@hermes/plugin-sdk'

interface ModelMenuRowContext {
  provider: string  // provider slug: 'anthropic', 'openrouter', …
  model: string     // the model id the row commits
  label: string     // the display name core paints on the row
}
interface ModelMenuRowDecoration {
  icon?: ReactNode  // element (<img>, <svg>, a component) or short text, drawn in a 1rem box
  badge?: string    // plain text chip
}

ctx.register({
  area: MODEL_MENU_ROW_AREA,
  id: 'provider-marks',
  data: {
    decorate: ({ provider }) => {
      const src = PROVIDER_ICONS[provider]   // data: URL of an SVG mark
      return src ? { icon: <img alt="" src={src} /> } : null
    }
  } satisfies ModelMenuRowContribution
})
```

**仲裁机制。** 装饰器按注册表顺序**按插槽分别**执行：第一个返回可用 `icon` 的装饰器填充图标插槽，第一个返回可用 `badge` 的填充徽章插槽，因此图标插件和价格徽章插件可以在同一行上组合生效。返回 `null`（或无可用内容）视为放弃。只有 React 元素或非空字符串可作为图标，只有非空字符串可作为徽章；其他任何返回值都会被忽略而非渲染。**抛出异常**的装饰器同样视为放弃，而在渲染期间抛出异常的图标组件也只会让自己的插槽留空（它位于独立的错误边界中）—— 损坏的插件绝不会拖垮整个菜单。`decorate()` 仅在注册表或行的 `provider`/`model`/`label` 发生变化时重新执行，因此请保持其为纯查询函数。

**清理机制。** 属于普通的数据贡献项：`ctx.register` 返回的释放器（以及插件禁用/重载）会将其移除，菜单行随即恢复原始样式重新绘制。

**迁移 t3-code-theme。** 该插件过去通过 `MutationObserver` 在打开的菜单 DOM 中定位各行并写入遮罩图像来绘制提供商标记。现在只需在 `decorate({ provider })` 中返回 `{ icon: <img alt="" src={providerSvgDataUrl(provider)} /> }` 即可实现相同的标记 —— 无需读取 DOM，且当菜单的 DOM 结构发生变化时，菜单行依然可以正常工作。

#### 看板卡片徽章 [#kanban-card-badges]

`KANBAN_CARD_AREAS.badges` 用于在看板卡片上添加小型文本标签，例如租户、CI 状态或工作量估算。贡献项提供 `decorate(card)`；看板会将其返回内容以标签芯片的形式绘制在卡片标题上方的固定行中。卡片的 DOM 结构、布局、拖拽、点击和右键菜单仍由看板负责；对于没有任何插件提供徽章的卡片，该行不占用任何空间。

```ts
import {
  KANBAN_CARD_AREAS,
  KANBAN_CARD_BADGE_HUES,
  type KanbanCardBadgeContribution,
} from "@hermes/plugin-sdk";

interface KanbanCard {
  // frozen; identity and routing fields only
  id: string; // task id (t_…): key your own per-card data by it
  status: string; // the column: 'triage', 'ready', 'running', …
  tenant: string | null;
  assignee: string | null;
}
interface KanbanCardBoard {
  // frozen; shared by every card on the board
  tenants: readonly string[]; // every tenant on the board (its filter menu's list)
}
interface KanbanCardBadge {
  label: string; // plain text
  tone?: KanbanCardBadgeTone; // 'neutral' (default) or one of KANBAN_CARD_BADGE_HUES
  tooltip?: string; // plain text hover line
}

ctx.register({
  area: KANBAN_CARD_AREAS.badges,
  id: "tenant",
  data: {
    // `tenants` lets you give each tenant on the board its own hue instead of
    // hashing blind (two tenants can hash to the same one).
    decorate: ({ tenant }, { tenants }) =>
      tenant
        ? {
            label: tenant,
            tone: KANBAN_CARD_BADGE_HUES[distinctIndex(tenant, tenants) % 12],
            tooltip: `Tenant: ${tenant}`,
          }
        : null,
  } satisfies KanbanCardBadgeContribution,
});
```

`decorate(card, board)` 可以返回单个徽章、徽章数组，或对无需标注的卡片返回 `null`。卡片视图对象不包含长文本内容（标题、正文、摘要、评论、运行输出）；如需其他信息，请通过 `id` 在你自己的数据中查询（借助 `ctx.rest` 请求你的后端，或读取 `ctx.storage`）。传入的两个视图对象均已冻结。

**看板接受的规格**（`KANBAN_CARD_BADGE_LIMITS`）：

- **仅限纯文本。** `label` 和 `tooltip` 必须是字符串，且按纯文本渲染，绝不会按标记语言解析。控制字符、双向文本控制符和零宽字符会被移除，连续空白会被折叠，超过 24 个字符（`label`）或 160 个字符（`tooltip`）的文本会以省略号截断。空字符串或非字符串的 `label` 会被忽略。任何其他字段（如 `render`、`html` 或样式字段）均会被忽略。
- **固定调色板。** `tone` 取值为 `'neutral'` 或十二种 `KANBAN_CARD_BADGE_HUES` 之一（`'red'`、`'orange'`、… `'pink'`，即应用按色相顺序排列的标识色，与 `PROFILE_SWATCHES` 集合相同）。其他任何值都会以中性色绘制。实际颜色值由看板根据当前主题选定。
- **每个插件每张卡片最多两个徽章**，按该插件向此区域注册的所有贡献项合并计数。超出的徽章会被丢弃。
- **归属标注。** 每个徽章的悬停提示末尾都会附带插件名称，以便用户始终能够分辨该徽章由哪个插件绘制。

**仲裁机制。** 所有插件的徽章会并排显示；任何插件都无法隐藏、重排或修改其他插件徽章的样式。该行按插件 ID 排序，其次按贡献项 ID 排序，最后按 `decorate` 返回的顺序排列。贡献项的 `order` 字段在此处会被忽略，因此加载顺序和优先级竞价无法改变徽章的位置。**抛出异常**的装饰器不会贡献任何内容（仅记录一次日志），该行其余徽章仍会正常绘制。
**更新与销毁。** 当注册表发生变化，当卡片的 id、状态、租户（tenant）或指派人（assignee）发生变化，或者当看板的租户列表发生变化时，`decorate()` 会重新执行，因此请保持它为纯粹的查找逻辑。当你自己的数据发生变化时（例如用户在你的设置页面固定了新的颜色），请使用相同的 `id` 再次调用 `ctx.register`：新的注册会替换旧的注册，看板也会随之重绘。请保留最新的清理函数（disposer）；最初的清理函数会移除被替换后的注册。在禁用、重载或卸载时，宿主会移除该贡献项，卡片会重新绘制并去掉对应徽章；无需在 `ctx.onDispose` 中执行任何撤销操作。

**迁移直接操作 DOM 进行装饰的插件**（kanban-tenant-labels）：删除路由轮询、`MutationObserver`、卡片瓷贴匹配、插入的 `<span>` 元素以及对 Kanban 插件查询缓存的读取。整个装饰逻辑都可以简化为上面的 `ctx.register` 调用。它的无冲突分配直接基于 `board.tenants` 而非查询缓存快照运行，其颜色固定项也会映射到 `KANBAN_CARD_BADGE_HUES`（其中的十二种色相与 `hsl(n×30 68% 58%)` 集合完全一致，且顺序相同）。

### 外观设置

`APPEARANCE_AREAS.extra` 会在**设置 → 外观（Settings → Appearance）**末尾、所有内置分区之后渲染贡献内容。对于过去需要向该页面注入节点或通过 React 内部机制驱动其控件的插件而言，这就是对应的官方扩展点。

```ts
APPEARANCE_AREAS = { extra: 'appearance.extra' } as const

ctx.register({
  area: APPEARANCE_AREAS.extra,
  id: 'session-colour-rules',          // unique within your plugin
  render: () => <MyAppearanceCard />   // any React tree; SDK hooks allowed
})
```

_仲裁机制：_ 每个注册项都会按注册顺序挂载，且各自包裹在独立的错误边界（error boundary）中——若某个贡献项抛出异常，它会折叠为一张内联错误卡片，标明其 `id`（并附带“重试”按钮），而页面的其余部分（以及其他插件的卡片）仍会继续正常渲染。该插槽仅挂载在顶层外观页面上，不会挂载在深层链接子页面（`settings/appearance/<section>`）中；这里也不存在“先到先得”的规则——插件之间无法在此相互压制。

_销毁机制：_ 该注册项由插件加载器持有；禁用或重载插件会将其释放，卡片也会在下一次渲染时消失。应用侧不会持久化任何内容，因此无需在 `ctx.onDispose` 中进行清理。

进行颜色选择时，请使用应用自带的色板网格——`ColorSwatches`（已由 SDK 导出）会渲染出与智能体栏（agent rail）和项目对话框完全一致的界面，并接收你自己的 `onChange` 回调；向它传入 `PROFILE_SWATCHES`，并搭配 `host.sessions.setColor(id, color)` 来设置会话颜色。

推动设立该插槽的插件迁移示例：

- **better-session-appearance** — 移除通过遍历 React fiber 来提取外观子菜单中 `{ onChange, swatches }` 的逻辑，以及向应用下拉菜单注入 `clearBtn.after(...)` / `host.appendChild(panel)` 的代码，替换为单一的 `ctx.register({ area: APPEARANCE_AREAS.extra, id: 'rules', render })` 调用，在其卡片内渲染 `<ColorSwatches swatches={PROFILE_SWATCHES} value onChange />` 以及加粗/字形/自动规则控件；同时删掉 `data-better-session-appearance` 属性写入和下拉菜单的 `max-height` 样式覆盖。
- **hermes-appearance-hub** — 将其纸张纹理 / 字体 / 开场文案控件挂载为 `APPEARANCE_AREAS.extra` 卡片，而不再通过状态栏菜单去侵入“设置”；实际的设置*值*仍然通过 `host.settings`（允许列表中的键）和 `THEMES_AREA` 进行读写。

### 插件设置页面（设置 → 插件） [#plugin-settings-pages]

**设置 → 插件（Settings → Plugins）** 是插件偏好设置的统一入口，其布局类似于《魔兽世界》的插件选项界面：每个带有设置的插件都会在设置侧栏中拥有自己的条目，选中后会展开该插件的各个子页面。请不要自行搭建偏好设置对话框、面板或侧边栏条目。注册设置页面的方式如下：

```javascript
ctx.registerSettingsPage?.({
  id: "settings", // unique within your plugin
  title: "Weather", // rail label + breadcrumb
  icon: "cloud", // codicon name; a plug when omitted
  order: 0, // ascending; ties sort by title
  render: () => jsx(General, {}), // the entry's landing page
  children: [
    // optional sub-pages, listed in this order
    { id: "units", title: "Units", render: () => jsx(Units, {}) },
    { id: "alerts", title: "Alerts", render: () => jsx(Alerts, {}) },
  ],
});
```

- 该页面的生命周期与插件一致。禁用或卸载插件会将其移除，与所有其他 `ctx` 注册项相同；调用返回的清理函数也可提前移除。
- 请使用设置基础组件（`ToggleRow`、`ListRow`、`SegmentedControl`、`Select*`）构建页面，并通过 `ctx.storage` 持久化数据，使其外观与核心“设置”保持一致。每个页面都会在各自的错误边界内渲染。
- `registerSettingsPage` 是新增 API；使用 `?.` 可确保插件在旧版宿主上仍能正常加载。在旧版宿主上，`ctx.register({ area: SETTINGS_PLUGINS_AREA, id, title, render, data: { icon, children } })` 是与之等价的完整写法。
- 深层链接：`host.navigate(pluginSettingsHref('<your-plugin-id>', 'units'))`（`/settings?tab=plugins&plugin=<id>&ppage=<sub-page>`）。子页面 ID 由你自由定义：没有任何保留 ID。
- **Agent 插件会自动获得设置页面。** `plugin.yaml` 中的 `config_schema` 会在“设置 → 插件”下渲染为表单，并通过 `plugins.manage settings` 保存到设置作用域选择器当前指向的 Agent（`/settings?tab=plugins&agent=<key>`）。在“功能 → 插件（Capabilities → Plugins）”列表行中点击插件旁的齿轮图标，也会为“功能”页面当前选中的 Agent 打开该页面。在一个统一包（包含 Agent 部分与 `desktop/plugin.js`）中，如果桌面端部分也注册了页面，Schema 表单会作为该条目的 **Agent settings** 子页面显示，从而使整个包只占用一个入口。

`src/plugins/hello-runtime/plugin.runtime.js` 是一个完整的运行时示例：包含一个主页面和两个子页面，底层由 `ctx.storage` 提供存储支持。

### 嵌入外部内容

对于任何外部 Web 内容（阅读器视图、仪表盘、文档等），请使用 SDK 提供的 `<SandboxedFrame src title />`。它会渲染一个采用应用访客内容安全策略的沙箱 iframe：不透明源（opaque origin）、默认启用 `allow-scripts`、`no-referrer` 以及懒加载。切勿挂载原生的 Electron `<webview>`：它会落在应用的 `persist:` 预览分区上，从而与主应用共享 Cookie 和存储。

```ts
interface SandboxedFrameProps {
  src: string; // absolute http(s): or data: URL; any other scheme renders nothing (console.warn)
  title: string; // required — an untitled frame is unlabelled in the a11y tree
  sandbox?: string; // extra tokens; filtered through the allowlist below
  className?: string;
  style?: CSSProperties;
  onLoad?;
  onError?: ReactEventHandler<HTMLIFrameElement>;
  ref?: Ref<HTMLIFrameElement>;
}
```

这些 props 采用显式允许列表，而非 `ComponentProps<'iframe'>`：`allow`（Permissions-Policy 权限委托——这会把应用持有的麦克风/摄像头权限转交给第三方站点）、`srcdoc`、`name`、`allowFullScreen`、`csp`、`credentialless` 以及其他所有 iframe 属性均未暴露为 prop，也不会向元素透传任何属性（spread），因此即使通过类型强转也无法触达 DOM。

_仲裁机制（采用允许列表，而非屏蔽列表）：_ 调用方唯一允许添加的令牌为 `allow-scripts`、`allow-forms`、`allow-downloads`、`allow-pointer-lock`、`allow-orientation-lock` 和 `allow-presentation`。其余一切——包括 `allow-same-origin`、`allow-top-navigation*`、`allow-popups*`、`allow-modals`、`allow-storage-access-by-user-activation` 以及该原语不识别的任何令牌——即使传入也会按大小写不敏感的方式被丢弃；若过滤后集合为空，则会回退到默认策略（`allow-scripts`），因为**没有** `sandbox` 属性的 frame 将拥有完全权限。`loading="lazy"` 和 `referrerPolicy="no-referrer"` 同样未开放为 props。不透明源本身就是隔离边界：访客内容无法访问主应用、其存储空间或 preload 桥接层。

_Webapp（浏览器标签页）：_ 页面的 Content-Security-Policy 同样会约束 `data:` 文档，因此 `data:text/html` 类型的 `src` 会通过 Gateway 的访客外壳（`/assets/webapp-guest.html`，拥有独立策略，具备相同的不透明源与沙箱令牌）进行渲染，而不是直接导航过去。脚本的运行方式与原生桌面端一致；访客页面向 `parent` 发送的消息会以 `event.source === ref.current.contentWindow` 的形式到达，向该窗口发送的消息也能传达到访客页面，且访客文档加载完成时会触发 `onLoad`（外壳页面会从同一窗口发送一条 `{type: 'hermes-guest-loaded'}` 消息进行通知，因此请按类型过滤访客消息）。请向 `parent` 而不是 `top` 发送消息：两者之间隔着外壳页面。在挂载后修改 `sandbox` 会使 Webapp 创建一个全新的 frame（生成新的 `ref.current`，访客页面会使用新令牌重启，并再次触发 `onLoad`），因此需要操作 frame 时请实时读取 `ref.current`，不要缓存最初的引用。而在原生桌面端，直接渲染的 frame 会保留原有 DOM 元素及当前文档，新令牌将从下一次导航开始生效。

_销毁机制：_ 它只是一个普通的 React 元素——卸载你的面板或页面时，frame 及其执行域（realm）就会被一并移除；应用侧不会为它登记任何注册信息（Webapp 会通过一个共享监听器路由访客外壳，且该监听器仅以弱引用持有 frame）。

_需要独立源的 Web 应用——`siteOrigin`。_ 某些托管式 Web 应用（如编辑器、白板）在启动时会读取自身的 `localStorage`/IndexedDB，若处于不透明源中则会崩溃。`<SandboxedFrame src="https://app.example.com" siteOrigin />` 允许**与当前应用不同源的 `https:` 页面**保留其原始源：该 frame 的令牌列表中会加入 `allow-same-origin`。只有当 frame 与父页面同源时，这组权限组合才会形成逃逸路径；跨域站点依然无法访问主应用的任何内容（与普通跨域 iframe 的隔离效果一致），同时弹窗、顶层导航和模态对话框仍保持禁用。该站点会获得属于自己的 Cookie 和存储空间，并由浏览器在主应用下进行分区隔离。对于 `data:`、`http:` 以及与应用自身同源的 `src`，`siteOrigin` 会被忽略。该检查仅在初始 `src` 上执行：如果站点随后将 frame 导航到应用自身的源，页面加载时会被清空，但此前其中的脚本仍可能运行，因此请仅对你像信任自己插件一样信任的站点启用 `siteOrigin`。旧版宿主会忽略该 prop；如果你的嵌入内容离开它便无法运行，请检查 `typeof sdk.frameSandboxFor === 'function'`。

**rss-reader**（#115972）的迁移方式：将原本“桩接口 `/preview` → 501 → `host.openWorkspace('rss-browser')` → 空 `RssBrowserFrame` → `ctx.os.openExternal`”这一整条调用链，替换为工作区页面内的 `<SandboxedFrame src={article.url} title={article.title} />`；并删除遗留的 `.rss-browser-frame-host webview` CSS 规则。
### 对话记录指令——模型可调用的内联组件

`TRANSCRIPT_DIRECTIVE_AREA` 使对话记录本身也成为一个贡献区域。注册一个具名指令后，智能体只需输出形如 `::name{key="value"}` 的段落，即可在助手消息中内联渲染你的组件：

```javascript
import { TRANSCRIPT_DIRECTIVE_AREA } from "@hermes/plugin-sdk";

ctx.register({
  id: "task-card",
  area: TRANSCRIPT_DIRECTIVE_AREA,
  data: {
    name: "task", // the model writes ::task{id="BB-12"}
    render: ({ attrs, sessionId, streaming }) =>
      jsx(TaskCard, { taskId: attrs.id, sessionId, streaming }),
  },
});
```

`render` 会接收 `{ attrs, source, streaming, sessionId }`。`sessionId` 指定显示该卡片的对话（优先使用其持久化存储的 ID，否则使用运行时 ID；在该对话尚未建立会话时为 `null`）。将其传递给 `host.composer` 的操作方法，即可确保卡片触发的操作准确落入**该**对话中——即便当前并排打开的另一个对话正持有活跃的输入框：

```javascript
function TaskCard({ taskId, sessionId }) {
  const next = () => {
    // Older hosts don't pass sessionId (undefined): fall back to the active
    // composer, which is what `null` addresses.
    const sent = host.composer.submit(sessionId ?? null, `Continue task ${taskId}`);
    if (!sent) host.notify({ kind: "warning", message: "Open that chat to continue" });
  };
  return jsx("button", { onClick: next, children: "Next" });
}
```

带有目标寻址的操作方法采用安全失效（fail-closed）策略：当卡片所属的对话没有可见的输入框时，`submit` 会返回 `false`，不会向任何其他地方发送内容。

为确保该渲染界面安全可控，宿主环境强制执行以下规则：

- 指令必须独占**整个段落**——出现在正文中间的 `::name` 仍按普通文本处理，插件组件绝不会劫持行文内容。
- 属性属于**不可信的模型输出**（仅为字符串形式的 `key="value"` 键值对）。请自行校验字段；遇到无效数据时直接不渲染，切勿靠猜测兜底。
- **未被认领**的指令（即没有插件注册该名称）会按原本的普通段落渲染——即使插件关闭，也不会破坏任何展示效果。
- 渲染过程包裹在贡献点错误边界中：即使抛出异常，也只会降级为内联错误提示条，绝不会导致整条消息失效。
- 发生名称冲突时采用先注册优先原则；对于容易重名的指令名称，请加上你的插件 slug 作为命名空间前缀（例如 `myplugin-board`，而不是 `board`）。

核心内置了一个指令作为参考实现：`::preview{file="…"}` 会在**消息内实时渲染**工作区中的 HTML 文件——它使用带有不透明源（opaque origin）的沙箱化 `srcdoc` iframe（脚本可正常运行，小组件完全可交互，但无法访问宿主应用、其存储空间或桥接接口）。该画框宽度随消息列自适应，最高可达 960px，并在窗口缩放时保持同步；高度实时贴合内容；同时，一段主题预置样式会向文档注入应用解析后的设计令牌（`--foreground`、`--muted-foreground`、`--accent`、`--border`、`--card`）、应用字体以及透明背景——从而让小组件形态的 HTML 呈现原生质感，而完整网页仍可保留自身设计。非 HTML 目标与远程机器则会回退到经典的预览卡片。你可以在 skill 中向智能体介绍你的指令（智能体正是通过这种方式学会输出该指令的）。

预览中的小组件还可以**反向回传消息**。在 iframe 内部，调用 `window.hermes.send('get-price eth')`（或使用声明式的 `<button data-hermes-send="get-price eth">`，无需编写脚本）即可将该提示词作为一轮用户对话提交给智能体，且过程在后台静默完成：对话记录中不会出现多余的气泡，小组件本身的更新就是可见的响应。不过这一轮交互仍然是真实存在的——它会唤醒智能体、遵循输入框的引导/排队（steer/queue）规则，并被持久化保存（类型为 `hidden`），因此在恢复会话或查询会话数据库时都会保留完整记录。提示词会自动去除首尾空白，长度上限为 500 个字符（`window.hermes.maxLength`），且每个画框每秒最多触发一次。系统不会静默截断或丢弃任何消息：`send()` 返回一个 Promise，当提示词成功送达对话输入框时兑现为 `{ ok: true }`；否则兑现为 `{ ok: false, error }`，其中 `error` 可能为 `too_long`（附带 `maxLength`）、`throttled`（附带 `retryAfterMs`）、`invalid` 或 `undelivered`（没有可见输入框接收该消息）。在界面上将小组件状态标记为已保存之前，请务必检查该返回值。

### 工具媒体渲染器——绘制自身工具生成的文件 [#tool-media-renderers]

一体化插件包（同时包含智能体工具与桌面端模块）可以自主决定 Desktop 如何展示**自身工具**生成的媒体文件。当助手回复通过 `MEDIA:` 行交付文件时，Desktop 会在前序对话记录中查找结果里最先提及该路径的工具调用。如果拥有该工具的插件已为该工具名称注册了渲染器，你的组件就会替换内置播放器：

```javascript
import * as sdk from "@hermes/plugin-sdk";
import { useEffect, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";

export default {
  id: "sound-fx", // the desktop half of the `sound-fx` package
  register(ctx) {
    // Older Desktops don't export the area: keep your old path there.
    if (typeof sdk.TOOL_MEDIA_RENDERER_AREA !== "string") return;

    ctx.register({
      id: "sound-card",
      area: sdk.TOOL_MEDIA_RENDERER_AREA,
      data: {
        tools: ["sound_fx_generate"], // a tool this package's plugin.yaml registers
        render: (props) => jsx(SoundCard, props),
      },
    });
  },
};

function SoundCard({ file, args, result, sessionId, fallback }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let live = true;
    file.resolveUrl().then(
      (url) => live && setSrc(url),
      () => live && setSrc(""),
    );
    return () => {
      live = false;
    };
  }, [file]);

  if (file.kind !== "audio" || src === "") return fallback; // the built-in player
  return jsxs("figure", {
    children: [
      jsx("figcaption", { children: args.prompt ?? file.name }),
      src && jsx("audio", { controls: true, src }),
    ],
  });
}
```

`render` 会接收以下参数：

| 属性（Prop）             | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file`                   | `{ path, name, kind, mime, resolveUrl() }`。`path` 是**后端**机器上的路径，与 `MEDIA:` 行中所写完全一致；切勿自行直接打开它。`resolveUrl()` 会返回一个当前窗口在本地或远程后端下均可加载的 URL：针对音频和视频返回支持分段流式传输（range-streaming）的路由，针对其他文件返回 Data URL（受宿主文件读取器大小上限约束），数据均从拥有该对话的后端读取。体积较大的文件（例如 3D 模型）建议通过你自己的 `plugin_api.py` 路由提供服务，并配合 `ctx.rest` 与 `path` 进行调用。 |
| `toolName`、`toolCallId` | 产生该文件的工具调用名称与调用 ID。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `args`、`result`         | 该工具调用的参数与结果负载（即工具返回的结果本身：可能是对象，也可能是字符串）。重新打开历史对话时会从历史记录中重建这些数据，因此读取字段时应做好防御性处理：`args` 可能携带用于展示的键（如 `context`、标签等），而实时场景下为 JSON 字符串的 `result` 在重建后可能会直接以解析后的对象形式传入。                                                                                                                                                                                                                             |
| `sessionId`              | 展示该文件的对话 ID（含义与指令中的 `sessionId` 相同），或为 `null`。                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `fallback`               | 该文件对应的内置播放器。对于你无需自定义绘制的内容，请返回它（或返回 `null`）。                                                                                                                                                                                                                                                                                                                                                                                                                                              |

宿主环境提供以下保障：

- **归属权取决于来源溯源，而非文件类型。** 只有你的插件包自身代码注册的工具才可被认领：即同一插件包的 `plugin.yaml` 插件中通过 `ctx.register_tool` 注册的原生工具，或你的可移植插件包所声明的 MCP 服务器提供的工具（末尾的 `*` 支持按前缀匹配，例如 `mcp__meshy__*`）。后端会按插件包上报确切的工具名称列表（`plugins.manage list` → `tools`，来自当前对话所属的后端与智能体），因此如果试图认领核心工具（`text_to_speech`）、其他插件的工具，或来自没有智能体模块的独立桌面端插件，都会被拒绝并在控制台输出警告。
- **其他所有内容均保留内置播放器：** 核心语音回复、其他工具生成的文件、用户上传的文件，以及并非由任何工具生成的路径都使用内置播放器。系统会将对话中最早在结果里完整提及该路径的成功调用视为生产者，因此后续执行的 `ls`、读取操作，或将该文件作为输入的插件工具都不会抢占归属权；原地重写文件也不会将其归属权转移给另一个工具。由用户最先指定的路径（例如用户上传的文件，或在提示词中直接输入的输出路径）没有工具生产者。失败的调用（无论是实时失败，还是历史结果中包含 `error` / `success: false`）绝不会被视作生产者。
- **故障安全回退：** 如果渲染器抛出异常或返回 `null`、插件被禁用、后端版本过旧而无法上报归属权，或工具对应的智能体模块尚未加载，均会自动回退到内置播放器。尚未连接的 MCP 服务器不拥有任何工具；当被认领的工具暂时没有归属方时，Desktop 会按有界退避策略（bounded backoff）定期重新读取归属信息，并在 `reload.mcp` 或插件列表发生变化后立即刷新，从而确保服务器就绪后卡片能够及时呈现。
- **仅本应用会将桌面端模块与插件包进行配对。** `.hermes-package.json` 标记文件由安装器与协调（reconcile）流程负责写入；如果纯桌面端插件仓库内自带了该文件，在安装时会被丢弃。
- **其他交互端保持不变。** 工具仍照常输出普通的 `MEDIA:` 行；CLI、TUI 以及各类消息平台会像以往一样正常交付文件。

在引入这一贡献区域之前，插件必须让模型自行输出 `::directive` 才能显示自定义卡片，这不仅需要编写 skill 指令，还会让非 Desktop 用户在界面上看到一行原始指令文本。有了媒体渲染器后，工具只需返回所有交互端都能识别的普通 `MEDIA:` 标签，仅在 Desktop 端自动将其升级为自定义展示。

### 挂载作用域的界面组件（`Contribute`）

`ctx.register` 用于注册**永久性**的界面贡献。如果某个外框控件的生命周期应当与屏幕上已有的组件绑定（例如页面自身的页眉控件在页面卸载时一并移除），请改用在其内部渲染 `<Contribute>`：

```javascript
import { Contribute, WORKSPACE_PAGE_HEADER_AREA } from "@hermes/plugin-sdk";

jsx(Contribute, {
  area: WORKSPACE_PAGE_HEADER_AREA,
  id: "my-page:switcher", // namespace with your slug
  children: jsx(MySwitcher, {}),
});
```

它会在挂载时自动注册，并在卸载时自动清理销毁。

对于页面页眉控件，请改用 `WorkspacePageHeaderControl`。它会根据页面的渲染位置自动选择放置方式：在工作区窗格中时，它会贡献到 `WORKSPACE_PAGE_HEADER_AREA`；在其他任何位置（例如分屏路由平铺块）中时，则会原地直接渲染其子元素。请将它放置在该控件需要内联显示的位置：

```javascript
import { WorkspacePageHeaderControl } from "@hermes/plugin-sdk";

jsx(WorkspacePageHeaderControl, {
  id: "my-page:switcher", // namespace with your slug
  children: jsx(MySwitcher, {}),
});
```

`WorkspacePageHeaderControl` 是本版本新增的 API。旧版 Desktop 构建并未导出该组件，而具名导入一个不存在的 SDK 导出项会导致插件模块无法加载。如果插件需要同时兼容旧版构建，请通过命名空间导入进行特性检测（先使用 `import * as sdk from '@hermes/plugin-sdk'`，再判断 `sdk.WorkspacePageHeaderControl ?? …`），或者继续沿用上文所示的原始 `Contribute` 写法。
### 侧边栏导航可见性与排序（`SIDEBAR_NAV_PREFS_AREA`）

插件通过**贡献偏好项**而非写入设置来隐藏或重新排序侧边栏的顶部导航行。核心会在渲染时合并所有 `sidebarNav.prefs` 贡献项，并将结果应用到原本要显示的行上；默认列表本身永远不会改变。

```ts
import { SIDEBAR_NAV_PREFS_AREA, type SidebarNavPrefsContribution } from "@hermes/plugin-sdk";

// Payload (`data`) of a sidebarNav.prefs contribution
interface SidebarNavPrefsContribution {
  hide?: string[]; // rows to drop
  order?: string[]; // rows to place first, in this order
}

ctx.register({
  id: "prefs",
  area: SIDEBAR_NAV_PREFS_AREA,
  data: {
    hide: ["cron"],
    order: ["capabilities", "new-session"],
  } satisfies SidebarNavPrefsContribution,
});
```

导航 ID 即各个导航行自身的 ID。核心行包括：`new-session`、`capabilities`、`messaging`、`artifacts`、`cron`（对应 `SidebarNavId` 类型；其中 `artifacts` 和 `cron` 仅在高级模式下渲染）。由插件贡献的行，其 ID 为其在 `SIDEBAR_NAV_AREA` 中**注册**的 ID，而 `ctx.register` 会为其加上命名空间 `${pluginId}:${id}`——例如，一个名为 `kanban` 的插件注册了 `{ id: 'kanban-nav', area: SIDEBAR_NAV_AREA }`，那么在 `hide`/`order` 中就需要用 `'kanban:kanban-nav'` 来指代这一行。

**仲裁规则。** 最终隐藏的行是所有贡献项中 `hide` 列表的**并集**（任何插件都不能取消隐藏其他插件隐藏的行；隐藏优先级高于排序），但 `capabilities` 除外：承载 Plugins 标签页的这一行是用户关闭插件本身的入口，因此它可以被移动，但永远无法被隐藏。贡献项按照注册表的区域顺序依次生效——即**`order` 值最小者优先，其次按注册顺序**——并且最先生效者的 `order` 胜出：后续贡献项只能对尚未放置的 ID 进行排序，未被任何 `order` 指定的行将保留其默认相对顺序，排在已指定顺序的行之后。未知的 ID 不会产生任何效果。

**卸载清理。** 贡献项驻留在注册表中，因此禁用或重新加载插件时会自动释放该贡献项，导航行会立即恢复原状——无需手动清理。这也是为什么不采用类似 `host.sidebar.hide()` 的命令式接口：`host` 是一个单例，无法追踪写入归属；持久化的偏好设置在插件卸载后仍会残留；而且两个插件还会互相覆盖对方的排序。

**持久化用户的选择**由插件自行负责，数据存放在插件自己的 `ctx.storage` 中：在 `register` 时读取已保存的偏好设置并贡献出去，此后每次编辑时执行“保存 + 释放 + 重新贡献”（使用相同的 `id` 重新注册即可替换原贡献项）。

```ts
// sidebar-manager: replaces `[data-sbm-off] { display:none }` + re-parenting <li>s
let dispose = () => {};
const apply = (prefs: SidebarNavPrefsContribution) => {
  dispose();
  dispose = ctx.register({ id: "prefs", area: SIDEBAR_NAV_PREFS_AREA, data: prefs });
};
apply(ctx.storage.get("navPrefs", {}));
// in the editor's onChange:
ctx.storage.set("navPrefs", next);
apply(next);
```

会话分组（Pinned、Recents、Cron jobs）不在控制范围内——此机制仅作用于导航行。

**在新版界面设计中**，相同的偏好设置会通过相同的 ID 应用于全局导航栏（global rail）：除了插件页面外，`capabilities`、`artifacts`（Library）和 `cron`（Routines）都是其中可移动的核心入口。Chats 和 Agents 始终位于导航栏最前端，而 Settings 固定在底部——这些区域在新版设计中承载了经典版中原本放在导航行之外的功能——因此偏好设置永远无法移动或隐藏它们；而 `new-session` 和 `messaging` 在新版导航栏中没有对应的按钮，因此会像其他未知 ID 一样不起作用。
## Host API

`host` 上的所有内容都可在插件的任何位置访问。状态 atom 是只读的——在处理函数中使用 `.get()` 读取，在组件中使用 `useValue(atom)` 订阅。

```ts
host.state.activeSessionId; // ReadableAtom<string | null>
host.state.awaitingResponse; // ReadableAtom<boolean>  true until the first assistant payload
host.state.busy; // ReadableAtom<boolean>  focused chat is working after a send
host.state.busyBySession; // ReadableAtom<Record<string, boolean>>  runtime id → mid-turn
host.state.focusedSessionId; // ReadableAtom<string | null>  (runtime id of the FOCUSED session — tile-aware; prefer for session.* RPC)
host.state.focusedSessionProfile; // ReadableAtom<string>  (owner profile of the focused chat — same value as `profile`)
host.state.focusedStoredSessionId; // ReadableAtom<string | null>  (durable id — navigation / session-list matching)
host.state.focusedUsage; // ReadableAtom<UsageStats | null>  (live streamed usage of the focused session, no RPC needed)
host.state.cwd; // ReadableAtom<string>
host.state.gateway; // ReadableAtom<string>  socket state ('idle' | 'connecting' | 'open' | …)
host.state.model; // ReadableAtom<string>
host.state.profile; // ReadableAtom<string>  the agent the plugin is used for (see below)
host.state.gatewayProfile; // ReadableAtom<string>  the agent the window's gateway socket is homed on
host.state.viewport; // ReadableAtom<{ width, height, narrow }>
```

`profile` 标识当前插件所服务的智能体：即当前聚焦对话的所属智能体、草稿所关联的智能体，或窗口自身的智能体。它会随焦点实时切换，`ctx.rest` / `ctx.socket` 也会指向同一智能体的后端。它并非 socket 所在的宿主智能体。一个后端为所有智能体提供服务，因此打开另一个智能体的对话时，socket 会保持在原位不变。需要将工作范围限定到特定 socket 的插件，应结合 `connectionId` 和 `gateway` 读取 `gatewayProfile`。插件的桌面端部分属于应用级，因此无论屏幕上当前显示哪个智能体，应用都只会运行一份插件实例。当某个智能体安装了不同版本时，Plugins 页面会给出提示，并提供“Use vX in the app”选项。

在两种外壳（shell）中，当宽度低于 640px 的侧边栏停靠阈值时，`viewport.narrow` 均为 `true`。新版界面在低于 1024px 时会将其自身的侧边栏和页面面板转为抽屉表单（sheet），这属于外壳界面（shell chrome）的行为，而非本契约的一部分；因此，根据 `narrow` 自适应布局的插件无论运行在哪个外壳中，看到的断点都是一致的。

`gatewayActivationEpoch` 是 SDK 的命名导出：`import { gatewayActivationEpoch } from '@hermes/plugin-sdk'`。它用于读取规范的激活计数器，每次选择活跃路由（包括同一智能体的源切换）时该计数器都会变化。请在执行异步操作前连同路由一起捕获 `const epoch = gatewayActivationEpoch()`，并在执行变更或发布 UI 前同时校验所捕获的路由以及 `gatewayActivationEpoch() === epoch`。此只读计数器并非凭证、权限授予，也不是持久化的 gateway 或会话标识。

`host.state.gateway` 表示的是 WebSocket 连接状态，而非对话轮次是否正在运行。当 socket 处于 `open` 状态时，某个会话可能正处于轮次执行中，而另一个会话则可能同时处于空闲状态。请根据**当前聚焦会话的**轮次忙碌状态（`host.state.busyBySession[sessionId]`，或该会话的 `view.$busy`）来禁用输入框或插件操作——切勿根据 `gateway` 或进程全局的忙碌标志来判断。

```ts
host.notify({ kind, message, title?, detail?, action? })  // toast; returns id
host.notifyError(error, fallbackMessage)                   // toast an error
ctx.os.notify({ title, body?, silent?, icon?, activate?, onActivate?, actions? })
                                           // native OS notification (attributed to your plugin)
ctx.os.openExternal(url)                   // OS default handler (browser, mail, spotify:) → Promise<boolean>
ctx.os.revealPath(path)                    // reveal in Finder / Explorer → Promise<boolean>
ctx.os.writeClipboard(text)                // system clipboard → Promise<boolean>
ctx.files.requestFolder()                  // the app's folder picker → { ok, folder: { id, name, path } | null }
ctx.files.readText(folder, 'notes/a.md')   // folder = 'data' or a granted folder's id; path is relative
ctx.pet.say(text, { id?, tone?, ttlMs? })   // line in the core pet's speech bubble → disposer
ctx.pet.clear(id?)                         // drop one line (or all of yours)
ctx.pet.visible                            // ReadableAtom<boolean> — is a pet on screen?
ctx.runAction('view.showBrowser')          // run a built-in app action → { ok: true } | { ok: false, reason, error }
ctx.listActions()                          // [{ id, label, category }] — the ids runAction accepts
host.navigate('/route')                    // hash-route navigation
host.openSession(id, { profile?, intent? }) // open a stored session core-style;
                                           //   profile: soft-swap to that profile's backend first
                                           //   intent: 'in-place' (default) | 'stack' | 'tab' | 'window'
host.newChat(profile?)                     // fresh chat draft, optionally in another profile
host.openWorkspace(id, { render, title?, minWidth?, onClose?, approvalScope? })
                                           // dock a plugin-rendered tab into the MAIN
                                           //   workspace zone and reveal it; returns a disposer.
                                           //   approvalScope: 'per-profile' (a room of several
                                           //   profiles) shows a per-profile approvals hint in
                                           //   the statusbar instead of the active profile's mode
host.paneVisibility(paneId)                // ReadableAtom<boolean> — is a contributed pane
                                           //   actually on screen (its zone's active tab)?
host.onEvent(type, fn)                     // gateway event stream ('*' = all); returns disposer.
                                           //   Calls made during register() are retired with the
                                           //   plugin; elsewhere prefer ctx.onEvent (always tracked)
host.logs(...)                             // tail an app log file
host.status()                              // one-shot system status snapshot
host.restartGateway()                      // restart the backend gateway
host.profileRoutes()                       // [{ profile, targetProfile, connectionId, mode }]
host.requestProfile<T>(route, method, params?, timeoutMs?, { spawnPriority? })   // registry-routed RPC; no foreground swap
host.requestProfile<T>(profile, method, params?) // legacy v1/local overload
host.request<T>(method, params?)           // active-gateway JSON-RPC — the real power
host.sessions.pin(storedSessionId, pinned?, index?)  // pin/unpin (default pinned=true); index = slot in Pinned;
                                           //   same store the row's ⇧-click / drop writes
host.sessions.reorder(ids)                 // replace the manual Recents order (what a drag persists); [] resets
host.sessions.reorderPinned(ids)           // permute the Pinned section (the pinned drag path)
host.sessions.setColor(storedSessionId, color | null)  // per-session colour override; null clears
host.skills.list(profile?)                 // every skill for the scope (Capabilities endpoints)
host.skills.setEnabled(name, on, profile?)  // enable/disable a skill — the Capabilities toggle
host.toolsets.list(profile?)               // toolsets + enabled state
host.toolsets.setEnabled(name, on, profile?)// enable/disable a toolset
host.profiles.list(scope?: ProfileScope)   // the profile list the profile rail reads
host.setProfileBackend({ plugin, profile, purpose?, prepare? | url, token })  // run a profile's backend yourself → { applied }
host.clearProfileBackend({ plugin, profile, beforeApply? })  // give it back to this computer's backend → { applied }
host.profileBackendFeatures                // { prepare, purpose, beforeApply }: what this build supports
host.pluginDecisions                       // READ-ONLY atom: this window's plugin on/off decisions (frozen copies)
host.i18n.registerAppLocale(id, { endonym?, rtl?, translations? })  // add a whole UI language (language pack); returns disposer
host.i18n.languageOptions()                // [{ id, endonym, rtl, source }] — what the language switcher lists
```

`host.request` 与应用自身使用的是同一套 JSON-RPC（涵盖 sessions、config、skills、cron、kanban 等）。`host.requestProfile` 接收来自 `host.profileRoutes()` 的描述符（descriptor），在不切换当前活跃对话或主机的情况下，将该 RPC 精准路由到对应的注册表源（registry source）与智能体。仅传名称的重载形式仅为纯本地或旧版拓扑保留；支持注册表的插件应传入描述符，以避免两个暴露了相同智能体名称的源发生冲突。

需要向另一个智能体建立连接的调用默认以后台优先级（background priority）拨号。当向该智能体的拨号失败后，在重连退避（reconnect backoff）期间，后台调用会快速失败（`Backend for "<profile>" is reconnecting; retry after it settles.`），而不会在每次轮询周期都重新拨号。当该调用本身是用户主动操作（例如保存、点击按钮、打开对话框）时，请传入 `host.requestProfile(route, method, params, undefined, { spawnPriority: 'foreground' })` 以便立即拨号。轮询和列表预热等操作则应保留默认的后台优先级。

`host.openWorkspace(id, { render, title?, minWidth?, onClose? })` 会将插件渲染的视图作为标签页停靠到**主工作区**——即会话平铺视图（session tile）与预览所使用的同一中央区域——并将其显示出来。使用相同的 `id` 再次调用会就地刷新内容并将该标签页重新置于前台，而不会打开重复的标签页。关闭标签页（通过标签页的关闭控件或 ⌘W）会销毁注册并触发你的 `onClose` 回调；该函数返回的 disposer 可用于以编程方式关闭标签页。请对其做特性检测（`typeof host.openWorkspace === 'function'`），在较旧的桌面端构建版本上回退到常规的贡献面板（contributed pane）——Agents 插件的群聊室就是参考实现（可用时接管主窗口，否则使用面板内视图）。

`host.setProfileBackend()` 可将单个智能体路由到你的插件在本机运行的后端（通常位于回环代理之后的一个沙盒环境中）。应用会先通过原生对话框向用户确认：对话框中会列出你的插件名称和智能体名称，说明对话将“在此计算机上”运行，并以插件自述的形式展示可选的 `purpose`（单行文本，最多 160 个字符）。该方法仅接受 `http://127.0.0.1`、`localhost` 或 `[::1]` 地址，并会拒绝已连接到远程主机或正通过其他插件运行的智能体。当用户拒绝时，返回的 Promise 会 resolve 为 `{ applied: false }`。
- 为已在运行的后端传入 `url` 和 `token`，或者传入 `prepare` 以便仅在用户同意后才启动它：应用会先弹出确认提示，等待 `prepare()` 返回 `{ url, token }`，随后直接切换而不再重复询问。在此之前，智能体会一直保持在当前计算机的后端上。点击取消绝不会调用 `prepare`；如果该函数抛出异常，则不会发生任何更改，且错误会继续向上传播。
- 钩子函数（`prepare`、`beforeApply`）最长可运行 10 分钟。在其运行期间，消息输入框和消息队列会暂存待发送的消息。如果钩子在 10 分钟后仍未返回，暂存将被解除，消息随后会发送到智能体当前仍在使用的后端。用户的确认结果会保留 5 分钟：当钩子超过 5 分钟才返回时，应用会在切换前再次向用户确认一次。
- 切换时，仅该智能体的对话会在所有已打开的窗口中就地重新连接；每个窗口都会停留在其当前显示的智能体上。连接到另一台机器的窗口会保持原样，即使它上面显示的智能体与该智能体同名也是如此。智能体侧栏会将其标记为 Sandboxed，应用会为其列出当前计算机上的智能体，并停止从该智能体的主目录中复制桌面插件。
- `host.clearProfileBackend()` 会在经过同样的确认流程后将该智能体路由回原后端。可传入 `beforeApply` 以便在切换间隙停止你的后端（并清除核心中的 `profiles_run_elsewhere` 标记）：应用会先向用户询问，等待 `beforeApply()` 完成，然后直接切换回去而不再重复询问。原本拥有独立本地条目（已保存的 SSH 设置）的智能体也会恢复该条目。
- 应用仅在智能体被路由到你的后端或带有相关标记期间，才会跳过该主目录中的桌面插件。切换回来之后，该主目录会重新归属于当前计算机，并像其他任意智能体一样被读取：其中发现的桌面插件会被复制出来并加载，而 Hermes 自身的后端也会使用它的 `config.yaml`、钩子（hooks）、定时任务（cron jobs）和技能（skills）。如果你的沙箱能够写入该主目录，请在其内部将 `plugins/` 和 `desktop-plugins/` 设为只读权限，并将沙箱能写入该目录的其他任何内容都视为用户自身后端将会信任的输入。
- 只要核心的 `profiles_run_elsewhere/<profile>.json` 标记中指定了某个智能体，应用就会拒绝在当前计算机上启动它，从而确保路由丢失时以安全失败（fail closed）的方式处理。
- 当智能体的连接断开时，应用会向该智能体路由上的 `GET /api/plugins/<plugin>/status` 发起查询。对于计划内的状态转换，请返回 `{ "state": "starting" | "restarting" | "stopping" }`，并在后端恢复后返回 `"running"`：此时状态栏和消息输入框会显示“Restarting sandbox…”，而不是离线状态。因重启或切换而中断的请求会等待后端恢复，且仅在二次执行不会重复产生副作用时才会重新发送：即该请求尚未写入套接字（socket）、它是应用可重复执行的读取操作（`session.resume`、`session.history`），或者它携带了 `submission_id` 或 `input_id`。其他任何请求都会像没有插件时一样因连接错误而失败，且不会被重新发送。任何其他响应均视为失败。在没有计划内状态转换的情况下，连接无响应（心跳超时）的请求不会被重新发送：其调用方将直接收到错误。
- 消息输入框会避免将消息发送到即将下线的后端。在切换期间（`"starting"`、`"stopping"`），消息会保留在输入框中，直到智能体切换到新后端为止。切换期间，输入框也不会接收 `host.composer.submit` 或通过它发送的其他请求：此时既不会发送也不会排队任何内容，不过只要输入框可见，该调用仍会返回 `true`。在 `"restarting"` 期间，消息会在对话队列中等待，并在后端恢复后发送，因此请仅在同一个后端带着原有会话恢复时才上报 `"restarting"`。

可通过 `typeof host.setProfileBackend === 'function'` 和 `host.profileBackendFeatures` 进行特性检测。

`host.paneVisibility(paneId)` 返回一个只读的响应式 atom，当插件贡献的面板（pane）确实显示在屏幕上时，其值为 `true`：即存在于布局树中、未被关闭或隐藏、所在区域未最小化，且占据其所在区域的当前激活标签页插槽（独立占据自己区域的单个面板也算在内）。参数 id 为带插件作用域的面板 ID，格式为 `<pluginId>:<paneId>`。每个 id 对应的 atom 都会被记忆化缓存（memoized），因此在渲染过程中调用它是安全的。你可以用它来确保仅在面板可见时才注册配套 UI——在经典外壳（classic shell）中，Agents 插件的 Cronjobs 面板就是参考实现：当 Bots 面板占据侧边栏标签页时它会进行注册，而当用户切回 Sessions 标签页时则会注销。在较旧的桌面端版本上请进行特性检测（`typeof host.paneVisibility === 'function'`），并回退到始终注册的行为。

`host.profileRoutes()` 会盘点当前连接注册表（connection registry）中每一个已注册的来源。按需连接的 SSH 来源会在不打开隧道的情况下暴露一个无凭据的 `default` 种子路由，使插件能够成为首个拨号连接它们的调用方；SSH 的 `remoteProfile` 仍会作为该路由的后端 `targetProfile`。`connectionId` 是注册表中的路由身份标识；可将其与 `profile` 配对用于键名和持久化存储。端点、令牌、SSH 主机/密钥以及其他原始连接字段绝不会跨越插件 IPC 边界。`profile` 是用于发起请求的来源本地路由；`targetProfile` 是该路由所服务的后端 Hermes 智能体。当某个路由显式映射到另一个后端智能体时（例如 SSH `remoteProfile` 覆盖配置或旧版按智能体区分的 URL 别名），两者会有所不同。这种区分既保留了后端身份标识，又不会暴露连接机密信息。

智能体形态的插件同样拥有一等方法：`profiles.list`（返回每个智能体及其以 `last_session` 表示的最近一次对话；传入 `include_sessions: false` 可跳过按智能体执行的数据库探测；传入 `preferred_session_ids: { profileName: sessionId }` 可针对每个智能体对一个固定会话执行精确的、带存在性校验的查询——每个具名条目都会新增一个 `preferred_session` 摘要，用于将隐藏行和压缩谱系解析到其当前活跃末端，若该 id 已明确不存在则为 `null`；较旧的 Gateway 会忽略该参数并省略该字段）以及 `profiles.create`（支持 `name`、`description`、`clone_from`、`clone_all`、`no_skills`、`soul`，以及可选的 `model` + `provider` 固定配置）——它们是控制面板 `/api/profiles` REST 路由对应的 WebSocket 孪生接口。
`host.state.busy` 表示当前聚焦对话的实时轮次状态（思考中与流式输出中）。`host.state.awaitingResponse` 从消息发送起一直保持为 `true`，直到收到首个助手负载（payload）为止。两者都会跟随用户当前实际正在查看的对话——当某个会话平铺块持有焦点时跟随该平铺块，否则跟随主工作区对话（与状态栏繁忙脉冲指示器读取的信号相同）。在组件中可按如下方式订阅：

```javascript
const busy = useValue(host.state.busy);
```

如需获取 token 级别的详细信息，请使用 `host.onEvent` 监听相关事件（`message.start`、`message.delta`、`message.complete`）。

`host.onEvent` 会流式推送实时的 Gateway 事件（消息增量、会话生命周期、工具活动）。监听器之间相互隔离——你的监听器中抛出的异常不会影响应用的消息分发。每个 `host` 入口都是异步安全的：内部辅助函数抛出的同步异常（例如在普通浏览器中缺少桌面端桥接）都会转化为你的 `.catch()` 可以捕获的 rejection，而绝不会导致错误边界（error-boundary）崩溃。

#### 实时工具进度 — `tool.progress` [#tool-progress-event]

在工具调用运行期间，如果 MCP 服务器发送了 `notifications/progress`（这是 MCP 规范中的进度通道；Hermes 会在每次 `tools/call` 时通过发送 `_meta.progressToken` 来启用该通道），它就会以 `tool.progress` 事件的形式到达渲染进程。原生工具行会在其计时器旁将其显示为 `42% · <message>`；插件也可以渲染自己的视图：

```javascript
ctx.onEvent("tool.progress", ({ session_id, payload }) => {
  // payload: { tool_id, name, progress, total, percent, message }
  if (payload.name.startsWith("mcp__meshy__"))
    showRefineProgress(payload.tool_id, payload.percent, payload.message);
});
ctx.onEvent("tool.complete", ({ payload }) => clearRefineProgress(payload.tool_id));
```

| 字段       | 类型             | 含义                                                                     |
| ---------- | ---------------- | ------------------------------------------------------------------------ |
| `tool_id`  | `string`         | 调用 ID；与该次调用的 `tool.start` / `tool.complete` 中的 `tool_id` 相同 |
| `name`     | `string`         | 已注册的工具名称（`mcp__<server>__<tool>`）                              |
| `progress` | `number`         | 服务器返回的原始进度值                                                   |
| `total`    | `number \| null` | 服务器返回的总量（当其发送了该值时）                                     |
| `percent`  | `number \| null` | 当设置了 `total` 时为 `0`–`100`（四舍五入并限制在区间内），否则为 `null` |
| `message`  | `string \| null` | 服务器返回的进度消息                                                     |

每次调用的事件都会被节流至最多每 500 毫秒一次；首次更新以及达到 `total` 的那次更新一定会送达。这些进度事件不会被存入对话记录中，因此重新打开会话时只会显示已完成的行。

`ctx.os` 是经过精选封装的操作系统入口——插件触及应用窗口外部的所有方式都集中在这一命名空间下，并归属到你的插件名下。`ctx.os.notify` 会发送一条**原生操作系统通知**——使用的是与应用自身的审批/轮次提醒相同的 Electron 通知管线。它仅在用户未停留在 Hermes 前台时触发（应用在后台运行或未获得焦点）；当用户正在查看应用时，请使用 `host.notify` 发送应用内轻提示（toast）。用户可以在“设置 ▸ 通知 ▸ 插件通知（Plugin notifications）”中按设备将其静音，且来自同一插件的重复通知会被节流，因此请将其作为真正值得关注事件的信号，而不是日志来使用。

富媒体展示与激活跳转（扩展了原有的 `ctx.os` 入口）：

```ts
ctx.os.notify({
  title: "New match found",
  body: "Someone matched your signal",
  icon: "/abs/path/to/icon.png", // Electron Notification icon
  // Body click → focus Hermes + navigate. Same vocabulary as OS deep links:
  activate: "hermes://index-network/intent/1",
  // or: activate: '/index-network/intent/1'
  // or: activate: { path: '/index-network/intent/1' }
  onActivate: () => focusLocalState("1"), // optional renderer callback
  actions: [
    { id: "open", label: "Open", activate: "hermes://index-network/intent/1" },
    { id: "dismiss", label: "Dismiss", onAction: () => dismiss("1") },
  ],
});
```

`activate` 兼容深度链接（deeplink）：`hermes://index-network/intent/1` 与哈希路径 `/index-network/intent/1` 会解析到同一个应用内路由（且相同的 `hermes://…` URL 也可作为操作系统深度链接使用）。操作按钮仅在已签名的 macOS 构建版本上渲染；在其他平台上点击通知正文仍然可以触发激活。页面跳转仅在用户点击时发生——绝不会仅因后台事件而自动触发。

其他入口（`openExternal`、`revealPath`、`writeClipboard`）在对应能力不可用时（如较旧的桌面端外壳或普通浏览器环境）会解析为 `false` 而不是抛出异常——请根据返回值进行分支判断，而不要去探测底层桥接是否存在。
### 文件 — `ctx.files` [#plugin-files]

`ctx.files` 是插件在运行 Desktop 的计算机上访问文件的唯一受许可途径。插件只能访问两类文件夹：

- **插件自身的数据文件夹**（句柄为 `'data'`）：为插件私有，始终可用，无需提示授权。适用于存放体积过大、不适合放入 `ctx.storage` 的缓存、索引和导出文件。
- **用户授予的文件夹**：调用 `ctx.files.requestFolder()` 会打开应用自带的文件夹选择器（标题为你的插件名称，你无法更改其提示文案）。应用会为你的插件跨重启记住该授权，并在 **功能 → 插件 → 文件夹访问**（Capabilities → Plugins → Folder access）中对应的插件条目下列出，用户可随时在此撤销授权。卸载插件会清除其所有授权。

每次调用都需要指定一个文件夹句柄和**相对于该文件夹**的路径。应用的主进程会检查每一次调用：`..`、绝对路径、盘符以及解析后指向文件夹外部的符号链接都会被直接拒绝（绝不进行规范化处理），且 Hermes 自身数据目录中的任何内容（包含 `config.yaml`、`.env`、认证信息和智能体的 Hermes 主目录，以及包含所有插件数据和授权记录的应用数据目录）均不可访问。包含 Hermes 数据或位于 Hermes 数据内部的文件夹（无论采用何种路径形式：绑定挂载、macOS firmlink、WSL 共享或 `\\localhost\C$` 共享均算在内）、密钥文件夹（如 `~/.ssh`）或内核文件系统（如无论挂载在何处的 `/proc`）完全无法被授予访问权限；应用会向用户说明原因。系统仅读写普通文件：管道、设备或硬链接文件都会被拒绝；如果在应用检查与打开文件的间隙文件被替换为链接，系统也会拒绝访问而不是跟随该链接。

```ts
// First run: ask once, remember the handle.
let vault = (await ctx.files.folders())[0];
if (!vault) {
  const picked = await ctx.files.requestFolder();
  if (!picked.ok || !picked.folder) return; // cancelled, refused, or an older app
  vault = picked.folder;
}

const listing = await ctx.files.list(vault.id, "notes"); // { ok, entries: [{ name, path, isDirectory }], truncated }
const note = await ctx.files.readText(vault.id, "notes/a.md"); // { ok, text, size, mtimeMs }
await ctx.files.writeText(vault.id, "notes/b.md", "# B\n", { exclusive: true }); // refuses to replace a file
await ctx.files.rename(vault.id, "notes/b.md", "c.md"); // same folder only
await ctx.files.trash(vault.id, "notes/c.md"); // OS trash, recoverable
await ctx.files.readDataUrl(vault.id, "img/cover.png"); // { ok, url: 'data:image/png;base64,…' }
await ctx.files.stat(vault.id, "notes/a.md"); // { ok, exists, isDirectory?, size?, mtimeMs? }
await ctx.files.writeText("data", "index.json", JSON.stringify(index));
await ctx.files.release(vault.id); // give the folder back
```

所有成员方法均不会抛出异常。`dataFolder` 为字符串 `'data'`；`folders()` 返回一个解析为 `{ id, name, path }` 数组的 Promise（当应用未提供该接口时返回空数组）；`release(id)` 在成功归还文件夹授权时解析为 `true`，否则为 `false`。其余所有成员方法均解析为 `{ ok: true, … }` 或 `{ ok: false, error, message }`，其中 `error` 的取值包括：`invalid-path`、`outside-folder`、`protected`、`not-granted`（权限已被撤销，或属于其他插件的文件夹）、`folder-missing`、`folder-changed`（已授权的文件夹被移动或替换：请重新请求授权）、`not-found`、`exists`、`is-directory`、`not-a-directory`、`not-a-file`、`binary`、`too-large`、`sensitive-file`（即使位于已授权的文件夹内，`.env`、SSH 密钥及类似敏感文件也会被拒绝访问——无论使用操作系统视为相同名称的何种拼写形式——且无法被重命名或移入回收站）、`io-error` 或 `unavailable`（不包含该接口的应用构建版本：可使用 `ctx.files?.…` 进行特性检测）。限制：文本读写最大支持 4 MiB，Data URL 最大支持 16 MiB，目录列表最多返回 10,000 个条目。超出限制的读取会被直接拒绝，绝不会截断。执行写入操作前，其父文件夹必须已存在。

路径位于运行 Desktop 的本地计算机上，而非远程后端。如需操作后端的文件，请通过插件的 `ctx.rest` 路由进行。

### 宠物气泡 — `ctx.pet` [#pet-bubble]

核心宠物（即 petdex 吉祥物，无论是在应用窗口内还是弹出为独立系统窗口）都带有一个对话气泡。`ctx.pet` 允许插件在气泡中显示一行简短文本，因此你无需在应用 DOM 中查找宠物元素，也不必在其上方自行浮动叠层：

```ts
register(ctx) {
  // Shows "DeepSeek ¥12.40 left" over the pet for 8 s, labelled "Pet Wallet".
  const dispose = ctx.pet.say('DeepSeek ¥12.40 left', { id: 'balance', ttlMs: 8000 })

  // Same id → replaces the line in place (a refreshed balance, a countdown).
  ctx.pet.say('DeepSeek ¥11.90 left', { id: 'balance' })

  // Tones: 'info' (default), 'wait' (clock glyph), 'error' (alert glyph).
  ctx.pet.say('Codex 5h quota at 90%', { id: 'quota', tone: 'wait' })

  dispose()              // remove early, or
  ctx.pet.clear('quota') // by id, or ctx.pet.clear() for all of yours

  // No pet on screen? Fall back to your own status-bar chip or pane.
  const visible = ctx.pet.visible.get()
}
```

```ts
interface PluginPet {
  say(
    text: string,
    options?: { id?: string; tone?: "info" | "wait" | "error"; ttlMs?: number },
  ): () => void;
  clear(id?: string): void;
  visible: ReadableAtom<boolean>;
}
```

宿主为你提供的保障，无需你自行处理：

- **纯文本。** 系统会自动剥离控制字符和双向文本覆盖字符（bidi overrides），将空白字符折叠为单行，并将文本长度限制在 120 个字符以内。文本以纯文本节点渲染；任何标记语法都会按字面显示。
- **标明来源。** 插件名称（来自插件清单）会显示在该行文本上方，方便用户区分你的插件消息与宠物自身的话语。
- **短暂显示。** 每行文本会在 `ttlMs` 后过期（默认 6 秒，限制在 1–30 秒范围内）。使用相同的 `id` 再次调用 `say` 可持续更新或保持某条数值的显示。每个插件最多同时存在 3 条活跃文本（超出时最早的条目会被淘汰），气泡会显示所有插件中最新的一条文本。
- **频率限制。** 每个插件每 10 秒最多调用 10 次 `say`；超出的调用会被丢弃并在控制台输出警告，同时返回一个空操作（no-op）的清理函数。
- **核心状态优先。** 当智能体遇到错误或正在等待用户输入时，核心状态气泡优先显示；待该状态清除后，你的文本会重新显示（如果尚未过期）。
- **遵循用户的宠物设置。** 如果尚未领养宠物或宠物功能已关闭，则不会显示任何内容。你可以通过 `ctx.pet.visible` 对此进行分支判断。
- **随插件一同清理。** 禁用、卸载或热重载插件时，该插件当前仍在显示的所有文本都会被移除。

在应用窗口内，该气泡仅用于显示插件文本（应用自身会直接展示智能体的状态）。在弹出的悬浮窗口中，插件文本与核心状态文本共用同一个气泡。该悬浮窗口是一个独立窗口，不会加载任何插件代码；主窗口会将活跃文本连同宠物的其余状态一并发送给它。

宠物上的指针交互（拖拽、Shift 点击弹出、点击悬浮窗）由宿主完全接管，不提供插件钩子。如需提供交互操作，请使用命令面板命令、状态栏项或你自己的面板。

### 运行应用操作 — `ctx.runAction` [#run-app-actions]

应用自身的命令——即绑定到键盘快捷键和命令面板背后的那些命令——可以通过 ID 来执行。插件调用的就是快捷键触发的同一个处理函数，因此即使用户在**设置 ▸ 快捷键**（Settings ▸ Keyboard Shortcuts）中重新绑定（或解绑）了该快捷键，对你的插件也不会产生任何影响：

```ts
import { TITLEBAR_AREAS } from '@hermes/plugin-sdk'
import { jsx } from 'react/jsx-runtime'

register(ctx) {
  ctx.register({
    id: 'browser',
    area: TITLEBAR_AREAS.right,
    render: () => jsx('button', { onClick: () => ctx.runAction('view.showBrowser'), children: 'Browser' })
  })

  // Results are values, never exceptions.
  const result = ctx.runAction('nav.settings')
  if (!result.ok) console.log(result.reason, result.error)

  // Discover what is allowed (labels are localized, same as the shortcuts panel).
  for (const { id, label } of ctx.listActions()) console.log(id, label)
}
```

```ts
interface PluginContext {
  runAction(id: PluginAppActionId): PluginRunActionResult;
  listActions(): Array<{ id: PluginAppActionId; label: string; category: string }>;
}

type PluginRunActionResult =
  | { ok: true }
  | { ok: false; reason: "unknown" | "denied" | "unavailable"; error: string };
```

仅允许调用视图和导航类操作。`PluginAppActionId` 是其类型联合；`PLUGIN_APP_ACTIONS` 则是运行时的同一份列表：

| ID | 功能说明 |
| --- | --- |
| `view.showBrowser` | 切换浏览器面板 |
| `view.showFiles` | 显示文件浏览器 |
| `view.toggleSidebar` | 切换左侧边栏 |
| `view.toggleRightSidebar` | 切换右侧边栏 |
| `view.toggleReview` | 切换审查（Git）面板 |
| `view.toggleStatusbar` | 切换状态栏 |
| `view.findInPage` | 打开页内查找 |
| `composer.focus` | 聚焦输入框 |
| `session.new` | 开始新对话 |
| `session.focusSearch` | 聚焦会话搜索 |
| `conversation.scrollPageUp` / `conversation.scrollPageDown` | 将对话记录向上/向下滚动一页 |
| `nav.commandPalette` | 切换命令面板 |
| `nav.settings`, `nav.profiles`, `nav.capabilities`, `nav.messaging`, `nav.artifacts`, `nav.cron`, `nav.agents` | 打开对应页面 |
| `keybinds.openPanel` | 打开**设置 ▸ 快捷键**（Settings ▸ Keyboard Shortcuts） |

其余任何操作都会被拒绝：对于确实存在但未列入上述名单的应用操作（归档、置顶、切换智能体 / 模型 / 推理模式、终端、新建窗口、打开文件夹、HUD、关闭标签页等），返回 `{ ok: false, reason: 'denied' }`；对于不存在的 ID，返回 `reason: 'unknown'`。无论哪种情况，操作都不会执行，并会记录一条 `[plugin:<id>] runAction: …` 警告。`reason: 'unavailable'` 表示持有这些处理函数的应用外壳（app shell）尚未挂载（处于极早期启动阶段；可由用户操作触发重试），或者该操作在当前窗口界面中不生效：例如，在没有状态栏的新版外壳中调用 `view.toggleStatusbar` 时，会返回 `unavailable`，而不会报告一次没有任何变化的切换。破坏性和高权限操作（删除会话、退出登录、审批、更改模型/提供商、更新、退出应用）均不属于插件可运行的应用操作。

在较旧版本的宿主上请使用特性检测：`ctx.runAction?.('view.showBrowser')`。
### 预览页面脚本 — `ctx.preview` [#preview-page-scripts]

`ctx.preview.executeJavaScript(code)` 会在当前聚焦会话的预览 Browser 标签页中运行 `code`（与 `drive_preview` 和预览导览使用的是同一个访客运行器），并返回该脚本的完成值。由于该页面可能是用户已登录的页面，在其中运行的脚本能够读取用户的会话状态。因此该能力默认关闭，并由**应用**对每次调用进行仲裁：

1. **声明权限。** 插件的默认导出需列出该能力：

   ```js
   export default {
     id: "page-tools",
     name: "Page Tools",
     capabilities: ["preview.executeJavaScript"],
     register(ctx) {
       ctx.register({
         area: PALETTE_AREA,
         id: "title",
         data: {
           id: "pageTools.title",
           label: "Copy page title",
           run: async () =>
             ctx.os.writeClipboard(String(await ctx.preview.executeJavaScript("document.title"))),
         },
       });
     },
   };
   ```

   未声明该能力的插件在每次调用时都会被直接拒绝；既不会弹出询问，也不会执行任何代码。

2. **由用户按源（origin）授权。** 在某个页面源上首次调用时，应用会弹出一个系统级对话框，注明插件名称与目标源（`https://mail.example.com`）。选择 _Allow on this site_ 会持久化保存该插件对该源的授权；选择 _Don't allow_（或按 Esc）会在本次应用运行期间拒绝该请求，并在下次启动时重新询问。已授予的权限会列在 **Capabilities → Plugins** 中对应插件的那一行，每个源均可单独撤销；撤销后再次访问该源时会重新询问。
3. **仅限 Web 源。** 仅支持 `http(s)://host[:port]`；`about:blank`、`data:` 和 `file:` 页面会被拒绝，因为这些页面无法将授权限定到单一站点。
4. **在页面内二次校验源。** 脚本在页面内部的 `window.location.origin` 守卫之后运行，因此如果在授权检查与实际执行之间发生页面跳转，调用会被拒绝，而不会在另一个站点上执行。

```js
ctx.preview.isAvailable(); // declared AND a live Browser page in this window (not consent)
await ctx.preview.executeJavaScript(code);
// rejects: undeclared · 'No preview page is open.' · non-web origin ·
//          '<Plugin> is not allowed to run scripts on <origin>.' · page changed origin
```

请仅通过这一入口访问预览页面。查询或创建 `<webview>`（`document.querySelector('webview')`）会绕过权限声明与用户授权，并导致目录的 `desktop surface` lint 检查失败（`preview guest reach`）。弹出为独立窗口的 Browser 窗口不会建立此桥接。

### 桌面外观设置 — `host.settings`

`host.settings` 是受官方支持的入口，用于访问插件可与原生 Settings 页面共享的一小部分桌面端本地外观偏好设置。每个键都直接绑定到 Settings 页面自身使用的 store atom 与 setter，因此插件写入与用户在对应控件上点击一次完全等价：写入立即生效，通过该偏好现有的存储架构持久化，且以最后一次写入为准（之后没有任何插件“独占”该值，调用 `set` 也无需任何清理操作）。

```ts
type DesktopSettingValues = {
  'backdrop.v1': boolean
  chatTextScale: 90 | 100 | 110 | 125 | 150 | 175 // percent; Appearance → Chat Text Size
  'composerPopout.gesturesEnabled': boolean
  'intro-splash.v1': boolean
  'reasoning.collapsedByDefault': boolean
  sessionListDensity: 'compact' | 'comfortable' | 'detailed'
  tabStripDefault: 'auto' | 'always' | 'never'
}
host.settings.get<K extends DesktopSettingKey>(key: K): DesktopSettingValues[K]
host.settings.set<K extends DesktopSettingKey>(key: K, value: DesktopSettingValues[K]): void
host.settings.subscribe<K extends DesktopSettingKey>(key: K, fn: (value: DesktopSettingValues[K]) => void): () => void
```

```ts
register(ctx) {
  host.settings.set('sessionListDensity', 'detailed')

  // subscribe emits the current value now, then after every native or plugin write.
  const dispose = host.settings.subscribe('backdrop.v1', enabled => { /* … */ })
  // Teardown rule: `host` is a module singleton and cannot tell which plugin
  // subscribed, so YOU retire the listener — otherwise it outlives a disable/reload.
  ctx.onDispose(dispose)
}
```

`chatTextScale` 表示用户的聊天文字大小（默认 `110`）。它通过宿主的 `--chat-text-scale` CSS 变量按比例缩放对话记录和输入框文字（及其行高），因此需要更大或更小阅读字号的插件或主题只需设置与用户选择相同的预设值；窗格几何尺寸、行间距和窗口外框（chrome）仍由核心层掌控。该配置仅接受六个预设值：非预设数值（例如 `112`、`'125'`）会直接抛出异常，而不会自动吸附到相近值，以免拼写错误静默重置用户的字号。与此处的所有键一样，它代表用户偏好，而非插件强制覆盖：仅应在你的 UI 中响应明确的用户操作时写入（切勿在 `register` 中写入），并通过读取或订阅来适配你自己的渲染效果。

```ts
const dispose = host.settings.subscribe("chatTextScale", (pct) => setMyFontScale(pct / 100));
ctx.onDispose(dispose);
```

仲裁机制：上述白名单是封闭的。未知的键或超出该键类型范围的值会**同步**抛出异常（`Unsupported desktop setting: …` / `Invalid value for desktop setting: …`），且不会写入任何内容——`host.settings` 从不直接操作 `localStorage`，因此无法绕过 store 的 schema 或迁移逻辑。若需兼容旧版 Desktop 构建，请对 `host.settings` 进行特性检测。

以下项目刻意**不**作为设置键提供，原因如下：

| 所需能力 | 替代方案 | 不提供原始键的原因 |
| --- | --- | --- |
| 快捷键映射（`hermes.desktop.keybinds`） | `KEYBINDS_AREA` 扩展点贡献 | 直接写入原始映射会覆盖所有其他插件的快捷键；扩展区域会按插件合并，并在插件卸载时一并清理 |
| 当前活动主题 / 模式记录 | `THEMES_AREA`（注册主题，由用户自行选择） | 主题选择按窗口/Agent 区分，并由应用仲裁，而非扁平化的单一偏好 |
| `pluginDecisions`（桌面插件开关状态） | 应用的 Plugins 标签页（只读视图为单独的 SDK hook） | 允许一个插件切换另一个插件的启用状态会导致插件间相互干扰 |
| 聊天/输入框宽度、轮次间距、会话行几何尺寸 | 暂无——这些项只有在成为核心 Appearance 偏好设置后才会开放为键（聊天宽度：#55287） | 布局由宿主掌控；若允许插件拥有几何布局契约，会导致每个主题都变成布局契约 |
| `toolView.technical`、`embed-mode`、`titlebarAppActions`、`translucency.v2`、`user-bubble-transparency.v1`、`hermesDesktop.zoom.*` | 待各个 store 完成审计后作为后续键开放 | 其中部分设置会驱动主进程或窗口外框；在允许插件写入前，每项都需要单独的守卫机制与归属权审查 |

迁移指南——对于目前通过执行 `localStorage.setItem('hermes.desktop.sessionListDensity', id)` 并随后触发 `window.dispatchEvent(new StorageEvent('storage', …))` 来唤醒应用 store（`readSimpleKey`/`writeSimpleKey`、`readBoolKey`/`writeBoolKey`）的 `hermes-appearance-hub`：

```ts
// before
localStorage.setItem("hermes.desktop.backdrop.v1", String(on));
window.dispatchEvent(
  new StorageEvent("storage", { key: "hermes.desktop.backdrop.v1", newValue: String(on) }),
);
// after — the store notifies its own subscribers; no synthetic StorageEvent
host.settings.set("backdrop.v1", on);
host.settings.set("sessionListDensity", id); // was hermes.desktop.sessionListDensity
host.settings.set("tabStripDefault", id); // was hermes.desktop.tabStripDefault
host.settings.set("reasoning.collapsedByDefault", on); // was hermes.desktop.reasoning.collapsedByDefault
host.settings.set("composerPopout.gesturesEnabled", on);
host.settings.set("intro-splash.v1", mode !== "off"); // replaces clicking #setting-field-appearance.intro-splash
```

读取操作应改为 `host.settings.get(key)`；原本在 Settings 页面的 intro-splash 开关上挂载的 `MutationObserver` 应改为 `host.settings.subscribe('intro-splash.v1', fn)`（并将返回的清理函数传入 `ctx.onDispose`）。`prompt-snippets` 会读取 `localStorage.getItem('hermes.desktop.keybinds')` 来备份其快捷键——这正对应上表中的快捷键映射一项：请通过 `KEYBINDS_AREA` 贡献默认值，并将用户的自定义覆盖保存在 `ctx.storage` 中，而不是写入应用的全局映射表。

### 类型化的能力桥接 — `host.skills`、`host.toolsets`、`host.profiles`、`host.pluginDecisions`

```ts
type ProfileScope = undefined | null | string | { connectionId?: null | string; profile?: null | string }

host.skills.list(profile?: ProfileScope): Promise<SkillInfo[]>
host.skills.setEnabled(name: string, enabled: boolean, profile?: ProfileScope): Promise<{ ok: boolean; name: string; enabled: boolean }>
host.toolsets.list(profile?: ProfileScope): Promise<ToolsetInfo[]>
host.toolsets.setEnabled(name: string, enabled: boolean, profile?: ProfileScope): Promise<{ ok: boolean; name: string; enabled: boolean }>
host.profiles.list(scope?: ProfileScope): Promise<{ profiles: ProfileInfo[] }>
host.pluginDecisions: ReadableAtom<Record<string, boolean>>   // get() / subscribe() / listen() — no set()
```

这些接口封装了 **Capabilities 页面自身调用的同一组 `api/*` 模块函数**（`GET /api/skills`、`PUT /api/skills/toggle`、`GET /api/tools/toolsets`、`PUT /api/tools/toolsets/<name>`、`GET /api/profiles`），并附带该页面的 Agent 作用域限定逻辑。省略 `profile` 时，操作作用于应用全局当前激活的 Agent；传入名称或 `{ connectionId, profile }` 路由对象，则可在不切换前台 Agent 的情况下配置另一个 Agent。此处并未新增额外仲裁：所有这些调用原本就已经可以通过 `host.request` 访问——其核心价值在于类型安全与 Agent 作用域支持，因此请停止直接调用底层的 `window.hermesDesktop.api`。

`host.pluginDecisions` 镜像了应用的插件启用/禁用映射表（插件 id → `true`/`false`；缺失某个 id 表示用户尚未做出选择，此时适用插件自身的 `defaultEnabled`）。该对象**在设计上为只读**：提供 `set()` 会允许一个插件随意切换另一个插件的启用状态——这正是典型的“插件互相干扰功能”——而且 `host` 是一个模块单例，无法识别调用方是哪个插件，也就无法将写入操作限制在调用方自身的 id 上。不仅在类型定义中如此，该对象在运行时也完全没有 `set` 方法，并且它提供的每一个值（`get()`、`.value`、传给 `subscribe`/`listen` 回调的参数）都是**冻结副本（frozen copy）**——向其中赋值会抛出异常，而不会泄露并污染应用读取和持久化的映射表。启用/禁用插件的控制权保留在应用的 Plugins 标签页中；可通过 `host.navigate('/capabilities?tab=plugins')` 跳转至该页面。

清理机制：这些操作方法都是由用户触发的离散动作，写入的也是页面所写入的同一份后端状态，因此操作完成后不会留下任何插件专属状态，也无需额外清理。不过，在 `host.pluginDecisions` 上调用 `subscribe()` 会返回一个清理函数（disposer）——请使用 `ctx.onDispose` 注册它，以确保插件被禁用或重载时能够停止监听。

迁移示例（better-capabilities）：

```ts
// before                                                  // after
desktopApi({ path: '/api/skills' })                        host.skills.list()
desktopApi({ path: '/api/skills/toggle', method: 'PUT',    host.skills.setEnabled(name, enabled)
  body: { name, enabled } })
desktopApi({ path: '/api/tools/toolsets' })                host.toolsets.list()
desktopApi({ path: `/api/tools/toolsets/${name}`,          host.toolsets.setEnabled(name, enabled)
  method: 'PUT', body: { enabled } })
desktopApi({ path: '/api/profiles' })                      host.profiles.list()
JSON.parse(localStorage.getItem(                           host.pluginDecisions.get()
  'hermes.desktop.pluginDecisions.v2'))                    ctx.onDispose(host.pluginDecisions.subscribe(fn))
localStorage.setItem('hermes.desktop.pluginDecisions.v2')  // declined — host.navigate('/capabilities?tab=plugins')
row.querySelector('[data-slot="switch"]').click()          // same: the app's Plugins tab owns the toggle
```
### 插件字符串 — `ctx.i18n.register` [#plugin-strings]

插件会自带语言包，并在 React 中通过 `usePluginI18n(id)` 读取，在其他位置则通过 `ctx.i18n.t` 读取；解析顺序依次为当前激活的语言环境、你的 `en` 语言包，最后是键名本身。两种界面外壳（shell）对部分概念的用词有所不同（经典版使用 Bots、Profiles、Gateways、Cron jobs、Sessions；新版设计使用 Agents、Machines、Routines、Chats —— 参见桌面端 `DESIGN.md` 术语表）。如果你的文案用到了这些名词，请注册一个 `redesign` 覆盖层，其中仅包含用词不同的字符串；新版界面会按语言环境将其合并覆盖到你的语言包之上，经典版则原样读取你的语言包，若某语言环境缺失某个键，会回退到同一界面外壳用词下的英文版本。如果不提供覆盖层，插件在两种界面下的文案表现一致。

```ts
ctx.i18n.register(
  { en: { title: "Bots", count: (n) => `${n} bots` }, ja: { title: "ボット" } },
  {
    redesign: {
      en: { title: "Agents", count: (n) => `${n} agents` },
      ja: { title: "エージェント" },
    },
  },
);
```

`usePluginI18n` 会在界面外壳切换时触发重渲染，就像切换语言环境时一样；`ctx.i18n.t` 则在调用时读取当前界面外壳。Agents 插件（`src/plugins/hermes-bots`、`redesign-wording.ts`）是这一机制的参考实现。

### 语言包 — `host.i18n.registerAppLocale` / `ctx.i18n.registerAppLocale`

`ctx.i18n.register` 用于本地化你自己的插件字符串，而**语言包**恰恰相反：它为整个应用——包括所有核心标签、对话框和提示——新增（或扩展）一种语言，例如让波兰语用户看到完整的波兰语桌面端。注册语言包时传入的是一个部分词表，系统会将其合并覆盖到该语言 ID 对应的内置词表之上（若是新语言，则覆盖到英文词表之上）；语言包未涵盖的条目会逐键回退，绝不会直接显示原始键名。注册后，语言切换器会立即以该语言的自称（endonym）列出它（不显示国旗——语言不等同于国家），`<html dir>` 会跟随 `rtl` 设置变化，而 `display.language` 仍保持用户此前的选择：注册语言包不等于选中该语言。

```ts
export default {
  id: "hermes-lang-pl",
  register(ctx) {
    // Attributed to this plugin and dropped on unload/disable.
    ctx.i18n.registerAppLocale("pl", {
      endonym: "Polski",
      englishName: "Polish", // search-only
      rtl: false,
      translations: {
        // Nested like en.ts…
        common: { save: "Zapisz", cancel: "Anuluj" },
        // …or flat dotted keys (what a .desktop.yaml pack flattens to).
        "catalog.results": "{0} wyników",
      },
    });
  },
};
```

```ts
host.i18n.registerAppLocale(id, { endonym?, englishName?, rtl?, translations? }): () => void
host.i18n.languageOptions(): LanguageOption[]   // bundled ∪ registered ∪ backend i18n.languages
```

当英文词条是一个**函数**项（``results: n => `${n} results` ``）时，语言包只需提供一个包含按参数顺序排列的位置占位符（`{0}`、`{1}` 等）的普通字符串，合并过程会自动将其包装为相同的调用形式。完整的键集合发布在 `locales/_keys.desktop.json` 中（可在 `apps/desktop` 中运行 `pnpm run i18n:keys` 重新生成并提交；CI 会将该文件与 `en.ts` 锁定同步），`hermes plugins validate` 正是依据此文件来校验语言包的 `<lang>.desktop.yaml`。

对于无法直接获取 `ctx` 的代码，可以调用等价的 `host.i18n.registerAppLocale`；它会返回一个清理函数（disposer），将其传给 `ctx.onDispose` 即可。建议优先使用 `ctx` 形式。

如果语言包同时包含核心（Python）和 TUI 字符串，则完全**不需要编写桌面端代码**：只需在 `plugin.yaml` 中声明 `provides_locales: [pl]`，并提供 `locales/pl.yaml`、`pl.tui.yaml` 和 `pl.desktop.yaml`，Gateway 就会通过 `i18n.catalog {lang, surface: 'desktop'}` 提供该桌面端文件；当 `display.language` 指定该语言时，应用会将其拉取到同一注册表（来源标记为 `backend`），并在切换 Agent 时重新拉取。

## 数据层 — React Query + nanostores

插件共享应用唯一的 `QueryClient` 实例，因此插件查询的缓存、去重、轮询和失效行为与核心页面完全一致——切勿自行手写轮询请求循环。

```javascript
import {
  useQuery,
  useMutation,
  useQueryClient,
  atom,
  computed,
  useValue,
} from "@hermes/plugin-sdk";

function MyPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ["my-plugin", "items"],
    queryFn: () => host.request("my.list", {}),
  });
  // …
}
```

对于触发器与其面板之间（或轮询循环中）共享的状态，请使用 `atom` / `computed`——这与 `host.state` 所用的原语相同。在真正渲染该值的叶子组件中使用 `useValue` 进行订阅。若需从 React **外部**（例如收到 `ctx.socket` 数据帧时）使查询失效，可导入共享的 `queryClient`：

```javascript
import { queryClient } from "@hermes/plugin-sdk";

ctx.socket("/events", () => {
  queryClient.invalidateQueries({ queryKey: ["my-plugin", "items"] });
});
```

## UI 组件库与主题

直接导入应用内置的真实组件，让你的 UI 天生具备原生质感：

> `Button`, `Input`, `Textarea`, `Select*`, `Switch`, `Checkbox`,
> `SegmentedControl`, `Tabs*`, `Dialog*`, `ConfirmDialog`, `DropdownMenu*`,
> `ContextMenu*`, `Popover*`, `Tip`/`Tooltip*`, `Badge`, `Kbd`/`KbdGroup`,
> `SearchField`, `ScrollArea`, `Separator`, `Skeleton`, `GlyphSpinner`, `Loader`,
> `EmptyState`, `ErrorState`, `CopyButton`, `StatusDot`, `LogView`, `Codicon`,
> `DecodeText`。

`DecodeText` 的 `loop` 属性现已改为显式开启——默认只解码一次并保持结果，因此对于需要持续乱码闪烁的进度展示界面，请显式传入 `loop`。

此外还提供以下辅助工具：`cn`（类名合并）、`icons.*`（应用内置的 Lucide 图标集）、`haptic`、`profileColor` / `profileColorSoft`（确定性的身份标识配色）、时间格式化函数 `relativeTime` / `fmtDateTime` / `fmtDayTime` / `coarseElapsed`、`useI18n`（本地化文案支持——让你的插件保持可翻译性）以及 `evaluateRuntimeReadiness`。

**请使用主题变量设置样式，切勿硬编码颜色。** 插件面板默认已置于应用的编辑器背景之上——不要修改背景色，其余元素请一律使用 CSS 变量：`var(--ui-text-secondary)`、`var(--ui-text-tertiary)`、`var(--ui-text-quaternary)`、`var(--ui-stroke-secondary)`、`var(--ui-accent)`。若使用 Canvas 绘图，可通过 `getComputedStyle(canvas).getPropertyValue('--ui-accent')` 一次性解析这些变量。这正是插件能够随所有主题自动换肤的原因。
## 为插件提供后端

如果你的插件需要服务端逻辑，可以附带一个 Python `plugin_api.py`，并通过 `ctx.rest` / `ctx.socket` 访问它——这是一个**从设计上**就限定在插件自身命名空间内的通道。

### 一个包，双端 SDK [#one-package-both-sdks]

同时需要桌面 UI **和** Agent 端代码（Python 插件、后端路由、技能）的功能，不必拆成两个相互依赖的安装包来分发。只需在 Agent 插件包内放入一个 `desktop/plugin.js`。当该插件包落入任意本地 `plugins/` 根目录（默认主目录或某个 Agent 的目录）时，Electron 主进程会将桌面端部分复制到 `$HERMES_HOME/desktop-plugins/<id>/`，并在旁边写入 `.hermes-package.json` 标记文件；渲染进程随后会通过与独立磁盘插件完全相同的加载管线将其载入（同样支持热重载）：

```
~/.hermes/plugins/<id>/           # ONE installable folder
├── plugin.yaml                   # the agent half: tools, hooks, commands
├── skills/…
├── dashboard/
│   ├── manifest.json             # { "name": "<id>", "api": "plugin_api.py" }
│   └── plugin_api.py             # backend routes → /api/plugins/<id>/
└── desktop/
    └── plugin.js                 # the desktop half: panes, commands, ctx.rest
```

`desktop/plugin.js` 这部分本质上就是一个普通的磁盘插件——遵循相同的契约、相同的导入方式，也能通过相同的 `ctx.rest('/…')` 访问旁边的 `plugin_api.py`。将 `plugin.js` 放在插件包根目录同样有效，其行为与独立安装一致：根目录的 `plugin.js` 优先级高于 `desktop/plugin.js`，此时整个插件包目录都会被复制作为桌面端部分（排除 `.git` 和 `__pycache__`）。包内不得包含符号链接，且体积必须小于 64 MB，否则不会执行任何复制。
安装、分享或移除该功能都只需操作这一个文件夹：当源 `plugin.js` 发生变化时（通过 `hermes plugins update` 或 **Rescan**），应用根目录下的副本会自动更新；当原插件包文件夹被移除时，副本也会随之删除。正是这份副本使桌面端能力成为**应用级**特性：无论有多少个 Agent 安装了该插件包，桌面端副本始终只存在一份，也不会在用户切换 Capabilities 的 Agent 选择器时忽隐忽现。渲染进程本身从不直接扫描 `plugins/` 目录。标记文件中记录了插件包名称及其来源（目录 sidecar 或 Git 远程仓库），Plugins 页面上的 **Install here** 按钮正是据此将 Agent 端部分安装到另一个 Agent 的主目录中。复制操作会先在目标位置旁暂存，再重命名就位，因此即使复制中途被打断（例如短暂的文件锁或复制过程中崩溃），也不会留下残缺不全的文件夹；若残留的 `desktop-plugins/<id>/` 既没有标记文件也没有 `plugin.js`，它会被视为此类损坏残留，并在下次 **Rescan** 时被替换；而没有标记文件但*确实*包含 `plugin.js` 的文件夹，则是你手动安装的独立插件，永远不会被覆盖。

#### 开发统一插件包

应用加载的是 `desktop-plugins/<id>/` 中的**副本**，而不是你的源插件包。对于已安装的插件包（目录来源、Git URL、`file://` 路径），只有当其桌面端部分的任意文件与副本不一致、或 `plugin.yaml` 的版本号发生变更，并且触发了检查请求（在 **Capabilities → Plugins** 中点击 **Rescan**、通过应用执行安装/更新、或重启应用）时，副本才会刷新——在此之前，直接就地编辑 `~/.hermes/plugins/<id>/desktop/plugin.js` 不会在界面上产生任何变化。因此，开发时请改用符号链接的方式将检出目录链接到 `plugins/` 中：

```bash
ln -s ~/src/my-plugin ~/.hermes/plugins/my-plugin
```

以链接方式接入的插件包，其副本会被标记为 `"linked": true`。应用会监听该检出目录中的 `desktop/plugin.js`；每次保存都会（按文件内容而非修改时间 mtime，因此 `git stash pop` 同样会触发）重新同步副本并热重载插件。目录来源和 Git 来源的安装包在每次扫描时也会以相同方式比对整个桌面端部分，只不过实时文件监听仅对链接模式生效。

当副本与源码不一致时，`hermes plugins doctor <path-or-id>` 会发出警告，并指明它检测到的副本路径：

```text
WARN: Desktop runs a stale copy of desktop/plugin.js (~/.hermes/desktop-plugins/my-plugin);
your edits are not loaded. Refresh it with Capabilities → Plugins → Rescan …
```

出于有意为之的安全设计，两个启用开关仍然各自独立，且默认均为**关闭**：桌面端部分默认以显式启用（opt-in）方式交付——它会出现在 **Capabilities → Plugins** 列表中，但在用户手动开启前保持禁用状态——这与 Python 端在 `config.yaml` 中受 `plugins.enabled` 门控（即下述安全边界）的设计相对应。在用户明确开启之前，将插件包放入 `~/.hermes/plugins` 不会在任何层面自动生效。当后端部分关闭时，桌面端部分会优雅降级——`ctx.rest` 只会返回错误，而不会导致崩溃。

:::note
该副本位于桌面应用运行所在的本机上。连接远程后端时，远程主机上的 `~/.hermes/plugins` 无法作为本地文件系统访问——只有本地安装的插件包才能通过这种方式提供桌面端部分。面对远程后端时，安装弹窗会像对待纯桌面插件仓库一样，将桌面端部分单独克隆到 `desktop-plugins/`。如果某个插件包的 Agent 端部分已安装在远程主机上，但本机尚未克隆其桌面端部分，则它在 Plugins 页面上的桌面端状态会显示为 **unavailable (remote backend)**（而非待复制状态），鼠标悬停提示会引导你使用 **Install from Git** 并勾选 Desktop 目标。
:::

### 通过安装链接分发 [#install-link]

发布你的插件仓库（包含 Agent 端、桌面端或双端），并使用 `hermes://` 协议生成链接——只需在你的网站或 README 中放置一个普通超链接即可：

```html
<a href="hermes://plugin/install?repo=owner/repo&enable=1">Install in Hermes</a>
```

用户点击后会看到一个确认弹窗（显示仓库 ID、源码链接，以及对仓库所含内容的探测结果），并在实际安装任何内容前自行选择要安装的组件——深层链接（deep link）永远不会静默自动安装。附加 `force=1` 可替换已有安装；开发版构建使用 `hermes-dev://`。完整链接参数说明请参阅[一键安装链接](../user-guide/features/plugins.md#one-click-install-links-desktop)。

### Python 端

桌面插件复用了 Dashboard 插件的后端挂载机制。只需将后端代码放入常规 Hermes 插件的 `dashboard/` 子目录中，并在 `manifest.json` 中声明即可：

```
~/.hermes/plugins/<id>/
└── dashboard/
    ├── manifest.json      # { "name": "<id>", "api": "plugin_api.py" }
    └── plugin_api.py      # exports `router = APIRouter()`
```

```python
# plugin_api.py
from fastapi import APIRouter

router = APIRouter()

@router.get("/board")
async def board():
    return {"items": ["one", "two", "three"]}

@router.post("/action")
async def action(body: dict):
    return {"ok": True, "received": body}
```

路由会挂载在 `/api/plugins/<id>/` 路径下（如 `GET /api/plugins/<id>/board` 等）。后端代码运行在 Gateway 进程内部，因此可以直接从 `hermes-agent` 代码库中导入模块（如 `persistence_assembly`、`hermes_cli.config` 等）。完整的后端参考请参阅[扩展 Dashboard → 后端 API 路由](../user-guide/features/extending-the-dashboard.md#backend-api-routes)——两者的挂载方式完全一致。

:::caution[Python 后端有独立的启用门控]
在桌面的 **Capabilities → Plugins** 面板中启用插件属于渲染进程侧的选择；它**不会**导入 Python 代码。只有当插件位于 `config.yaml` 的 `plugins.enabled` 白名单中（且不在 `plugins.disabled` 中）时，用户插件的 `plugin_api.py` 才会被导入。项目级插件（`./.hermes/`）永远不会自动导入 Python 代码。这是一项有意设置的安全边界，而非疏漏（GHSA-mcfc-hp25-cjv7）。
:::

#### 响应来自 Python 端的请求 —— `ctx.onRequest` [#plugin-requests]

插件的 TOOL 有时需要让桌面端执行操作并返回结果（例如驱动嵌入式编辑器、读取插件绘制的面板状态）。此时 Python 端会调用 `ctx.request_client(session_id, name, payload, timeout=60)`（参见[构建 Hermes 插件](./plugins/index.md)中的“Asking your desktop half”一节）；后端会向正在查看该对话的窗口**逐个**发送专属于**你的**插件的 `plugin.request`，每个窗口再将其路由至你注册的处理函数：

```javascript
register(ctx) {
  if (typeof ctx.onRequest !== 'function') return // older host
  ctx.onRequest('canvas.run', async request => {
    // request: { payload, sessionId, windowShowsSession, windowServesProfile, signal, decline }
    if (!request.windowShowsSession) return request.decline()
    return await runOnMyCanvas(request.payload, request.signal) // JSON → the Python call's return value
  })
}
```

- 只有你自己的 Python 端能够触达你注册的处理函数：后端会为请求盖上发送方的插件 ID 印记，桌面应用则按加载你时使用的 ID 查找对应的处理函数。
- 返回（或 resolve）的值必须支持 JSON 序列化；该值即为 `request_client` 的返回值。抛出异常时，调用端会收到带有错误信息的 `PluginClientRequestError(reason="failed")`。
- 单次调用最多只会在一个窗口中运行你的处理函数：如果某窗口返回 `request.decline()`（或者没有注册对应名称的处理函数，例如该处桌面端插件处于关闭状态），请求会顺延传递给下一个窗口。运行 `hermes chat` 的终端始终会拒绝请求。一旦所有窗口都拒绝，Python 端会立即收到 `reason="unanswered"`，而无需等到超时。如果某个窗口在收到请求**之后**断开连接，它可能仍在执行该请求，因此调用不会继续传递给其他窗口，而是直接以 `reason="unanswered"` 结束。
- 当该对话属于你 `ctx.rest` 所指向的 `(connection, profile)` 时，`windowServesProfile` 为 `true`；而仅当满足前者**且**当前窗口正在显示该对话时，`windowShowsSession` 才为 `true`。请拒绝 `windowServesProfile` 为 `false` 的请求，以免后台配置（profile）的对话操作到前台配置的数据。
- 当 Python 端停止等待（例如当前轮次已中止或超时时间已到），或者当前窗口切换到另一个配置或 Gateway（此时 `ctx.rest` 会指向新目标）时，`signal` 会触发中止；此时你的返回值已不再被读取，因此请停止后续工作，并在每次执行 `ctx.rest` 写入前检查 `signal.aborted`。
- 没有任何响应的情况（没有已连接的窗口、所有窗口均拒绝、轮次已中止、或超过截止时间）在 Python 端均表现为 `reason="unanswered"`。请求永远不会向重新连接的窗口重放。

#### 向桌面端推送事件

你的后端运行在 Gateway 进程内，因此可以通过应用的全局事件流向自己的桌面端推送更新——这与 `host.onEvent` 订阅的是同一个事件流：

```python
from hermes_cli.plugin_events import broadcast_plugin_event

broadcast_plugin_event("rss-reader", "feed.updated", {"count": 3})
# → event "plugin.rss-reader.feed.updated" reaches every connected desktop client
```

```javascript
// register(ctx): the subscription is retired with the plugin
host.onEvent("plugin.rss-reader.feed.updated", ({ payload }) => refreshFeeds(payload));
```

`broadcast_plugin_event(plugin_id, event, payload=None)`：在线路上传递的事件名固定为 `plugin.<plugin_id>.<event>`。`plugin_id` 为你的目录名称（匹配 `[a-z0-9_-]{1,64}`，不含点号——它构成命名空间，因此无法拼出其他插件的事件名）；`event` 是**不带前缀**的点分事件名（如 `"feed.updated"`，而非 `"plugin.rss-reader.feed.updated"`），各分段仅允许 `[A-Za-z0-9_-]`，因此传入 `""`、`"../x"` 或 `"a..b"` 会直接抛出 `ValueError`，避免桌面端监听一个永远无人发出的事件名。`payload` 是一个 JSON 字典（省略时默认为 `{}`），作为事件的 `payload` 字段送达；与所有全局事件一样，该数据帧携带 `session_id: ""`。投递采用发后即忘（fire-and-forget）机制（卡住的客户端会被跳过，绝不会阻塞你的处理函数）。事件最终送达的目标取决于调用所在的进程：

| 调用方所在进程 | 送达目标 |
| --- | --- |
| 桌面端所连接的进程——即本地桌面端附着的宿主 Gateway，或远程 `hermes serve`：`plugin_api.py` 路由、插件斜杠命令，以及 Agent 轮次中的工具和钩子 | 连接到该进程的每一个桌面窗口 |
| `dashboard.turn_isolation` 计算宿主子进程（隔离轮次中的工具/钩子） | 通过宿主管道转发至其父进程，再送达每一个已连接的桌面窗口 |
| stdio TUI（终端中的 `hermes`） | 该终端对应的客户端 |
| `hermes chat`、定时任务（cron）、`hermes plugins validate`，或没有任何桌面窗口连接的 Gateway | 无接收方——该进程没有附着任何桌面客户端；此次调用会记录一条日志并作为空操作（no-op）跳过 |

请优先使用此接口，而非直接导入 `tui_gateway.server` 内部实现；若需要按连接定制 payload 的插件作用域数据帧，`ctx.socket('/events')` 依然是功能更丰富的入口。

迁移示例（rss-reader）：移除 `~/.hermes/rss-reader/commands.jsonl` 队列、`GET /commands` 接口以及每 3 秒一次的 `ctx.rest('/commands')` 轮询——Python 端在原本入队的位置改用 `broadcast_plugin_event('rss-reader', 'feed.updated', payload)`，桌面端则在 `register(ctx)` 内用 `host.onEvent('plugin.rss-reader.feed.updated', fn)` 替代定时器。
### 从插件中调用

```javascript
register(ctx) {
  // REST — namespace-relative path.
  const load = () => ctx.rest('/board')                 // GET /api/plugins/<id>/board
  const act  = () => ctx.rest('/action', { method: 'POST', body: { go: true } })

  // Live twin — a WebSocket to your own namespace.
  const stop = ctx.socket('/events', frame => {
    queryClient.invalidateQueries({ queryKey: [ctx.source, 'board'] })
  })
}
```

`ctx.rest` 具备 Agent 感知能力，且会拒绝路径遍历（`..`），因此你无法通过它访问其他插件的 API 或核心路由。`PluginRestOptions` 的类型为 `{ method?, body?, upload?: { filename, contentType?, bytes }, timeoutMs? }`。

`ctx.socket` 会在被释放（dispose）前采用退避策略自动重连。**在 OAuth 远程连接上它会退化为空操作（no-op）**（一次性 WebSocket 票据由核心层统一管理）——请将 socket 视为轮询的加速器，而绝非替代品。无论如何，每个使用方都需要准备轮询兜底方案，因为任何 socket 连接都可能断开。

其认证方式取决于后端类型：Token 模式的远程后端会收到与应用自身 socket 相同的 `?token=` 查询凭据；**本地主机**（无静态 Token）则使用 `ctx.rest` 调用所携带的原生授权凭据（native grant）进行认证。Desktop 主进程会为当前活跃的 Agent 签发该授权凭据，并将其作为请求头附加到该次拨号连接中，因此它绝不会出现在你的代码可见的 URL 中。该授权凭据绑定到你的插件命名空间以及对应 Agent；如果该插件在该 Agent 上处于禁用状态，Gateway 会拒绝此次协议升级（启动 Agent 的设置不会应用到此处）。运行在其插件宿主（plugin host）中的辅助 Agent 插件则会收到 HTTP 501，因为该宿主目前尚未支持 WebSocket。

关于 socket 何时放弃重连（届时你的轮询兜底方案将成为唯一的数据源）：

- **持续重试**：当 Desktop 尚无法解析 Gateway 连接或尚未能签发授权凭据，或者连接拨号无法打开时，会以最高 30 秒的抖动退避时间持续重试。客户端无法区分协议升级被拒与 Gateway 正在重启、排空或重新拉起的状态，因此 socket 会在任意时长的重启期间持续重试，并在 Gateway 恢复响应后重新连接。
- **连续 5 次后停止**：如果遇到不会自行恢复的拒绝情况，则在连续失败 5 次后停止重试：包括 Desktop 因权限原因（不安全的 Gateway 控制路径或 Agent 主目录）拒绝签发授权凭据，或者你的后端接受 socket 连接后立即将其关闭。只要 socket 成功保持打开状态，该计数就会重置。
- **重新启动**：当活跃连接或 Agent 发生变化时，会以全新计数重新启动；当视图重新挂载时也是如此。切换 Agent 还会迁移活跃中的 socket：Desktop 会关闭绑定到旧 Agent 的连接、丢弃仍在为其签发的授权凭据，并为新 Agent 发起拨号。

对于全局 Gateway 数据（而非你自己的命名空间），请改用 `host.request`（JSON-RPC）和 `host.onEvent`（Gateway 事件流）。

## 设置、启用状态与存储

每个插件——无论是否启用——都会列在 **Capabilities → Plugins** 中，用户可以在此处实时切换其开关（无需重启应用）、打开其所在文件夹或重新扫描。插件自身的偏好设置则应放在 **Settings → Plugins**（参见[插件设置页面](#plugin-settings-pages)）中。用户的选择会被记住：

- 尚未做出选择 → 使用插件自身的 `defaultEnabled`（默认为 `true`）。设置 `defaultEnabled: false` 可发布一个默认关闭的可选插件，直到用户手动开启后才会激活。
- 明确的选择 → 会被持久化保存并在重启后继续生效。已禁用的插件会保持禁用状态——请勿试图绕过它；这是用户主动关闭了你的插件。

使用 `ctx.storage` 持久化插件自身的状态，它按插件命名空间隔离（`hermes.plugin.<id>.*`），因此插件之间无法互相读取或覆盖数据：

```javascript
ctx.storage.set("lastTab", "board");
const tab = ctx.storage.get("lastTab", "summary");
ctx.storage.remove("lastTab");
```

对于文件操作（例如知识库、笔记文件夹、导出文件），请使用 [`ctx.files`](#plugin-files)：包含你自己的数据文件夹以及用户授权给你的文件夹。

## 内置插件

插件也可以随源码树内置发布在 `apps/desktop/src/plugins/<id>/plugin.tsx`（默认导出一个 `HermesPlugin`）。它会在启动时由 `discoverBundledPlugins()` 自动发现——无需手动引入，无需修改注册表——并且与磁盘插件遵循完全一致的清单展示与实时启用/禁用契约。仅有两点区别：

1. 它会经过应用的 Vite 构建流程，因此你可以直接编写**真正的 JSX**，并通过 `@hermes/plugin-sdk` 别名导入 SDK。
2. 它仍然受 lint 规则限制，仅允许导入 `@hermes/plugin-sdk` 和 `react`——禁止引用 `@/…` 应用内部模块。

目前核心源码树中并未内置任何桌面端插件；发布的应用程序保持精简，示例则存放在配套仓库 [`hermes-example-plugins`](https://github.com/NousResearch/hermes-example-plugins) 中。

## 安全模型

已加载的插件会在渲染进程域（renderer realm）中作为 ESM 模块执行，并拥有**完整的应用权限**——包括 React 单例、完整的 SDK（`host.request` Gateway RPC、`ctx.rest`、存储、`navigate`）以及 `window.hermesDesktop` 原生桥接接口（文件、Git、终端、安装操作）。加载器提供的隔离**仅限于错误隔离**：插件不会导致应用崩溃（贡献点设有错误边界，监听器彼此隔离，抛出异常的 `register()` 会被回滚并在该插件行上报告错误），但插件能做到应用本身能做的一切。插件存储命名空间只是一种约定，并非安全隔离墙。

这对于**本地**来源是可以接受的——磁盘上的文件本就可以在你的机器上运行代码——因此磁盘加载入口仅会加载由你（或你的 Agent）编写的本地文件。对于通过[目录](../user-guide/features/plugin-catalog.md#trust-model)安装的插件，信任来源于准入审核——由人工审查过确切的锁定提交（pinned commit）——并辅以两道防线：准入时的 `desktop surface` lint 检查，以及加载器的导入白名单（仅允许 `@hermes/plugin-sdk` 和 `react*`；任何其他静态或动态 `import`，包括 `https:` URL，都会导致加载失败）。这两者都不属于沙箱机制。除此之外，访问应用外部用户数据的入口还设有额外的门控：`ctx.preview.executeJavaScript` 需要声明权限并获得用户按源（per-origin）的同意（参见[预览页面脚本](#preview-page-scripts)）。文件访问同样遵循这一规则：目录插件应通过 [`ctx.files`](#plugin-files) 进行读写，而不是直接调用原始的 `window.hermesDesktop` 文件桥接接口。`ctx.files` 在主进程中强制执行边界限制，因此使用它的插件（或其处理的不可信文本，例如来自模型的笔记名称）无法越出用户授权的文件夹范围；而原始桥接接口没有此类限制，这也是目录审核要求使用 `ctx.files` 的原因。未来的远程来源入口在落地前必须建立真正的隔离边界（iframe/worker + CSP + 权限门控）；切勿将当前这套流水线视为信任边界。

## 常见陷阱

- **磁盘插件无法解析 JSX。** 文件是以未编译状态加载的——请使用 `jsx()` / `jsxs()`（或 `React.createElement`），不要使用 JSX 语法。（内置插件会经过构建流程，因此可以使用 JSX。）
- **仅解析三个模块标识符：** `@hermes/plugin-sdk`、`react`、`react/jsx-runtime`。任何其他导入都会在加载阶段直接报错。
- **切勿硬编码颜色**（`#000`、`black`、`rgb(...)`）。保持背景默认，所有样式均使用主题变量（`var(--ui-*)`）。
- **只引用你已导入的内容。** 忘记导入的组件（例如 `StatusDot`）会在渲染时触发 `ReferenceError`——请仔细检查 `jsx()` 调用中的每个标识符是否都出现在导入语句中。
- **在事件处理函数中使用命令式方式读取状态**（`$atom.get()`），切勿从渲染闭包中读取——否则在高频事件下会读到过期的值。仅在真正渲染该值的叶子组件中使用 `useValue` 订阅。
- **Canvas 面板必须通过 `ResizeObserver` 追踪其容器尺寸**并同步调整 canvas 大小（修改 width/height 属性，而不仅仅是 CSS）——因为面板尺寸会频繁变化。
- **不要使用 `host.request` 以高于数秒一次的频率轮询；** 优先使用 `host.onEvent` / `ctx.socket`，并交由 React Query 进行去重。
- **裸露的全局对象不会被宿主追踪。** `window.setInterval`、`window.addEventListener` 或你手动追加的 `<style>` 标签——宿主根本感知不到它们，因此它们在禁用插件和每次热重载后都会继续残留（ES 模块无法被卸载；热编辑循环会导致活跃副本不断叠加）。请使用 `ctx.setTimeout` / `ctx.setInterval` / `ctx.addEventListener`，并将其他所有资源清理逻辑挂载到 `ctx.onDispose`。模块作用域的状态也需由你自己负责重置。
- **模块求值有 10 秒的超时限制。** 永不落定的顶层 `await`（例如等待尚未启动的 Gateway）会以 `import timed out` 导致加载失败，而不是阻塞整个插件扫描；请把等待逻辑放到 `register()` 内部执行。
- **一个 ID 对应一个文件。** 如果两个文件夹导出相同的 `id`（例如在统一包副本旁边又单独安装了一份），加载时将按文件夹名称顺序“先到先得”；后加载的那个会在 Capabilities ▸ Plugins 的对应行中显示 `duplicate id`。
- **`ctx.socket` 在 OAuth 远程连接上是空操作。** 请务必准备轮询兜底方案。
## 参考

### SDK 导出概览

| 类别 | 导出项 |
| --- | --- |
| 宿主（Host） | `host` (`.state.*`, `.settings`, `.notify`, `.notifyError`, `.navigate`, `.onEvent`, `.logs`, `.status`, `.restartGateway`, `.request`, `.composer`, `.spellcheck`, `.sessions`, `.skills`, `.toolsets`, `.profiles`, `.pluginDecisions`) |
| 插件契约 | `HermesPlugin`, `PluginContext`, `PluginContribution`, `PluginStorage`, `PluginFiles`, `PluginFolder`, `PluginFileEntry`, `PluginFilesResult`, `PluginOs`, `PluginPet`, `PetSayOptions`, `PetMessageTone`, `PluginAppActionId`, `PluginAppActionInfo`, `PluginRunActionResult`, `PLUGIN_APP_ACTIONS`, `PluginRestOptions`, `PluginNativeNotificationInput`, `PluginNotificationAction`, `HermesOpenTarget`, `Contribution` |
| 区域常量 | `PANES_AREA`, `ROUTES_AREA`, `SIDEBAR_NAV_AREA`, `STATUSBAR_AREAS`, `TITLEBAR_AREAS`, `WORKSPACE_PAGE_HEADER_AREA`, `PALETTE_AREA`, `KEYBINDS_AREA`, `THEMES_AREA`, `COMPOSER_AREAS`, `MODEL_MENU_ROW_AREA`, `KANBAN_CARD_AREAS`, `SESSION_ROW_AREAS`, `SIDEBAR_NAV_PREFS_AREA`, `APPEARANCE_AREAS`, `SETTINGS_PLUGINS_AREA` |
| 区域载荷 | `PluginSettingsPage`, `PluginSettingsSubpage`（含 `pluginSettingsHref`）, `RouteContribution`, `SidebarNavContribution`, `StatusbarItem`, `TitlebarTool`, `PaletteContribution`, `KeybindContribution`, `ComposerMiddleware`, `ComposerAttachmentProvider`, `ComposerContextMenuProvider`（含 `ComposerContextMenuItem`, `ComposerContextMenuContext`, `ComposerContextMenuAction`）, `SessionRowSlotContribution`, `KanbanCardBadgeContribution`（含 `KanbanCard`, `KanbanCardBoard`, `KanbanCardBadge`, `KanbanCardBadgeTone`, `KANBAN_CARD_BADGE_HUES`, `KANBAN_CARD_BADGE_LIMITS`）, `SidebarNavPrefsContribution` |
| React / 状态 | `useValue`, `atom`, `computed`, `useQuery`, `useMutation`, `useQueryClient`, `queryClient`, `Contribute`, `WorkspacePageHeaderControl` |
| 主题 | `useTheme`, `requestTheme`, `setAccentOverride`, `$accentOverride`, `retintTheme`, `themeHue`, `DesktopTheme`, `DesktopThemeColors`，以及 OKLCH 数学工具（`hexToOklch`, `oklchToHex`, `oklchToSrgb255`, `mixOklab`, `maxChroma`, `hueDelta`, `normalizeHex`）和 sRGB 测量工具（`contrastRatio` — `number                                                                                                                                                                                                                                                                                                            | null`，无法解析的输入返回 null — `readableOn`） |
| UI 组件库 | `Button`, `Input`, `Textarea`, `Select*`, `Switch`, `Checkbox`, `SegmentedControl`, `Tabs*`, `Dialog*`, `ConfirmDialog`, `DropdownMenu*`, `ContextMenu*`, `Popover*`, `Tip`/`Tooltip*`, `Badge`, `Kbd`/`KbdGroup`, `SearchField`, `ScrollArea`, `Separator`, `Skeleton`, `GlyphSpinner`, `Loader`, `EmptyState`, `ErrorState`, `CopyButton`, `StatusDot`, `LogView`, `Codicon`, `DecodeText`, `SandboxedFrame` |
| 辅助工具 | `cn`, `icons`, `haptic`, `useActiveComposerClaim`（附带 `ComposerFeature` / `ComposerInsertMode` 类型）, `useSurfaceDictation`, `DictationStrip`, `OVERLAY_SURFACE_SELECTOR`, `isEditableTarget`, `isImeComposing`, `useI18n`（文本字符串以及语言配置 `isLoadingConfig` / `configLoadError`）, `useI18nConfigStatus`（仅包含上述两个状态字段）, `profileColor`, `profileColorSoft`, `relativeTime`, `fmtDateTime`, `fmtDayTime`, `coarseElapsed`, `evaluateRuntimeReadiness`, `catalogProviderMatches`, `PROFILE_ID_ARG_RE`（profile-id 语法正则） |

完整且始终保持最新的规范导出列表位于 `apps/desktop/src/sdk/index.ts`。

### 面向智能体：`hermes-desktop-plugins` 技能

当智能体编写桌面插件时，应加载内置的 **`hermes-desktop-plugins`** 技能——它以面向智能体的形式提供了与本页相同的契约规范，并附带可直接复制使用的 `templates/plugin.js`。本页是面向人类开发者的参考文档，而该技能则是可直接执行的开发检查清单。

## 故障排查

**插件没有显示。** 请确认文件位于 `$HERMES_HOME/desktop-plugins/<id>/plugin.js`，且文件夹名称与导出的 `id` 一致。执行 ⌘K → **Reload desktop plugins**。检查应用中是否弹出了标明失败原因的错误提示（toast），并运行 `hermes logs gui -f` 实时查看日志。

**加载时提示 "unsupported import"。** 磁盘插件只能导入 `@hermes/plugin-sdk`、`react` 和 `react/jsx-runtime`。请移除其他所有导入语句。

**`jsx` 元素未渲染任何内容或抛出 `ReferenceError`。** 在 `jsx()` 调用中使用的某个标识符未导入。请将其添加到导入行中。

**`ctx.rest` 返回 404。** 后端路由尚未挂载：请确认 `~/.hermes/plugins/<id>/dashboard/manifest.json` 中包含 `"api": "plugin_api.py"`，确认该插件已列入 `config.yaml` 的 `plugins.enabled` 中，然后重启 Gateway（后端路由在启动时挂载）。可通过跟踪 `~/.hermes/logs/errors.log` 查找 `Failed to load plugin <id> API routes` 日志以进一步排查。

**`ctx.socket` 从不触发。** 在 OAuth 远程连接模式下，它按设计为空操作（no-op）——请改用轮询回退方案。若非该模式，请确认后端在其命名空间下暴露了匹配的 `@router.websocket(...)` 路由。

**切换主题后颜色显示异常。** 这是因为硬编码了颜色值。请将其替换为 `var(--ui-*)` 主题变量。
