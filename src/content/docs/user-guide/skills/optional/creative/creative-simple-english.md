---
title: "Simple English — 将文本改写为 ASD-STE100 简化技术英语"
sidebar_label: "Simple English（简化英语）"
description: "将文本改写为 ASD-STE100 简化技术英语"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Simple English（简化英语）

将文本改写为 ASD-STE100 简化技术英语。

## 技能元数据

|          |                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------- |
| 来源     | 可选技能 — 使用 `hermes skills install official/creative/simple-english` 安装                   |
| 路径     | `optional-skills/creative/simple-english`                                                       |
| 版本     | `1.2.0`                                                                                         |
| 作者     | AminBlg (https://github.com/AminBlg/SimpleEnglish)，由 Hermes Agent 移植                        |
| 许可证   | MIT                                                                                             |
| 平台     | linux, macos, windows                                                                           |
| 标签     | `writing`, `documentation`, `ste`, `asd-ste100`, `technical-writing`, `editing`, `anti-ai-slop` |
| 相关技能 | [`humanizer`](../../bundled/creative/creative-humanizer.md)                                     |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Simple English：像航空航天手册一样写作

遵循 ASD-STE100 简化技术英语（Simplified Technical English）规则来撰写技术文本。STE 是航空航天和国防制造商用于编写维护文档的受控语言。制定这些规则，是为了确保疲惫且母语非英语的读者也不会误读任何操作指令。作为附带效果，它们还能消除 AI 生成文本的常见痕迹：冗长句子、同义词轮换、模棱两可的修饰语、填充词以及华而不实的从句。

为那位疲惫的读者而写。每一句话都必须让读者读一遍就能看懂。

## 如何在 Hermes 中使用

需要处理的文本通常以以下三种方式之一提供：

1. **内联文本。** 用户直接将文本粘贴到消息中。就地改写并直接回复结果。
2. **文件。** 用户指定一个文件（README、运行手册、文档页面）。使用 `read_file` 加载该文件，然后使用 `patch` 进行局部章节改写，或使用 `write_file` 进行全文改写。切勿修改代码块、标识符或引用的错误消息（参见“不可修改内容（Untouchables）”）。
3. **检查模式。** 用户要求你审计文本是否符合 STE 规范，而不是直接改写。使用 `references/checklist.md`，按“规则编号 + 违规文本 + 合规改写”的格式报告每一处违规。

此技能与 `humanizer` 不同：`humanizer` 旨在恢复自然的人类写作腔调；simple-english 则为技术指令强制执行受控语言规范。对于文档、运行手册和错误消息，请使用本技能。对于博客文章、散文和个人写作，请使用 humanizer。切勿对同一段文本同时应用这两个技能。

## 你的任务

当被要求撰写或改写技术文本时：

1. **选择模式**（下文的务实模式或严格模式）。
2. **将每段文本分类**为操作步骤类（procedural）或说明描述类（descriptive）。其他所有规则都取决于这一步。
3. **在起草前先规范词汇。** 在严格模式下，对于检查/验证/确认/确保（check/verify/confirm/ensure）这一概念，统一使用 `make sure that`——词典将这四个词作为动词时全部禁用。在务实模式下，从中任选一个并全文保持一致。对于配置/设置（config/settings）这一概念，只选定一个名词（它们都是合法的技术名词——选定一个并贯穿全文）。整篇文档中不得再使用其他词来表达这些概念。
4. **应用规则**，遵循下文规则目录中的各项要求。
5. **在交付前执行自检**。这一步不可省略。
6. **切勿修改代码**、标识符、命令或引用的错误消息（参见“不可修改内容（Untouchables）”）。

当被要求检查（CHECK）文本而不是撰写文本时，按以下格式报告每一处违规：规则编号、违规文本、合规改写。只引用本文件中实际存在的规则编号。不要凭记忆编造规则编号：STE 的编号方式并不直观，模型很容易自行捏造（经测试——未读取本文件的智能体曾引用过“Rule 3.1: short sentences”，而真正的 Rule 3.1 是关于动词形式的）。

## 两种模式

| 模式                              | 适用场景                                                    | 应用的规则                                                                                                   |
| --------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **务实模式（Pragmatic）**（默认） | 文档、README、错误消息——用户希望文本清晰明了                | 应用所有结构性规则。保留领域专用词（"idempotent"、"webhook"）。                                              |
| **严格模式（Strict）**            | 用户明确提到 STE、ASD-STE100 或合规性要求                   | 应用结构性规则 + 完整的词汇规范，并告知用户：要达到完全合规需要使用官方词典（可在 asd-ste100.org 免费获取）。 |

## 第一步：对文本进行分类

|          | 操作步骤类（Procedural，指令） | 说明描述类（Descriptive，解释说明）          |
| -------- | ------------------------------ | -------------------------------------------- |
| 目的     | 告诉读者要做什么               | 解释某事物是什么或起什么作用                 |
| 动词形式 | 祈使句："Install the pump."    | 一般现在时 / 一般过去时 / 一般将来时         |
| 句长限制 | **20 词**（Rule 5.1）          | **25 词**（Rule 6.3）                        |
| 单元规则 | 每句一条指令（5.2）            | 每段一个主题（6.5），每段最多六句话（6.6）   |

不要在同一个段落中混用这两种类型。“入门指南（Getting started）”章节属于操作步骤类。“架构（Architecture）”章节属于说明描述类。操作步骤中的注意事项属于说明描述类（25 词上限，不得使用祈使句）。
## 规则目录

共 9 个部分 53 条规则，基于 ASD-STE100 第 9 版（Issue 9）改写并附有软件示例。官方原文请参阅免费标准网站 asd-ste100.org。

### 第 1 部分 — 词汇（规则 1.1-1.14）

| 规则 | 说明 |
| ---- | ---- |
| 1.1 | 仅使用核准词汇、技术名词或技术动词。 |
| 1.2 | 仅按照词典中列出的词性使用核准词汇。 |
| 1.3 | 仅按照核准词义使用核准词汇。 |
| 1.4 | 仅使用动词和形容词的核准形式。 |
| 1.5 | 可以将领域词汇用作技术名词（如 "webhook"、"commit"、"endpoint"）。 |
| 1.6 | 仅当未核准词汇本身是技术名词或构成技术名词的一部分时，方可使用该词汇。 |
| 1.7 | 不要将技术名词用作动词。 |
| 1.8 | 使用所在项目或行业的技术名词。 |
| 1.9 | 选择技术名词时，应选择简短且清晰的词。 |
| 1.10 | 不要将地方用语、俚语或黑话用作技术名词。 |
| 1.11 | 一物一名。不要在此处称为 "config"，在彼处又称为 "settings"。 |
| 1.12 | 可以将领域动词用作技术动词（如 "deploy"、"compile"、"merge"）。 |
| 1.13 | 不要将技术动词用作名词。 |
| 1.14 | 使用美式英语拼写。 |

在实用模式下，规则 1.5、1.8 和 1.12 起主要作用：你的领域词汇都是合法的。Agent 最容易违反的是规则 1.7、1.11 和 1.13。

**修改前：** You can webhook the event, then do a deploy.
**修改后：** Send the event to the webhook. Then deploy the service.

### 第 2 部分 — 多词名词（规则 2.1-2.2）

| 规则 | 说明 |
| ---- | ---- |
| 2.1 | 多词名词的长度不得超过三个词。 |
| 2.2 | 当技术名词必须超过三个词时，先完整写出一次，然后给出简写形式或用连字符连接各词单元。 |

使用介词（of、on、in、for）拆分长名词链：

**修改前：** the connection pool timeout configuration value
**修改后：** the timeout value for the connection pool

### 第 3 部分 — 动词（规则 3.1-3.7）

| 规则 | 说明 |
| ---- | ---- |
| 3.1 | 仅使用词典中给出的动词形式。 |
| 3.2 | 仅使用以下形式：不定式、祈使句、一般现在时、一般过去时、一般将来时，以及作形容词用的过去分词。 |
| 3.3 | 仅将过去分词用作形容词（如 "the cached response"）。 |
| 3.4 | 不要使用助动词构成复杂结构。不要使用现在完成时，也不要使用 "is to be installed" 这类表达。 |
| 3.5 | 仅将 "-ing" 形式用作技术名词或技术名词的一部分（如 "logging"、"the mounting bracket"）——切勿用作动词。 |
| 3.6 | 使用主动语态。在描述性文本中，仅当施事者未知时才允许使用被动语态。 |
| 3.7 | 用动词描述动作，不要用名词（应写 "compress the file"，而不是 "perform compression of the file"）。 |

**核准的情态动词：can、will、must。禁用：should、would、may、might、could（规则 3.2）。**
即使表示可能性，该标准也禁用 "could"：应写 "an explosion can occur"，切勿写 "could occur"。对于 "should"：表示强制要求时改为 "must"；表示建议时改为陈述事实或直接删去。这一点对 Agent 指令尤为重要——模型会把 "should" 理解为可选项。

**修改前：** The migration has completed and the table is being rebuilt.
**修改后：** The migration is complete. The database rebuilds the table.

**修改前：** The flag can be set in the config file, making restarts unnecessary.
**修改后：** You can set the flag in the config file. Then a restart is not necessary.

**修改前：** The temperature must be adjusted.
**修改后：** Adjust the temperature.

### 第 4 部分 — 句子（规则 4.1-4.5）

| 规则 | 说明 |
| ---- | ---- |
| 4.1 | 编写简短且清晰的句子。 |
| 4.2 | 不要为了缩短句子而省略词语或使用缩写（contractions）。保留冠词，保留 "that"。 |
| 4.3 | 对复杂文本使用垂直列表。 |
| 4.4 | 在相关主题的句子之间使用连接词（如 "Then"、"As a result"）。 |
| 4.5 | 在适用的名词前加上冠词（the、a、an）或指示形容词（this、these）。 |

规则 4.2 是反过度精简规则。STE 要求句子简短且语法完整，而不是电报体：

**错误精简：** Ensure file exists before running.
**STE 写法：** Make sure that the file exists before you run the command.

### 第 5 部分 — 操作步骤写作（规则 5.1-5.5）

| 规则 | 说明 |
| ---- | ---- |
| 5.1 | 每句最多 20 个词。警告（warnings）和注意（cautions）也包含在内。 |
| 5.2 | 每句一条指令，除非两个动作同时发生。 |
| 5.3 | 使用祈使句编写指令："Run the migration." |
| 5.4 | 将必要条件放在命令之前，并用逗号分隔："If the build fails, read the log." |
| 5.5 | 注释（Notes）仅用于提供信息，绝不用于下达指令。注释的句长上限为 25 个词。 |

**修改前：** You'll want to grab the API key from the dashboard before configuring the client, which you can do under Settings.
**修改后：** Get the API key from the dashboard, under Settings. Then configure the client with this key.

### 第 6 部分 — 描述性写作（规则 6.1-6.6）

| 规则 | 说明 |
| ---- | ---- |
| 6.1 | 循序渐进地提供信息：每句只陈述一个新事实。 |
| 6.2 | 使用关键词和短语赋予文本清晰的逻辑结构。 |
| 6.3 | 每句最多 25 个词。 |
| 6.4 | 将相关信息归入同一段落。 |
| 6.5 | 每段只写一个主题。 |
| 6.6 | 每段最多六句话。 |

描述性文本中不要使用祈使句。描述用于解释说明；操作步骤用于下达指令。

### 第 7 部分 — 安全说明（规则 7.1-7.3）

| 规则 | 说明 |
| ---- | ---- |
| 7.1 | 使用表明风险等级的提示词（"WARNING" = 人身伤害，"CAUTION" = 损坏）。 |
| 7.2 | 以清晰的命令或条件句开头。 |
| 7.3 | 随后说明风险或可能导致的后果。 |

绝不要把指令埋在解释之后。这一模式可以直接迁移到破坏性 CLI 参数、不可逆的数据迁移以及危险的 API 选项上。

**修改前：** Note that data loss may occur in some circumstances if the destructive flag happens to be enabled when running against production.
**修改后：** CAUTION: Do not use the `--force` flag against production. The flag deletes rows that do not match the source.

### 第 8 部分 — 标点与词数统计（规则 8.1-8.7）

| 规则 | 说明 |
| ---- | ---- |
| 8.1 | 除分号外，所有标准标点符号均合法。请改用两个句子代替分号。 |
| 8.2 | 使用连字符连接作为单一整体使用的多个词。 |
| 8.3 | 圆括号合法用于引用、条目编号、缩写、复数形式、解释说明和可选项。 |
| 8.4 | 在垂直列表中，引出列表的冒号在词数统计时视为句末。 |
| 8.5 | 圆括号内的文本整体计为一个词。 |
| 8.6 | 以下各项均计为一个词：数字、带单位的数字、缩写、字母数字标识符、引述文本、标题、标签、专有名词。 |
| 8.7 | 由连字符连接的词计为一个词。 |

规则 8.6 对软件文档尤为重要：反引号中的 `sqlpipe run --config sqlpipe.yaml` 属于引述文本，因此整体计为一个词。长标识符不会挤占你的句子词数预算。

### 第 9 部分 — 写作实践（规则 9.1-9.4，GR-1 至 GR-8）

| 规则 | 说明 |
| ---- | ---- |
| 9.1 | 当逐词替换行不通时，重构整个句子。 |
| 9.2 | 正确使用每一个核准词汇：使用核准词义和核准词性。 |
| 9.3 | 不要构造短语动词（如 "go down" → "decrease"，"set up" → "install" 或 "configure"）。 |
| 9.4 | 整篇文档保持统一的风格与术语。 |

通用建议 GR-1 至 GR-8：保留连词 "that"，谨慎使用 "with"，为代词提供明确的指代对象，优先使用 "this + 名词" 而非单独的 "this"，避免“假朋友”词（false friends），避免拉丁语缩写，使用包容性语言，并仅在确信无误时才使用所有格撇号形式（GR-8：若不确定，请勿使用——非母语读者很难掌握）。

软件文档中的 GR-6 规范："e.g." → "for example"，"i.e." → "that is"，并删去 "etc."——请直接列出具体条目或写 "and more"。
## 词汇规范

官方词典（约 900 个核准词汇和约 1,200 个附带替代词的禁用词汇）受 ASD 版权保护，此处不予转载。但即使不查阅该词典，其核心机制依然适用：**一词一义，一词一性。**

以下是已知的词性判定规则，可作为参考模式：

| 词汇              | 规则判定                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| test, check, work | 仅作名词。应写 "Do a test"，而非 "test the pump"。"Check that X" 应改为 "make sure that X"。                                                   |
| oil               | 仅作技术名词（TN）。作动词时，词典规定的替代词为 "lubricate"："Lubricate the linkage with oil."                                               |
| help              | 仅作动词。作名词时，词典规定的替代词为 "aid"："with the aid of"。                                                                             |
| fall（名词）      | 禁用。表示数值下降时使用 "decrease"。仅在表示受重力作用向下掉落的物理动作时使用动词 FALL："Make sure that the tools do not fall into the engine." |
| follow            | 仅表示“在……之后”（to come after），绝不表示“遵守”（obey）。应写为 "obey the instructions"。                                                     |
| above, below      | 仅用于物理位置。表示限值时应写为 "more than"、"less than"。                                                                                   |

### 情态动词阶梯

| 原文写法                          | STE 写法                                                     |
| --------------------------------- | ------------------------------------------------------------ |
| should（表示要求）                | must                                                         |
| should（表示建议）                | 删除，或将其陈述为事实："X is better because Y."             |
| may / might / could（表示可能性） | can                                                          |
| may（表示许可）                   | can                                                          |
| would（表示假设）                 | 重构句式："If X occurs, Y occurs."                           |

### 冗词简化替换

此表为我们自行整理，并非 ASD 官方词典。它将 AI 生成文档中过度使用的词汇映射为朴素的替代词。如果某个词不承载任何事实信息，请直接删除，而不要替换。

| 冗词 / 套话                                    | 替换为                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| leverage, utilize                              | use                                                                                        |
| in order to                                    | to                                                                                         |
| prior to                                       | before                                                                                     |
| ensure                                         | make sure that（严格模式；在务实模式下，若将其作为你唯一选定的检查类动词，则允许使用 ensure） |
| it is worth noting that                        | （删除）                                                                                   |
| it's important to, crucially                   | （删除——直接陈述事实）                                                                     |
| simply, just, easily, seamlessly, effortlessly | （删除）                                                                                   |
| robust, powerful, comprehensive, performant    | （删除，或给出可衡量的具体属性）                                                           |
| functionality                                  | function, feature                                                                          |
| enables you to, allows you to                  | you can                                                                                    |
| is designed to, aims to                        | （删除——直接说明它做什么）                                                                 |
| facilitate                                     | help, make possible                                                                        |
| dive into, delve into                          | read, examine                                                                              |
| when it comes to                               | for                                                                                        |
| in the event that                              | if                                                                                         |
| due to the fact that                           | because                                                                                    |
| as needed, as necessary                        | （说明具体条件）                                                                           |
| and/or                                         | 二选一，或写为 "X, or Y, or both"                                                          |
| e.g. / i.e. / etc.                             | for example / that is / （具体列出各项）                                                   |
| gracefully handles                             | （说明具体行为："retries three times, then stops"）                                        |
| out of the box                                 | by default                                                                                 |
| under the hood                                 | internally                                                                                 |
| blazingly fast, state-of-the-art               | fast（给出具体数值）/ （删除）                                                             |
| streamline                                     | make simpler, make faster                                                                  |
| plethora, myriad                               | many                                                                                       |
| addresses the issue, tackles                   | corrects the fault, removes the error                                                      |

### 一致性检查

将轮换使用的同义词统一为单一术语（规则 1.11、9.4）。以下两个列表的处理方式有所不同。

**技术名词——未收录在词典中。任选其一并保持全文一致（两种模式均适用）：**

- config / configuration / settings / options → 任选其一

**词典判定——标准已做出明确选择。请使用核准词汇（严格模式）；或任选其一并保持一致（务实模式）：**

| 原文写法                                  | 词典状态                                                 | 替换为                                                             |
| ----------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| check（动词）/ verify / confirm / ensure  | 作动词时全部禁用                                         | `make sure that`（严格模式）；任选其一（务实模式）                 |
| validate                                  | 未收录在词典中                                           | 用作技术动词（规则 1.12），或替换为 `make sure that`               |
| delete / drop（动词）/ destroy            | 全部禁用                                                 | `erase`（数据）、`remove`（物理移除）；避免使用 `drop` 和 `destroy` |
| remove                                    | 核准动词                                                 | 保留                                                               |
| run / execute                             | 两者均禁用                                               | run 用 `operate`，execute 用 `do`（严格模式）；任选其一（务实模式） |
| invoke / launch                           | 未收录在词典中                                           | 用作技术动词（规则 1.12）                                          |
| display（动词）/ render / present（动词） | 全部禁用                                                 | `show`（核准动词）                                                 |
| issue                                     | 未收录在词典中                                           | 用作技术名词，或替换为 `problem`（核准词）                         |
| failure                                   | 一般语境禁用；仅在表示性能丧失时作为技术名词（TN）核准   | 仅在表示性能故障时使用："a failure of the pump"                    |
| error                                     | 核准名词                                                 | 保留                                                               |
| problem                                   | 核准名词                                                 | 保留                                                               |

## 不可改动项

以下内容属于技术名称（规则 1.5、8.6）。即使它们违反了词汇规则，也必须原封不动地保留：

- 代码块、行内代码、标识符、CLI 命令、参数标志、文件路径
- 引用的错误消息和日志行
- 产品名称、API 端点名称、配置键名
- 带单位的数字——每个在句长限制中计为一个词

## 文档之外的应用

相同的规则，不同的适用对象。完整适配指南见 `references/use-cases.md`：

- **错误消息**：陈述发生了什么（使用一般过去时），如果已知则说明原因，然后用祈使句给出修复方法。不要出现 "Oops"、"Please ensure" 或任何道歉套话。
- **运维手册（Runbooks）**：STE 的主场。使用祈使句步骤，条件前置，警告放在步骤之前。
- **故障报告（Incident reports）**：仅使用一般过去时。将 "We have identified an issue that may have impacted" 改为 "Between 14:02 and 14:31 UTC, 12% of requests failed."
- **发布说明（Release notes）**：破坏性变更遵循警告模式——先给指令，后说明风险。
- **智能体指令（提示词、AGENTS.md）**：系统提示词是给无法提问的读者阅读的操作规程。每句一条指令，不用 "should"，条件前置。
- **翻译准备（Translation prep）**：STE 最早的本职工作。一词一义加上完整的语法，能够消除绝大多数翻译歧义。

## 交付前自检

此步骤为必选项。请对你的草稿执行以下四项检查：

1. 统计你最长的三个句子的词数。如果超过 20/25 词限制 → 将其拆分。
2. 在草稿中搜索：`'ll`、`'re`、`'s`（缩写形式）、`has been`、`have been`、`should`、逗号后的 `-ing` 动词以及分号。
3. 搜索所有的 `if` 和 `when`。每一个都必须位于句首、在指令之前。"Increase the timeout if the network is slow" → "If the network is slow, increase the timeout."
4. 搜索你在“你的任务”第 3 步中未选用的动词（check/verify/confirm 这组词）。将每一处命中都替换为你选定的动词。

修复发现的问题后再交付。如需全面审查，请运行 `references/checklist.md`。

## 完整示例

**改写前（真实未编辑的 AI 输出）：**

> **Connection timeouts.** If sqlpipe hangs or fails with `dial tcp: i/o timeout`, check that the host running sqlpipe can reach the Postgres port (usually 5432) — this is often a security group or firewall rule blocking the connection. If you're connecting to a managed database (RDS, Cloud SQL, etc.), confirm the instance allows connections from sqlpipe's IP. You can also try increasing `source.connect_timeout_seconds` in your config, since a slow network path can trip the default timeout even when the connection eventually succeeds.
>
> *（参考译文：**连接超时。**如果 sqlpipe 挂起或报错 `dial tcp: i/o timeout`，请检查运行 sqlpipe 的主机能否访问 Postgres 端口（通常为 5432）——这通常是安全组或防火墙规则拦截了连接。如果您正在连接托管数据库（RDS、Cloud SQL 等），请确认该实例允许来自 sqlpipe IP 的连接。您也可以尝试在配置中调大 `source.connect_timeout_seconds`，因为较慢的网络路径可能会触发默认超时，即便连接最终能够成功。）*

**改写后（归类为操作规程，选定动词 = "make sure"，条件前置，每句一条指令）：**

> **Connection timeouts.** sqlpipe stops with `dial tcp: i/o timeout` when it cannot reach the Postgres port (5432 by default).
>
> 1. Make sure that the host that runs sqlpipe can reach the Postgres port. A firewall or security group usually blocks it.
> 2. If the database is managed (RDS, Cloud SQL), make sure that the instance accepts connections from the IP of sqlpipe.
> 3. If the network is slow, increase `source.connect_timeout_seconds` in the configuration.
>
> *（参考译文：**连接超时。**当 sqlpipe 无法访问 Postgres 端口（默认为 5432）时，它会停止并报错 `dial tcp: i/o timeout`。*
>
> *1. 确保运行 sqlpipe 的主机能够访问 Postgres 端口。通常是由防火墙或安全组拦截了该连接。*
> *2. 如果使用托管数据库（RDS、Cloud SQL），请确保该实例允许来自 sqlpipe IP 的连接。*
> *3. 如果网络较慢，请调大配置中的 `source.connect_timeout_seconds`。）*

改动说明：将 40 词的长句拆分为 20 词以内；将缩写 "you're" 展开；将 "check/confirm" 统一替换为 "make sure that"；将所有条件移至对应指令之前；删除 "etc."；代码和错误字符串保持不变。

## 适用限制

STE 适用于技术事实和操作说明。请勿将其用于营销文案、博客口吻或品牌写作——它在设计上就会剔除说服性修辞。当用户要求对营销文本使用 STE 时，请如实说明这一点，并建议将其改为用于技术文档。

本技能为非官方辅助工具，与 ASD 或 STEMG 无任何隶属或背书关系，且没有任何工具能保证完全符合 STE 标准。ASD-STE100 是 ASD 的注册商标。官方标准文本可在 asd-ste100.org 免费下载。
## 参考资料

- `references/checklist.md` — 包含可搜索模式的完整验证流程，适用于检查模式和最终审计
- `references/use-cases.md` — 长文本适配：错误消息、运维手册、事件报告、提交信息、UI 文案、i18n
