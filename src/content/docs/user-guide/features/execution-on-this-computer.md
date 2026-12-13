---
title: Execution on This Computer
sidebar_position: 17
description: "让远程或 Hermes Cloud agent 在打开 Hermes Desktop 应用的计算机上运行命令并读取、编辑文件。"
---

# Execution on This Computer

当 Hermes Desktop 应用连接到 **另一台机器** 上的 agent（远程 gateway、SSH 连接或 Hermes Cloud；见 [Desktop connections](../multi-connection-desktop.md)）时，该 agent 的工具默认作用于它运行的机器。开启 **Execution on this computer** 后，agent 也可以作用于你正在聊天的计算机：运行命令、读取、写入、编辑和搜索文件，全部在同一个聊天中。

agent 保留自己的机器作为默认。只有当你询问或希望在那里完成某事，或任务需要你的本地机器时，它才会作用于你的计算机。

## Turning it on or off

每个 agent 都有自己的 **On/Off** 开关。在 Desktop 应用中打开 agent（**Agents**，然后该 agent）：**What it can use** 下的 **This computer** 行持有它。同一个开关也在 **Ask before acting → More settings → This computer** 下。

当它为 **On**（默认）时，agent 在你计算机上的动作会通过与它运行的其他一切相同的 [command approvals](../security.md)：它的 **Ask before acting** 设置决定哪些命令等待你，`/yolo`（关闭批准）跳过它们，与 agent 自己机器上完全一样。每个动作没有单独的卡片。要让 agent 完全不接触你的计算机（例如 Hermes Cloud 上的共享代码审查 agent），把该 agent 切到 **Off**；你的其他 agent 保留各自的设置。较旧 Desktop 构建中的 **Ask every time** 和 **Always allow** 都读作 **On**。

该设置由 Desktop 应用存储在这台计算机上，从不存储在 agent 的机器上，因此 agent 不能更改它。它只出现在 Desktop 应用中（从不出现在 web 仪表板），且仅对另一台机器上的 agent：运行在这台同一计算机上的 agent 已经在这里动作。在经典界面（没有 agent 页面）中，你正在交谈的 agent 对应的行在 **Settings → Gateways → Primary gateway** 下。

更改设置在 agent 的下一回合生效。开启它，或从不同计算机聊天，会改变 agent 的工具和系统提示，因此该回合为聊天开始新的提示缓存。

把 agent 切到 **Off** 在一个已经使用了你计算机的聊天中，保持 agent 的工具和提示如常（没有新缓存）：`device="user"` 调用立即被拒绝，什么都不会到达你的计算机，agent 会被告知你关闭了设置以及在哪里重新打开。重新打开会恢复该聊天的访问。在 agent 为 Off 时开始的聊天永远得不到 `device` 参数。

比按 agent 设置更旧的后端（或独立仪表板）不会说请求来自哪个 agent。Desktop 应用随后从屏幕上显示的 agent 猜测：当该机器上任何 agent 为 **Off** 时，此类请求被拒绝，否则允许。

从 Desktop 应用删除 agent 会移除其设置，因此稍后以相同名称创建的新 agent 从 **On** 开始；重命名它会保留设置。移除连接，或把它指向另一台机器，会移除其上每个 agent 的设置。

## What the agent sees

agent 的 `terminal`、`read_file`、`write_file`、`patch` 和 `search_files` 工具获得可选的 `device` 参数：

- `device="agent"`（默认）：agent 运行的机器。
- `device="user"`：你的计算机，通过 Desktop 应用。

它的系统提示得到一个简短的 **User's computer** 部分，命名你的操作系统和版本、架构、主机名、用户名、主文件夹、运行 shell 命令所用的 shell，以及起始文件夹。Linux 云 agent 上的 Windows 用户因此被描述为 Windows，agent 为它编写命令和路径。

后台命令也工作：`terminal(background=true, device="user")` 在你的计算机上启动进程，`process_manage` 在那里轮询、读取和停止它。

把 agent 切到 **Off** 会停止它的新访问以及仍在前台运行的任何命令。它不是终止开关：你已经批准的后台命令继续在你的计算机上运行，就像用 `nohup` 启动的服务器一样，agent 不能再轮询或停止它。如果它不应比你的批准活得更久，自己停止它（或在关闭设置前请 agent 停止）。

## The shell on your computer

命令用 POSIX shell 运行，因此 agent 的文件工具在所有地方工作相同：

- **macOS / Linux**：`bash`（必需：没有它什么也运行不了，设置会说明）。
- **Windows**：Git Bash，来自 [Git for Windows](https://git-scm.com/download/win)。路径看起来像 `/c/Users/you`，PowerShell 可用 `powershell.exe -NoProfile -Command ...` 访问。没有 Git for Windows 时什么也运行不了；设置显示警告，agent 也会被告知。

命令以你的身份运行，使用你的环境，默认在你的主文件夹中。每个命令的输出被截断（保留最新部分），其超时由应用强制执行，应用在超时或 agent 的回合被中断时杀死整个进程树。

## Security

- Desktop 应用是权威。每个动作携带应用为这个聊天和这个 agent 自己发出的授权；应用拒绝其他任何东西，把 agent 切到 **Off** 会立即撤销其授权。授权持续工作日。你连接的 agent 是你信任的那个：授权保护 Off 设置、其他连接和其他聊天；运行哪些命令由批准决定。
- 请求只发送到开启设置的那个应用窗口：同一个聊天的另一个查看者（web 仪表板、第二个窗口）从不接收它们，也不能回答它们。
- 如果 Desktop 应用关闭或断开，agent 的 `device="user"` 调用以清晰的 "not connected" 错误失败；什么也不会回退到在 agent 的机器上运行。
- Hermes 的危险命令批准在命令发送前根据命令文本判断，与 agent 自己机器上完全一样。

## Connector files on your computer

请 agent "把附件保存到我计算机的 `./invoices`" 或 "从我计算机附加 `./report.pdf`"。对于支持的工具，agent 设置 `device="user"`。相对路径从你计算机上该聊天的工作目录开始。该计算机上的 Hermes CLI 必须支持 `hermes connector-transfer`。

对于下载，`pull_to` 命名一个文件夹。附件可以进入已有文件夹而不替换文件。整个目录需要一个缺失或空的文件夹。要下载第二个副本，选择另一个文件夹。Hermes 不保留同步记录。

如果你拒绝、断开连接或缺少兼容 CLI，传输停止。Hermes 不在 agent 的机器上重试。没有 `device="user"` 时，连接器使用 agent 的本地文件或挂载的 Docker 路径。本地 agent 上的自动下载进入其 profile 下的 `downloads/connectors` 并在七天后过期。

## Computer use on your computer

当 Desktop 应用在你的计算机上找到 [cua-driver](./computer-use.md) 时，`computer_use` 获得相同的 `device` 参数：`computer_use(action="capture", device="user")` 截取你的屏幕截图，点击、输入和滚动落在那里，而 agent 的开关为 **On**。

- 驱动作为你运行在你的计算机上：Hermes 在第一次调用时在那里启动私有的 `cua-driver serve` 守护进程（socket 在你的临时文件夹），并在聊天的 computer-use 会话结束时停止它。它始终运行在 cua-driver 的标准权限模式，即使 agent 的批准被绕过（`/yolo`），且 `bounded` 模式（agent 机器上的能力清单）被拒绝。
- 截图写入你计算机上的文件并通过应用读回；除非 agent 请求，否则不捕获任何东西。
- 当 agent 自己的机器没有 computer-use 驱动时（例如云机器），`computer_use` 仍被提供，仅用于 `device="user"`。
- 在 Linux（X11）上测试。在 cua-driver 支持它们的地方，相同命令在 macOS 和 Windows 上运行。

## For developers

wire 契约是 `client.capabilities {device}`（`UserDeviceDescriptor`，其 `off_profiles` 命名该后端上设为 Off 的 agent；仅当回答说 `device_bridge_profiles` 时发送），以 `device_bridge: true` 应答，服务器→客户端请求 `device.authorize`、`device.exec`、`device.cancel` 和 `device.release`（`tui_gateway/contracts/`）。gateway 为每个会话保留一个粘性设备（`gateway/user_device_bridge.py`）；工具侧是 `tools/user_device/` 和 `device` 终端后端（`terminal_backends/device.py`），它把每个命令作为一次 `device.exec` 运行。连接到没有会话权威的后端（独立的 `hermes dashboard`）时，其 agent 运行在旧版 sidecar 上；它使用相同的路由和工具，请求通过 sidecar 自己的服务器请求注册表（`tui_gateway/user_device_sidecar.py`）发送。
