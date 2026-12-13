---
sidebar_position: 6
title: "Desktop Rig：前后对比截图与实机测试"
description: "一键启动任意 Git Ref 的无头桌面端对比分支、任意版本的模拟远程机器以及零花费模型，通过 CDP 运行场景脚本并发布截图"
---

# Desktop Rig

`just desktop-rig` 会构建桌面端前后对比截图或实机测试所需的全套测试台（rig），在多次运行之间让耗时较长的组件保持热启动状态，并在结束时精准清理它所启动的全部进程与资源。

当桌面端改动需要由真实应用连接真实后端来提供验证证据时（例如 PR 中的 `main | head` 对比截图、跨 Electron 桥接层的点击穿透测试，或检查应用在远程机器运行旧版本 Hermes 时的行为），就可以使用它。如果仅需检查渲染器（renderer）层，`apps/desktop` 中的 Vitest 和 Playwright 测试套件成本更低。

## 单次运行的组成

- **应用实例（App legs）**：每个对比分支对应一个无头 Electron + Vite 开发服务器，各自指向指定的 Git ref（`origin/main`、commit SHA、`<sha>~2`、`v1.0.2`、`pr:<number>`）或现有检出路径。每个实例都有独立的模拟 `HOME` / `HERMES_HOME` / XDG 目录、独立的 Electron `userData` 目录以及 CDP 端口。
- **模拟机器（Fake machines）**：每台机器对应一组 `hermes gateway run` + `hermes serve` 进程，可指向任意 ref 或 tag（`HEAD` 表示最后一个应用实例的代码树）。每个应用实例都会获得每台机器的独立副本，并预先保存为 Token 连接——这是因为后端仅信任单一的开发渲染器来源（`HERMES_DESKTOP_DEV_SERVER`），同时也是为了避免一个实例的更新检查或对话记录泄露到另一个实例的测试证据中。
- **模拟模型（Fake model）**：每个主目录都配置指向同一个回环地址上的 OpenAI 兼容服务器；每轮请求都会直接回复 `done`，并将请求日志写入 `<run>/requests.jsonl`。全程不会产生任何费用。

## 命令

```bash
# 启动一次运行（以 JSON 格式输出端口、CDP 端点和各步骤耗时）
just desktop-rig up --leg main=origin/main --leg head=. \
    --machine "Studio box=HEAD" --machine "Cloud box=v1.0.2"

# 针对每个实例运行场景脚本，断言记录值，并保存全窗口 PNG 截图
just desktop-rig shoot scripts/desktop_rig/scenarios/about_updates.py \
    --expect "main.window_machine_row=Cloud box" --expect "head.window_machine_row=Cloud box"

# 将截图上传到新的公开 gist（或指定 --gist <id>），验证原始 URL，并输出 main|head 对比表；
# 指定 --pr <N> 还会将该表格写入对应 PR 正文中的 desktop-rig 标记之间。仅上传最近一次
# 所有 `--expect` 均通过的 `shoot` 截图，绝不会上传失败或旧运行遗留的 PNG
just desktop-rig publish --legs main,head

just desktop-rig down          # 停止最新一次运行（或指定 --run <id>）
just desktop-rig status        # 查看运行中的实例；--all 包含已停止的实例
just desktop-rig gc --days 7   # 清理超过 7 天未使用的缓存代码树和运行目录
```

如果 `up` 执行失败，它会自动运行 `down`，因此半途失败的启动不会留下任何残留。

## 场景脚本

场景脚本是一个包含 `run(leg)` 函数的 Python 文件。`leg` 用于驱动单个 CDP 页面会话：

| 调用 | 作用 |
| --- | --- |
| `goto(route)` | 设置 hash 路由，例如 `goto("/settings?tab=about")` |
| `switch_machine(label)` | 将窗口切换到名为 `label` 的已保存连接（`None` 表示本机 This device） |
| `click(text)` / `click(selector=css)` | 对可见控件执行受信任的鼠标点击 |
| `wait_text(text)`, `wait_for(js_expr)` | 轮询等待直到条件成立 |
| `dom_text(selector)`, `eval(js_expr)` | 读取 DOM 内容 |
| `assert_redesign_shell()` | 断言存在 `html[data-shell=portal]` 和 `[data-slot=global-nav]` |
| `shot(name)` | 保存全窗口 PNG 截图至 `<run>/shots/<leg>-<name>.png`；若不在新版外壳（redesign shell）内则拒绝截图 |
| `record(key, value)` | 记录一个值，供 `shoot --expect leg.key=value` 进行断言 |

在调用 `run(leg)` 之前，`shoot` 会等待新版外壳加载完成，并自动点掉首次运行引导卡片。视口（viewport）固定为 1440 x 900：无头 Electron 在通过 CDP 覆盖度量参数之前只会按几百像素进行布局，而且该覆盖设置仅在单个 socket 连接期间有效，因此场景脚本必须在同一个会话中完成操作与截图。`scripts/desktop_rig/scenarios/about_updates.py` 是一个完整示例。

## 缓存与目录结构

| 内容 | 位置 | 复用方式 |
| --- | --- | --- |
| 实例与机器的代码检出 | `<hermes home>/cache/desktop-rig/trees/<slot>`（分离头指针工作树） | 同一槽位（slot）的下一次运行：`git checkout --detach` 会保留 `node_modules` |
| Node 依赖包 | pnpm 自身的内容寻址存储 | `scripts/build/node-deps.mjs --reuse`（`--frozen-lockfile`，优先使用离线缓存） |
| Electron 二进制文件 | `@electron/get` 的下载缓存 | `node-deps.mjs` 内置的仓库级 `electron-runtime` 准备步骤 |
| Python 环境 | 各个代码树自身的 PM 环境（及其激活脚本） | 该代码树的每次运行 |
| 单次运行数据 | `<hermes home>/cache/scratch/desktop-rig-<run>/` | 存放 `state.json`、日志、模拟主目录与截图 |

槽位（slot）按应用实例（`leg-main`、`leg-head`）和机器 ref（`machine-v1.0.2-<hash>`，包含精确 ref 的哈希值，因此规范化名称相近的 ref 绝不会共享代码树）分别命名，从而在新的 commit SHA 上运行时仅重新链接 lockfile 中发生变化的部分。不同检出目录之间不会使用符号链接：借用的 `node_modules` 或 `.venv` 可能会被另一个检出目录中随后的 `pm sync` 改写指向。

**为什么不用过去“借用 Electron dist 目录”的做法：** 自 Electron 42 起，安装包不再于 `require` 时下载其二进制文件，因此普通的 `pnpm install` 会使 `node_modules/electron/dist` 保持为空。`node-deps.mjs` 会在安装后显式执行 `electron-runtime` 准备步骤，从下载缓存中解压与锁文件版本匹配的二进制文件。

**Python：** 应用实例会运行各自代码树的激活脚本（`scripts/hermes-python`），同步该代码树的 PM 环境，并在 `<tree>/.hermes/bin/hermes` 准备好可执行文件；随后 Electron 后端会基于该环境的 `venv/bin/python` 运行。模拟机器使用 `desktop-rig` 自身所在环境的虚拟环境（可通过 `--machine-python` 覆盖）。模拟主目录需要虚拟环境解释器：如果仅使用 PM 存储中的 Python 配合 site-packages `PYTHONPATH`，在没有为模拟主目录提交对应环境的情况下会拒绝启动。

**关于页中的“Desktop app”版本：** 开发模式（未打包）的 Electron 没有安装标记，因此该行信息来自在应用的 `HERMES_HOME` 下运行 `<tree>/.hermes/bin/hermes --version`。该启动器通过 `<HERMES_HOME>/installs/<key>` 查找环境，而模拟主目录缺少此路径，原本会导致该行显示为“Version unavailable”。测试台会将模拟主目录的 `installs/<key>` 链接到代码树自身的记录，使各实例能够显示真实版本号。

## 清理保障

测试台启动的每一个进程都运行在独立的会话（session）中，并在环境变量中携带 `DESKTOP_RIG_RUN=<run id>`。执行 `down` 时会：

1. 按从新到旧的顺序停止已记录的根进程，且每个进程树均遵循**先停根进程**原则：仅向根进程发送 SIGTERM，等待其自行回收子进程树，之后才向进程组中仍存活的成员发送信号。Chromium 会将 zygote 或 GPU 子进程的终止视为致命错误并生成核心转储，因此“先清理子进程”的做法会把正常退出变成崩溃（这里沿用了桌面端挂起复现测试框架的顺序）；
2. 扫除环境变量中带有该次运行标签的存活进程（例如 Electron 实例在独立会话中启动的后端进程），先发送 TERM，再发送 KILL；
3. 检查所有已记录的端口均已释放，并删除该次运行的 socket 目录。

不会按命令行子串进行匹配，也不会调用 `hermes gateway stop` 或操作服务管理器：用户自己的 Gateway 和桌面应用不带有运行标签，完全不会受到影响。

Chromium 会将 Unix socket 放在 `TMPDIR` 下，而 socket 路径长度上限为 108 字节，因此各实例会直接在系统临时根目录下使用简短的按次运行 socket 目录；`down` 会将其移除。

## 未覆盖范围

仅支持 Linux（依赖 `/proc` 获取进程记录，以及无头 Ozone 模式）。未接入真实模型提供商的对话轮次：模拟主目录始终指向模拟模型。打包构建版实例（DMG、MSIX、AppImage）不在本工具覆盖范围内；此类测试请使用发布冒烟测试任务（release smoke jobs）。
