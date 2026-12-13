---
title: "Google Workspace — 通过 gws CLI 或 Python 使用 Gmail、Calendar、Drive、Docs、Sheets"
sidebar_label: "Google Workspace"
description: "通过 gws CLI 或 Python 使用 Gmail、Calendar、Drive、Docs、Sheets"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Google Workspace

通过 gws CLI 或 Python 使用 Gmail、Calendar、Drive、Docs、Sheets。

## Skill metadata

|                |                                                                                        |
| -------------- | -------------------------------------------------------------------------------------- |
| Source         | Optional — install with `hermes skills install official/productivity/google-workspace` |
| Path           | `optional-skills/productivity/google-workspace`                                        |
| Version        | `1.2.0`                                                                                |
| Author         | Nous Research                                                                          |
| License        | MIT                                                                                    |
| Platforms      | linux, macos, windows                                                                  |
| Tags           | `Google`, `Gmail`, `Calendar`, `Drive`, `Sheets`, `Docs`, `Contacts`, `Email`, `OAuth` |
| Related skills | [`himalaya`](../../bundled/email/email-himalaya.md)                                    |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Google Workspace

Gmail、Calendar、Drive、Contacts、Sheets 和 Docs — 通过 Hermes 管理的 OAuth 和一个薄 CLI 包装器。当安装了 `gws` 时，技能使用它作为执行后端以覆盖更广的 Google Workspace；否则回退到捆绑的 Python 客户端实现。

已登录 Nous Portal？托管的 Gmail、Google Calendar、Drive、Docs、Sheets、Slides 和 Tasks 连接器覆盖相同范围，无需设置 Google Cloud 项目或 OAuth 客户端（`manage_connections`）。当你想要自己的 OAuth 客户端、Contacts 或 `gws` CLI 时使用此技能。

## References

- `references/gmail-search-syntax.md` — Gmail 搜索操作符（is:unread、from:、newer_than: 等）
- `references/daily-brief.md` — 每日/早晨简报流程：来自 Gmail 和 Calendar 的日程 + 冲突 + 会议准备 + 紧急邮件。当用户要求早晨简报、会议准备或"我的日程上有什么、哪些邮件需要关注"时加载。

## Scripts

- `scripts/setup.py` — OAuth2 设置（运行一次以授权）
- `scripts/google_api.py` — 兼容包装 CLI。可用时优先使用 `gws` 执行操作，同时保留 Hermes 现有的 JSON 输出契约。

## First-Time Setup

设置完全非交互 — 你逐步驱动它，因此它可以在 CLI、Telegram、Discord 或任何平台上工作。

用 Hermes 环境中的 Python 运行设置脚本，而不是不相关的系统 Python。`--install-deps` 通过 PM 同步 Hermes 声明的 Google extra；同步后重启 Hermes 并重新运行 OAuth 命令。如果 Hermes 不可导入，先使用 `hermes setup`，而不是用 pip 安装包。

先定义一个简写：

```bash
GSETUP="python ${HERMES_HOME:-$HOME/.hermes}/skills/productivity/google-workspace/scripts/setup.py"
```

### Step 0: 检查是否已设置

```bash
$GSETUP --check
```

如果它打印 `AUTHENTICATED`，跳到 Usage — 设置已完成。

### Step 1: 分类 — 询问用户需要什么

在开始 OAuth 设置之前，向用户问两个问题：

**问题 1："你需要哪些 Google 服务？只是邮件，还是也包括 Calendar/Drive/Sheets/Docs？"**

- **仅邮件** → 他们根本不需要此技能。改用 `himalaya` 技能 — 它配合 Gmail 应用密码（设置 → 安全 → 应用密码）工作，2 分钟即可设置。无需 Google Cloud 项目。加载 himalaya 技能并遵循其设置说明。

- **邮件 + Calendar** → 继续使用此技能，但在 auth 时使用 `--services email,calendar`，这样同意屏幕只请求他们实际需要的范围。

- **仅 Calendar/Drive/Sheets/Docs** → 继续使用此技能，并使用更窄的 `--services` 集合，如 `calendar,drive,sheets,docs`。

- **完整 Workspace 访问** → 继续使用此技能并使用默认的 `all` 服务集合。

**问题 2："你的 Google 账户是否使用 Advanced Protection（登录需要硬件安全密钥）？如果你不确定，大概率没有 — 那是需要明确注册的东西。"**

- **否 / 不确定** → 正常设置。继续下文。
- **是** → 他们的 Workspace 管理员必须在 Step 4 生效前把 OAuth 客户端 ID 加入组织的允许应用列表。提前告知他们。

### Step 2: 创建 OAuth 凭证（一次性，约 5 分钟）

告诉用户：

> 你需要一个 Google Cloud OAuth 客户端。这是一次性设置：
>
> 1. 创建或选择项目：
>    https://console.cloud.google.com/projectselector2/home/dashboard
> 2. 从 API Library 启用所需 API：
>    https://console.cloud.google.com/apis/library
>    启用：Gmail API、Google Calendar API、Google Drive API、
>    Google Sheets API、Google Docs API、People API
> 3. 在此创建 OAuth 客户端：
>    https://console.cloud.google.com/apis/credentials
>    Credentials → Create Credentials → OAuth 2.0 Client ID
> 4. 应用类型："Desktop app" → Create
> 5. 如果应用仍处于 Testing，把用户的 Google 账户作为测试用户加入：
>    https://console.cloud.google.com/auth/audience
>    Audience → Test users → Add users
> 6. 下载 JSON 文件并告诉我文件路径
>
> 重要 Hermes CLI 说明：如果文件路径以 `/` 开头，不要把裸路径作为独立消息发送到 CLI，因为它可能被误认为斜杠命令。改为在句子中发送，例如：
> `The JSON file path is: ~/Downloads/client_secret_....json`

一旦他们提供路径：

```bash
$GSETUP --client-secret /path/to/client_secret.json
```

如果他们粘贴的是原始客户端 ID / 客户端密钥值而不是文件路径，你自己为他们写一个有效的 Desktop OAuth JSON 文件，保存到明确位置（例如 `~/Downloads/hermes-google-client-secret.json`），然后对那个文件运行 `--client-secret`。

### Step 3: 获取授权 URL

使用 Step 1 选择的服务集合。示例：

```bash
$GSETUP --auth-url --services email,calendar --format json
$GSETUP --auth-url --services calendar,drive,sheets,docs --format json
$GSETUP --auth-url --services all --format json
```

这返回带有 `auth_url` 字段的 JSON，同时把确切 URL 保存到 `~/.hermes/google_oauth_last_url.txt`。

此步骤的 agent 规则：

- 提取 `auth_url` 字段，把该确切 URL 作为单行发送给用户。
- 告诉用户浏览器在批准后大概率会在 `http://localhost:1` 失败，这是预期的。
- 告诉他们从浏览器地址栏复制整个重定向 URL。
- 如果用户得到 `Error 403: access_denied`，直接把他们送到 `https://console.cloud.google.com/auth/audience` 添加自己为测试用户。

### Step 4: 交换 code

用户会粘贴回类似 `http://localhost:1/?code=4/0A...&scope=...` 的 URL 或仅 code 字符串。两者都行。`--auth-url` 步骤在本地存储临时 pending OAuth 会话，因此 `--auth-code` 即使在无头系统上也能完成 PKCE 交换：

```bash
$GSETUP --auth-code "THE_URL_OR_CODE_THE_USER_PASTED" --format json
```

如果 `--auth-code` 因 code 过期、已被使用或来自较旧的浏览器标签页而失败，它现在返回一个新的 `fresh_auth_url`。此时立即把新 URL 发送给用户，并让他们仅用最新的浏览器重定向重试。

### Step 5: 验证

```bash
$GSETUP --check
```

应打印 `AUTHENTICATED`。设置完成 — 从现在起令牌自动刷新。

### Notes

- 令牌存储在 `~/.hermes/google_token.json` 并自动刷新。
- Pending OAuth 会话状态/verifier 临时存储在 `~/.hermes/google_oauth_pending.json`，直到交换完成。
- 如果安装了 `gws`，`google_api.py` 会把它指向同一个 `~/.hermes/google_token.json` 凭证文件。用户无需运行单独的 `gws auth login` 流程。
- 撤销：`$GSETUP --revoke`

## Usage

所有命令都通过 API 脚本。设置 `GAPI` 简写：

```bash
GAPI="python ${HERMES_HOME:-$HOME/.hermes}/skills/productivity/google-workspace/scripts/google_api.py"
```

### Gmail

```bash
# 搜索（返回带 id、from、subject、date、snippet 的 JSON 数组）
$GAPI gmail search "is:unread" --max 10
$GAPI gmail search "from:boss@company.com newer_than:1d"
$GAPI gmail search "has:attachment filename:pdf newer_than:7d"

# 读取完整消息（返回带 body 文本的 JSON）
$GAPI gmail get MESSAGE_ID

# 发送
$GAPI gmail send --to user@example.com --subject "Hello" --body "Message text"
$GAPI gmail send --to user@example.com --subject "Report" --body "<h1>Q4</h1><p>Details...</p>" --html
$GAPI gmail send --to user@example.com --subject "Hello" --from '"Research Agent" <user@example.com>' --body "Message text"

# 回复（自动线程并设置 In-Reply-To）
$GAPI gmail reply MESSAGE_ID --body "Thanks, that works for me."
$GAPI gmail reply MESSAGE_ID --from '"Support Bot" <user@example.com>' --body "Thanks"

# 标签
$GAPI gmail labels
$GAPI gmail modify MESSAGE_ID --add-labels LABEL_ID
$GAPI gmail modify MESSAGE_ID --remove-labels UNREAD
```

### Calendar

```bash
# 列出事件（默认未来 7 天）
$GAPI calendar list
$GAPI calendar list --start 2026-03-01T00:00:00Z --end 2026-03-07T23:59:59Z

# 创建事件（需要带时区的 ISO 8601）
$GAPI calendar create --summary "Team Standup" --start 2026-03-01T10:00:00-06:00 --end 2026-03-01T10:30:00-06:00
$GAPI calendar create --summary "Lunch" --start 2026-03-01T12:00:00Z --end 2026-03-01T13:00:00Z --location "Cafe"
$GAPI calendar create --summary "Review" --start 2026-03-01T14:00:00Z --end 2026-03-01T15:00:00Z --attendees "alice@co.com,bob@co.com"

# 删除事件
$GAPI calendar delete EVENT_ID
```

### Drive

```bash
# 搜索现有文件
$GAPI drive search "quarterly report" --max 10
$GAPI drive search "mimeType='application/pdf'" --raw-query --max 5

# 获取单个文件的元数据
$GAPI drive get FILE_ID

# 上传本地文件（自动检测 MIME 类型）
$GAPI drive upload /path/to/report.pdf
$GAPI drive upload /path/to/image.png --name "Logo.png" --parent FOLDER_ID

# 下载（二进制文件原样下载；Google 原生文件导出为合理默认 — Docs→pdf、Sheets→csv、Slides→pdf、Drawings→png）
$GAPI drive download FILE_ID
$GAPI drive download DOC_ID --output ~/doc.pdf
$GAPI drive download DOC_ID --export-mime text/plain --output ~/doc.txt

# 创建文件夹
$GAPI drive create-folder "Reports"
$GAPI drive create-folder "Q4" --parent FOLDER_ID

# 共享
$GAPI drive share FILE_ID --email alice@example.com --role reader
$GAPI drive share FILE_ID --email alice@example.com --role writer --notify
$GAPI drive share FILE_ID --type anyone --role reader        # 任何有链接的人
$GAPI drive share FILE_ID --type domain --domain example.com --role reader

# 删除 — 默认进回收站（可恢复）。用 --permanent 跳过回收站。
$GAPI drive delete FILE_ID
$GAPI drive delete FILE_ID --permanent
```

### Contacts

```bash
$GAPI contacts list --max 20
```

### Sheets

```bash
# 创建新电子表格
$GAPI sheets create --title "Q4 Budget"
$GAPI sheets create --title "Inventory" --sheet-name "Stock"

# 读取
$GAPI sheets get SHEET_ID "Sheet1!A1:D10"

# 写入
$GAPI sheets update SHEET_ID "Sheet1!A1:B2" --values '[["Name","Score"],["Alice","95"]]'

# 追加行
$GAPI sheets append SHEET_ID "Sheet1!A:C" --values '[["new","row","data"]]'
```

### Docs

```bash
# 读取（标签页 Doc 返回 "tabs" 数组；单标签和旧版 Doc 也返回 "body"）
$GAPI docs get DOC_ID
$GAPI docs get DOC_ID --tab TAB_ID     # 读取标签页 Doc 的一个标签页

# 创建新 Doc（可选地用正文文本种子）
$GAPI docs create --title "Meeting Notes"
$GAPI docs create --title "Draft" --body "First paragraph..."

# 追加文本到现有 Doc 末尾
$GAPI docs append DOC_ID --text "Additional content to append"
$GAPI docs append DOC_ID --tab TAB_ID --text "..."   # Doc 有多个标签页时 --tab 必填
```

## Output Format

所有命令返回 JSON。用 `jq` 解析或直接读取。关键字段：

- **Gmail search**：`[{id, threadId, from, to, subject, date, snippet, labels}]`
- **Gmail get**：`{id, threadId, from, to, subject, date, labels, body}`
- **Gmail send/reply**：`{status: "sent", id, threadId}`
- **Calendar list**：`[{id, summary, start, end, location, description, htmlLink}]`
- **Calendar create**：`{status: "created", id, summary, htmlLink}`
- **Drive search**：`[{id, name, mimeType, modifiedTime, webViewLink}]`
- **Drive get**：`{id, name, mimeType, modifiedTime, size, webViewLink, parents, owners}`
- **Drive upload**：`{status: "uploaded", id, name, mimeType, webViewLink}`
- **Drive download**：`{status: "downloaded", id, name, path, mimeType}`
- **Drive create-folder**：`{status: "created", id, name, webViewLink}`
- **Drive share**：`{status: "shared", permissionId, fileId, role, type}`
- **Drive delete**：`{status: "trashed" | "deleted", fileId, permanent}`
- **Contacts list**：`[{name, emails: [...], phones: [...]}]`
- **Sheets get**：`[[cell, cell, ...], ...]`
- **Sheets create**：`{status: "created", spreadsheetId, title, spreadsheetUrl}`
- **Docs create**：`{status: "created", documentId, title, url}`
- **Docs append**：`{status: "appended", documentId, inserted_at, characters}`

## Rules

1. **在未先与用户确认的情况下，永远不要发送邮件、创建/删除日历事件、删除 Drive 文件、共享文件或修改 Docs/Sheets。** 显示将要做的事（收件人、文件 ID、内容、共享角色）并请求批准。对于 `drive delete`，优先使用默认回收站（可恢复）而非 `--permanent`。
2. **首次使用前检查认证** — 运行 `setup.py --check`。如果失败，按设置引导用户。
3. **复杂查询使用 Gmail 搜索语法参考** — 用 `skill_view("google-workspace", file_path="references/gmail-search-syntax.md")` 加载。
4. **Calendar 时间必须包含时区** — 始终使用带偏移的 ISO 8601（例如 `2026-03-01T10:00:00-06:00`）或 UTC（`Z`）。
5. **遵守速率限制** — 避免快速连续的 API 调用。尽可能批量读取。

## Troubleshooting

| 问题                                                | 修复                                                                                                                    |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `NOT_AUTHENTICATED`                                 | 运行上面的设置 Steps 2-5                                                                                                |
| `REFRESH_FAILED`                                    | 令牌被撤销或过期 — 重做 Steps 3-5                                                                                       |
| `HttpError 403: Insufficient Permission`            | 缺少 API 范围 — `$GSETUP --revoke` 然后重做 Steps 3-5                                                                   |
| `AUTHENTICATED (partial)` 或 "Token missing scopes" | 新的写入能力（Drive 写入/删除、Docs 创建/编辑）需要重新授权。`$GSETUP --revoke` 然后重做 Steps 3-5 以授予升级后的范围。 |
| `HttpError 403: Access Not Configured`              | API 未启用 — 用户需要在 Google Cloud Console 中启用它                                                                   |
| `ModuleNotFoundError`                               | 运行 `$GSETUP --install-deps`                                                                                           |
| Advanced Protection 阻止认证                        | Workspace 管理员必须把 OAuth 客户端 ID 加入允许列表                                                                     |

## Revoking Access

```bash
$GSETUP --revoke
```
