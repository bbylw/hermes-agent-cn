---
title: 经典 Gateway 客户端
description: hermes chat / --cli 如何连接至 Gateway 权威端
---

# 经典 Gateway 客户端（初始迁移）

常规的 `hermes --cli`、`hermes chat`、`hermes chat -q '…' -Q` 以及顶层命令 `hermes -z '…'` 均使用 Gateway 权威端。直接通过 `cli.main` 启动对话也会在构造本地 agent 之前移交控制权。本地引导启动采用标准的 `ensure` 生命周期和一次性私有控制凭据，而非系统服务安装。显式指定 `HERMES_TUI_GATEWAY_URL` 时始终仅连接远程端：连接或认证失败时绝不会启动本地替代实例。

`hermes profile create` 使用相同的拨号连接逻辑（`hermes_cli/profile_provision_gateway.py`）：针对当前终端 agent 的就绪主控进程（仅通过服务发现查找，绝不会为此主动拉起），或由 URL 指定的 Gateway，会在该连接的 agent 中执行 `profiles.create` 并返回回执，由 CLI 将其打印输出（`report`）。若无主控进程，或本地主控进程版本过旧尚不支持这些字段（返回 `-32601` / `4000`），CLI 将在当前进程内执行创建；但若指定了 URL 指向的 Gateway，则绝不会回退为本地创建。被拒绝的创建请求会保留其错误类型（`error.data.type`）；请求发出后若套接字断开，或收到的响应不包含完整回执，则会报告为未知状态，绝不会自动重试。`~/.local/bin` 包装脚本由 CLI 写入，绝不会由 Gateway 写入，且仅当 Gateway 所创建的 agent 正好对应本机上 `-p <name>` 所选择的目录时才会写入（仅凭回环地址 URL 并不充分：隧道或容器可能服务于另一个主目录）。

客户端会将持久化后的 `Session:` ID 打印到 stderr。可使用 `hermes --cli chat --resume ID` 恢复会话。输入会以全新的 `input_id` 准入提交；事件与最终回复均来自权威端。`/quit`、`/exit`、`/detach`、EOF 以及关闭终端仅会断开当前客户端连接。`/stop` 会发送带有执行代次隔离（execution-generation-fenced）的中断信号。待处理的审批请求会显示 `/approve ID once|deny|…`；需要澄清的问题则使用 `/answer ID TEXT` 回复。客户端会直接使用所显示的提示 ID 及其捕获的代次，而非在本地重新构造等待器。`/discard ID` 用于确认因主控进程重启而丢失的准入请求（`prompt.resolve_unknown`）。`/branch [title]`、`/model <model> [--provider name]` 与 `/compress [here [N] | <focus>] [--preview]` 均为带版本号隔离（revision-fenced）的 `session.mutate` 操作（`hermes_cli/gateway_mutations.py`）；`/yolo [on|off]` 用于在主控进程上切换当前会话的审批绕过开关（`config.set` 键 `yolo`）。`/title [name]`（`session.mutate rename`）、`/undo [N]` 与 `/retry`（`session.mutate rewind`；其中 `/undo` 会将移除的消息放回输入编辑框）、`/new [title]` / `/reset`（使用当前会话冻结的启动请求执行 `session.create`）、`/usage`（主控进程报告加上最近一次已提交轮次的用量）以及 `/tools`（启动时配置的工具集）均在视图层执行（`hermes_cli/gateway_chat_commands.py`）。其余所有命令均作为 `slash.exec` 发送至主控进程：经过审查的只读命令会在主控进程运行，其余命令则输出 `/x is not available on the shared gateway yet` 并附带指向[命令对等支持表](gateway-command-parity.md)的链接，该表列出了各个本地客户端对每条命令的处理方式。

单次执行模式的 stdout 以最终回复结尾。未指定 `-Q` 时，恢复的会话会先打印已存储的历史记录（`user:` / `assistant:` 行），回复之后会附带 `Resume this session with:` 信息块（参见“启动选项”）；而 `-Q` 则仅打印回复本身。退出状态码定义如下：0 表示准入执行完成；1 表示执行或连接失败；2 表示存在不支持的前端选项；3 表示存在需要交互式重新连接处理的待定控制请求，或轮次在 Gateway 崩溃中丢失（可通过 `hermes sessions discard <id> --yes` 清除）；130 表示键盘中断断开连接。存在待定控制请求并不代表操作已取消。`-z` 不再隐式绕过审批策略。

## 启动选项

Gateway 会通过 `runtime.describe`（`session_create.parameters`，源自 `gateway.session_policy.CREATE_FIELDS`）通告其支持的会话创建参数。客户端仅在参数已被通告时才会发送对应的创建选项；若请求的选项未被旧版 Gateway 通告，则会遭到拒绝（报错 `Gateway does not support creation options: …`）。若 Gateway 通告支持工作目录，客户端会发送调用方的 cwd；不支持 cwd 的旧版 Gateway 会打印警告并改用其配置的执行目录，而显式传入 `--in` 则会被直接拒绝。恢复会话时可以重复传入会话冻结时完全一致的创建参数（便于脚本重复运行同一条命令行）；但任何会改变已冻结路由的参数均会被拒绝。

**创建时接受并冻结至会话中的选项**（位于 `hermes_cli/gateway_chat.py` 的 `_POLICY`）：`--model`、`--provider`、`--base-url`、`--api-key`（仅驻留内存，绝不持久化）、`--reasoning`、`--toolsets`、`--max-turns`、`--skills`（仅在初始化时渲染一次到冻结提示词中）、`--checkpoints`、`--yolo`、`--accept-hooks`（亦支持 `HERMES_ACCEPT_HOOKS=1`）、`--pass-session-id`、`--ignore-rules`、`--ignore-user-config` 以及 `--safe-mode`（后两者均需显式指定 `--model`；安全模式会在绝不读取 agent 状态的隔离 worker 中运行轮次）。同时接受的选项还包括：`--source <label>`、`--resume <id-or-title>`、`-c <title>`、`-c <title> --create-if-missing`、`--in <dir>`、`--query-file`、`--format stream-json`、`-z ... --usage-file`、单独的 `-c`（当前终端面包屑记录的会话，若无则取最近的 CLI 会话）、`--resume latest`（最近的 CLI 会话，优先匹配当前工作区；两者均由主控进程通过 `session.resume latest='cli'` 解析）以及 `--list-tools` / `--list-toolsets`（打印目录列表后退出，不创建会话）。未带 `-Q` 的 `chat -q` 会在结尾输出与主程序一致的 `Resume this session with: hermes --resume <id>` 信息块。

**以退出码 2 拒绝的选项**（位于 `validate_options` 中的 `_UNSUPPORTED` 及选择校验逻辑）；报错信息会指明各项能力当前所在的位置：

| 选项 | 原因 | 替代方案 |
| ----------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `-w` / `--worktree` | Worktree 创建属于启动器侧步骤，权威端不对外暴露 | `hermes --tui -w` |
| `--image` | 此路径不支持客户端侧附件暂存 | 在 `hermes --tui` 或 Desktop 客户端中添加附件 |
| `--run-budget` | 会话创建契约中不包含单次启动的运行预算参数 | 在 config.yaml 中配置 `agent.run_budget_seconds` |
| `-v` / `--verbose` | 仅限显示控制；该客户端没有详细日志渲染器 | `hermes logs --follow`（报错提示中也会提及 `hermes chat --tui -v`，但规范 Ink 路径尚未支持该标志） |
| `--no-restore-cwd` | Gateway 会保留会话冻结的工作目录 | `--in <dir>` |
| `--create-if-missing`（未搭配 `-c <name>`） | 未指定名称，无法按名创建 | `-c <name> --create-if-missing` |

`--compact` 并非 `hermes chat` 的选项（argparse 会直接拒绝）；直接通过 `cli.main` 移交启动时也会拒绝该选项，并提示改用 `display.compact`。

## 当前功能对等限制——尚未完全实现经典 CLI 对等

完整的传统界面展示、斜杠命令注册表对等、交互式历史记录编辑、自动重连、丢失 ACK 的持久化客户端日志、远程登录引导、冷启动主控进程恢复以及原生 Windows/macOS QA 测试均尚待完善。客户端会保留显式远程 URL 既有的认证机制；它不会自行获取或签发远程凭据。

`tests/hermes_cli/test_gateway_chat_native.py` 通过普通守护进程搭配回环模型、隔离的 HOME/HERMES_HOME 以及调用方 cwd，对原生 tmux/PTY 经典模式下的全新输入、断开连接、基于持久化 ID 的会话恢复以及单次执行进行测试。构造函数插桩验证客户端未实例化任何 AIAgent、可写会话存储或 GatewayRunner。该测试还会拒绝无效的审批选项，随后重新连接并确认授权，再在自有测试夹具上产生真实的终端效果。过期控制状态/活动状态停止（active-Stop）的原生覆盖测试以及原生澄清交互测试仍作为单独的验收工作推进。

进行双检出（two-checkout）兼容性测试时，请加载作用域受限的 pytest 选项插件，并指定临时 Gateway 对端检出路径（普通测试运行器的隔离环境会刻意清除任意环境变量覆盖）：

```sh
scripts/run_tests.sh -j 1 --file-retries 0 tests/hermes_cli/test_gateway_chat_native.py \
  -p tests.hermes_cli.gateway_client_options --client-test-runtime-root=/path/to/runtime-checkout
```

回执会显式报告 `caller_cwd_effect_verified`。在支持 cwd 的运行时上，原生客户端会提交 model/toolsets/cwd，且真实终端会将其实际执行目录写入自有的临时回执中。在旧版运行时上，显式传入 `--in` 必须被拒绝且不会产生该效果。切勿将后者视为实现了 cwd 功能对等。客户端与守护进程均使用各自隔离的测试主目录；该选项不会安装系统服务，也不会修改所选定的检出目录。
