---
sidebar_position: 16
title: "使用 MCP 管理 Hermes Cloud"
description: "将 Hermes Agent 连接到 Nous Portal MCP 服务器，使本地智能体能够以对话方式列出、启动、停止并管理你的 Hermes Cloud 实例"
---

# 使用 MCP 管理 Hermes Cloud

本页的 Python 依赖命令使用了[由包管理器准备的源码检出环境](../reference/package-management.md#developer-workflow)。依赖变更后，请重新激活该检出环境并重启 Hermes。

[Hermes Cloud](https://portal.nousresearch.com/cloud) 为你运行托管的 Hermes Agent 实例。通常可以在 [Nous Portal](../integrations/nous-portal.md) 的 `/agents` 页面进行管理。本指南将你的**本地** Hermes Agent 连接到 Portal 的 MCP 服务器，使你无需离开终端即可通过对话管理这些云端实例——例如“列出我的云端智能体”、“重启已停止的那个”或“它大概花了多少钱”。

这是一个由 Nous Research 托管的标准 [MCP](../user-guide/features/mcp.md) 服务器，并由你已用于登录 Portal 的同一套 OAuth 认证进行保护。连接成功后，Hermes 将获得两个可代你调用的工具。

## 功能概览

连接完成后，模型可以在你的 Hermes Cloud 组织下调用以下操作：

| 你可以这样问……                           | 底层调用                            |
| ---------------------------------------- | ----------------------------------- |
| “列出我的云端智能体”                     | `agents` (list)                     |
| “`<name>` 的状态是什么？”                 | `agents` (get / status)             |
| “这个实例大概花了多少钱？”               | `agents` (cost_estimate)            |
| “启动 / 停止 / 重启 `<name>`”            | `agent` (start / stop / restart)    |
| “创建一个名为 `<name>` 的新实例”         | `agent` (create)                    |
| “销毁 `<name>`”                          | `agent` (destroy)                   |
| “更新 `<name>` 的环境变量 / 镜像”       | `agent` (update_env / update_image) |

每次调用都会使用你的 Portal 身份在**你的**组织下执行，且每次调用都会重新检查成员权限——因此该连接只能操作你在 Web UI 中本就有权管理的实例。

## 前提条件

- 拥有具备 [Hermes Cloud](https://portal.nousresearch.com/cloud) 访问权限的 [Nous Portal](../integrations/nous-portal.md) 账号（至少已有一个实例，或拥有创建实例的权限）。
- 已安装 MCP 支持。如果你是通过标准安装脚本安装的，则已自带该支持；否则请运行：

  ```bash
  cd ~/.hermes/hermes-agent
  python -c "import pm; pm.sync_venv(['mcp'], explicit=True)"
  ```

你**不**需要单独的 API 密钥或客户端密钥——该服务器使用带 PKCE 的 OAuth，登录过程只需在浏览器中完成一次往返授权。

## 第 1 步：添加服务器

```bash
hermes mcp add --url https://portal.nousresearch.com/mcp --auth oauth hermes-cloud
```

`--auth oauth` 会告诉 Hermes 这是一个受 OAuth 保护的 HTTP 服务器。首次连接时，Hermes 会：

1. 自动发现服务器的 OAuth 端点（RFC 9728 / 8414 元数据）。
2. 将自身注册为客户端（RFC 7591 动态客户端注册）——无需手动复制任何密钥。
3. 打开浏览器跳转至 Portal，供你登录并授权。
4. 将获取到的令牌保存在 `~/.hermes/mcp-tokens/` 下并自动复用（令牌会自动刷新）。

### 选择组织

如果你的 Portal 账号属于**多个组织**，浏览器会在授权时显示**组织选择器**——请选择此连接应管理的组织。该选择只需在浏览器中操作一次，无需在命令行中传递任何参数。单组织账号会跳过此步骤并自动绑定。

如果之后需要将此连接切换到其他组织，只需移除并重新添加服务器（运行 `hermes mcp remove hermes-cloud`，然后重新执行添加命令），并在浏览器中选择另一个组织即可。

## 第 2 步：验证连接状态

```bash
hermes mcp test hermes-cloud
```

接着启动（或重载）会话：

```bash
hermes chat
```

```text
/reload mcp
```

提出一个只读问题，确认工具已可用：

```text
List my Hermes Cloud agents and their current status.
```

你应该会看到与 Portal 的 `/agents` 页面中相同的实例列表。

## 第 3 步：开始使用

只读查询始终是安全的：

```text
Which of my cloud agents is currently running, and roughly what is each one costing?
```

生命周期操作同样只需通过自然语言请求即可触发：

```text
Restart the instance called research-bot.
```

```text
Create a new Hermes Cloud instance named scratch, then tell me when it's ready.
```

Hermes 会反馈每个工具的返回结果——包括实例列表、最新状态以及新创建实例的详情——方便你确认操作已经生效。

## 配置说明

执行 `hermes mcp add` 后，该服务器配置会写入 `~/.hermes/config.yaml`：

```yaml
mcp_servers:
  hermes-cloud:
    url: "https://portal.nousresearch.com/mcp"
    auth: oauth
```

`config.yaml` 中不会保存任何凭据——OAuth 令牌单独存放在 `~/.hermes/mcp-tokens/` 目录下，就像 Portal 刷新令牌也不会写入配置文件一样。

### 限制工具权限范围

该服务器同时暴露了只读工具（`agents`）和变更类工具（`agent`）。如果你希望此连接保持**只读**——仅可列出和查看信息，而绝不执行启动、停止、创建或销毁操作——可以将其限制为仅包含 `agents` 工具：

```yaml
mcp_servers:
  hermes-cloud:
    url: "https://portal.nousresearch.com/mcp"
    auth: oauth
    tools:
      include: [agents]
```

修改配置后请运行 `/reload mcp`。完整的过滤模型（`include`/`exclude`、`prompts`、`resources`）请参阅[在 Hermes 中使用 MCP](./use-mcp-with-hermes.md)。

## 故障排除

### 浏览器显示了组织选择器，我不确定该选哪一个

这说明你属于多个 Portal 组织。请选择你希望通过此连接管理其 Hermes Cloud 实例的组织。如果不确定，就是你在 Portal `/agents` 页面上看到的那些实例所属的组织。你也可以随时通过移除并重新添加服务器来更改选择。

### 连接时提示 "invalid_client" 或 "unknown client"

本地缓存的客户端注册信息与服务器不再匹配（例如，你之前曾连接到其他环境）。请清除此服务器缓存的 OAuth 状态并重新添加：

```bash
hermes mcp remove hermes-cloud
rm -f ~/.hermes/mcp-tokens/hermes-cloud.*
hermes mcp add --url https://portal.nousresearch.com/mcp --auth oauth hermes-cloud
```

### 添加服务器后工具没有显示出来

在会话中重新加载 MCP 并再次检查：

```text
/reload mcp
```

```text
Tell me which MCP-backed tools are available right now.
```

如果仍然缺失，请运行 `hermes mcp test hermes-cloud` 直接查看连接报错信息。

### 系统提示我重新登录

OAuth 令牌会自动刷新，但如果 Portal 使你的会话失效（例如修改密码、撤销授权或会话过期），下一次调用时会要求你重新授权。此时重新运行 `hermes mcp add` 命令即可——浏览器授权流程会重新签发令牌。

### 无头环境 / SSH / 远程主机

OAuth 浏览器回调会运行在启动 Hermes 的那台机器上。如果在远程主机上运行，请通过 SSH 转发回环端口——这与其他 OAuth 登录流程完全一致。请参阅[通过 SSH / 远程主机进行 OAuth 认证](./oauth-over-ssh.md)。

## 另请参阅

- **[Nous Portal](../integrations/nous-portal.md)** — 同一登录体系下的订阅、模型与 Tool Gateway 说明
- **[在 Hermes 中使用 MCP](./use-mcp-with-hermes.md)** — 连接与过滤 MCP 服务器的通用指南
- **[MCP 功能概览](../user-guide/features/mcp.md)** — MCP 的基本概念以及 Hermes 对其的使用方式
- **[MCP 配置参考](../reference/mcp-config-reference.md)** — `mcp_servers` 的所有字段说明，包括 `auth: oauth`
- **[通过 SSH 进行 OAuth 认证](./oauth-over-ssh.md)** — 在远程环境或纯浏览器环境中登录的说明