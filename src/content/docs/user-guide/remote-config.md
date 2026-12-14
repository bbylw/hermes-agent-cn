---
sidebar_position: 4
title: "远程配置"
description: "通过配置平面（config plane）而非 config.yaml 为每个 Agent 提供配置"
---

# 远程配置

**远程配置模式（Remote config mode）**用配置平面（config plane）取代 `config.yaml`：每个 Agent 的配置都是由配置平面为当前 Hermes 实例及该 Agent 解析生成的文档。配置平面会依次从全局（global）、租户（tenant）、组（group）、所有者（owner）以及实例（instance）层级叠加设置，最后再应用 Agent 自身的设置。管理员可以在上层锁定配置键，且 Agent 无法修改被锁定的配置键。

远程配置适用于集群化部署（如 Hermes Cloud）。单机单用户环境应继续使用 `config.yaml`。

## 启用远程配置

请在环境变量、`~/.hermes/.env` 或托管的 `/etc/hermes/.env`（优先级高于前两者）中设置以下配置。无法通过 `config.yaml` 中的值来选择后端，因为配置本身是由后端提供服务的。

| 变量 | 含义 |
| --- | --- |
| `HERMES_CONFIG_BACKEND=remote` | 使用配置平面而非 `config.yaml`（默认值为 `file`）。 |
| `HERMES_CONFIG_INSTANCE_ID` | 该 Agent 在配置平面中的 ID。Hermes Cloud 会自动设置此项；本地私有部署的运维人员需在注册 Agent 时手动设置。必填。 |
| `HERMES_CONFIG_REMOTE_URL` | 配置平面的基础 URL（默认值为 `https://config-config.nousresearch.com`）。 |

Agent 会以自身身份进行认证：

- **Hermes Cloud**：使用 Agent 的 `auth.json` 中的 Nous 访问令牌（access token）。
- **本地私有部署（On-prem）**：使用来自身份提供商的 OAuth2 客户端凭证令牌，在 `.env` 中配置 `GATEWAY_RELAY_IDP_TOKEN_URL`、`GATEWAY_RELAY_IDP_CLIENT_ID`、`GATEWAY_RELAY_IDP_CLIENT_SECRET`，以及可选的 `GATEWAY_RELAY_IDP_SCOPE`。

这些值以及上述 `HERMES_CONFIG_*` 变量必须来自 `auth.json`、`.env` 文件（Agent 的 `.env`、Hermes 命令加载的项目 `.env`，或托管的 `.env` 文件）或进程环境变量。如果其中任何一项由 `secrets:` 来源（如 1Password、Bitwarden、command）提供，Hermes 将拒绝启动。这同样适用于 `HERMES_PORTAL_BASE_URL`、`NOUS_PORTAL_BASE_URL` 和 `HERMES_SHARED_AUTH_DIR`（它们决定了 Cloud 令牌的读取位置和发送目标）。对于多 Agent 进程（如 Gateway、Dashboard），如果某个 Agent 的 `secrets:` 来源提供了上述任意配置项，该进程将拒绝为该 Agent 提供服务。

为另一个 Agent 启动的 Hermes 进程（如 `hermes -p <name>` worker、Agent 的定时任务或聊天子进程）会保留启动它的进程的 `HERMES_CONFIG_*` 部署配置，因此它也会从配置平面读取该 Agent 的配置。但它不会继承配置平面的凭证：在本地私有部署环境中，请将 `GATEWAY_RELAY_IDP_*` 的值放在所有 Agent 都能读取的位置（如托管的 `/etc/hermes/.env`），或分别写入每个 Agent 的 `.env` 中。如果缺少凭证，进程会报错退出，而不会退回读取本地文件。

## 行为变更

- **启动时拉取配置并采用故障关闭（fail-closed）策略。** 每个 Hermes 进程（Gateway、Dashboard、CLI、终端子进程）在加载 `.env` 时都会拉取对应 Agent 的配置。如果在重试约 30 秒后仍无法连接到配置平面，或者配置平面拒绝了该 Agent，进程就会报错退出，绝不会回退使用本地文件或默认值。
- **不使用本地配置文件。** 既不读取也不写入 `config.yaml`，也没有本地缓存。运行中的进程会将最后一次拉取的配置保留在内存中。如果在 Hermes 运行期间配置平面变得不可达，进程会继续使用内存中的配置，并在下一次轮询时重试。
- **通过轮询获取配置变更。** 每个进程每 5 分钟检查一次配置变更。在配置平面中所做的更改会在一个轮询周期内同步到正在运行的 Agent。
- **写入操作仅作用于 Agent 自身层级。** `hermes config set`、`/model`、Dashboard 以及其他所有配置写入方都只会发送发生变更的配置键，并带有并发编辑保护。如果在此期间有其他进程修改了该 Agent 的配置，Hermes 会重新读取配置并在其基础上仅应用自身的更改，绝不会覆盖其他进程的操作。移除某个键时仅会从 Agent 层级移除：如果上层也设置了该键，上层的值依然生效，且 Hermes 会向你发出警告。
- **拒绝修改被锁定的键。** 使用 `hermes config set`（以及在 TUI 或桌面应用中修改任何设置，包括提示词、推理显示和详情模式设置）修改已锁定的键时，系统会报告是哪个层级锁定了该键，并且不做任何更改。保存整个文档时，被锁定的键会被略过，且 Hermes 会输出说明列出这些键。
- **密钥不进入配置平面。** 诸如 `api_key` 等密钥类配置键仅接受 `${VAR}` 引用格式，绝不接受明文密钥本身。请将实际密钥放入 `.env` 或密钥来源中，然后设置引用：

  ```bash
  hermes config set model.api_key '${OPENROUTER_API_KEY}'
  ```

- **`secrets:` 同样来自配置平面**，与其他配置键一样，因此管理员可以集中管理和锁定密钥来源设置。
- **Schema 迁移在内存中执行。** 由旧版 Hermes 写入的文档会在读取时进行迁移，且迁移结果不会写回配置平面。新版 Hermes 后续执行写入时，除非数据本身已是最新版本，否则会保留 Agent 已存储的 schema 版本，以确保后续所有读取方仍能正确执行迁移。这些内存中的迁移仅修改配置文档本身：那些同时会清理本地文件的步骤（例如从 `SOUL.md` 移除已废弃的段落、从 `.env` 清除旧值）在远程模式下不会运行。出于同样的原因，如果你尝试设置某个会被这类迁移重写的配置值（例如在仍使用旧 schema 存储的 Agent 上设置旧默认值 `compression.threshold_tokens: 256000`），系统会拒绝操作并提示具体的键名——因为即使保存了，之后也永远不会被读回该值。
- 拉取到的文档中的**未知键**（例如由新版 Hermes 新增的键）会被忽略并发出警告。

## 托管范围（Managed scope）

在远程模式下，`/etc/hermes/config.yaml`（见 [Managed Scope](./managed-scope.md)）会被**忽略**：所有配置和锁定规则仅来自配置平面。Hermes 会在启动时发出警告，且 `hermes doctor` 会标记该文件。不过托管的 `/etc/hermes/.env` 依然生效。

## 操作配置文件的命令

以下命令会复制或编辑 `config.yaml`，因此在远程模式下会被拒绝执行：

- `hermes config edit`（请改用 `hermes config set`）
- Agent 克隆、Agent 重命名（配置平面按名称保存 Agent 的设置）、Agent 分发安装
- `hermes backup`、`hermes import` 以及快照恢复
- `hermes gateway --config <file>`

`hermes doctor` 会报告后端信息而非本地文件信息：包括配置平面 URL、Agent 名称、Agent 层级的版本、锁定的键数量以及上次拉取配置的时间。
