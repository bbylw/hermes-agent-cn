---
sidebar_position: 4
---

# 同时运行多个 Gateway

在同一台机器上以受管服务的形式运行多个 [agent](./profiles.md)——每个都拥有各自独立的 Bot Token、会话和记忆。本页涵盖相关的运维要点：批量启动所有服务、跨 agent 查看日志、防止主机休眠，以及处理常见的 launchd/systemd 异常情况。

如果你只运行一个 Hermes agent，则无需阅读本页——基础知识请参阅 [Agents](./profiles.md)。如果你的实例位于_不同_的机器上，且需要通过同一个桌面应用同时连接，请参阅[将桌面应用连接到多个 Hermes 实例](./multi-connection-desktop.md)。

## 适用场景

当你需要同时让两个或更多 Hermes agent 保持在线时，就需要用到这种配置。常见场景包括：

- 一个 Telegram Bot 用于个人助理，另一个用于编程 agent
- 每位家庭成员一个 agent，或每个 Slack 工作区一个 agent
- 同一套配置的沙盒环境与生产环境实例
- 研究 agent + 写作 agent + 定时任务（cron）驱动的 Bot——各自拥有隔离的记忆与技能

每个 agent 都会自动获得对应平台的独立进程守护项：LaunchAgent（`ai.hermes.gateway-<name>.plist`）、systemd 用户服务（`hermes-gateway-<name>.service`）、通过 `sudo hermes gateway install --system` 安装的 systemd **系统**服务（通过 `User=` 以调用者用户身份运行）、Windows 计划任务，或 s6/Docker 服务；而桌面应用则会为每个 agent 启动独立的 `hermes serve` 后端。本指南介绍如何对它们进行统一管理。

## 快速开始

```bash
# 创建配置文件（仅需一次）
hermes profile create coder
hermes profile create personal-bot
hermes profile create research

# 分别配置
coder setup
personal-bot setup
research setup

# 将每个 Gateway 安装为受管服务
coder gateway install
personal-bot gateway install
research gateway install

# 全部启动
coder gateway start
personal-bot gateway start
research gateway start
```

就是这么简单——三个彼此独立的 agent 各自运行在自己的进程中，崩溃时以及用户登录时都会自动重启。
## 替代方案：所有智能体共用一个网关（多路复用） [#alternative-one-gateway-for-all-profiles-multiplexing]

上述模式采用**每个智能体一个进程**。另一种替代方案是**单多路复用网关**：只需一个网关进程——无论由哪个智能体启动——即成为唯一的入站进程，并为这台机器上的_所有_智能体处理消息。

默认智能体的生命周期操作动词都作用于该进程。命名智能体可以仅停止或重启自己的机器人，而无需停止宿主进程：

- 当宿主网关正在运行时，执行 `hermes -p <name> gateway run` 会**附着（attach）**到该进程，而不会启动第二个进程：它会打印宿主网关的 PID 和已托管集合，然后以状态码 0 退出。如果 `<name>` 尚未被托管，它会请求宿主网关重新扫描 `profiles/`，并在返回结果包含该智能体后完成附着；仅当宿主网关无法托管该智能体时，才会拒绝（返回非零状态码）。
- `hermes gateway start --all` / `restart --all` 指向的是_这唯一一个宿主多路复用器_。它们绝不会清扫机器上的所有网关进程；对于仍在运行独立网关的智能体，命令只会报告提示并给出单行迁移命令 `hermes gateway migrate --multiplex`，绝不会将其强行终止。
- `hermes gateway run --replace` 会接管**正在托管当前智能体**的进程，无论它是由哪个智能体启动的。当宿主锁的持有者是另一个智能体的独立网关（即尚未迁移的每智能体独立集群）时，它永远不会托管当前智能体，因此 `--replace` 会像普通的 `run` 一样在旁启动一个新进程，而不会因拒绝启动而在进程管理器下引发反复重启风暴。旧版本的 Hermes 曾写入一个 systemd 插入配置（`hermes-gateway.service.d/20-replace.conf`）来为服务单元强制加上 `--replace`；现在 `hermes update` / `hermes gateway restart` 会移除该文件。`hermes gateway run --force` 则完全不询问宿主进程，直接启动一个单独的网关（这是宿主进程卡死或响应异常时的应急逃生通道）。
- 在服务管理器下，附着操作会以 75 而非 0 退出——systemd、s6 和 launchd 都会在短暂延迟后重启返回 75 的单元，因此该服务单元会持续重试，并在宿主进程消失的那一刻自动接管。
- 同时启动的两个服务单元可能都检测到尚无宿主进程；此时由宿主锁决定由哪一个运行，未抢到锁的一方以 75 退出，并在重试时附着上去。`--replace` 不会跳过这项检查（每个生成的服务单元都带有该参数），只有 `--force` 才会跳过。

多路复用**默认开启**（`gateway.multiplex_profiles` 默认为 `true`），但遵循一条安全规则：_未设置_的标志只是请求默认网关在启动时进行判断，而非强制结论。每次启动时，它都会运行与 [`hermes gateway migrate --multiplex`](#migrating-from-per-profile-gateways) 相同的预检，仅在合并操作安全时才启用多路复用——即存在两个或更多智能体、没有仍在运行独立网关的次级智能体（无论是存活进程、已安装的服务，还是 s6 下实际处于 _up_ 状态的独立智能体槽位）、没有重复的机器人凭据，且没有缺少 `/p/<profile>/` 入口的端口绑定平台。**未设置即表示开启**：若无任何阻塞项，网关就会开启多路复用，并将 `gateway.multiplex_profiles: true` 写入默认智能体的 `config.yaml`（保留原有注释），使配置文件与运行时行为保持一致。否则，网关启动后将仅托管默认智能体，并在存在其他智能体的主机上**高调提示**：在网关启动时输出方框警告，列出未被托管的智能体名称、阻塞原因和修复方法；在 `hermes update` 摘要和 `hermes gateway status` 中显示同样的方框提示；在仪表板中展示横幅（`/api/status` 会携带 `multiplex_standalone_reason`）。单智能体安装不会收到警告——因为没有其他智能体需要托管。拒绝启用多路复用时，配置文件不会被写入任何内容。

**显式**配置的 `true` 会跳过迁移预检，除非负责启动的智能体通过 `gateway.standalone: true` 主动退出多路复用：

- `gateway.multiplex_profiles: true`（迁移命令所写入的配置）会无视预检结果直接开启多路复用——因为这是由你或迁移工具做出的决定。
- `gateway.multiplex_profiles` **目前只有一个有效值：`true`**，并且系统会自动为你写入。未设置该键时，网关会解析为开启状态，并在默认智能体的 `config.yaml` 中显式写出。`false` **已被弃用**：网关会就地将其重写为 `true`，并在当次启动以及下一次 `hermes update` 摘要中打印一次性的方框通知——绝不会静默切换。如需运行每智能体独立网关，应在对应智能体自己的配置中设置 `gateway.standalone: true`（这是一项临时过渡垫片，并非官方支持的拓扑结构），或针对下文的边界情况使用 `--force`。
- 进程环境变量中的 `GATEWAY_MULTIPLEX_PROFILES` 会以与显式 `true` 相同的方式覆盖未设置该键时的判断。
- **命名**智能体自身 `config.yaml`（`profiles/<name>/config.yaml`）中的 `gateway.standalone: true` 是一项**临时兼容垫片**（见[下文](#temporary-gatewaystandalone-true)）：宿主网关不会托管该智能体，而该智能体无需 `--force` 即可运行自己的网关。即使同时设置了 `multiplex_profiles: true`，它的网关也只托管它自己（见[禁止新建独立网关](#no-new-per-profile-gateways)）。若在默认智能体上设置该键，系统会发出警告并将其忽略——默认智能体本身就是宿主网关。该配置键没有对应的环境变量。

其他进程（`hermes -p <name> gateway start`、仪表板、`hermes gateway migrate`）绝不会猜测未设置的标志是如何裁定的：它们会直接读取正在运行的默认网关的 `served_profiles` 记录，仅在没有任何网关运行时才回退去读取显式标志。

### 何时优先选择多路复用

- 在容器/VPS 部署环境中，维护 N 个进程管理器单元、N 个端口和 N 个 PID 文件会带来过重负担。
- 存在大量低流量智能体，每个都单独占用一个完整进程并不划算。
- 你希望只需启动、监控和重启单一进程。

“每智能体一个进程”已不再是可以_隐式选择_的拓扑：命名智能体在不带 `--force` 时执行 `gateway install` / `gateway start` 会被拒绝（见[禁止新建独立网关](#no-new-per-profile-gateways)）。在多路复用仍存在功能缺口期间，若某个智能体仍需运行自己的网关，可在其自身的 `config.yaml` 中临时设置 `gateway.standalone: true`；而当真正的系统边界阻碍合并时——例如智能体集群分散在不同 UNIX 用户下，或 `HERMES_HOME` 位于 `<default home>/profiles/` 之外——每个智能体都可以继续通过 `--force` 来独立运行。

### 固定该标志

未设置该标志时，默认网关会在每次启动时自行判断（见上文）。要固定其行为，请在作为宿主进程运行网关的智能体（通常是**默认智能体**）上进行设置，然后重启其网关——设为 `true` 即使在启动预检本会拦截的情况下也会强制开启多路复用（`false` 已被弃用并将被忽略）：

```bash
hermes config set gateway.multiplex_profiles true
hermes gateway restart
```

或者等效地，在默认智能体的 `~/.hermes/config.yaml` 中配置：

```yaml
gateway:
  multiplex_profiles: true
```

（为方便起见，该标志也支持作为顶层配置项 `multiplex_profiles: true` 写入。）开启多路复用后，默认网关会枚举所有智能体，使用每个智能体各自的凭据拉起其已启用的平台，并将每条入站消息路由至所属智能体。每一轮对话都会解析目标智能体的配置、技能、记忆、SOUL **以及模型提供商密钥**——凭据绝不会在智能体之间共享。

宿主网关会自动托管未挂起的次级智能体。对已挂起的智能体执行 `gateway start` 即可将其重新上线。

### 如何在不停止宿主网关的情况下停止单个智能体 [#stopping-one-profile-without-stopping-the-host]

对于由宿主多路复用器托管的命名智能体：

```bash
hermes -p coder gateway stop     # 挂起 coder；其他配置继续运行
hermes -p coder gateway start    # 取消挂起 coder 并重新托管
hermes -p coder gateway restart  # 使用当前配置重新连接 coder
```

`stop` 会先在该智能体的主目录中写入 `gateway.parked` 标记文件，再请求宿主网关停止该智能体的适配器，并将其定时任务从后续调度周期中排除。该标记在宿主网关重启后依然有效。文件内容会被忽略，空文件即可生效。自动化部署时可以预先创建 `<profiles-root>/coder/gateway.parked`，使新安装的智能体保持离线状态。挂起操作不会删除智能体、其会话记录或定时任务。

`start` 会移除该标记，然后请求正在运行的宿主网关托管该智能体。若没有运行中的宿主网关，它会移除标记并走常规启动流程；如果收到提示，请从默认智能体启动宿主网关。`restart` 会在不写入挂起标记的情况下先取消托管再重新托管该智能体，从而重新读取其配置。对于**已挂起**且没有运行独立网关的智能体，`restart` 的行为等同于 `start`：它会移除标记并热加载托管该智能体（而带着 `--force` 与标记并存启动的独立网关仍保持其自身的重启逻辑）。这些操作不会中止已由定时任务周期分派出去的工作。

宿主网关还会每 30 秒重新扫描一次：手动添加该标记会取消托管对应智能体；手动移除该标记则会使其恢复可托管状态。如果控制套接字未能确认请求，CLI 会给出提示，下一次重新扫描时仍会应用该标记状态。适配器的拆除或重新连接可能需要额外时间。在标记文件存在期间，`hermes -p coder gateway status` 会报告 `parked (hermes -p coder gateway start)`。

负责启动的智能体无法被取消托管。默认智能体上的标记会被忽略并给出警告；其生命周期命令及 `--all` 变体仍保留对整个宿主网关的操作行为。单独运行的 `--force` 网关则保留其自身的进程生命周期。

仪表板和桌面端中针对已托管智能体的 **Stop** / **Start** 按钮执行同样的逻辑：Stop 会将其挂起（`/api/gateway/stop?profile=coder` 会调用 `hermes -p coder gateway stop`），Start 会在宿主网关存活时将其取消挂起，且 `/api/status` 会列出 `parked_profiles`。对_未处于_挂起状态的命名智能体执行 Start 仍会返回 `409`——否则它将需要运行一个属于自己的网关。

#### 挂起状态（Parked）与 `gateway.standalone: true` 对比

这两者绝不会同时作用于同一个智能体，且互不蕴含：

| 智能体状态                              | 宿主网关是否托管   | `-p X gateway stop`                      | `-p X gateway start`                     |
| --------------------------------------- | ------------------ | ---------------------------------------- | ---------------------------------------- |
| 已托管（默认情况）                      | 是                 | 将其挂起（写入标记 + `unserve-profile`） | 已在托管中                               |
| 已挂起（存在 `gateway.parked`）         | 否，直到取消挂起   | 已处于挂起状态                           | 取消挂起（移除标记 + `serve-profile`）   |
| 独立运行（`gateway.standalone: true`）  | 从不               | 停止**其自身的**网关进程；不写入标记     | 启动其自身的网关                         |

`gateway.standalone` 优先级更高：宿主网关绝不会为独立运行的智能体写入 `gateway.parked`，也绝不会托管它（无论是否挂起），因此针对该智能体的 `stop` 和 `start` 仍保持各自独立的进程级语义。挂起是多路复用模式下原生的单智能体下线方式——正是它填补了“单智能体停止/重启”的功能缺口，而此前保留[临时垫片](#temporary-gatewaystandalone-true)正是为了应对这一需求。
### 插件在其他位置运行的智能体 [#profiles-a-plugin-runs-elsewhere]

如果某个插件将智能体的整个后端运行在此主机之外的某处（例如在沙箱中），它会使用
`<hermes root>/profiles_run_elsewhere/<profile>.json` 来标记该智能体，文件内容为
`{"plugin": "<plugin name>", "since": "<ISO 8601 time>"}`。只要该文件存在，
无论插件当前是否在运行，主机上的任何组件都不会运行该智能体：

- 主机 Gateway 不会为其提供服务（包括平台适配器、cron、看板监听器和
  `/p/<profile>/` 路由），Desktop 的 cron 定时器也会跳过它；
- 不会为它构建智能体实例；在标记之前已经构建的实例不再执行后续轮次，
  主机上的任何 cron 定时器（Gateway 的、Desktop 的，或 cron 提供程序的内置回退机制）
  也不会运行它的任务；
- `hermes -p <profile> chat`、`acp`、`cron run`、`cron tick`、`serve` 和
  `dashboard` 会退出，并输出指明该插件名称的提示信息；
- `hermes -p <profile> gateway run` 会以退出码 78 退出，`hermes gateway ensure`
  也会拒绝启动它（`profile_runs_elsewhere`）；
- 仪表盘针对它的 cron、会话、文件和 Webapp 请求会返回 `409`，
  看板调度器会将分配给它的卡片保留在 `ready` 状态
  （`skipped_nonspawnable`）。

默认智能体也可以被标记。主机 Gateway 默认以默认智能体的身份运行，
因此一旦默认智能体被标记，主机 Gateway 就会拒绝启动；请在标记 `default` 之前先停止它。
对于正在运行的主机 Gateway，当有命名智能体被新标记时，Gateway 会在下一次重新扫描
（30 秒）时将其移除。如果是直接以被标记智能体自身身份启动的 Gateway 或
`hermes serve` / `hermes dashboard` 后端，标记文件不会自动终止该进程：它不会再为该智能体
执行任何后续轮次或 cron 任务，但进程本身会一直保持运行直到被手动停止，因此在标记前请先停止它。
即使标记文件无法读取，该标记仍然生效，只是此时无法获知对应的插件名称。

当智能体处于标记状态时，主机进程在启动时不会从其主目录加载任何环境变量文件或密钥源：
`hermes -p <profile> …` 命令以及在该主目录下启动的插件自身主机进程，均不会读取该目录中的
`.env` 或 `.op.env`，也不会解析其中的任何 `secrets:` 密钥源；同时，为该智能体提供服务的
主机 Gateway 或仪表盘同样不会解析这些密钥源。执行标记的插件会自行提供其主机进程所需的内容。
之后单独查询某个值的命令同样无法从该 `.env` 中获取任何内容，因此 `hermes -p <profile> status`
和 `hermes -p <profile> config` 会显示该智能体的密钥未设置，并附带一行原因说明；
不过，通过插件主机进程保存的密钥仍会写入该文件。主机命令也不会启动该智能体自身配置文件中所指定的
任何组件：`hermes -p <profile> hooks test` 不会运行任何 shell hook，`hermes -p <profile> mcp test`
（或 `mcp add`）会在启动或调用 MCP 服务器之前直接拒绝执行。

标记文件位于 Hermes 根目录下，而绝不会放在智能体的主目录中，因此智能体自身的后端无法将其删除。
主机端的插件代码可通过[公共插件 API](../developer-guide/plugins/public-api.md)
中的三个函数来设置、读取和清除该标记：

```python
from hermes_cli.profiles_run_elsewhere import (
    clear_profile_run_elsewhere, mark_profile_run_elsewhere, run_elsewhere,
)

mark_profile_run_elsewhere("ops", "my-plugin")   # before the backend starts elsewhere
entry = run_elsewhere("ops")                     # entry.plugin == "my-plugin"; None when unmarked
clear_profile_run_elsewhere("ops", "my-plugin")  # once that backend has stopped
```

对于归属另一个插件的标记，`mark_profile_run_elsewhere` 和 `clear_profile_run_elsewhere`
会抛出 `ValueError`。其他写入方应先在该文件夹下以 `.` 开头的文件名写入文件，再将其重命名覆盖为
`<profile>.json`。只有当该文件夹不存在时，才表示没有任何智能体被标记：如果该位置存在其他类型的文件，
或该文件夹无法读取，主机将不会运行任何智能体，直到该问题被修复为止。唯一的例外是无权访问该文件夹的进程。
插件会将该文件夹排除在其所运行的后端环境之外，因此这类进程不会应用上述任何拒绝策略，
该后端得以继续正常运行其自身的智能体。若要重新在此主机上运行该智能体，请在插件中将其关闭。
如果插件已被卸载或无法再加载，拒绝提示信息中会指明标记文件路径：删除该文件即可让 Hermes 重新在此主机上
运行该智能体。当插件仍在运行该智能体时，请勿删除此文件。

### 不再新建按智能体独立的 Gateway [#no-new-per-profile-gateways]

默认情况下，单个主机 Gateway 会为所有智能体提供服务，命名智能体不会拥有各自独立的 Gateway。
如果没有使用下述的排除配置，无论主机 Gateway 当前是否在运行，
`hermes -p coder gateway install`（以及 `start`、`run` 和
`hermes -p coder setup` 中的服务配置步骤）都会拒绝执行并以退出码 78 退出：

```
❌ Profile 'coder' does not get a gateway of its own.
  Exactly one gateway per host is the inbound process for every
  profile. Starting a separate gateway for this profile would
  double-bind its platforms (two pollers on one bot token, port
  conflicts).

  Install or start the host gateway from the default profile; it serves this one too:

    hermes gateway install

  Or fold an existing per-profile fleet onto one host gateway:

    hermes gateway migrate --multiplex

  A separate per-profile gateway (for a fleet split across UNIX users or a
  HERMES_HOME outside profiles/) needs --force:  hermes -p coder gateway install --force

  Temporary compatibility path while multiplexing gaps are closed: set
  gateway.standalone: true in profiles/coder/config.yaml,
  then wait for the host gateway to rescan (<=30s) or send its rescan-profiles control verb.
  (gateway.standalone is a temporary compatibility shim while multiplexing gaps are fixed;
  it will be removed once they are — plan to fold this profile with `hermes gateway migrate --multiplex`.)
```

当主机 Gateway 已经在运行并为该智能体提供服务时，第一行会显示
`The host gateway already serves profile 'coder'.`，并附带主进程的 PID 与所服务的集合，
同时提示执行 `hermes -p default gateway restart`。在仪表盘中点击命名智能体的 **Start** 按钮
也会返回相同的拒绝提示。

### 临时方案：`gateway.standalone: true`

:::warning[仅作临时向后兼容，并非长期保留的拓扑结构]
仅保留多路复用（multiplex-only）是既定演进方向：每台主机由一个 Gateway 为所有智能体提供服务。
此前在尚未补齐所有功能缺口时就完成了切换——目前尚待解决的缺口包括次级智能体上的 WhatsApp 网桥与中继，
以及仪表盘作用域隔离；按智能体粒度的停止/启动/重启问题已通过[停驻机制](#stopping-one-profile-without-stopping-the-host)解决——
这导致原本依赖独立按智能体 Gateway 的集群一度突然无法使用。
提供 `gateway.standalone: true` 就是为了让这些集群**在相关缺口修复期间**能够继续工作。
一旦这些缺口修复完成，该配置项将被移除，并在发布说明中提前通知；所有输出该提示的界面也均已注明这一点。
请勿基于此配置搭建新环境：如果是全新部署，请直接使用主机多路复用器。如果目前确实有某个功能缺口阻碍了你的使用，
请设置此配置项，并提交或顶赞对应的 issue，以便我们尽早移除这一兼容垫片。
:::

在智能体自身的 `config.yaml` 中设置 `gateway.standalone: true`：

```yaml
# profiles/coder/config.yaml
gateway:
  standalone: true
```

设置后，主机 Gateway 将不再为该智能体提供服务，启动日志中会记录
`profile 'coder' is standalone (gateway.standalone: true); not served by this gateway`。
此时无需 `--force` 即可执行 `hermes -p coder gateway install|start|run`。
如果正在运行的主机 Gateway 仍将该智能体列在其服务集合中，该命令会拒绝执行，直到完成下一次重新扫描：
请等待下一次重新扫描（正常情况下最多 30 秒），或向主机 Gateway 发送 `rescan-profiles` 控制指令。
无需重启主机 Gateway。

移除该配置项后，该智能体即可重新由主机 Gateway 接管。若该智能体自身的 Gateway 仍在运行，
主机 Gateway 会跳过添加并记录日志提示必须先将其停止。停止该独立 Gateway 后，
主机 Gateway 会在下一次重新扫描时接管该智能体。

独立智能体的平台适配器、cron、webhook 入口和看板通知仅在其自身的 Gateway 运行期间工作，
不再由主机多路复用器或 `hermes serve` 托管。请将 webhook 客户端指向该独立 Gateway 自身的监听端口；
主机上的 `/p/<profile>/` 入口将不再为其提供服务。该监听器会从智能体自身的 `.env` 或
`config.yaml` 中解析端口，因此当它与主机 Gateway 同时启用了 API 服务器或 webhook 入口时，
请为该智能体单独配置 `API_SERVER_PORT` / `WEBHOOK_PORT`；如果两个 Gateway 都保留默认端口，
它们会同时尝试绑定同一端口而冲突。cron 目标选择器中仍会将独立智能体列为
`bot-chat:<name>` 目标，但主机 Gateway 无法向这些目标投递消息。

`hermes -p coder gateway status` 会在显示该智能体自身的 Gateway 状态之前输出
`standalone by config (gateway.standalone: true)`，而 `hermes gateway status`（默认）
会在已服务集合之后将其列为 `standalone by config: coder`。`hermes gateway migrate --multiplex`
会保留该智能体不做迁移，并输出 `Standalone by config (gateway.standalone: true), left alone`。
WhatsApp 网桥和中继会像在普通独立 Gateway 中一样，运行在该智能体自身的 Gateway 进程内。

`--force` 并非用于触发这一兼容垫片的途径；它依然只用作拒绝提示中提到的两种边界情况的应急方案
（跨多个 UNIX 用户拆分的集群，或位于 `profiles/` 之外的 `HERMES_HOME`）：
它会安装一个真正的按智能体独立的服务，并且该服务（其 `ExecStart` 中不带 `--force`）
之后可以持续正常启动。
### 开启多路复用后有哪些变化

开启多路复用会改变部分行为。这些变化均不适用于通过 `gateway.standalone: true` 选择退出多路复用的智能体，也不适用于在受阻主机上通过 `--force` 单独运行 Gateway 的智能体。

#### 1. 次级智能体不得启动独立的 Gateway [#1-secondary-profiles-must-not-start-their-own-gateway]

当多路复用器正在运行时，命名智能体的 `gateway run` 会直接附着到该多路复用器上；而 `gateway install` 则会拒绝创建新进程（退出码 78）。CLI 会在调用服务管理器之前就拒绝该操作，从而避免产生永久失败的 systemd 单元或 launchd 无限重启循环。请使用上文提到的按智能体执行的 `stop`、`start` 和 `restart` 命令来管理宿主机内的卫星智能体。对默认智能体执行 `hermes gateway stop` 仍会将所有由其托管的智能体一并下线。
仪表盘和桌面应用遵循与 CLI 相同的规则：对于受托管的智能体，“Stop”操作会将其挂起，“Start”操作会将其恢复（见上文）；对未挂起的命名智能体执行“Start”会返回 `409` 并附带相同的说明（在 System 页面中显示为内联提示）。“Restart”会重启多路复用器（即实际为该智能体提供服务的进程），而不是执行注定失败的 `-p coder gateway restart`。由于该重启会重新连接设备上的所有机器人，这两个应用都会先弹窗询问 _“Restart the shared gateway? All bots on this device reconnect: default, coder, research”_（列表内容来自当前运行 Gateway 的 `served_profiles`），并在完成后提示 _“Shared gateway restarted (3 bots)”_。独立运行的智能体则保持普通的重启行为。`/api/status?profile=coder` 会通过 `gateway_shared_with` 字段返回同一份列表（独立 Gateway 该字段为 null）。
“受托管（Served）”状态是从正在运行的 Gateway 自身记录（默认主目录下的 `gateway_state.json` 中的 `served_profiles`）中读取的，因此即使仅通过默认智能体环境变量中的 `GATEWAY_MULTIPLEX_PROFILES` 启用了多路复用器，或者在 Gateway 启动后才新增了智能体，该状态依然保持准确。

初始化配置流程也遵循同样规则：`hermes -p coder setup gateway`、`hermes -p coder setup`、`hermes -p coder gateway setup` 和 `hermes -p coder import` 会配置该智能体的机器人，但会为受托管的智能体跳过“安装 Gateway 后台服务”这一步，并输出 _"Agent 'coder' is already served by the default multiplexer"_，而不是注册一个注定无法存活的孤立 unit 或 plist。只需添加机器人 Token，正在运行的多路复用器便会自动接管。

多路复用器是唯一的入站进程；如果再启动第二个智能体 Gateway，会导致该智能体的平台被重复绑定。如果某个智能体确实需要独立进程，请通过 `gateway.standalone: true` 退出多路复用（参见[不再新建按智能体划分的 Gateway](#no-new-per-profile-gateways)）；仅当存在隔离边界阻碍合并时，才传入 `--force`（`run`、`start`、`install` 和 `restart` 均支持该参数）。因此，本页前文提到的跨智能体生命周期封装脚本在多路复用模式下**不会**被使用——请直接管理宿主或各个命名智能体。

#### 2. HTTP 入站平台通过 `/p/<profile>/` URL 前缀访问

次级智能体的 HTTP 入站流量会通过默认智能体的**唯一**监听器按智能体前缀到达，而**不是**占用第二个端口：

```
# default profile
POST http://host:8644/webhooks/<route>
# the "coder" profile, same listener
POST http://host:8644/p/coder/webhooks/<route>
```

若前缀中的智能体未知或未配置，将返回 `404`。在 `api_server` 监听器上，响应体为 `{"error": "Unknown or unconfigured profile", "code": "profile_unknown"}`；客户端应以 `code` 字段作为判断依据（较旧版本的 Gateway 仅返回 `error` 文本）。该共享监听器即默认智能体的 `api_server` 端口（若未启用 API 服务器，则为 `webhook` 端口）；它提供三类带智能体前缀的路径：

- **`api_server` 与 `webhook` 采用镜像转发**，而非重复创建实例。`/p/coder/v1/...` 和 `/p/coder/webhooks/<route>` 均由默认智能体自身的适配器在 coder 的作用域下处理。因此，次级智能体**不应**自行启用 `api_server` 或 `webhook`（仪表盘会返回 `409` 予以拒绝；在次级智能体的 `.env` 中配置 `API_SERVER_KEY` 或 `WEBHOOK_ENABLED` 只会接入凭据，不会启动新的监听器）。
- **其余所有入站端口平台均以共享监听器模式运行。** 当次级智能体配置 Twilio SMS、LINE、Teams、BlueBubbles、Microsoft Graph、WhatsApp Cloud、企业微信回调或飞书 Webhook 模式时，系统会为其构建**独立**的适配器实例但不绑定端口；默认监听器会将 `/p/<profile>/<the adapter's usual path>` 转发给该实例。参见[多路复用器下的入站端口平台](#inbound-port-platforms-under-the-multiplexer)。
- **WhatsApp（bridge）按已配对的智能体分别运行。** 请使用 `hermes -p work whatsapp` 为每个次级智能体单独配对。每个智能体使用各自的会话和 bridge 端口；未配对的智能体会被跳过，并返回 `whatsapp_unpaired` 及相应的配对修复指引。参见[WhatsApp 多智能体配置](messaging/whatsapp.md#multiple-profiles)。
- **Relay 仍作为默认智能体拥有的共享入口。** 请在默认智能体上启用并配置 Relay，然后通过 `profile_routes` 将入站消息路由到各个智能体。仅在次级智能体中配置的 Relay 会被报告为未托管（not served）。通过 `gateway.standalone: true` 选择退出多路复用的智能体，则会像普通独立 Gateway 一样在自己的 Gateway 中运行独立 Relay。

身份验证遵循 URL 中指定的智能体。不带前缀的端点将继续使用默认监听器现有的凭据。

- `/p/coder/...` 的 API 服务器请求必须使用 `~/.hermes/profiles/coder/.env` 中的 `API_SERVER_KEY`；默认监听器的密钥会被拒绝。在多路复用器下，该密钥仅用于校验前缀权限——不会在次级智能体中开启第二个 `api_server` 监听器，因此你无需在次级智能体的 `config.yaml` 中显式固定 `platforms.api_server.enabled: false`。
- 指向 `coder` 的 Webhook 路由必须在默认智能体 `config.yaml` 中现有的路由专属 `secret` 旁声明 `profile: coder`。随后，该密钥仅在 `/p/coder/webhooks/<route>` 上有效，在其他任何智能体前缀下都会被拒绝。
- 未设置 `profile` 的 Webhook 路由仍归默认智能体所有，无法通过命名智能体前缀访问。动态订阅也采用相同的绑定方式：`hermes webhook subscribe <name> --route-profile coder` 会将 `profile: coder` 写入默认 Gateway 的 `webhook_subscriptions.json` 并打印 `/p/coder/webhooks/<name>` URL（可通过 `hermes webhook ls` 查看绑定关系）。请使用 `--route-profile`，而不要使用全局参数 `-p coder`：`-p` 会将订阅写入 coder 自己的订阅文件中，而默认 Gateway 的 Webhook 适配器并不会读取该文件。
- 消息投递也遵循同样的绑定规则。带有 `profile: coder` 的路由回复（或 `deliver_only` 消息）会通过 **coder** 对应 `deliver` 平台的适配器发出；当未设置 `deliver_extra.chat_id` 时会回退到 **coder** 的主频道；而 `github_comment` 投递则会使用 `profiles/coder/.env` 中的 `GH_TOKEN` / `GITHUB_TOKEN` 来运行 `gh`。如果 coder 没有配置该平台的适配器，投递将失败（502），而不会借用其他智能体的机器人发送；同理，默认路由也绝不会借用仅在次级智能体上启用的平台。对于共享机器人的卫星智能体（自身没有独立机器人，仅通过 `profile_routes` 接入），它只能通过共享机器人向路由映射到自己的会话投递消息，这与其定时任务（cron job）和 `send_message` 发送遵循相同的规则；向任何其他目标（包括未配置路由的主频道）投递都会失败（502）。除 Telegram、Slack、Matrix 和 Mattermost（它们的线程 ID 作用域限定在会话内）之外，在所有其他平台上，若目标包含 `thread_id`，则需要存在明确指定该 `thread_id` 的路由；仅匹配会话的路由无法覆盖该目标。
- `/p/coder/api/platforms/<platform>/events` 回调由 coder 的适配器负责验证并分发；当 coder 未配置对应适配器时，回调将返回 503。

当目标智能体未配置 `API_SERVER_KEY` 时，命名 API 请求会执行故障关闭（默认拒绝）。安全配置错误依然属于致命错误：例如，某个采用 `open` 独立策略的平台如果未设置 `GATEWAY_ALLOW_ALL_USERS` 或该平台专属的允许全部用户开关，仍会直接中止 Gateway 启动，而不会静默忽略这个不安全的智能体。

#### 多路复用器下的入站端口平台

独立运行的 `hermes -p coder gateway run` 会将 coder 的 Twilio、LINE、Teams 等 Webhook 服务器绑定到各自独立的端口上。而在多路复用器下，这些适配器仍然归 coder 所有——使用 `profiles/coder/.env` 中的相同凭据和相同的 `config.yaml`，回复也通过 coder 的频道发出——但它们**不再绑定任何端口**。默认智能体的共享监听器会将 `/p/coder/<path>` 转发给它们，其中 `<path>` 与适配器独立运行时所服务的路径完全一致。请求会由 **coder** 的适配器使用 **coder** 的密钥（Twilio 认证令牌、LINE 频道密钥、Teams 应用凭据、BlueBubbles 密码等）进行验证，并在 coder 的运行时作用域下执行；默认智能体自身的 `/path` 不受影响，而对于没有配置对应路径适配器的智能体，请求会返回 `404`，绝不会路由到其他智能体的机器人。

| 平台 | 次级智能体在共享监听器上的回调 URL | 使用命名智能体的以下凭据验证 |
| ---- | ---------------------------------- | ---------------------------- |
| Twilio SMS (`sms`) | `https://<host>/p/<profile>/webhooks/twilio` | `TWILIO_AUTH_TOKEN` 签名（`SMS_WEBHOOK_URL` 必须为此 URL） |
| LINE (`line`) | `https://<host>/p/<profile>/line/webhook`（媒体文件：`/p/<profile>/line/media/...`） | `LINE_CHANNEL_SECRET` |
| Microsoft Teams (`teams`) | `https://<host>/p/<profile>/api/messages` | `TEAMS_CLIENT_ID` 对应的 Bot Framework Token |
| BlueBubbles (`bluebubbles`) | `http://<host>/p/<profile>/bluebubbles-webhook`（自动向服务器注册） | `BLUEBUBBLES_PASSWORD` |
| Microsoft Graph (`msgraph_webhook`) | `https://<host>/p/<profile>/msgraph/webhook` | `extra.client_state` |
| WhatsApp Cloud (`whatsapp_cloud`) | `https://<host>/p/<profile>/whatsapp/webhook` | `WHATSAPP_CLOUD_APP_SECRET` / 验证令牌 |
| 企业微信回调 (`wecom_callback`) | `https://<host>/p/<profile>/wecom/callback` | 应用的回调 Token / AES 密钥 |
| 飞书 Webhook 模式 (`feishu`) | `https://<host>/p/<profile>/feishu/webhook` | `FEISHU_VERIFICATION_TOKEN` / `FEISHU_ENCRYPT_KEY` |

`<host>` 是位于默认智能体监听器前端的公网主机名（如内网穿透隧道或反向代理）；若智能体配置中设置了自定义的 `webhook_path`，`/p/<profile>` 之后的路径也会随之相应调整。Gateway 会在启动时记录准确的 URL：

```
[sms] profile 'coder' is served on the default profile's shared listener:
http://127.0.0.1:8642/p/coder/webhooks/twilio (point the vendor's callback URL at this path ...)
```

所有状态界面都会重复显示该 URL，以便你知道该向平台控制台粘贴哪一个地址：

```
$ hermes -p coder gateway status
✓ Gateway is running via the default-profile multiplexer
  Manage it from the default profile: hermes gateway status

Inbound callback URLs on the shared listener:
  line: http://127.0.0.1:8642/p/coder/line/webhook
  sms: http://127.0.0.1:8642/p/coder/webhooks/twilio
```

在默认智能体上执行 `hermes gateway status` 和 `hermes status` 也会按受托管智能体列出相同的 URL；而在查看对应智能体时，仪表盘的 Channels 页面和桌面端的 Messaging 页面也会将它们显示为各平台的 `ingress_url`。默认智能体自身的 `api_server` 和 `webhook` 对受托管智能体也以同样方式报告——状态显示为 **connected**，对应的 `ingress_url` 分别为 `http://127.0.0.1:8642/p/coder/v1` 和 `.../p/coder/webhooks/<route>`——因为该智能体自身并没有为它们创建适配器，而是由默认监听器在 `/p/coder/` 前缀下直接响应。在多路复用器下，次级智能体 `.env` 中按智能体配置的 `SMS_WEBHOOK_PORT`、`LINE_PORT`、`TEAMS_PORT` 等端口变量会被忽略（不会绑定端口）；一旦该智能体切换为独立运行的 Gateway，这些端口配置就会重新生效。

#### 3. 按凭据区分的平台仍需为每个智能体配置独立 Token [#3-per-credential-platforms-still-need-their-own-token-per-profile]

轮询/长连接类平台（Telegram、Discord、Slack、Matrix、Signal 等）可以正常进行多路复用，但每个启用该类平台的智能体都必须提供**自己独立**的机器人 Token——同一个 Token 不能同时被两个智能体轮询。如果两个智能体配置了相同的 `(platform, token)`，Gateway 会记录一条同时列出这两个智能体名称的错误日志，并挂起**重复**的适配器（在运行时状态中显示为 `fatal / duplicate_credential`），同时最先占用凭据的适配器以及其他所有智能体仍会继续运行——Gateway 本身不会退出。由于默认智能体的适配器会优先连接并声明占用其凭据，因此被挂起的总是次级智能体的适配器（参见[Token 冲突防护](#token-conflict-safety)——规则并未改变，只是现在改为在同一个进程内部强制执行）。

#### 4. 会话键（Session key）按智能体划分命名空间 [#4-session-keys-are-namespaced-by-profile]
每个 Agent 的会话都存储在 `agent:<profile>:…` 命名空间下，因此同一平台或聊天中的两个 Agent 在共享的会话存储中绝不会发生冲突。**default** Agent 会一字不差地保留原有的 `agent:main:…` 命名空间，因此现有的 default Agent 会话不受影响——无需迁移，也不会产生孤立的历史记录。所有需要读取会话键的 Gateway 路径——包括重启后的委派完成回调、关闭通知、按用户线程对同级 Agent 运行执行的 `/stop`、`/undo` 以及 QQ 审批按钮——也同样支持 `agent:<profile>:…` 格式，因此次级 Agent 能够获得与默认 Agent 一致的行为。唯一可能与默认 Agent 命名空间冲突的名称（即字面上名为 `main` 的 Agent）会使用 `agent:main~:…` 作为键前缀，从而保留各自的会话及各自的 `profiles/main/state.db`。

每个 Agent 的数据行都会写入**各自独立的** `state.db`：具名 Agent 写入 `profiles/<name>/state.db`，default Agent 写入启动主目录——即使写入操作发生在另一个 Agent 的路由轮次或后台 tick 中也是如此。Desktop/TUI 后端自身的存储同样固定在其启动时所在的主目录下，而 Bot Chat 的旁路 Agent（`prompt.background`）则会持久化在各自父对话的同一位置。

#### 5. 单一 PID/锁文件与统一状态视图

整个多路复用器仅有一个进程级 PID 和锁文件（位于默认主目录下）。在 default Agent 上运行 `hermes status --full` 会报告多路复用器状态并列出其所服务的 Agent（`Serves: coder, research`）。`hermes -p coder status` 和 `hermes -p coder gateway status` 会报告 `"running via the default-agent multiplexer"`，而不是 `"stopped"`。仪表盘的 `/api/status?profile=coder` 与 Channels 页面会将该多路复用器显示为 `coder` 当前运行的 Gateway，并以 `coder` 自身的适配器作为其平台列表。唯一的 `gateway_state.json` 位于默认主目录下：次级适配器会以 `<profile>:<platform>` 条目的形式出现在 `served_profiles` 旁；系统不会为每个 Agent 单独写入 Gateway 状态文件。

`hermes -p coder cron status` 会指明单个宿主 Gateway 及其所服务的 Agent——`Scheduler host: the host gateway (PID 4211) serving profiles default, coder`——然后检查 `coder` 自身的定时器心跳以及上次成功 tick 的状态。如果心跳缺失或已过期，系统会给出警告，而不会无条件判定为运行正常。当被服务的 Agent 没有最新心跳时，`cron list` 和 `cron create` 也会发出警告。`cron status` 还会补充这些轻量级检查不会读取的 tick 失败详情。

当没有 Gateway 承担宿主角色时，`cron status` 会提示你启动**唯一**的宿主 Gateway（`hermes --profile default gateway install` / `gateway run`），并确保它正在服务该 Agent。按 Agent 安装独立服务的说明仅会显示在 `LEGACY (pre-multiplex topology, not recommended)` 下：这样做会在宿主机上启动第二个 Gateway 进程。`hermes doctor` 也遵循同样的规则——在 s6 下，它会报告 `Host gateway: the host gateway (PID 4211) serving profiles default, coder` 而不是按 Agent 统计的槽位数量，将任何仍在受管运行中的独立 Agent 槽位标记为 LEGACY，并且即使你是在某个被服务的 Agent 下运行 doctor，它也会检查宿主 systemd 单元的 linger 设置。`state.db` 占用进程信息行同样会标明共享宿主进程的名称，因此 `"3 process(es) holding the DB open"` 提示会清楚说明停止它将影响哪一个 Gateway 以及哪些 Agent。

#### 保持**不变**的部分

每个 Agent 的 `.env` 凭据隔离依然保留，甚至更加严格：Agent 的密钥始终从其自身作用域解析，绝不会合并到共享环境中。诸如 MCP 服务器和 Kanban 工作进程等子进程只能看到所属 Agent 自身的密钥——包括由外部密钥源（如 1Password、Bitwarden 等）注入的凭据：为 Agent B 启动的 stdio MCP 服务器只会收到 B 在该密钥名下对应的值，如果 B 没有该密钥则收不到任何值，绝不会拿到 default Agent 的值。MCP 服务器按 **Agent 维度**连接：两个均将某个服务器命名为 `github` 并使用各自令牌的 Agent 会建立两条连接，各自只能看到自己的工具；仅当多个 Agent 的 `mcp_servers` 配置完全一致（路由**且**凭据均相同，包括 mTLS 的 `client_cert`/`client_key`）时才会共享同一条连接，且所有者的 `/reload mcp` 会为共享连接的 Agent 重新注册工具，无需它们各自重载。`auth: oauth` 服务器绝不跨 Agent 共享：每个 Agent 都在各自的 `mcp-tokens/` 下保存自己的令牌并打开独立的连接。启动时会依次连接各个 Agent，且在单个 Agent 内部最多同时连接 `mcp.discovery_concurrency` 个服务器（默认为 4，`0` 表示不限制），这样包含大量 stdio 服务器的 Agent 集群就不会在同一瞬间拉起所有辅助进程。信任策略也保持按 Agent 隔离：即使一个 `trust: untrusted` 的 Agent 共享了 `trust: full` Agent 的连接，在每次可能产生写入的调用前仍会向其发起确认；`supports_parallel_tool_calls` 也仅对设置该项的 Agent 生效。终端设置（`terminal.backend`、`terminal.cwd`、`terminal.docker_volumes`、`terminal.docker_shared_container_key`、SSH 目标等）同样在每个路由轮次按 Agent 解析：未配置某项终端键的 Agent 会使用文档记录的默认值，绝不会继承启动 Agent 的配置；如果某个 Agent 的 `config.yaml` 或 `.env` 无法解析，系统会拒绝执行终端操作，而不会让它在其他 Agent 的沙箱策略下运行。媒体传输凭据防护（即 `MEDIA:` 附件背后的拒绝列表——包括 `.env`、`auth.json`、`config.yaml`、`state.db`、会话记录以及 OAuth 令牌存储）覆盖 `profiles/` 下的所有 Agent，因此任何 Agent 的轮次都无法将其他 Agent 的密钥或聊天记录作为附件随回复发送。权限认证同样按 Agent 隔离：`GATEWAY_ALLOW_ALL_USERS`、`GATEWAY_ALLOWED_USERS` 以及所有平台允许列表或全员放行开关都从所属 Agent 的 `.env` 中读取——default Agent 开启开放访问绝不会放开次级 Agent 的机器人，而仅在自身 `.env` 中开启的次级 Agent 也会按其配置生效。写入 Agent `config.yaml` 的单机器人行为配置（`require_mention`、`mention_patterns`、`allow_bots`、`reactions`、`auto_thread`、`free_response_auto_thread`、`dm_policy`、`ignored_channels`、Matrix `session_scope` 等）也是如此：次级 Agent 的 YAML 绝不会进入共享进程环境，因此不会成为 default Agent 的策略，default Agent 的 YAML 也绝不会控制次级机器人。`terminal.env_passthrough` 允许列表、自动指定的默认主频道，以及保护各 Agent 自身 `config.yaml` 的写入防护，同样按 Agent 解析。Kanban、Agent 作用域的 skills/memory/SOUL 以及模型路由，在单进程多路复用下的按 Agent 行为与各自运行独立 Gateway 时完全一致。

出站身份同样按 Agent 隔离。当为 Agent `P` 运行的轮次调用 `send_message` 工具（发送消息或媒体）时，会通过 `P` 自己的机器人发布；属于 `P` 会话的 `"Gateway shutting down/restarted"` 与 `/update` 通知、从 `P` 的聊天中设置的 `/loop` 定时唤醒，以及 `P` 的 Discord 机器人的未授权斜杠命令运维告警（发送至 `P` 的主频道）也均是如此。如果 `P` 在该平台上没有已连接的机器人，发送会明确报错失败——绝不会回退使用 default Agent 的机器人。

工具与记忆提供方的凭据也遵循同一规则。托管 OCR（`FIRECRAWL_API_KEY`）、Modal / Browser Use 云端开关、mem0 OSS OpenAI 密钥、xAI 视频以及所有记忆提供方身份标识（`MEM0_USER_ID`、`SUPERMEMORY_CONTAINER_TAG`、`OPENVIKING_ACCOUNT/USER`、`HINDSIGHT_BANK_ID`、`HERMES_HONCHO_HOST`）均从当前路由到的 Agent 的 `.env` 中读取，因此次级 Agent 的记忆会写入**它自己**的账号/库/项目（或提供方的按 Agent 默认位置），绝不会写入 default Agent 的空间。自定义端点也与其密钥绑定同行——包括 `OPENAI_BASE_URL`、`XAI_BASE_URL`、`NOUS_INFERENCE_BASE_URL`、`GATEWAY_PROXY_URL`，以及 Firecrawl / Browserbase / Supermemory / Honcho / Hindsight URL——从而确保一个 Agent 的密钥绝不会被发送到另一个 Agent 的代理或自托管服务器。`WEIXIN_HOME_CHANNEL`、`HERMES_LANGUAGE` 与 `display.language`，以及 `hooks.outbound[].secret_env` 同样按 Agent 隔离；此外，当次级会话被逐出时，会话结束后的记忆提取也会在该 Agent 自身的作用域下运行。

单轮运行时设置同样跟随所路由的 Agent：`agent.max_turns`、`fallback_providers`、`file_read_max_chars`、`tool_output.*`、`browser.*` 超时时间、`timezone`（包括传递给 `execute_code` 沙箱的 `TZ`）、媒体传输策略（`gateway.strict`、`media_delivery_allow_dirs`、`trust_recent_files*`），以及用于辅助调用的 Nous `auth.json`，全部从当前处理该轮次的 Agent 读取，绝不会从 Gateway 启动时所属的 Agent 读取。按 Agent 划分的状态文件（`processes.json`、`checkpoints/`、沙箱快照存储、飞书评论规则/配对信息）以及 Gateway hooks 亦是如此：每个 Agent 的 `hooks/` 目录都会独立加载，并且仅针对该 Agent 的事件触发。Shell hooks 会以被路由 Agent 的 `HERMES_HOME` 运行，其环境中不包含 default Agent 的密钥，且其 stdin 负载中会携带一个 `profile` 字段，标明触发该 hook 的 Agent 名称。

#### 按 Agent 隔离的项目 [#what-is-isolated-per-profile]

以下是速查清单，列出多路复用轮次中会从**自身** Agent 解析、且绝不与 default 或其他同级 Agent 共享的各项配置与状态：
| 涉及项 | 解析来源 | 智能体缺失该项时的行为 |
| --- | --- | --- |
| 提供商密钥、Bot Token、`config.yaml` 中的 `${VAR}` 引用 | 智能体自身的 `.env`（其密钥作用域） | 保持未解析状态 / 无适配器——绝不会使用默认智能体的值 |
| 授权控制（`GATEWAY_ALLOW_ALL_USERS`、`GATEWAY_ALLOWED_USERS`、各平台白名单及允许全部用户选项） | 所属智能体自身的 `.env` 和 `config.yaml` | 默认关闭——默认智能体的开放配置绝不会向辅助智能体的 Bot 开放权限 |
| 斜杠命令权限控制（`allow_admin_from`、`user_allowed_commands`、`group_allow_admin_from`；参见 [斜杠命令](../reference/slash-commands.md)） | 收到消息的 Bot 所属的智能体——辅助智能体自身的平台 `extra` 配置块控制其 Bot，而非使用默认智能体的配置 | 故障闭锁（Fail closed）：若多路复用器尚未加载某个被服务智能体的配置，则将其权限控制为**空**管理员列表且无任何用户启用的命令，因此仅能运行始终允许的基础命令（`/help`、`/whoami`）——绝不会回退到默认智能体的开放策略 |
| HTTP 端点（`/p/<profile>/api/...`、`/p/<profile>/webhooks/...`、平台事件回调） | 指定智能体的 `API_SERVER_KEY`、绑定 `profile:` 的 Webhook 路由以及其自身的适配器 | 返回 `401`（API 服务器）或 `404`（Webhook 路由，包括签名错误）；在没有适配器时投递会返回 `502`/`503`，绝不会借用其他智能体的 Bot |
| 入站端口平台（`/p/<profile>/webhooks/twilio`、`/p/<profile>/line/webhook`、`/p/<profile>/api/messages` 等） | 指定智能体自身的适配器及其密钥（Twilio Auth Token、LINE Channel Secret、Teams 应用、BlueBubbles 密码等）；回复也通过该适配器发出 | 密钥错误时返回 `401`/`403`，智能体没有对应适配器时返回 `404`——绝不会使用默认智能体的适配器 |
| 适配器设置（`*_REQUIRE_MENTION`、`*_REACTIONS`、`*_ALLOW_BOTS`、`*_PROXY`、Discord 的 `allow_mentions`、Matrix 的 `allowed_users` / `ignore_user_patterns`、Webhook 主机/端口/URL、Matrix 线程/会话/E2EE 策略、Discord 回溯/附件上限、Buzz 回复模式、A2A Agent Card / 公开 URL、WhatsApp 桥接策略、Yuanbao 主频道） | 所属智能体，按以下优先级解析：显式 `.env` 值 → 其自身的 `config.yaml` → 适配器默认值 | 采用文档中说明的适配器默认值——绝不会使用默认智能体的设置。单智能体安装仍严格遵循各平台文档所述的环境变量覆盖 YAML 规则 |
| `MEDIA:` 附件拒绝列表 | 在检查时枚举 `profiles/` 下的每个主目录及默认主目录 | 单轮对话绝不可能附加其他智能体的 `.env`、`auth.json`、`state.db`、会话记录或 Token 存储文件 |
| stdio MCP 子进程环境 | 安全基线环境变量 + 该智能体作用域内密钥源名称对应的值（不含 Hermes 托管凭据）+ 服务器自身的 `env:` | 智能体缺失的变量名不会出现在子进程中——不会穿透回退到默认智能体 |
| 出站消息发送（`send_message`、关机/重启/`/update` 通知、`/loop` 唤醒、绑定 `profile:` 的 Webhook 投递、`github_comment` Token） | 智能体自身已连接的适配器及其 `.env` | 明确报错失败；绝不会通过默认智能体的 Bot 发送 |
| 会话命名空间 | `agent:<profile>:…`（默认智能体保持为 `agent:main:…`） | 同一聊天中的两个智能体绝不会共享历史记录 |
| 日志 | 智能体各自独立主目录下的 `agent.log` / `errors.log` / `gateway.log` | — |
| 终端沙箱设置（`terminal.*`、SSH 目标） | 智能体自身的 `config.yaml` | 使用文档说明的默认值；配置无法解析时拒绝执行 |
| 单轮对话的工作目录（未设置 `terminal.cwd` 时） | 与独立 Gateway 规则相同：本地后端为 `$HOME`，其他情况为沙箱默认值 | 绝不会使用启动多路复用器进程时所在的目录 |
| 命令审批（`command_allowlist`、“始终允许”选项） | 智能体自身的 `config.yaml` | 默认智能体的“始终允许”绝不会预先批准辅助智能体的命令；辅助智能体的选择会保存到其自身的配置中 |
| 沙箱凭据文件挂载（`terminal.credential_files`）、`security.redact_secrets`、`browser.*` 引擎/有头模式标志、`lsp.*`、辅助提供商健康标记、`logs/mcp-stderr.log` | 智能体自身的 `config.yaml` / `.env` | 使用文档说明的默认值——绝不会使用启动智能体的缓存值 |
| 云 SDK 凭据客户端（Bedrock boto3 客户端与模型发现、Azure Entra 凭据）、凭据拉取的模型目录（DeepInfra、插件提供商上下文长度限制、Nous 推理上限、Ramp Router 推理强度、xAI / OpenRouter 图像模型、自定义端点 `/models`）、计算机操作（computer-use）辅助视觉路由、远程后端探测文本、习得的图像 Token 成本、`display.skin`、访客铸造（guest-mint）退避、横幅技能、Yuanbao“活跃”适配器、Langfuse 客户端 | 智能体自身的 `.env` / `config.yaml` / `<home>/cache` | 使用文档说明的默认值——绝不会使用启动智能体的缓存值或其凭据 |
| 会话搜索参数（`sessions.search_slow_ms`） | 智能体自身的 `config.yaml` | 使用文档说明的默认值——绝不会使用默认智能体的桥接值 |
| RoomLink 能力目录及其向远程 Bot 通告的已签名执行策略（`approvals.mode`、`agent.max_turns`、`platform_toolsets.api_server`） | 请求所指定的被服务智能体（`/p/<profile>/v1/room-members/...`、RPC `profile` 参数）；每个目录都**必须**提供 `target_profile`——没有 `HERMES_PROFILE` 回退机制 | 邀请/能力查询会失败并指出有问题的 `target_profile`；不存在的智能体会被直接拒绝，绝不会从启动智能体的配置中解析 |
| 平台代理（`TELEGRAM_PROXY`、`DISCORD_PROXY`、`HTTPS_PROXY` 等） | 智能体自身的 `.env` | 直接连接——绝不会使用默认智能体的代理 |
| Desktop/仪表板后端中的 MCP 发现 | 每个被服务智能体主目录执行一次 | 在另一智能体已启动后再被选中的智能体，仍会独立发现其自身的 `mcp_servers` |
| 从 Desktop / TUI 会话中更改的设置（`/busy`、`/verbose`、`/approval`、`/cwd`、主题与显示开关） | 拥有该会话的智能体的 `config.yaml`，即使 RPC 仅携带会话 ID 也是如此 | 仅写入该会话所属智能体的配置；启动智能体的 `config.yaml` 及其 `TERMINAL_CWD` 绝不会被修改 |
| Desktop/仪表板后端及按智能体划分的定时任务触发器中的 MCP 连接 | 即使关闭了 `gateway.multiplex_profiles`，仍按每个被服务智能体分别建立连接索引——与多路复用器规则相同 | 具有不同凭据的同名 `mcp_servers` 条目会建立独立连接；被服务智能体绝不会以其他智能体的身份调用服务器 |
| 仪表板操作（由 Desktop/仪表板派生的 `hermes -p <name> …`） | 经过清理并固定为该智能体 `HERMES_HOME` 的子进程环境 | 子进程会加载其自身的 `.env`；不会继承仪表板智能体的 Token 和端口 |
| 代表被服务智能体执行操作的每个子进程（斜杠命令工作进程、Bot Chat 投递、A2A 转发、`key_cmd` 辅助程序、浏览器驱动） | 在清理凭据后的基础环境之上加载该智能体自身的 `.env` + 密钥源——无论是否启用 `gateway.multiplex_profiles`（包括 Desktop/仪表板的 `?profile=` 路由） | 子进程中不存在该变量——仅通过 systemd / Compose / Shell 传入启动进程的密钥绝不会被其他智能体的子进程继承 |
| 为其他智能体派生的子进程中的授权门控（`*_ALLOWED_USERS` / `*_ALLOWED_CHANNELS` / `*_IGNORED_CHANNELS` / `*_ALLOW_ALL_USERS` / `*_ALLOW_BOTS`、`GATEWAY_ALLOW*`）——包括仪表板 `hermes -p <name>` 操作、看板工作进程、Bot Chat 投递、更新后按智能体执行的 `gateway restart` | 子进程自身加载的 `.env` / `config.yaml` | 默认关闭（采用文档说明的适配器默认值）——由 unit 文件或 Shell 导出到父进程中的门控变量会在子进程启动前被清除，因此智能体 B 绝不会套用智能体 A 的频道或用户列表；同一智能体的子进程则会保留 |
| 在嵌入宿主中检测已路由智能体（该宿主会将当前被服务智能体镜像到实时 `HERMES_HOME` 环境变量中以供旧版读取器使用，如 Hermes WebUI） | 宿主通过 `hermes_constants.pin_process_hermes_home()` 固定的启动主目录；MCP 连接键、被服务智能体子进程的启动环境剥离逻辑、桥接的允许全部种子值以及 `terminal.*` 环境桥接保护均以此作为比对基准 | 若未进行固定，实时环境变量即视为启动主目录，与此前行为完全一致——从不修改 `HERMES_HOME` 的宿主无需任何额外配置 |
| 同时服务其他智能体的 `hermes serve` / 仪表板进程中，启动（默认）智能体自身的凭据 | 进程环境变量之上叠加其 `.env` + 密钥源，并在**首次服务其他智能体的那一刻冻结**；之后不再重新读取 | 仅在进程环境变量中轮换的凭据（如 `systemctl set-environment`、未重新 exec 的已刷新 `op run` 包装器）在进程重启前不会被读取——请将需要轮换的密钥放入 `.env` 或密钥源中，或在轮换后重启进程 |
| 定时任务 `.env` 调优参数（`HERMES_CRON_TIMEOUT`、`HERMES_MODEL` 回退值、`HERMES_CRON_MAX_PARALLEL`、预填充文件）、工作进程 / Bot Chat 子进程环境 | 智能体自身的 `.env`；子进程绝不会继承默认智能体的 `.env` 设置或桥接的 `TERMINAL_*` 策略 | 使用定时任务默认值或模型拒绝执行，行为与独立运行的 `hermes -p <name> gateway run` 完全一致 |
| 智能体任务的看板工作进程及通知 | 任务负责智能体的 `.env` + `config.yaml`（工具集固定设置、终端后端、媒体策略、显示语言） | — |
| `/loop` 定时触发、`background_process_notifications` 开关、`notice_delivery`、后台进程检查点恢复 | 所属智能体自身的 `state.db` / `config.yaml` / `processes.json` | — |
| 回复流式输出（`streaming:` 配置块：`enabled`、`transport`、编辑节流间隔、光标；以及 `gateway.streaming` 写法） | 被服务智能体自身的 `config.yaml`，在 Gateway 启动时加载一次 | 采用流式输出默认值（关闭）——未配置 `streaming:` 块的智能体不会因为默认智能体开启了流式输出而随之开启；可通过 `hermes -p <name> config set streaming.enabled true` 启用 |
设计上**共享**的内容包括：进程本身、其 PID/锁文件及 `gateway_state.json`（位于默认主目录）、唯一的 HTTP 监听器，以及 `profile_routes` 路由表（在默认智能体上声明）。

### 哪些智能体会由多路复用器提供服务 [#which-profiles-are-served]

`gateway.multiplex_profiles: true` 会为默认智能体以及 `profiles/` 下的**每一个**活跃命名智能体提供服务，除非某个智能体在其自身的 `config.yaml` 中通过 `gateway.standalone: true` 选择退出——独立（standalone）智能体会运行自己的网关，不会被宿主进程纳入枚举范围（参见[不再为每个智能体单独启动网关](#no-new-per-profile-gateways)）。（此前的 `gateway.multiplex_profile_allowlist` 配置项已废弃；配置迁移会自动将其从 `config.yaml` 中移除。如果你不想让某个未选择退出的智能体被服务，可以将其归档或删除——执行 `hermes profile delete <name>`，或将其目录移出 `profiles/`。）已删除的智能体会留下墓碑标记（tombstone），永远不会被枚举；目录已被移除的智能体也绝不会因为正在处理的对话轮次、cron 调度器或日志路由而被重新创建。

被服务的智能体集合决定了 `/p/<profile>/` API 与 Webhook 前缀、运行时状态、智能体路由资格，以及进程内 cron 调度器会为哪些智能体触发定时任务（Desktop 后端的调度器在每个周期都会重新枚举同一集合——在 Desktop 运行期间创建或删除的智能体会无需重启即加入或退出调度集合——并且对于已有运行中的多路复用器或其自身网关正在服务的智能体，Desktop 调度器会自动让出控制权）。以 `hermes -p <name> gateway run` 启动的多路复用器同样会始终轮询其自身智能体的 cron 存储。

被服务的智能体集合是**动态实时更新的**。在多路复用器运行期间创建的智能体（通过 `hermes profile create`、仪表盘、Desktop 或 TUI）会立即获得服务：创建方会通过控制套接字通知多路复用器，同时多路复用器也会每 30 秒重新扫描一次 `profiles/` 作为兜底机制。一旦新智能体的 `config.yaml`/`.env` 中包含机器人 Token（创建操作通常先创建目录，再添加 Token），其适配器就会立即构建，默认智能体 `gateway_state.json` 中的 `served_profiles` 会随之更新，且 `hermes -p <name> gateway status` 会将其状态报告为已服务——全程无需重启，也不会影响其他智能体的适配器或正在进行的对话轮次。删除智能体时同样会停止并取消其适配器的路由；而 `hermes profile rename` 会在移动目录前先取消旧名称的路由，并为新名称热加载提供服务（仍绑定在旧名称上的适配器或 cron 调度器不会将旧名称“复活”）。“一凭证一轮询器”的规则依然适用：热添加的智能体如果复用了其他智能体的 Token，会因 `duplicate_credential` 错误而被挂起，绝不会作为第二个轮询器启动。

热服务还会同步扩展多路复用器的**智能体预留（agent reservation）**：新智能体的 `gateway.lock` 会被接管，并建立其独立的会话管理权，从而使 `hermes -p <name>` 能够识别该多路复用器为其所属进程（不会出现孤立的单智能体守护进程），并且在下次执行 `hermes gateway restart` 时能够整齐地重新接管整个集合。如果某个智能体的 `state.db` 无法打开，该智能体会被**挂起（parked）**——记录日志 `Profile '<name>' not served`，且不包含在 `served_profiles` 中——而其他所有智能体仍会正常启动；修复该存储后，重新运行 `hermes profile create` 或等待定期重扫即可恢复。

### 将共享机器人的聊天路由到智能体（`profile_routes`） [#routing-shared-bot-chats-to-profiles-profile_routes]

多路复用默认按**凭证**（每个智能体各自的机器人 Token）或按 **URL 前缀**（适用于 HTTP 平台的 `/p/<profile>/`）来选择智能体。当多个社区共享**同一个**机器人 Token 时——例如一个 Discord 机器人同时服务多个服务器（guild）——你还可以额外使用 `gateway.profile_routes` 将特定用户/服务器/频道/子区路由到不同的智能体：

```yaml
gateway:
  multiplex_profiles: true
  profile_routes:
    # An entire Discord server → one profile
    - name: acme-server
      platform: discord
      guild_id: "1234567890"
      profile: acme

    # One channel in that server → a different profile
    - name: acme-support
      platform: discord
      guild_id: "1234567890"
      chat_id: "9876543210"
      profile: acme-support

    # A Telegram group (no guild concept — chat_id only)
    - name: tg-group
      platform: telegram
      chat_id: "-1001234567890"
      profile: tg-profile

    # A WhatsApp DM — write the phone number; JID and LID forms also match
    - name: owner-whatsapp
      platform: whatsapp
      chat_id: "15551234567"
      profile: owner

    # One Teams user across DMs, groups, and channels (exact sender id)
    - name: teams-owner
      platform: teams
      user_id: "00000000-0000-0000-0000-000000000000"
      profile: owner
```

路由按累加特异性分数（specificity）进行匹配：`user_id` = 16、`thread_id` = 8、`chat_id` = 4、`guild_id` = 2。因此 `user_id + chat_id`（20 分）的优先级高于单独的 `user_id`（16 分），而后者又高于所有仅基于位置的路由（最高 14 分）。路由中声明的所有字段必须同时满足（逻辑与 AND），分数相同时保留声明顺序，且以频道为键的路由也会匹配父频道为该频道的子区（thread）/论坛帖子。未匹配到任何路由的消息会留在默认/当前活跃智能体中处理。被路由到的智能体享有上文所述的完整单智能体隔离（配置、技能、记忆、凭证、会话命名空间）。该路由机制适用于所有平台适配器，不仅限于 Discord。

`user_id` 指的是入站消息的**发送者**，按精确相等进行比较。它的可信度完全取决于上报该字段的适配器，因此仅应在入站阶段对发送者进行身份认证的平台上将其用作鉴权依据。在某些平台上，发送者 ID 也是按租户划分命名空间的——例如 Slack 的用户 ID 仅在工作区（workspace）内有效——因此如果网关同时服务多个工作区或服务器，请将 `user_id` 与对应作用域的 `guild_id`（Discord 服务器、Slack 工作区、Matrix 服务器）配对使用，而不要仅依赖用户 ID。

出于向后兼容考虑，省略 `user_id` 会使路由不受发送者限制。将其设为 `null`、空字符串或纯空白字符会使该路由失效，而不会将其放宽为匹配平台上的所有发送者。

按发送者路由的作用是选择智能体，它并非“默认拒绝”的鉴权机制。未匹配到任何路由的发送者会回退到默认/当前活跃智能体，这与未配置路由的频道行为完全一致。若想为某个人分配高权限智能体，同时让其他所有人使用受限智能体，请先声明高权限发送者的路由，再在其后添加一条面向受限智能体的全平台兜底（catch-all）路由，并保持平台自身的入站白名单处于启用状态。

除非路由通过 `bot_profile: <profile>` 显式指定了其他机器人，否则路由规则仅对**默认智能体的机器人**收到的消息生效。在 Telegram 私信（DM）中，同一用户对每个机器人的 `chat_id` 都是相同的（即该用户的 ID），因此如果不加此限制，原本针对共享机器人的 `chat_id` 路由也会捕获该用户发送给次级智能体专用机器人的私信。发送至次级智能体自有机器人的消息会留在该智能体中处理：

```yaml
# Pin one user's DM with team_b's OWN bot to a third profile
- name: teamb-owner-dm
  platform: telegram
  bot_profile: team_b
  chat_id: "72719239"
  profile: ops-for-team-b
```

被路由消息的鉴权始终由**接收该消息的机器人所属智能体**（凭借其 Token 与白名单）决定，包括智能体忙碌期间收到的后续追问以及 `/topic` 或 `/stop` 等轮次中指令检查；被路由的目标智能体本身无需保存白名单副本。对于没有自有机器人的被路由智能体，在网关重启后也会通过共享机器人接收后台通知（进程完成通知、心跳检测、异步委派结果）。

在 WhatsApp 和 WhatsApp Cloud 上，`chat_id` 路由能够跨用户身份格式进行匹配：一旦桥接器完成了配对，纯电话号码（`15551234567`）、JID（`15551234567@s.whatsapp.net`）和 LID（`…@lid`）均指向同一个人（这与会话键及适配器白名单所使用的规范化逻辑一致）。你可以在 `profile_routes` 中填写电话号码，无论 WhatsApp 下发的是 JID 还是 LID，入站私信都能正常匹配。如果尚未建立 LID 映射，号码形式仍可匹配 JID（会自动剥离后缀），但无法解析未知的 LID——在映射出现之前，这类入站消息会回退到默认智能体。群聊（`…@g.us`）不属于发送者身份标识，仍按精确匹配处理。Telegram 的数字 ID 逻辑保持不变。

使用 `profile_routes` 需要开启 `gateway.multiplex_profiles: true`；关闭多路复用时路由配置会被忽略。如果某条显式路由匹配成功，但其目标智能体未安装（或已被删除），网关会拒绝该入站请求并记录对应的路由和目标名称，而不会回退运行默认智能体。未匹配到任何路由的流量则继续保持原有的默认智能体处理行为。

由被路由智能体持有的 cron 任务也会通过共享机器人投递，但仅限于存在已启用的、且包含 `chat_id`/`thread_id` 并映射到该智能体的路由的目标（`guild_id + chat_id` 路由可使对应频道具备资格）——如果被路由智能体的任务指向了未配置路由的聊天（或指向了某个聊天、话题或子区，而匹配它的最具体路由指向了另一个智能体），则绝不会通过共享机器人发送。仅包含 `guild_id` 的路由不能使 cron 目标具备投递资格，需要为投递频道额外添加一条 `chat_id` 路由。声明了 `user_id` 的路由同样不具备资格：cron 没有经过认证的入站发送者，因此需要单独配置一条仅含位置信息的路由。Telegram 私信属于例外：Telegram 私信的 chat id 就是用户 ID，因此无需额外路由，仅凭 `user_id` 路由即可授权向该用户的私信投递 cron 消息。被路由智能体本身无需为此配置自己的 `platforms.<platform>` 代码块：共享机器人的发送授权来自路由规则，而非该附属智能体（satellite）的配置。

被路由智能体发起的 `send_message` 发送操作以及插件的 `ctx.platform_actions` 遵循相同的目标规则，但有一项补充：在对话轮次期间，只要入站路由匹配器会将该轮次所属的会话交给该智能体处理，该源会话也具备发送资格。这覆盖了仅含 `guild_id` 的路由、被路由频道下的子区以及 `user_id` 路由。目标校验基于消息实际送达的子区进行。未指定子区的目标代表该聊天的顶层区域（Telegram 的 General 话题、Slack/Matrix/Mattermost 频道、飞书或 Google Chat 群组），因此固定到某个特定话题或子区的路由不会覆盖聊天的其余部分。在 Discord 上，由于每个子区本身就是一个独立频道，子区的频道 ID 即代表该子区。除当前轮次所属子区外的其他子区，只有当匹配它的最具体路由指向该智能体（与入站分发选择的路由一致）时才具备资格。因此，聊天级别的路由不会覆盖已被更具体路由固定给其他智能体的话题或子区，这一规则对 cron 投递同样适用。
这里存在一个已知限制：当直接通过其自身的频道 ID 寻址 Discord 子区时，系统会将其视为普通频道进行匹配，因此不会参考将其作为子区（`thread_id`）匹配或通过其父频道/服务器匹配的路由。也就是说，针对该子区 ID 的 `chat_id` 路由可能会使其获得发送资格，即使入站分发实际上会将该子区交给另一个智能体处理。请勿将某个子区 ID 路由到一个智能体，同时又在其父频道或针对它的 `thread_id` 路由中指定另一个智能体。
如果无法读取主智能体的路由表，cron 自身的共享机器人视图会拒绝所有目标，直到恢复读取为止。在自身配置中启用了该平台的被路由智能体，仍会回退到运行中网关的校验逻辑，后者会对网关已加载的路由应用相同规则。
未指定子区的 Google Chat 发送操作会回复到该空间（space）最后一个入站子区下，因此一旦有路由将某个空间的任意子区固定给了其他智能体，被路由智能体向该空间发送的不带子区参数的消息就会被拒绝；此时请显式指定子区名称。
Webhook 投递永远无法通过当前轮次的会话获得资格，因为它们没有关联的入站会话。
表情回应（reaction）的校验依据是目标中指定的聊天与子区，而不是被回应消息本身所在的话题。因此，路由到整个聊天的智能体可以对该聊天中的任意消息添加表情回应，包括位于已路由给其他智能体的话题中的消息；而路由到单一话题的智能体在调用 `send_message` 添加表情回应时，必须在目标中指定该话题（`telegram:<chat>:<topic>`）。插件的 `ctx.platform_actions.add_reaction` 不包含子区参数；当它针对当前轮次自身的消息时，会自动使用当前轮次的话题或子区。

## 同时启动、停止或重启所有网关

CLI 原生仅提供单智能体生命周期管理命令。如需对所有智能体批量执行操作，请用 shell 循环将其封装起来。将下方代码片段保存至 `~/.local/bin/hermes-gateways` 并执行 `chmod +x` 赋予可执行权限：

```sh
#!/bin/sh
set -eu

# Add or remove profile names here as you create / delete profiles.
profiles="default coder personal-bot research"

usage() {
  echo "Usage: hermes-gateways {start|stop|restart|status|list}"
}

run_for_profile() {
  profile="$1"
  action="$2"
  if [ "$profile" = "default" ]; then
    hermes gateway "$action"
  else
    hermes -p "$profile" gateway "$action"
  fi
}

action="${1:-}"
case "$action" in
  start|stop|restart|status)
    for profile in $profiles; do
      echo "==> $action $profile"
      run_for_profile "$profile" "$action"
    done
    ;;
  list)
    hermes gateway list
    ;;
  *)
    usage
    exit 2
    ;;
esac
```

然后执行：

```bash
hermes-gateways start      # start every configured profile
hermes-gateways stop       # stop every configured profile
hermes-gateways restart    # restart all
hermes-gateways status     # status across all
hermes-gateways list       # delegates to `hermes gateway list`
```

:::tip
操作 `default` 智能体时使用的是 `hermes gateway <action>`（不带 `-p` 参数），而不是 `hermes -p default gateway <action>`。上方的封装脚本同时兼容了这两种形式。
:::
## 管理单个智能体 [#manage-one-profile]

每个智能体都会安装以下快捷命令：

```bash
coder gateway run        # foreground (Ctrl-C to stop)
coder gateway start      # start the managed service
coder gateway stop       # stop the managed service
coder gateway restart    # restart
coder gateway status     # status
coder gateway install    # create the LaunchAgent / systemd unit
coder gateway uninstall  # remove the service file
```

这些命令等价于 `hermes -p coder gateway <action>`——当智能体别名不在 `PATH` 中，或者需要在脚本中动态指定目标智能体时非常有用。

## 服务文件

每个智能体都会使用唯一名称安装各自的服务，因此各实例的安装文件绝不会冲突：

| 平台  | 路径                                                       |
| ----- | ---------------------------------------------------------- |
| macOS | `~/Library/LaunchAgents/ai.hermes.gateway-<profile>.plist` |
| Linux | `~/.config/systemd/user/hermes-gateway-<profile>.service`  |

默认智能体保留历史沿用的名称：`ai.hermes.gateway.plist` / `hermes-gateway.service`。

## 查看日志

每个智能体都会写入各自的日志文件：

```bash
# Default profile
tail -f ~/.hermes/logs/gateway.log
tail -f ~/.hermes/logs/gateway.error.log

# Named profile
tail -f ~/.hermes/profiles/<name>/logs/gateway.log
tail -f ~/.hermes/profiles/<name>/logs/gateway.error.log
```

同时实时查看所有智能体的日志：

```bash
tail -f ~/.hermes/logs/gateway.log ~/.hermes/profiles/*/logs/gateway.log
```

CLI 还内置了结构化日志查看器：

```bash
hermes logs -f                  # follow default profile
hermes -p coder logs -f         # follow one profile
hermes logs --help              # filters, levels, JSON output
```

## 查看实际运行中的服务

```bash
hermes profile list             # profiles + model + gateway state
hermes-gateways status          # full status across every profile
launchctl list | grep hermes    # macOS — PIDs and labels
systemctl --user list-units 'hermes-gateway-*'   # Linux — units
```

## 编辑配置

每个智能体都将配置保存在各自的目录中：

```
~/.hermes/profiles/<name>/
├── .env              # API keys, bot tokens (chmod 600)
├── config.yaml       # model, provider, toolsets, gateway settings
└── SOUL.md           # personality / system prompt
```

默认智能体直接使用 `~/.hermes/` 目录，其中包含相同的三个文件。

你可以使用任意编辑器或通过 CLI 修改这些配置：

```bash
hermes config set model.model anthropic/claude-sonnet-4    # default profile
coder config set model.model openai/gpt-5                  # named profile
```

编辑 `.env` 或 `config.yaml` 后，请重启对应的网关：

```bash
coder gateway restart
# or, for everything:
hermes-gateways restart
```

## 防止主机休眠

网关进程可以全天运行，但操作系统在空闲时仍可能会尝试进入休眠状态。以下是两种常用方案：

### macOS —— `caffeinate`

`caffeinate` 是 macOS 内置工具，无需安装，运行期间可阻止系统休眠。

```bash
caffeinate -dis                    # block display, idle, and system sleep
caffeinate -dis -t 28800           # same, auto-exit after 8 hours
caffeinate -i -w $(cat ~/.hermes/gateway.pid) &   # awake while default gateway runs

# Persistent: run in background and forget
nohup caffeinate -dis >/dev/null 2>&1 &
disown

# Inspect / stop
pmset -g assertions | grep -iE 'caffeinate|prevent|user is active'
pkill caffeinate
```

| 参数   | 作用                                       |
| ------ | ------------------------------------------ |
| `-d`   | 阻止显示器休眠                             |
| `-i`   | 阻止系统空闲休眠（默认）                   |
| `-m`   | 阻止磁盘休眠                               |
| `-s`   | 阻止系统休眠（仅限接通交流电源的 Mac）     |
| `-u`   | 模拟用户活动（防止屏幕锁定）               |
| `-t N` | `N` 秒后自动退出                           |
| `-w P` | 当 PID 为 `P` 的进程退出时随之退出         |

:::warning[合盖仍会导致 Mac 休眠]
`caffeinate` 无法覆盖 MacBook 由硬件触发的合盖休眠机制。如需合盖运行，请修改“节能器 / 电池”系统设置，或使用第三方工具。
:::

### Linux —— `systemd-inhibit` 或 `loginctl`

```bash
# Inhibit suspend while a command runs
systemd-inhibit --what=idle:sleep --who=hermes --why="gateways running" \
  sleep infinity &

# Allow user services to keep running after logout (recommended)
sudo loginctl enable-linger "$USER"
```

启用 linger 后，即使在断开 SSH 连接及系统重启后，你的 systemd 用户单元（包括 `hermes-gateway-<profile>.service`）仍会继续运行。

## Token 冲突保护

每个智能体在各个平台上都必须使用独立的机器人 Token。如果两个智能体共用了同一个 Telegram、Discord、Slack、WhatsApp 或 Signal Token，第二个启动的网关会拒绝启动，并报错指出存在冲突的智能体名称。在[多路复用模式](#alternative-one-gateway-for-all-profiles-multiplexing)下，同一规则只会挂起重复智能体的适配器，而共享网关本身会继续保持运行。

排查方法如下：

```bash
grep -H 'TELEGRAM_BOT_TOKEN\|DISCORD_BOT_TOKEN' \
     ~/.hermes/.env ~/.hermes/profiles/*/.env
```
## 从单智能体 Gateway 迁移 [#migrating-from-per-profile-gateways]

如果你的各个智能体目前仍在运行各自独立的 Gateway（即来自仅支持多路复用之前版本的独立 systemd 单元或 launchd 代理），默认 Gateway 的启动预检会使其暂时保持独立运行状态，直到这些独立 Gateway 被合并（未显式配置的默认 Gateway 绝不会对正在运行的实例组重复绑定端口）。除非遇到下文所述的真实边界阻碍，否则 `hermes update` 会自动为你完成合并；该合并操作也可通过一条命令手动完成，并且在处于半迁移状态的主机上（例如开关已开启、残留了旧服务单元，或两次操作之间发生崩溃）重新执行该命令时，它会继续完成剩余迁移，而不会直接报错“已启用多路复用”：

```bash
hermes gateway migrate --multiplex --dry-run   # 打印迁移计划及所有阻塞项；不做任何修改
hermes gateway migrate --multiplex             # 执行迁移（在 TTY 环境下会请求确认；传入 -y 可跳过确认）
```

该命令不提供 `--standalone` 反向回退选项：多智能体各自运行独立 Gateway 的架构不再是受支持的目标形态。遇到阻塞的实例组会继续按现状运行，每个智能体仍可通过 `hermes -p <name> gateway install --force` 维持独立安装——或者通过设置 `gateway.standalone: true` 选择退出宿主 Gateway 的托管（参见[不再支持新建单智能体 Gateway](#no-new-per-profile-gateways)），`hermes gateway migrate --multiplex` 会尊重该配置。

### Docker / Hermes Cloud（s6 托管容器）

在官方镜像内部，每个智能体都有一个 s6 槽位（`/run/hermes-service/gateway-<profile>`）。容器启动时会将所有 *命名* 槽位注册为停止状态，并将其自动启动意图合并到根槽位中，因此全新启动的容器默认即处于多路复用模式。**就地（in-place）**更新现在也无需重启容器即可收敛：`hermes gateway migrate --multiplex`（以及 `hermes update` 运行的钩子）会停掉所有仍在运行的命名槽位（通过 `s6-svc -d` 并写入 `down` 文件，防止进程监管器重启时将其拉起），按照与容器启动相同的规则将其启动意图合并至根槽位，然后重启根槽位。已注册为停止状态的槽位永远不会成为阻塞项——只有实际处于运行状态的槽位才会触发阻塞。该命令在容器内部唯一无法完成的操作是创建一个启动时未注册过的根槽位；遇到这种情况时，命令会明确指出并提示重启容器。

### `hermes update` 的行为

当更新成功完成，且当前安装环境满足以下条件——包含两个或更多智能体、至少有一个次级智能体正在运行自己的 Gateway（活跃进程或已安装的服务），且 `gateway.multiplex_profiles` 处于关闭状态——`hermes update` 会执行相同的预检：

- **没有任何阻塞项** → 自动执行迁移（与 `hermes gateway migrate --multiplex --yes` 走相同的代码路径），并输出具体执行的操作。该过程具有确定性且不会弹出交互提示，因此也能在无头环境或定时任务（cron）更新中顺利运行。
- **存在阻塞项** → 输出一段警告信息，列出每个阻塞项、对应的精确修复方法，以及后续可手动运行的单行命令。此时不会对系统做任何更改。

单智能体安装环境永远不会被迁移（没有任何收益），已经处于多路复用状态的安装环境也会保持原样。此外，当没有任何次级智能体运行独立 Gateway 时，`hermes update` 同样不会执行任何操作——它绝不会在原本没有运行任何实例的环境中擅自切换模式。

### `hermes update` 绝不会自行跨越的边界

无人值守的自动钩子只会合并共享**同一 UNIX 用户、同一服务域以及同一 `profiles/` 目录树**的智能体——也就是由 `hermes profile create` 生成的标准结构。如果某个独立运行的次级智能体位于以下任一边界之外，自动迁移路径就会中止：

| 边界类型                                            | 示例                                                                                                                                                                                                      |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 不同的服务管理器或作用域                            | 默认智能体运行在用户级 systemd 上，次级智能体运行在**系统级** systemd（或 launchd）上；或者默认智能体以独立进程运行，而次级智能体由服务管理器托管                                                         |
| 同一智能体安装了多个服务单元                        | 同一个智能体同时存在用户级**和**系统级服务单元（显式运行迁移命令时会一并移除两者）                                                                                                                        |
| 不同的 UNIX 用户                                    | 指定了独立 `User=` 的系统级服务单元，或由其他 uid 拥有的运行中 Gateway 进程；若系统级服务单元的 `User=` 在当前主机上无法解析——无论是在次级智能体**还是**默认智能体上——均视为未知用户，绝不会视为“同一用户” |
| `HERMES_HOME` 位于 `<default home>/profiles/` 之外 | 某个服务单元将环境变量固定为 `HERMES_HOME=/opt/hermes/profiles/emma`                                                                                                                                      |

遇到上述情况时，`hermes update` 会打印检测到的边界以及 `hermes gateway migrate --multiplex` 命令提示，但不会做出任何修改——既不会移除任何服务单元，各单智能体 Gateway 也会继续保持运行（当此类边界阻断自动合并时，`--force` 仍然是它们维持独立运行的途径；不受边界限制的智能体则可通过 `gateway.standalone: true` 选择退出托管）。合并跨边界的实例组本质上是用进程内隔离替代内核级强制隔离（如文件所有权、`User=`），这需要由运维人员自行决定。显式命令依然可以执行该合并：在 `hermes gateway migrate --multiplex --dry-run` 中，这些发现会作为**提示（notice）**列出，方便你先行审阅，随后在运行 `--multiplex` 并确认后即可继续执行。

### 选择退出自动迁移

在**默认**智能体上设置 `gateway.auto_multiplex_migration: false`，即可禁止当前安装环境运行自动合并：

```bash
hermes config set gateway.auto_multiplex_migration false
```

设置后，无论当前安装环境看起来多么符合条件，`hermes update` 都会让各单智能体 Gateway 完全保持原样，不输出提示也不做任何修改。该配置保存在配置文件中，因此会在版本更新后持久保留——决策一次做出，无需在每次发布新版本时反复处理。与所有其他配置项一样，它从生效配置（effective config）中读取，因此固定在托管作用域（`/etc/hermes/config.yaml`）中的值会覆盖智能体自身配置文件中的设置。该开关仅控制**自动**迁移路径：`hermes gateway migrate --multiplex` 属于显式请求，仍然会执行迁移（同时也是官方支持的重新启用多路复用的方式）。未配置该项或设为 `true` 时，将维持上述默认行为。

同一配置项也适用于仅以默认智能体启动的 Gateway。通常情况下，一旦你创建了第二个智能体（通过 Desktop 中的“New Agent”或 `hermes profile create`），该 Gateway 就会立即就地开始为所有智能体提供服务，无需重启。而当设置了 `auto_multiplex_migration: false` 时，它会继续只服务于自身智能体，并以此原因拒绝接管新智能体，直到你运行 `hermes gateway migrate --multiplex` 或将该配置重新设为 `true`。每次重新扫描智能体时都会重读该配置项，因此改回 `true` 后约 30 秒内即可生效，无需重启。

显式命令的处理方式则不同：只要存在两个或更多智能体，即使当前**没有**独立运行的次级 Gateway，运行 `hermes gateway migrate --multiplex` 仍会执行最后一步操作——将 `gateway.multiplex_profiles: true` 写入配置，并（重新）启动默认 Gateway。既然你请求了多路复用，就会为你开启多路复用。

:::tip[克隆体不会携带消息渠道]
`hermes profile create --clone` 会剥离源智能体的机器人 Token 和白名单（参见[智能体 → 消息渠道绝不会被克隆](./profiles.md#messaging-channels-are-never-cloned---clone-channels-to-opt-in)），因此由克隆生成的智能体组不再触发下文的重复凭证阻塞项。仍保留了旧凭证的早期克隆智能体会在 `hermes profile list` 中被标记出来。
:::

### 迁移的具体步骤

1. 停止每个次级智能体的独立 Gateway 并卸载其服务（systemd 用户/系统级单元或 launchd 代理）。所有被移除的内容都会记录在 `~/.hermes/gateway_migration.json` 中以便回滚。
2. 在**默认**智能体的 `config.yaml` 中设置 `gateway.multiplex_profiles: true`。
3. 重启默认 Gateway——或者在与次级智能体相同的服务管理器上安装并启动默认 Gateway，从而让原本由 systemd 托管的实例组继续保持由 systemd 托管。
4. 等待默认 Gateway 记录的 `served_profiles` 覆盖全部智能体，随后打印迁移摘要。

### 阻塞项与修复方法

| 阻塞项                                                                                | 原因                                                                                               | 修复方法                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 两个智能体配置了相同的平台凭证（例如相同的 `TELEGRAM_BOT_TOKEN`）                     | 在同一进程下，同一个机器人 Token 只能被轮询一次；多路复用器会停用重复项，导致对应智能体的机器人失联 | 从第二个智能体中移除该 Token，或者将其保留在 `default` 中，并通过 [`profile_routes`](#routing-shared-bot-chats-to-profiles-profile_routes) 将对应会话路由到该智能体                                                                                         |
| 次级智能体启用了绑定端口的平台，但默认监听器上**没有**对应的 `/p/<profile>/` 入口路径 | 多路复用器会跳过整个智能体（参见[规则 2](#2-http-inbound-platforms-are-reached-via-a-pprofile-url-prefix)） | 在该智能体中禁用该平台（`platforms.<name>.enabled: false`），或让该智能体独立运行：在其自身的 `config.yaml` 中设置 `gateway.standalone: true`，然后等待宿主重新扫描（最多 30 秒）或发送 `rescan-profiles` 控制指令。仅当边界条件阻断合并时，才使用 `hermes -p <name> gateway install --force`。 |

凭证检查复用了 Gateway 自身的冲突检测逻辑，因此其判定结果与多路复用器启动时的行为完全一致。哪些绑定端口的平台具备 `/p/<profile>/` 入口路径则是直接从适配器本身读取的（每个适配器会声明 `serves_profile_prefix`），因此随着新的 HTTP 入站适配器陆续支持该前缀，预检逻辑也会始终保持准确。

### 入站端口型智能体的变化 [#what-changes-for-inbound-port-profiles]

在自身独立端口上使用 `api_server` 或 `webhook` 的次级智能体**不会**被阻塞——但其访问 URL 会发生变化。预检会打印出精确的新 URL，例如：

```
Profile 'coder': api_server moves onto the default listener at
http://127.0.0.1:8642/p/coder/v1/... (its key/secret is unchanged; update
clients that call the old per-profile port).
```

该智能体自身的 `API_SERVER_KEY` / webhook secret 会继续用于鉴权带前缀的新 URL；密钥本身没有任何其他变化。

### 迁移后创建的智能体 [#profiles-created-after-the-migration]

在多路复用器运行期间新建的智能体无需重启即可获得服务（见上文）。当运行中的多路复用器成功接管了新智能体时，`hermes profile create` 会给出确认提示；只有当它无法连接到多路复用器时（例如 Gateway 是由旧版本构建启动的），才会输出运行 `hermes gateway restart` 的提醒。

### 失败处理与断点续迁

迁移过程具有事务性。在执行计划阶段即可预见的失败（例如某个系统级服务单元未记录 `User=` 而必须以 root 身份运行，或配置文件无法重写）会在停止任何单智能体 Gateway 之前直接被拒绝。而在写入清单（manifest）之后发生的任何失败——例如写入开关失败、后续某个次级智能体停止或卸载服务单元失败、默认智能体安装或启动失败——都会立即依据清单进行回滚，确保没有任何智能体处于失去 Gateway 的状态。如果进程恰好在这段窗口期内意外终止，下一次运行 `hermes gateway migrate --multiplex` 时，只要检测到开关已开启、磁盘上存在清单且当前没有运行中的多路复用器在服务已迁移的智能体（已安装但处于停止状态的默认服务单元不算），就会从清单断点恢复继续迁移，而不会误报“已启用多路复用”。磁盘上存在清单文件始终代表迁移*未完成*：它是用于断点恢复的记录，而非回滚命令——系统并不存在 `--standalone` 反向命令，上述补偿回滚机制也仅在单次执行失败内部触发，目的只是为了避免出现智能体没有 Gateway 可用的情况。

未自动涵盖的场景：s6 托管容器——它们会在下一次容器启动时自动收敛（各单智能体槽位注册为停止状态，由根 Gateway 进行多路复用；而配置了 `gateway.standalone: true` 的智能体会改为依据自身的运行意图启动独立槽位）。Windows 计划任务（Scheduled Tasks）可由该命令自动合并。当预检发现符合条件的安装环境时，Dashboard 的 System 页面也会以按钮形式提供相同的迁移功能。
## 更新代码

`hermes update` 会一次性拉取最新代码，并将新增的内置技能同步到每个 Agent 中：

```bash
hermes update
hermes-gateways restart
```

正在运行的 Gateway 会由更新过程本身自动重启；如果当前安装仍为每个 Agent 单独运行一个 Gateway，更新程序随后会执行[迁移到单个多路复用 Gateway](#migrating-from-per-profile-gateways)——在没有任何阻碍时自动完成迁移，否则会输出警告，指明阻碍迁移的边界条件（例如不同的 UNIX 用户、位于 `profiles/` 之外的 `HERMES_HOME`）以及需要你手动执行的单行命令。

用户修改过的技能绝不会被覆盖。

## 故障排查

### "Could not find service in domain for user gui: 501"

这是因为你之前执行过 `hermes gateway stop`，随后又运行了 `hermes gateway start`。CLI 的 `stop` 命令会执行完整的 `launchctl unload`，从而将该服务从 launchd 的注册表中移除。CLI 会在 `start` 时捕获这个特定错误，并自动重新加载 plist（`↻ launchd job was unloaded; reloading service definition`）。服务会正常启动，无需进行任何修复。

### 崩溃后残留的 PID

如果某个 Agent 的 Gateway 显示为 `not running`，但进程实际上仍在运行：

```bash
ps -ef | grep "hermes_cli.*-p <profile>"
cat ~/.hermes/profiles/<profile>/gateway.pid
kill -TERM <pid>          # graceful
kill -KILL <pid>          # if that fails after a few seconds
<profile> gateway start
```

### 强制硬重置单个服务

```bash
# macOS
launchctl unload ~/Library/LaunchAgents/ai.hermes.gateway-<profile>.plist
launchctl load   ~/Library/LaunchAgents/ai.hermes.gateway-<profile>.plist

# Linux
systemctl --user restart hermes-gateway-<profile>.service
```

### 健康检查

```bash
hermes doctor                  # default profile
hermes -p <profile> doctor     # one profile
```
