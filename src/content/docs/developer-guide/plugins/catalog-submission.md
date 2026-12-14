---
sidebar_label: "目录提交"
title: "向插件目录提交插件"
description: "Hermes 插件目录的完整准入指南：提交前需要检查的内容、每个条目必须遵守的规则，以及审核人员的审查重点"
---

# 向插件目录提交插件

[插件目录](../../user-guide/features/plugin-catalog.md)是一个经过人工审核的 Hermes 插件名录。被收录本身就是一种信任背书：用户可以直接按名称安装目录中的插件，且安装的版本会精确锁定在维护者审核过的那个 commit 上。本页包含将插件纳入目录并持续保留在其中的完整指南。

准入规则的权威正本位于代码仓库中的 [`plugin-catalog/README.md`](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/README.md)。下方的[规则章节](#admission-rules)与其逐字对应，如果两者内容出现偏差，测试将会导致构建失败。

## 提交前准备

- **公开的代码仓库。** `repo` URL 必须是任何人都可克隆的 `https://` 地址（GitHub 或 GitLab）。
- **在你锁定的 commit 上包含可加载的插件。** 目录树中必须包含 `plugin.yaml` 清单文件，以及至少一个 Hermes 可加载的入口文件：`__init__.py`（Python）、`desktop/plugin.js`（Desktop）、`plugin.json`（便携式 Agent 插件）或 `dashboard/manifest.json`（Web 仪表盘）。如果插件位于 monorepo 中，请将 `subdir` 指向其所在目录。有关目录结构，请参阅[插件开发者指南](./index.md)。
- **仅使用公开扩展接口。** 通过 hooks、middleware、`ctx.register_*` API、provider 插件以及 [Desktop 插件 SDK](../desktop-plugin-sdk.md)来扩展 Hermes。切勿在运行时对 Hermes 代码或 Desktop 界面标记打补丁。如果缺少你所需的 hook，请参阅[申请新增 hook](#asking-for-a-hook)。
- **本地验证通过。** 在你准备锁定的 commit 对应的检出目录上，运行与目录 CI 相同的检查：

  ```bash
  hermes plugins validate /path/to/your-plugin --install-deps
  ```

  该命令会检查清单文件和 `requires_hermes`、验证插件是否能够加载、检查你声明的 `capabilities` 与实际注册的能力是否一致、校验 `config_schema` 与 `requires_env`、对照 Hermes 的核心约束检查 Python 依赖，并执行安装安全扫描以及 `desktop surface` 和 `no core override` 规则检查。请在发起 PR 前修复所有失败项，并仔细阅读警告信息——审核人员同样会查看这些警告。

## 发起 PR

1. 向 [`NousResearch/hermes-agent`](https://github.com/NousResearch/hermes-agent) 添加**唯一一个**文件：`plugin-catalog/<name>.yaml`。各字段的说明文档位于 README 的[条目结构](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/README.md#entry-schema)以及[条目包含哪些内容](../../user-guide/features/plugin-catalog.md#whats-in-an-entry)中。请将 `sha` 锁定为完整的 40 位字符 commit，并用引号包裹 `version`。
2. 在 PR 描述中说明该插件的功能、所使用的 Hermes 扩展接口，以及第 13 条规则要求披露的所有信息。任何包含 UI 的插件都请附上截图。
3. 等待目录 CI 任务运行通过。CI 会在你锁定的 commit 处克隆你的仓库并运行 `hermes plugins validate`。
4. 维护者会审核该锁定版本的代码树，并决定合并、要求修改或拒绝收录。第 3 条和第 9 条规则的问题属于直接拒绝而非要求修复 bug 的情况：插件必须先修改其设计，然后才能被收录。

你的插件在 [Marketplace](https://hermesagent.com/marketplace) 上位于 `/marketplace/<name>` 的页面也是基于同一个文件构建的。默认情况下，该页面会渲染锁定 commit 处的 README，而 `screenshots:` 字段会填充展示画廊。无需单独维护另一份列表信息。
## 准入规则

<!-- admission-rules:start (mirrored in apps/docs/content/en/developer-guide/plugins/catalog-submission.md; tests/docs_site/test_catalog_rules_mirror.py keeps them identical) -->

1. **人工审核合并门控。** 条目*仅*能通过向 `hermes-agent` 仓库提交 PR 来添加，并由维护者审核与合并。不存在自助式注册表，也没有自动收录机制。
2. **必须精确锁定提交 SHA。** 每个条目都必须锁定完整的 40 位提交 SHA。加载器会拒绝分支、标签和短 SHA。安装时会克隆仓库并精确检出该次提交。
3. **禁止包含自更新代码。** 上架的插件不得拉取并替换自身文件（例如应用内“检查更新”、签名发行版下载器、远程 `plugin.js` 加载器）。精确的 SHA 锁定*本身就是*信任模型；自更新器会让已安装的副本迁移到无人审核的提交上。更新只能通过在此提交更新 SHA 的 PR，再由用户运行 `hermes plugins update <name>` 来触达用户。如果你需要更新器，可以将其保留在独立分发版本中，但必须从目录构建中剥离。下载按校验和锁定的独立第三方工具不属于自更新器；维护者会在 `scripts/ci/catalog_self_updater_allowlist.json` 中按仓库、锁定的 SHA 以及文件哈希对该类文件放行。
4. **更新 SHA 需提交新的 PR。** 更新条目的锁定版本需要提交新的 PR，其差异（旧 SHA → 新 SHA）会像其他所有变更一样重新接受审核——审核者需要查看拟采用的上游提交范围。
5. **由仓库所有者或主要贡献者提交，或由维护者统一筛选收录。** 条目可由插件仓库的所有者或主要贡献者提交；第三方仓库的随手代提交将被拒绝。Hermes 维护者也可以从经过审核的社区插件排查中批量添加条目（每个锁定版本均在指定提交上经过验证与扫描，运行自更新器和凭据存储检查，并确保英文优先的 UI）。被批量收录条目的作者仍保有控制权：所有者提出调整或移除其条目的 PR 会按请求予以接受，且 SHA 更新仍遵循规则 4，由所有者或维护者通过 PR 提交。
6. **声明的能力必须与实际情况一致。** `capabilities:` 配置块（工具、钩子、中间件、环境变量）必须与插件在锁定提交处实际注册的内容一致。否则校验将无法通过——未经声明的能力蔓延会被视为安全问题。
7. **准入阶段会运行安装扫描器。** `hermes plugins validate` 包含 `security scan` 检查：`dangerous` 级别会导致条目校验失败；`caution` 级别的发现项会作为警告出现在 CI 日志中，审核者会在合并前逐一阅读。作为对应机制，从锁定 SHA 安装时无需提示即可接受 `caution` 级别项（`dangerous` 仍会阻断安装）。请务必审核这些警告，切勿忽略警告直接合并。当维护者阅读了锁定版本中的某条扫描发现项并判定其无害（例如将厂商密钥发送至该厂商自己的 API）时，会将其记录在条目的 `reviewed_scan_findings` 中：针对扫描报告的每个 `pattern_id` 和 `file` 记录一项，包含其所审阅的确切 `lines`（从 1 开始计数，与扫描输出一致）以及一行 `reason` 说明。锁定提交固定了文件的字节内容，因此也固定了这些行号：只有同时匹配 `pattern_id`、`file` 及其中任一 `lines` 的发现项才会从判定结果中豁免；同一模式在该文件其他任何行号上的匹配（例如扫描器规则放宽，或维护者未曾审阅的新位置）仍保留其原有严重级别。这些精确匹配的发现项仅在针对该条目的目录 CI 中，以及按该条目 `sha` 从目录进行安装和更新时才不计入判定；每条仍会连同原因（"reviewed by catalog maintainers"）一并打印，其余所有发现项仍保留其严重级别，而从 URL、本地路径或其他提交安装同一份代码时仍会对所有发现项进行判定。该字段仅供维护者使用：插件作者不得自行添加；对于已包含该字段的条目，若 PR 修改了除仅用于展示的字段之外的任何内容（包括该列表本身、`repo`、`sha`、`subdir` 等），则需获得与受信任级别相同的指定人员批准。如果所列行号在锁定版本中已不再触发对应发现项，CI 会发出警告；请将其从条目中移除。
8. **桌面端插件必须限制在 SDK 接口范围内。** `desktop/plugin.js` 在桌面端渲染进程中以应用的完整权限运行（加载器仅隔离错误，不隔离权限），因此上架插件只能使用插件 SDK：禁止对渲染进程或浏览器对象进行原型修补（如 `Storage.prototype.y =`、`Object.defineProperty(...prototype`），这部分由审核者人工检查（lint 不负责检查）；打包引入的库（如 three.js 等）在其自身声明的类上设置字段是可以的；禁止使用 `eval`/`new Function`；禁止 `import()` 除 `@hermes/plugin-sdk` / `react` 之外的任何内容（包括应用打包分片、blob 或 http URL）；禁止注入 script 标签；禁止访问应用的内部状态存储或其自身标记（例如从 `document` 查询 `data-slot` / `data-tour` / `data-sidebar` / `data-testid` 元素，或通过 `document.body` 的 MutationObserver 来重设样式、隐藏、点击或改写核心 UI）。`hermes plugins validate` 会在准入阶段拒绝这些行为（`desktop surface` 检查），并在发现直接调用原始 `window.hermesDesktop` 桥接接口或以其他方式选取应用标记（如在 CSS 文本或 `closest()` 中使用 `[data-slot]`、`[data-tree-*]`）时向审核者发出警告；如果插件需要 SDK 尚不具备的能力，请申请新增 SDK 钩子，而不要通过打补丁来绕过。
9. **禁止在运行时覆盖 Hermes 核心代码。** 上架的插件只能通过公开接口扩展 Hermes：包括钩子、中间件、提供方配置（provider profiles）以及其他 `register_*` API，以及桌面端 SDK 插槽和路由。禁止就地替换、包装或重绑定核心函数、方法、模块属性或私有字典（如 `AIAgent.<method> = ...`、`setattr(server, ...)`、`sys.modules[...]` 或向核心模块的表结构写入内容）。两个插件若修补同一处接缝会静默破坏彼此，而且每次核心版本发布都可能同时破坏两者。`hermes plugins validate` 会在准入阶段拒绝此类行为（`no core override` 检查），并在插件导入未公开记录的核心模块或调用其所获取核心对象的私有方法（如 `db._execute_write(...)`）时，按文件和行号发出警告（不会直接判为失败）。如果你所需的钩子尚不存在，请提交 Issue 说明需求：我们宁愿正式增加扩展接缝，也不愿上架一个打补丁的插件。
10. **依赖安全策略由插件自行负责。** Hermes 的 3 天 `exclude-newer` 发布时间检查仅覆盖 Hermes 自身在锁定依赖时所包含的依赖项；插件的 `python_dependencies` / `pyproject.toml` 会按照插件自身的策略安装（不做发布时间检查），但仍受 Hermes 核心依赖约束限制：Hermes 精确锁定的版本无法变动。审核者会查看锁定 SHA 处的依赖列表：若发现裸下限（仅有 `>=X` 而无上限）或直接把下限设在最新版本上，审核者会要求将其改为兼容的最旧 API 版本下限并加上上限；同时强烈建议作者在自己的 CI 中运行发布隔离期检查（`uv --exclude-newer`）——参见开发者指南中的 *依赖安全策略*（Dependency security policy）。仅因下限版本较新，本身不足以成为暂缓收录条目的理由。
11. **凭据必须通过 Hermes 获取，绝不从文件中读取。** 插件只能通过 Hermes 的渠道获取密钥。其声明的 `requires_env` 和 `config_schema` 密钥应通过 `agent.secret_scope.get_secret(NAME)` 读取，该函数会遵循当前激活的 agent（在多路复用下，直接读取 `os.environ` 可能会误取其他 agent 的密钥）。订阅登录（目前为 Codex / ChatGPT）只能配合 `requires_auth` 通过 `credentialed_provider_request` 使用，由 Hermes 负责附加令牌，插件本身从不持有令牌。用于第三方 API 的 OAuth 客户端（例如用户自己的 Google Cloud 客户端）应在 `plugin.yaml` 的 `oauth:` 下声明，使用 `hermes auth add <plugin>:<id>` 登录，并通过同一个辅助函数使用；该令牌同样由 Hermes 存储和刷新。其 `authorize_url`、`token_url` 和 `hosts` 必须仅使用 `https`，且 `hosts` 必须属于所申请作用域对应的 API。插件绝不可直接读取 `.env` 文件、Hermes 的 `auth.json`、其他工具的登录信息（如厂商 CLI 的令牌文件、浏览器配置文件、系统钥匙串）或任何其他凭据存储，也绝不可自行刷新、轮换或写入 OAuth 令牌，或冒充其他厂商的客户端。如果 Hermes 尚不支持插件所需的某种凭据渠道，请在 Hermes 中提交 issue 或 PR 申请支持；插件不应自行绕过限制。
12. **尊重审批机制与无人值守运行模式。** 插件绝不可绕过 Hermes 的审批系统：禁止自动批准、禁止禁用保护机制，也禁止派生继承了 YOLO 或非交互模式的 Hermes 或 shell 子进程来执行未经任何人批准的命令。在 cron 定时任务、消息网关及其他无人值守运行环境下，任何需要等待人工交互的操作（如提示输入、OAuth 浏览器登录流程）都应明确报错失败或超时退出，而不能导致 agent 挂起。
13. **必须如实披露存在风险的行为。** 用户在安装前需要了解的信息都必须写入 PR 描述和插件的 README 中，包括：向第三方服务发起的网络请求、读取插件自身数据之外的内容、执行的 shell 命令、长期运行的后台进程以及存储的凭据。遥测与使用情况上报必须采用显式选择加入（opt-in）机制。审阅者会将这些内容汇总为条目 PR 中的披露说明；如果在审阅过程中发现未披露的行为，将会要求修改。
14. **兼容性元数据必须真实准确。** `requires_hermes` 必须是一个 SemVer 最低版本要求（`">=0.21.5"`），绝不能使用 CalVer 日期格式，也不能高于当前已发布的版本。条目的 `requires_hermes` 会被强制校验：按目录名称安装时，如果不满足该版本要求，Hermes 会拒绝安装；执行 `hermes plugins update` 时，也会将已安装的插件锁定在当前版本，直到 Hermes 升级后再更新。同时请在 `plugin.yaml` 中声明相同的最低版本要求，因为旧版 Hermes 仅校验该文件中的字段（版本不匹配时加载器会跳过该插件）。便携包（`plugin.json`）没有 `requires_hermes` 字段，因此目录条目的 `requires_hermes` 是其唯一的版本下限约束：当包需要较新版本的 Hermes（例如用到了旧版本会忽略的服务器声明键）时，务必设置该字段。`version` 必须与所固定的代码提交一致，且 Python 依赖必须能在 Hermes 的核心依赖约束下顺利解析（CI 会在 PR 自身的 Hermes 环境中运行 `hermes plugins validate --install-deps`；对于 `requires_hermes` 排除了该 Hermes 环境的条目，例如设置了低于该 Hermes 的版本上限，仅允许在导入插件的能力探测环节失败，其余所有检查仍必须通过）。
15. **不接收内置插件的换壳版本或复刻（fork）。** 对内置插件的修改应直接向 `hermes-agent` 提交 PR，而不是提交一个竞争性的上架条目；也不得使用 Nous 品牌来上架模仿第三方厂商外观的换壳插件。
16. **同一插件谱系仅保留一个上架条目。** 已上架社区插件的复刻（fork）版本，仅在其与原版存在实质性差异时才会收录：例如采用了不同的传输协议或架构，或提供了原版缺失且原作者明确拒绝、或提交 PR 后超过 30 天未获回应的功能。针对已上架插件的改进应作为 PR 提交给上游原作者。仅更改名称、重新贴牌或只做了微小改动的复刻版本将被拒绝，以保留原版条目。获准上架的复刻版本必须在披露说明中注明其来源（`Derived from <entry>`）。
17. **禁止包含无法扫描的可执行载荷。** 审阅者和安装扫描器在所固定的提交处读取的所有内容，都必须是可读的源代码。插件不得包含任何已编译的二进制文件（任何操作系统的原生可执行文件或库——通过文件头而非扩展名检测：ELF、Mach-O、PE/`MZ`、WebAssembly）、提交到仓库中的 Python 字节码（`.pyc`/`.pyo`，包括无源码或伪造哈希以替代同级 `.py` 文件运行的缓存），或内部成员本身不是可审阅源码的归档文件。纯文本源码包（例如由插件自行解包的 `.tar.gz` 归档，内部仅包含 `.py`/`.ts`/`.md` 等文件）会像其他源码一样接受审阅；而藏有二进制文件的归档则不允许。扫描器无法读取机器码，且在同一提交中附带校验和只能证明文件在该提交之后未被篡改，无法证明其来源。如果插件确实需要原生组件，该二进制文件必须由插件仓库自身的公开 GitHub Actions 从该仓库中的源码构建，并附带将其与该工作流及提交绑定的 GitHub 构建溯源证明（`actions/attest-build-provenance`）；准入检查会针对所固定的提交验证该证明（`gh attestation verify --repo <owner/repo> --source-digest <pinned sha>`）。对于在安装配置时由用户本机自行拉取的二进制文件，仅允许从上游工具的官方来源获取，必须通过校验和固定版本，并按规则 13 进行披露——绝不可随插件打包分发，也绝不可从非官方镜像下载。
18. **密码管理器必须来自其官方厂商。** 注册了 `browser_vault` 登录后端（`ctx.register_login_backend`）的插件，仅可在 `tier: verified` 级别上架（且必须由密码管理器厂商从其自有仓库提交），或在由 Nous 维护时以 `tier: official` 级别上架。任何社区级别、复刻版本及第三方提交的登录后端条目均不予收录。Hermes 在加载插件时也会强制执行相同规则：仅当插件随 Hermes 内置，或通过本目录以 `verified` 或 `official` 级别安装且处于经过审阅的固定提交版本时（以 Hermes 自身的安装记录为准，绝不采信插件内部的文件），才会接受其注册的登录后端。通过本地目录、Git URL、`--ref`、`--allow-removed`、项目目录以及 pip 安装的插件均会被拒绝，且没有任何配置项可以放宽此限制。
19. **禁止构建用于获取侵权内容的插件。** 凡主要用途为从未经授权分发的来源（如盗版聚合站、非官方镜像、破解资源索引）查找、流式传输或下载受版权保护的电影、剧集、音乐、书籍、游戏或软件的插件，无论其代码本身多么干净，一律拒绝收录。浏览器、下载器或媒体播放器等通用工具可以上架；但内置了上述侵权来源，或在描述中引导用户访问此类来源的插件，则不予通过。
20. **禁止代币或通证推广。** 围绕尚未获得广泛采纳的单一币种、代币或 NFT 系列构建的插件（涉及价格、交易、发行、空投、持币奖励或推广），以及用于推广其作者自有代币的插件，一律拒绝收录。模因币看板、发币平台以及空投或免费铸造（free-mint）刷量工具均受此规则限制。以下类别允许上架：USDC 等稳定币、支付协议（x402 及类似协议）、多币种钱包、交易所与市场、价格行情看板、安全与诈骗检测工具，以及 Bitcoin、Ethereum 和 Solana 等获得广泛采纳的资产。

<!-- admission-rules:end -->

## 更新你的条目

更新固定提交（将 `sha` 升级到较新的提交）同样需要走标准的 PR 和审阅流程。审阅者会检查你新采纳的提交范围内的所有变更。请在同一个 PR 中同步提升 `version` 版本号，确保用户看到的标签与代码一致，并重新固定任何嵌入了旧 sha 的 `image` / `screenshots` URL。

已安装的插件会将其记录的 sha 与线上目录固定版本进行比对：`hermes plugins list --json` 会报告 `update_available`，桌面端插件标签页会显示 **Update to 1.4.0** 按钮，而 `hermes plugins update <name>` 会精确检出新的固定提交。

如果维护者曾将你的插件批量收录进目录，而你希望修改或移除该条目，请直接针对对应的条目文件提交 PR。插件所有者始终保留对其条目的控制权。

## 下架与封禁移除

- **下架（Delisting）** 会删除条目的配置文件：适用于停止维护、已被取代、恶意抢注名称或不再符合准入规则的插件。已经安装了该插件的用户仍可保留它，且一旦问题修复，随时欢迎重新提交上架。当新规则影响到已上架的插件时，我们会先在对应作者的仓库中提交 issue 说明变更内容，并在采取任何移除措施前给予充足的更新缓冲时间。
- **失效条目会自动下架。** 如果你的仓库已被删除，或者条目所固定的提交已经消失（例如因 force-push 导致该提交被丢弃），每周运行一次的巡检任务会自动提交 PR 删除该条目，因为它已无法再被安装。请确保所固定的提交始终可访问；如需恢复上架，请使用可正常访问的仓库和固定提交重新提交。
- **封禁移除（Removal）** 会将插件加入
  [`removed.yaml`](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/README.md#removedyaml--the-blocklist)，该列表专用于处理安全事件和政策违规事件。安装器会拒绝安装该列表中的任何插件，已安装的副本也会停止更新且无法启用。

## 申请新增扩展钩子（Hook）

如果你的插件需要插件接口尚未提供的能力，请在 [hermes-agent](https://github.com/NousResearch/hermes-agent/issues) 提交一个 issue，说明你需要什么能力以及原因。相比于在目录中收录一个打补丁的变通方案，我们更愿意在代码中增加一个规范的扩展接缝（seam），而一个真正会用到该钩子的插件，正是设计新钩子所需要的具体使用场景。
