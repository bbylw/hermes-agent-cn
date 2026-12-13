---
sidebar_position: 18
title: "Desktop Native Sign-In (RFC 8252)"
description: "Hermes Desktop 应用如何使用系统浏览器与 PKCE 登录受保护机器，以及 Hermes Cloud 账户与机器如何登录"
---

# Desktop Native Sign-In (RFC 8252)

当 Hermes Desktop 应用连接到 **受保护机器**（位于 OAuth 提供商之后的托管或自托管仪表板）时，它可以通过两种方式登录：

1. **原生登录 (RFC 8252)** — 应用打开你的 **真实系统浏览器**，你在已经信任的浏览器中批准，应用接收令牌并将其作为仅所有者可读的文件存储在用户数据目录中（可选地用操作系统钥匙串加密 — 设置 → 机器）。**没有嵌入式 webview，没有浏览器会话 cookie。** 只要机器支持，这就是默认方式。
2. **嵌入式登录（旧版回退）** — 应用打开一个小的内置浏览器窗口并捕获机器的会话 cookie。当机器是不宣告原生登录的旧版本时自动使用。

你不必在两者之间选择 — 应用检测机器支持什么并挑选最佳方式。本页解释发生了什么以及为什么。

## 为什么使用原生登录

在原生应用内嵌入浏览器进行 OAuth 有众所周知的缺点：登录页面看不到你现有的浏览器会话（因此你要重新输入凭证并重新做 MFA），密码管理器和通行密钥常常无法工作，应用依赖从私有 webview 中读取会话 cookie。RFC 8252（"Native Apps 的 OAuth 2.0"）是避免所有这些问题的行业最佳实践：**在系统浏览器中完成授权，把属于应用自身的令牌交给它。**

对 Hermes 而言，原生登录意味着：

- **没有嵌入式 webview。** 授权发生在 Safari / Chrome / Firefox / Edge — 无论你使用哪一个 — 你的登录、扩展和通行密钥都保持完整。
- **没有会话 cookie。** 应用持有 OAuth **访问令牌**（短寿命）和 **刷新令牌**，作为仅所有者可读的文件存储 — 当设置 → 机器中的可选钥匙串开关开启时，通过操作系统钥匙串（Electron `safeStorage`）静态加密。REST 调用和 WebSocket ticket 使用 `Authorization: Bearer` 头认证，而不是 cookie jar。

## 工作原理

```
Desktop app                Gateway (/auth/native/*)          Nous Portal (IDP)
   │ 1. open loopback 127.0.0.1:<random port>
   │ 2. system browser ─►  /auth/native/authorize
   │    (PKCE challenge)    (starts the normal PKCE login) ─► /oauth/authorize
   │                        ◄──── code ──── /auth/callback ◄──┘
   │                        3. mint one-time gateway code
   │ ◄─ 302 127.0.0.1/cb?code=… ─┘
   │ 4. POST /auth/native/token (code + PKCE verifier)
   │ ◄─ 5. { access_token, refresh_token, expires_at } ───────┘
   │ 6. store in local token store; use Bearer for REST + WS tickets
```

机器 **代理** 该流程：它对桌面应用是授权服务器，对上游身份提供者（Nous Portal）是 OAuth 客户端。这是必需的，因为上游 `client_id` 和允许的重定向 URI 绑定到机器自身的 origin — 桌面应用不能成为 Portal 的直接客户端。桌面应用仍获得完整的 RFC 8252 体验：它自己的 PKCE 对、它自己的 loopback 重定向，以及它拥有的令牌。

**PKCE (RFC 7636)** 保护 loopback 跳转：一次性网关 code 没有 code verifier 就没用，而 code verifier 永远不会离开应用。该 code 是单次使用且短寿命的。

## 能力检测与回退

桌面应用读取机器的公共 `/api/status` 端点，该端点宣告一个 `auth_flows` 数组：

| `auth_flows` 值             | 含义                                                              |
| --------------------------- | ----------------------------------------------------------------- |
| `["cookie", "native_pkce"]` | 机器支持原生登录 → 当至少一个宣告的提供商不是仅密码时，应用使用它 |
| `["cookie"]`                | 机器仅支持旧版流程 → 应用使用嵌入式 webview                       |
| _(字段缺失)_                | 旧版机器 → 应用使用嵌入式 webview                                 |

如果原生登录已宣告但因本地原因失败 — 例如安全工具阻止了 loopback 监听器，或你关闭了浏览器标签页 — 应用会报告错误，而不是打开第二个嵌入式登录窗口；一次登录点击最多打开一个窗口。

## 令牌生命周期

- **访问令牌**：短寿命（分钟级）。作为 `Authorization: Bearer` 发送在每个 REST 调用以及生成 WebSocket ticket 时。
- **刷新令牌**：更长寿命，轮换。当访问令牌接近过期时，应用调用 `/auth/native/refresh` 轮换两个令牌，然后更新其令牌存储。
- **最终过期**：如果刷新令牌已死（过期 / 被撤销 / 检测到重用），应用清除存储的令牌并提示重新登录。
- **登出**：清除该机器存储的原生令牌以及任何旧版会话 cookie。

## Hermes Cloud

Hermes Cloud 机器位于 **设置 → 机器 → Hermes Cloud**。该页面在 Desktop 应用和 [Webapp](../user-guide/desktop.md#use-the-desktop-workspace-from-a-browser)（由 Hermes gateway 提供给另一台电脑浏览器的同一应用）中看起来和工作方式相同，因为 Nous 账户由 **Hermes 本身** 持有，而不是应用窗口：

- 在 Desktop 应用中，它是这台电脑的 Hermes（本地机器）的 Nous 登录，必须已经运行：该页面从不启动一个，也从不询问另一个连接的 Hermes。当它不响应时，页面会说明。
- 在 Webapp 中，它是提供该页面的 Hermes 的 Nous 登录。

### 你的账户

- **这个 Hermes 自己的 Nous 登录。** 当 Hermes 以任何方式登录到 Nous（`hermes auth add nous`、设置向导或 Providers 页面）时，该账户上的每台机器都会列出，无需额外步骤。登出是 `hermes auth logout nous`。要打开和启动机器，该登录需要 `cloud_agents:manage` 权限，Hermes 在你登录时会要求（Nous Connect 屏幕会命名它）。在该权限存在之前做出的登录会在其账户上显示 **Sign in again**：再次登录到 Nous（Providers 页面，或 `hermes auth add nous`）。运行 **在** Hermes Cloud 机器上的 Hermes 默认从不请求它，因此 Cloud 机器不会默认到达其队友的机器。

- 把这个 Hermes 登出 Nous，或登录到另一个账户，会移除 Hermes 为上一个账户自动保存的连接；你手动保存的连接保留，下一个账户能看到的机器会再次链接到它。

### 机器

- **自动保存。** 账户上每台有仪表板的机器都保存为连接，因此其 agent 出现在侧边栏。不再列出的机器显示为缺失，从不为你删除。
- **休眠机器** 看起来和工作方式像任何连接：它们在侧边栏显示为可用，打开一个、给它发消息或选择 **Use machine** 会唤醒它（第一个回答可能稍慢）。只有后台联系被暂缓：Hermes 不轮询休眠机器的 agent，并显示它最后知道的 agent。Machines 页面将其标记为 **Sleeping** 供参考。**已停止** 的机器从 Portal 启动。
- **登录到 Nous 会立即列出机器**，无需打开 Machines 页面。
- **这台设备。** 当 Webapp 由 Hermes Cloud 机器提供服务时，该机器显示为 **This device**，从不作为到自身的第二个连接保存。
- **连接无需第二次登录。** Hermes 把账户登录换成针对该单台机器的短寿命 pass，并按需续期，因此机器从不显示其自己的登录页面。

## 面向机器操作员 [#for-gateway-operators]

原生登录在任何注册了交互式会话提供商的受保护机器上自动可用。无需配置 — `/auth/native/*` 路由和 `auth_flows` 宣告是仪表板认证子系统的一部分。OAuth 提供商（例如捆绑的 **Nous** 提供商）代理上游 IDP 重定向；密码提供商（例如捆绑的 **basic-auth** 插件）可以让原生客户端的系统浏览器落在机器的 `/login` 凭证表单上，OS 密码管理器（macOS Passwords 等）可以在那里自动填充。Hermes Desktop 本身目前在每个宣告的提供商都是仅密码时选择其嵌入式登录窗口（见下文）。仅令牌凭证（例如 drain）不是交互式登录，也不宣告 `native_pkce`。

从桌面应用中，远程机器表单上的登录按钮（**Sign in with `<provider>`**，或仅密码机器上的通用 **Sign in**）按能力探测选择流程：宣告 `native_pkce` **且** 提供非密码提供商的机器运行这个系统浏览器 PKCE 流程，而仅密码后端让 Desktop 选择其嵌入式登录窗口，渲染相同的 `/login` 表单。见 [连接到远程后端](../user-guide/desktop.md#connecting-to-a-remote-backend)。

相关端点（全部公开，预认证引导，与现有的 `/auth/*` OAuth 路由相同）：

- `GET /auth/native/authorize` — 启动代理的 PKCE 登录
- `POST /auth/native/token` — 用 loopback code + verifier 换取令牌
- `POST /auth/native/refresh` — 从应用的刷新令牌轮换令牌

## 另见

- [OAuth over SSH / Remote Hosts](./oauth-over-ssh.md) — 远程机器上提供商/MCP OAuth 的 loopback-callback 模式。
- [Run Hermes with Nous Portal](./run-hermes-with-nous-portal.md)
- [Hermes Desktop](../user-guide/desktop.md) — 连接模式，包括 Hermes Cloud。
- [Webapp Authentication](../user-guide/features/webapp-auth.md) — 网关 Webapp 的远程登录设置。
