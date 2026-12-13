---
sidebar_position: 13
sidebar_label: "插件目录"
title: "插件目录"
description: "通过经过审核的一键安装插件，为 Hermes 赋予全新能力"
---

# 插件目录

插件目录是一个经过人工审核、精心整理的 Hermes 插件索引，您只需一条命令即可按名称安装：

```bash
hermes plugins install <name>
```

您可以在 **[Hermes Marketplace](https://hermesagent.com/marketplace)** 上浏览该目录，其中包含搜索、分类、等级标签（Official / Verified / Community）以及每个条目的安装按钮或 CLI 命令。每个条目在 `/marketplace/<name>` 都拥有独立页面，展示插件描述、固定的 commit、可选截图、对应审核 commit 的 README，以及同一维护者的更多插件。Marketplace 读取相同的目录文件，因此合并 PR 是更改上架信息的唯一途径。

该目录是对现有[插件系统](plugins.md)的补充，而非替代。您从目录中安装的任何内容在底层都是普通插件；目录只是在此之上增加了发现和审核层。

在桌面端引导配置（onboarding）过程中，设置向导也可以通过审批卡片提供目录插件和技能。只有当您点击“安装”（Install）时，每一行对应的项目才会安装到您的 `default` 智能体中，且安装版本正是本页所述的已审核 commit。

## 条目包含哪些内容

每个目录条目都是 hermes-agent 仓库中 [`plugin-catalog/`](https://github.com/NousResearch/hermes-agent/tree/main/plugin-catalog) 目录下的一个小型 YAML 文件，用于声明以下字段：

| 字段              | 含义                                                                                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`            | 传递给 `hermes plugins install` 的目录键名                                                                                                                                                           |
| `description`     | 显示在卡片上和安装提示中的单行摘要，包含任何审核者的披露说明                                                                                                                                         |
| `repo`            | 插件的公开 Git 仓库                                                                                                                                                                                  |
| `sha`             | 经过审核的**精确 40 位十六进制 commit** —— 安装时会检出该固定版本，而非分支最新提交                                                                                                                  |
| `subdir`          | 针对 monorepo 仓库，插件在仓库内的路径 —— 必须为匹配 `[A-Za-z0-9._/-]+` 的纯相对路径（不允许 `..`、`.`、空路径段、绝对路径或反斜杠形式）（可选，默认为仓库根目录）                                    |
| `tier`            | `official`（由 NousResearch 维护）、`verified`（经 Nous 团队核实，确认来自对应产品所属的知名公司）或 `community`。仅 Nous 维护者可设置 `official` 或 `verified`                                       |
| `category`        | 浏览分类栏：`desktop`（默认）、`memory`、`platform`、`web`、`tools`、`voice`、`automation`、`models` 或 `general`                                                                                    |
| `maintainer`      | 插件的所有者                                                                                                                                                                                         |
| `capabilities`    | 声明的工具、钩子（hooks）、中间件以及所需的环境变量                                                                                                                                                  |
| `requires_hermes` | 最低 Hermes 版本要求，例如 `>=0.19`（可选）。此要求会被强制执行：在较旧版本的 Hermes 上安装将被拒绝，并提示所需版本；运行 `hermes plugins update` 时也会保留当前已安装版本，直到您更新 Hermes 为止。`search` 和 `info` 仍会列出该条目，但会标注需要更新版本的 Hermes |
| `platforms`       | 操作系统限制，留空表示支持所有平台（可选）                                                                                                                                                           |
| `title`           | 卡片上显示的友好名称，例如 `NVIDIA App`（可选；默认与 `name` 相同）                                                                                                                                  |
| `onboarding`      | 设为 `true` 时，会在桌面端引导配置卡片上（托管连接器旁）针对其列出的平台推荐该插件。精选限制：仅限 official 或 verified 条目（可选，默认为 `false`）                                                 |
| `default`         | 设为 `true` 时，会在每个 Hermes 主目录中安装并启用该插件一次：在安装结束时（对于 Desktop、Docker、Nix 和 Termux 则在首次启动时）、在插件成为默认项之后执行 `hermes update` 时，以及创建智能体时。用户将其移除或禁用后状态会保留。仅限 official 或 verified 条目；当 `security.allow_lazy_installs` 关闭时不会拉取任何内容（可选，默认为 `false`） |
| `docs_url`        | 外部文档链接（可选）                                                                                                                                                                                 |
| `known_issues`    | 在安装提示中显示的简短说明，例如不支持某种安装模式。仅作提示信息之用，绝不会阻止安装（可选）                                                                                                         |
| `version`         | 所固定 sha 的人类可读标签，例如 `"1.4.0"`；在 CLI、目录卡片以及桌面端的 **Update to** 按钮上显示为 `1.4.0 @ abcd1234`（可选，仅用于展示）                                                           |
| `image`           | 目录卡片的横幅图以及插件页面顶部主图，以 2:1 比例显示（推荐 1200×600，其他尺寸会居中裁剪）；必须为 `raw.githubusercontent.com`、`github.com` 或 `*.githubusercontent.com` 上的 `https` URL（可选）。请将其固定到条目的 commit（`raw.githubusercontent.com/owner/repo/<sha>/...`），以确保其在审核后不会发生变化 |
| `screenshots`     | 最多 6 张图片，在插件页面上以图库形式展示，域名规则与 `image` 相同（可选）。同样请将其固定到条目的 commit                                                                                            |
| `readme`          | 插件页面默认渲染仓库的 README（优先读取条目的 `subdir`，否则读取仓库根目录）。该文件**从固定的 commit** 中获取 —— 绝不从分支获取 —— 因此页面展示的始终是审核者阅读过的 README，且仅在固定 commit 变更时更新。设为 `false` 可隐藏。支持 GitHub 和 GitLab 仓库（可选，默认为 `true`） |
## 信任模型

该目录的设计旨在让你确切了解自己正在安装的内容：

- **人工审核合并准入。** 每个条目（以及每次固定版本更新）都必须通过由维护者审核的 Pull Request 合入。没有任何内容会自动进入目录。
- **精确的 SHA 固定版本。** 条目固定到具体的提交（commit），而非分支。插件作者向其仓库推送新代码并**不会**改变目录所安装的内容——更新固定版本需要再次提交经过审核的 PR。
- **准入时扫描，安装时信任。** 准入 CI 会运行与安装程序相同的安全扫描器（`hermes plugins validate` 包含 `security scan` 检查）：判定为 `dangerous` 的条目会直接失败，`caution` 级别的问题则会列出供审核者查看。由于审核者已经查看过这些发现，按精确固定 SHA 检出的目录安装不会再次停下来询问 `caution` 项；`dangerous` 仍会阻止安装，而从原始 URL 或其他修订版本安装的任何插件都会弹出常规提示。
- **桌面端插件以应用本身权限运行——审核即边界。**
  插件的 `desktop/plugin.js` 会在桌面端应用内部执行，与应用自身代码处于同一运行环境中：这里没有沙箱，它可以执行应用能执行的任何操作（Gateway RPC、完整的 `window.hermesDesktop` 桥接接口、其他插件的存储）。保护你的是上述信任模型——由人工阅读了确切的固定提交，且安装的正是该提交——再加上两道防线：准入时的 `desktop surface` lint 检查会拒绝插件 SDK 之外的明显越界行为（如 `eval`、导入除 `@hermes/plugin-sdk`/`react` 之外的任何内容，包括远程脚本），应用的加载器也会在加载时再次拒绝所有非 SDK 导入。该 lint 检查会将 `<script` 正则表达式——无论是字面量，还是直接传入 `.replace()`/`.split()`/`.match()` 或用于 `.test()`/`.exec()` 的 `new RegExp(...)` 模式字符串——识别为它本来的净化处理（sanitiser），而非代码注入；但写入 DOM 的 `<script` 字符串（包括通过 `new RegExp(...).source` 构造的）仍会触发失败。请将此 lint 视为审核辅助工具，而非绝对保证；对桌面端部分请给予与 Python 部分同等严格的审查。
- **禁止在运行时覆写 Hermes。** 目录中列出的插件通过 Hermes 的公开接口（钩子、中间件、Provider 配置文件、Desktop SDK 插槽）进行扩展，绝不原地替换核心函数、方法或桌面端 UI：如果两个插件修补同一处接缝，它们会相互破坏，而核心版本发布也可能同时破坏两者。准入时的 `no core override` 检查会拒绝在运行时重新绑定 Hermes 模块、类或其内部表的 Python 代码，`desktop surface` lint 检查也会拒绝查询应用自身 DOM 标记以重新设置样式、隐藏、点击或重写核心 UI 的 `desktop/plugin.js` 代码。
- **能力声明。** 条目会预先说明插件提供哪些工具、钩子和中间件，以及需要哪些环境变量（API 密钥等），以便你在安装前评估其影响范围。
- **已移除列表。** 从目录中撤下的插件（例如在安全事件之后）会被列入 `plugin-catalog/removed.yaml`，并附带原因和日期。匹配依据是名称或仓库标识——同一仓库的 `git@`、`ssh://`、`http://` 和 `www.` 等不同拼写形式都会匹配。安装程序会拒绝安装已移除列表中的任何内容；如果你在插件被列入该列表*之前*就已经安装了它，则该插件会停止更新、无法启用并在加载时被拒绝（可执行 `hermes plugins remove <name>` 移除，或使用 `--allow-removed` 重新安装以在知情的情况下保留它）。
- **已安装 ≠ 已启用。** 安装目录插件只是将其写入磁盘；与任何插件一样，仍需先启用才能加载。参见[插件 → 启用与禁用](plugins.md)。

:::warning[目录审核仅针对特定时间点的提交]
目录条目仅表示人工查看过所固定的提交、核对过能力声明，且该仓库达到了提交门槛。它并非安全审计，也不代表同一仓库中的其他提交同样安全。向任何插件提供凭据之前，请先自行审查其代码。
:::

## 从目录安装

```bash
# 按名称安装经过审核的目录条目（检出固定的 SHA）
hermes plugins install <name>

# 然后像其他插件一样启用它
hermes plugins enable <name>
```

安装提示会在克隆任何内容之前，先展示该条目的能力摘要——包括声明的工具、钩子和所需的环境变量。在终端中，它随后会询问“Enable now?”（是否立即启用？），因此当你回答是时，上述两条命令就合并为一步完成（脚本中可使用 `--enable` / `--no-enable` 自动作答）。

目录名称与插件自身清单（manifest）中的名称可以不同。后续所有命令（`enable`、`disable`、`show`、`capabilities`、`update`、`remove`）均同时接受这两种名称：目录名称会通过 Hermes 在克隆该条目时写入的安装记录进行解析，而绝不会通过插件自身仓库中的文件解析。例如，`touchdesigner` 条目（一个将 twozero MCP 服务器与 `touchdesigner-mcp` 技能打包在一起的可移植 Agent Plugins v1 插件包）安装后的名称为 `td`，保持简短是为了让其生成的 MCP 工具名称不超过 Provider 的函数名长度限制：

```bash
hermes plugins install touchdesigner
hermes plugins enable touchdesigner   # 等同于：hermes plugins enable td
```

在桌面端应用中，同时包含 Agent 部分和桌面端部分（`desktop/plugin.js`）的插件包会显示为一行，且每个部分各有一个开关。开启该插件包（通过安装对话框安装并开启，或开启该行的 **Agent** 开关）也会同时开启其桌面端部分，除非你曾手动关闭过桌面端部分。关闭操作则仍按各部分独立进行，因为桌面端部分由所有 Agent 共享。

可移植插件包也可以携带 stdio MCP 服务器。`snyk` 条目固定了 Snyk CLI（`npx -y snyk@<version> mcp`）并捆绑了 `snyk-security-scan` 技能，因此一次安装即可为 Hermes 提供代码、依赖项、容器和 IaC 扫描能力以及相应的使用工作流；其目录名称与清单名称一致：

```bash
hermes plugins install snyk
hermes plugins enable snyk
```

### 凭据已就绪的平台插件

当 Gateway 启动时（或在所服务 Agent 的 `.env` 发生变化后重新扫描时），它会查找满足以下条件的 `category: platform` 条目：插件尚未安装，但 `capabilities.requires_env` 中的变量已为该 Agent 全部设置好。此时，标记为 `default: true` 的条目（官方或已验证）会被自动安装，从而使其适配器能在同一次 Gateway 启动中直接启动。其他任何条目绝不会在无人值守的情况下自动安装：Gateway 会在日志中记录一行提示，Agent 的下一次对话也会显示一行包含 `hermes plugins install <name>` 的提示。曾经自动安装过但随后被移除的插件，或者在 `plugins.disabled` 中列出的插件都会保持原样；当 `security.allow_lazy_installs` 关闭时，不会获取任何内容。

### 更新通过目录安装的插件

`hermes plugins update <name>` 对目录安装的插件绝不会运行 `git pull`——它会将你已安装的固定版本与当前目录的固定版本进行比较；当目录版本发生变化（通过经过审核的 PR）时，会先准备新的 SHA 并进行依赖验证，然后再将其发布。你原有的启用/禁用状态会被保留，插件仓库未跟踪的文件（如从 `.example` 创建的 `config.yaml`、数据文件、`.env`）也会一并保留。这些未跟踪文件中的符号链接绝不会被跟随进入新代码：更新会在发布前中止并列出这些链接的名称，请将每个符号链接替换为普通文件。依赖目录和缓存目录（`.venv/`、`venv/`、`node_modules/`、工具缓存）完全不会被保留（包括其中的链接）；更新后的插件会重新构建其依赖。对于不携带本地 Git 检出副本的 monorepo/子目录安装，更新会保留新修订版本未提供的用户状态文件。插件代码和控制面仍归修订版本所有，不会从旧安装中恢复：包括源代码文件（Python、JavaScript/TypeScript 含 `.mjs`/`.cjs`/`.jsx`/`.tsx`、shell、Ruby、Perl、PHP）、顶层 `dashboard/`、`desktop/`、`skills/`、`sidecar/` 和 `node_modules/` 目录、插件清单、`mcp.json` 以及依赖元数据（`pyproject.toml`、`package.json`、锁文件）。如果某个用户状态路径与新目录树的文件/目录布局发生冲突，更新会在发布前中止，以确保已安装的副本及用户数据完好无损。你在*已跟踪*文件中所做的修改不会迁移到新代码中；这些修改的副本会保存在 `~/.hermes/plugins-backup/<name>-<sha>/` 下，且更新过程会向你发出警告。如果新的固定版本更改了插件清单中的名称，旧目录会被移除，你的启用标记也会随之迁移到新名称。`hermes plugins list` 会将目录安装显示为 `catalog:<tier>@<sha>`，让你一目了然地查看来源。

PM 会在新代码替换已安装版本之前验证活动插件的依赖项。若发生版本、扫描、依赖或发布失败，现有的可用代码和依赖选择都将保持不变。已禁用的插件仍保持禁用状态。来源信息由安装程序记录在插件目录树之外的 `~/.hermes/plugins/.install-metadata.json` 中——仓库无法通过自带文件来伪装成经过审核的目录安装。（插件目录内的 `.hermes-catalog.json` 仅作为方便查看的副本。）使用 `--ref <sha>` 安装目录条目会记录你实际检出的 SHA，因此 `list`、桌面端 Plugins 标签页以及 `update` 都会将其报告为偏离已审核的固定版本。自定义 Git 插件会保留其记录的 Git/feed 更新策略，但使用相同的 PM 验证和发布路径。

### 不在目录中的名称

直接使用一个不在目录条目中的裸名称会报错：并不存在第二个未经审核的名称索引。请改用 `owner/repo` 或 Git URL 安装此类插件（自定义来源，见下文），或者将其提交到目录中。

### 实时刷新

文档构建流程会将目录发布为单个 JSON 文档（`https://hermes-agent.nousresearch.com/docs/api/plugin-catalog.json`）。`search`/`install`/`update` 最多每六小时获取一次该文档并缓存在 `~/.hermes/cache/` 下，因此无需更新 Hermes，新条目和移除通知即可送达已安装的客户端。在离线状态下，缓存副本最多可使用 24 小时，之后将改用你当前检出版本自带的副本（获取失败的状态会记忆一分钟，因此 `plugins list` 和仪表盘的 Plugins 页面最多只会遇到一次连接超时，而不会针对每个已安装插件各超时一次）。当缓存文档与你的检出版本在某个条目的固定版本上不一致时，以两者中较新的为准——如果某个 Git 检出版本中的目录是在该文档发布之后才提交的（例如刚刚执行过 `hermes update`），则会安装其自身的固定版本，而绝不会使用缓存中的旧版本。无论缓存存续了多久，树内列表和实时列表中的移除记录都会同时强制生效。

### 自定义 Git URL 有所不同

`hermes plugins install <git-url>` 仍然适用于任何仓库，但会完全绕过目录：

- **无审核** — 你获取到的是分支的最新提交（branch tip），而非经过审核的固定版本。
- **显示警告横幅** — 明确提示该代码未经审查。
- 仍会检查已移除列表（已知恶意或存在问题的仓库会按 URL 被拒绝）。

对于你自己的插件以及你已经信任的仓库，请使用 git-URL 方式；发现新插件则请使用目录。

## 向目录提交插件

提交方式为发起添加一个 `plugin-catalog/<name>.yaml` 文件的 Pull Request。完整指南位于 **[向插件目录提交插件](../../developer-guide/plugins/catalog-submission.md)**：其中包含提交前需要检查的事项、PR 与审核的工作方式、每条准入规则，以及固定版本更新、下架和移除的处理方式。该页面与 [plugin-catalog README](https://github.com/NousResearch/hermes-agent/tree/main/plugin-catalog) 中的规范规则保持同步。

简而言之，列入目录的插件需由其所有者提交（或在经过审核的维护者批量整理中添加），托管于公开仓库，固定到精确的提交，在目录 CI 中通过 `hermes plugins validate` 检查，绝不自我更新，且仅通过公开钩子和 Desktop SDK 扩展 Hermes，绝不在运行时修补核心代码或桌面端 UI。

## 另请参阅

- [插件](plugins.md) — 插件系统本身：清单格式、启用与配置
- [内置插件](built-in-plugins.md) — 随 Hermes 一同发布的插件
- [构建 Hermes 插件](../../developer-guide/plugins/index.md) — 编写你自己的插件
- [Hermes 市场](https://hermesagent.com/marketplace) — 浏览插件目录
- [向插件目录提交插件](../../developer-guide/plugins/catalog-submission.md) — 准入规则与提交指南
