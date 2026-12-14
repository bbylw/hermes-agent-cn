---
title: "Node Inspect 调试器 — 通过 --inspect + Chrome DevTools Protocol CLI 调试 Node.js"
sidebar_label: "Node Inspect 调试器"
description: "通过 --inspect + Chrome DevTools Protocol CLI 调试 Node.js"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Node Inspect 调试器

通过 `--inspect` + Chrome DevTools Protocol CLI 调试 Node.js。

## 技能元数据

|          |                                                                                                                                                                                                           |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/software-development/node-inspect-debugger` 安装                                                                                                              |
| 路径     | `optional-skills/software-development/node-inspect-debugger`                                                                                                                                              |
| 版本     | `1.0.0`                                                                                                                                                                                                   |
| 作者     | Hermes Agent                                                                                                                                                                                              |
| 许可证   | MIT                                                                                                                                                                                                       |
| 支持平台 | linux, macos, windows                                                                                                                                                                                     |
| 标签     | `debugging`, `nodejs`, `node-inspect`, `cdp`, `breakpoints`, `ui-tui`                                                                                                                                     |
| 相关技能 | [`systematic-debugging`](../../bundled/software-development/software-development-systematic-debugging.md), [`python-debugpy`](../../optional/software-development/software-development-python-debugpy.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Node.js Inspect 调试器

## 概述

当 `console.log` 不够用时，可以通过终端以编程方式驱动 Node 内置的 V8 检查器。你可以获得真正的断点调试、单步步入/步过/步出、调用栈回溯、局部/闭包作用域转储，以及在暂停的栈帧中执行任意表达式求值。

有两种工具可供选择：

- **`node inspect`** — 内置、零安装、CLI REPL。最适合快速排查。
- **通过 `chrome-remote-interface` 使用 `ndb` / CDP** — 可从 Node/Python 脚本化驱动；最适合自动化设置大量断点、跨运行收集状态，或从智能体循环中进行非交互式调试。

**优先使用 `node inspect`。**它随时可用，且 REPL 响应迅速。

## 适用场景

- 某个 Node 测试失败，需要查看中间状态
- ui-tui 崩溃或行为异常，希望在渲染前检查 React/Ink 状态
- tui_gateway 子进程（`_SlashWorker`、PTY 桥接 worker）行为异常
- 需要检查闭包中的某个值，而在不修改代码的情况下 `console.log` 无法触及
- 性能分析：附加到正在运行的进程以捕获 CPU Profile 或堆快照

**不适用场景：**用 `console.log` 在一分钟内就能解决的问题。基于断点的调试开销更大，请在确实值得时使用。

## 快速参考：`node inspect` REPL

在第一行暂停启动：

```bash
node inspect path/to/script.js
# or with tsx
node --inspect-brk $(which tsx) path/to/script.ts
```

`debug>` 提示符支持以下命令：

| 命令                 | 操作                                                  |
| -------------------- | ----------------------------------------------------- |
| `c` or `cont`        | 继续执行                                              |
| `n` or `next`        | 单步步过（step over）                                 |
| `s` or `step`        | 单步步入（step into）                                 |
| `o` or `out`         | 单步步出（step out）                                  |
| `pause`              | 暂停正在运行的代码                                    |
| `sb('file.js', 42)`  | 在 `file.js` 第 42 行设置断点                         |
| `sb(42)`             | 在当前文件第 42 行设置断点                            |
| `sb('functionName')` | 当函数被调用时断下                                    |
| `cb('file.js', 42)`  | 清除断点                                              |
| `breakpoints`        | 列出所有断点                                          |
| `bt`                 | 查看回溯（调用栈）                                    |
| `list(5)`            | 显示当前位置前后 5 行源码                             |
| `watch('expr')`      | 在每次暂停时计算表达式 `expr`                         |
| `watchers`           | 显示已监视的表达式                                    |
| `repl`               | 进入当前作用域的 REPL（按 Ctrl+C 退出 REPL）          |
| `exec expr`          | 单次计算表达式                                        |
| `restart`            | 重启脚本                                              |
| `kill`               | 终止脚本                                              |
| `.exit`              | 退出调试器                                            |

**在 `repl` 子模式中：**可以输入任意 JS 表达式，包括访问局部变量和闭包变量。按 `Ctrl+C` 即可退出返回 `debug>`。

## 附加到正在运行的进程

当进程已经在运行时（例如长期运行的开发服务器或 TUI gateway）：

```bash
# 1. Send SIGUSR1 to enable the inspector on an existing process
kill -SIGUSR1 <pid>
# Node prints: Debugger listening on ws://127.0.0.1:9229/<uuid>

# 2. Attach the debugger CLI
node inspect -p <pid>
# or by URL
node inspect ws://127.0.0.1:9229/<uuid>
```

要在启动进程时就开启检查器：

```bash
node --inspect script.js           # listen on 127.0.0.1:9229, keep running
node --inspect-brk script.js       # listen AND pause on first line
node --inspect=0.0.0.0:9230 script.js   # custom host:port
```

通过 tsx 运行 TypeScript：

```bash
node --inspect-brk --import tsx script.ts
# or older tsx
node --inspect-brk -r tsx/cjs script.ts
```

## 编程式 CDP（从终端脚本化调试）

当你需要自动化操作时——例如设置大量断点、捕获作用域状态、编写复现脚本——可以使用 `chrome-remote-interface`：

```bash
npm i -g chrome-remote-interface        # or project-local
# Start your target:
node --inspect-brk=9229 target.js &
```

驱动脚本（保存为 `~/.hermes/cache/scratch/cdp-debug.js`）：

```javascript
const CDP = require("chrome-remote-interface");

(async () => {
  const client = await CDP({ port: 9229 });
  const { Debugger, Runtime } = client;

  Debugger.paused(async ({ callFrames, reason }) => {
    const top = callFrames[0];
    console.log(`PAUSED: ${reason} @ ${top.url}:${top.location.lineNumber + 1}`);

    // Walk scopes for locals
    for (const scope of top.scopeChain) {
      if (scope.type === "local" || scope.type === "closure") {
        const { result } = await Runtime.getProperties({
          objectId: scope.object.objectId,
          ownProperties: true,
        });
        for (const p of result) {
          console.log(`  ${scope.type}.${p.name} =`, p.value?.value ?? p.value?.description);
        }
      }
    }

    // Evaluate an expression in the paused frame
    const { result } = await Debugger.evaluateOnCallFrame({
      callFrameId: top.callFrameId,
      expression: 'typeof state !== "undefined" ? JSON.stringify(state) : "n/a"',
    });
    console.log("state =", result.value ?? result.description);

    await Debugger.resume();
  });

  await Runtime.enable();
  await Debugger.enable();

  // Set a breakpoint by URL regex + line
  await Debugger.setBreakpointByUrl({
    urlRegex: ".*app\\.tsx$",
    lineNumber: 119, // 0-indexed
    columnNumber: 0,
  });

  await Runtime.runIfWaitingForDebugger();
})();
```

运行它：

```bash
node ~/.hermes/cache/scratch/cdp-debug.js
```

Hermes 专属说明：`chrome-remote-interface` 并未包含在 `ui-tui/package.json` 中。如果不想污染项目依赖，可以将其安装到一个临时目录：

```bash
mkdir -p ~/.hermes/cache/scratch/cdp-tools && cd ~/.hermes/cache/scratch/cdp-tools && npm i chrome-remote-interface
NODE_PATH=~/.hermes/cache/scratch/cdp-tools/node_modules node ~/.hermes/cache/scratch/cdp-debug.js
```

## 调试 Hermes ui-tui

TUI 基于 Ink + tsx 构建。常见场景有两种：

### 在开发模式下调试单个 Ink 组件

`ui-tui/package.json` 中有 `pnpm run dev`（`tsx --watch`）。直接运行构建产物并添加 `--inspect-brk`：

```bash
cd <hermes-agent-repo>/ui-tui
pnpm run build   # produce dist/ once so transpile isn't needed on first load
node --inspect-brk dist/entry.js
# In another terminal:
node inspect -p <node pid>
```

然后在 `debug>` 中执行：

```
sb('dist/app.js', 220)     # or wherever the suspect render is
cont
```

当触发暂停时，进入 `repl` → 检查 `props`、状态引用、`useInput` 处理函数中的值等。

### 调试正在运行的 `hermes --tui`

TUI 是由 Python CLI 拉起 Node 进程的。最简单的方法如下：

```bash
# 1. Launch TUI
hermes --tui &
TUI_PID=$(pgrep -f 'ui-tui/dist/entry' | head -1)

# 2. Enable inspector on that Node PID
kill -SIGUSR1 "$TUI_PID"

# 3. Find the WS URL
curl -s http://127.0.0.1:9229/json/list | jq -r '.[0].webSocketDebuggerUrl'

# 4. Attach
node inspect ws://127.0.0.1:9229/<uuid>
```

与 TUI 交互（在其窗口中输入内容）会继续推进代码执行；你的调试器可以在任意 `sb(...)` 断点处将其暂停。

### 调试 `_SlashWorker` / PTY 子进程

这些是 Python 进程而非 Node 进程——请使用 `python-debugpy` 技能来调试它们。只有 Node 部分（Ink UI、tui_gateway 客户端、`ui-tui/` 下通过 tsx 运行的测试）才适用本技能。

## 在调试器下运行 Vitest 测试

```bash
cd <hermes-agent-repo>/ui-tui
# Run a single test file paused on entry
node --inspect-brk ./node_modules/vitest/vitest.mjs run --no-file-parallelism src/app/foo.test.tsx
```

在另一个终端中运行 `node inspect -p <pid>`，然后执行 `sb('src/app/foo.tsx', 42)`、`cont`。

请务必加上 `--no-file-parallelism`（vitest）或 `--runInBand`（jest），确保只存在一个 worker——调试 worker 池非常痛苦。

## 堆快照与 CPU Profile（非交互式）

基于上面的 CDP 驱动脚本，将 `Debugger` 替换为 `HeapProfiler` / `Profiler`：

```javascript
// CPU profile for 5 seconds
await client.Profiler.enable();
await client.Profiler.start();
await new Promise((r) => setTimeout(r, 5000));
const { profile } = await client.Profiler.stop();
require("fs").writeFileSync("~/.hermes/cache/scratch/cpu.cpuprofile", JSON.stringify(profile));
// Open ~/.hermes/cache/scratch/cpu.cpuprofile in Chrome DevTools → Performance tab
```

```javascript
// Heap snapshot
await client.HeapProfiler.enable();
const chunks = [];
client.HeapProfiler.addHeapSnapshotChunk(({ chunk }) => chunks.push(chunk));
await client.HeapProfiler.takeHeapSnapshot({ reportProgress: false });
require("fs").writeFileSync("~/.hermes/cache/scratch/heap.heapsnapshot", chunks.join(""));
```

## 常见陷阱

1. **TS 源码中的行号不匹配。**断点命中的是编译生成的 JS，而不是 `.ts` 源码。要么（a）直接在构建后的 `dist/*.js` 中打断点，要么（b）启用 sourcemap（`node --enable-source-maps`）并使用 `sb('src/app.tsx', N)`——但仅支持能够跟踪 sourcemap 的 CDP 客户端，`node inspect` CLI 不支持。
2. **`--inspect` 与 `--inspect-brk`。**`--inspect` 会启动检查器但不会暂停；如果附加太晚，脚本会在你的第一个断点生效前就跑过去了。当需要在任何代码执行前设置断点时，请使用 `--inspect-brk`。
3. **端口冲突。**默认端口是 `9229`。如果有多个 Node 进程都在启用检查器，请传入 `--inspect=0`（随机端口），并从 `/json/list` 读取实际 URL：
   ```bash
   curl -s http://127.0.0.1:9229/json/list   # lists all inspectable targets on the host
   ```
4. **子进程。**在父进程上加 `--inspect` 并不会检查其子进程。使用 `NODE_OPTIONS='--inspect-brk' node parent.js` 可传播到每个子进程；注意它们都需要各自唯一的端口（继承 `NODE_OPTIONS='--inspect'` 时 Node 会自动递增端口号）。
5. **后台残留挂起。**如果在目标进程处于暂停状态时对 `node inspect` 按 `Ctrl+C` 退出，目标进程仍会保持暂停。请先执行 `cont`，或者显式 `kill` 目标进程。
6. **通过智能体终端运行 `node inspect`。**它是一个需要 PTY 支持的 REPL。在 Hermes 中，请使用 `terminal(pty=true)` 或 `background=true` + `process(action='submit', data='...')` 启动它。非 PTY 的前台模式只能用于一次性命令，无法用于交互式单步调试。
7. **安全性。**`--inspect=0.0.0.0:9229` 会暴露任意代码执行能力。除非处于隔离网络中，否则请始终绑定到 `127.0.0.1`（默认值）。

## 验证清单

搭建好调试会话后，请核对以下各项：

- [ ] `curl -s http://127.0.0.1:9229/json/list` 返回的正是你预期的目标进程
- [ ] 第一个断点确实能命中（如果没有命中，很可能是漏掉了 `--inspect-brk`，或者是在执行完成后才附加上的）
- [ ] 暂停时列出的源码显示的是正确的文件（若不匹配则为 sourcemap 问题，参见陷阱 1）
- [ ] 在 `repl` 中执行 `exec process.pid` 返回的正是你想附加的 PID
## 常见场景速查

**“为什么这个变量在第 X 行是 undefined？”**

```bash
node --inspect-brk script.js &
node inspect -p $!
# debug>
sb('script.js', X)
cont
# 已暂停。现在：
repl
> myVariable
> Object.keys(this)
```

**“进入这个函数的调用路径是什么？”**

```
debug> sb('suspectFn')
debug> cont
# 进入函数时暂停
debug> bt
```

**“这条异步链卡住了——卡在哪里？”**

```
# 使用 --inspect 启动（不带 -brk），让它运行到卡住的位置，然后：
debug> pause
debug> bt
# 此时即可看到卡住的栈帧
```
