---
sidebar_position: 26
title: "在个人或工作机器上运行 Hermes"
description: "在日常使用的机器上运行 Hermes Agent 的安全态势指南——了解默认防护机制、如何进一步收紧权限，以及如何在误操作后回滚"
---

# 在个人或工作机器上运行 Hermes

当你准备在日常使用的机器（无论是个人笔记本电脑还是公司配发的工作站）上运行智能体时，怎样配置才算安全？

简而言之，默认配置已经为你完成了大部分工作。Hermes 采用“默认安全”（secure-by-default）设计，内置涵盖命令审批、文件写入安全与凭据处理的纵深防御体系。本文将带你了解开箱即用的各项防护、针对共享或工作机器应进一步收紧的开关，以及发生误操作时的撤销方式。文中涉及的每一项控制机制都在[安全指南](../user-guide/security.md)中有详尽说明。

## 默认已开启的防护机制

在全新安装、不做任何额外配置的情况下，以下防护机制均已生效：

**危险命令需要经过审批。** 在执行任何命令前，Hermes 都会对照一份精心维护的危险模式列表进行检查——包括递归删除、写入 `/etc/`、磁盘操作、通过管道传入 Shell 执行等。默认的 `approvals.mode: smart` 会调用辅助 LLM 评估风险：低风险命令仅在当前这一次执行时自动放行，真正危险的命令会被自动拒绝，而不确定的情况则会升级为手动确认提示。

**审批提示采用故障关闭（fail-closed）策略。** 如果你在超时时间（默认 300 秒）内未响应审批提示，命令将被**拒绝**。离开工位绝不会导致任何操作在后台被静默放行。

**硬性黑名单是始终开启的安全底线。** 某些命令——如 `rm -rf /`、fork 炸弹、对物理磁盘清零——**无论**审批模式为何、是否开启 `--yolo`，还是曾经明确选择过“始终允许”，都会被直接拦截。黑名单在审批层看到命令之前就会触发，且没有任何覆盖参数可以绕过。

**敏感路径的文件写入会被拦截。** `write_file` 和 `patch` 工具无法修改磁盘上任何位置的操作系统凭据存储（`~/.ssh/`、`~/.aws/`、`~/.kube/`、`/etc/sudoers`、`~/.netrc`）、Hermes 凭据存储（`auth.json`、`.env`、配对数据）或项目密钥文件（`.env`、`.env.local`、`.envrc`）。被拦截的写入操作会立即返回错误——既不会弹出审批提示，也无法从聊天界面强制放行。

**输出中的密钥会被自动脱敏。** `security.redact_secrets` 默认开启：工具输出中形似 API 密钥、令牌和密码的内容在进入对话上下文与日志之前就会被脱敏处理。

**你的数据只会流向你指定的目标。** API 调用**仅会发送给你配置的 LLM 提供商**。Hermes Agent 不会收集遥测数据、使用情况数据或分析数据。你的对话记录、记忆与技能均本地保存在 `~/.hermes/` 中。详见[常见问题](../reference/faq.md#is-my-data-sent-anywhere)。

:::info
底层还有更多防护——所有支持 URL 的工具均启用了 SSRF 防护、MCP 子进程运行在过滤后的环境变量中、上下文文件会进行提示词注入扫描等。[安全指南](../user-guide/security.md)详细记录了每一层机制。
:::

## 针对共享或工作机器进一步收紧权限

如果这台机器上存有公司数据、生产环境凭据或他人的文件，建议在默认防护之上叠加以下措施。

### 将审批切换为手动模式

`smart` 模式会自动放行低风险命令。如果你希望亲自审阅每一条被标记的命令：

```yaml
approvals:
  mode: manual
```

手动模式会在执行任何被标记的命令前始终向你弹出确认提示。

### 添加自定义拒绝规则

`approvals.deny` 是一组 glob 模式列表，用于无条件拦截匹配的终端命令——即使在 `--yolo`、`/yolo` 或 `mode: off` 下依然有效。它是内置硬性黑名单中可供用户自行编辑的对应机制。你可以用它声明绝不允许在这台机器上运行的命令：

```yaml
approvals:
  deny:
    - "git push --force*"
    - "*curl*|*sh*"
    - "dd if=* of=/dev/*"
```

这些模式是大小写无关的 [fnmatch](https://docs.python.org/3/library/fnmatch.html) glob 表达式，针对完整命令文本进行匹配，并且匹配过程会作用于与危险模式检测器相同的规范化/去混淆变体，因此简单的引号绕过技巧无法逃避规则。请务必用引号包裹模式——以裸 `*` 开头会导致 YAML 解析错误。修改会立即生效，无需重启。详情请参阅[用户自定义拒绝规则](../user-guide/security.md#user-defined-deny-rules-approvalsdeny)。

### 对文件写入启用沙箱限制

`HERMES_WRITE_SAFE_ROOT` 会将 `write_file` 和 `patch` 限制在你列出的目录前缀范围内——任何超出该范围的写入都会被硬性拦截。在 Unix 系统上，多个根目录之间用 `:` 分隔：

```bash
export HERMES_WRITE_SAFE_ROOT=/path/to/project:/home/you/.hermes
```

即使位于安全根目录内，敏感路径依然会被拦截——将其设为 `$HOME` 并不意味着允许写入 `~/.ssh/id_rsa`。

:::caution
不要随意把这一项直接加进 `~/.hermes/.env` 而只填项目目录。如果你只配置了一个项目目录，智能体将无法写入 `~/.hermes/cron/jobs.json`、智能体技能或该前缀之外的其他 Hermes 状态文件。请像上面示例那样，将你的 Hermes 主目录作为第二个根目录一并包含进去。
:::

### 将命令执行移出宿主机

最彻底的隔离方式是根本不在你的本机上执行命令。终端工具支持多种[后端](../user-guide/features/tools.md#terminal-backends)：

| 后端 | 隔离级别 |
| -------- | --------------------------------------------------------- |
| `local`  | 无——在宿主机上运行（适用危险命令检查） |
| `docker` | 容器——容器本身即安全边界 |
| `ssh`    | 远程机器——将执行环境留在独立的服务器上 |

```yaml
terminal:
  backend: docker
  docker_image: "nousresearch/hermes-sandbox:desktop"
  docker_forward_env: [] # 仅显式白名单；留空可防止密钥进入容器
```

每个 Docker 容器都以加固配置启动——丢弃所有 Linux capabilities（仅保留最小必要的回添集）、启用 `no-new-privileges`、设置进程数上限以及限制大小的 tmpfs 挂载。使用容器后端时，容器内的破坏性命令无法伤及宿主机，因此容器内会跳过危险命令检查。

若使用 `ssh`，请在 `config.yaml` 中设置 `terminal.backend: ssh`，并在 `~/.hermes/.env` 中通过 `TERMINAL_SSH_HOST`、`TERMINAL_SSH_USER` 和 `TERMINAL_SSH_KEY` 提供主机信息。详见[网络隔离](../user-guide/security.md#network-isolation)。

### 若开启了消息通道：配置白名单与配对

准备在这台机器上运行 [Gateway](../user-guide/security.md#user-authorization-gateway)？默认策略已经是拒绝所有请求：如果未配置任何白名单且未设置 `GATEWAY_ALLOW_ALL_USERS`，**所有用户都会被拒绝**。请保持显式授权的习惯：

```bash
# ~/.hermes/.env
TELEGRAM_ALLOWED_USERS=123456789
GATEWAY_ALLOWED_USERS=123456789
```

或者使用私信（DM）配对来替代硬编码 ID：未知用户会收到一个一次性配对码，你可以通过 CLI 运行 `hermes pairing approve <platform> <code>` 来批准他们。切勿在你重视的机器上设置 `GATEWAY_ALLOW_ALL_USERS=true`。

## 撤销保护层：检查点与 `/rollback`

审批关卡用于预防破坏；[检查点](../user-guide/checkpoints-and-rollback.md)则用于逆转破坏。启用后，Hermes 会在执行破坏性操作（`write_file`、`patch`，以及 `rm`、`mv`、`sed -i`、`git reset` 等破坏性终端命令）之前，自动将你的项目快照保存到 `~/.hermes/checkpoints/store/` 下的影子 git 仓库中。你真实项目中的 `.git` 不会被触碰。

检查点需要主动开启。可按会话启用：

```bash
hermes chat --checkpoints
```

或者全局启用：

```yaml
checkpoints:
  enabled: true
```

之后，在会话中可使用以下命令：

| 命令 | 说明 |
| ---------------------- | -------------------------------------------------------- |
| `/rollback`            | 列出所有检查点及变更统计 |
| `/rollback diff <N>`   | 预览自检查点 N 以来发生了哪些变更 |
| `/rollback <N>`        | 恢复到检查点 N（同时撤销上一轮对话） |
| `/rollback <N> <file>` | 从检查点 N 恢复单个文件 |

:::tip
恢复前建议先用 `/rollback diff <N>` 预览变更，并将检查点与 git worktree 结合使用以获得最高安全性——让每个 Hermes 会话都在独立的 worktree 中工作，再由检查点提供额外一层保障。
:::

## 该威胁模型能防什么——以及不能防什么

请对这些控制措施所能防御的范围保持清醒认识。正如[安全指南](../user-guide/security.md#user-defined-deny-rules-approvalsdeny)中所指出的：

> 拒绝规则是针对“诚实但可能出错”的智能体的护栏，其威胁模型与危险模式检测器相同。它们并不是用来防范蓄意对抗性进程的沙箱——若需要那种级别的防护，请使用隔离后端（Docker、Modal）或限制出站流量的环境。

文件写入防护也是如此：它们仅作用于 `write_file` 和 `patch`，而 `terminal` 工具则以同一操作系统用户的身份运行。拒绝列表能减少意外破坏并向模型发出明确的停止信号，但它无法把一个充满敌意或已被攻破的智能体关进沙箱。如果你的需求是“隔离遏制”而非“护栏提示”，答案是使用隔离的终端后端——这才是专门为此设计的安全边界。

## 一份稳妥的起步配置

将以上要点汇总如下，可在 `~/.hermes/config.yaml` 中按需微调：

```yaml
approvals:
  mode: manual # 亲自审阅每一条被标记的命令
  timeout: 300 # 未响应的提示一律拒绝（故障关闭）
  deny: # 永不执行列表——即使在 /yolo 下也生效
    - "git push --force*"
    - "*curl*|*sh*"
    - "dd if=* of=/dev/*"

security:
  redact_secrets: true # 本就是默认值；此处显式写出以便一目了然

checkpoints:
  enabled: true # 在执行破坏性操作前自动快照

terminal:
  backend: docker # 或 ssh——让命令执行远离宿主机
  docker_forward_env: [] # 不将宿主机密钥传入容器
```

此外，如果你需要文件写入沙箱，可在 `~/.hermes/.env` 中添加：

```bash
HERMES_WRITE_SAFE_ROOT=/path/to/project:/home/you/.hermes
```

## 延伸阅读

- **[安全指南](../user-guide/security.md)**——完整的纵深防御参考：所有审批匹配模式、容器加固参数、Gateway 授权、MCP 凭据过滤
- **[检查点与回滚](../user-guide/checkpoints-and-rollback.md)**——配置方法、存储维护与恢复工作流
- **[工具与工具集](../user-guide/features/tools.md)**——所有终端后端及其配置方式
- **[配置参考](../user-guide/configuration.mdx)**——完整的 `config.yaml` 配置项说明
