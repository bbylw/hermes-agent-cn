---
title: "Hermes Agent 技能编写 — 编写仓库内 SKILL.md 文件：Frontmatter 与结构"
sidebar_label: "Hermes Agent 技能编写"
description: "编写仓库内 SKILL.md 文件：Frontmatter 与结构"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Hermes Agent 技能编写

编写仓库内 SKILL.md 文件：frontmatter 与结构。

## 技能元数据

|          |                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/software-development/hermes-agent-skill-authoring` 安装           |
| 路径     | `optional-skills/software-development/hermes-agent-skill-authoring`                                           |
| 版本     | `2.0.0`                                                                                                       |
| 作者     | Hermes Agent                                                                                                  |
| 许可证   | MIT                                                                                                           |
| 支持平台 | linux, macos, windows                                                                                         |
| 标签     | `skills`, `authoring`, `hermes-agent`, `conventions`, `skill-md`                                              |
| 相关技能 | [`requesting-code-review`](../../bundled/software-development/software-development-requesting-code-review.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 编写 Hermes-Agent 技能（仓库内）

## 概述

SKILL.md 可以存放在两个位置：

1. **用户本地：** `~/.hermes/skills/<maybe-category>/<name>/SKILL.md` — 个人专用，不共享。通过 `skill_manage(action='create')` 创建。
2. **仓库内（本技能针对此场景）：** hermes-agent 仓库中的 `skills/<category>/<name>/SKILL.md` 或 `optional-skills/<category>/<name>/SKILL.md` — 会提交至仓库并随包发布。请使用 `write_file` + `git add`。`skill_manage(action='create')` 不会作用于此目录树。

仓库内技能必须满足仓库的**硬性编写标准**（参见 AGENTS.md 中的“Skill authoring standards (HARDLINE)”——该节是权威标准，本技能为实操指南）。审阅者会拒绝违反这些标准的 PR，因此从一开始就遵循规范，比事后返工修补的成本更低。

## 适用场景

- 用户要求你“在此分支 / 仓库 / 提交中”添加一个技能
- 你正在提交一个应随 hermes-agent 一同发布的可复用工作流
- 你正在编辑 `skills/` 或 `optional-skills/` 下的现有技能（小幅修改使用 `patch`，重写使用 `write_file`；`skill_manage` 仍可用于对仓库内技能执行 patch，但不可用于 `create`）
- 不适用于：`~/.hermes/skills/` 中的个人技能（直接使用 `skill_manage` 即可）

## 先确定层级：内置（Bundled）还是可选（Optional）

- **内置（`skills/<category>/`）** — 日常高频使用的能力，广泛适用于各类用户，占用开销低。硬性门槛：你必须能毫不心虚地说出“用户每个月会在 5 个以上会话中加载它”。
- **可选（`optional-skills/<category>/`）** — 小众场景、特定垂直领域（区块链、游戏、金融、单一应用）、定时任务/作业类技能，或任何较重型的技能。通过 `hermes skills install official/<category>/<skill>` 安装。

**拿不准时，选可选（optional）。** 后续升级为内置很容易，而降级则会产生不必要的折腾。“对任何确实需要它的人会很有用”是可选层级的理由，而不是内置层级的理由。

按工具**本身是什么**来选择分类，而不是按它“感觉像什么”（AI 智能体 CLI 应放入 `autonomous-ai-agents/`，即便它“感觉像是效率工具”）。请使用 `search_files(pattern='*', target='files', path='skills')` 确认现有分类，不要随意发明新的顶级分类。

**禁止编写路由/索引/枢纽类技能。** 若一个技能的核心内容只是指向同级技能的路由表，它会增加一层间接跳转，并重复同级技能自身的 `When to Use` 触发条件。如果去掉“请改用技能 X”这类指针后该技能就空无一物，就不要编写它——技能目录和各同级技能的触发条件已经承担了这个职责。

## 必需的 Frontmatter

校验器的权威实现为：`tools/skill_manager_tool.py::_validate_frontmatter`。校验器的硬性要求如下：

- 首字节必须以 `---` 开头（前面不能有空行）。
- 正文前必须以 `\n---\n` 结束。
- 必须能解析为 YAML 映射（mapping）。
- 必须包含 `name` 字段。
- 必须包含 `description` 字段（校验器上限为 1024 个字符——但请参见下文更严格的仓库硬性标准）。
- 结束的 `---` 之后必须有非空正文。

仓库标准格式（即使校验器未强制检查，也应包含所有字段）：

```yaml
---
name: my-skill-name # lowercase, hyphens, ≤64 chars (MAX_NAME_LENGTH)
description: Concise capability statement, under sixty chars.
version: 0.1.0 # semver; new skills start at 0.1.0
author: Real Name (github-handle), Hermes Agent
license: MIT
platforms: [linux, macos, windows] # audit, don't guess — see Platform Gating
metadata:
  hermes:
    tags: [Short, Descriptive, Tags]
    related_skills: [other-in-repo-skill]
---
```

### `description` 规则（硬性标准——校验器的 1024 字符限制并非仓库标准）

- **≤ 60 个字符。** 一句话。以英文句号结尾。
- 说明能力本身，而非实现方式，也不要重复技能名称或其分类名称（索引会在技能上方打印分类）。
- 禁用营销词汇（如“powerful”、“comprehensive”、“seamless”、“advanced”）。
- 60 个字符是系统提示词技能索引显示的宽度；`skill_manage` 会拒绝超过此长度的新增或修改后描述，而索引会在单词边界处截断超长的历史遗留描述。
- 如果描述中包含 `:`，请用双引号包裹，否则 YAML 会将其解析为映射，导致文档生成器崩溃。引号不计入 60 个字符内。

正面示例：`Track named companies for material news with cited digests.`
反面示例：`Use when a user asks to monitor named competitors or companies for product launches, pricing changes, funding, ...`（240 个字符——审阅时会被拒绝）

### `author` 规则

- **人类作者署名在前**，随后将“Hermes Agent”作为次要协作者列出：`Ben Barclay (benbarclay), Hermes Agent`。
- 贡献的技能绝不能仅填写 `author: Hermes Agent`——即便（尤其是）文本由智能体起草，也要署名人类作者，而非工具。
- 维护者编写的技能：`Teknium (teknium1), Hermes Agent`。

### `related_skills` 规则

- 每一项都必须指向与你 PR 处于同一目录树状态的现有**仓库内**技能。不要引用仅处于规划中、位于其他 PR 中，或仅存在于 `~/.hermes/skills/` 中的技能。
- 逐项核验：`search_files(pattern='<name>', target='files', path='skills')`（以及 `optional-skills/`）。

## 平台限制（Platform Gating）：务必审计，切勿盲信

`platforms:` 根据宿主操作系统控制技能加载。请依据技能正文和脚本实际调用的内容来设置：

| 技能仅使用……                                       | `platforms:`              |
| -------------------------------------------------- | ------------------------- |
| Hermes 工具 + Python 标准库 + 跨平台 CLI           | `[linux, macos, windows]` |
| bash 管道、`grep`/`awk`/`sed` 命令链、heredoc      | `[linux, macos]`          |
| `osascript`、`defaults`、`pmset`                   | `[macos]`                 |
| `apt`/`systemctl`/`/proc`                          | `[linux]`                 |

<!-- no-tmp: ok — names the anti-pattern skill authors must avoid -->

在 `scripts/` 中需排查的仅限 POSIX 的信号特征：`fcntl`、`termios`、`pty`、`os.fork`、`os.killpg`、`signal.SIGKILL`、`os.kill(pid, 0)` 存活检测，以及硬编码的 `/tmp`、`/proc`、`/etc`。默认原则：优先将其修复为跨平台实现（`tempfile.gettempdir()`、`pathlib.Path`、`psutil.pid_exists`）；仅当依赖确实绑定特定平台时才收窄范围，并在 `## Pitfalls` 中说明原因。

## 篇幅限制

- 完整的 SKILL.md 强制上限为 ≤ 100,000 个字符（`MAX_SKILL_CONTENT_CHARS`），但目标篇幅应为**简单技能约 100 行，复杂技能约 200 行**。同类技能通常在 8-14k 字符之间。
- 篇幅较大或特定分支相关的材料应放入 `references/*.md`、`templates/` 或 `scripts/`——在 SKILL.md 中通过路径引用，而非内联写入。
- 不要指望模型在每次调用时都临时手写解析器或复杂逻辑——应将辅助脚本随技能一起放在 `scripts/` 中，并通过路径引用。

## 正文结构（现代章节顺序）

```
# <Skill> Skill
2-3 sentence intro: what it does, what it doesn't do, dependency stance.

## When to Use          — bulleted triggers (+ "Don't use for:" counter-triggers)
## Prerequisites        — exact env vars, installs, API key sourcing
## How to Run           — canonical invocation through the `terminal` tool
## Quick Reference      — flat command list, no narration
## Procedure            — numbered steps, each with a checkable completion criterion
## Pitfalls             — known limits, things that look broken but aren't
## Verification         — how to prove the skill worked
```

并非每个技能都需要全部章节（例如纯步骤的任务型技能可能不需要 Quick Reference），但 When to Use + 可执行的主体内容 + Pitfalls + Verification 是最低要求。删掉营销性质的引言、空洞无用的“Setup Check”，以及在 Prerequisites 中已经说明过的环境变量重复解释。

### 引用 Hermes 工具，而非原始 Shell 命令

当技能需要某种能力时，请用反引号写出对应的 Hermes 工具名：`terminal`、`read_file`、`write_file`、`patch`、`search_files`、`web_search`、`web_extract`、`browser_exec`、`vision_analyze`、`delegate_task`、`cronjob`。不要直接写智能体已有封装的工具对应的 Shell 命令（`grep` → `search_files`，`cat` → `read_file`，`sed`/`awk` → `patch`，`find`/`ls` → `search_files target='files'`）。封装 CLI 的技能应将调用表述为 `terminal(command="{tool} ...", timeout=...)`——仅写裸 Shell 文本（如“run `foo --version`”）属于会导致审阅被拒的不合规写法。如果技能依赖 MCP 服务器，请明确写出其名称，并在 Prerequisites 中记录配置方法。

### 严禁使用本机绝对路径

请编写相对于仓库的路径（`skills/...`、`tools/skill_manager_tool.py`）。若在提交的技能中硬编码 `/home/<you>/...` 路径，在其他所有用户的环境中都会失效，并在审阅时立即被标红拦截。

## 编写质量原则

技能的存在是为了让智能体的执行流程更具可预测性——使智能体能够稳定遵循同样有效的规范。

1. **优先考虑流程可预测性。** 如果某一行内容不能改变行为，就删掉它。
2. **选择恰当的上下文负载。** 描述（description）会在每一轮对话中消耗上下文；具体细节应放在正文或链接的参考文件中。
3. **每个步骤末尾给出完成标准。** 标准应可核验，并在关键处做到穷尽无遗：“核对并列出每一个已修改的文件”远胜于“总结变更”。
4. **将规则与其约束的概念就近放置。**
5. **使用强有力的核心术语**（如“tight loop（紧密循环）”、“root cause（根本原因）”、“regression test（回归测试）”），替代冗长重复的解释。
6. **剔除重复与无效空话。** “Be careful（小心）”和“use best practices（使用最佳实践）”不会改变模型行为——请将其替换为可核验的标准，或直接删除。

## 测试与文档（仓库内技能必需）

1. **测试**位于 `tests/skills/test_<skill>_skill.py`——仅限使用标准库 + pytest + `unittest.mock`，禁止真实网络请求。通过 `scripts/run_tests.sh tests/skills/test_<skill>_skill.py -q` 运行。（通用的 `tests/tools/test_skill_manager_tool.py` 通过并不能证明你的技能本身没问题。）
2. **重新生成文档：** 运行 `python apps/docs/scripts/generate-skill-docs.py`，然后严格控制变更范围——该生成器会重写所有自动生成的页面。请使用 `git checkout --` 还原所有不属于你的文件；最终 diff 只能包含你的 SKILL.md、你的单个技能文档页面、目录中的一行记录，以及 `apps/docs/src/lib/navigation-data.ts` 中的一行新增条目（使用 `search_files(pattern='<your-slug>', path='apps/docs/src/lib/navigation-data.ts')` 验证——必须恰好命中一条，否则该页面将成为孤立页面）。
3. **`.env.example`**（仅当技能需要新环境变量时）：只添加一块界限清晰的注释区块；不要改动文件中的其他任何内容。

## 工作流

1. **调研同类技能：** 使用 `search_files(target='files')` 查看目标分类下的现有技能，并阅读 2-3 个同级 SKILL.md 文件以对齐语气与结构。优先扩展现有技能，而非创建一个窄作用域的同级技能。
2. **确定层级与分类**（见上文）。拿不准时选可选（optional）——并且应在推送前先确认，而不是擅自决定默认行为。
3. **起草技能：** 使用 `write_file` 写入 `skills/<category>/<name>/SKILL.md`（或 `optional-skills/...`）。
4. **本地校验：**
   ```python
   import re, pathlib
   from ruamel.yaml import YAML
   content = pathlib.Path("skills/<category>/<name>/SKILL.md").read_text()
   assert content.startswith("---")
   m = re.search(r'\n---\s*\n', content[3:])
   fm = YAML(typ="safe").load(content[3:m.start()+3])
   assert "name" in fm and "description" in fm
   assert len(fm["description"]) <= 60, f"description {len(fm['description'])} chars — hardline is 60"
   assert fm["description"].endswith(".")
   assert "platforms" in fm
   assert len(content) <= 100_000
   ```
   同时核验 `related_skills` 中的每一项都存在于当前仓库内。
5. **添加测试并重新生成文档**（见上一节）。
6. **执行 git add + commit** 到当前活跃分支；发起 PR。
7. **注意：** 当前会话的技能加载器存在缓存——在开启新会话前，`skill_view` / `skills_list` 不会看到新技能。这是预期行为，并非 bug。
## 编辑仓库中现有的技能

- **小幅修改：** `skill_manage(action='patch', ...)` 和 `patch` 都可用于编辑仓库内的技能。
- **大幅重写：** 使用 `write_file` 重写整个 SKILL.md。
- **配套文件：** 使用 `write_file` 写入技能目录下的 `references/`、`templates/` 或 `scripts/`。
- **务必提交**——仓库内的技能属于源代码，而非运行时状态。当 frontmatter 发生变更时，请重新运行文档生成器。

## 常见误区

1. **对仓库内技能使用 `skill_manage(action='create')`。** 该操作会写入 `~/.hermes/skills/`，而不是仓库目录树。请改用 `write_file`。
2. **把校验器的上限当成评审标准。** 校验器允许最长 1024 个字符的描述，但代码评审会拒绝超过 60 个字符的描述。校验器也不会检查 `platforms:`、作者格式、测试或文档，而代码评审都会逐一检查。
3. **在外部贡献的技能中填写 `author: Hermes Agent`。** 应优先署名人类贡献者。
4. **`---` 之前存在前导空白。** 任何前导空行或 BOM 都会导致校验失败。
5. **描述过于笼统，或触发条件被埋在第 57 个字符之后。**
6. **`related_skills` 指向仓库中不存在的技能**（例如仅存在于用户本地、尚在规划中或位于其他 PR 中的技能）。
7. **与同类技能重复。** 请先调研同一分类下的现有技能，优先扩展已有技能而非新建同类分支技能。
8. **跳过文档生成器，或把无关的生成变更一并推送。** 这两种做法都不对：不重新生成会导致出现没有文档页面的孤立技能；盲目重新生成则会让 diff 急剧膨胀，混入大量其他技能的无关变更。
9. **期望当前会话能立即看到新技能。** 加载器仅在会话启动时初始化。
10. **任由技能文本堆积冗余。** 添加新规则时，请同步删除被它替代的旧表述。

## 验证清单

- [ ] 已审慎确定所属层级（内置技能门槛：每月 5 次以上会话使用；否则放入 `optional-skills/`）
- [ ] 文件位于 `skills/<category>/<name>/SKILL.md` 或 `optional-skills/<category>/<name>/SKILL.md`
- [ ] Frontmatter 从第 0 字节开始以 `---` 开头，并以 `\n---\n` 结束
- [ ] 已包含 `name`、`description`、`version`、`author`、`license`、`platforms` 和 `metadata.hermes.{tags, related_skills}`
- [ ] 描述不超过 60 个字符，为单句，以英文句号结尾，且不含营销词汇
- [ ] `author` 优先署名人类贡献者
- [ ] 已对照实际正文与脚本审计 `platforms:`，而非直接从同类技能复制
- [ ] `related_skills` 中的每一项都能在仓库内解析到对应技能
- [ ] 正文遵循现代章节顺序；命令均通过 Hermes 工具来组织表达
- [ ] 文件中任何位置均不包含本机路径
- [ ] 每个有序步骤都设有可验证的完成标准
- [ ] 位于 `tests/skills/test_<skill>_skill.py` 的测试在 `scripts/run_tests.sh` 下运行通过
- [ ] 已严格控制范围重新生成文档；侧边栏中该 slug 有且仅有一个条目
- [ ] 已在目标分支执行 `git add` 并提交，且已创建 PR
