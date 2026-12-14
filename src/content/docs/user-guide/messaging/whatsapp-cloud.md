---
sidebar_position: 6
title: "WhatsApp Business (Cloud API)"
description: "通过 Meta 官方 Business Cloud API 将 Hermes Agent 配置为 WhatsApp 机器人"
---

# WhatsApp Business Cloud API 配置指南

本页中的 Python 依赖命令基于[由包管理器准备好的源码检出环境](../../reference/package-management.md#developer-workflow)。更改依赖后，请重新激活该环境并重启 Hermes。

Hermes 可以通过 Meta **官方的** WhatsApp Business Cloud API 接入 WhatsApp。这是面向生产环境的方案：无需运行 Node.js 桥接子进程，无需扫码，也没有封号风险。

相应地，你需要满足以下条件：

- 需要一个 **Meta Business 账号**（而非个人 WhatsApp 账号）。
- 机器人使用专用的企业电话号码运行，而不是你的个人手机号。
- Hermes Gateway 需要一个**公网 HTTPS URL**，以便 Meta 通过 Webhook 推送入站消息。
- 如果距离用户上一条消息已超过 24 小时，回复时必须使用预先获批的**消息模板**（这是 Meta 的“客服窗口期”规则，并非 Hermes 的限制）。

如果这些条件不适合你的使用场景，可以选择 [Baileys 桥接集成](./whatsapp.md)作为替代方案——可使用个人账号，无需公网 URL，但属于非官方方案且存在封号风险。

:::tip[我应该选哪一个？]
- **Cloud API（本指南）** — 运行正式的企业机器人，追求稳定性，并且不介意完成 Meta 的验证与模板审核流程
- **[Baileys 桥接](./whatsapp.md)** — 个人项目、快速演示、单用户场景，且能够接受机器人手机号账号被封的风险
:::

---

## 快速开始

```bash
hermes whatsapp-cloud
```

该向导会引导你填写每一项凭证，在你粘贴时逐一校验格式（能帮你避开最常见的配置陷阱——把电话号码误填进 Phone Number ID 字段），并在最后输出向导之外所需步骤的精确操作说明（如启动 cloudflared、配置 Meta 的 Webhook 控制台等）。

本页其余部分为手动配置参考说明。

---

## 前置条件

1. **一个 Meta Business 账号**。可在 [business.facebook.com](https://business.facebook.com/) 注册。
2. **一个已启用 WhatsApp 的 Meta 应用**。请参阅下文的“创建 Meta 应用”。
3. **将本地端口通过 HTTPS 暴露到公网的方式**。推荐使用 Cloudflare Tunnel（`cloudflared`）——免费、无需端口转发，也无需自有域名。此外，使用 ngrok、配置了反向代理 + TLS 证书的自有域名，或将 Gateway 直接绑定到公网 IP 的 VPS 也同样可行。
4. **可选但推荐**：在 `PATH` 中安装 ffmpeg，这样出站语音消息就会显示为 WhatsApp 原生语音条（绿色波形），而不是 MP3 音频附件。即使未安装 ffmpeg，Hermes 也能优雅降级处理。

---

## 创建 Meta 应用

1. 前往 [developers.facebook.com/apps](https://developers.facebook.com/apps) → **Create App**。
2. 选择用例：**"Connect with customers through WhatsApp"** → **Next**。
3. 选择或创建一个业务资产组合（Business Portfolio），查看发布要求后确认 → **Create app**。
4. 创建完成后，你将进入 **Customize use case → Connect on WhatsApp → Quickstart** 页面。点击 **Start using the API** → 此时会进入 **API Setup** 页面。
5. 确保已关联 WhatsApp Business 账号（WABA）。如果你在第 3 步新建了业务资产组合，系统会自动创建一个 WABA；请在 API Setup 页面中确认。

你需要从控制台中获取以下参数——配置向导会按此顺序提示你输入：

| 参数                   | 控制台位置                                                         | 字段格式                       | 说明                                                                               |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------ | ---------------------------------------------------------------------------------- |
| **Phone Number ID**    | 应用控制台 → WhatsApp → API Setup → "From" 下拉框下方              | 15–17 位数字                   | **不是**电话号码本身。排名第一的常见错误就是把实际手机号粘贴到了这里。             |
| **Access Token**       | 应用控制台 → WhatsApp → API Setup → "Generate access token"        | 以 `EAA` 开头，100+ 字符       | 临时令牌有效期为 24 小时——生产环境请参见下文的“永久令牌”。                         |
| **App Secret**         | 应用控制台 → Settings → Basic → 点击 App secret 旁的 "Show"        | 32 位小写十六进制字符串        | 用于验证入站 Webhook 签名。未配置时，入站消息投递会被拒绝并返回 503。              |
| **App ID**（可选）     | 应用控制台 → Settings → Basic                                      | 15–16 位数字                   | 发消息不强制要求，但可用于数据分析。                                               |
| **WABA ID**（可选）    | 应用控制台 → WhatsApp → API Setup → 页面顶部附近                   | 15 位以上数字                  | 设置后，入站 Webhook 必须与该业务账号匹配。                                        |

---

## 永久令牌（生产环境）

临时访问令牌会在 **24 小时**后过期，也就是说今天生成的令牌明天就会失效。对于生产环境部署，请使用**系统用户（System User）永久令牌**：

1. 前往 [business.facebook.com/latest/settings](https://business.facebook.com/latest/settings) → **System users**（左侧边栏）。
2. 点击 **Add** → 输入名称（例如 `hermes-bot`）→ 角色选择 **Admin**。
3. 选中新建的系统用户 → **Assign Assets**：
   - 选择你的应用 → 在 Full control 下打开 **Manage app** 开关。
   - 选择你的 WhatsApp 账号 → 在 Full control 下打开 **Manage WhatsApp Business Accounts** 开关。
   - 点击 **Assign assets**。
4. 点击 **Generate token**，勾选以下权限：
   - `business_management`
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
5. 将 **token expiration** 设为 **Never**。
6. 复制令牌 → 更新 `~/.hermes/.env` 中的 `WHATSAPP_CLOUD_ACCESS_TOKEN` → 重启 Gateway。

系统用户令牌不会过期，除非你手动将其吊销。

---

## 将 Hermes 暴露到公网

Cloud API 通过向你的 Webhook URL 发送 HTTPS POST 请求来投递入站消息——这意味着 Meta 服务器必须能够访问 Hermes Gateway。常见有三种实现方式：

### Cloudflare Tunnel（推荐）

免费、无需端口转发，支持 Windows / macOS / Linux。它作为独立进程与 Gateway 并行运行。

**安装：**

```bash
# Windows
winget install Cloudflare.cloudflared

# macOS
brew install cloudflared

# Linux
# 从 https://github.com/cloudflare/cloudflared/releases 下载二进制文件
```

**运行 Quick Tunnel**（无需 Cloudflare 账号——会为你生成一个 `https://<random>.trycloudflare.com` 地址）：

```bash
cloudflared tunnel --url http://localhost:8090
```

记下终端输出的 URL——这就是之后要提供给 Meta 的地址。

:::warning[Quick Tunnel 地址会轮换]
免费的 Quick Tunnel URL 每次重启 `cloudflared` 时都会变化。如需固定 URL，请使用 `cloudflared tunnel login` 登录并创建一个命名隧道（Named Tunnel）。免费 Cloudflare 账号可无限创建命名隧道——具体流程请参阅 [Cloudflare 官方文档](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/)。
:::

### ngrok

```bash
ngrok http 8090
```

免费版每次重启都会分配不同的 URL；付费版可提供固定的子域名。

### 自有域名 + 反向代理

如果你已经有一台带 TLS 证书的服务器（如 Caddy、nginx 等），只需将一条路由指向 `localhost:8090` 即可。这是生产环境中最稳定的方案，但前提是已有相应基础设施。

---

## 在 Meta 侧配置 Webhook

隧道启动后，按以下步骤操作：

1. 记下隧道输出的公网 URL——例如 `https://abc123.trycloudflare.com`。
2. 生成一个 **Verify Token**——配置向导会用 `secrets.token_urlsafe(32)` 自动为你生成；如果是手动配置，请运行：
   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```
   将其保存为 `~/.hermes/.env` 中的 `WHATSAPP_CLOUD_VERIFY_TOKEN`。
3. 启动 Hermes Gateway：`hermes gateway`。
4. 在 Meta 应用控制台中进入 **WhatsApp → Configuration**（或 **Use cases → Customize → Configuration**，具体取决于界面版本）→ 点击 Webhook 区域的 **Edit**。
5. 填写以下字段：
   - **Callback URL**：`https://abc123.trycloudflare.com/whatsapp/webhook`
   - **Verify Token**：第 2 步生成的字符串（必须完全一致）
6. 点击 **Verify and save**。Meta 会向你的 URL 发送一次 GET 请求，Gateway 会原样返回 challenge 值，随后 Meta 便会将该 Webhook 标记为已验证。
7. 在 **Webhook fields** 下点击 **Manage** → 订阅 **messages** 字段。这样 Meta 才会真正将入站消息投递到你的 Webhook。

**手动验证链路是否通畅**（在第三个终端中执行）：

```bash
TUNNEL="https://abc123.trycloudflare.com"
VERIFY="<your verify token>"

# 应输出 HTTP 200 且响应体为 "hello"
curl -i "$TUNNEL/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=$VERIFY&hub.challenge=hello"

# 健康检查端点 —— 应显示 verify_token_configured: true 和 app_secret_configured: true
curl "$TUNNEL/health"
```

---

## 接收方白名单（Meta 侧）

在开发模式下（应用尚未通过 App Review 之前），Meta 会限制机器人可以向哪些号码发送消息：

1. 应用控制台 → WhatsApp → API Setup → **To** 下拉菜单。
2. 点击 **Manage phone number list**。
3. 添加你希望机器人发送消息的电话号码（例如你自己的号码、团队成员或测试人员的号码）。Meta 会通过短信或 WhatsApp 向每个号码发送 6 位验证码。

开发模式下最多可添加 5 个号码。通过 App Review 后即可解除此限制。

---

## 允许列表（Hermes 侧）

除了 Meta 的接收方白名单外，Hermes 还拥有自己的分平台允许列表，用于控制 **Agent 会处理哪些入站消息**。请在 `~/.hermes/.env` 中添加：

```bash
# 以逗号分隔的电话号码，含国家代码，不含 '+' / 空格 / 短横线
WHATSAPP_CLOUD_ALLOWED_USERS=15551234567,15557654321

# 或允许所有用户（仅在与 Meta 接收方白名单配合使用时才安全）
# WHATSAPP_CLOUD_ALLOW_ALL_USERS=true
```

配置向导会在第 6 步设置此项。如果未配置允许列表，**所有入站消息都会被拒绝**——这是刻意设计的安全机制，防止在放宽 Meta 接收方白名单后，陌生号码随意调用你的机器人。

---

## 完善机器人的 WhatsApp 个人资料

WhatsApp 会在聊天顶部栏和联系人列表中展示机器人的**名称和头像**。这些信息无法通过 Cloud API 设置，必须在 Meta 的 Business Manager 中配置。

机器人正常运行后，前往 **[business.facebook.com/wa/manage/phone-numbers](https://business.facebook.com/wa/manage/phone-numbers/)**，点击你的电话号码，即可看到以下设置项：

| 设置项                                                       | 位置                                                    | 说明                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| **显示名称（Display name）**                                 | 电话号码页面顶部                                        | 修改后需经过 Meta 的名称审核流程（约 24–48 小时）。                    |
| **头像（Profile picture）**                                  | 电话号码页面顶部                                        | 建议使用正方形图片，分辨率 ≥640×640px。修改后立即生效。                |
| **简介 / 描述 / 网站 / 邮箱 / 营业时间 / 类别**              | "Edit profile" 按钮                                     | 当用户点击机器人名称时显示在信息面板中，仅用于展示。                   |
| **已认证徽章（Verified badge）**（绿色对勾）                 | Business Manager → Security Center → Start Verification | 需要完成 Meta 单独的企业验证流程。                                     |

执行 `hermes whatsapp-cloud` 向导时，会在配置结束阶段输出这些链接。这些设置均不影响机器人核心功能——它们只是为了让机器人在用户面前呈现得更专业。

---
## 配置参考

所有设置均保存在 `~/.hermes/.env` 中。**粗体**标注的为必填项。

| 变量                                 | 默认值                                       | 说明                                                                                    |
| ------------------------------------ | --------------------------------------------- | --------------------------------------------------------------------------------------- |
| **`WHATSAPP_CLOUD_PHONE_NUMBER_ID`** | —                                             | API Setup 页面中的 15-17 位 ID。**不是**电话号码。                                      |
| **`WHATSAPP_CLOUD_ACCESS_TOKEN`**    | —                                             | Meta 访问令牌（以 `EAA` 开头）。可为 24 小时临时令牌或 System User 永久令牌。           |
| **`WHATSAPP_CLOUD_APP_SECRET`**      | —                                             | Settings → Basic 中的 32 位十六进制密钥。未设置时，入站请求将被拒绝并返回 503。         |
| **`WHATSAPP_CLOUD_VERIFY_TOKEN`**    | —                                             | 用于 GET 握手的共享密钥。由配置向导自动生成。                                           |
| **`WHATSAPP_CLOUD_ALLOWED_USERS`**   | —                                             | 允许向机器人发送消息的 wa_id 列表（以逗号分隔）。                                       |
| `WHATSAPP_CLOUD_ALLOW_ALL_USERS`     | `false`                                       | 设为 `true` 可绕过允许列表。                                                            |
| `WHATSAPP_CLOUD_APP_ID`              | —                                             | 可选，用于未来的分析功能集成。                                                          |
| `WHATSAPP_CLOUD_WABA_ID`             | —                                             | 可选；设置后，入站 Webhook 必须匹配此企业账号。                                         |
| `WHATSAPP_CLOUD_WEBHOOK_HOST`        | 未设置（双栈：所有网络接口，IPv4+IPv6）       | Webhook 服务器绑定的网络接口。                                                          |
| `WHATSAPP_CLOUD_WEBHOOK_PORT`        | `8090`                                        | Webhook 服务器绑定的端口。必须与隧道转发的端口一致。                                    |
| `WHATSAPP_CLOUD_WEBHOOK_PATH`        | `/whatsapp/webhook`                           | Meta 发送 POST 请求的 URL 路径。                                                        |
| `WHATSAPP_CLOUD_API_VERSION`         | `v20.0`                                       | Meta Graph API 版本。仅在 Meta 文档建议使用更新版本时才需覆盖。                         |
| `WHATSAPP_CLOUD_HOME_CHANNEL`        | —                                             | 用作机器人主频道的 wa_id（用于定时任务等）。                                            |

你可以**同时**启用 Baileys（`whatsapp`）和 Cloud（`whatsapp_cloud`）适配器，分别绑定不同的电话号码。

---

## 功能特性

### 入站消息

- **文本消息** — 直接传递给 Agent。
- **图片** — 自动下载并附带到 Agent 的输入中。支持原生视觉的模型（Claude、GPT-4o、Gemini 等）会直接读取图片；非视觉模型则会收到自动生成的文本描述。
- **语音消息** — 自动下载为 `.ogg` 格式，通过你配置的 STT 提供商（本地 faster-whisper、OpenAI/Nous、Groq 等）转录为文本后交给 Agent。
- **文档** — 自动下载。不超过 100KB 的纯文本可读文件（`.txt`、`.md`、`.json`、`.py`、`.csv` 等）会直接内联到 Agent 的输入中，无需调用工具即可读取。更大的文件会缓存在本地，供 Agent 的其他工具访问。
- **按钮点击** — 当用户点击机器人之前发送的按钮（澄清选择、命令审批、斜杠命令确认）时，点击事件会直接路由到对应的处理程序。过期的按钮点击会回退并作为普通文本输入处理。
- **回复上下文** — 当用户回复某条历史消息时，Agent 会将原消息文本作为上下文。引用图片、语音消息、视频或文档（无论是你发送的还是机器人发送的，例如定时任务推送的图表）时，也会将该文件附带到当前轮次中，因此对着引用的图片问“这是什么？”同样有效。Meta 的 Webhook 仅携带被引用消息的 ID，因此需要从近期收发消息的本地索引（每个 Gateway 保留最近 1000 条消息）中解析；更早的引用消息则不会附带附件。

### 出站消息

- **文本** — Markdown 会自动转换为 WhatsApp 专用语法（`**bold**` → `*bold*`、`~~strike~~` → `~strike~`、标题 → 加粗、`[link](url)` → `link (url)`）。长消息会按每段 4096 个字符进行拆分。
- **图片** — 同时支持 Agent 生成的图片和本地图片文件，以原生图片附件形式发送。
- **语音消息** — 文本转语音（TTS）输出会通过 ffmpeg 转换为原生 WhatsApp 语音气泡（绿色波形条）。如果未安装 ffmpeg，则会回退为 MP3 音频附件。详见下方的“语音消息”部分。
- **视频 / 文档** — 两者均受支持，以原生附件形式发送。

### 交互式体验

当 Agent 触发以下任意流程时，Hermes 会使用 WhatsApp 原生的交互式消息——即点击作答的按钮，而不是“回复编号”的文本提示：

- **`clarify` 工具** — 多选题会渲染为快捷回复按钮（1–3 个选项）或点击展开的列表菜单（4 个及以上选项）。选择“✏️ Other”后，用户可以输入自由格式的回答，并由 Agent 接收作为最终答复。
- **危险命令审批** — 当 Agent 的终端或代码执行触发受控命令时，用户会看到 `✅ Approve` / `❌ Deny` 按钮，而无需手动输入 `/approve` 或 `/deny`。
- **斜杠命令确认** — 诸如 `/reload mcp` 之类的特权命令会显示 `✅ Approve Once` / `🔒 Always` / `❌ Cancel` 按钮。

如果按钮无法渲染（例如在旧版 WhatsApp 客户端上），所有交互式提示都会优雅降级为纯文本。

### 已读回执与正在输入提示

Hermes 会立即确认收到入站消息：

- Gateway 一旦收到你的消息，消息就会立即显示**蓝色双勾**。
- Agent 正在准备回复期间，WhatsApp 聊天窗口中的机器人名称下方会显示**“typing…”**。
- 当机器人的第一条回复到达时，正在输入提示会自动消失。

这让你能清楚地区分机器人是已经看到消息，还是仍在处理回复。

### 语音消息

WhatsApp 会区分“语音消息”（绿色波形气泡）和普通音频文件附件。两者的区别完全在于编解码器：语音消息必须采用 `opus` 编码的 `audio/ogg` 格式。

Hermes TTS 生成的是 MP3 格式。有两种处理路径：

- **PATH 中有 ffmpeg**（推荐）— 出站 TTS 会经过转码，并以标准语音消息的形式送达。安装方式：
  - Windows：`winget install Gyan.FFmpeg`
  - macOS：`brew install ffmpeg`
  - Linux：使用系统包管理器安装
- **没有 ffmpeg** — 出站 TTS 会以 MP3 音频附件的形式送达。播放完全正常，只是外观上不是语音气泡。Gateway 日志中会输出一次性警告以便你知悉。

你可以通过健康检查端点查看 Gateway 是否已找到 ffmpeg：

```bash
curl http://localhost:8090/health
# look for "ffmpeg_present": true
```

---

## 已知限制

### 24 小时对话窗口

Meta 仅允许在用户发送最后一条入站消息后的 24 小时窗口内发送**自由格式消息**。超出该窗口后，Meta API 仅接受预先审核通过的**消息模板**。

**实际影响如下：**

- 被动响应对话（用户私信 → 机器人在 24 小时内回复 → 用户继续回复 → ……）可以无限期持续。这涵盖了超过 95% 的日常使用场景。
- **向 WhatsApp 投递消息的定时任务**若间隔超过 24 小时，将失败并返回 Graph 错误码 `131047`（“Re-engagement message”）。
- **运行时间超过 24 小时的 `delegate_task` 异步任务结果**也会以同样方式失败。
- **将外部事件路由到 WhatsApp 的 Webhook 订阅**在用户近期未私信机器人的情况下同样会失败。

Hermes 已在系统提示词中向 Agent 说明了这一窗口限制，因此模型在安排延迟发送的消息时会主动提及这一点。

消息模板支持（用于解决窗口外发送限制的方案）尚未在 Hermes 中实现。如果你需要此功能，请[提交 Issue](https://github.com/NousResearch/hermes-agent/issues)——该功能已在计划中，目前正在等待明确的需求信号。

### 群聊

Cloud API 的群聊支持非常有限（受 Meta 的能力等级限制）。Hermes 的 `whatsapp_cloud` 适配器在 v1 中目前**仅支持私聊（Direct Messages）**。如果你需要群聊功能，请使用 Baileys 桥接器。

### 出站速率限制

Meta 的默认吞吐量限制为**每个企业电话号码每秒 80 条消息**，并支持申请提升配额。Hermes 目前尚未在客户端强制实施此限流——超大并发发送可能会触发 Meta 的速率限制。

---

## 故障排查

### Meta 控制台配置验证失败（"URL couldn't be validated"）

几乎总是以下原因之一：

- **隧道 URL 错误或已失效** — cloudflared 临时隧道地址会轮换变更。请获取新的 URL，并同步更新 `.env` 和 Meta 控制台。
- **Verify Token 不匹配** — `~/.hermes/.env` 中的 `WHATSAPP_CLOUD_VERIFY_TOKEN` 必须与你在 Meta 控制台中填写的值完全一致。请先运行上方的 curl 探测命令，确认 Gateway 本地的验证握手正常工作。
- **Gateway 未运行** — 请检查 `hermes gateway` 是否已启动。
- **未设置 App Secret** — 若未设置该值，Hermes 会拒绝入站 POST 请求并返回 503，Meta 会将其判定为“无法验证”。

### `graph error 100`：Object with ID '...' does not exist

你在 `WHATSAPP_CLOUD_PHONE_NUMBER_ID` 中误填了电话号码（10-11 位数字），而不是 Phone Number ID（Meta 内部的 15-17 位 ID）。请重新检查 API Setup 页面——Phone Number ID 显示在“From”下拉框的_下方_。

现在配置向导已内置校验器来拦截此类错误，但如果你是手动配置，了解这一点仍很有帮助。

### `graph error 190`：Authentication Error

你的访问令牌无效。常见子错误码（Subcodes）：

- `subcode 463` — 令牌已过期。临时令牌有效期为 24 小时。请重新生成，或切换为 System User 永久令牌（见上文）。
- `subcode 467` — 令牌已失效（已被吊销或账号密码已更改）。
- 其他 190 错误 — 生成令牌时缺少必要权限。请确保已全部勾选以下三项权限：`business_management`、`whatsapp_business_messaging`、`whatsapp_business_management`。

### `graph error 131047`：Re-engagement message

24 小时对话窗口已过期（参见“已知限制”）。可以采取以下任一方式：

- 请用户先向机器人发送一条私信以重新开启窗口。
- 等待 Hermes 上线消息模板支持。

### 入站消息报错：`media metadata fetch failed (status=401)`

与出站报错（`graph error 190`）的 401 根因相同——访问令牌无效或已过期。请修复或更换令牌。

### 机器人回复显示为原始 JSON / 工具调用泄漏

常见原因：为 `whatsapp_cloud` 配置的工具集（toolset）缺少 Agent 想要调用的工具。请运行 `hermes tools list` 检查并确认该平台使用的是 `hermes-whatsapp`（Cloud 适配器的默认工具集，与 Baileys 相同）。

如果模型输出了类似工具调用的文本而非结构化调用，通常意味着该工具集实际上为空。可在 `hermes_cli/platforms.py` 中查看平台到默认工具集的映射关系。

### STT（语音消息转录）返回空或“could not transcribe”

未登录 Nous Portal 时，默认使用 Local Whisper，它会在首次转录时自动安装 faster-whisper；如果该安装被阻止（`security.allow_lazy_installs: false`），请使用 `python -c "import pm; pm.sync_venv(['stt-whisper'], explicit=True)"` 手动安装。如果你是 Nous 订阅用户，登录后会默认使用托管网关；你也可以显式指定——在 `hermes tools` 中为语音转文本选择 **Nous Subscription**，或直接通过以下命令设置：

```bash
hermes config set stt.provider nous
hermes gateway restart
```

此方式会使用你的 Nous Portal 访问令牌，无需单独配置 OpenAI API 密钥。（早期文档曾建议设置 `stt.use_gateway true`——该标志已废弃，现在仅由提供商选择来控制路由。）

---

## 安全注意事项

- **像对待密码一样保管 App Secret** — 任何获取该密钥的人都可以伪造 Webhook 载荷，且 Hermes 会将其视为可信请求。
- **Verify Token 是共享密钥** — 泄露的风险相对较低（最坏情况是他人将 Meta 的 Webhook 重新订阅到他们自己的 URL），但仍应避免将其提交到代码库。
- **Access Token 代表机器人的身份** — System User 令牌等同于长期有效的 API 密钥。一旦部署环境发生泄露，请立即轮换。
- **当设置了 `WHATSAPP_CLOUD_APP_SECRET` 时，Webhook 端点仅接受已签名的请求** — 即使在开发环境中也请保持设置。未设置时，Gateway 会拒绝入站投递并返回 HTTP 503。
- **`/health` 端点未启用身份验证** — 暴露该端点是安全的，因为它仅报告配置项是否存在的布尔状态，而不会泄露具体值。但如果你不希望对外暴露，可在反向代理或隧道层限制访问。

---
## 与 Baileys 桥接方案的对比

|                | Baileys (`hermes whatsapp`) | Cloud API (`hermes whatsapp-cloud`) |
| -------------- | --------------------------- | ----------------------------------- |
| 账号类型       | 个人账号                    | 商业账号                            |
| 配置方式       | 扫描二维码                  | Meta 应用 + WABA + 令牌             |
| 依赖项         | Node.js + npm               | 纯 Python（httpx + aiohttp）        |
| 运行进程       | 托管的 Node 子进程          | aiohttp webhook 服务器              |
| 是否需要公网 URL | 否                        | 是                                  |
| 封号风险       | 有（非官方 API）            | 无（官方支持）                      |
| 入站消息       | 轮询 Node 桥接服务          | 来自 Meta 的 Webhook POST 请求      |
| 出站消息       | 本地桥接服务 → Baileys      | 发送 HTTPS 请求至 graph.facebook.com |
| 群组支持       | 完整支持                    | 仅支持私信（v1）                    |
| 24 小时窗口限制 | 无限制                     | 强制规则 — 超时后需使用模板消息     |
| 语音消息（出站） | 原生支持                  | 安装 ffmpeg 时原生支持，否则回退为 MP3 |
| 已读回执       | 不支持                      | 支持（蓝色双对勾）                  |
| 正在输入指示器 | 不支持                      | 支持（回复发送后自动消失）          |
| 交互式按钮     | 仅纯文本回退                | 原生支持（澄清提示、审批确认、斜杠命令确认） |
| 生产环境使用   | 有风险（可能被 Meta 封禁）  | 专为生产环境设计                    |

大多数将 Hermes 用于个人项目的用户更倾向于使用 Baileys；而大多数面向客户运行机器人的用户则更倾向于使用 Cloud API。

---

## 另请参阅

- [Meta 官方 WhatsApp Business Cloud API 文档](https://developers.facebook.com/documentation/business-messaging/whatsapp/) — 有关底层平台、定价、App Review（应用审核）以及 Meta 侧速率限制的权威参考。
- [WhatsApp（Baileys 桥接）配置指南](whatsapp.md) — 适用于个人项目的替代集成方案。
- [消息平台概览](index.md) — 所有消息平台集成一览。
