---
sidebar_position: 3
title: "托管作用域"
description: "通过系统级托管目录配置由管理员固定、用户不可修改的配置和密钥"
---

# 托管作用域

**托管作用域**（Managed scope）允许管理员推送一组标准（非 root）用户**无法覆盖**的基准配置和密钥。它专为集群或组织级部署设计，适用于 IT 部门需要在同一台机器上为所有用户固定特定配置（例如模型提供商、共享 API 基础 URL 或 `security.redact_secrets: true`）的场景。

当存在托管作用域时，对于其明确固定的键，所指定的值优先级高于用户的 `~/.hermes/config.yaml`、`~/.hermes/.env`，甚至高于 shell 环境变量。其余所有配置则完全由用户自主控制。

:::note[与包管理器锁定的安装方式的区别]
由包管理器托管的安装方式（如声明式发行版 / formula）会禁止_所有_配置变更，并提示你通过包管理器进行修改。托管作用域则是一套独立的机制：它按单个键注入_特定的不可变值_，而不是锁定整份配置。两者相互独立，可以同时共存。
:::

## 存放位置

托管作用域从系统级目录读取，在 Linux 和 macOS 上默认为 `/etc/hermes`（原生 Windows 没有默认目录，详见下文）：

```text
/etc/hermes/
├── config.yaml     # managed config layer (wins over ~/.hermes/config.yaml)
└── .env            # managed env layer (wins over ~/.hermes/.env + shell)
```

该目录及其文件归 `root` 所有（目录权限为 `0755`，文件权限为 `0644`）：所有用户均可读取，但仅管理员可写入。**这一文件系统权限就是强制约束机制**——标准用户可以读取托管文件，但无法编辑它们。

这两个文件均为可选。如果缺少托管目录或缺少其中某个文件，仅表示“无托管作用域”，配置解析将完全按照未启用该功能时的方式执行。

### 更改目录位置

可以通过 `HERMES_MANAGED_DIR` 环境变量更改该目录的位置（适用于容器环境或非 `/etc` 部署）。与 `HERMES_HOME` 类似，这是一个部署/引导路径开关，由管理托管文件的同一位管理员设置。Hermes 会忽略（无论大小写）出现在任何 `.env`、密钥源以及顶级 `config.yaml` 键中的该变量，并在跳过时记录警告：请将其设置在启动环境中（如服务单元的 `Environment=`、容器镜像等），而不要放在 `~/.hermes/.env` 中。在 NixOS 上，`services.hermes-agent.environment` 会被写入 `$HERMES_HOME/.env`，因此无法携带该变量：请改用 `systemd.services.hermes-agent.environment`（若运行了后端服务，还需设置 `systemd.services.hermes-backend.environment`），交互式 shell 请使用 `environment.variables`，而在容器模式下，请在 `services.hermes-agent.container.extraOptions` 中添加 `--env` 项，并通过 `container.extraVolumes` 挂载该目录。Home Manager 模块同样会将 `services.hermes-agent.environment` 写入该 `.env` 文件：请在用户单元上设置此变量，Linux 上使用 `systemd.user.services.hermes-agent.Service.Environment`（以及 `hermes-backend`），macOS 上使用 `launchd.agents.hermes-agent.config.EnvironmentVariables`（以及 `hermes-backend`）。

```bash
# Point managed scope at a custom directory (set by IT / the deployment, not the user)
export HERMES_MANAGED_DIR=/opt/org/hermes-policy
```

在原生 Windows 上，Hermes 不会探测默认目录。在该系统下，`/etc/hermes` 虽然以根目录开头但没有盘符，因此会解析为当前盘符下的 `\etc\hermes`（例如 `C:\etc\hermes`），而在通常的根目录权限下，标准账户一般就可以创建该文件夹。请将 `HERMES_MANAGED_DIR` 设置为由管理员控制的、用于启动 Hermes 的启动器或服务环境中的绝对路径，并指向一个仅管理员能够创建、修改或替换该文件夹及其内部文件和上级文件夹的目录。请务必检查该文件夹的权限，不要依赖继承的默认权限：在典型安装中，在 `C:\ProgramData` 下创建的文件夹会继承一条允许标准用户添加文件的权限条目。原本依赖隐式读取 `C:\etc\hermes` 的部署，应将其文件迁移至此类安全文件夹，或先限制现有文件夹的权限，然后再设置该变量；只要显式设置了 `HERMES_MANAGED_DIR`，无论它指向哪个文件夹，都会一如既往地被读取。仅靠系统级环境变量无法在交互式会话中固定该值，因为 Windows 在构建用户环境时，同名的用户级变量会覆盖系统级变量。

:::warning
如果用户可以设置 `HERMES_MANAGED_DIR`，他们就能将托管作用域重新指向自己控制的目录，从而绕过限制。在实际部署中，该变量应由管理员固定下来（例如写入服务单元或容器镜像中），而不是允许用户自行设置。`hermes doctor` 会报告_实际解析后_的托管目录，以便及时发现重定向。
:::

## 优先级

对于托管层指定的键，优先级顺序如下（数字越小优先级越高）：

| 层级 | config.yaml                                 | .env                                 |
| ---- | ------------------------------------------- | ------------------------------------ |
| 1    | `<managed directory>/config.yaml`（托管）   | `<managed directory>/.env`（托管）   |
| 2    | `~/.hermes/config.yaml`（用户）             | `~/.hermes/.env`（用户）             |
| 3    | 内置默认值                                  | 预先存在的 shell 环境变量            |

配置合并在**叶子节点级别**进行：固定 `model.default` 不会冻结 `model.*` 下的其余键。例如，若托管的 `config.yaml` 内容如下：

```yaml
model:
  default: org/standard-model
```

这会为所有用户强制指定 `model.default`，同时仍将 `model.fallback`（以及所有其他键）保留给用户自行控制。

:::note[优先级说明]
对于所固定的键，托管作用域会有意优先于 shell 环境变量——否则它就称不上“托管”了。这是唯一会反转常规“环境变量覆盖 config.yaml”规则的地方，且仅适用于托管层明确指定的键。
:::

当托管的 `config.yaml` 固定了一个非空的 `terminal.backend` 时，如果代理的 `.env` 或 `.op.env` 存在但无法读取（例如沙盒启动器扣留了这些文件并改以环境变量传递其中的键），则会视作文件不存在并记录警告；若未固定该配置项，读取错误仍会中止 Hermes 启动。

## 查看当前托管的配置

```bash
hermes config        # shows a header naming the managed source + the pinned keys
hermes doctor        # reports the resolved managed dir + pinned key counts
```

如果你尝试修改托管值，Hermes 会拒绝并指出配置来源：

```bash
$ hermes config set model.default my/model
Cannot set 'model.default': it is managed by your administrator
(/etc/hermes/config.yaml) and cannot be changed.
```

托管密钥也遵循同样规则——对于已被托管 `.env` 固定的环境变量键，`hermes config set` / 设置向导不会写入用户值。

## 设置托管作用域（管理员）

```bash
sudo mkdir -p /etc/hermes

# Pin some config values for every user on this machine
sudo tee /etc/hermes/config.yaml >/dev/null <<'YAML'
model:
  provider: nous
security:
  redact_secrets: true
YAML

# Optionally pin a shared, non-sensitive env value
sudo tee /etc/hermes/.env >/dev/null <<'ENV'
OPENAI_API_BASE=https://inference.example.com/v1
ENV

sudo chmod 0755 /etc/hermes
sudo chmod 0644 /etc/hermes/config.yaml /etc/hermes/.env
```

变更将在下次启动 Hermes 时生效（格式错误的托管文件会输出醒目的日志警告并被忽略——它绝不会阻塞启动，但管理员应运行 `hermes doctor` 确认策略已生效）。

## 安全模型与限制（v1）

- **强制约束仅依赖文件系统权限。** 如果用户对托管目录拥有写权限（或以 `root` 身份运行 Hermes），则托管作用域仅起建议作用。
- **托管的 `.env` 对所有本地用户可读**（`0644`），因此任何本地用户都可以读取通过它推送的密钥。请仅将其用于共享的非敏感值（如组织 API 基础 URL、功能默认值），而不要用于高敏感度密钥。
- **Agent 自身的工具并未在硬性层面被禁止覆盖托管的 _env_ 值。** 托管环境变量会在启动时生效，但无法阻止 Agent 在其自身的子进程 shell 中设置不同的值。v1 面向的是普通用户的管理便利边界，而非无法逃逸的沙盒。

以下特性有意**不在 v1 范围之内**，可能会在后续版本中提供：

- 连 Agent 自身也无法逃逸的硬性边界。
- macOS 和 Windows 上的原生托管路径（v1 优先支持 Linux/POSIX）。
- 用于分层策略的扩展片段目录（`managed.d/`）。
- 经过签名或完整性校验的托管文件。
- 远程或设备管理（MDM）下发。
- 为托管密钥提供更严格的（按用户组限制的）权限控制。
