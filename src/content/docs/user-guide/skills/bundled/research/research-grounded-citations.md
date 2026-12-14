---
title: "可溯源引用 — 将回答与文档锚定于可引用、可验证的来源"
sidebar_label: "可溯源引用"
description: "将回答与文档锚定于可引用、可验证的来源"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# 可溯源引用

将回答与文档锚定于可引用、可验证的来源。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 内置（默认安装）                                                                                                                                                                                                                                                                                                              |
| 路径     | `skills/research/grounded-citations`                                                                                                                                                                                                                                                                                          |
| 版本     | `1.2.0`                                                                                                                                                                                                                                                                                                                       |
| 作者     | Hermes Agent + Teknium                                                                                                                                                                                                                                                                                                        |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                                           |
| 支持平台 | linux, macos, windows                                                                                                                                                                                                                                                                                                         |
| 标签     | `Research`, `Citations`, `Grounding`, `Sources`, `Web`, `Reports`                                                                                                                                                                                                                                                             |
| 相关技能 | [`arxiv`](../../bundled/research/research-arxiv.md), [`pdf`](../../bundled/productivity/productivity-pdf.md), [`reddit-reading`](../../optional/social-media/social-media-reddit-reading.md), [`rss-feeds`](../../optional/research/research-rss-feeds.md), [`youtube-content`](../../bundled/media/media-youtube-content.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 可溯源引用

每一条引自外部来源的论断都会附带行内编号引用以及一个 `Sources:` 列表，采用 Perplexity 风格。由台账脚本（ledger script）负责维护 `url → [n]` 映射，因此编号和 URL 均来自实际检索结果，绝非凭空记忆——模型只需输出分配给它的简短整数编号。

对于高严谨度任务，同一份台账还可兼作事实核查链：每条来源都会附上逐字摘录（除非该引文确实原文出现在抓取的网页文本中，否则会被拒绝），出自模型自身知识的论断会被标记为 `[unverified]`，而 `verify --evidence` 会在草稿引用的来源缺乏证据支持时直接报错不通过。

本技能适用于聊天回答、书面文档（Markdown、PDF、docx、幻灯片）以及研究报告。它不涵盖学术 BibTeX 工作流——如需撰写会议论文，请使用 `arxiv` 技能，本技能可为其提供前置素材（参见 `references/citation-formats.md`）。

## 适用场景

每当回答或产出物依赖检索获取的信息、而非已有知识时，都应使用本技能：

- 资料调研、对比分析、新闻摘要、“X 目前的最新进展是什么”
- 任何写入磁盘且引用、转述或汇报外部事实的交付物——报告、简报、文档、演示文稿、Wiki 页面
- 用户需要核验你工作依据的事实查证任务
- 需要对相互冲突的多个来源分别标明出处的多源综合分析

当检索只是其他任务的顺带操作时（例如编码中途快速查询语法或版本、日常闲聊、创意写作），可跳过行内引用。仅在用户确实可能需要该链接时提及 URL。

## 前置条件

除标准工具集外无其他要求。`scripts/sources.py` 仅使用 Python 3 标准库实现。检索能力取决于当前已配置的工具：`web_search`、`web_extract`、`browser_exec` 或 `terminal`（curl、各类 CLI）。

台账位置：`$HERMES_HOME/cache/citations/ledger.json`（支持按配置档区分）。可通过 `--ledger <path>` 或 `HERMES_CITATION_LEDGER` 按任务覆盖该路径。

## 运行方式

```bash
S=~/.hermes/skills/research/grounded-citations/scripts/sources.py

python "$S" reset                                  # start a clean ledger
python "$S" add https://example.com/a --title "A"  # prints: [1]
python "$S" add https://example.com/b --title "B"  # prints: [2]
python "$S" list                                   # ledger table
python "$S" render                                 # Sources: block
python "$S" verify draft.md                        # catch bad citations
```

`add` 操作具有幂等性，且会对 URL 进行规范化处理：在同一份台账中，同一页面始终返回相同的编号，因此即使经过多轮检索与提取，引用编号也保持稳定。

## 快速参考

| 操作                             | 命令                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| 为新任务初始化空白台账           | `sources.py reset`                                                                      |
| 登记来源并获取编号               | `sources.py add <url> [--title T]`                                                      |
| 一次登记多个来源                 | `sources.py add <url1> <url2> ...`                                                      |
| 从工具的 JSON 输出批量登记       | `sources.py ingest results.json`                                                        |
| 为来源附加逐字引文证据           | `sources.py quote <id> --text "exact wording" --from page.txt`                          |
| 查看台账                         | `sources.py list [--json]`                                                              |
| 渲染 Sources 区块                | `sources.py render [--style markdown\|plain\|footnotes\|bibtex\|evidence] [--only 1,3]` |
| 仅渲染草稿中实际引用的来源       | `sources.py render --cited-in draft.md`                                                 |
| 就地替换草稿中的 Sources 区块    | `sources.py render --replace-in draft.md`                                               |
| 校验草稿中的引用                 | `sources.py verify draft.md [--strict] [--min-coverage 0.6] [--evidence]`               |

## 操作流程

① **重置台账**：在开始需要产出有据可查的回答或文档的任务时重置台账。若是在继续处理草稿中已包含引用编号的既有工作，则跳过重置——复用原有台账可保持编号稳定。

② **在检索时立即登记每条来源。**每次执行 `web_search`、`web_extract`、`browser_exec` 或网页抓取后，立即将 URL 传入 `sources.py add`（或通过管道将原始 JSON 传入 `sources.py ingest`）。务必在撰写正文**之前**完成此步骤。事后凭记忆补登来源，正是本技能所要杜绝的典型错误。

③ **边撰写边引用。**在每句由来源支撑的陈述句末尾紧接方括号编号：

```
Ice floats because it is less dense than liquid water.[1][2]
```

- 方括号前不留空格；每个编号单独置于一对括号内。
- 每句话最多标注 3 个编号。请逐句引用，切勿在文末一次性堆砌所有编号。
- 仅使用台账返回的编号。绝不可编造编号或 URL。
- 出自自身知识的论断不加引用。
- 遇到相互冲突的来源时：同时呈现两种说法，并各自标注对应的编号。
- 按来源原文精确引用数字、日期和名称；若存在信息缺口，请明确标注（例如“未找到关于 X 的来源”），切勿含糊带过或自行脑补。

④ **附加 Sources 区块**：使用 `sources.py render --cited-in <draft>` 生成引用列表，确保编号到 URL 的映射由台账自动生成，而非人工重新抄录。对于非 Markdown 目标格式，请选择匹配的 `--style`，并遵循 `references/citation-formats.md` 中的放置规范（docx 中用脚注，PDF/LaTeX 中用尾注，演示文稿中单独设一页来源幻灯片，Wiki 输出则在各页面分别列出参考来源）。

⑤ **交付前校验**：当存在未知编号、Sources 区块与台账不一致，或（启用 `--min-coverage` 时）正文引用覆盖率过低时，`sources.py verify <draft>` 会返回非零退出码。修复问题后重新运行校验。

⑥ **聊天回答**同样在回复草稿中遵循上述步骤：登记来源、行内标注引用，并在末尾附上渲染生成的 `Sources:` 列表。对于简短回答，可以直接用 `sources.py render --only <ids>` 渲染来源区块，而不必先写入文件。

## 多平台交叉检索

“大家对 X 怎么看”或“全网调研 X”绝不是一次 `web_search` 就能完成的。应当按来源类型展开多路并发采集，再进行综合整理，并将每条论断准确归因到其所在平台：

| 来源类型                  | 采集路径                                                   | 补充价值                             |
| ------------------------- | ---------------------------------------------------------- | ------------------------------------ |
| 公开网页                  | `web_search` → `web_extract`                               | 官方文档、文章、公告                 |
| 社区讨论                  | `reddit-reading` (`search`, `thread`)                      | 真实用户体验、吐槽反馈、变通方案     |
| 博客 / 发布说明 / 变更日志 | `rss-feeds` (`read`, `discover`)                           | 带日期的一手博文、版本演进历史       |
| 视频                      | `youtube-content`                                          | 操作演示、Demo 展示、演讲分享        |
| 代码                      | 通过 `terminal` 调用 `gh search repos` / `gh search issues` | 具体代码实现、未解决的 Bug           |
| X/Twitter                 | `xurl`（需要 API 访问权限）                                | 官方动态、开发者热议                 |

`reddit-reading` 和 `rss-feeds` 为可选技能。如果本地尚未安装，请在使用前通过 `hermes skills install official/social-media/reddit-reading` 或 `hermes skills install official/research/rss-feeds` 进行安装。

来自任意路径的每个 URL 在获取后都应立即登记到台账中（见第 ② 步）。注意区分主观观点与客观实测：Reddit 帖子只能证明有用户**反馈**了某件事，并不能证明其客观为真；请将其与一手来源交叉印证，或明确标注为社区舆情。同时，应如实报告各平台的覆盖缺口（例如“Reddit 搜索未返回三月之后的帖子”），不要默默缩减范围、只保留有结果的平台。
## 事实核查模式

对于读者必须核查完整证据链的工作——例如医疗、法律、金融、安全、存在争议的论断，或当用户明确要求进行事实核查时——请将普通引用升级为证据模式：

① **为每个来源附加逐字引文。** 提取页面后，将其文本保存到文件中，并附加支撑各项论断的原句：

```bash
python "$S" quote 1 --text "Ice is about 9% less dense than liquid water." --from page1.txt
```

除非引文逐字出现在证据文本中（忽略空白字符、大小写和 Markdown 标记——提取文本中的 `_[ERAP1](https://…)_` 等行内链接会与读者看到的纯文本相匹配），否则该引文将被拒绝，从而防止转述或记错的数字冒充证据。请直接从抓取的文本中复制粘贴，切勿手动重新输入。按读者看到的样子引用句子即可——匹配器会自动帮你穿透提取器生成的标记，因此你无需在引文中还原链接语法或转义星号。

② **使用 `[unverified]` 标记仅凭模型知识得出的论断。** 对于无法找到来源的核心支撑论断，应使用显式标记而非引用：

```
The refactor likely predates the 2.0 release.[unverified]
```

`verify --min-coverage` 会将带有 `[unverified]` 的句子计为已覆盖——目标是让每项论断都声明明确出处，而不是强求每句话都附上引用。如果关键论断能够核查，就去核查；`[unverified]` 仅用于确实无法查证的内容，而且如果事实核查交付物中大部分内容都带有 `[unverified]` 标记，应当在摘要中明确说明。

③ **通过第二个独立来源交叉核验存疑事实。** 当两个来源说法不一致时，请分别以各自的编号和引文同时引用两种表述，并说明你更采信哪一方以及原因。单一来源只是转述报道；两个独立来源才能构成互相印证。

④ **通过证据门禁进行验证并渲染证据区块：**

```bash
python "$S" verify report.md --evidence --min-coverage 0.5
python "$S" render --style evidence --replace-in report.md
```

如果任何已引用的来源没有附加引文，`--evidence` 会判定草稿验证失败。`evidence` 渲染样式会在每个来源的 URL 下方打印其引文，使交付物清晰呈现“论断 → 来源 → 精确支撑文本”的完整链条，不留任何凭空臆断的环节。使用 `--replace-in <draft>` 可就地重写现有的来源区块（具有幂等性——在附加更多引文后可以安全地重新运行）；`--cited-in` 则改为输出到标准输出。两者都会生成 `## Sources` 标题（`--style plain` 则生成 `Sources:`）。

**`--min-coverage` 的统计口径。** 覆盖率为 `sentences with declared provenance / prose sentences`（即已声明出处的句子数除以正文句子数）。正文句子是指在剔除来源区块、标题（`#`）、表格行（`|`）和围栏代码块，并去除引用块标记后，包含 4 个及以上词的非空行片段。出处可以通过 `[n]` 引用或 `[unverified]` 标记来声明，同时带有两者的句子只计数一次。在选定阈值之前，请先不带阈值运行一次 `verify`，查看 `info: stats:` 行的统计数字。

## 常见陷阱

- **先写正文后补登记。** 台账必须根据工具输出填充，而不是从草稿中反推重建——那样会重新引入编造 URL 的风险，而编号机制原本正是为了消除这种风险。
- **任务中途重新编号。** 切勿手动修改草稿中的编号。编号是台账中的唯一标识；如果草稿引用了 `[4]`，那么 `[4]` 就必须始终对应同一个来源。仅在不同任务之间运行 `reset`。
- **手动往来源区块重输 URL。** 请始终使用 `render`。手打的 URL 属于未经验证的论断。
- **把搜索摘要当成已阅读原网页来引用。** `web_search` 的摘要描述只能支撑其字面表达的内容。当论断需要正文依据时，请引用提取后的网页——先执行 `web_extract`。
- **过度引用。** 单句最多使用三个引用编号；每个分句都加引用会让文本难以阅读，也会掩盖究竟是哪个来源在真正支撑论点。
- **在代码或配置产物中引用台账。** 来源注释只应出现在散文类交付物和文档头部，不应写进生成的代码内部。
- **并行子智能体。** 每个子智能体都有各自的工作目录；如果后续需要合并输出，请通过 `--ledger`（或 `HERMES_CITATION_LEDGER`）让它们全部指向同一个台账，否则编号会发生冲突。
- **从搜索摘要而非原网页摘录引文。** 证据引文必须来自提取后的网页文本，而不能取自搜索结果描述——请先运行 `web_extract` 并保存文本，再使用 `quote --from` 指向该文件。
- **把转述内容传给 `quote --text`。** 逐字校验会直接拒绝这类内容；正确的做法是找到原文中的实际句子，而不是不断改写直到勉强匹配为止。
- **将 `[unverified]` 当作偷懒退路。** 它仅用于标记极少数确实无法查证来源的论断；如果大多数句子都带有该标记，说明任务需要补充检索，而不是堆砌更多标记。
- **手动编辑来源区块。** 请使用 `render --replace-in <draft>`；自行切分修改文件很容易留下过期或重复的区块，进而在运行 `verify` 时触发报错。

## 验证

```bash
python "$S" verify report.md --strict --min-coverage 0.5
```

验证通过表示：草稿中的每一个 `[n]` 都存在于台账中，来源区块列出的编号及对应台账 URL 与实际引用完全一致，且带有出处的句子比例达到设定阈值。即使退出码为 0，也请仔细查看警告信息——已登记但未被引用的来源，通常意味着某项论断在编辑过程中丢失了出处归属。
