---
title: "Unbroker — 按姓名或电话从数据经纪商网站移除您的信息"
sidebar_label: "Unbroker"
description: "按姓名或电话从数据经纪商网站移除您的信息"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Unbroker

按姓名或电话从数据经纪商网站移除您的信息。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/security/unbroker` 安装                                                                                                                                                                                                                                                                             |
| 路径     | `optional-skills/security/unbroker`                                                                                                                                                                                                                                                                                                             |
| 版本     | `1.0.0`                                                                                                                                                                                                                                                                                                                                         |
| 作者     | SHL0MS (github.com/SHL0MS)                                                                                                                                                                                                                                                                                                                      |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                                                             |
| 支持平台 | linux, macos, windows                                                                                                                                                                                                                                                                                                                           |
| 标签     | `privacy`, `data-broker`, `opt-out`, `ccpa`, `gdpr`, `security`, `doxxing`                                                                                                                                                                                                                                                                      |
| 相关技能 | [`google-workspace`](../../optional/productivity/productivity-google-workspace.md), [`agentmail`](../../optional/email/email-agentmail.md), [`himalaya`](../../bundled/email/email-himalaya.md), [`scrapling`](../../optional/research/research-scrapling.md), [`osint-investigation`](../../optional/research/research-osint-investigation.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# unbroker

查找某人的个人信息（姓名、地址、电话、电子邮件、亲属关系）在哪些数据经纪商和人物搜索网站上被公开，然后将其移除——在可能的情况下自动完成，仅当网站要求输入 CAPTCHA、提供政府身份证件、拨打电话或发送传真时才引导人工介入操作。支持独立管理多名人员的信息。该技能**不会**绕过反机器人系统，**不会**在未获得已记录同意的情况下对任何人采取行动，也**不会**移除公共记录（选民/房产/法院记录）或由本人控制的账户。

Python CLI（`scripts/pdd.py`）负责管理确定性状态——配置、个人档案与同意书、经纪商数据库、分级规划、台账、草稿、报告、**邮件发送（SMTP）、验证链接轮询（IMAP）以及自主操作队列（`next`）**。你（智能体）则使用原生工具执行扫描与表单操作：使用 `web_extract` 和 `browser_exec` 进行搜索与网页表单填写，使用 `cronjob` 安排定期复查扫描。运行也可以仅从一个电话号码开始（垃圾电话清理），并在执行退出申请的同时一次性提交 FTC“谢绝来电”登记（`dnc`）。

## 自主运行约定

本技能专为**无人值守**运行而设计。在完成信息采集（并记录同意）之后，整个流程中恰好只有两个合法的人工交互节点：（1）信息采集对话本身；（2）运行结束时的一份汇总人工任务清单（`$PDD tasks`）。在这两个节点之间：

- **切勿要求操作员选择配置。** `$PDD setup --auto` 会自行检测可用能力并选择自主程度最高的有效配置。
- **在 `autonomy=full`（默认）模式下，切勿在单次提交前暂停确认**：信息采集阶段记录的同意即代表对 T0–T2 级退出操作的常设授权。唯一的例外是带有 `confirm_first: true` 的操作（`dnc_register` 始终带有此标记，因为信息采集阶段的同意不涵盖该登记注册），此类操作在任何模式下都必须等待操作员确认。（针对谨慎的操作员，`autonomy=assisted` 会在每次提交时设置 `confirm_first`。）
- **切勿因仅限人工处理的任务而中断运行。** 将其记录下来（`record ... human_task_queued --reason "..."`）并继续执行；所有此类任务都会在最终的汇总清单中一次性呈现。
- **通过循环调用 `$PDD next <subject>` 驱动整次运行**——它会返回当前需要执行的精确有序操作（扫描、轮询验证、复查、按父级优先顺序申请退出、将受阻项重新入队）以及人工任务清单。执行每项操作、记录结果、重新运行 `next`，如此重复直到返回 `done_for_now`。随后向用户展示任务清单、生成报告并安排定时任务（cron）。

自主运行绝不可逾越的硬性限制：未记录同意绝不采取行动、不得披露超出 `disclosure_fields` 范围的信息、不得绕过 CAPTCHA 或反机器人验证，并且只有在复查扫描确认后才能标记为 `confirmed_removed`。

## 使用场景

- “把我和我家人的数据从数据经纪商 / 人物搜索网站上删除。”
- “帮我退出数据收集”、“把我从 Spokeo/Whitepages 等网站删除”、“在遭到人肉搜索（doxxing）后清理信息”。
- “设置定期隐私监控”（数据经纪商可能会重新收录个人信息）。
- 检查哪些数据经纪商仍在公开某人的信息及其原因。
- “我的号码一直在接骚扰电话”——以电话号码为起点的清理流程：查找号码在哪些平台被列出、申请退出、将其登记到“谢绝来电”名录（Do Not Call Registry），并按计划定期复查。

## 前置条件

- `python`（仅需标准库；核心引擎无需安装额外包）。
- **可选增强项**（即使不配置这些，本技能也可零配置运行；`setup --auto` 会自动启用检测到的每一项增强能力，并同时从 shell 环境变量和 **`$HERMES_HOME/.env`** 中读取凭据，因此 Hermes 自身工具已加载的密钥无需重复导出——每项增强都能把一类人工任务转化为智能体自动操作）：
  - **云端浏览器（推荐默认选项）：`BROWSERBASE_API_KEY`。** 只要存在该密钥，`setup --auto` 就会自动选用它，这也是预设的基准配置：真实的住宅 IP 云端浏览器**在正常操作中即可通过软性/托管型 CAPTCHA（Cloudflare Turnstile、hCaptcha/reCAPTCHA 复选框）**，从而让这类经纪商网站保持自动化处理（T1），而不会降级为人工任务。这并非 CAPTCHA“破解”——不使用打码平台，也不进行指纹伪造；只有浏览器确实无法通过的交互式/行为类（“硬性”）验证才会回退为人工任务。若未配置该密钥，则会使用普通智能体浏览器，涉及软性 CAPTCHA 的经纪商将降级为 T2（人工处理）。
  - 邮件自动化，提供以下两种方案（分别适用于无密码和存储凭据模式）：
    - **浏览器模式（无需密码）：`setup --email-mode browser`。** 智能体使用 `browser_exec`，通过操作员**已登录的网页邮箱**发送退出/CCPA 申请邮件并打开验证链接。不会存储任何密码凭据。这要求 Hermes 连接到操作员自己已登录的浏览器，**而非**云端浏览器：无头云端浏览器（Browserbase）既没有网页邮箱会话，在网页邮箱以及与会话绑定的经纪商验证页面（例如 PeopleConnect 引导模式）上也会触发 Cloudflare/DataDome 拦截。请通过 CDP 驱动操作员的真实 Chrome 浏览器——运行 `chrome --remote-debugging-port=9222 --user-data-dir="$HOME/.hermes/chrome-debug"`（使用一个仅登录过一次网页邮箱的专用调试配置文件，不要使用 Default 配置文件），并用 `/browser connect` 将 Hermes 的浏览器附加到 `127.0.0.1:9222`。**`$PDD cdp` 可以为你自动启动该浏览器**（它会自动查找 Chrome/Chromium/Brave/Edge，在专用配置文件上以后台分离方式启动并打印 CDP 端点；使用 `--check` 可检测状态，`--print` 可打印启动命令）。详见 `references/methods.md` -> "Browser backends: scan vs execute"。若无法访问收件箱，则回退为生成邮件草稿。
    - **SMTP/IMAP（存储凭据）：`EMAIL_ADDRESS` + `EMAIL_PASSWORD`**（对于非主流邮箱服务商，需额外提供 `EMAIL_SMTP_HOST` / `EMAIL_IMAP_HOST`；gmail/outlook/yahoo/icloud/fastmail 可自动推断）。CLI 通过 `send-email` 发送邮件，并通过 `poll-verification` 读取验证链接。`agentmail` 技能（为每个经纪商使用独立别名）同样适用。
  - Google Sheets 追踪表格：`google-workspace` 技能。
  - 用于处理隐身访问或受 Cloudflare 保护页面的 `scrapling` 技能。

## 运行方式

所有命令均通过 `terminal` 工具执行。在本技能目录下运行：

```bash
PDD="python scripts/pdd.py"
```

引擎会将数据存储在 `$PDD_DATA_DIR`（默认为 `$HERMES_HOME/unbroker`）下，文件权限设为 `0600`。请通过 `terminal` 运行，**不要**使用 `execute_code`（该沙箱会清除环境变量并对输出进行脱敏，导致无法正常读取个人档案）。
## 快速参考

| 命令 | 用途 |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `$PDD setup --auto` | **自主设置**：检测可用能力，选择自主性最高的有效配置（无需提问） |
| `$PDD doctor` | 就绪检查：配置、数据经纪商数量，以及已启用/可用的升级项 |
| `$PDD cdp [--check] [--print] [--port N]` | 通过 CDP 启动/检测操作员的 Chrome 以用于第 2 阶段浏览器 + Webmail（专用调试配置文件；通过 Webmail 发送邮件并处理与会话绑定的验证关卡的可靠方式） |
| `$PDD intake --full-name "..." [--alias ...] [--email ... --phone ...] [--focus-phone ...] [--city --state] [--prior-location "City,ST"] --consent` | 创建已获授权的主体；收集别名 + 多个邮箱/电话 + 过往居住地；输出 `subject_id`。以电话为主导的（骚扰电话）任务可仅从 `--phone` + `--focus-phone`（待清理的号码）开始；若缺少姓名会发出警告，但非必填项 |
| `$PDD next <subject>` | **自主循环驱动器**：当前按优先级排序的 Agent 操作 + 人工处理摘要 + `next_wake_at` |
| `$PDD brokers [--priority crucial]` | 列出寻人数据经纪商数据库（精选列表 + 实时列表） |
| `$PDD refresh-brokers` | 拉取最新的 BADBOOL 寻人列表**以及加州数据经纪商注册表（CA Data Broker Registry）**（缓存过期时 `next` 会自动将其重新加入队列） |
| `$PDD registry [--search NAME]` | 州级注册表覆盖情况（已收录约 545 家加州经纪商；提供佛蒙特州/俄勒冈州/得克萨斯州门户网站）；属于 DROP/电子邮件通道，不参与扫描 |
| `$PDD drop <subject> [--filed]` | **一站式法律手段**：提交一次 CA DROP 请求即可从所有已注册的数据经纪商中删除数据；`--filed` 用于记录已提交状态 |
| `$PDD dnc <subject> [--filed]` | **骚扰电话抑制手段**：将主体的美国个人电话号码登记至 FTC 全国谢绝来电注册表（National Do Not Call Registry）（推销电话将在 31 天内停止，登记永久有效）；`--filed` 用于记录已提交状态 |
| `$PDD plan <subject> [--priority crucial]` | 按数据经纪商列出层级 + 处理方法 + `search_vectors` + 需要披露的确切字段 |
| `$PDD plan <subject> --batch` | **归约视图**：叠加账本状态，按后续操作对数据经纪商分组（unscanned/unsearchable/found/indirect/blocked/in_progress/human/done/not_found；已停业的数据经纪商将被排除并列在 `defunct` 下），折叠归属集群，**按集群父节点优先排序 `found` 项并生成定制的 `parent_playbook`**，最后输出 `next_actions` |
| `$PDD fanout <subject> [--priority crucial] [--size 5]` | 将数据经纪商分批分配给并行的 `delegate_task` 子 Agent（大规模任务自动启用；每批 5 个，8 个及以上会超时） |
| `$PDD record <subject> <broker> <state> [--found true] [--evidence JSON] [--disclosed F --channel C] [--reason "..."]` | 更新账本（经过校验的状态机）；**自动标记 `next_recheck_at`** |
| `$PDD show <subject> <broker>` | 回读案例的已记录状态 + 证据 + 披露日志（以便父 Agent 无需重新推导列表 URL 即可重新验证子 Agent 报告的 `found` 结果） |
| `$PDD send-email <subject> <broker> --listing <url> [--kind ccpa_indirect ...]` | 渲染并记录请求（收件人锁定为数据经纪商自己的地址）。**browser** 模式返回用于通过 Webmail 发送的 `compose` 负载（无需密码）；**programmatic** 模式通过 SMTP 发送 |
| `$PDD verify-link <subject> <broker> --text '<body>'` | **browser 模式**：从你读取的 Webmail 正文中提取数据经纪商的验证链接（经过防钓鱼评分） |
| `$PDD poll-verification <subject> [--broker <id>]` | **programmatic 模式**：轮询 IMAP 获取验证链接（经过防钓鱼评分）；自动推进 `submitted → verification_pending` |
| `$PDD render-email <subject> <broker> --listing <url>` | 仅生成草稿（未配置电子邮件模式时的兜底方案） |
| `$PDD due <subject>` | 复查窗口已到期的案例（定时任务重新扫描队列） |
| `$PDD tasks <subject>` | 一份汇总的人工任务摘要（在运行结束时呈现） |
| `$PDD status <subject>` | Markdown 格式的状态报告 |
| `$PDD report <subject> --sheets` | 生成用于 Google Sheets 追踪表的行数据 |
## 批量操作（两阶段：先全量抓取，再逐一删除）

只要涉及超过两三个数据经纪商，就按 **map → reduce → act** 模式执行，不要按经纪商逐个推进：

- **阶段 1 - DISCOVER（只读、并行、幂等）。** 先抓取*每一个*经纪商并为其记录判定结果（`found` / `not_found` / `indirect_exposure` / `blocked`）。扫描没有副作用，因此可以安全地并行执行和重试。在采取行动*之前*获取完整的暴露图谱，才能启用下文的归属集群去重和优先级排序。**默认方式：由父级直接驱动 `web_extract` 探测**——大多数人肉搜索网站都将姓名/电话/地址结果渲染为静态 HTML，`web_extract` 几秒钟即可读取。仅对少数纯 JS 站点升级使用 `browser_exec`，并且仅将真正需要大量*推理*的工作（大规模同名/亲属消歧）交给 `delegate_task` 子智能体。**不要把一大串待抓取经纪商列表交给浏览器工具集子智能体**——在实战中这种方式反复超时（600 秒，每个仅完成约 5-6 个经纪商且无摘要），因为浏览器导航开销很大；侥幸写入账本的结果成本也比父级直接用 `web_extract` 高出 10 倍。遇到 `blocked`（DataDome/Cloudflare/`antibot`）站点也*不是*子智能体的任务：将其记录为 `blocked` 并重新排队等待隐身/云端浏览器（Browserbase）批次处理。子智能体报告属于自述结果——父级在采信 `found` 之前会重新抓取关键 URL 进行确认（这具有双向校验作用：曾借此发现过一条被父级误判为误报的真实信息条目）。
- **REDUCE - `$PDD plan <subject> --batch`。** 将抓取结果归并为面向阶段的执行计划：按后续操作分组、**合并归属集群**（清除子项的父级删除操作只需 1 个动作，而非 N 个——例如，一次 Intelius/PeopleConnect 屏蔽即可覆盖 Truthfinder/Instant Checkmate/US Search/…），并输出 `next_actions`。只要还有未扫描的项，`phase` 就为 `discover`，否则为 `delete`。
- **阶段 2 - DELETE（串行、不可逆）。** 按**父级优先**的顺序处理归并后的分组：`plan --batch` 会按集群父级优先（子项最多者优先）排列 `found` 分组，并为每个父级生成带有定制有序步骤的 `parent_playbook`——请严格遵循该顺序与步骤（完整方案见 `references/methods.md` → "Ownership clusters - DO PARENTS FIRST"）。先处理集群父级（跳过已覆盖的子项），**在父级确认后重新扫描其下属子项**（它们通常会随之消失），然后处理独立信息条目；针对 `indirect_exposure` 案例发送 CCPA/GDPR 删除个人身份信息邮件（`send-email --kind ccpa_indirect`），并将 `blocked` 延迟至隐身浏览器批次处理。退出（opt-out）流程常会遇到 CAPTCHA、邮件验证循环和会话绑定等问题——因此要**每次一个、谨慎处理**（这与扇出并行相反），但在 `autonomy=full` 模式下不要每次提交都停下来请求许可；在 `assisted` 模式下则逐项确认。当经纪商同时提供删除与屏蔽时（如 Spokeo/BeenVerified），**通常优先选择删除而非屏蔽**——但要遵循记录中的 `deletion.prefer`：**PeopleConnect 是例外**（`prefer: false`），删除你的用户数据会同时清除已设置的屏蔽记录，且无法阻止公共记录重新收录，因此对它应采用“屏蔽并持续维护”的策略。
- **盲退（Blind opt-out）是默认策略，而非兜底方案。** **只要网站提供可用的移除渠道，即使尚未先确认存在收录记录，也应提交退出/删除请求**——该操作仅向经纪商自家的官方渠道披露主体自身的标识信息，因此并不违反最小披露原则。由此得出两条推论：(1) 如果引导式流程匹配邮箱+出生日期+姓名后提示“无结果”，这比任何网页抓取都更是**强有力的 `not_found` 证据**——退出流程本身即可兼作检索；(2) 当表单对自动化极其不友好时（高难度 CAPTCHA、Cloudflare/DataDome、滑动验证滑块），**默认改用经纪商公布的数据权利请求邮箱**（仅提供姓名+州/省+联系邮箱），而不是记录为 `blocked`。CAPTCHA 处理策略：绝不破解或绕过行为验证/令牌/滑块挑战；在主体自己的退出流程中读取静态扭曲文本或简单算术验证码是可以的，但如果提交正确答案后网站仍拒绝整次请求（说明它正在对自动化特征进行指纹识别），则立即停止。第三方/间接记录属于例外情况——在采取行动前仍需先确认。单站点的具体应对方案及元搜索免操作跳过列表见 `references/site-playbooks.md`；完整策略见 `references/methods.md`。
- **PeopleConnect 删除会清空屏蔽（永久规则）。** 对 PeopleConnect 执行*删除（deletion）*操作会清空屏蔽设置，导致主体信息在整个关联集群中重新上架。如果出现“Your deletion request for PeopleConnect.us is Complete”邮件，说明屏蔽已失效 -> **重新执行屏蔽并再次验证** Control 步骤是否显示为“suppressed”。绝不能让该集群停留在“已完成删除”状态（参见 `references/brokers/intelius.json`）。

子智能体报告属于自述结果：父级必须在记录 `found` 以及执行任何删除之前，重新核验关键声明（条目 URL、匹配依据）。

## 操作流程（自主循环）

1. **初始化配置（仅一次，无需提问）。** 运行 `$PDD setup --auto`——它会自动检测环境能力并自行配置最高自主程度的有效组合（存在 `EMAIL_*` 凭据时启用编程式邮件，存在 Browserbase 密钥时启用 Browserbase，存在 `age` 二进制文件时启用加密，以及 `autonomy=full`）。接着运行 `$PDD doctor`，并将就绪状态输出展示给操作员**仅供知悉，而非提问**——随后立即继续执行。可以顺带说明哪些配置能解锁更高自动化程度（例如邮箱凭据），但不要停下来等待。
2. **信息采集与授权确认（唯一一次人工对话）。** 使用 `--consent`（及 `--consent-method`）运行 `$PDD intake ...`。若无授权，引擎将拒绝规划或执行任何操作。在一次对话中收齐所有信息——姓名/别名、当前及过往居住城市、邮箱、电话——这样后续就无需再回来追问。对于加利福尼亚州主体，还需阅读 `references/legal/drop.md`：`next` 会触发一次性的 `drop_submit` 操作，一次性向所有已注册经纪商（约 545 家）提交删除请求，这是杠杆率最高的单一操作。提交完成后运行 `drop <subject> --filed`。对于非加州主体，注册名录部分通过定向 CCPA/GDPR 邮件覆盖（先 `registry --search`，再 `send-email`）；无论哪种情况，人肉搜索网站都会直接处理。
3. **排空任务队列。** 循环执行：

   ```
   while true:
     q = $PDD next <subject>
     if q.actions is empty: break
     execute EVERY action in order; record each outcome via $PDD record
   ```

   `next` 按以下顺序输出动作：`refresh_brokers`（缓存过期）、`fanout_scan`/`scan_inline`（阶段 1 抓取——见第 4 步）、`poll_verification`（进行中的邮件确认）、`verify_removal`（到期的复查）、`optout_web_form`/`optout_email_send`（阶段 2，按父级优先附带剧本步骤）、`indirect_email_send`，以及 `stealth_rescan`。纯人工任务绝不会作为动作出现——它们会汇总在 `q.human_digest` 中。在 `autonomy=full` 模式下，执行动作时不暂停，除非某项动作带有 `confirm_first: true`（该标记在任何模式下都会等待操作员确认）。

4. **扫描（当 `next` 指示执行时）。** 对于 `fanout_scan`：运行 `$PDD fanout <subject>`，并**为每个 `batch` 并行启动一个 `delegate_task` 子智能体，传入该批次预生成的 `brief`**——不要自己串行扫描所有经纪商。对于 `scan_inline`：自己扫描那几个经纪商即可。无论哪种方式，每个经纪商都要按照 `references/methods.md` 的递进阶梯（`web_extract` → `site:` 探测 → `browser_exec` → `scrapling`）跑完**每一个** `search_vectors` 条目；返回 404 视为 INCONCLUSIVE（结论未定，而非 `not_found`）；当设置了 `antibot` 且没有可用隐身浏览器时记录为 `blocked`；在记录前必须确认匹配的是主体本人而非同名者/亲属：`$PDD record <subject> <broker> <found|not_found|indirect_exposure|blocked> --found <bool> --evidence '{"listing_urls":[...]}'`。父级在采信子智能体的关键 `found` 声明前需先进行复核。
5. **退出操作（当 `next` 指示执行时）。** 动作已按父级优先预排序，并附带源自各经纪商记录自身 `optout.playbook` 的 `steps`（经过实地验证；PeopleConnect、Whitepages、BeenVerified、Spokeo 等集群父级拥有经过实时校验的精确流程）。**删除通常优于屏蔽**：当动作带有 `prefer_deletion` 时，请走完记录中的 DELETION 通道，而不仅仅是隐藏条目流程。当动作改为带有 `prefer_suppression` 时（如 **PeopleConnect**——删除会清除屏蔽且无法阻止重新收录），请执行屏蔽流程并保持维护；仅在需要刻意彻底清除数据时才使用其 Delete 按钮。按方式分类处理：
   - **web_form** → 使用 `browser_exec` 驱动 `optout_url`（`new_tab` + `wait_for_load`、`fill_input`、通过 `js()` 点击提交），仅提交 `disclosure_fields` 字段，对确认页面调用 `capture_screenshot()` 截图，然后执行该动作的 `after` 记录命令。剧本末尾可能会包含基于删除权的 `send-email` 跟进——务必执行（实现彻底抹除，而不仅仅是条目屏蔽）。
   - **email** → `$PDD send-email <subject> <broker> --kind <ccpa|gdpr|generic> --to <addr> --listing <url>` 会在同一步完成记录与信息披露（收件人锁定为经纪商记录中声明的地址；`next` 会根据居住地选择类型——绝不为不适用的人主张 CCPA/GDPR）。在 **browser** 模式下，它会返回一个锁定收件人的 `compose` 载荷：通过 `browser_exec` 在操作员的网页邮箱中新建邮件，严格填入 `compose.to` 与 `compose.subject`/`compose.body` 并发送（无需密码）；在 **programmatic** 模式下，它会通过 SMTP 发送。当人工门槛较高的表单（电话回拨/政府证件）所在经纪商同时提供删除邮箱时，`next` 还会将其路由至删除邮箱——即**救援通道（rescue lane）**（经验证的 Whitepages 模式）。仅生成草稿的模式则回退到 `render-email` 并在摘要中登记一条待办。
   - **captcha** → 软性/托管型验证挑战会在默认云端浏览器上自动通过（按正常流程继续即可）；无法通过的硬性交互式/行为类挑战则记录为 `human_task_queued` 并附上原因（`blocked` 案例会重新扫描、重新定位条目并重新将退出操作入队）。绝不使用打码/代解服务。
   - **没有删除邮箱的 phone_callback / account / gov_id / fax / mail / voice (T3)** → 绝不作为智能体动作；`next` 已将其路由至人工摘要。按如下方式记录：`$PDD record <subject> <broker> human_task_queued --reason "..."`。
6. **核验（当 `next` 指示执行时）。** 在 **programmatic** 模式下，`$PDD poll-verification <subject>` 会通过 IMAP 查找已送达的确认链接（经过反钓鱼评分并自动推进状态）。在 **browser** 模式下，在操作员的网页邮箱中打开经纪商的确认邮件，并运行 `$PDD verify-link <subject> <broker> --text '<body>'` 对链接进行评分。无论采用哪种方式，都必须**在同一个浏览器中打开该链接**（部分经纪商会将验证会话绑定到打开它的浏览器上），走完流程，然后记录为 `awaiting_processing`。只有当复核扫描确认条目确实消失时，才能标记为 `confirmed_removed`——绝不能仅凭提交流程自身的确认页面就下定论。
7. **收尾（每次运行一次）。** 当 `next` 不再返回动作时：如果 `$PDD tasks <subject>`（汇总的人工任务摘要）非空则展示给用户，然后输出 `$PDD status <subject>`；如果启用了 Sheets 追踪表，则通过 `google-workspace` 技能追加 `$PDD report <subject> --sheets` 的行数据。
8. **调度下次唤醒。** `next` 会返回 `next_wake_at`（最早到期的复查时间）。创建一个 `cronjob` 来为该主体重新运行本技能的循环（提示词类似：_“为 &lt;subject_id> 运行 unbroker 循环：`$PDD next` 并执行所有操作”_）。处理窗口期、验证轮询以及重新出现排查都通过同一个队列流转，因此案件能在无需人工干预的情况下持续推进。

## 骚扰电话清理（号码导向运行）

持续接到骚扰电话的号码几乎总是被发布在人肉搜索网站上——潜在客户买家（lead buyers）正是从那里获取号码的。沿用同一套引擎，但从号码切入：

1. **从号码开始采集信息。** `$PDD intake --phone "+1-555-0100" --focus-phone "+1-555-0100" --full-name "..." --email ... --consent`。`--focus-phone` 用于标记正在清理的目标号码：它会被加入检索向量，并成为所有退出表单所披露的 `phone` 字段（替代 `phones[0]`）。扫描本身并不强制要求提供姓名——电话/邮箱/地址向量仍会运行，而没有可执行向量的经纪商会被归类为 `unsearchable`（排除在抓取之外，绝不会卡死循环）——但在采集阶段仍应收集完整姓名与联系邮箱：所有退出表单和法律请求都需要这些信息。
2. **循环机制保持不变。** `$PDD next <subject>` 驱动同样的抓取 / 退出 / 复查队列；反向查号网站（在现存的精选记录中，有 14 家声明了 `by: phone`；另有 5 家精选经纪商已停运——域名失效，已从规划中排除）会使用电话向量进行扫描，复查计划则会持续监控该号码是否重新上架（按主体的 `rescan_interval_days` 设置执行）。
3. **DNC 一次性登记。** 对于美国个人号码，`next` 还会触发一次 `dnc_register`：即 FTC National Do Not Call Registry（美国联邦贸易委员会全国谢绝来电登记，免费、永久有效，推销电话会在 31 天内停止；每次最多可登记 3 个号码，每个号码一封确认邮件——需在 72 小时内打开每个链接）。`$PDD dnc <subject>` 会打印具体步骤；`$PDD dnc <subject> --filed` 用于记录已提交，而 `$PDD dnc <subject> --declined` 则用于在不虚报已提交的情况下让主体退出该流程。该动作仅在号码导向运行（`--focus-phone`）且为 NANP 号码时触发，并且始终带有 `confirm_first`——信息采集授权仅涵盖从经纪商移除，并不涵盖向新名录机构披露信息。DNC 只能阻止合法的电话推销员，无法阻止诈骗分子——从经纪商处移除信息才是切断潜在客户名单的根本手段，因此两者都要做。
## 常见陷阱

- **绝不披露超过数据经纪商已展示范围的信息。** 仅提交 `disclosure_fields`。引擎绝不会主动提供 SSN/身份证件号码；你也绝不应这么做。
- **未获授权，绝不操作。** 引擎会强制执行此规则；请勿绕过该限制去“调查”第三方人员。
- **`send-email` 具有幂等性且受速率限制。** 它会拒绝重新发送状态已为 `submitted` 或更后阶段的案例（仅在确实需要重发时使用 `--force`），且 SMTP 发送受 `email_min_interval_seconds`（默认 20 秒）的节流控制并带有重试/退避机制。不要为了“保险起见”而循环调用——SMTP 交接成功并不等同于成功送达；到期队列的重新扫描才是真正的确认依据。
- **账本写入受锁保护。** 并发运行（定时任务与手动运行）会安全地串行执行；如果遇到锁超时，说明另一次运行正在写入中——请等待其完成，切勿手动删除 `.lock` 文件。
- **全自动 ≠ 临场发挥。** 全自动运行意味着在步骤之间不再_询问_用户，但绝不会放宽任何安全校验。如果数据经纪商在流程中途索取超出原定 `disclosure_fields` 范围的信息，请中止该案例并将其加入人工队列（`human_task_queued --reason`），切勿自行决定披露额外的 PII。
- **不要在运行过程中提问打断执行。** 配置选择由 `setup --auto` 负责；仅需人工处理的事项会归入摘要。运行途中唯一合理需要询问的情况，是缺少会阻塞扫描的身份信息（例如完全没有提供城市信息）——而这些本应在信息采集（intake）阶段就收集完毕。
- **调用 `pdd.py` 时请使用 `terminal`，而非 `execute_code`**（密钥擦除与输出脱敏会破坏其正常运行）。
- **档案默认以明文存储**（JSON 格式，位于 `HERMES_HOME` 下，权限 `0600`）。如需静态加密，请运行 `$PDD setup --encryption age`——它会生成本地 `age` 密钥并加密档案与账本（审计日志仅记录字段名称，保持明文）。该机制主要防范意外泄露、备份外泄或误提交，而非防备整个 `HERMES_HOME` 目录被完整读取；如需真正的密钥隔离，请将 `PDD_AGE_IDENTITY` 设置到独立卷中。`$PDD doctor` 会显示加密是否_真正_启用（而不仅仅检查 `age` 是否已安装）。
- **“在免费搜索中隐藏” ≠ 已删除。** 只有在核实记录确实已被彻底移除后，才可标记为 `confirmed_removed`；付费层级仍保留数据的情况请在报告中注明。
- **软性验证码默认会自动通过；切勿硬刚复杂验证码。** 默认的云端浏览器在正常操作下会自动通过托管/软性人机验证（这类数据经纪商仍属于 T1）。对于确实无法自动通过的复杂交互式验证码，请记录 `human_task_queued --reason "..."`，将其挂起为一项常驻摘要任务（标记为 `blocked` 的案例会重新扫描、重新定位记录并重新排队发起退订）——绝不要使用第三方打码服务或指纹伪造。
- **数据经纪商页面会发生变化。** 如果某个流程中断，请执行 `$PDD record ... blocked` 并在 `references/brokers/` 中将对应的数据经纪商文件标记为需要重新验证，切勿盲目猜测。
- **提交前请核验未经实地验证的记录。** 标记为 `confidence: auto` 的记录来自对 BADBOOL 的解析（请阅读 `optout.notes`/`optout.links`，确认真实的退订 URL）。标记为 `confidence: documented` 的记录（若干人物搜索网站）附带了官方公布的正确退订 URL，但**尚未**经过实地验证（它们会对数据中心 IP 返回 403），因此首次使用时需通过操作员的住宅网络浏览器确认实际流程，随后设置 `last_verified`。经过实地验证的精选记录（不含 `confidence` 字段，例如集群父节点）其操作机制已经核查，具有更高优先级。

## 验证

- `scripts/run_tests.sh tests/skills/test_unbroker_skill.py`（隔离环境；无需联网），或使用无依赖运行器 `python tests/skills/test_unbroker_skill.py`。
- 空运行（Dry run）：执行 `$PDD setup --auto && $PDD doctor && SID=$($PDD intake --full-name "Test Person" --email t@example.com --consent | python -c 'import sys,json;print(json.load(sys.stdin)["subject_id"])') && $PDD next "$SID"`，并确认输出的就绪状态摘要及有序操作队列。
