---
title: "Webapp 身份验证"
description: "为 Hermes Gateway Webapp 与远程 Desktop 连接配置远程登录 —— 支持 Nous Portal OAuth、用户名/密码、部署会话令牌以及自托管 OIDC"
---

# Webapp 身份验证

当 Hermes Gateway 在回环地址（`127.0.0.1`、`::1` 或 `localhost`）上提供 [Webapp](../desktop.md#use-the-desktop-workspace-from-a-browser) 服务且未设置 `webapp.public_url` 时，`hermes webapp` 会通过一个私密的一次性链接将其打开 —— 无需登录门禁。

一旦你让 Webapp 可从回环地址之外访问 —— 例如将 `webapp.host` 设为 `0.0.0.0`、`::` 或局域网/Tailscale IP，或者为反向代理或隧道设置了 `webapp.public_url` —— Gateway 就会启用其**登录门禁**。每一个浏览器请求和 WebSocket 连接都必须通过已配置的登录提供方完成身份验证，否则 Gateway 将拒绝启动 Webapp 监听器。

系统开箱内置了四种登录提供方：

- **[Nous Research (OAuth)](#nous-research)** —— 推荐用于面向公网的主机、隧道以及远程 Hermes Desktop 连接。每次登录都会通过你的 Nous 账号进行验证。
- **[用户名和密码](#username-password)** —— 适用于受信任局域网或 VPN 的最快方案（无需外部身份提供方）。**不适合直接暴露在公网上。**
- **[自托管 OIDC](#self-hosted-oidc)** —— 接入你自己的 OpenID Connect 身份提供方（Keycloak、Authentik、Zitadel、Authelia、Auth0、Okta、Google 等）。前置符合规范的 OIDC 服务器时，适用于公网暴露场景。
- **[部署会话令牌](#deployment-session-token)** —— 适用于基于密钥管理、仅使用令牌的部署场景（如 Nix/agenix、无头远程 Desktop 连接），使用 `HERMES_DASHBOARD_SESSION_TOKEN`。

## 快速开始

### 搭配 Nous Portal 的局域网 / Tailscale（`0.0.0.0`）

```bash
hermes auth add nous            # if not already logged into Nous Portal
hermes webapp register --lan
hermes webapp --host 0.0.0.0
```

如果不带目标参数直接运行 `hermes webapp register`，它也会按以下优先级自动检测回调 URL：首先是 `webapp.public_url`，其次是指定的 `webapp.host`，最后是本机的局域网 IPv4 地址和 `webapp.port`（默认 `9120`）。

:::caution[在其他主机上使用明文 HTTP 会失去哪些功能]
浏览器会在除 `localhost` / `127.0.0.1` 以外的明文 `http://` 源站上禁用安全上下文（secure-context）API：通过 `http://<lan-ip>:9120` 访问时，Agent Screen 查看器、麦克风（听写、实时语音、远程唤醒词）、剪贴板读取（终端粘贴、粘贴图片）以及系统通知均无法使用。要保留全部功能，请通过反向代理或隧道（`webapp.public_url`）以 HTTPS 方式提供 Webapp 服务，或通过 SSH 隧道访问 `127.0.0.1`。
:::

### 搭配 Nous Portal 置于 HTTPS 反向代理或隧道之后

适用于 Cloudflare Tunnel、Caddy、nginx、Traefik 或 Tailscale Serve：

```bash
hermes webapp register --public-url https://hermes.example.com
hermes webapp --host 0.0.0.0    # or omit --host (keeps 127.0.0.1) if the proxy runs on the same machine
```

如果反向代理或隧道是从**另一个容器或主机**（而非回环地址）连接的，还需在 `~/.hermes/config.yaml` 中列出其 IP 或专用代理子网，以便信任 `X-Forwarded-Proto: https` 和 `X-Forwarded-For` 请求头：

```yaml
dashboard:
  trusted_proxies:
    - "172.20.0.5" # exact proxy IP, or a bounded CIDR such as "172.20.0.0/24"
```

详情请参阅[公网 URL 与受信任代理](#public-url-and-trusted-proxies)以及 [Docker → 置于隧道或反向代理之后](../docker.md#webapp-behind-a-proxy)。

### 搭配用户名和密码的受信任局域网 / VPN

```bash
hermes webapp password --username admin
hermes webapp --host 0.0.0.0
```

请仅在受信任的局域网内或 Tailscale 等 VPN 之后使用用户名/密码方式 —— 切勿将仅靠密码保护的 Webapp 直接暴露在公网上。

### 自托管 OIDC（Keycloak、Authentik、Okta 等）

1. 在你的身份提供方中注册一个 **public PKCE (S256)** OIDC 客户端，并将重定向 URI 设为 `https://hermes.example.com/auth/callback`（本地测试可设为 `http://localhost:9120/auth/callback`）。
2. 在 `~/.hermes/config.yaml` 中配置 issuer、client ID 和 Webapp 公网 URL：

```yaml
webapp:
  enabled: true
  host: 0.0.0.0
  port: 9120
  public_url: "https://hermes.example.com"

dashboard:
  oauth:
    provider: self-hosted
    self_hosted:
      issuer: "https://auth.example.com/application/o/hermes/"
      client_id: "hermes-webapp"
```

3. 重启 Gateway 并打开 Webapp：

```bash
hermes webapp --host 0.0.0.0
```

完整示例请参阅下方的 [Keycloak 实战示例](#worked-example-keycloak)。

## 每个 Hermes 实例仅归属单一所有者 [#one-owner-per-hermes]

Hermes 是面向单一所有者的个人智能体。登录仅决定浏览器或远程应用是否可以打开 Webapp，它绝不会创建第二个身份。**所有登录者都以你的身份进行操作**：他们会看到并恢复相同的对话、共享同一份记忆、使用相同的工具驱动同一个智能体，并获得此机器上的同一个终端。单个配置文件（profile）内部不存在按用户隔离的对话列表、记忆或权限机制，未来也没有此类计划。

如果要让多人使用 Hermes，请为每个人分别提供独立的：

- **[智能体（Agent）](../profiles.md)** —— 适用于在同一台主机上彼此信任的用户：通过 `hermes profile create <name>` 可为每个人分配独立的配置、对话、记忆和技能。复用在默认 Gateway 上的多个智能体会共享同一个 Webapp 与登录验证，且任何已登录用户都可以在它们之间切换。若要为某个智能体单独分配 Webapp 端口和登录验证，请将其标记为 `gateway.standalone: true` 以运行独立 Gateway，并单独配置其 `webapp:` 和登录设置。即便如此，智能体之间也只是逻辑隔离而非沙箱隔离：同一操作系统用户下的不同智能体仍可通过终端和文件工具互相读取文件。
- **独立实例（Instance）** —— 当用户之间绝不能互相访问数据时使用：通过独立的操作系统用户、容器、虚拟机或物理机运行各自的 Hermes 与独立登录配置。这正是 [SECURITY.md](https://github.com/NousResearch/hermes-agent/blob/main/SECURITY.md) §2.2 中规定的用于隔离不同用户数据的安全边界。

各登录提供方可允许接入的账号数量如下：

| 提供方 | 允许接入的账号 |
| --- | --- |
| 用户名/密码（`basic`） | 仅一个：所配置的用户名 |
| Nous Portal（`nous`） | 仅一个：注册此 Webapp 的 Nous 账号 |
| 部署会话令牌（`session-token`） | 仅一个预置令牌 |
| 自托管 OIDC（`self-hosted`） | **你的 IdP 允许进入该应用的每一个账号**；Hermes 无法判断具体人数 |
| 第三方提供方插件 | 未知，除非该插件设置了 `single_account = True` |

当登录门禁使用了可能允许多个账号的提供方时，Gateway 会在启动时记录一次警告，`hermes doctor` 会在 **Dashboard Sign-in** 下显示该警告，而 Desktop 的 **Web Access** 面板也会在提供 Webapp 服务期间显示该提示。即使你已在 IdP 应用中限制为仅限单一账号，该警告仍会保留，因为 Hermes 无法感知 IdP 侧的这项限制。请在 IdP 中将应用访问权限限制为你本人，或为每个人分配独立的配置文件或实例。

## 何时启用登录门禁

| 配置 | 登录门禁 | 打开方式 |
| --- | --- | --- |
| `webapp.host: 127.0.0.1` / `::1` / `localhost` 且未设置 `webapp.public_url` | **关闭（OFF）** | 运行 `hermes webapp` 打开私密的一次性链接 |
| `webapp.host: 0.0.0.0`、`::` 或局域网/Tailscale IP | **开启（ON）** | 打开 Webapp URL 并使用已配置的提供方登录 |
| 将 `webapp.public_url` 设为非回环源站（即使 `webapp.host: 127.0.0.1`） | **开启（ON）** | 通过你的代理或隧道打开 `webapp.public_url` 并登录 |

Hermes **不存在 `--insecure` 或免认证的公网监听模式**。任何非回环地址绑定或非回环的 `webapp.public_url` 都必须至少配置一个登录提供方。如果你希望从另一台机器免认证访问，请保持 `webapp.host: 127.0.0.1` 且不设置 `webapp.public_url`，并通过 SSH 隧道连接。

### 失效关闭（Fail-closed）语义

如果需要启用登录门禁，但**未**配置任何 `DashboardAuthProvider`，Hermes 会执行**失效关闭（fail closed）** —— 绝不会提供未经过身份验证的远程 Webapp 服务：

- 当 Gateway 的 Webapp 监听器被拒绝启动时，Gateway 本身仍会继续运行，并在回环地址上为本地原生客户端（CLI、TUI、本地 Desktop）提供服务，同时保持 Webapp 关闭。请运行 `hermes webapp --status` 查看具体原因并修复配置，然后重启 Gateway（`hermes gateway restart`）。
- Gateway 会从**其自身**的环境变量、`~/.hermes/.env`、`~/.hermes/config.yaml` 以及 `<gateway_home>/webapp/sign-in-registration.json` 中读取登录提供方设置。仅提供给独立进程的凭据不会传递给 Gateway。
- 当登录验证拒绝导致受门禁保护的监听器完全无法启动时，Hermes 会在 stderr 输出具体原因，并以以下退出码退出：
  - **`78` (`EX_CONFIG`)**：当拒绝由配置问题导致（例如缺少提供方设置）时返回。生成的 systemd 单元（`RestartPreventExitStatus=78`）和 launchd 服务将停止自动重启，直到你修复配置并运行 `hermes gateway start`。
  - **`1`**：当重启后有可能成功注册提供方时返回（例如某个可注册提供方的非内置插件加载失败，或插件加载尚未完成）。生成的服务单元会自动重试。
## Nous Research [#nous-research]

内置的 `plugins/dashboard_auth/nous` 插件会**始终保持安装**并自动加载。由于每次登录都会通过 Nous Portal 进行验证并与你的 Nous 账户绑定，**在通过公网或隧道暴露 Webapp 时，推荐使用 Nous 提供程序。**

### 注册 Webapp（`hermes webapp register`）

在运行 Gateway 的主机上执行 `hermes webapp register`（请先确保已通过 `hermes auth add nous` 或 `hermes setup --portal` 登录 Nous Portal）。该命令会在 Nous Portal 中创建或更新 Webapp 专属的 OAuth 客户端，并将注册信息保存在 `<gateway_home>/webapp/sign-in-registration.json` 中——它绝不会修改 `.env` 中的 `HERMES_DASHBOARD_OAUTH_CLIENT_ID`。

| 参数                 | 说明                                                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `--lan`              | 为局域网（LAN）/ Tailscale 访问注册（`http://<ip>:<port>/auth/callback`）。设置 `webapp.enabled: true` 与 `webapp.host: 0.0.0.0`（若已有指定 IP 则保留），并清除 `webapp.public_url`。 |
| `--public-url URL`   | 为反向代理或隧道注册 `<public_url>/auth/callback`。设置 `webapp.enabled: true` 与 `webapp.public_url`。                                  |
| `--redirect-uri URI` | 注册显式的 `http(s)://.../auth/callback` 回调 URL。对于非回环（non-loopback）的 `https://` 回调，也会同时设置 `webapp.public_url`。        |
| `--name NAME`        | 可选的 Nous Portal 人类可读名称标签。                                                                                                     |
| `--portal-url URL`   | 可选的 Nous Portal 基础 URL 覆盖项。                                                                                                      |
| _(无目标参数)_       | 优先从 `webapp.public_url` 自动检测回调地址，其次使用指定的 `webapp.host`，否则使用本机的局域网 IPv4 地址 + `webapp.port`。              |

示例：

```bash
# Register for LAN / Tailscale access
hermes webapp register --lan
hermes webapp --host 0.0.0.0

# Register behind an HTTPS reverse proxy or Cloudflare Tunnel
hermes webapp register --public-url https://hermes.example.com
hermes webapp --host 0.0.0.0

# Auto-detect from existing webapp.public_url / webapp.host / LAN IP
hermes webapp register
```

原生 Hermes Desktop 中的 **Settings → Web Access** 也会写入同一个 `<gateway_home>/webapp/sign-in-registration.json` 文件，因此通过 CLI 与 Desktop 创建的注册信息会保持同步。

### 在 Nous Portal 中管理注册信息

在浏览器中打开 Nous Portal 的 [`/local-dashboards`](https://portal.nousresearch.com/local-dashboards)，即可查看、重命名或吊销已注册的 Webapp OAuth 客户端。对于托管或容器化部署，你也可以在该页面手动创建客户端 ID（`agent:{instance_id}`）。

### 配置与环境变量接口（托管 / 容器部署）

对于托管、容器、Fly、Docker 或 Nix 等采用声明式注入凭据而非运行 `hermes webapp register` 的部署方式，`nous` 插件还会读取 `config.yaml` 中的 `dashboard.oauth` 以及环境变量 `HERMES_DASHBOARD_OAUTH_CLIENT_ID`（环境变量非空时优先；空值视为未设置）：

```yaml
dashboard:
  oauth:
    client_id: "agent:01HXYZ..." # optional when registered via `hermes webapp register`
    portal_url: "" # blank -> default production Portal
    token_leeway: 60 # optional; seconds of JWT clock-skew tolerance
```

| 环境变量                           | 覆盖项                       | 格式                                              |
| ---------------------------------- | ---------------------------- | ------------------------------------------------- |
| `HERMES_DASHBOARD_OAUTH_CLIENT_ID` | `dashboard.oauth.client_id`  | `agent:{instance_id}`                             |
| `HERMES_DASHBOARD_PORTAL_URL`      | `dashboard.oauth.portal_url` | Portal 基础 URL（可选；默认使用生产环境 Portal）  |

`dashboard.oauth.token_leeway`（仅支持在 `config.yaml` 中配置）用于设置在 JWT 验证期间应用于 Portal 访问令牌 `exp`/`nbf`/`iat` 声明的时钟偏差容忍秒数（根据 RFC 7519 §4.1.4–4.1.6，默认值为 `60`；设为 `0` 表示执行严格校验；无效值将失效关闭并回退为 `0`）。

## 用户名与密码 [#username-password]

对于没有外部身份提供程序（IdP）的自托管家庭实验室或 VPN 环境，内置的 `plugins/dashboard_auth/basic` 插件注册了一个名为 `basic` 的 `DashboardAuthProvider`，支持通过**用户名和密码**进行身份验证。

会话是由服务器自身签发的 HMAC 签名令牌（无需数据库，也无需外部 IdP）。密码哈希采用标准库 `scrypt`。签名密钥与所配置的用户名和密码绑定，因此更改其中任何一项都会立即使所有现有会话失效。注销登录会通过 Hermes 主目录下的 `dashboard_auth/basic-revoked-sessions.json` 吊销该会话（及其续期令牌）。

:::warning[仅限受信任网络使用 — 请勿暴露于公网]
用户名/密码认证仅保护单一共享凭据，不具备外部身份提供程序、MFA 或多用户独立账号。请仅在**受信任的局域网（LAN）**或 **VPN**（如 Tailscale）后使用。对于任何面向公网的 Webapp，请改用 [Nous Research](#nous-research) 或 [自托管 OIDC](#self-hosted-oidc)。
:::

### 设置密码（`hermes webapp password`）

```bash
# Interactive prompt (asks twice, never echoes the password)
hermes webapp password --username admin

# Non-interactive (scripts, containers, secret mounts)
hermes webapp password --username admin --password-stdin < /run/secrets/webapp_password
```

`hermes webapp password` 会在 `config.yaml` 的 `dashboard.basic_auth` 下写入 `username`、scrypt `password_hash`（绝不保存明文）以及签名 `secret`（若尚不存在），并在 `plugins.disabled` 列出了内置 `basic` 插件时重新启用它。完成后请重启 Gateway（`hermes gateway restart`）——Gateway 会在启动时读取凭据，使用新密码启动将使此前的所有登录会话全部失效。

- `--username USERNAME` — 用于登录的用户名（默认为已配置的用户名，若未配置则为 `admin`）。不允许包含空格。
- `--password-stdin` — 从标准输入（stdin）的第一行读取密码（必须来自管道或文件，不能是终端；UTF-8 编码，最大 1024 字节，且不能为空）。
- 添加 `-p <profile>` 可配置独立 Agent 专属的 Gateway；复用默认 Gateway 的 Agent 则使用默认主目录的登录凭据（`hermes -p default webapp password`）。

有关退出码和 `.env` 覆盖行为，请参阅 [CLI 参考 → `hermes webapp password`](../../reference/cli-commands.md#hermes-webapp-password)。

### 配置与环境变量覆盖

与其他提供程序一样，`basic` 会读取 `config.yaml`（规范配置），并由非空环境变量优先覆盖。仅当设置了 `username` 且同时设置了 `password_hash`（推荐）或 `password` 之一时，该提供程序才会激活。

```yaml
dashboard:
  basic_auth:
    username: admin
    # Preferred — no plaintext at rest. Prefer `hermes webapp password`, or compute with:
    #   python -c "from plugins.dashboard_auth.basic import hash_password; print(hash_password('PW'))"
    password_hash: "scrypt$16384$8$1$...$..."
    # Or plaintext (hashed in-memory at load; less safe at rest):
    # password: "s3cret"
    secret: "<32+ random bytes, base64 or hex>" # token-signing key
    session_ttl_seconds: 43200 # optional; access-token lifetime (default 12h)
```

| 环境变量                                    | 覆盖项                                     | 说明                                                                               |
| ------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------- |
| `HERMES_DASHBOARD_BASIC_AUTH_USERNAME`      | `dashboard.basic_auth.username`            | 激活所需必填项                                                                     |
| `HERMES_DASHBOARD_BASIC_AUTH_PASSWORD_HASH` | `dashboard.basic_auth.password_hash`       | 推荐方式（静态存储无明文）                                                         |
| `HERMES_DASHBOARD_BASIC_AUTH_PASSWORD`      | `dashboard.basic_auth.password`            | 明文密码；**优先级高于配置中的 `password_hash`**，便于通过环境变量轮换密码         |
| `HERMES_DASHBOARD_BASIC_AUTH_SECRET`        | `dashboard.basic_auth.secret`              | 令牌签名密钥（32 字节以上随机值）                                                  |
| `HERMES_DASHBOARD_BASIC_AUTH_TTL_SECONDS`   | `dashboard.basic_auth.session_ttl_seconds` | 访问令牌生命周期（秒）                                                             |

:::caution[显式设置 `secret` 以保持会话稳定]
当 `secret` 为空时，系统会为每个进程生成随机密钥，因此**每次重启都会导致所有会话退出登录**。`hermes webapp password` 会自动生成并保存持久化的 `secret`；如果在 Docker 或 systemd 中通过环境变量进行配置，请将 `HERMES_DASHBOARD_BASIC_AUTH_SECRET` 设为真正的随机值（例如通过 `openssl rand -base64 32` 生成）——切勿使用未展开的字面 Shell 字符串。
:::

`/auth/password-login` 端点按客户端 IP 进行速率限制（默认每分钟 10 次尝试，超出返回 HTTP `429`），并且无论是未知用户还是密码错误，均统一返回通用的 `401 Invalid credentials`，以防止用户名枚举攻击。

### 编写自定义密码提供程序

任何插件都可以注册自定义密码提供程序（例如用于 LDAP 绑定、凭据数据库等）：只需在 `DashboardAuthProvider` 子类上设置 `supports_password = True`，并实现 `complete_password_login(*, username, password) -> Session`（拒绝登录时抛出 `InvalidCredentialsError`，后端存储不可达时抛出 `ProviderError`）。OAuth 的 `start_login` / `complete_login` 方法可以直接抛出 `NotImplementedError`。登录表单、Cookie、令牌刷新及审计日志均由框架统一处理。

## 部署会话令牌 [#deployment-session-token]

内置的 `plugins/dashboard_auth/session_token` 插件使 `HERMES_DASHBOARD_SESSION_TOKEN` 成为受控模式（gated-mode）下的一等凭据，适用于基于密钥管理、仅使用令牌的部署场景（例如通过 Nix/agenix 注入 `HERMES_DASHBOARD_SESSION_TOKEN=file:<path>`，以及在 Hermes Desktop 远程连接中配置 **Session token** 认证）。

当配置了 `HERMES_DASHBOARD_SESSION_TOKEN` 时，该提供程序会自动注册，并在 REST（通过 `X-Hermes-Session-Token` 或 `Authorization: Bearer` 请求头传递，若同时发送则优先使用 Bearer；仅此提供程序接受 `X-Hermes-Session-Token`）和 WebSockets（`/api/ws?token=`）接口上对提交的凭据执行常量时间比对。该模式**没有浏览器登录流程**：`/login` 页面会显示一段说明令牌通道的提示而非登录按钮，且该提供程序会被排除在自动 SSO 重定向之外。

:::warning[请像保护密码一样保护该令牌]
任何持有该已配置令牌的人都将获得完整访问权限。请通过密钥管理器注入该令牌（切勿直接放在 Nix store 路径中），并通过重新部署密钥来进行轮换。该令牌背后没有独立的用户身份——对于浏览器访问或面向公网的主机，请优先选用 [Nous Research](#nous-research) 或 [自托管 OIDC](#self-hosted-oidc)。
:::

若要在保留该环境变量仅限内部使用的同时禁用会话令牌提供程序（例如改用 OAuth 或基础认证来保护访问入口）：

```yaml
dashboard:
  session_token_auth:
    enabled: false
```

验证由令牌保护的 Webapp：

```bash
curl -s http://<host>:9120/api/status | jq '.auth_required, .auth_providers'
# true
# ["session-token"]

curl -s -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer $TOKEN" http://<host>:9120/api/auth/me
# 200
```
## 自托管 OIDC [#self-hosted-oidc]

内置的 `plugins/dashboard_auth/self_hosted` 插件可让 Webapp 对接任何符合规范的 OpenID Connect 身份提供商（IdP）进行身份验证，无需针对特定 IdP 编写代码，也不涉及 Nous Portal：

> **Authentik · Keycloak · Zitadel · Authelia · Auth0 · Okta · Google · …**

与 Nous 提供商一样，它仅在完成配置后才会自动加载并注册。

### 配置

配置一个 **issuer** 和一个 **client_id**。插件会从 `{issuer}/.well-known/openid-configuration` 自动发现 `authorization_endpoint`、`token_endpoint` 和 `jwks_uri`。同时支持**公开 PKCE 客户端**（无密钥）和**机密客户端**（在 PKCE 之上叠加 `client_secret`）。

**`config.yaml`**（标准配置）：

```yaml
dashboard:
  oauth:
    provider: self-hosted
    self_hosted:
      issuer: "https://auth.example.com/application/o/hermes/" # required
      client_id: "hermes-webapp" # required
      scopes: "openid profile email" # optional (default)
      # client_secret: ""                                        # optional; prefer HERMES_DASHBOARD_OIDC_CLIENT_SECRET in .env
      id_token_leeway: 60 # optional; seconds of clock-skew tolerance
```

**环境变量覆盖**（非空环境变量优先级高于 `config.yaml`）：

| 环境变量                              | 覆盖项                                      | 说明                                                                                                                               |
| ------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `HERMES_DASHBOARD_OIDC_ISSUER`        | `dashboard.oauth.self_hosted.issuer`        | OIDC 签发方（issuer）URL（必填）                                                                                                   |
| `HERMES_DASHBOARD_OIDC_CLIENT_ID`     | `dashboard.oauth.self_hosted.client_id`     | OIDC 客户端 ID（必填）                                                                                                             |
| `HERMES_DASHBOARD_OIDC_CLIENT_SECRET` | `dashboard.oauth.self_hosted.client_secret` | 机密客户端的可选密钥（始终在 PKCE 之上叠加使用；建议存放在 `.env` 或密钥存储中，而非 `config.yaml`）                               |
| `HERMES_DASHBOARD_OIDC_SCOPES`        | `dashboard.oauth.self_hosted.scopes`        | 默认值：`openid profile email`                                                                                                     |

在你的 IdP 中注册一个授权码模式 + PKCE（`S256`）客户端，并将 `<webapp.public_url>/auth/callback`（或 `http://<host>:<port>/auth/callback`）添加为允许的重定向 URI。如果是公开客户端，请将 `client_secret` 留空；若已设置，且 IdP 仅声明支持 `client_secret_post`，Hermes 将使用 `client_secret_post` 在令牌端点进行身份验证，否则使用 HTTP Basic（RFC 6749 §2.3.1），同时仍会发送 PKCE 参数。

### 声明（Claims）验证

你的 IdP 允许访问此应用的每个账号都会作为机器所有者（参见[每个 Hermes 仅限一名所有者](#one-owner-per-hermes)）。请在 IdP 中将该应用的访问权限限制为你自己的账号（例如 Okta 应用分配、Microsoft Entra 的“需要分配”设置或单用户 Google Workspace 分配）。只要配置了 `self-hosted`，Hermes 就会在启动时及运行 `hermes doctor` 时发出警告，因为它无法检查你 IdP 中的分配规则。

插件会依据自动发现的 `jwks_uri` 验证 OIDC **ID token**（`RS256` / `ES256`），并将 `iss` 和 `aud` 固定匹配为你配置的 `issuer` 和 `client_id`。时间声明（`exp`/`nbf`/`iat`）允许 `id_token_leeway` 秒的时钟偏差（默认为 `60`；设为 `0` 表示严格验证；无效值将安全回退为 `0`）。声明与会话字段的映射关系如下：

| 会话字段       | OIDC 声明                                            |
| -------------- | ---------------------------------------------------- |
| `user_id`      | `sub`（必填）                                        |
| `email`        | `email`                                              |
| `display_name` | `name` → `preferred_username` → `nickname` → `email` |
| `org_id`       | `org_id` / `organization`，否则为拼接后的 `groups`   |

访问令牌（access token）将被视为不透明令牌。端点 URL 必须使用 HTTPS（本地开发用的 IdP 允许使用回环地址 `http://`），且发现文档中的 `issuer` 必须与你配置的 issuer 匹配（允许末尾斜杠差异）。若 IdP 签发了刷新令牌（refresh token），系统会通过 `refresh_token` 进行静默重新认证；退出登录时，如果发现文档中声明了 RFC 7009 的 `revocation_endpoint`，则会调用该端点。

### 实战示例：Keycloak

[Keycloak](https://www.keycloak.org/) 可作为单个开发容器运行，并支持标准 OIDC 发现，非常适合在端口 `9120` 上与 `hermes webapp` 快速进行端到端测试。

**1. 使用预配置的 realm 启动 Keycloak。** 保存 `realm-hermes.json`：

```json
{
  "realm": "hermes",
  "enabled": true,
  "clients": [
    {
      "clientId": "hermes-webapp",
      "name": "Hermes Agent Webapp",
      "enabled": true,
      "publicClient": true,
      "standardFlowEnabled": true,
      "protocol": "openid-connect",
      "redirectUris": ["http://localhost:9120/auth/callback"],
      "webOrigins": ["http://localhost:9120"],
      "attributes": { "pkce.code.challenge.method": "S256" }
    }
  ],
  "users": [
    {
      "username": "testuser",
      "enabled": true,
      "emailVerified": true,
      "email": "testuser@example.com",
      "firstName": "Test",
      "lastName": "User",
      "credentials": [{ "type": "password", "value": "testpassword", "temporary": false }]
    }
  ]
}
```

启动 Keycloak 26+ 并导入该 realm：

```bash
docker run --rm -p 8080:8080 \
  -e KC_BOOTSTRAP_ADMIN_USERNAME=admin \
  -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
  -v "$PWD/realm-hermes.json:/opt/keycloak/data/import/realm-hermes.json:ro" \
  quay.io/keycloak/keycloak:26.0 \
  start-dev --import-realm
```

此时可通过 `http://localhost:8080/realms/hermes/.well-known/openid-configuration` 访问 OIDC 发现文档。

**2. 配置 Webapp 并启动 Gateway。** 本地测试允许使用回环 `http://` 协议的 issuer（非回环 issuer 必须使用 HTTPS）：

```bash
hermes config set webapp.public_url http://localhost:9120
hermes config set dashboard.oauth.provider self-hosted
hermes config set dashboard.oauth.self_hosted.issuer http://localhost:8080/realms/hermes
hermes config set dashboard.oauth.self_hosted.client_id hermes-webapp
hermes webapp --host 0.0.0.0 --port 9120 --no-open
```

`webapp.public_url` 告诉 Webapp 其回调 URL 为 `http://localhost:9120/auth/callback`（与上方 Keycloak 客户端配置一致），而 `--host 0.0.0.0` 会重启 Gateway 并启用登录拦截（sign-in gate）。

**3. 登录。** 打开 `http://localhost:9120/`，点击 **Sign in with Self-Hosted OIDC**，在 Keycloak 页面使用 `testuser` / `testpassword` 完成认证，随后即会返回已认证的 Webapp。`GET /api/auth/me` 会返回已验证的会话信息（`provider: self-hosted`，`email: testuser@example.com`）。

> 如果你在其他来源地址（例如 `https://hermes.example.com`）上公开 Webapp，请更新 `webapp.public_url`，并在 Keycloak 的 **Valid redirect URIs** 中添加 `https://hermes.example.com/auth/callback`。

## 公开 URL 与受信任代理 [#public-url-and-trusted-proxies]

:::important[请使用 `webapp.public_url` —— 而非 `HERMES_DASHBOARD_PUBLIC_URL`]
Gateway Webapp 读取的是 `config.yaml` 中的 **`webapp.public_url`**，它**绝不会**读取 `dashboard.public_url` 或 `HERMES_DASHBOARD_PUBLIC_URL`——这些旧版设置仅适用于已弃用的独立 `hermes dashboard` / `hermes serve` 进程。如果你将服务部署在反向代理或隧道之后，请设置 `webapp.public_url`（或运行 `hermes webapp register --public-url https://...` 由系统自动为你配置）。
:::

当设置了 `webapp.public_url` 时：

- **回调 URL：** OAuth 重定向会原样使用 `<webapp.public_url>/auth/callback`（忽略 `X-Forwarded-Prefix`，因此已包含在 `webapp.public_url` 中的路径前缀绝不会被重复拼接）。
- **Host / Origin 防护：** `webapp.public_url` 中的精确主机名（以及非默认端口）会被添加到 HTTP `Host` 和 WebSocket `Origin` 白名单中。系统绝不接受通配符或后缀匹配，从而确保防御 DNS 重绑定攻击。
- **非回环公开主机始终启用认证拦截：** 即使 `webapp.host` 保持在 `127.0.0.1`（供同一台机器上的反向代理使用），只要设置了非回环的 `webapp.public_url`，系统就会开启登录拦截，且在未配置任何认证提供商时拒绝启动。
- **规范主机名重定向：** 如果用户在别名主机名上发起 `/auth/login` 或 `/auth/native/authorize` 请求，Hermes 会将其重定向到 `webapp.public_url` 主机上的相同登录路径，以确保 Cookie 能够写入回调主机名下。
- **校验规则：** `webapp.public_url` 必须是有效的 `http://` 或 `https://` URL，且不能包含内嵌凭据、查询字符串或片段标识符；无效值会导致 Webapp 监听保持关闭状态。

### `dashboard.trusted_proxies`

Webapp 监听器会读取 `config.yaml` 中的 `dashboard.trusted_proxies`：

```yaml
webapp:
  enabled: true
  host: 0.0.0.0
  port: 9120
  public_url: "https://hermes.example.com"

dashboard:
  trusted_proxies:
    - "172.20.0.5" # exact proxy IP
    # Or a bounded CIDR for a dedicated proxy-only network:
    # - "172.20.0.0/24"
```

- **回环代理会自动受信任。** 如果 nginx、Caddy 或 Tailscale Serve 运行在同一台机器上并代理至 `http://127.0.0.1:9120`，你无需将 `127.0.0.1` 列入 `trusted_proxies`。
- **位于其他容器或主机上的代理**必须通过精确 IP 或专用代理网络的有界 CIDR 显式列出。Hermes 会拒绝 `*`、`0.0.0.0/0` 和 `::/0`。
- 只有受信任的对等方才能提供 `X-Forwarded-Proto`（用于控制会话 Cookie 和 PKCE Cookie 上的 `Secure` 标志）和 `X-Forwarded-For`（用于密码登录速率限制、原生应用登录次数上限以及认证审计日志中的 IP 记录）。如果没有配置受信任代理条目，该代理背后的所有客户端将共享代理的速率限制配额，且审计日志也只会记录代理的 IP。

### 示例：Tailscale Serve

Tailscale Serve 会在 `https://<machine>.<tailnet>.ts.net` 上终结仅限 tailnet 访问的 HTTPS 流量，并将其转发至本地回环地址 `127.0.0.1:9120`：

```bash
hermes webapp register --public-url https://<machine>.<tailnet>.ts.net
hermes webapp --host 127.0.0.1 --port 9120 --no-open
tailscale serve --bg http://127.0.0.1:9120
```

由于 `webapp.public_url` 是非回环的 HTTPS 来源，登录拦截会自动启用，同时 `webapp.host` 仍保持私密地监听在 `127.0.0.1` 上。

## OAuth 流程

Nous 提供商实现了 [Nous Portal OAuth contract v1](https://github.com/NousResearch/nous-account-service/blob/main/docs/agent-dashboard-oauth-contract.md) —— 即带有 PKCE（`S256`）的授权码模式：

1. 浏览器在没有会话 Cookie 的情况下请求 `/` → 登录拦截将请求重定向至 `/login`。
2. 登录页面渲染 **Continue with Nous Research** 按钮 → 指向 `/auth/login?provider=nous`。
3. 服务器将 PKCE 状态暂存在一个短生命周期 Cookie 中，并重定向至 `https://portal.nousresearch.com/oauth/authorize?...`。
4. 用户在 Nous Portal 完成认证后返回 `/auth/callback?code=...&state=...`。
5. 服务器在 `POST /api/oauth/token` 处用授权码换取令牌，依据 Portal 的 JWKS（`/.well-known/jwks.json`）验证 JWT 签名，并设置 `hermes_session_at` Cookie。
6. 浏览器被重定向回 `/`（或通过 `next=` 参数指定的原始深层链接路径）。

访问令牌的 TTL 为 15 分钟。当令牌过期（且未签发刷新令牌）时，Webapp 会检测到 `401` 响应并重定向至 `/login` 以重新认证。

## 设置的 Cookie

| 名称                  | 有效期                                             | 说明                                                                                                                                                       |
| --------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hermes_session_at`   | 令牌 TTL（Nous 为 15 分钟，基础认证默认为 12 小时） | `HttpOnly`、`SameSite=Lax`，使用 HTTPS 时启用 `Secure`                                                                                                     |
| `hermes_session_pkce` | 10 分钟                                            | `HttpOnly`；在登录往返过程中保存 PKCE 校验码和提供商提示信息。通过 HTTPS 访问时为 `SameSite=None; Secure`（在 Chromium 中跨站 IdP 重定向时保留该 Cookie 的必要设置）；在回环 HTTP 上为 `SameSite=Lax` |
| `hermes_session_rt`   | 刷新令牌 TTL                                       | `HttpOnly`、`SameSite=Lax`，使用 HTTPS 时启用 `Secure`；当提供商未签发刷新令牌时省略                                                                       |

所有 Cookie 均使用 `Path=/`。只要通过 HTTPS 访问 Webapp（包括来自回环代理或 `trusted_proxies` TLS 终结器的 `X-Forwarded-Proto: https`），就会启用 `Secure` 标志。

## 退出登录

- **单个浏览器：** 在 Webapp 界面中退出登录（`POST /auth/logout`），这会清除会话 Cookie 并重定向至 `/login`（在提供商支持时还会调用其撤销钩子）。
- **一次性注销所有浏览器：** 在主机上运行 `hermes webapp --sign-out`。该命令会关闭活跃的 Webapp 套接字（包括 Agent Screen 查看器），撤销一次性回环链接，并强制所有通过登录拦截登录的浏览器重新登录。独立完成登录的原生 Hermes 应用（桌面端 / 移动端）则会保持登录状态。
## 审计日志

每次登录启动、成功、失败、会话验证失败以及 `peer_control` 操作都会作为一条 JSON 行写入 `$HERMES_HOME/logs/dashboard-auth.log`。敏感字段（`access_token`、`refresh_token`、`code`、`code_verifier`、`state`、`Authorization` 请求头）会在写入前进行脱敏处理。

## 自定义提供商 [#custom-providers]

要接入自定义的 OAuth、OIDC 或密码身份提供商，请编写一个注册 `DashboardAuthProvider` 的 Hermes 插件：

```python
# ~/.hermes/plugins/dashboard-auth-myidp/__init__.py
from hermes_cli.dashboard_auth import DashboardAuthProvider, Session, LoginStart

class MyIdPProvider(DashboardAuthProvider):
    name = "myidp"
    display_name = "My Identity Provider"

    def start_login(self, *, redirect_uri): ...
    def complete_login(self, *, code, state, code_verifier, redirect_uri): ...
    def verify_session(self, *, access_token): ...
    def refresh_session(self, *, refresh_token): ...
    def revoke_session(self, *, refresh_token): ...

def register(ctx):
    ctx.register_dashboard_auth_provider(MyIdPProvider())
```

可以同时并排注册多个提供商；`/login` 会列出所有提供商供用户选择。

重要的提供商钩子（hook）与标志（flag）：

- **注销与刷新重放：** 当访问令牌（access token）的有效期可能长于刷新令牌（refresh token）时，请重写 `revoke_access_session(access_token=...)`（注销时也会传入访问令牌 Cookie）。当已使用的刷新令牌仍然保持有效时，将 `refresh_reuse_detection = False`，这样门禁的 30 秒刷新重放缓存绝不会返回已被注销操作吊销的轮换令牌。
- **原生应用 Bearer 隔离：** 在 Webapp 登录门禁之后，只有当该监听器上的任何浏览器登录都无法持有某个独立的 Bearer 令牌（`Authorization: Bearer` 或 WebSocket `?token=`）时，该令牌才会被接受，从而防止 Cookie 令牌绕过 `hermes webapp --sign-out`。符合条件的有三类：由该监听器的 `/auth/native/*` 流程签发的令牌、部署会话令牌（启用 `session-token` 时的 `HERMES_DASHBOARD_SESSION_TOKEN`），以及由 IdP 直接颁发给原生应用的令牌。对于最后一种情况，请重写 `issued_to_native_app(token=...) -> bool`（此后只有同一提供商的 `verify_session` 可以接受该令牌；`/auth/native/refresh` 会拒绝它；发生异常时默认失败关闭并返回 `False`）。内置的 Nous 提供商对于匹配其门户（Portal）URL 和 `client_id` 的 Portal 机器通行证（`hdk_` Desktop、`hmb_` 移动端，或源自 Hermes 安装登录的 `act` 声明）返回 `True`，而对浏览器（`acg_`）令牌返回 `False`。
- **单账户声明：** 仅当提供商本身绝不允许存在多个账户时，才设置 `single_account = True`。若未设置，Hermes 会在启动时、`hermes doctor` 中以及 Desktop 的 **Web Access** 面板中显示多账户所有者警告（见[每个 Hermes 实例仅限一位所有者](#one-owner-per-hermes)）。

## 非交互式（Bearer 令牌）认证

除了交互式登录之外，`DashboardAuthProvider` 还通过 `supports_token = True` 和 `verify_token(token=...)` 支持**非交互式、服务到服务（service-to-service）**的端点。当传入有效的 `Authorization: Bearer <token>` 时，系统会在该提供商标记为支持令牌认证的端点上，将 `TokenPrincipal` 附加到 `request.state.token_principal` —— 无需 Cookie、重定向或刷新。

内置的 **drain** 提供商（`plugins/dashboard_auth/drain`）便使用了这一机制：`HERMES_DASHBOARD_DRAIN_SECRET` 为 `/api/gateway/drain` 启用了恒定时间（constant-time）Bearer 认证。如果密钥长度低于最低熵要求（< 256 位），它会以失败关闭（fail closed）方式拒绝；未设置时则不执行任何操作。相关调优参数（`scope`、`min_secret_chars`）位于 `config.yaml` 的 `dashboard.drain_auth` 下。

## Peer 通行证（`/api/peer`）

提供商可以接受 **Peer 通行证（peer pass）**（`supports_peer_pass = True` + `verify_peer_pass(token=...)`）：这是为某个智能体签发的短期令牌，允许另一个 Hermes 智能体在无需持有 `API_SERVER_KEY` 的情况下，通过 Gateway 监听器调用当前智能体的 API 服务器：

- `/api/peer/<path>` 会将请求转发到回环地址（loopback）上的 Gateway API 服务器并附带 API 服务器密钥；`/api/peer/p/<profile>/<path>` 则指向特定智能体（与 API 服务器的 `/p/<profile>/` 命名规则一致，其中 `hermes` 为默认智能体，除非已有智能体使用了该名称）。
- 权限按路由划分作用域：
  - `agents:message` 仅涵盖 `hermes peer` 在智能体 Bot Chat 中使用的功能（健康检查、能力查询、查找/创建/读取 Bot Chat、普通/流式对话轮次以及运行记录）。对话轮次会使用智能体的工具（包括终端）执行，因此消息通行证允许其持有者请求智能体执行任务，而覆盖模型、系统提示词或历史记录则需要 `agents:control` 权限。
  - `agents:control` 包含在任意会话中发送消息，以及运行审批、clarify/steer/resolve-unknown、会话列表/分叉（fork）/消息/模型/重命名/删除、定时任务（在通行证过期后仍会继续运行）、模型/技能/工具集，以及 chat completions/responses。只有 `agents:control` 可以设置或接收 `X-Hermes-Session-Key`。
- 无论请求体内容如何，每次对话轮次和运行都会归因于已验证的通行证持有者。
- 非白名单路径（包括 `/api/cron/fire`、平台事件接收、RoomLink 授权以及 `/health/detailed`）绝不会被转发。
- 处于休眠或重启中的 Gateway 会返回带有 `Retry-After` 的 `503`；在接收后被丢弃的请求会返回 `502 peer_gateway_dropped`，且不附带重试提示。
- Peer 通行证与 `verify_token` 及交互式会话相互独立地进行验证：Peer 通行证绝不会授权其他令牌路由，也不会开启 Webapp 会话。
- `GET /api/status` 会宣告 `peer_access`（当有已注册的提供商接受 Peer 通行证时为 `1`，否则为 `0`）。签发方应仅针对报告 `peer_access >= 1` 的智能体签发通行证。
- 控制操作会将 `peer_control` 事件记录到 `logs/dashboard-auth.log`，并在创建的任务上记录 `peer_principal`。

内置的 Nous 提供商使用相同的 Portal JWKS 和受众（audience）验证 Peer 通行证，并将作用域清晰隔离：交互式登录需要 `agent_dashboard:access`（缺少该权限或没有 `scope` 声明的 Portal 令牌绝不会开启 Webapp 会话），而 Peer 通行证仅携带对等（peer）权限。

## 验证门禁

检查正在运行的 Gateway 和 Webapp 监听器状态：

```bash
hermes webapp --status
```

从任意可访问的机器探测公开的 `/api/status` 端点，以确认门禁已激活并列出了预期的提供商：

```bash
curl -s http://<host>:9120/api/status | jq '.auth_required, .auth_providers'
# true
# ["nous"]      # or ["basic"], ["self-hosted"], ["session-token"]
```

- `auth_required: true` 且你的提供商在 `auth_providers` 中 → 门禁已激活并准备就绪。
- `auth_required: false` → Webapp 绑定到了回环地址且未配置 `webapp.public_url`。
- `hermes webapp --status` 报告 Webapp 已关闭 → 查看输出的错误原因（缺少认证提供商、无效的 `webapp.public_url` 或端口冲突），修复后运行 `hermes gateway restart`。

通过浏览器（或使用令牌）登录后，`GET /api/auth/me` 会返回已验证的会话身份和提供商名称。
