---
title: "Gateway over SSH: client contract"
description: "SSH 隧道客户端（Desktop 或 mobile SSH 模式）如何通过 hermes gateway attach 和 hermes gateway tickets 访问 gateway"
---

# Gateway over SSH: client contract

本页面向通过 SSH 访问 Hermes 主机的客户端作者：它在主机上运行命令、转发 gateway 的 loopback 端口，然后像本地客户端一样与 gateway 通信。主机上的两个命令给它所需的一切：

| 命令                                                                           | 给客户端                                                                                                                             |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| [`hermes gateway attach --json`](./gateway-internals.md#hermes-gateway-attach) | gateway 的 loopback 端点和一个单次使用的 WebSocket ticket。带 `--start` 时在没有运行的 gateway 时启动一个。                          |
| `hermes gateway tickets --probe --json`                                        | 此主机是否有 `tickets` 命令，它 mint 哪些 ticket purposes，以及此登录是否为 Windows 服务会话。                                       |
| `hermes gateway tickets --serve --json`                                        | 通过一个长寿命 SSH 通道的单次使用 tickets：每次 HTTP 请求一个，以及（在列出 `interactive` 的主机上）每个 agent 的 WebSocket ticket。 |

两个命令都为命令运行的 agent 工作（`HERMES_HOME`，或 `hermes -p <name>`）。`--serve` 请求可以命名同一 gateway 服务的另一个 agent。非交互式 SSH 命令常常 `PATH` 上没有 `hermes`；客户端必须定位二进制。

## `hermes gateway tickets --probe --json`

不启动任何东西，也不联系 gateway。以 `0` 退出并打印一行 JSON：

```json
{
  "protocol": 1,
  "purposes": ["native-http", "native-profile-create", "native-profile-registry", "interactive"],
  "windows_service_session": false
}
```

（这里换行显示；在线上是单行。）`protocol` 是下面 `--serve` 行协议的版本。`purposes` 列出 `--serve` mint 的 ticket purposes。读取它们并忽略你不认识的键：后续版本会加键。

列出 `native-profile-registry` 的主机也接受请求的 `profile` 字段（见下文）。只列出 `native-http` 的主机忽略 `profile` 并为命令运行的 agent mint，因此不要向它发送 `profile`。

列出 `interactive` 的主机也 mint WebSocket 的 ticket（见 [The WebSocket ticket](#the-websocket-ticket)）。不列出它的主机回答 `unsupported_purpose`；用 `attach` 返回的 ticket 拨号 WebSocket。

`windows_service_session` 为 `true` 当此登录在 Windows 会话 0 中以管理员身份运行（管理员的 OpenSSH 登录）；其他地方为 `false`，不报告该键的主机被视为 `false`。它是在 `attach --json` 中报告的 `start_context.windows_service_session` 的值。见客户端规则 2。

Hermes 早于此命令的主机以非零退出且 stdout 不打印 JSON。那是使用客户端先前 SSH 路径的信号。

## `hermes gateway tickets --serve --json`

每个连接运行一次并保持其 SSH 通道打开。它找到运行中 gateway，像不带标志的 `attach` 那样。它从不启动一个：先运行 `attach --start`。

所有行都是单行 JSON 对象，每行一个，在 stdout（回复）和 stdin（请求）。

**第一行。** gateway 就绪时：

```json
{
  "type": "hello",
  "protocol": 1,
  "endpoint": {
    "api_origin": "http://127.0.0.1:<port>",
    "profile_id": "...",
    "instance_id": "...",
    "authority_epoch": 1,
    "runtime_protocol": 1,
    "supervisor": "none",
    "capabilities": ["..."],
    "control_home": null,
    "code_sha": "..."
  }
}
```

（这里换行显示；在线上是单行。）`endpoint` 与 `attach --json` 在其 `endpoint` 字段返回的相同对象。检查其 `instance_id` 等于你的 `attach` 返回的：如果不同，gateway 在期间被替换，因此重新 attach。

没有可用 gateway 时，第一行是错误，命令以非零退出，退出码是 `hermes gateway ensure` 给出该裁决时的（ absent 时为 `5`）：

```json
{
  "type": "error",
  "error": { "code": "absent", "reason_code": null, "message": "gateway absent: not ready" }
}
```

`code` 是发现状态（`absent`、`starting`、`draining`、`incompatible`、`inaccessible`、`conflict`），`reason_code` 是 `attach` 对它的原因（例如 `gateway_other_session`）或 `null`，`message` 是 `attach` 对相同裁决显示的文本。

**请求。** hello 之后，每需要一个 ticket 写一行：

```json
{ "id": 7, "purpose": "native-http" }
```

`id` 是你选的整数或字符串。`purpose` 是 probe 的 `purposes` 之一。可选的 `"profile": "<name>"` 为同一 gateway 的另一个 agent 请求 ticket（见 [Agents](#profiles)）；没有它 ticket 为命令运行的 agent。把键留出来表示那个：`"profile": null` 被拒绝，不被读作 absent。请求行最多 65536 字节（64 KiB），不计行尾（LF 或 CRLF）；更长的行在读取时被丢弃并得到一个 `invalid_request` 回复。每个请求行得到恰好一个回复行，按顺序，携带你的 `id`：

```json
{"id": 7, "ok": true, "ticket": "<ticket>", "expires_in": 30}
{"id": 7, "ok": false, "error": {"code": "ticket_unavailable", "message": "..."}}
```

| `error.code`                     | 含义                                                                                                                                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invalid_request`                | 行不是带整数或字符串 `id` 的 JSON 对象，嵌套过深无法解析，或长于 65536 字节（64 KiB，不含行尾）。回复的 `id` 为 `null`。通道保持打开。                                                                         |
| `invalid_request`（带你的 `id`） | `profile` 存在且不是持有有效 agent 名的字符串（包括 `null`），或 `profile` 在 `interactive` 请求上存在。                                                                                                       |
| `unsupported_purpose`            | `purpose` 缺失或不在 probe 的 `purposes` 中。                                                                                                                                                                  |
| `unknown_profile`                | 主机上没有该名称的 agent。                                                                                                                                                                                     |
| `profile_not_served`             | agent 存在，但运行中的 gateway 不服务它（它有自己 gateway，或被 parked）。仅当同一 gateway 仍 `ready` 列出它服务的 agent 且此 agent 不在其中时回答；否则拒绝是 `ticket_unavailable`。通道仍对其他 agent 好用。 |
| `ticket_unavailable`             | gateway 没有 mint ticket：它停止、被替换或拒绝。关闭通道，重新运行 `attach` 并打开新的。                                                                                                                       |

关闭 stdin 结束命令；它以 `0` 退出。

### Agents [#profiles]

一个 gateway 通常服务主机的每个 agent，每个 ticket 绑定到其中一个。当请求选择的 agent 与其 ticket 的 agent 不同时，gateway 以 `403` 和 `{\"detail\": \"profile_scope_mismatch\"}` 回答。因此在 ticket 请求中命名 HTTP 请求选择的 agent：

| HTTP 请求                                                                                                                                                              | `purpose`                 | `profile` |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | --------- |
| 用 `?profile=<name>`、JSON body `\"profile\": \"<name>\"`、`/api/profiles/<name>/...` 路径或 `/api/profiles/sessions/sidebar` 上的 `recents_profile=<name>` 选择 agent | `native-http`             | `<name>`  |
| 不选择                                                                                                                                                                 | `native-http`             | 省略      |
| `POST /api/profiles`（创建 agent）                                                                                                                                     | `native-profile-create`   | 省略      |
| `PATCH` 或 `DELETE /api/profiles/<name>`（重命名或删除）                                                                                                               | `native-profile-registry` | `<name>`  |

`profile` 是 `GET /api/profiles` 列出的 agent 名称；root agent 是 `default`。这些是 Desktop 应用在本地连接上用于相同请求的 tickets，以相同方式 mint，相同限制：

- `native-http` ticket 从不创建、重命名或删除 agent（`403`）。
- `native-profile-create` ticket 只被 `POST /api/profiles` 接受，`native-profile-registry` ticket 只被它命名的那一个 agent 的 `PATCH`/`DELETE` 接受。其他路由对它们回答 `401`。
- gateway 自己运行的 agent 不能被删除或移动。重命名 `default` 只设置其显示名。

创建、重命名或删除 agent 会让 gateway 重新扫描它服务的内容。之后片刻，ticket 请求可能以 `ticket_unavailable` 或 `profile_not_served` 失败，或请求以 `401`；重试。

### The WebSocket ticket

```json
{"id": 8, "purpose": "interactive"}
{"id": 8, "ok": true, "ticket": "<ticket>", "expires_in": 30}
```

`interactive` ticket 打开 gateway 的 WebSocket（`/api/ws`），就像 `attach` 返回的 ticket 那样：用 `attach` 的 `protocol` 和 `hermes-gateway-ticket.<ticket>` 作为子协议拨号 `attach` 的 `url`。区别是其范围。`attach` 返回的 ticket 绑定到 `attach` 运行的 agent，gateway 对该 socket 上任何 frame 的 `profile` 命名另一个 agent 时回答 `profile_mismatch`。来自 `--serve` 的 `interactive` ticket 是 Desktop 应用在本地连接上请求的那种：一个 socket，每个 frame 的 `profile` 选择该 gateway 服务的任何 agent（它不服务的 agent 仍是 `profile_mismatch`）。因此一个连接对所有 agent 足够。

它不接受 `profile`：携带该键的请求以 `invalid_request` 拒绝。像每个 ticket 一样，它是单次使用的（打开一个 socket），在 mint 后 `expires_in` 秒过期，并绑定到该 gateway 实例。HTTP API 对它回答 `401`。每次拨号（包括重连）请求新的。

**使用 HTTP ticket。** 把它发送到转发的 `api_origin` 上的一个 HTTP 请求，放在 `X-Hermes-Gateway-Ticket` 头中，不带 `Origin` 头。Ticket 是单次使用的：它认证恰好一个请求，在 mint 后 `expires_in` 秒过期，并绑定到一个 agent 和该 gateway 实例。每次 HTTP 请求请求新的 ticket。`attach` 返回的 ticket 仅用于 WebSocket；HTTP API 对它回答 `401`。

Tickets 是凭证。命令只把它们写到 stdout，从不写 stderr 或日志；客户端也不得记录它们。

## Client rules

1. **先 probe。** 运行 `hermes gateway tickets --probe --json`（一次 SSH exec）。如果失败或不打印 JSON，使用你先前的 SSH 路径不变。一旦 probe 成功，永远不要回退：向用户显示 gateway 拒绝（授权、draining、另一个会话、agent）。
2. **Windows 服务会话只 attach。** 如果 probe 报告 `"windows_service_session": true`，只运行 `attach --json`，从不 `--start`。如果 gateway absent，告诉用户在该机器桌面的正常（非管理员）窗口中启动 Hermes。不要建议 `hermes gateway install`：它可能以提升权限启动 gateway，该用户的窗口随后会被拒绝。不报告该键的主机被视为 `false`。
3. **否则每次连接和重连运行 `attach --start --json`。** 这样启动的 gateway 在约 10 分钟空闲后退出。允许长的首次超时：更新后的首次运行可能接近一分钟。
4. **转发返回的 loopback 端口** 通过 SSH 并拨号 WebSocket，如 [`hermes gateway attach`](./gateway-internals.md#hermes-gateway-attach)。当 probe 的 `purposes` 列出 `interactive` 时，用你的 `--serve` 通道的 `interactive` ticket 拨号（[The WebSocket ticket](#the-websocket-ticket)），以便一个 socket 服务所有 agent；否则用 `attach` 返回的 ticket 拨号，它服务 `attach` 运行的 agent。
5. **保持一个 `hermes gateway tickets --serve --json` 通道打开**，并且对于 HTTP，每个请求请求一个 ticket，带该请求需要的 purpose 和 agent（[that request needs](#profiles)）。每个 ticket 一个新 SSH exec 花秒级；开放通道上的请求不。
6. **每个连接一条路径。** 永远不要在同一连接中混合 gateway 路径与你先前的路径。
