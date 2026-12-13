---
sidebar_position: 15
title: "CLI 内部机制"
description: "hermes_cli 的架构设计：斜杠命令分发、配置加载器、皮肤引擎、事务性更新流水线与进程身份识别规则"
---

# CLI 内部机制

本页是 `hermes_cli/AGENTS.md`（精简规则）的配套文档，用于提供更详细的原理说明。

## 更新流水线

面向用户的行为说明（更新回执、`--plan`、快照模式）请参阅
[更新指南](../getting-started/updating.md)；`hermes_cli/AGENTS.md` 则包含这些规则的精简版本。

集群更新专项 #91277（2026 年 8 月）。任何削弱流水线阶段的 PR 都必须对其所防范的故障类型做出明确交代。流水线阶段为：`plan → snapshot → apply → restart-per-kind → verify → report`

- **Plan（规划阶段）**（`update_inventory.py`、`hermes update --plan`）：只读盘点——包括安装类型、所有
  Agent、以及每个存活网关（Gateway）及其进程管理器和当前运行的代码版本。部署类型作为一等公民处理：
  `git` 支持就地更新；`docker`/`nix`/`apt` **不可**就地更新，更新器会直接输出对应的外部更新命令，
  而不是强行对抗底层部署模型。
- **Snapshot（快照阶段）**（`backup.py`）：在更新前为**每一个** Agent 创建快速快照（因为代码替换与集群重启
  会影响所有 Agent），各自存入其独立的 `state-snapshots/` 目录中，包含完全相同的文件集，单文件上限
  1 GiB，保留 1 份（keep=1）。**切勿引入部分/分层快照集合**——覆盖范围不一致会在跨 Schema 代际时
  导致恢复状态撕裂。快速快照仅用于**文件丢失恢复**（每个 Agent 的定时任务安全网会从中恢复数据），
  而**不是**代码回滚保险；代码回滚由 `--backup` 完整模式负责。
- **Apply（应用阶段）**：执行 git pull，或在 Windows 上触发 ZIP 回退——该回退**仅**在 git 本身失败时
  触发（通过 `_should_zip_fallback_on_update_error` 按 argv 分类；依赖安装失败绝不能触发会覆盖整个目录树的
  重新下载），且会**拒绝**脏工作区（通过 `-uall` 加交换前 TOCTOU 复检，但会根据交换操作是否会销毁对应路径
  来对 `!!` 行进行分类：位于 ZIP 包未提供的根目录条目下的被忽略路径（`.bytecode-fingerprint`、
  `.hermes-bootstrap-complete`、`hermes_agent.egg-info/`；在下载前先用已跟踪的根目录条目作为 ZIP 集合的
  替身，复检时再使用真实条目集合）、嵌套的 `__pycache__`/`node_modules`、或 `_ZIP_PRESERVED_NESTED`
  产物均予以放行；已发布目录下的其他被忽略文件仍会拦截更新），并通过硬链接将线上嵌套的构建产物
  （`_ZIP_PRESERVED_NESTED`：`apps/desktop/{release,dist,node_modules,build}`、`hermes_cli/web_dist`、
  `ui-tui/{dist,node_modules,packages/hermes-ink/dist}`、`web/node_modules`、
  `scripts/whatsapp-bridge/node_modules`）嫁接到暂存交换目录中（GitHub 源码 ZIP 不包含这些产物；如果不进行
  嫁接，交换操作会将它们删除）。交换完成后，桌面端（Desktop）的重新构建决策也会信任 HERMES_HOME 下的
  构建戳，从而确保在早期更新中已经丢失构建产物的安装实例能够被重新构建，而不是被“遗忘”（#90495）。
- **Restart-per-kind（按部署类型重启）**：systemd 和 launchd 的重启操作在当前更新的安装实例内是**全集群范围**的
  （涵盖所有主目录为当前更新根目录或其下任一 `profiles/<name>` 的 `hermes-gateway*` unit /
  `ai.hermes.gateway*` LaunchAgent），采用先排空再重启（SIGUSR1）策略，并按单个 unit/label 隔离故障。
  如果只重启发起更新的 Agent 服务，其他同级进程会继续运行在陈旧的 `sys.modules` 上直到崩溃——本仓库
  历史上最大的一批重复 PR 正是由该 Bug 引发的。集群范围按 HOME 界定，而非按命名空间界定：
  `hermes_cli/update_fleet_scope.py` 会根据每个 unit/label/进程实际运行所用的主目录（实时环境变量、
  unit 的 `Environment=`、plist 的 `HERMES_HOME`）进行判断；同一系统账户下属于另一个 `HERMES_HOME` 的
  运行时——例如同级安装实例，或是从临时测试主目录视角看到的真实 `hermes-gateway.service`——会被明确点名
  并保持原样，绝不重启（#93349）。
- **Verify（校验阶段）**：网关每次写入运行时状态（`gateway/status.py`）时都会将 `code_sha`/`code_version`
  写入 `gateway_state.json`；更新器会将每个存活网关与新检出的代码版本进行比对，并打印集群版本矩阵。
  一旦越过提交点（即代码树已切换），任何后续步骤都不会导致 `hermes update` 失败（除非代码发生回滚，
  否则退出码均为 0）：无论是确认版本陈旧或已停止的网关，还是构建、启动器、配置迁移、字节码清理、
  通道接入或 Windows 恢复失败，均会打印 `⚠`，并在回执中记录为 `outcome: "success"` 且附带
  `followups: [{step, reason}]`，同时保持各自对应的待履约标记处于激活状态（收尾阶段对应
  `source-completion-pending`，网关对应集群重启待办标记），以便在下次启动或运行 `hermes update`
  （包括显示“Already up to date”时）自动重试。CLI 启动时提示“尚有未完成的集群重启”的警告，正是为了防止
  版本混杂的集群看起来处于健康状态。若收尾（completion）进程无法启动（临时目录、请求文件、拉起进程阶段出错）
  或在返回关联结果前异常终止（OOM、SIGKILL），也属于同类型的未清偿债务：记为一条待处理的 `completion`
  follow-up，并重新激活源码更新收尾标记，同时以退出码 0 退出。退出码 2（拒绝更新/并发冲突）和退出码 1
  （未提交更改 / 已回滚）仍保留原有含义；唯一一种已提交代码树切换但仍以退出码 1 退出的情况，是自动暂存
  （autostash）在恢复时发生冲突并保持挂起状态：此时回执状态为 `partial` 并附带 `user_action`，因为只有用户
  才能手动重新应用冲突的更改，自动化流程不会重试（#122557）。
- **Report（报告阶段）**：每次运行都会将机器可读的回执写入根主目录（ROOT home）的
  `logs/update_receipts/`（绝不写入粘性 Agent 的目录；`update.log` 亦然）——包含 `latest-update.json` 指针
  （`latest.json` 同样记录包管理器同步结果）、各步骤详情、跳过项**及其原因**、重启结果、执行计划、
  集群快照以及 `followups`。回执从任务一开始便以 `outcome: "running"` 落盘，并在每个阶段边界刷新；
  下一次更新会将进程已不存在的 `running` 记录标记为 `interrupted` 并输出提示。所有读取端
  （`hermes logs update`、调试包、控制台状态、包管理器回执）也都统一读取根主目录。收尾引导中的依赖同步失败
  会记为一条 `dependencies` follow-up（A6），而在提交点之后按下 Ctrl-C 会将回执终结为 `interrupted`
  （退出码 130），绝不会记为 `failed`。在进行源码交换之前，父进程会先捕获计划、快照、回执以及自身的
  Windows 暂停令牌。`update_completion.py` 会在禁用 site 初始化的情况下执行新代码的包管理器（PM）准备工作，
  随后运行选定 Python 环境的构建、维护、进程扫描/重启与校验。Git/current/ZIP 模式共用这一执行主体；
  绝不可通过重载或清理模块的方式在旧解释器中继续运行。父进程持有文件锁、等待执行结束，并只接受与本次运行
  关联的终态结果。`cmd_update` 仍负责终结早期失败以及子进程缺失或被杀的结果；包管理器的拒绝信息会在交接
  过程中保留下来。详见 `apps/docs/content/en/developer-guide/source-update-completion.md`。任何已启动更新
  却未写入回执的情况均属于 Bug。
- **绝不在拉取前的旧解释器中运行已拉取的新代码。** 当前代码树通过
  `update_completion.run_completion` / `_update_takeover.py` 完成更新流程。
  `hermes_cli/update_handoff.py` 和 `hermes_cli/update_serve_obligations.py` 是
  **冻结兼容接口面（FROZEN COMPAT SURFACE）**，供旧版本在检出目录交换后从新代码树中
  延迟导入这些模块名称。务必保持其中的公开名称可导入且行为兼容。它们会调用
  `_old_updater.stop_for_relaunch` → `_run_child`。删除其中任意名称都会导致所有历史版本
  在更新中途彻底瘫痪。详见 `tests/compat/old_updater_surface.json`。

更新器、serve/控制台与网关之间的进程扫描协调机制，正在被网关持有的控制套接字（#92091）所取代；
进程扫描仅作为针对旧版或已崩溃进程的回退层——在添加任何启发式判断前请先阅读 #92091。进程身份识别规则
（严禁使用 argv 子串匹配；必须使用规范匹配器与解析器派生的标志集合；绝不一刀切排除网关祖先进程，
#87594）请参阅根目录 `AGENTS.md` 及 `apps/docs/content/en/developer-guide/cli-internals.md`。

systemd 的直接重启回退策略会等待目标 unit 的 `TimeoutStopUSec` 与
`TimeoutStartUSec` 之和，并额外预留 15 秒客户端宽限时间。它会从与重启操作相同的
管理器作用域（manager scope）中读取目标 unit 配置；首次尝试与重试（包括更新中断后的
追赶重启）均采用这一时间预算。优雅排空后的启动操作则仅使用启动预算加宽限时间。
若某阶段的超时限制缺失、无法解析或设为无限大，该阶段将回退至 90 秒，以确保无人值守更新的
耗时可控。`systemctl` 客户端超时**不会**取消 systemd 管理器的事务。自定义的多命令停止链
或 `EXTEND_TIMEOUT_USEC` 仍可能超出此估算时间；真正发生的超时仍视为未完成的重启，且即使
命令执行成功，也依然需要通过现有的服务健康检查和集群版本校验。原始数字形式的 `*USec` 值
单位为微秒，而格式化后的值则使用 systemd 的固定时间单位（包括天、周、月和年）。合并后的总超时
时间上限低于原生有符号 32 位毫秒轮询限制（并留有取整余量），以免极长的 unit 超时配置导致
子进程轮询发生整数溢出。值为零、未知或无限大的阶段限制均使用受限的回退默认值。这一机制不会改变
活跃轮次排空（active-turn drain）的相关设置。
## Nous 登录

每次 Nous 登录都采用标准的设备码登录流程。登录收尾由单一函数 `settle_after_upgrade` 完成，每次登录完成时调用一次：它会将欢迎路由上的配置迁移到该账号对应的 host 及所属档位的推荐默认模型（`models.recommended_nous_default_model`，与 `GET /api/model/recommended-default` 共用）。

公共流程、状态定义和文案位于 `anon_sign_in.py`；CLI 渲染逻辑位于 `anon_sign_in_cli.py`。`anon_auth.py` 负责维护身份信息与收尾结算逻辑，并重新导出登录 API。该流程在调用时通过 `anon_auth` 解析身份与持久化协作对象，从而保留模块属性层面的 monkeypatch 接入缝。

登录本身是一个组合流程：`anon_auth.run_sign_in()` 会持续产出 `SignInState`（包括 `Code`、`Waiting`、`Completed`、`Cancelled`、`TimedOut`、`Failed`、`AlreadySignedIn`）。它会请求设备码，在单一截止时间内轮询 token 端点（设备码过期对应 `TimedOut`），保存账号，精确执行一次 `settle_after_upgrade`，并且绝不让持久化或收尾结算失败以异常形式向外抛出，而是统一转为 `Failed`。无论本地磁盘上是否存在免费档位身份，该流程都能正常工作。`Completed.email` 取自访问令牌中的 `email` 声明；`Completed.handoff` 携带访客交接的结果文本行（包括哪些内容已迁移、哪些需要重新连接），而 `Completed.handoff_status` 则以字段形式保存最新记录（`guest_handoff.wire_status`：公开视图加上上述 `lines`），供自行渲染结果的界面使用。每个状态都自带 `.copy`（聊天界面文案，绝不包含原始异常、URL 或 `hermes` 命令动词）和 `.copy_terminal`，因此调用方无需将原因代码映射为字符串。在 token 轮询期间，每秒至少会检查一次 `cancelled()`，在保存前还会再检查一次；取消操作始终优先，且不会保存任何内容。TLS 校验由 `_resolve_verify` 提供，因此 `HERMES_CA_BUNDLE` 等相关配置均会生效。`scope` 仅在进入前置条件检查和持久化代码块时开启，绝不跨越 `yield` 或网络等待阶段，因为 `run_in_executor` 不会传递 contextvars。`replace_account=True` 允许已登录的安装实例重新登录（即桌面端的“关联其他账号”功能）；否则，已登录的安装实例在发起任何网络请求之前就会直接返回 `AlreadySignedIn`。`upgrade_guest`（`hermes auth upgrade`）、CLI 与 TUI 的 `/login`、Gateway 的 `/login` 以及桌面端起始路由都是建立在该流程之上的渲染层；需要保证取消检查与保存操作原子性的界面会传入 `persist_guard`。`hermes model` 和 `hermes auth add nous` 仍保留 `_login_nous`（它支持 `--portal-url`、`--ca-bundle`、`--insecure` 以及共享存储导入）；这同样是标准的设备码登录流程，并且会以相同方式打印交接结果。每个会保存账号的登录入口（`run_sign_in`、`_login_nous`、`hermes auth add nous`、计费升级登录、工具配置登录）都会在释放各自锁后自行调用 `settle_after_upgrade`；交接执行器本身从不执行收尾结算。

### 登录后访客身份交接

当任意写入方将 Nous 账号覆盖保存到某个免费档位身份之上时，`hermes_cli/guest_handoff.py` 会使用该账号自身的 Bearer token 调用 `POST /api/anonymous/claim {"token": "<anon_...>"}`，将该身份下已连接的应用交接给该账号。此过程不会事先询问用户，而是在完成后展示结果（`hermes auth status nous`；桌面端则从登录轮询返回的 `handoff_status` 中读取，而在迁移仍处于重试状态时，通过长轮询 `GET /api/providers/oauth/nous/handoff?since=&wait=` 获取，该接口会在记录的 `updated_at` 发生变化时返回）。整个机制分为两部分：

- `note_replacement` 在最底层的两个写入接入点（`auth._store_provider_state` 和 `auth_nous._write_shared_nous_state`）运行，持有调用方的认证存储锁，且仅写入一条待处理记录。记录保存在共享 Nous 存储同级目录下的 `guest_handoff.json` 中，以 `anon_` 凭据的哈希值作为键，因此共用同一免费档位身份的多个 Agent 会共享同一条记录和同一次认领操作。
- 只有登录操作会改变共享存储中当前持有的身份。每个 `_write_shared_nous_state` 调用方都必须显式声明 `renewal`：令牌刷新（`renewal=True`）绝不会替换存储中已有的其他身份（身份即访客的 `anon_` 凭据，或账号 JWT 中的 `sub`），从而保证一个 Agent 刷新账号时绝不会覆盖另一个 Agent 生成的访客身份。该刷新结果会保存在当前持有身份旁边的 `renewal` 字段下，同一账号下的其他同级 Agent 会从此处读取下一次使用的一次性刷新令牌。
- `drain` 会对当前 Agent 的每条到期记录各发起一次尝试，并返回每条记录的执行结果。由于它会发送网络请求，因此仅在认证存储锁之外运行：每个登录界面都会在保存完成后立即调用它（`run_sign_in` 在释放 `persist_guard` 之后调用），免费档位对账、`hermes auth status` 和 `hermes auth upgrade` 也是如此。它只负责迁移应用；配置收尾（`settle_after_upgrade`）仍由保存该账号的登录流程负责。
- 因临时错误而进入重试的迁移任务，会由每个长生命周期 Nous 进程启动的重试工作线程负责完成（无论是否为访客身份，均由 `start_nous_auth_keepalive` 启动）；每次轮询周期都会处理当前进程所属 Agent 的待办记录。
- 在请求发出前，系统会通过一次加锁写入完成尝试次数计数，并为记录加上租约（约 30 秒内不会再次到期），因此即使响应丢失也会计入一次尝试，且两次并发执行绝不会重复发送同一条记录。

响应处理规则：`claimed` 会记录已迁移的内容（仅当 `cohort_carried` 为真时才刷新账号令牌；若响应中不含 `connectors`，则视为状态未知，绝不判定为“未迁移任何内容”）；`unknown_token` 对应 Gone 状态，若此前已有过尝试，则视为“可能已迁移”（即响应丢失的成功请求）；`already_retired` 同样对应 Gone 状态。只有后续无论再尝试多少次都无法改变结果的状态码才是终态（`client_not_allowed`、`account_locked`、`invalid_request`）。包括 401 和未知状态码在内的其他所有响应，以及所有传输层故障，都会依次在 1 分钟、10 分钟、1 小时和 6 小时后重试（遵守 Retry-After 响应头），之后记录标记为 Failed。已处于 Claimed 状态的记录绝不会被重新打开，面向用户的文案也绝不直接显示服务端错误码；应用标识符会以显示名称呈现（`tools.tool_labels.app_title`）。

## 进程身份识别：切勿通过 argv 子串推断

大约 10 个集群更新问题（#90778、#87594、#78089、#76129、#91964 等）背后都是同一类 Bug：通过 `"serve" in cmdline` 或类似方式来判断进程类型。例如，`kanban --preserve-cache` 中就包含 `"serve"`；参数值本身也可能恰好等于子命令名称（`-m dashboard serve`）；被截断的命令行还会掩盖真正的子命令。规则如下：

- 使用规范的匹配器：`gateway.status.looks_like_gateway_command_line`（用于判断 Gateway 运行进程）以及 `hermes_cli.update_cmd._hermes_holder_subcommand`（用于提取任意 Hermes argv 的顶层子命令）。切勿手写参数词元扫描逻辑。
- 标志集合必须从解析器中**自动派生**（`_holder_value_flags()` 会自省 `build_top_level_parser()`），切勿手写列表——手写列表迟早会与实际定义产生偏差。
- 切勿在进程扫描中一刀切地排除所有祖先进程：当 `/update` 作为 Gateway 的子进程运行时，Gateway 祖先进程必须对暂停机制保持可见（#87594）。应排除交互式祖先进程，但保留符合 Gateway 特征的祖先进程。
- 匹配时必须基于**完整**命令行；仅在展示时才进行截断（#78089）。
- 在添加任何新的扫描启发式规则之前，请先阅读 #92091——Gateway 控制套接字已取代进程扫描成为主要的协调机制；扫描仅作为针对旧版或已崩溃进程的兜底回退层。

## 皮肤引擎——皮肤可自定义的内容

| 元素                                     | 皮肤配置键                                                                           | 使用位置                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------- |
| 横幅面板边框 / 标题 / 区块标题 / 弱化文本 / 正文 | `colors.banner_border`, `banner_title`, `banner_accent`, `banner_dim`, `banner_text` | `banner.py`                       |
| 回复框边框                               | `colors.response_border`                                                             | `cli.py`                          |
| 加载动画表情（等待中 / 思考中）          | `spinner.waiting_faces`, `spinner.thinking_faces`                                    | `display.py`                      |
| 加载动画动词 / 侧翼装饰（可选）          | `spinner.thinking_verbs`, `spinner.wings`                                            | `display.py`                      |
| 工具输出前缀 / 各工具专属 emoji          | `tool_prefix`, `tool_emojis`                                                         | `display.py` → `get_tool_emoji()` |
| Agent 名称 / 欢迎语 / 回复标签 / 提示符  | `branding.agent_name`, `welcome`, `response_label`, `prompt_symbol`                  | `banner.py`, `cli.py`             |

内置皮肤（位于 `hermes_cli/skin_engine.py` 中的 `_BUILTIN_SKINS`）：`default`（经典金色/可爱风格）、`ares`（绯红/青铜配色，带自定义加载动画侧翼）、`mono`（灰度风格）、`slate`（冷蓝风格）。如需新增内置皮肤，只需添加包含 `{"name", "description", "colors", "spinner", "branding", "tool_prefix"}` 的字典条目即可。用户自定义皮肤存放在 `~/.hermes/skins/<name>.yaml`，使用相同的配置键，可通过 `/skin <name>` 或 `display.skin: <name>` 启用；完整的 YAML 模板请参阅用户指南中的 [皮肤与主题](../user-guide/features/skins.md)。

## Agents：多实例支持 [#profiles-multi-instance-support]

Hermes 支持多 Agent（即多实例）——彼此完全隔离的实例，每个实例拥有独立的 `HERMES_HOME`（包含配置、API 密钥、记忆、会话、技能与 Gateway）。对于单 Agent 命令（`hermes -p x <cmd>`），`hermes_cli/main.py` 中的 `_apply_profile_override()` 会在任何模块导入之前设置 `HERMES_HOME`，因此每一处 `get_hermes_home()` 调用都会限定到当前激活的 Agent。而多路复用 Gateway 与桌面端/仪表盘的 `serve` 后端则是在单个进程中同时服务多个 Agent：当前激活的 Agent 是按活动绑定的 contextvar 覆写值，`os.environ["HERMES_HOME"]` 仍保持为启动时的 Agent 目录，而从主目录派生出的模块级常量也会固定指向该启动 Agent（参见 [Gateway 内部实现 § 多路复用 Agent](./gateway-internals.md#multiplexed-profiles)）。Agent 管理操作均以用户主目录 `HOME` 为锚点（`_get_profiles_root()` 返回 `Path.home() / ".hermes" / "profiles"`，而非 `get_hermes_home() / "profiles"`），这样无论当前激活的是哪个 Agent，`hermes -p coder profile list` 都能列出全部 Agent——这是有意为之的设计。保证多 Agent 安全的编码规范见根目录的 `AGENTS.md`；多路复用下的密钥作用域规范见 `gateway/AGENTS.md`。
