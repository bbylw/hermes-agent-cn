---
title: 智能体屏幕
sidebar_position: 17
---

# 智能体屏幕 [#bot-screen]

在无头（headless）Linux 机器（服务器、云虚拟机、Hermes Cloud）上，每个智能体都拥有**自己的桌面**：这是一个由智能体的 `computer_use` 和有头浏览器共同操作的 Xfce 屏幕，并实时串流到 Hermes Desktop 中。你可以观察智能体的操作，在它遇到登录、双因素认证（2FA）提示、验证码（CAPTCHA）或支付步骤时**接管控制权（Take over）**，完成后再**交还控制权（Hand back）**，让它基于你刚刚登录的会话继续执行任务。即使你关闭应用或合上笔记本电脑，智能体仍会继续工作；屏幕运行在那台机器上，而不是你的笔记本上。如果 gateway 在沙箱中运行其 `terminal`（`terminal.backend: docker`、`ssh` 或诸如 `singularity` 之类的流式插件后端），屏幕则会改为运行在**该沙箱内部**，与 shell 并存，从而确保智能体的 `computer_use` 和浏览器绝不会越出你划定的边界（参见[屏幕运行的位置](#where-the-screen-runs)）。

每个 Hermes 智能体都有自己的屏幕、自己的浏览器配置文件和自己的 Cookie。屏幕只是工作界面，而非安全边界：各智能体共享宿主机的用户账户、文件和网络（与同类托管智能体产品采用相同的模型）。

**威胁模型。** 屏幕的 RFB 套接字、X 显示服务、浏览器配置文件以及控制租约（control-lease）文件均归属于 gateway 所在的操作系统用户。任何以该用户身份运行的进程——包括同一宿主机上的另一个智能体，以及该智能体自身的 `terminal` 工具——都可以直接访问它们，从而绕过面板与控制租约。租约只是针对 `computer_use` 和浏览器工具的工具级围栏，而不是操作系统级别的隔离。有一项边界甚至比操作系统用户更宽泛：Chromium 的 DevTools 端口（程序坞中的 Browser 以及 Hermes 启动的每一个 Chromium 实例都会在回环地址上开放一个端口供智能体附着）可被宿主机上的**任何**本地用户访问，且 Chromium 不提供按用户限制访问的功能。将每个智能体作为独立的操作系统用户运行不在支持范围内；如果这种隔离对你很重要，或者宿主机上存在不受信任的本地用户，请将各智能体部署在独立的宿主机上。还有两个值得了解的时序细节：WebSocket 桥接器在两次重新读取租约文件之间会缓存其租约判定结果最多 250 ms，因此由另一个进程发起的接管会在该时间窗口内生效（无论是否在窗口期内，智能体的工具调用结果都会因租约纪元变化而作废）。此外，查看器使用的一次性、有效期为 30 秒的 `display_ticket` 刻意通过 URL 查询参数传递——因为 noVNC 无法协商 WebSocket 子协议，所以无法使用请求头——这意味着反向代理的访问日志可能会记录下已经消耗的票据。

## 环境要求

- 机器运行 Linux 系统。macOS 和 Windows 宿主机本身已有真实显示器，因此不提供该面板。
- 宿主机已安装 TigerVNC 的 `Xvnc` 与 Xfce 核心组件。系统不会静默安装这些组件：`hermes update` 和全新安装都会保持机器原有状态。当缺少这些组件时，Hermes Desktop 中的 Screen 面板会显示 **Install on host**——点击即可在机器上运行包管理器（它会在掩码输入框卡片中请求该宿主机的 sudo 密码；密码仅发送至该宿主机，绝不会保存）并实时输出安装日志。当 Hermes 本身以 root 身份运行时（容器中的常见情况），安装程序会直接运行包管理器，无需 sudo 也不会弹出密码卡片。如果它不是 root 且宿主机完全没有 `sudo`，面板和 CLI 会打印出准确的安装命令供你在宿主机上运行，而不是显示密码卡片。官方 Docker 镜像（`nousresearch/hermes-agent`，同时也是 Hermes Cloud 的基础镜像）就属于后一种情况：gateway 以非特权用户身份运行且镜像中没有 `sudo`，因此面板会显示 `apt-get` 命令，由运维人员在容器中以 root 身份执行一次即可（`docker exec -u 0 <container> apt-get install -y …`）。如果你希望程序坞中带有 Browser 图标，请在该命令中加上 `chromium`；详见下方的[浏览器会话](#browser-sessions-that-survive-the-handoff)。在 shell 中，运行 `hermes computer-use screen status` 可打印精确的命令，运行 `hermes computer-use screen install` 则会直接执行安装：

  | 发行版 | 软件包 |
  | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Debian / Ubuntu | `tigervnc-standalone-server xfce4-panel xfwm4 xfdesktop4 xfce4-settings xfce4-terminal dbus-x11 x11-xserver-utils x11-utils xauth fonts-dejavu-core`                |
  | Fedora          | `tigervnc-x11-server xfce4-panel xfwm4 xfdesktop xfce4-settings xfce4-terminal dbus-daemon xsetroot xset xdpyinfo xprop xorg-x11-xauth setxkbmap dejavu-sans-fonts` |
  | Arch            | `tigervnc xfce4-panel xfwm4 xfdesktop xfce4-settings xfce4-terminal xorg-xsetroot xorg-xset xorg-xdpyinfo xorg-xprop xorg-xauth xorg-setxkbmap ttf-dejavu`          |

  在 Fedora 上，`Xvnc` 二进制文件位于 `tigervnc-x11-server` 中（而非 `tigervnc-server-minimal`），`dbus-run-session` 则来自 `dbus-daemon`。这里刻意**没有**使用 `xfce4` 元包：它会引入屏保、电源管理器和 polkit 代理，从而在无头桌面上触发锁屏或弹窗。

- 智能体已启用 [Computer Use](./computer-use.md)（已安装 cua-driver）。
- 内存。在官方镜像中实测：gateway 空闲时占用约 300 MB，Xvnc + Xfce 增加约 220 MB，而人工在接管期间打开的有头 Chromium 会增加 0.5–1 GB（单个页面约 550 MB）。请按**每个带浏览器的已开启屏幕约 1.1–1.5 GB** 来规划内存；桌面本身开销很低，浏览器才是主要占用。CPU 通常不是瓶颈（桌面空闲约 0.01 核，实时串流约 0.03 核）。在 Debian 13 上，这些软件包约占用 930 MB 磁盘空间。

  在启动屏幕之前，Hermes 会检查宿主机——或其容器 cgroup，以更严格者为准——是否至少有 `bot_desktop.min_free_memory_mb` 的可用内存（默认 1536；设为 `0` 可禁用此检查）。低于该阈值时，面板会在原 **Start screen** 按钮的位置显示原因，且 `hermes computer-use screen start` 会拒绝启动；不过，已经运行中的屏幕绝不会因为此检查而被关闭。无人使用的屏幕会在 `bot_desktop.idle_stop_minutes`（默认 30 分钟）后自动停止，并在下次使用时重新拉起，因此实例只在实际需要桌面时才产生开销。屏幕自身也会应用这一超时窗口，因此即使启动它的 gateway 已退出且未再重启，屏幕也会自动停止。当屏幕正被人工接管时，只要查看器仍在使用中，屏幕就会一直保持运行；一旦连续四个时间窗口（且至少满 10 分钟）没有任何活动（例如查看器断线后再未重连），屏幕同样会自动停止，并将控制权归还给智能体。针对小型实例的实用建议：4 GB 内存足以运行桌面，而 8 GB 内存才能流畅地进行带浏览器的接管操作。

### 将软件包预构建到容器镜像中

用于托管或非特权部署的镜像无法在运行时安装任何软件，因此必须将相关软件包预先构建进镜像。CI 会为每个版本发布两种变体：不带后缀的标签（`:latest`、`:v*`）不包含这些软件包，而 **`-desktop` 标签**（`:latest-desktop`、`:v*-desktop`）则已预装它们。托管部署（如 Fly Machines、Azure 容器实例）只需拉取带后缀的标签即可获得智能体屏幕；由于此类部署从不执行镜像构建，构建参数无论如何也无法生效。目前部署编排器尚不会自动选择 `-desktop`，因此托管实例默认仍会以精简版启动；但你现在就可以手动拉取带后缀的标签来使用。

仅当你希望在自定义镜像中包含这些软件包时，才需要自行构建。官方 `Dockerfile` 提供了一个可选开启的构建参数，默认关闭，以确保普通的 `docker build .` 保持精简：

```bash
docker build --build-arg HERMES_BOT_DESKTOP=1 -t hermes-agent:screen .
```

该参数会安装 TigerVNC、Xfce 组件以及发行版自带的 `chromium`（即[浏览器会话](#browser-sessions-that-survive-the-handoff)中所述的沙箱回退方案）——在 Debian 13 上，这层 apt 依赖实测约为 930 MB。它不会额外安装第二个 Playwright 浏览器：无论是精简版还是 `-desktop` 版，每个镜像都已经内置了 PM 锁定的完整版 Chromium，可用于打开窗口。容器启动时不会自动拉起桌面服务；以此方式构建的镜像在屏幕启动前不会消耗任何内存。

## 使用方法

在 Hermes Desktop 中，你可以通过以下三个入口一键访问每个智能体的桌面：

- **Agents → 某个智能体 → Scheduled Jobs**：智能体的屏幕位于该面板最顶部的主视觉区域（在标题和例行任务上方）：这里展示桌面的实时预览（面板可见时每隔几秒刷新一次）以及当前的控制权归属；点击预览图即可展开进入实时操控视图。当屏幕处于关闭或未安装状态时，同一位置会显示相应状态并提供 Start（启动）/ Install（安装）按钮。
- **Agents → 右键点击智能体 → Open Screen**。同一菜单中还包含 **Auto-open Screen**：勾选后，当智能体在一次运行中首次调用 `computer_use` 或浏览器工具时，Screen 标签页会自动切到前台，让你能实时观看它的操作，而不必事后才察觉。该选项默认关闭，按智能体独立配置。它切出标签页时不会抢走你的键盘焦点，绝不会因回放历史记录而触发，最多每 30 秒触发一次；如果你在运行中途关闭该标签页，则在智能体的下一次运行之前它都会保持关闭。
- **Sessions 边栏**（按机器 / 智能体分组）：每个智能体标题下方都有相同的 **Screen** 卡片框，因此你也可以直接从对话列表中进入该智能体的屏幕。

1. 通过上述任一入口打开 Screen。
   屏幕**默认处于关闭状态**，系统不会自动为你启动：你可以在面板中点击 **Start screen**，在宿主机上运行 `hermes computer-use screen start`，或者设置 `bot_desktop.auto_start: true`，让无头宿主机在智能体首次调用 `computer_use` 或首次使用有头浏览器（`browser.headed: true`）时自动启动屏幕——该项默认关闭，确保安装 TigerVNC 后不会莫名多出一个无人请求的桌面。屏幕运行起来后，有头浏览器便会直接打开在该屏幕上。
2. 面板会实时串流智能体的桌面。顶部状态标签会标明当前控制权归属：默认为 **Agent is in control**。
3. 点击 **Take over**。边框变为红色，此时你的键盘和鼠标将直接控制智能体的屏幕。你可以借此完成登录、解决验证码或批准付款。
4. 点击 **Hand back**。智能体会重新获得控制权，并在继续任务前重新截取一次屏幕画面。关闭面板同样会交还控制权。但*意外断开*的连接有所不同：如果在你持有控制权期间笔记本合盖休眠或 Wi-Fi 断线，控制权仍会保留在你手中——此时智能体会被锁定在该屏幕之外，以防打断你可能正在进行的登录操作——直到你重新连接并手动交还。如果你刷新页面回来后面板仍显示由人工持有控制权，界面上会出现 **Hand back (force)** 按钮用于强制清除该状态。

在你持有控制权期间，智能体的 `computer_use` 和浏览器工具（包括屏幕截图）都会被拒绝执行，并返回 `human_has_control`。这层防护是工具级的围栏，而非操作系统级别的隔离：智能体与其屏幕运行在同一个用户身份下。请勿在你并不信任会接触到这些机密信息的智能体中输入敏感凭据。

当智能体遇到不应由它自行处理的步骤（如登录、2FA、验证码或支付）时，它会在回复中说明并结束当前轮次；无论你当时正在哪个聊天窗口中，都会收到该请求。准备好后点击接管、完成对应步骤、交还控制权，然后告诉智能体继续即可。智能体在等待期间不会阻塞任何进程：接管的主动权永远在你手中，智能体也绝不会挂起一个工具调用来等待你操作。

如果同一屏幕有两个查看器同时在线：最后一次点击 **Take over** 的一方胜出；原先的控制者则退回至旁观模式。
## 交接后持久保留的浏览器会话

在屏幕运行期间，智能体的浏览器工具和程序坞中的 **Browser** 图标使用的是同一个浏览器：即由 `browser_exec` 驱动的 Chromium，每个智能体拥有一个持久化的用户数据目录（`<HERMES_HOME>/bot-desktop/browser-profile`；设置 `browser.user_data_dir` 可固定自定义目录——支持展开 `~`，而像 `pin` 这样的相对路径会相对于该智能体的 `HERMES_HOME` 解析，即 `<HERMES_HOME>/pin`）。在接管期间点击 Browser，你进入的就是智能体自己的浏览器窗口和 Cookie 存储；你在其中登录的账号，智能体在之后以及后续每个会话中都会继续使用，直到站点使登录状态过期。设置 `browser.headed: true` 后，智能体自身的浏览操作也会在屏幕上可见。

程序坞仅在智能体首次启动屏幕时初始化**一次**。其判断依据是面板布局文件 `<HERMES_HOME>/bot-desktop/xdg/xfce4/xfconf/xfce-perchannel-xml/xfce4-panel.xml`：只要该文件存在，启动器就不会改动面板，因此修改 `browser.executable_path` 或 `browser.user_data_dir` 后重启屏幕并不会重新固定 Browser 图标。删除该文件后，程序坞会在下次执行 `screen start` 时根据当时已安装的程序重新构建。

关于程序坞和智能体使用哪个 Chromium：显式配置的 `browser.executable_path` 优先级最高；否则 Hermes 会使用由 PM 管理的 Chromium，并在找不到时回退到系统的 `chromium` / `google-chrome`。在启用了 `kernel.apparmor_restrict_unprivileged_userns=1` 的宿主机上（Ubuntu 23.10 及更高版本），非 root 用户会采用相反的查找顺序，因为在这种环境下受管理的构建版本无法建立沙箱并会报错退出（`FATAL: No usable sandbox!`），而发行版自带的 Chromium 附带了允许其运行的 AppArmor 配置文件。如果自动选择的结果不适合你的宿主机，请在智能体的 `config.yaml` 中设置 `browser.executable_path: /usr/bin/chromium`（或你的 Chrome 路径）。官方 Docker 镜像将 PM 固定的完整版 Chromium 路径记录在 `/etc/hermes/chromium-executable-path` 中；该版本可以正常绘制窗口，因此程序坞的 Browser 图标会使用它。`-desktop` 标签的镜像同时也包含发行版的 `chromium`——如果宿主机拒绝运行固定版本的沙箱，请设置 `browser.executable_path: /usr/bin/chromium`。该图标绝不会使用 Playwright 的 _headless shell_：当系统中只有它一个浏览器时，面板和 `screen status` 会报告 **no headed browser**，直到你安装一个有界面浏览器（`apt-get install chromium`）。程序坞图标会使用与 Hermes 的 Chromium 启动器在该容器中相同的沙箱设置来启动浏览器，因此人工使用的 Browser 与智能体的浏览器完全是同一个实例。

## CLI

```bash
hermes computer-use screen status          # 已安装？正在运行？由谁持有控制权？
hermes computer-use screen start           # 启动当前配置文件的屏幕
hermes computer-use screen stop            # 停止屏幕；当人工持有控制权时拒绝停止
hermes computer-use screen stop --force    # ……除非你强制执行（同时释放卡住的租约）
hermes computer-use screen install [-y]    # 通过 apt/dnf/pacman 安装所需软件包
hermes -p research computer-use screen start   # 启动另一个 Bot 的屏幕
```

## 屏幕运行位置

`computer_use`、智能体的浏览器以及它们所操作的屏幕始终运行在同一位置。具体位置由 `bot_desktop.placement` 决定：

| `terminal.backend`                                          | `placement: auto`（默认） | 含义                                                                                                                                                                                                    |
| ----------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local`                                                     | Gateway 宿主机            | 终端、屏幕、浏览器和 `computer_use` 全部共享运行 Gateway 的机器。                                                                                                                                       |
| `docker`、`ssh`、`singularity`（插件）                      | **沙箱内部**              | Xvnc + Xfce、Chromium 和 cua-driver 运行在容器内或 SSH 主机上，通过终端所使用的同一 `docker exec` / `ssh` 通道启动。面板实时传输沙箱内的屏幕画面；无法触及宿主机桌面的任何内容。                          |
| 声明了 `supports_streams` 的插件后端                        | **沙箱内部**              | 与上文相同，通过插件自身的 exec 通道运行。                                                                                                                                                              |
| `modal`、`daytona`、`vercel_sandbox` 及其他插件后端         | **拒绝运行**              | 这些后端暂不支持托管显示画面。`Start` 不会悄悄地在宿主机上（即你为智能体所选沙箱之外）启动屏幕，而是会说明原因并提示使用 `placement: gateway`。                                                        |

`placement: gateway` 作为显式选项，强制启用原有行为（即使终端在沙箱中运行，屏幕依然运行在 Gateway 宿主机上）；`placement: terminal` 则强制在沙箱中运行屏幕，并在该后端无法托管显示画面时报错（对于 `local` 后端，终端_本身就是_ Gateway 宿主机，因此会解析到宿主机上）。

放置策略是一项策略规则，而不是当前运行状态的快照。当屏幕配置为运行在沙箱中时，首次调用浏览器或 `computer_use` 会按需在沙箱内将其拉起（无需开启 `auto_start`：沙箱本身就是你选定的隔离边界，运行在其中的屏幕不会触及沙箱之外的任何内容）；若无法启动，调用会直接失败并说明原因。当沙箱内的屏幕宕机时，绝不会回退到宿主机。Gateway 重启也不会丢失屏幕：宿主机侧的标记文件记录了屏幕归属的容器，因此重启后的 Gateway 会重新连接到仍在运行的沙箱；即使你在期间修改了 `placement`，`Stop` 仍会在屏幕实际运行的位置将其关闭。

### 沙箱镜像

沙箱需要包含桌面环境组件栈。`nousresearch/hermes-sandbox:desktop` 是所有容器后端（Docker、Modal、Daytona、Singularity）的默认镜像：它基于 `nikolaik/python-nodejs`（Python 3.13 / Node 26），额外包含了 TigerVNC、Xfce 组件、有界面 Chromium、`cua-driver`，以及基础镜像所缺少的常用工具（jq、ripgrep、fd、tmux、rsync，以及供镜像内 `pn` 用户使用的 sudo）。它的默认用户与旧版默认镜像一样为 root，因此 Shell 工作流保持不变。如果你自行固定了镜像，系统不会覆盖你的配置，而屏幕会提示需要此镜像或设置 `bot_desktop.placement: gateway`：

```yaml
terminal:
  backend: docker
  docker_image: nousresearch/hermes-sandbox:desktop
```

若使用普通镜像，Screen 面板会报告缺失的二进制文件并给出该镜像标签名。

在 Singularity/Apptainer 下，同一个镜像会被转换为 SIF（`docker://nousresearch/hermes-sandbox:desktop`）；Dockerfile 中的 `ENV` 会在转换后保留，但镜像的 `USER` 不会保留：所有进程都会以你当前的用户身份运行，因此浏览器配置文件会保存在容器内你的 `$HOME` 目录中（默认位于持久化叠加层内）。实例运行时会传入 `--containall`，因此其临时目录（存放屏幕运行时状态的位置）使用的是 Apptainer 的会话 tmpfs，除非管理员调大了 `sessiondir max size`，否则容量上限为 64 MiB。此路径已根据 Apptainer 文档核对，尚未进行实际运行验证。

SSH 主机指向你所配置的任意目标主机，因此需要主机自身携带完整组件栈：即同样的二进制文件（TigerVNC、Xfce、`cua-driver`、有界面 Chromium），并且能够从**非交互式登录会话**中访问。最后这一点正是基于桌面镜像构建的主机与 `docker exec` 的区别所在：Dockerfile 的 `ENV` 不会传递到 SSH 会话中，因此镜像还会将 `PLAYWRIGHT_BROWSERS_PATH` 写入 `/etc/environment` 以便 PAM 加载。如果你使用自己的主机，也需要做等效配置，否则就会出现本地 Shell 中可以正常使用，但通过 SSH 运行时浏览器却找不到 Chromium 的情况。

**从旧版默认镜像升级。** 你已有的 Docker 沙箱会被保留而不会被直接替换：当未设置 `docker_image` 且已持久化的容器运行的是其他镜像（即旧版默认镜像 `nikolaik/python-nodejs:python3.11-nodejs20`）时，终端会继续使用该容器，是否切换由你决定。交互式 CLI 会在启动时询问一次；Screen 面板也会显示相同的选项：**Switch image** / **Keep current image**；在任意 Shell 中执行 `hermes config set terminal.docker_image nousresearch/hermes-sandbox:desktop` 也能达到同样效果。无论选择哪一项都会写入 `terminal.docker_image`，而写入镜像配置即视为做出决定：只有当你选择了新镜像时，系统才会在下一次终端调用时重建容器，且仅在新镜像拉取成功后才会执行重建（若遇到私有标签、拼写错误的标签或镜像仓库故障，系统会保持当前容器继续运行，而不会让你处于无容器可用的状态）。切换镜像的影响如下：`/root` 和 `/workspace` 下的文件会保留（它们是位于宿主机 `~/.hermes/sandboxes/` 下的目录），在容器内通过 `apt`/`pip`/`npm -g` 安装的软件包需要按需重新安装，且 Python 3.11 的虚拟环境需要在 3.13 下重建。Gateway 和定时任务（cron）不会代你做决定；它们会保留现有沙箱并记录提示日志。升级时，原本照抄模板而显式写着旧版默认值的配置会被重置为未设置（该值属于模板复制，而非用户固定）。无论配置了什么镜像，Modal 都会恢复其快照，Daytona 都会复用其带标签的沙箱，因此那里的现有沙箱不受影响，只有新建的沙箱才会使用新镜像。桌面进程会以镜像内的非特权用户 `pn`（uid 1000）运行；容器内的 Chromium 会附带 `--no-sandbox` 参数（Docker 的 seccomp 配置文件禁止创建 Chromium 自带沙箱所需的用户命名空间；此时容器本身即为沙箱）。

沙箱内的运行时状态（X 套接字、Cookie、启动器日志）存放在 `<sandbox tmp>/hermes-bot-desktop/<profile>/` 下；宿主机仅在 `<HERMES_HOME>/bot-desktop/` 下保留一个标记文件。浏览器配置文件（登录状态、Cookie）存放在沙箱内桌面用户的主目录 `~/.hermes/bot-desktop/browser-profile` 中，由智能体的浏览器和程序坞的 **Browser** 图标共享。它遵循容器自身的持久化生命周期：在持久化容器停止和重启期间会保留，但在临时容器销毁或你确认切换镜像时会随之清除（切换镜像会替换容器的可写层）。之所以特意不将其放在容器的临时目录下，是因为 Docker 会将该目录挂载为一个小型 tmpfs，每次容器停止时都会被清空。浏览器工具截取的截图会被复制回宿主机，以确保 `MEDIA:` 路径正常工作；面板的缩略图在沙箱内部抓取；而 `browser_exec` 与凭据库自动填充功能则通过同一 `docker exec` / `ssh` 通道转发的端口来连接沙箱中的 Chromium。

## 配置

```yaml
bot_desktop:
  geometry: "1440x900" # 屏幕尺寸；查看器会缩放以适应面板大小
  auto_start: false # 设为 true 可在首次调用 computer_use 或使用有界面浏览器时自动启动
  min_free_memory_mb: 1536 # 空闲内存低于该值时拒绝启动（0 = 从不检查）
  idle_stop_minutes: 30 # 无人使用达到该时长后停止屏幕（0 = 保持运行）
  placement: auto # auto | terminal | gateway — 参见“屏幕运行位置”
```

`auto_start` 默认关闭。你可以从 Desktop 的 Screen 面板点击 **Start screen** 启动屏幕，或运行 `hermes computer-use screen start`；对于无头宿主机，如果希望智能体在首次调用 `computer_use` 或打开有界面浏览器（`browser.headed: true`）且当前无可用显示器时自动拉起屏幕，可以将此标志设为 `true`。

每个智能体的状态存放在各自的 `<HERMES_HOME>/bot-desktop/` 目录下（包括 RFB Unix 套接字、Xauthority、启动器日志以及各智能体独立的 xfconf 配置）。

## 工作原理

- **TigerVNC `Xvnc`**：每个智能体对应一个进程，同时充当 X 服务器和 RFB 服务器，仅在权限为 `0600` 的 Unix 套接字上监听。没有 TCP 端口，也无需 VNC 密码：只有以 Gateway 所属用户身份运行的进程才能访问它（参见上文的威胁模型），而 Gateway 的 WebSocket 桥接则是经过身份认证的访问入口。
- **Xfce**：在私有 D-Bus 会话下按组件方式启动（`xfsettingsd`、`xfwm4 --compositor=off`、`xfdesktop`、`xfce4-panel`），不启动 `xfce4-session`，因此不会有任何组件尝试锁屏或连接 `logind`。
- **Hermes Desktop**：内置了 noVNC。它通过正常的已认证连接向 Gateway 请求一次性票据（`display.observe`），并向 `/api/display/ws` 打开一个同级 WebSocket 连接；Gateway 会将 RFB 流透传过去。不会暴露任何新端口；该面板同样适用于本地、SSH、URL+token 以及 Hermes Cloud 连接。
- **控制权租约。** Gateway 会在 RFB 字节层面直接丢弃来自未持有租约的查看器的键盘、指针和剪贴板消息；noVNC 的 view-only 标志仅用作 UI 提示。同一个租约也控制着 `computer_use` 和浏览器工具的访问权限。它以文件形式存放在 `<HERMES_HOME>/bot-desktop/` 下：没有该文件表示由智能体持有控制权（全新智能体的默认状态）；如果文件存在但无法读取或解析，则会执行故障安全锁定——智能体会被视为已锁定，直到下一次成功交接并重写该文件为止。Xvnc 绝不会将屏幕剪贴板推送给查看器（`-SendCutText=0`），因此旁观者不会收到当前控制者复制的内容；但向屏幕内粘贴依然正常工作。
- **显示绑定。** 启动器会导出 `DISPLAY`、`XAUTHORITY` 和 D-Bus 地址；为该智能体启动的每个 cua-driver 和有界面浏览器都会继承这些变量，因此智能体绝不会在人工正在使用的显示器上执行操作。
## 故障排除

- **"Screen packages missing"（缺少屏幕软件包）** — 点击窗格中的 **Install on host**，或在运行代理的机器上（而不是运行 Hermes Desktop 的电脑上）运行显示的安装命令。在某个安装任务运行期间，窗格会拒绝启动第二个安装任务。
- **屏幕启动后随即停止** — 查看 `<HERMES_HOME>/bot-desktop/launcher.log`。
- **接管控制期间输入产生错误字符** — 屏幕使用 US 键位映射以使 RFB keysyms 与 cua-driver 保持一致；一旦 Xvnc 提供支持，noVNC 会发送原始键码（QEMU 扩展按键事件），因此当你持有控制权时，非 US 物理键盘上受布局影响的按键（如 Y/Z、各类符号）会按对应的 US 键位输入。输入密码时请注意这一点，或者在该 `DISPLAY` 上使用 `setxkbmap` 更改键盘布局。
- **离开后代理提示 `human_has_control`** — 点击窗格中的 **Hand back**（若页面重新加载过，则点击 **Hand back (force)**）。在命令行中，运行 `hermes computer-use screen stop --force` 可以释放租约并停止屏幕（不加 `--force` 时，只要人类持有控制权，该命令就会拒绝执行，因此运行手册绝不会中断正在进行的接管）；运行 `hermes computer-use screen start` 即可重新启动屏幕并由代理掌握控制权。

### 在 WSL 下测试

WSL2 属于受支持的 Linux 主机：`screen status` 会将其识别为受支持环境，并提供该窗格。但在首次启动时会遇到一个 WSLg 的特殊问题：WSLg
<!-- no-tmp: ok — the X11 socket directory is fixed by the protocol, not a scratch path -->

会将 `/tmp/.X11-unix` 挂载为只读，导致 `Xvnc` 无法创建显示套接字，并在 `launcher.log` 中报错 `Cannot establish any listening sockets` 后退出。在启动屏幕之前，请先将该挂载替换为可写目录：

```bash
sudo umount /tmp/.X11-unix  # no-tmp: ok — X11 socket directory, fixed by the protocol
sudo mkdir -p /tmp/.X11-unix && sudo chmod 1777 /tmp/.X11-unix  # no-tmp: ok — same
```

下次重启 WSL 时该挂载会恢复；届时请重新执行上述两条命令。