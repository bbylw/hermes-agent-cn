---
title: 工具搜索
sidebar_position: 95
---

# 工具搜索

当你在会话中挂载了大量 MCP 服务器或非核心插件工具时，它们的 JSON schema 可能会在每一轮对话中占用上下文窗口的很大一部分——即便其中只有少数工具与用户的实际请求相关。

**工具搜索（Tool Search）**是 Hermes 为解决这一问题提供的可选渐进式披露层。启用后，模型可见工具数组中的 MCP 工具和插件工具会被替换为三个桥接工具，模型会按需加载每个具体工具的 schema。

:::info[内置工具与显式延迟加载]
Hermes 默认直接加载工作集中的核心工具（`terminal`、`read_file`、`write_file`、`patch`、`search_files`、`todo`、`memory`、`browser_*`、`web_search`、`web_extract`、`clarify`、`execute_code`、`delegate_task` 以及 `_HERMES_CORE_TOOLS` 中的其余工具）。冷门、事件触发式的内置工具可在 `tools.tool_search.defer` 中指定时延迟加载；内置的精选列表包含 `computer_use`、`session_search` 以及选定的桌面辅助工具等。MCP 工具和非核心插件工具仍会自动符合延迟加载条件。显式配置 `defer` 列表会替换该精选列表，而 `defer: []` 则会让所有工具保持即时加载。
:::

## 工作原理

当工具搜索在某一轮对话中激活时，模型会看到三个新工具取代被延迟加载的工具：

```
tool_search(queries, limit?)   search the deferred-tool catalog (one or more queries)
tool_describe(names)           load the full schemas for one or more tools
tool_call(calls)               invoke deferred tools; `calls` is an array of {name, arguments}
```

`calls` 每次调用接受一条记录；单次调用即为包含一个元素的数组。相互独立的调用可以批量提交（最多 10 条）。对于包含本地工具的批次，智能体会将其拆分为每条记录对应一次工具调用，从而使每条记录都能独立经过作用域检查、schema 校验、hooks、审批与结果返回，并按照该工具自身的常规并发策略执行。仅包含 `connectors__` 名称的批次则会作为单次分发发送给托管连接器网关（connector gateway）。

一次典型的交互如下所示：

```
Model: tool_search(["create a github issue", "send a slack message"])
  → { results: [ { query: "create a github issue",
                   matches: ["mcp_github_create_issue", ...] },
                 { query: "send a slack message",
                   matches: ["mcp_slack_post_message", ...] } ],
      tools: { mcp_github_create_issue: { description: "...",
                                          required: ["title"], ... },
               mcp_slack_post_message: { ... } } }
Model: tool_describe(["mcp_github_create_issue", "mcp_slack_post_message"])
  → { tools: { mcp_github_create_issue: { parameters: { ... } },
               mcp_slack_post_message: { parameters: { ... } } } }
Model: tool_call({ calls: [{ name: "mcp_github_create_issue",
                             arguments: { title: "...", body: "..." } }] })
  → { ok: true, issue_number: 42 }
```

`tool_search` 调用中的每条查询都会针对同一目录独立检索（`limit` 按每条查询单独计算）；按查询分组的结果仅包含工具名称，而共享的 `tools` 映射表只保存一次每个匹配工具的描述和必填参数名称。查询会进行词干提取（stemming），因此 `"issues"` 能够匹配到 `create_issue`。每个未返回匹配结果的查询分组都会附带一份已连接服务器的 `available_sources` 摘要，避免因词汇未命中而误以为缺少对应能力。
`tool_describe` 可在单次调用中解析所有请求的名称；未知名称会在 `not_found` 中报告，而不会导致同批次中的其他工具失败。

当模型调用 `tool_call` 时，Hermes 会**解包该桥接调用**，并像模型直接调用底层工具一样分发执行。调用前 hooks（pre-tool-call hooks）、护栏（guardrails）、审批提示以及调用后 hooks（post-tool-call hooks）全部针对真实工具名称运行，而非针对 `tool_call`。CLI 和 Gateway 中的活动动态（activity feed）同样会解包显示，让你看到的是底层工具而不是桥接工具。如果模型直接按真实名称调用了某个已延迟的工具，系统会先将其重写为 `tool_call`，使其经过相同的检查流程，而不是直接作为未知工具报错失败。

## 何时激活？

工具搜索采用**分级披露（tiered disclosure）**：只要存在_任意_延迟加载的工具（MCP/插件工具或显式指定的内置工具），桥接就会激活；随着目录规模变化而调整的，是目录中有多少内容保持可见，而不是 schema 是否延迟加载。

| 层级 | 条件 | 模型看到的内容 |
| ---- | ---- | -------------- |
| **0** | 没有延迟加载的工具 | 所有工具均为即时加载，无桥接。直接透传。 |
| **1** | 延迟工具目录的清单在预算内 | 桥接工具 + 类似技能清单（skills-style）的每个延迟工具摘要（名称 + 简短描述；超出预算时降级为仅显示名称）。降级按**服务器粒度**执行：当一个超大型服务器（如 Cloudflare）与小型服务器（如 Linear）同时挂载时，小型服务器仍保留逐工具清单，仅超大型服务器折叠为一行摘要。 |
| **2** | 即使所有服务器都仅保留工具名称，逐工具清单仍超出预算（例如仅 Cloudflare 的扁平 API 表面就有约 3,300 个工具，仅名称就占用约 32K tokens） | 纯桥接工具 + 每个服务器一行摘要（服务器名称 + 工具数量），让模型知道哪些域可用；具体工具只能通过 `tool_search` 发现。 |

清单预算为 `min(threshold_pct% of context, listing_max_tokens)`。每次构建工具数组时都会重新评估该决策，因此在会话中途添加或移除 MCP 服务器会在下一次组装时使会话在不同层级之间切换。

## 配置

```yaml
tools:
  tool_search:
    enabled: auto # auto（默认）、on 或 off
    threshold_pct: 5 # 清单预算占上下文窗口的百分比
    search_default_limit: 5
    max_search_limit: 25
    listing: auto # 嵌入按名称+描述分组的目录清单
    listing_max_tokens: 4000
    defer: # 替换精选默认列表；[] 表示所有工具保持即时加载
      - computer_use
      - session_search
      - image_generate
      - todo_list
      - process_manage
      - cronjob_manage
      - text_to_speech
      - manage_connections
      - manage_catalog
```

默认的 `defer` 列表还包含 `hermes_cli/config_defaults.py` 中列出的选定桌面 GUI 辅助工具。该文件是随附精选集合的唯一真实来源（single source of truth）；运行时回退逻辑也使用相同的值。

| 配置项 | 默认值 | 含义 |
| ------ | ------ | ---- |
| `enabled` | `auto` | 只要存在至少一个延迟工具，`auto`/`on` 就会激活；`off` 则完全禁用（所有工具保持即时加载）。`auto` 目前是 `on` 的别名——它预留给未来的模式，即当 schema 能放进上下文时内联加载，放不下时再延迟加载。如果希望在后续版本升级中确保当前行为不变，请固定设置为 `on` 或 `off`。 |
| `threshold_pct` | `5` | 清单预算占当前活跃模型上下文长度的百分比。取值范围为 0–100。 |
| `search_default_limit` | `5` | 当模型调用 `tool_search` 且未指定 `limit` 时，每条查询返回的命中数。 |
| `max_search_limit` | `25` | 模型通过 `limit` 请求的硬性上限（按每条查询计）。取值范围为 1–50。 |
| `listing` | `auto` | 在 `tool_search` 桥接描述中嵌入类似技能清单的每个延迟工具目录（名称 + 描述的第一句话，≤60 个字符，按 MCP 服务器分组）。`auto` 会在预算允许时嵌入（超出时先回退到仅名称，再回退到第 2 层的服务器摘要）；`on`/`off` 可强制开启或关闭。 |
| `listing_max_tokens` | `4000` | 无论上下文大小如何，嵌入式清单的绝对 token 上限。取值范围为 200–60000。大型目录会降级为仅名称或按服务器汇总，完整 schema 仍可通过搜索获取。 |
| `defer` | 精选列表 | 默认被桥接工具替代的工具名称。该列表既可包含冷门内置工具，也可包含 MCP/插件工具；显式指定列表会替换默认列表，而 `[]` 会对所有工具禁用延迟加载。 |

每次调用的数组上限属于内部安全边界，而非配置项。超出上限的调用会返回错误，以便模型缩小批次规模后重试。

### 为什么需要清单

如果没有清单，延迟加载的能力对模型来说是_不可见的_——实际基准测试表明，模型会转而使用可见的核心工具（例如在终端中运行 `gh`，而不是搜索被延迟加载的 GitHub 工具），或者直接断言某项能力不存在，而不是调用 `tool_search`。清单将 skills 模式应用到工具上：每项能力在任何时候都能通过名称被发现，同时完整的参数 schema 依然保持延迟加载。如果模型在清单中直接看到了准确的工具名称，还可以跳过 `tool_search`，直接调用 `tool_describe`，从而省去一次往返请求。

你也可以使用传统的布尔值形式来开启或关闭：

```yaml
tools:
  tool_search: true # 等价于 {enabled: auto}
```
## 连接器（远程工具）

该桥接层还可以访问**连接器（connectors）**：由托管工具网关提供的远程工具。它们永远不会在本地注册：`tool_search` 会将每次查询发送给网关，把网关命中的结果作为文档添加到本地目录中（标记为 `source: "connectors"`，命名为 `connectors__<connector>__<tool>`），并使用同一轮 BM25 检索与同一条最稀有词元规则对两者进行统一排序，因此 `limit` 会限制整体返回数量，而真正命中查询的连接器工具也不会被仅共享某个词的本地工具挤出结果。网关调用的超时上限为 30 秒；如果网关响应缓慢或不可用，系统会降级为仅返回本地结果。`tool_describe` 从网关获取连接器的模式定义，而 `tool_call` 则按输入顺序将批次中的每个连接器条目作为独立的网关请求发送（如果网关无法识别工具在常规 slug 下的名称，会改用字面 slug 重试一次，因此单个条目最多可能消耗两次请求）。如果某个连接器同时提供了 `GMAIL_X` 和字面名称 `X`，两者都会组合成 `connectors__gmail__X`，实际执行的是 `GMAIL_X`；搜索会保留这一对应项、丢弃另一项，并记录一条警告。所有结果会按重新计算后的计数拼回原批次的原始顺序中。

```yaml
tools:
  connectors:
    enabled: true # false — never touch connector routes; the bridge
      # behaves exactly as if the feature didn't exist
```

连接器需要一个 Nous 身份。你无需主动登录即可获得它：如果你还没有 Nous 账号，在任何界面中首次执行 `manage_connections` 操作（或在桌面端 Connectors 页面中连接某个应用）时，系统都会为你免费创建一个 Nous 身份。仅打开 Connectors 页面不会创建身份：在身份存在之前，该页面会列出 Nous Portal 公开目录中的托管应用，这部分无需登录即可查看。它也不会更改你的模型提供商：除附带 Nous 免费层级的构建版本外，该身份仅用于连接器和托管工具。在身份创建之前，`tool_search` 不会向网关发送任何请求，其返回结果会提示托管连接器尚未设置，并说明可通过 `manage_connections` 完成设置。如需停用此行为，请设置：

```yaml
nous:
  guest: false
```

配置该选项后，或者当网关未为已登录账号提供连接器时，上述一切都会完全隐身：本地搜索的表现与本页其余部分所述完全一致，不会向模型显示任何错误。

如果调用的连接器需要尚未关联的账号，系统会返回 `CONNECTION_REQUIRED` 错误。`manage_connections` 工具可列出连接器及其连接状态并启动授权流程：在桌面应用中，该调用会弹出卡片，阻塞等待每个应用完成连接或被跳过，然后报告结果；在其他环境中，它会为每个应用返回一个供用户打开的连接链接。断开账号连接由用户在 Portal 中完成。同一工具还支持从目录中安装、启用和授权本地 MCP 服务器（即带有 `mcp: true` 的目标）；这些操作绝不会创建 Nous 身份。

你可以为同一个应用关联多个账号，并为每个账号指定各自的名称（参见[多连接器账号](./tool-gateway.mdx#multiple-connector-accounts)）。当某个连接器拥有两个或以上活跃账号时，它的每个工具都会新增一个 `connector_alias` 参数，其允许值为你的账号名称，且工具描述中会列出这些账号（`Accounts: home, work.`），因此 `tool_search` 和 `tool_describe` 都会显示它们。当调用是在已命名账号下运行时，连接器结果条目会携带 `account` 字段以标明所使用的账号名称；若为未命名账号，则不包含该字段。

桌面端后端的账号列表和断开连接 API 使用 Portal 的账号管理服务，包括其组织成员资格检查和断开连接审计。当 Portal 不可用时，不会回退到直接通过网关进行账号管理。工具发现、执行和连接状态监听会继续通过网关进行；供模型调用的工具无法断开账号连接。

`tool_call` 支持批量调用：`calls` 是由 `{name, arguments}` 条目组成的数组（单次调用即为仅包含一个元素的数组）。批次中的每个连接器条目都会依次作为独立的网关请求分派执行；本地延迟工具则仍保持每次 `tool_call` 仅处理一个条目。如果多条目批次中包含了本地工具，系统会拒绝该调用，并在纠错信息中使用调用方自己的第一个条目重申合法格式；如果以 JSON 字符串形式提供 `calls` 值，则会按数组形式进行解析。审批会在分派前逐条目完成；若在条目之间收到 `/stop`，尚未开始的条目不会被发送（其对应槽位会报告 `INTERRUPTED`）。

## 何时不宜使用

Tool Search 以每轮固定的 token 开销（三个桥接工具的 schema 外加目录列表）以及冷启动工具至少多一次的往返（describe → call）为代价，换取延迟加载 schema 所节省的上下文开销。在第一层级（tier 1）下，目录列表会让所有能力保持可见，因此发现阶段的往返通常会省去——模型会直接调用 `tool_describe`。实测基准测试显示，列表模式在任务成功率上与全量预加载（eager loading）持平，而开销低于纯空桥接模式（bare bridge）。

如果你希望在工具集较小时沿用过去的全量预加载行为，请设置 `enabled: off`。

## 无法消除的权衡

以下权衡源自提示词缓存一致性这一不变量——它们是任何渐进式披露设计的固有特性，并非本实现所独有：

- **冷启动工具多一次往返。** 模型首次需要某个延迟工具时，必须额外花费一到两次模型调用来查找并加载其 schema。静态侧节省下来的 token 是实打实的，但其中一部分会在运行时以额外调用的形式偿还。
- **延迟 schema 无法享受系统提示词缓存收益。** 已加载的 `tool_describe` 结果会进入对话历史（因此在后续轮次中确实会被缓存），但它永远无法受益于系统提示词前缀缓存。
- **延迟 schema 缺乏提供商原生的参数校验。** `tool_describe` 让模型能够读取延迟工具的 schema，但模型提供商看到的仍然只是通用的 `tool_call.arguments` 对象。因此，Hermes 会在分派前于本地对底层参数执行类型强制转换和校验；而对于 Hermes 无法安全校验的 schema（例如格式错误的 schema 或包含外部引用的 schema），仍由具体的工具或 MCP 服务器自行负责。内置工具自身的最大值与列表长度限制交由其处理程序处理，处理程序会像直接调用一样对其进行截断或拒绝；最小值、固定长度列表、来自活跃后端的限制，以及 MCP 或插件工具的所有限制，仍会在本地进行检查。
- **依赖模型能力。** Tool Search 假设模型能够为所需工具编写合理的搜索查询。规模较小的模型在这方面表现较弱；Anthropic 公开的数据（Opus 4 使用与不使用 tool search 的对比：49% → 74%）既体现了显著收益，也说明仍有约 26 个百分点的准确率损失源于检索失败。
- **工具集变更会使缓存失效。** 在会话中途添加或移除工具会改变桥接工具的描述（其中包含延迟工具的数量）以及工具目录，从而导致提示词缓存失效。这与任何工具集修改所面临的权衡相同。

## 实现细节

- **检索：** 针对分词后的工具名称、来源名称（即工具所属的 MCP 服务器或插件工具集，因此即使工具自身名称中不包含服务名，搜索 `"linear"` 也能找到该服务器的工具）、描述以及参数名称执行 BM25 检索，同时对索引和查询均应用 Snowball（英语）词干提取，以便词形变体也能匹配（例如 `"issues"` 可以找到 `create_issue`）。只有当工具包含查询中最稀有的词元（即出现在最少工具文档中的词，通常正是表明意图的核心词：`gmail`、`github`、`incident`，而非 `send` 或 `create`）时，该工具才会作为结果返回。如果查询中最稀有的词元未在任何工具中出现，系统会返回一个包含已连接来源和重试提示的空分组，而不会返回 `limit` 个仅仅共享某个常见词的工具。
- **相关性下限：** 工具必须至少匹配查询中半数的_可应答_词项（即目录中任意位置存在过的词项）才会被推荐——与长查询仅偶然共享一个词并不算匹配。搜索不存在的能力时会返回空结果，而不是给出一份看似合理、却让模型不断换词重试的列表。该下限仅在可应答词项达到四个及以上时才生效，因此像“list issues”这样的短查询仍能保持完整召回率，而精确的工具名称查询也始终能够匹配。
- **并行执行会穿透桥接层。** 批次调度器是根据 `tool_call` 所调用的_底层_工具（而非字面上的桥接工具名称）来决定并发策略的——因此，通过 `supports_parallel_tool_calls: true` 启用并发的 MCP 服务器在通过桥接层调用时仍可保持并发能力，而 `tool_search` / `tool_describe` 查询也会像任何只读工具一样并发批处理。
- **目录在跨轮次间无状态。** 每次装配时都会根据当前的工具定义列表重新构建目录——不使用按会话键控的 `Map`。这避免了存储目录与实时工具注册表不同步的一类问题。
- **目录的作用域限定在会话的工具集内。** `tool_search`、`tool_describe` 和 `tool_call` 永远只能看到并调用该会话实际获批的工具。被限制在工具集子集内的子智能体、看板工作节点或网关会话，无法利用桥接层去发现或调用该子集之外的工具——延迟目录只是会话自身已启用/禁用工具集中可延迟加载的那部分切片，而非整个进程注册表。
- **不使用 JS 沙盒。** Hermes 采用更简洁的“结构化工具”模式（将 search / describe / call 作为普通函数）。其他一些实现所提供的 JS 沙盒“代码模式”会引入过大的接口面，因此我们予以舍弃。

## 另请参阅

- `tools/deferral.py` — 核心实现
- `tests/tools/test_tool_search.py` — 回归测试套件
- 原始实现 PR 中的 `openclaw-tool-search-report` PDF，其中包含塑造本设计的相关研究
