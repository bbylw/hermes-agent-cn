---
title: "Ast Grep — 通过 ast-grep 进行 AST 感知的结构化代码搜索与重写"
sidebar_label: "Ast Grep"
description: "通过 ast-grep 进行 AST 感知的结构化代码搜索与重写"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Ast Grep

通过 ast-grep 进行 AST 感知的结构化代码搜索与重写。

## Skill metadata

|                |                                                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Source         | Optional — install with `hermes skills install official/software-development/ast-grep`                                                                                                                 |
| Path           | `optional-skills/software-development/ast-grep`                                                                                                                                                        |
| Version        | `1.0.0`                                                                                                                                                                                                |
| Author         | Yeongyu Kim (code-yeongyu), adapted by Hermes Agent                                                                                                                                                    |
| License        | MIT                                                                                                                                                                                                    |
| Platforms      | linux, macos, windows                                                                                                                                                                                  |
| Tags           | `ast`, `codemod`, `refactoring`, `structural-search`, `code-search`, `rewrite`, `tree-sitter`                                                                                                          |
| Related skills | [`simplify-code`](../../bundled/software-development/software-development-simplify-code.md), [`systematic-debugging`](../../bundled/software-development/software-development-systematic-debugging.md) |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# ast-grep

`ast-grep`（二进制也叫 `sg`）是跨 25 种语言的 **AST 感知搜索与重写工具**。它把你的模式当作代码，用解析项目相同的方式解析它，并结构化匹配。每当你的问题依赖 **代码形状** 而非文本字节时，它就是正确工具。

此技能在 `scripts/ast_grep_helper.py` 提供 Python 包装器，以及平台安装脚本 `install.sh`（POSIX）和 `install.ps1`（Windows）。包装器增加离线模式验证、两遍写入技巧和二进制自动解析。把它作为默认入口点。

上游来源：从 [code-yeongyu/ast-grep-skill](https://github.com/code-yeongyu/ast-grep-skill)（MIT）vendored，如 oh-my-openagent 的 shared-skills bundle 所发布。

---

## When to use this skill

每当问题是关于 **代码结构** 而非字节时使用：

- "找出每个接受 `Request` 参数的函数。"
- "把每个 `console.log(x)` 重写为 `logger.info(x)`。"
- "去掉每个 `as any` 强制转换。"
- "把 `require(...)` 替换为 `import` 跨仓库。"
- "找出空的 catch 块。"
- "把 `Optional[X]` 迁移为 `X | None`。"
- "把这个 codemod 应用到这 200 个文件。"
- "运行我们的 YAML lint 规则并显示违规。"

当问题是文本形状（字符串字面量内容、注释、license 头、文件名、跨语言 regex）时切换到 `search_files`。有疑问时问："答案依赖语言的语法树，还是仅文件字节？"前者 ast-grep，后者 search_files。

Hermes 集成说明：

- 通过 `terminal` 工具运行包装器和 `sg`。单引号所有模式，以便 shell 永远不展开 `$VAR`。
- 对匹配周围的 find→read 链，使用 `--json-out` 并用 `execute_code` 处理，而不是通过解释器管道。
- 这是对 Hermes `patch` 工具的补充（不替代）：`patch` 用于你编写的针对性编辑；ast-grep 用于跨多站点的模式驱动批量重写。

---

## Three things the agent must internalize

### 1. ast-grep 不是 regex

通配符是 `$VAR`（一个 AST 节点）和 `$$$`（零个或多个节点）。Regex 语法会静默失败：

| 你写的     | ast-grep 看到的         | 你想要的                                    |
| ---------- | ----------------------- | ------------------------------------------- |
| `foo\|bar` | `foo` 和 `bar` 的按位或 | 运行两次单独搜索                            |
| `.*foo`    | 不可解析                | `$$$ foo`（如果 `$$$` 是节点列表）或使用 rg |
| `\w+`      | 不可解析                | `$VAR` 捕获任何标识符                       |
| `[a-z]`    | 字符类，不可解析        | 切换到 rg                                   |

完整反模式表在 `references/pitfalls.md` §1。包装器的 `validate` 子命令机械地捕获这些 — 在手动调试 "no matches" 前调用它。

### 2. 模式必须是有效代码

模式本身必须能解析。`def $FN($$$):` 会失败，因为尾部 `:` 使其不完整；用 `def $FN($$$)`。`function $NAME` 无参数/函数体失败；用 `function $NAME($$$) { $$$ }`。每种语言的完整表在 `references/pitfalls.md` §2。

### 3. `--update-all` 与 `--json` 互斥（静默）

这是脚本时最大的 gotcha。`sg run -p P -r R --json --update-all` 返回 JSON 但 **不修改文件**。要同时预览和应用，运行 **两遍**：

```bash
sg run -p P -r R --json=compact .   # pass 1: 看会改变什么
sg run -p P -r R --update-all .     # pass 2: 实际应用
```

调用 `replace --apply` 时包装器自动做这个。读 `references/pitfalls.md` §9。

---

## The helper script — `scripts/ast_grep_helper.py`

单文件 Python 3 标准库包装器。所有 OS 相同。agent 的默认入口点。

### `search` — 查找模式的所有匹配

```bash
python scripts/ast_grep_helper.py search 'console.log($MSG)' --lang ts src/
```

先离线验证模式。如果模式看起来像 regex（`\w`、`.*`、`|` 等），包装器以提示退出且从不调用 `sg` — 节省往返。传 `--force` 跳过验证。

标志：

- `--lang ts`（或 25 种语言之一；接受别名如 `js`、`py`、`rs`、`kt`）
- `--globs '!**/*.test.ts'`（可重复；前缀 `!` 排除）
- `-C 3`（上下文行）
- `--json-out`（原始 JSON 而非人类格式）

### `replace` — 按模式重写，默认 dry-run

```bash
# Dry-run 预览（默认 — 不修改文件）
python scripts/ast_grep_helper.py replace 'console.log($MSG)' 'logger.info($MSG)' --lang ts src/

# 实际应用
python scripts/ast_grep_helper.py replace 'console.log($MSG)' 'logger.info($MSG)' --lang ts src/ --apply
```

包装器：

1. 验证 `pattern` 和 `rewrite` 的可提示错误。
2. 用 `--json=compact` 运行 pass 1 收集匹配并显示预览。
3. 如果设置了 `--apply`，运行 pass 2 带 `--update-all` 修改文件。

### `scan` — 运行 YAML 规则

```bash
# 从 cwd 发现 sgconfig.yml 并运行所有规则
python scripts/ast_grep_helper.py scan src/

# 运行单个规则文件
python scripts/ast_grep_helper.py scan -r rules/no-console.yml src/

# 应用自动修复
python scripts/ast_grep_helper.py scan -U src/

# CI 友好的 GitHub 注解
python scripts/ast_grep_helper.py scan --report-style short src/
```

### `validate` — 离线模式检查（不调用 `sg`）

用于 CI lint、pre-commit 钩子和快速健全性检查：

```bash
python scripts/ast_grep_helper.py validate '\w+' --lang ts
# → exit 2: regex \w not supported. Use $VAR for identifiers.

python scripts/ast_grep_helper.py validate 'console.log($MSG)' --lang ts
# → exit 0: pattern looks plausible for ast-grep.
```

### `langs` / `doctor` / `install`

```bash
python scripts/ast_grep_helper.py langs       # 列出 25 种支持语言和别名
python scripts/ast_grep_helper.py doctor      # 检查 ast-grep 二进制可用性
python scripts/ast_grep_helper.py install     # 委托给 install.sh / install.ps1
```

`new` 和 `test` 子命令直接代理到 `sg new` 和 `sg test`。

---

## Direct `sg` use (when the helper isn't enough)

包装器是有主见的。要完全控制，下降到 `sg`。技能在 `references/cli.md` 提供 CLI 速查表。最小惯用法：

```bash
# 搜索
sg run -p 'console.log($MSG)' --lang ts src/

# 搜索 JSON 用于脚本
sg run -p 'console.log($MSG)' --lang ts --json=compact src/

# 重写，dry-run
sg run -p 'console.log($MSG)' -r 'logger.info($MSG)' --lang ts --json=compact src/

# 重写，应用
sg run -p 'console.log($MSG)' -r 'logger.info($MSG)' --lang ts --update-all src/

# 从 stdin 的模式（适合 ad-hoc 实验）
echo 'console.log("hi")' | sg run -p 'console.log($MSG)' --lang js --stdin

# 调试返回 0 匹配的模式
sg run -p '<your pattern>' --lang <lang> --debug-query=ast --stdin <<< '<sample-code>'

# 运行 YAML 规则
sg scan src/

# 内联 YAML 规则（一次性）
sg scan --inline-rules '
id: no-todo
language: TypeScript
severity: warning
rule: { pattern: TODO }' src/
```

在 shell 中直接使用 `sg` 时，**始终单引号模式**，以便 `$VAR` 不被 shell 展开。

---

## Decision tree — what to use, when

<!-- ascii-guard-ignore -->

```
USER asks for "find/rewrite/codemod"
│
├─ structural pattern (function shape, call, class, import, control flow)
│  └→ ast-grep (this skill)
│
├─ text pattern (regex, alternation, character classes, file names)
│  └→ search_files / rg
│
├─ semantic question (what variable does this refer to? does this throw?)
│  └→ LSP tools, TypeScript compiler, Pyright, Semgrep with type inference
│
└─ multiple repos / federated search
   └→ a search engine + then ast-grep / rg / LSP per-repo
```

<!-- ascii-guard-ignore-end -->

如果用户说 "find all" 或 "every"，当目标是有形状的（函数、类、调用、导入、语句）时默认 ast-grep。当目标是文本（字符串内容、注释、license 头、文件名、标识符子串）时默认 search_files。

---

## Always run dry-run first when rewriting

坏模式会静默重写错误的东西。包装器的 `replace` 默认 dry-run 正是为了此。流程是：

1. 搜索确认匹配：`helper search '<pattern>' --lang X .`
2. Dry-run 重写：`helper replace '<pattern>' '<rewrite>' --lang X .`（无 `--apply`）
3. 检查 dry-run 摘要：匹配数、受影响文件、每位置预览。
4. 如果错了：精炼模式，回到步骤 1。
5. 如果对了：`helper replace '<pattern>' '<rewrite>' --lang X . --apply`。

永远不要应用你尚未先 dry-run 的重写。在 git 仓库中 `--apply` 后，提交前用 `git diff --stat` 审查。

---

## When `sg` returns 0 matches but you know the code is there

按优先级：

1. **运行 `helper validate '<pattern>' --lang <lang>`** — 捕获 regex 误用、缺失函数体、Python 尾部冒号。
2. **检查 `--lang`** — `sg` 从扩展名推断；如果你用 `--lang ts`（不是 `tsx`）传 `.tsx` 文件，JSX 不会解析。
3. **检查解析后的模式**：`sg run -p '<pattern>' --lang <lang> --debug-query=ast --stdin <<< '<sample>'`。如果显示 `ERROR` 节点，模式畸形。
4. **检查目标文件的 AST**：`sg run -p '$_' --lang <lang> --debug-query=cst path/to/file | head -40` — 找你要匹配的 `kind`。
5. **尝试 playground**：&lt;https://ast-grep.github.io/playground.html> — 粘贴代码 + 模式，看发生了什么。

不要盲目用变体重试。每个失败都有原因；暴露它。

---

## When to use YAML rules vs inline `-p` patterns

**使用内联 `-p`** 当：

- 一次性 ad-hoc 查询。
- 模式简单（无约束、无修复模板）。
- 你在探索。

**使用 YAML 规则**（`rules/` 下的文件，通过 `sg scan` 运行）当：

- 模式被重用（lint 规则、在 CI 运行的 codemod）。
- 你需要 `constraints`、`transform`、复杂的 `inside`/`has` 或组合逻辑。
- 你想要自动修复（`fix:` 字段）。
- 你想要测试规则（通过 `sg test` 的快照测试）。

完整 YAML 规则 schema 在 `references/yaml-rules.md`。项目设置（`sgconfig.yml`、`ruleDirs`、`utilDirs`）在 `references/sgconfig.md`。

---

## Output discipline

- `sg run --json=compact` 产生匹配对象数组：`{ file, range: {start, end}, text, replacement?, lines, language, ... }`。
- 不带 `--json` 时，`sg` 产生适合终端的人类可读彩色输出。
- 包装器的默认输出是人类可读的（file:line:column + 匹配预览）。传 `--json-out` 得到原始 JSON。
- 包装器的 `replace` 总是总结：匹配数、文件数、每位置预览。

为用户总结时，**始终包含受影响文件数**，而不仅是匹配数。用户关心爆炸半径。

---

## Required reading (in order of priority)

1. `references/patterns.md` — 元变量、命名规则、严格级别。当你不确定为什么模式不匹配时读。
2. `references/pitfalls.md` — 失败模式实地指南。当 0 匹配让你惊讶时读。
3. `references/recipes.md` — 按语言的复制粘贴模式。开始新任务时先读。
4. `references/cli.md` — `sg run`、`sg scan`、`sg test`、`sg new`、`sg lsp`。包装器不够时读。
5. `references/yaml-rules.md` — YAML 规则 schema。当你超越内联模式时读。
6. `references/sgconfig.md` — 项目级配置。为真实项目设置 `sg scan` 时读。
7. `references/install.md` — 按 OS 的安装方法。仅当 `install.sh` / `install.ps1` 失败时读。

---

## Invariants (do not break)

- **搜索前验证。** 当以编程方式发出模式时，先调用 `helper validate`。它捕获占 ~70% "0 匹配" 调试会话的 regex 误用类错误。
- **应用前 dry-run。** 永远不要运行 `sg run -r ... --update-all` 而不先检查匹配。包装器的 `replace` 默认强制这一点。
- **两遍写入。** 当直接使用 `sg` 同时预览和应用时，运行两次调用 — `--json` 忽略 `--update-all`。
- **Shell 中单引号模式。** `'$VAR'` 而非 `"$VAR"`。Shell 在双引号中把 `$VAR` 展开为空字符串，破坏模式。
- **模式是代码，不是 regex。** 当模式需要 `|`、`.*`、`\w` 或 `[a-z]` 时，切换到 search_files。不要试图把 ast-grep 强行塞进 regex 形状。
- **stdin 需要 `--lang`。** 用 `--stdin` 管道时，显式设置 `--lang`；`sg` 不能从扩展名推断。
- **Linux：优先 `ast-grep` 而非 `sg`**，因为 `sg` 与 `util-linux` 的 `setgroups` 冲突。包装器处理这个；如果你直接调用 `sg`，给它别名：`alias sg=ast-grep`。
