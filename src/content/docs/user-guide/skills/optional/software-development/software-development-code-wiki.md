---
title: "Code Wiki — 为任意代码库生成 Wiki 文档与 Mermaid 图表"
sidebar_label: "Code Wiki"
description: "为任意代码库生成 Wiki 文档与 Mermaid 图表"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Code Wiki

为任意代码库生成 Wiki 文档与 Mermaid 图表。

## 技能元数据

|          |                                                                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/software-development/code-wiki` 安装                                                                                                       |
| 路径     | `optional-skills/software-development/code-wiki`                                                                                                                                       |
| 版本     | `0.1.0`                                                                                                                                                                                |
| 作者     | Teknium (teknium1), Hermes Agent                                                                                                                                                       |
| 许可证   | MIT                                                                                                                                                                                    |
| 平台     | linux, macos, windows                                                                                                                                                                  |
| 标签     | `Documentation`, `Mermaid`, `Architecture`, `Diagrams`, `Wiki`, `Code-Analysis`                                                                                                        |
| 相关技能 | [`codebase-inspection`](../../bundled/software-development/software-development-codebase-inspection.md), [`github`](../../bundled/software-development/software-development-github.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Code Wiki 技能

为任意代码库生成完整的 Wiki——包括概览、架构、各模块深度解析、Mermaid 类图和时序图。灵感源自 Google CodeWiki，但适用于本地仓库、私有仓库以及任何编程语言。仅使用现有的 Hermes 工具（`terminal`、`read_file`、`search_files`、`write_file`）；无需 Docker、无需外部服务，也无需额外依赖。

此技能生成**参考文档**（是什么 / 如何运作），而不生成战略性叙事文档（为什么——那是另一项技能的职责）。

## 适用场景

- 用户提出“为这个代码库编写文档”、“生成 Wiki”、“绘制架构图”等需求
- 刚接触一个不熟悉的仓库，希望获得结构化的参考资料
- 用户提供了一个 GitHub URL 并要求生成文档
- 需要一份可在 GitHub 上正常渲染的稳定产物（Markdown + Mermaid）

以下情况请**不要**使用此技能：

- 单个文件或单个函数的文档——直接回答即可
- 某个特定端点的 API 参考——使用 `read_file` 查看并直接在对话中解答
- 战略性的“为什么存在此项目”叙事说明——属于不同技能、不同用途
- 用户在当前会话中正在积极开发的代码库——随问随答即可

## 前置条件

- 无需环境变量。
- `PATH` 中需包含 `git`，用于仓库 SHA 追踪和远程仓库克隆。
- 可选：`pygount`，用于语言分布统计（参见 `codebase-inspection` 技能）。

## 运行方式

在目标仓库根目录中通过 `terminal` 工具调用，然后使用 `read_file` / `search_files` / `write_file` 生成 Wiki。默认输出位置为 `~/.hermes/wikis/<repo-name>/`。仅在用户明确要求时，才写入仓库内部（`docs/wiki/`）。

## 快速参考

| 步骤 | 操作                                                                                     |
| ---- | ---------------------------------------------------------------------------------------- |
| 1    | 解析目标——当前本地工作目录、指定路径，或使用 `git clone --depth 50 <url>` 克隆到临时目录 |
| 2    | 扫描结构——执行 `ls`、`find -maxdepth 3`，查看清单文件和 README                          |
| 3    | 挑选 8–10 个要记录的模块                                                                 |
| 4    | 编写 `README.md`（概览 + 模块映射）                                                      |
| 5    | 编写带有 Mermaid 流程图的 `architecture.md`                                              |
| 6    | 在 `modules/` 下编写各模块文档                                                           |
| 7    | 编写 `diagrams/class-diagram.md`（Mermaid classDiagram）                                 |
| 8    | 编写 `diagrams/sequences.md`（Mermaid sequenceDiagram，包含 2–4 个工作流）               |
| 9    | 编写 `getting-started.md`                                                                |
| 10   | 如适用则编写 `api.md`，否则跳过                                                          |
| 11   | 编写 `.codewiki-state.json`                                                              |
| 12   | 向用户汇报文件路径                                                                       |
## 执行步骤

### 1. 解析目标仓库

对于 GitHub URL：

```bash
WIKI_TMP=$(mktemp -d)
git clone --depth 50 <url> "$WIKI_TMP/repo"
cd "$WIKI_TMP/repo"
REPO_SHA=$(git rev-parse HEAD)
REPO_NAME=$(basename <url> .git)
```

对于本地路径（若未提供则使用当前工作目录）：

```bash
cd <path>
REPO_SHA=$(git rev-parse HEAD 2>/dev/null || echo "uncommitted")
REPO_NAME=$(basename "$PWD")
```

然后设置输出目录：

```bash
OUTPUT_DIR="$HOME/.hermes/wikis/$REPO_NAME"
mkdir -p "$OUTPUT_DIR/modules" "$OUTPUT_DIR/diagrams"
```

### 2. 扫描仓库结构

使用 `search_files` 梳理目录树（`target="files"`，按主要语言设置 `pattern="*.<ext>"`，`path="."`；跳过 `node_modules`、`venv`、`dist`、`build`、`target` 下的匹配项），使用 `read_file` 读取清单文件，其余部分使用 `terminal` 工具完成：

```bash
# Language breakdown (skip if pygount unavailable)
pygount --format=summary \
  --folders-to-skip=".git,node_modules,venv,.venv,__pycache__,.cache,dist,build,target" \
  . 2>/dev/null || true
```

接着使用 `read_file` 读取相关的清单文件（`package.json`、`pyproject.toml`、`setup.py`、`Cargo.toml`、`go.mod`、`pom.xml`、`build.gradle`）以及项目 README。应使用 `search_files target='files'` 查找这些文件，而不要凭猜测使用文件名。

### 3. 选择要编写文档的模块

首轮分析将模块数上限控制为 **8–10 个**。按语言的划分经验如下：

- Python：顶层包（包含 `__init__.py` 的目录），以及子系统目录
- JS/TS：`src/<subdir>`、顶层工作区目录
- Rust：工作区中的每个 crate，或顶层 `src/<module>` 目录
- Go：每个顶层包目录
- 混合语言/不熟悉的项目：包含源码的顶层目录（不含配置文件与测试目录）

对于超大型仓库，按以下顺序确定优先级：

1. 被导入次数（被众多其他模块导入的通常是核心模块）
2. 代码行数（LOC，体量较大的模块通常值得单独成文）
3. 在 README / 顶层文档中提及的频率

在为大型仓库生成各模块文档之前，先向用户列出模块清单——这样用户有机会调整方向。

### 4. 编写 `README.md`

使用 `read_file` 读取项目本身的 README 以及最核心的 2–3 个入口文件，然后通过 `write_file` 写入：

```markdown
# <Project Name>

<One paragraph: what it is and what it's for. Self-contained — don't assume the
reader has the source README.>

## Key Concepts

- **<Concept 1>** — <one line>
- **<Concept 2>** — <one line>

## Entry Points

- [`path/to/main.py`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>) — <what runs when you start it>
- [`path/to/cli.py`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>) — <CLI surface>

## High-Level Architecture

<2-3 sentences. Detail goes in architecture.md.>

See [architecture.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/architecture.md).

## Module Map

| Module                                                                                                                                  | Purpose            |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| [`<module>`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/modules/<module>.md) | <one-line purpose> |

## Getting Started

See [getting-started.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/getting-started.md).
```

在本地模式下，链接目标使用相对路径；对于克隆的仓库，则使用 `https://github.com/<owner>/<repo>/blob/<sha>/<path>`，以确保链接在后续提交后依然有效。

### 5. 编写 `architecture.md`

````markdown
# Architecture

<2-3 paragraphs: shape of the system. What talks to what. Where data enters,
where it exits, where state lives.>

## Components

- **<Component>** — <1-2 sentences>. See [`modules/<module>.md`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/modules/<module>.md).

## System Diagram

```mermaid
flowchart TD
    User([User]) --> Entry[Entry Point]
    Entry --> Core[Core Engine]
    Core --> StorageA[(Database)]
    Core --> ExternalAPI{{External API}}
```

## Data Flow

1. **<Step>** — [`<file>`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>)
2. **<Step>** — [`<file>`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>)

## Key Design Decisions

- <Anything load-bearing the reader should know>
````

**Mermaid 形状语义：**

- `[]` = 组件
- `[()]` = 数据库 / 存储
- `{{}}` = 外部服务
- `(())` = 入口点或终端
- `-->` = 同步调用，`-.->` = 异步/事件

每张图限制在约 20 个节点以内。如果规模更大，请拆分为多张子图。

### 6. 在 `modules/` 中编写各模块文档

对于每个选定的模块，使用 `ls` 查看其目录结构，找出最重要的 3–5 个文件（依据文件大小、是否命名为 `core.py` / `main.py` / `__init__.py`，或是否被频繁导入），然后用 `read_file` 读取这些文件（使用 `offset` / `limit` 仅读取所需内容；查找特定符号时优先使用 `search_files`）。

```markdown
# Module: `<module>`

<1-2 sentence purpose.>

## Responsibilities

- <bullet>
- <bullet>

## Key Files

- [`<module>/<file>`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>) — <what it does>

## Public API

<Functions/classes/constants other code uses. Group related items. Show
signatures, not full implementations.>

## Internal Structure

<How the module is organized internally. State management.>

## Dependencies

- **Used by:** <other modules>
- **Uses:** <other modules + external libs>

## Notable Patterns / Gotchas

- <Anything non-obvious>
```

### 7. 编写 `diagrams/class-diagram.md`

挑选最重要的 5–10 个类或类型，使用 `read_file` 读取后按以下格式编写：

````markdown
# Class Diagram

## Core Types

```mermaid
classDiagram
    class Agent {
        +string name
        +list~Tool~ tools
        +chat(message) string
    }
    class Tool {
        <<interface>>
        +name string
        +execute(args) any
    }
    Agent --> Tool : uses
    Tool <|-- TerminalTool
    Tool <|-- WebTool
```

## Notes

<Anything the diagram can't express — lifecycle, threading, etc.>
````

对于没有“类”概念的语言（如 Go、C、Rust）：可用该图表示结构体（struct）之间的关系，或直接跳过 `class-diagram.md`，改在 `architecture.md` 中用文字说明。不要生搬硬套。

### 8. 编写 `diagrams/sequences.md`

挑选最重要的 2–4 个工作流。在代码中追踪每条调用路径（读取入口点并跟进函数调用），然后按以下格式编写：

````markdown
# Sequence Diagrams

## Workflow: <Name>

<1 sentence describing what this does and when it runs.>

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Agent
    participant LLM
    User->>CLI: types message
    CLI->>Agent: chat(message)
    Agent->>LLM: API call
    LLM-->>Agent: response + tool_calls
    Agent->>Agent: execute tools
    Agent-->>CLI: final response
```

### Walkthrough

1. **User input** — [`cli.py:HermesCLI.run_session`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>)
2. **Message dispatch** — [`run_agent.py:AIAgent.chat`](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/<link>)
````

不要凭空捏造参与者。图中的每个方框都必须对应代码里真实存在的组件，确保读者能在源码中找到。

### 9. 编写 `getting-started.md`

````markdown
# Getting Started

## Prerequisites

<From manifest files + README. Be specific — versions if pinned.>

## Installation

```bash
<exact commands>
```

## First Run

```bash
<minimum command to see the system do something useful>
```

## Common Workflows

### <Workflow 1>

<commands>

## Configuration

- `<config-file>` — <what it controls>
- Env var `<VAR>` — <what it controls>

## Where to Go Next

- Architecture: [architecture.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/architecture.md)
- Module reference: [README.md#module-map](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/software-development/code-wiki/README.md#module-map)
````

### 10. 编写 `api.md`（若不适用则跳过）

仅当项目是程序库（library）或 API 服务器时才编写此文件。若适用：

- 查找公共 API 暴露面（`__init__.py` 导出项、OpenAPI 规范、路由处理器、导出类型）
- 为每个公共入口记录签名、参数、返回类型及一行简述
- 按类别分组整理

### 11. 写入状态文件

使用 `write_file` 将填充好实际值的状态写入 `$OUTPUT_DIR/.codewiki-state.json`：

```json
{
  "repo_name": "$REPO_NAME",
  "source_path": "$PWD",
  "source_sha": "$REPO_SHA",
  "generated_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "generator": "hermes-agent code-wiki skill v0.1.0",
  "modules_documented": []
}
```

### 12. 向用户汇报

明确说明生成了哪些内容以及存放位置：

```
Generated wiki at ~/.hermes/wikis/<repo-name>/:
  README.md                   project overview, module map
  architecture.md             system architecture + flowchart
  getting-started.md          setup, first run, workflows
  modules/<N files>           per-module deep-dives
  diagrams/architecture.md    Mermaid flowchart
  diagrams/class-diagram.md   Mermaid class diagram
  diagrams/sequences.md       Mermaid sequence diagrams
```

如果你曾将仓库克隆到临时目录，请提醒用户在检查完 Wiki 后可以将其删除（`rm -rf "$WIKI_TMP"`）。

## 范围控制

为一个 50 万行代码（500K-LOC）的 monorepo 生成完整 Wiki 会消耗大量 token。默认应限制探索范围：

- 初始扫描：目录深度最多 3 层
- 模块文档：除非用户主动扩大范围，否则最多涵盖 10 个模块
- 文件读取：优先用 `search_files` 查找符号并配合带 `offset`/`limit` 的 `read_file`，而非通篇读取全文
- 跳过第三方引入或自动生成的代码（`vendor/`、`third_party/`、生成代码、`_pb2.py`、`.min.js`）

如果用户明确要求“全面详尽地处理整个项目”，请照办——但先大致估算开销并确认：“该仓库约有 ~340 个源文件，全面覆盖开销较大——是否确认继续？”

## 重新运行 / 更新

如果目标路径下已存在 `.codewiki-state.json`：

- 读取其中记录的上一次 SHA 与模块列表
- 如果源码 SHA 一致：询问用户是要重新生成还是跳过
- 如果 SHA 不同：建议仅重新生成包含变更文件的模块（`git diff --name-only <old-sha> HEAD`）

完整的增量重新生成是未来的增强方向——目前来说，重新生成整套文档也是可接受的。

## 常见陷阱

- **杜撰组件。** 图表中的每个节点和声称存在的函数调用都必须真实存在于源码中。先 `read_file` 再编写。自动生成文档最常见的严重错误就是“听起来很合理”的虚构内容。
- **空洞的 AI 套话。** 诸如“This module is responsible for...”之类的表述毫无信息量。请使用贴合业务领域的具体术语，说明该模块实际做什么。
- **用散文复述代码。** 如果模块文档写着“the `process` function processes things by calling `process_item` on each item”，这还不如直接附上函数链接。
- **Mermaid 节点超过 50 个。** 节点过多会导致渲染难以辨认。请将其拆分。
- **把测试、生成代码或第三方依赖当成产品代码来写文档。** 应跳过这些内容。
- **未经询问就写入仓库目录。** 默认输出路径为 `~/.hermes/wikis/`。仅在用户明确要求时才写入仓库内部。
- **Mermaid 特殊字符需要加引号：** 应写为 `A["Tool / Agent"]`，而不是 `A[Tool / Agent]`。节点内部换行使用 `<br>`。
- **`SKILL.md` 中的嵌套代码围栏。** 编写包含 Mermaid 代码块的 Markdown 示例时，外层请使用 4 个反引号，以免内层的 3 反引号 ` ```mermaid ` 提前闭合外层代码块。（本 `SKILL.md` 即采用此写法。）
- **`classDiagram` 泛型** 应写成 `~T~`（例如 `List~Tool~`），而不是 `<T>`。
- **GitHub Mermaid 主题是固定的** —— 不要包含 `%%{init: ...}%%` 配置块，它们在渲染时会被剥离。

## 验证

编写完成后，请执行以下检查：

1. **Mermaid 代码块配对平衡** —— 每个文件的起始与结束围栏数量相等：
   ````bash
   for f in "$OUTPUT_DIR"/diagrams/*.md "$OUTPUT_DIR"/architecture.md; do
     opens=$(grep -c '^```mermaid' "$f")
     total=$(grep -c '^```' "$f")
     echo "$f: $opens mermaid blocks, $total total fences (expect total = opens*2)"
   done
   ````
2. **所有预期文件均已生成** ——
   ```bash
   ls "$OUTPUT_DIR"/{README.md,architecture.md,getting-started.md,.codewiki-state.json} \
      "$OUTPUT_DIR"/modules/ "$OUTPUT_DIR"/diagrams/
   ```
3. **模块数量与计划一致** —— `ls "$OUTPUT_DIR/modules" | wc -l` 的结果应等于你在第 3 步中确定的模块数量。
4. **不存在虚构路径** —— 抽查 2–3 个源码链接，确认它们均能解析到真实存在的文件。
