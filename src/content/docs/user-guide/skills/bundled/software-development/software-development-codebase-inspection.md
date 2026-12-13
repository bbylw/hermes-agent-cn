---
title: "Codebase Inspection — 用 pygount 检查代码库：LOC、语言、比例"
sidebar_label: "Codebase Inspection"
description: "用 pygount 检查代码库：LOC、语言、比例"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Codebase Inspection

用 pygount 检查代码库：LOC、语言、比例。

## 技能元数据

|          |                                                                               |
| -------- | ----------------------------------------------------------------------------- |
| 来源     | 内置（默认安装）                                                              |
| 路径     | `skills/software-development/codebase-inspection`                             |
| 版本     | `1.0.0`                                                                       |
| 作者     | Hermes Agent                                                                  |
| 许可证   | MIT                                                                           |
| 平台     | linux, macos, windows                                                         |
| 标签     | `LOC`、`Code Analysis`、`pygount`、`Codebase`、`Metrics`、`Repository`        |
| 相关技能 | [`github`](../../bundled/software-development/software-development-github.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 使用 pygount 检查代码库

用 `pygount` 分析仓库的代码行数、语言分解、文件数量和代码/注释比例。

## 何时使用

- 用户询问 LOC（代码行数）计数
- 用户想要仓库的语言分解
- 用户询问代码库大小或构成
- 用户想要代码/注释比例
- 一般"这个仓库有多大"类问题

## 前置条件

```bash
pip install --break-system-packages pygount 2>/dev/null || pip install pygount
```

## 1. 基础摘要（最常用）

获取按语言分组的完整分解，包含文件数量、代码行数和注释行数：

```bash
cd /path/to/repo
pygount --format=summary \
  --folders-to-skip=".git,node_modules,venv,.venv,__pycache__,.cache,dist,build,.next,.tox,.eggs,*.egg-info" \
  .
```

**重要：** 始终使用 `--folders-to-skip` 排除依赖/构建目录，否则 pygount 会遍历它们，花费很长时间或卡住。

## 2. 常见文件夹排除

根据项目类型调整：

```bash
# Python 项目
--folders-to-skip=".git,venv,.venv,__pycache__,.cache,dist,build,.tox,.eggs,.mypy_cache"

# JavaScript/TypeScript 项目
--folders-to-skip=".git,node_modules,dist,build,.next,.cache,.turbo,coverage"

# 通用兜底
--folders-to-skip=".git,node_modules,venv,.venv,__pycache__,.cache,dist,build,.next,.tox,vendor,third_party"
```

## 3. 按特定语言过滤

```bash
# 只统计 Python 文件
pygount --suffix=py --format=summary .

# 只统计 Python 和 YAML
pygount --suffix=py,yaml,yml --format=summary .
```

## 4. 逐文件详细输出

```bash
# 默认格式显示逐文件分解
pygount --folders-to-skip=".git,node_modules,venv" .

# 按代码行数排序（通过 sort）
pygount --folders-to-skip=".git,node_modules,venv" . | sort -t$'\t' -k1 -nr | head -20
```

## 5. 输出格式

```bash
# 摘要表（推荐默认）
pygount --format=summary .

# JSON 输出，便于程序化使用
pygount --format=json .

# 便于管道：语言、文件数、代码、文档、空行、字符串
pygount --format=summary . 2>/dev/null
```

## 6. 解读结果

摘要表的列：

- **Language** — 检测到的编程语言
- **Files** — 该语言的文件数量
- **Code** — 实际代码行数（可执行/声明性）
- **Comment** — 注释或文档行数
- **%** — 占总量的百分比

特殊伪语言：

- `__empty__` — 空文件
- `__binary__` — 二进制文件（图片、编译产物等）
- `__generated__` — 自动生成的文件（启发式检测）
- `__duplicate__` — 内容完全相同的文件
- `__unknown__` — 无法识别的文件类型

## 陷阱

1. **始终排除 .git、node_modules、venv** —— 没有 `--folders-to-skip`，pygount 会遍历所有内容，对大型依赖树可能耗时几分钟或卡住。
2. **Markdown 显示 0 代码行** —— pygount 将所有 Markdown 内容归类为注释，而非代码。这是预期行为。
3. **JSON 文件代码计数偏低** —— pygount 可能保守地计数 JSON 行。要获得准确的 JSON 行数，直接用 `wc -l`。
4. **大型 monorepo** —— 对于非常大的仓库，考虑用 `--suffix` 只针对特定语言，而不是扫描全部。
