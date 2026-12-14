---
title: "LLM Wiki — Karpathy 的 LLM Wiki：构建与查询互联 Markdown 知识库"
sidebar_label: "LLM Wiki"
description: "Karpathy 的 LLM Wiki：构建与查询互联 Markdown 知识库"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# LLM Wiki

Karpathy 的 LLM Wiki：构建与查询互联 Markdown 知识库。

## 技能元数据

|          |                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/research/llm-wiki` 安装                                                  |
| 路径     | `optional-skills/research/llm-wiki`                                                                                  |
| 版本     | `2.2.0`                                                                                                              |
| 作者     | Hermes Agent                                                                                                         |
| 许可证   | MIT                                                                                                                  |
| 平台     | linux, macos, windows                                                                                                |
| 标签     | `wiki`, `knowledge-base`, `research`, `notes`, `markdown`, `rag-alternative`                                         |
| 相关技能 | [`obsidian`](../../bundled/note-taking/note-taking-obsidian.md), [`arxiv`](../../bundled/research/research-arxiv.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Karpathy 的 LLM Wiki

以互联 Markdown 文件的形式构建并维护一个持久且不断积累的知识库。
基于 [Andrej Karpathy 的 LLM Wiki 模式](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)。

与传统 RAG（每次查询都要从头重新发现知识）不同，Wiki 会将知识一次性编译并持续保持最新。交叉引用已经建立，矛盾之处也已标出，综合内容反映了所有已摄取的资料。

**分工方式：** 人类负责筛选信息源并指导分析方向；智能体负责总结、交叉引用、归档并保持一致性。

## 何时激活此技能

当用户执行以下操作时使用此技能：

- 要求创建、构建或启动一个 Wiki 或知识库
- 要求将某个信息源摄取、添加或处理到其 Wiki 中
- 提出问题，且配置的路径下已存在 Wiki
- 要求对 Wiki 进行 lint 检查、审计或健康检查
- 在研究语境下提及其 Wiki、知识库或“笔记（notes）”
- 要求在 Wiki 中使用带类型的关系、多跳问答或合并重复实体（可选图谱模式，见核心操作 § 4）

## Wiki 位置

**位置：** 通过 `WIKI_PATH` 环境变量设置（例如在 `${HERMES_HOME:-~/.hermes}/.env` 中配置）。

如果未设置，默认为 `~/wiki`。

```bash
WIKI="${WIKI_PATH:-$HOME/wiki}"
```

该 Wiki 只是一个包含 Markdown 文件的目录——可以在 Obsidian、VS Code 或任意编辑器中打开。无需数据库，也无需特殊工具。

## 架构：三层结构

<!-- ascii-guard-ignore -->

```
wiki/
├── SCHEMA.md           # Conventions, structure rules, domain config
├── index.md            # Sectioned content catalog with one-line summaries
├── log.md              # Chronological action log (append-only, rotated yearly)
├── raw/                # Layer 1: Immutable source material
│   ├── articles/       # Web articles, clippings
│   ├── papers/         # PDFs, arxiv papers
│   ├── transcripts/    # Meeting notes, interviews
│   └── assets/         # Images, diagrams referenced by sources
├── entities/           # Layer 2: Entity pages (people, orgs, products, models)
├── concepts/           # Layer 2: Concept/topic pages
├── comparisons/        # Layer 2: Side-by-side analyses
└── queries/            # Layer 2: Filed query results worth keeping
```

<!-- ascii-guard-ignore-end -->

**第 1 层 — 原始资料（Raw Sources）：** 不可变。智能体仅读取但从不修改这些文件。
**第 2 层 — Wiki（The Wiki）：** 由智能体维护的 Markdown 文件。由智能体创建、更新并建立交叉引用。
**第 3 层 — 模式规范（The Schema）：** `SCHEMA.md` 定义了结构、约定以及标签分类体系。

## 恢复已有 Wiki（关键 — 每次会话都要执行）

当用户已有 Wiki 时，**在执行任何操作之前务必先熟悉上下文**：

① **读取 `SCHEMA.md`** — 了解领域、约定以及标签分类体系。
② **读取 `index.md`** — 了解已有哪些页面及其摘要。
③ **浏览最近的 `log.md`** — 读取最后 20-30 条记录，了解近期活动。

```bash
WIKI="${WIKI_PATH:-$HOME/wiki}"
# Orientation reads at session start
read_file "$WIKI/SCHEMA.md"
read_file "$WIKI/index.md"
read_file "$WIKI/log.md" offset=<last 30 lines>
```

只有在熟悉上下文之后，才能进行摄取、查询或 lint 检查。这样可以避免：

- 为已存在的实体创建重复页面
- 遗漏指向已有内容的交叉引用
- 违背模式规范中的约定
- 重复已经记录在案的工作

对于大型 Wiki（100+ 页面），在创建任何新内容之前，也应先针对当前主题执行一次快速的 `search_files`。

## 初始化新 Wiki

当用户要求创建或启动一个 Wiki 时：

1. 确定 Wiki 路径（从 `$WIKI_PATH` 环境变量获取，或询问用户；默认为 `~/wiki`）
2. 创建上述目录结构
3. 询问用户该 Wiki 涵盖的具体领域——需明确具体
4. 编写针对该领域定制的 `SCHEMA.md`（见下方模板）
5. 编写带有分段标题的初始 `index.md`
6. 编写包含创建记录的初始 `log.md`
7. 确认 Wiki 已准备就绪，并建议首批要摄取的信息源

### SCHEMA.md 模板

根据用户的领域进行调整。模式规范用于约束智能体行为并确保一致性：

````markdown
# Wiki Schema

## Domain

[What this wiki covers — e.g., "AI/ML research", "personal health", "startup intelligence"]

## Conventions

- File names: lowercase, hyphens, no spaces (e.g., `transformer-architecture.md`)
- Every wiki page starts with YAML frontmatter (see below)
- Use `[[wikilinks]]` to link between pages (minimum 2 outbound links per page)
- When updating a page, always bump the `updated` date
- Every new page must be added to `index.md` under the correct section
- Every action must be appended to `log.md`
- **Provenance markers:** On pages that synthesize 3+ sources, append `^[raw/articles/source-file.md]`
  at the end of paragraphs whose claims come from a specific source. This lets a reader trace each
  claim back without re-reading the whole raw file. Optional on single-source pages where the
  `sources:` frontmatter is enough.

## Frontmatter

```yaml
---
title: Page Title
created: YYYY-MM-DD
updated: YYYY-MM-DD
type: entity | concept | comparison | query | summary
tags: [from taxonomy below]
sources: [raw/articles/source-name.md]
# Optional quality signals:
confidence: high | medium | low # how well-supported the claims are
contested: true # set when the page has unresolved contradictions
contradictions: [other-page-slug] # pages this one conflicts with
---
```
````

`confidence` 和 `contested` 为可选项，但建议在观点性较强或快速演变的主题中使用。Lint 检查会将 `contested: true` 和 `confidence: low` 的页面高亮出来供审阅，以免论据薄弱的主张悄然固化为 Wiki 中公认的事实。

### raw/ 前置元数据（Frontmatter）

原始资料也应包含一小段前置元数据块，以便在重新摄取时检测内容漂移：

```yaml
---
source_url: https://example.com/article # original URL, if applicable
ingested: YYYY-MM-DD
sha256: &lt;hex digest of the raw content below the frontmatter>
---
```

`sha256:` 可让后续重新摄取同一 URL 时，在内容未变化的情况下跳过处理，并在内容发生变化时标记漂移。仅针对正文部分（闭合 `---` 之后的所有内容）计算，而不包含前置元数据本身。

## 标签分类体系

[为该领域定义 10-20 个顶级标签。使用新标签之前，请先在此处添加。]

AI/ML 示例：

- 模型（Models）：model, architecture, benchmark, training
- 人物/机构（People/Orgs）：person, company, lab, open-source
- 技术（Techniques）：optimization, fine-tuning, inference, alignment, data
- 元信息（Meta）：comparison, timeline, controversy, prediction

规则：页面上的每个标签都必须出现在此分类体系中。如果需要使用新标签，请先将其添加到此处再使用。这可以防止标签泛滥。

## 页面阈值

- **创建页面**：当某个实体/概念出现在 2 个及以上信息源中，或对某个信息源至关重要时
- **补充到已有页面**：当信息源提及了已经覆盖的内容时
- **不要创建页面**：对于一笔带过的提及、次要细节或超出领域范围的内容
- **拆分页面**：当页面超过约 200 行时——拆分为带有交叉链接的子主题
- **归档页面**：当页面内容已被完全取代时——移至 `_archive/`，并从索引中移除

## 实体页面

每个重要实体对应一个页面。应包含：

- 概述 / 它是什么
- 关键事实与日期
- 与其他实体的关系（[[wikilinks]]）
- 信息源引用

## 概念页面

每个概念或主题对应一个页面。应包含：

- 定义 / 解释
- 当前知识进展
- 开放性问题或争议
- 相关概念（[[wikilinks]]）

## 对比页面

横向对比分析。应包含：

- 对比的对象及原因
- 对比维度（优先使用表格形式）
- 结论或综合分析
- 信息源

## 更新策略

当新信息与现有内容冲突时：

1. 检查日期 — 较新的信息源通常会取代较旧的信息源
2. 如果确实存在矛盾，注明双方立场并附上日期和信息源
3. 在前置元数据中标记矛盾：`contradictions: [page-name]`
4. 在 lint 报告中标记出来以供用户审阅

````

### index.md 模板

索引按类型分段。每条记录占一行：wikilink + 摘要。

```markdown
# Wiki Index

> Content catalog. Every wiki page listed under its type with a one-line summary.
> Read this first to find relevant pages for any query.
> Last updated: YYYY-MM-DD | Total pages: N

## Entities
<!-- Alphabetical within section -->

## Concepts

## Comparisons

## Queries
````

**扩展规则：** 当任一分段的条目超过 50 条时，按首字母或子领域将其拆分为子分段。当索引总条目超过 200 条时，创建一个 `_meta/topic-map.md`，按主题对页面进行分组以便更快导航。

### log.md 模板

```markdown
# Wiki Log

> Chronological record of all wiki actions. Append-only.
> Format: `## [YYYY-MM-DD] action | subject`
> Actions: ingest, update, query, lint, create, archive, delete
> When this file exceeds 500 entries, rotate: rename to log-YYYY.md, start fresh.

## [YYYY-MM-DD] create | Wiki initialized

- Domain: [domain]
- Structure created with SCHEMA.md, index.md, log.md
```
## 核心操作

### 1. 摄取（Ingest）

当用户提供资料来源（URL、文件、粘贴文本）时，将其整合到 Wiki 中：

① **采集原始资料：**

- URL → 使用 `web_extract` 获取 Markdown，保存至 `raw/articles/`
- PDF → 使用 `web_extract`（支持处理 PDF），保存至 `raw/papers/`
- 粘贴文本 → 保存至对应的 `raw/` 子目录
- 使用具有描述性的文件名：`raw/articles/karpathy-llm-wiki-2026.md`
- **添加原始资料 frontmatter**（`source_url`、`ingested` 以及正文的 `sha256`）。
  重新摄取同一 URL 时：重新计算 sha256 并与已存储的值对比——若一致则跳过，若不同则标记漂移（drift）并更新。这一步开销极低，适合在每次重新摄取时执行，能够及时捕获源站内容的静默变更。

② **与用户讨论要点**——有哪些值得关注的发现、对该领域有何重要意义。（在自动化/定时任务场景中跳过此步，直接继续。）

③ **检查现有内容**——搜索 `index.md` 并使用 `search_files` 查找已提及实体/概念的现有页面。这是不断生长的知识库与一堆重复页面之间的关键区别。

④ **撰写或更新 Wiki 页面：**

- **新建实体/概念：** 仅当满足 `SCHEMA.md` 中的页面阈值（在 2 个及以上来源中被提及，或在单个来源中处于核心地位）时才创建页面
- **更新现有页面：** 补充新信息、更新事实、更新 `updated` 日期。当新信息与现有内容相矛盾时，遵循更新策略（Update Policy）。
- **交叉引用：** 每个新建或更新的页面都必须通过 `[[wikilinks]]` 链接到至少 2 个其他页面，并检查现有页面是否已反向链接回来。
- **标签：** 仅使用 `SCHEMA.md` 分类体系（taxonomy）中定义的标签
- **来源溯源：** 在综合了 3 个及以上来源的页面中，为可追溯至特定来源的论断段落追加 `^[raw/articles/source.md]` 标记。
- **置信度：** 对于主观观点较多、快速变化或单一来源的论断，在 frontmatter 中设置 `confidence: medium` 或 `low`。除非论断得到多个来源的充分支持，否则不要标记为 `high`。

⑤ **更新导航：**

- 将新页面按字母顺序添加到 `index.md` 对应的分类下
- 更新索引页眉中的“Total pages”计数与“Last updated”日期
- 追加至 `log.md`：`## [YYYY-MM-DD] ingest | Source Title`
- 在日志条目中列出所有创建或更新的文件

⑥ **向用户报告变更内容**——列出所有创建或更新的文件。

单份资料可能会触发 5 到 15 个 Wiki 页面的更新。这是正常且符合预期的现象——正是知识复利效应的体现。

### 2. 查询（Query）

当用户就 Wiki 所属领域提问时：

① **阅读 `index.md`** 以定位相关页面。
② **对于超过 100 页的 Wiki**，还应使用 `search_files` 跨所有 `.md` 文件搜索关键词——仅靠索引可能会遗漏相关内容。
③ **使用 `read_file` 阅读相关页面**。
④ **基于已整理的知识综合生成答案**。引用所依据的 Wiki 页面：“基于 [[page-a]] 和 [[page-b]]……”
⑤ **将有价值的答案归档回 Wiki**——如果该答案是一份颇具分量的对比分析、深度剖析或全新综合结论，请在 `queries/` 或 `comparisons/` 中创建页面。不要归档琐碎的简单查询——只保留那些重新推导成本较高的答案。
⑥ **更新 `log.md`**，记录本次查询及是否已归档。

### 3. Lint 检查

当用户要求对 Wiki 进行 lint、健康检查或审计时：

① **孤立页面（Orphan pages）：** 查找没有任何其他页面通过 `[[wikilinks]]` 指向的页面。

```python
# Use execute_code for this — programmatic scan across all wiki pages
import os, re
from collections import defaultdict
wiki = "<WIKI_PATH>"
# Scan all .md files in entities/, concepts/, comparisons/, queries/
# Extract all [[wikilinks]] — build inbound link map
# Pages with zero inbound links are orphans
```

② **损坏的双向链接（Broken wikilinks）：** 查找指向不存在页面的 `[[links]]`。

③ **索引完整性：** 每个 Wiki 页面都应出现在 `index.md` 中。将文件系统与索引条目进行比对。

④ **Frontmatter 校验：** 每个 Wiki 页面都必须包含所有必填字段（`title, created, updated, type, tags, sources`），且标签必须属于分类体系。

⑤ **过期内容：** 检查 `updated` 日期比提及同一实体的最新来源早 90 天以上的页面。

⑥ **内容矛盾：** 检查同一主题下存在冲突论断的页面。查找共享标签/实体但陈述不同事实的页面，并将所有带有 `contested: true` 或 `contradictions:` frontmatter 的页面汇总出来供用户审阅。

⑦ **质量信号：** 列出标记为 `confidence: low` 的页面，以及仅引用单一来源但未设置置信度字段的页面——这些页面可作为补充佐证或降级为 `confidence: medium` 的候选。

⑧ **来源漂移：** 对 `raw/` 中带有 `sha256:` frontmatter 的每个文件重新计算哈希并标记不匹配项。不匹配说明原始文件被修改过（不应发生——`raw/` 是不可变的），或者所摄取的 URL 内容此后发生了变化。这不属于硬性错误，但值得报告。

⑨ **页面篇幅：** 标记超过 200 行的页面——作为拆分的候选对象。

⑩ **标签审计：** 列出所有正在使用的标签，标记任何不在 `SCHEMA.md` 分类体系中的标签。

⑪ **日志轮转：** 若 `log.md` 超过 500 条记录，则进行轮转归档。

⑫ **报告检查结果**，附带具体文件路径与建议操作，并按严重程度分组（损坏链接 > 孤立页面 > 来源漂移 > 存在争议的页面 > 过期内容 > 风格问题）。

⑬ **追加至 `log.md`：** `## [YYYY-MM-DD] lint | N issues found`

### 4. 类型化图谱（Typed Graph，按需启用）

仅当用户要求处理图谱形态的任务时使用：如类型化关系（“谁收购了谁”）、多跳推理问题、合并重复实体或事件时间线。请先阅读 `references/typed-graph.md`。它会在 `SCHEMA.md` 中引入可选的 `relations:` frontmatter 字段和 `## Relations` 章节（仅在用户批准后写入）；它绝不会改变常规摄取流程，且每次实体合并都会在应用前先向用户提议。不包含该 schema 章节的 Wiki 不处于图谱模式。

## 使用 Wiki

### 搜索

```bash
# Find pages by content
search_files "transformer" path="$WIKI" file_glob="*.md"

# Find pages by filename
search_files "*.md" target="files" path="$WIKI"

# Find pages by tag
search_files "tags:.*alignment" path="$WIKI" file_glob="*.md"

# Recent activity
read_file "$WIKI/log.md" offset=<last 20 lines>
```

### 批量摄取

当一次性摄取多个来源时，请批量执行更新：

1. 先阅读所有来源
2. 识别所有来源中的所有实体和概念
3. 一次性检查所有实体的现有页面（一次搜索遍历，而非 N 次）
4. 在一轮操作中完成页面的创建/更新（避免重复修改）
5. 在最后统一更新一次 `index.md`
6. 撰写一条涵盖本批次的日志条目

### 归档

当内容完全被取代或领域范围发生变更时：

1. 若 `_archive/` 目录不存在则创建之
2. 将页面连同其原始路径结构移动至 `_archive/`（例如 `_archive/entities/old-page.md`）
3. 从 `index.md` 中移除
4. 更新所有链接到该页面的其他页面——将双向链接替换为纯文本加“（已归档）”
5. 记录归档操作日志

### Obsidian 集成

该 Wiki 目录开箱即用，可直接作为 Obsidian 仓库（vault）：

- `[[wikilinks]]` 会渲染为可点击链接
- 关系图谱（Graph View）可可视化呈现知识网络
- YAML frontmatter 可驱动 Dataview 查询
- `raw/assets/` 文件夹用于存放通过 `![[image.png]]` 引用的图片

为获得最佳体验：

- 将 Obsidian 的附件文件夹设置为 `raw/assets/`
- 在 Obsidian 设置中启用“Wikilinks”（通常默认开启）
- 安装 Dataview 插件，以执行诸如 `TABLE tags FROM "entities" WHERE contains(tags, "company")` 的查询

如果将 Obsidian skill 与本 skill 搭配使用，请将 `OBSIDIAN_VAULT_PATH` 设置为与 Wiki 路径相同的目录。

### Obsidian Headless（服务器与无界面设备）

在没有显示器的设备上，可使用 `obsidian-headless` 替代桌面端应用。它无需 GUI 即可通过 Obsidian Sync 同步仓库——非常适合在服务器上由智能体写入 Wiki，同时在另一台设备上通过 Obsidian 桌面端阅读的场景。

**配置步骤：**

```bash
# Requires Node.js 22+
npm install -g obsidian-headless

# Login (requires Obsidian account with Sync subscription)
ob login --email <email> --password '<password>'

# Create a remote vault for the wiki
ob sync-create-remote --name "LLM Wiki"

# Connect the wiki directory to the vault
cd ~/wiki
ob sync-setup --vault "<vault-id>"

# Initial sync
ob sync

# Continuous sync (foreground — use systemd for background)
ob sync --continuous
```

**通过 systemd 实现后台持续同步：**

```ini
# ~/.config/systemd/user/obsidian-wiki-sync.service
[Unit]
Description=Obsidian LLM Wiki Sync
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/path/to/ob sync --continuous
WorkingDirectory=%h/wiki
Restart=on-failure
RestartSec=10

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload
systemctl --user enable --now obsidian-wiki-sync
# Enable linger so sync survives logout:
sudo loginctl enable-linger $USER
```

这样即可实现智能体在服务器上写入 `~/wiki`，同时你在笔记本电脑或手机上的 Obsidian 中浏览同一仓库——变更会在数秒内同步显示。

## 常见陷阱

- **绝不修改 `raw/` 中的文件**——原始资料是不可变的，任何勘误都应写入 Wiki 页面中。
- **始终先对齐上下文**——在新会话中执行任何操作前，先阅读 SCHEMA + index + 最近日志。跳过此步会导致内容重复与遗漏交叉引用。
- **始终更新 `index.md` 和 `log.md`**——跳过这一步会导致 Wiki 退化。它们是整个知识库的导航主干。
- **不要为一笔带过的提及创建页面**——遵循 `SCHEMA.md` 中的页面阈值。脚注中仅出现一次的名称不值得单独建立实体页面。
- **不要创建没有交叉引用的页面**——孤立页面是不可见的。每个页面都必须链接到至少 2 个其他页面。
- **必须包含 Frontmatter**——它是实现搜索、过滤与过期检测的基础。
- **标签必须来自既定分类体系**——自由发挥的标签最终会沦为噪声。请先将新标签添加到 `SCHEMA.md`，然后再使用。
- **保持页面易于扫读**——一个 Wiki 页面应能在 30 秒内读完。超过 200 行的页面应进行拆分，将详细分析移至专门的深度剖析页面。
- **大规模更新前先征询确认**——如果一次摄取将修改 10 个及以上现有页面，请先与用户确认影响范围。
- **定期轮转日志**——当 `log.md` 超过 500 条记录时，将其重命名为 `log-YYYY.md` 并重新开始记录。智能体应在 lint 检查期间核查日志大小。
- **明确处理内容矛盾**——切勿静默覆盖。应同时保留双方论断及对应日期，在 frontmatter 中加以标记，并提请用户审阅。

## 相关工具

[llm-wiki-compiler](https://github.com/atomicmemory/llm-wiki-compiler) 是一个受 Karpathy 同款理念启发的 Node.js CLI，用于将原始资料编译为概念型 Wiki。它兼容 Obsidian，因此希望使用定时任务或 CLI 驱动编译流水线的用户，可以将其指向本 skill 维护的同一个仓库。权衡取舍在于：它接管了页面生成（取代了智能体在页面创建上的判断），且主要针对小型语料库进行了调优。如果你需要智能体全程参与策划与维护（agent-in-the-loop curation），请使用本 skill；如果你希望对源目录进行批量编译，则可使用 llmwiki。
