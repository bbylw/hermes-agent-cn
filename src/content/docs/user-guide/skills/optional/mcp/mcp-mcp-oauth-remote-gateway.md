---
title: "MCP OAuth 远程网关 — 无头网关上远程 MCP 服务器的手动 OAuth 流程"
sidebar_label: "MCP OAuth 远程网关"
description: "无头网关上远程 MCP 服务器的手动 OAuth 流程"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# MCP OAuth 远程网关

用于无头网关上远程 MCP 服务器的手动 OAuth 流程。

## 技能元数据

|          |                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/mcp/mcp-oauth-remote-gateway` 安装                                                                                                              |
| 路径     | `optional-skills/mcp/mcp-oauth-remote-gateway`                                                                                                                                              |
| 版本     | `1.0.0`                                                                                                                                                                                     |
| 作者     | Ben Barclay (benbarclay), Hermes Agent                                                                                                                                                      |
| 许可证   | MIT                                                                                                                                                                                         |
| 支持平台 | linux, macos                                                                                                                                                                                |
| 标签     | `MCP`, `OAuth`, `PKCE`, `Remote-Deployment`                                                                                                                                                 |
| 相关技能 | [`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md), [`mcporter`](../../optional/mcp/mcp-mcporter.md), [`fastmcp`](../../optional/mcp/mcp-fastmcp.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 远程 Hermes Gateway 上的 MCP OAuth

## 概述

Hermes 内置的 MCP OAuth 客户端会在 Hermes 进程内部启动一个监听 `127.0.0.1:<port>` 的一次性 HTTP 监听器，并将该回环地址注册为 OAuth `redirect_uri`。这在用户本机的本地 CLI 中可以完美运行。但当 Hermes 作为远程 Gateway（容器、VPS、消息机器人）运行时，该机制会彻底失效，因为用户的浏览器会将 `127.0.0.1` 解析为用户自己的笔记本电脑，而不是远程容器——因此授权码永远无法到达 Hermes。

此技能通过手动完成 OAuth 交互流程，并将获得的令牌写入 Hermes 令牌存储所预期的准确文件中，从而使后续的 `/reload mcp` 能够找到已缓存的令牌并完全跳过浏览器流程。

## 适用场景

当以下条件**全部**满足时使用此技能：

1. 用户希望添加一个需要 OAuth（而非静态 Bearer 令牌）的远程 HTTP MCP 服务器。
2. Hermes 作为**远程 Gateway**（容器、VPS、Docker、托管服务）运行——而不是用户笔记本电脑上的本地 CLI。
3. 服务器支持带 PKCE 的 OAuth 2.1 和 RFC 7591 动态客户端注册（Dynamic Client Registration，DCR；大多数现代 MCP 服务器都支持——如 Better Stack、Linear、Cloudflare、Datadog 等）。如果不支持 DCR（GitHub 是最著名的例外），则此技能不适用——请改用预注册的 OAuth App 或个人访问令牌（Personal Access Token）。

**不要**将此技能用于以下情况：

- **本地 CLI 版 Hermes** — 只需在 `mcp_servers.<name>` 中设置 `auth: oauth` 并执行 `/reload mcp`。内置流程会打开浏览器并在 localhost 上捕获回调，运行完全正常。
- **接受静态 Bearer 令牌（API 密钥）的服务器** — 只要用户愿意，始终优先使用 `headers.Authorization: "Bearer <token>"`。更简单，无需刷新令牌流程。
- **GitHub Copilot MCP**（`api.githubcopilot.com/mcp/`）— GitHub 不提供 DCR。请使用 PAT 或预注册的 OAuth App（参见陷阱 12）。

## 为何内置 OAuth 流程在远程 Gateway 上会失败

Hermes 的原生 MCP OAuth 客户端（`tools/mcp/oauth.py`）会执行以下操作：

1. 选择一个空闲的本地端口 `P`。
2. 向授权服务器（AS）注册动态 OAuth 客户端，并发送 `redirect_uri = http://127.0.0.1:P/callback`。
3. **在 Hermes 进程内部**启动监听 `127.0.0.1:P` 的 HTTP 服务器。
4. 打印授权 URL 并在其本地端点等待授权码。

当 Hermes 远程运行时，`redirect_uri` 中的 `127.0.0.1` 指的是远程容器的回环地址，而非用户本机。用户授权后，其浏览器会 302 重定向到 `http://127.0.0.1:P/callback?code=...`，该地址会解析到用户自己的笔记本电脑并导致连接失败。回调永远无法到达 Hermes 进程，流程最终超时，而 `/reload mcp` 仅返回“No MCP tools available”，没有任何详细信息。

需要识别的症状：hermes 用户下出现 `[xdg-open] <defunct>` 进程、令牌目录（`$HERMES_HOME/mcp-tokens/`）为空或缺失，以及重载响应的 `change_detail` 中没有任何“Added/Reconnected: X”行。

## 低成本的首选后备方案：内置流程自带的应急通道

在进行任何手动令牌操作之前，请先检查内置流程自带的后备方案是否已能覆盖当前部署环境。当 Hermes 检测到远程会话时，它会在打印授权 URL 的同时提供两个选项（`tools/mcp/oauth.py`）：

1. **回贴回调 URL（Paste-back）** — 在交互式 TTY 上，标准输入读取器会与 HTTP 监听器并行竞争等待。用户完成授权后，浏览器无法连接到 `127.0.0.1:<port>`，此时用户可以将浏览器地址栏中的完整 URL（`?code=...&state=...`）复制并粘贴回提示符处。适用于通过 SSH 连入的 CLI 会话。
2. **SSH 端口转发** — `ssh -N -L <port>:127.0.0.1:<port> <user>@<host>` 可使重定向正常到达远程监听器。

这两种方式都需要连接到 Hermes 宿主机的交互式终端。本技能的其余部分适用于**没有**交互式 TTY 的场景——即 Hermes 纯粹作为消息 Gateway/机器人运行，`/reload mcp` 触发流程时没有任何人在终端提示符前等待。

## 首选正门：Hermes Dashboard（在手动处理令牌前先尝试此方式）

远程 Hermes Gateway 通常还会作为**独立进程**运行 **Dashboard** Web UI（例如 `hermes dashboard --host 0.0.0.0 --port <port>`；可用 `ps aux | grep 'hermes dashboard'` 检查）。它暴露了一个连接器/MCP 控制台——包含诸如 `/api/mcp/servers`、`/api/mcp/status` 和 `/connectors` 等端点（均受登录保护；不带 Cookie 的 curl 返回 401/302 即可确认其存在）。

**为什么 Dashboard 能解决核心问题：** 当用户*在自己的浏览器中*通过 Dashboard 发起 OAuth 时，重定向会落入 Dashboard 能够捕获的上下文中——从而绕开了导致 CLI/手动流程失败的 `127.0.0.1` 回调问题。因此，“在远程 Gateway 上添加或重新认证 OAuth MCP 服务器”的正确排查升级顺序是：

1. **在用户浏览器中使用 Dashboard** — 这是设计的首选正门。添加服务器、执行 OAuth、重载配置，全程以用户身份完成认证。无需来回复制粘贴回调，也无需手写令牌文件。
2. **手动处理令牌（本技能其余部分）** — 仅作为无法在浏览器中访问 Dashboard 时（纯聊天/无头上下文）的**后备方案**。

**查找 Dashboard 的公网 URL。** Dashboard 在内部绑定到 `0.0.0.0:<port>`，但用户需要的是可从外部访问的 URL。大多数部署平台都会将其注入环境变量——请直接通过 grep 查找，而不要让用户自己去翻找：

```bash
env | grep -iE "HERMES_DASHBOARD_PUBLIC_URL|RAILWAY_PUBLIC_DOMAIN|RAILWAY_STATIC_URL|RAILWAY_SERVICE_.*_URL|PUBLIC_URL|BASE_URL|DOMAIN" \
  | sed -E 's/(TOKEN|SECRET|KEY|PASSWORD)=.*/\1=***REDACTED***/I'
```

如果存在 `HERMES_DASHBOARD_PUBLIC_URL`，则以它为准。在 Railway 上还应检查 `RAILWAY_PUBLIC_DOMAIN` / `RAILWAY_STATIC_URL`（即 `*.up.railway.app` 主机名）以及 `RAILWAY_SERVICE_*_URL` 变量，它们有时会包含更友好的自定义域名。将完整的 `https://` URL 提供给用户，并引导他们前往 Connectors/MCP 页面。**务必**通过上面的 `sed` 命令进行脱敏处理——这些环境变量 grep 结果往往紧邻 `*_TOKEN`/`*_SECRET` 变量。

**Dashboard 无法解决的问题（仍需宿主机/Shell 处理）：** 需要 Shell 认证状态的 stdio 服务器（例如凭据可能无法在重启后持久化的 CLI `login` 命令），以及任何从 `$HERMES_HOME/.env` 读取凭据的配置。无论如何，这些都不在 Dashboard 的能力范围内。
## 变通方案

手动完成 OAuth 认证流程，然后将生成的令牌写入 Hermes 的 `HermesTokenStorage` 预期写入的对应文件中，这样在执行 `/reload mcp` 时，Hermes 就能找到缓存的令牌并完全跳过浏览器流程。

通过 Gateway 宿主机上的 `terminal` 工具运行以下 shell 命令，并通过 `execute_code` 或在 `terminal` 中调用 `python3` 执行 Python 步骤（PKCE 生成、令牌交换、文件写入）——文件写入必须与令牌交换在同一个代码块中完成（参见陷阱 16）。

### 1. 确认为远程 Gateway

```bash
env | grep -iE "HERMES|RAILWAY|CONTAINER"
echo "$DISPLAY $WAYLAND_DISPLAY $SSH_CLIENT"
```

无图形显示环境 + 远程环境标识 = 远程 Gateway。`tools/mcp/oauth.py::_can_open_browser()` 使用相同的环境变量进行判断，因此如果 Hermes 自身的自动检测判定为“无头（headless）”环境，内置流程将无法正常工作。

### 2. 查找 HERMES_HOME 和配置路径

```bash
HERMES_HOME=$(python3 -c 'from hermes_constants import get_hermes_home; print(get_hermes_home())')
echo "config: $HERMES_HOME/config.yaml"
echo "tokens: $HERMES_HOME/mcp-tokens/"
```

### 3. 从 MCP 服务器发现 OAuth 元数据

MCP 服务器通过 RFC 9728（OAuth 2.0 受保护资源元数据）公布其 OAuth 配置。401 响应中的 `WWW-Authenticate` 请求头会指明元数据位置：

```bash
curl -sI https://mcp.example.com | grep -i www-authenticate
# → Bearer realm="mcp", resource_metadata="https://mcp.example.com/.well-known/oauth-protected-resource"
```

**并非所有服务器都会返回 `WWW-Authenticate`。** 有些服务器仅返回裸露的 `{"errors":["Unauthorized"]}` 401 响应，而不包含任何认证发现提示。遇到这种情况时，直接探测 well-known 路径：

```bash
for p in \
  /.well-known/oauth-protected-resource \
  /.well-known/oauth-authorization-server \
  /.well-known/openid-configuration ; do
  echo "=== $p ==="
  curl -s -A "python-httpx/0.27" "https://mcp.example.com$p" | head -c 400; echo
done
```

获取资源元数据以提取 `authorization_servers`，然后请求授权服务器（AS）的 `/.well-known/oauth-authorization-server` 以获取 `authorization_endpoint`、`token_endpoint` 和 `registration_endpoint`。

陷阱：许多服务器部署在 Cloudflare 之后，会对裸 `urllib` User-Agent 返回 403 错误。在此流程的所有请求中，务必设置 `User-Agent: python-httpx/0.27`（或类似值）。

### 4. 动态客户端注册（RFC 7591）

向 `registration_endpoint` 发送 POST 请求，请求体如下：

```json
{
  "client_name": "Hermes Agent (manual OAuth)",
  "redirect_uris": ["http://127.0.0.1:8765/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none",
  "scope": "<scopes_from_resource_metadata>"
}
```

如果授权服务器的 `scopes_supported` 为空，请完全省略 `scope` 字段——参见第 5 步的陷阱。端口使用 `8765`（或任意端口——实际上不会有任何服务监听该端口）。`token_endpoint_auth_method: none` 将其标记为公共 PKCE 客户端。保存返回的 `client_id`。

### 5. 使用 PKCE 构建授权 URL

生成以下参数：

- `code_verifier`: `secrets.token_urlsafe(64)[:128]`
- `code_challenge`: `base64url(sha256(code_verifier))`（无填充符）
- `state`: `secrets.token_urlsafe(24)`

查询参数：`response_type=code`、`client_id`、`redirect_uri`、`code_challenge`、`code_challenge_method=S256`、`state`，以及 `resource=<mcp_server_url>`（RFC 8707——许多服务器需要此参数以将令牌绑定到特定的 MCP 资源）。仅当授权服务器元数据中的 `scopes_supported` 为非空数组且/或资源元数据声明了特定作用域时，才包含 `scope=<space-separated>`。如果 `scopes_supported: []`，请省略 `scope` 参数——服务器会自动授予其完整的默认权限集。针对空的 `scopes_supported` 自行构造 scope 字符串可能会导致部分授权服务器返回 `invalid_scope` 错误。

**将 `code_verifier` 和 `state` 暂存到磁盘**（例如 `~/.hermes/cache/scratch/.mcp-oauth-work/<server>.json`，权限为 0600）。第 7 步需要用到它们，且该过程可能会跨越多个对话轮次。

### 6. 将授权 URL 提供给用户

```
Open this URL in your browser:
<authorize_url>

After approving, your browser will try to load http://127.0.0.1:8765/callback
and fail to connect — THAT'S EXPECTED. Just copy the entire URL from the
address bar (it will contain ?code=...&state=...) and paste it back here.
```

### 7. 使用授权码换取令牌

当用户粘贴回调 URL 后：

1. 从查询字符串中解析 `code` 和 `state`。
2. **验证 `state` 与暂存的值是否匹配**（CSRF 校验——切勿跳过）。
3. 以 `application/x-www-form-urlencoded` 格式向 `token_endpoint` 发送 POST 请求：
   - `grant_type=authorization_code`
   - `code=<from callback>`
   - `redirect_uri=<same as step 4>`
   - `client_id=<from step 4>`
   - `code_verifier=<stashed>`
   - `resource=<mcp_server_url>`（如果授权服务器在第 5 步中要求此参数，此处也需包含）
4. 响应中包含 `access_token`、`refresh_token`、`token_type`、`expires_in` 和 `scope`。

### 8. 按 Hermes 精确的格式写入令牌

`tools/mcp/oauth.py::HermesTokenStorage` 要求在 `$HERMES_HOME/mcp-tokens/` 下存放两个文件（目录权限设为 `0o700`，文件权限设为 `0o600`）：

**`<server_name>.json`** —— 对应 `OAuthToken` Pydantic 模型：

```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "expires_in": 7200,
  "refresh_token": "...",
  "scope": "read write"
}
```

**`<server_name>.client.json`** —— 对应 `OAuthClientInformationFull` 模型：

```json
{
  "client_id": "...",
  "redirect_uris": ["http://127.0.0.1:8765/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "none",
  "scope": "read write",
  "client_name": "..."
}
```

使用 `json.dumps(..., indent=2)` 写入每个文件。使用 `re.sub(r'[^\w\-]', '_', server_name)[:128]` 对文件名进行清理——这与 Hermes 令牌存储中的 `_safe_filename()` 逻辑一致。

### 9. 将服务器添加到 config.yaml

```yaml
mcp_servers:
  <name>:
    url: "https://mcp.example.com"
    auth: oauth
    timeout: 180
    connect_timeout: 60
```

### 10. 在请用户重载之前对令牌进行冒烟测试

手动发送 MCP `initialize` POST 请求以确认令牌端到端可用——这可以在用户因再次重载后看到“No MCP tools available”而感到困惑之前，提前捕获 scope 配置错误、错误的 `resource` 值以及 Cloudflare 拦截等问题：

```python
body = json.dumps({
    "jsonrpc": "2.0", "id": 1, "method": "initialize",
    "params": {
        "protocolVersion": "2025-06-18",
        "capabilities": {},
        "clientInfo": {"name": "hermes-debug", "version": "1.0"},
    },
}).encode()
# POST to the MCP URL with:
#   Authorization: Bearer <access_token>
#   Accept: application/json, text/event-stream
#   Content-Type: application/json
#   MCP-Protocol-Version: 2025-06-18
#   User-Agent: python-httpx/0.27
```

预期返回 HTTP 200，响应头为 `Content-Type: text/event-stream`，且 JSON-RPC 结果包含 `serverInfo` 和 `capabilities`。**切勿使用默认 UA 的 `urllib`**——即使 Hermes（底层使用 httpx）能够成功请求，Cloudflare 也会对你返回 403。`scripts/diagnose-oauth-mcp.py` 可自动执行此冒烟测试。

### 11. 通知用户运行 `/reload mcp`

重载时，Hermes 会检测到 `auth: oauth`，调用 `HermesTokenStorage.get_tokens()`，找到已缓存的令牌，跳过浏览器认证流程，并注册 `mcp_<name>_*` 工具。在 `expires_in` 到期前，令牌会自动刷新。
## 常见陷阱与经验教训

1. **不要看到“无头（headless）”就以为“无法使用 OAuth”。** 内置流程在本地 CLI 环境下完全可以正常工作；问题仅出现在远程部署场景中，即用户的浏览器与 Hermes 进程运行在不同的机器上。在断言 OAuth 不可行之前，请先确认执行环境。

2. **不仅要看技能文档，还要看源码。** `tools/mcp/oauth.py` 以及 `apps/docs/content/en/` 中的 MCP 配置参考才是权威依据。在告诉用户某个功能“不存在”之前，请先用 `search_files` 检索代码树。

3. **Cloudflare UA 过滤。** 许多 MCP/OAuth 提供商在其基础设施前端部署了 Cloudflare，即使元数据端点是公开的，Cloudflare 也会对 `python-urllib/*` User-Agent 返回 403。请在此流程的每个请求中都设置 `User-Agent: python-httpx/0.27`（或任意类似浏览器的字符串）。Hermes 本身使用 httpx，因此在实际连接路径中不会遇到此问题。

4. **在授权（authorize）和令牌（token）请求中都要包含 `resource`。** 对于大多数现代 MCP 服务器而言，RFC 8707 资源指示符并非可选项——它们会将签发的令牌绑定到特定的 MCP 资源 URL。有时省略该参数也能成功，但随后在访问 MCP 服务器时可能会因作用域（scope）或受众（audience）错误而失败。

5. **末尾斜杠很关键。** 某些服务器通告的资源地址带有末尾斜杠（如 `https://mcp.example.com/`），并会拒绝针对无斜杠变体签发的令牌。请从 `.well-known/oauth-protected-resource` 响应中原封不动地复制 `resource` 值。

6. **`/reload mcp` 在失败时是静默的。** 如果重载时显示“No MCP tools available”且没有 `change_detail` 行，说明配置中存在服务器但连接失败，且错误没有向上抛出。请查看错误日志尾部，手动发送 `initialize` POST 请求直接对令牌进行冒烟测试；如果一切正常，则请求完整重启进程。

7. **熔断器状态可能在 `/reload mcp` 后依然保留。** `tools/mcp/client.py` 维护了一个模块级的错误计数字典，且阈值较小。一旦触发熔断（例如令牌过期导致连续几次失败后），工具处理器会在调用服务器之前直接短路，从而没有任何成功的调用来重置计数器。症状表现为：重载提示“Reconnected: X”，但在同一会话中后续调用仍因“server unreachable”而失败。恢复顺序：首先尝试 `/reload mcp`（成本低，不会导致聊天进程中断）——在当前版本中它可以清除计数器；只有在重载后实时调用仍然短路时，才升级为完整重启 Gateway 进程。不要一上来就说“你必须重启”。

8. **在 `access_token` 过期且熔断器已触发的情况下进行刷新会形成死锁。** 自动刷新逻辑运行在 MCP 调用路径内部，而熔断器一旦触发就会短路该路径。仅在磁盘上手动刷新令牌本身并不能解决问题——手动刷新令牌必须配合完整重启，而不是 `/reload mcp`。

9. **手动刷新时出现 `invalid_grant` 意味着刷新令牌已失效——唯一的解决办法是重新授权，不要陷入重试循环。** 当 `access_token` 过期时间过长时，`refresh_token` 在服务端也可能已被吊销或过期。此时发送 `grant_type=refresh_token` 的 POST 请求会返回 HTTP 400 `{"error":"invalid_grant",...}`（具体措辞可能有所不同，如“Grant not found”、“Token expired”、“refresh token is invalid”）。Gateway 侧无法自行恢复。请交由用户处理，并提供两个选项：(a) 重新执行完整的手动 OAuth 流程（第 3–10 步），或 (b) 如果提供商支持静态个人 API 密钥，则改用 API 密钥——无需刷新/过期轮换周期，对无人值守的远程 Gateway 更加稳定可靠。尽早检测：在针对 OAuth MCP 执行任何创建或更新操作之前，先对比 `expires_at` 与 `time.time()`；如果已经过期，先尝试刷新并立即暴露 `invalid_grant` 错误，而不要等到任务执行到一半才失败。

10. **刷新成功但新令牌仍被拒绝，说明服务端吊销了会话（SESSION）；只有重新走一次 `authorization_code` 流程才能修复。** 这与第 9 条陷阱不同。磁盘上保存的令牌文件可能看起来完全正常（`expires_at` 远未到期，且存在 `refresh_token`），但实际发送 `initialize` POST 请求却返回 `401 invalid_token`，并附带类似 `{"error":{"code":-32002,"message":"Session expired. Please re-authenticate."}}` 的 JSON-RPC 响应体。`grant_type=refresh_token` 的 POST 请求可能会**成功**（返回 HTTP 200 和新的 `access_token`）——但这个全新的令牌同样会收到 `-32002`。这是因为提供商在服务端吊销了底层的 MCP *会话*；OAuth 刷新链路只能重新签发凭据，无法重建已被吊销的会话。当 OAuth MCP 报告“not connected”时的决策规则：(1) 使用已保存的 `access_token` 手动发送 `initialize` POST 请求进行冒烟测试；(2) 如果返回 `401 invalid_token`，尝试刷新令牌并对新令牌再次进行冒烟测试；(3a) 新令牌可用 → 写入磁盘并重启以清除熔断器；(3b) 新令牌仍然收到 `-32002` / “Session expired” → 停止排查，这属于会话被吊销，将授权 URL 交给用户进行完整重新授权。`scripts/diagnose-oauth-mcp.py` 会自动执行第 1–2 步并打印你当前所处的分支。对于会话频繁被吊销的无人值守 Gateway，建议优先使用静态个人 API 密钥。有关每周吊销会话的提供商示例，请参阅 `references/stripe-mcp-oauth-revocation.md`。

11. **客户端信息文件并非可选项。** Hermes 需要 `<server>.client.json` 来获取用于刷新授权的 `client_id`。如果跳过此文件，首次刷新就会失败，用户不得不重新授权——同时写入这两个文件正是本技能的核心所在。

12. **切勿手动拼写提供给用户打开的重定向 URL。** 请务必使用 `urllib.parse.urlencode()` 以编程方式生成授权 URL。作用域中的空格以及 `state` 中的特殊字符会导致字符串拼接的 URL 失效。

13. **安全提示：暂存文件中包含 `code_verifier`。** 成功完成令牌交换后，请立即删除 `~/.hermes/cache/scratch/.mcp-oauth-work/<server>.json`。一旦身份证明密钥已被使用，就没有理由再保留它。

14. **写入令牌端点实际返回的内容。** 授权服务器（AS）授予的作用域可能比请求的更窄（或更宽）。写入 `<server>.json` 的 `scope` 应来自令牌交换响应，而不是你在第 5 步中请求的值。当 `scopes_supported: []` 时，你发送的显式作用域列表在两方面都具有决定性：某些服务器会精确授予你列出的作用域（如需最小权限请传入窄作用域，若用户需要全部权限则需枚举完整集合），而有些服务器在注册时不会回显已授予的作用域——唯有令牌交换响应才是权威结果。

15. **OAuth 令牌通常可直接作为 Bearer 令牌用于提供商的公共 REST API。** 只要授予了相应的资源作用域，`<server>.json` 中的 `access_token` 往往并非“仅限 MCP 使用”——将其作为 `Authorization: Bearer <token>` 请求提供商文档中的 REST API 同样能够成功。这是 OAuth 2.0 规范的标准行为，而非某家提供商的特殊癖好。当 MCP 服务器为只读模式而你需要执行写入操作时，在建议用户单独提供 API 密钥之前，请先检查该 OAuth 令牌是否能直接调用提供商的 REST API。

16. **密钥脱敏可能会在工具输出中遮蔽令牌。** 如果启用了密钥脱敏，令牌和较长的不透明字符串在工具返回结果中会显示为 `***`，因此你不能依赖 `print(response)` 在多轮对话之间保留 `access_token`。再加上 `authorization_code` 授权中的 `code` 只能单次使用：如果你仅打印令牌交换响应，既会丢失令牌，又会消耗掉 `code`，从而被迫使用新的授权 URL 重新开始。**务必在执行令牌交换的同一个代码块中，直接将 `access_token` 写入最终的目标文件。** 如果调试时必须打印信息，请只打印 `len(access_token)`、`token_type`、`scope` 和 `expires_in`——切勿打印密钥本身。

17. **GitHub MCP（`api.githubcopilot.com/mcp/`）使用的是预注册的机密（confidential）OAuth App，而非 DCR + 公开客户端 PKCE。** 其客户端信息自带真实的 `client_secret` 以及 `token_endpoint_auth_method: client_secret_post`。向 `https://github.com/login/oauth/access_token` 发送令牌交换 POST 请求时，除了 `client_id`、`code`、`code_verifier` 和 `redirect_uri` 之外，还必须以表单字段形式包含 `client_secret`（PKCE 仍会在密钥之外一并校验）。其重定向 URI 在 OAuth App 配置中是**固定不变**的——你无法更改它，因此手动监听端口的技巧并不适用；只需让用户放任浏览器在该端口连接失败，然后将地址栏中的 URL 复制粘贴回来即可。

## 注意事项（禁止操作）

- **不要使用 `mcp-remote` 作为备选方案。** 它会启动一个 npx 子进程，其 OAuth 回调服务器同样运行在远程容器的 localhost 上——面临完全相同的问题。`mcp-remote` 仅在 MCP 客户端完全不支持远程 HTTP 时才有用（而 Hermes 原生支持）。
- **如果用户明确要求使用 OAuth，不要强推“把你的 API 令牌贴给我，我来加请求头”。** 仅在向用户解释清楚原生 OAuth 流程为何在远程部署中失败之后，再提供静态令牌这一快捷选项。尊重用户愿意多花些步骤以换取无需手动轮换、作用域受限访问权限的选择。
- **在未阅读源码前，不要断言 Hermes 不支持某项功能。** 在对系统能力下结论之前，请先使用 `search_files` 检索源码树。

## 快速参考文件

- `scripts/diagnose-oauth-mcp.py` —— 可重复运行、默认只读的诊断脚本。给定服务器名称后，它会对已保存的 `access_token` 进行冒烟测试、尝试刷新令牌、对新令牌再次进行冒烟测试，并准确打印出你当前所处的恢复分支（`TOKEN_OK` = 熔断器/重启，`REFRESH_FIXED` = 持久化并重启，`SESSION_REVOKED` = 完整重新授权，`REFRESH_DEAD` = 完整重新授权/API 密钥）。传入 `--write` 参数可原子化地将可用的刷新后令牌写入磁盘。该脚本绝不会打印任何密钥值。**当 OAuth MCP 服务器报告“not connected”时，请首先运行此脚本**——它封装了第 7/9/10 条陷阱的完整决策树。
- `references/stripe-mcp-oauth-revocation.md` —— 一个实战示例（Stripe），展示了周期性吊销 OAuth 会话的提供商案例，以及一劳永逸的解决方案：改用静态受限 API 密钥。

## 相关文档

- `native-mcp` —— 在 Hermes 中配置 MCP 的通用指南。权威的配置参考位于此处。
- `mcporter` —— 外部 CLI 桥接工具，用于在 Hermes 配置之外执行临时性的 MCP 调用。
