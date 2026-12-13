---
title: "Github — 通过 gh CLI 使用 GitHub：PR、issue、审查、仓库、认证"
sidebar_label: "Github"
description: "通过 gh CLI 使用 GitHub：PR、issue、审查、仓库、认证"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Github

通过 gh CLI 使用 GitHub：PR、issue、审查、仓库、认证。

## 技能元数据

|          |                                                                                                                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 内置（默认安装）                                                                                                                                                                                                       |
| 路径     | `skills/software-development/github`                                                                                                                                                                                   |
| 版本     | `2.0.0`                                                                                                                                                                                                                |
| 作者     | Ben Barclay (benbarclay), Hermes Agent                                                                                                                                                                                 |
| 许可证   | MIT                                                                                                                                                                                                                    |
| 平台     | linux, macos, windows                                                                                                                                                                                                  |
| 标签     | `github`、`gh`、`git`、`pull-requests`、`issues`、`code-review`、`repos`、`auth`、`ci`                                                                                                                                 |
| 相关技能 | [`codebase-inspection`](../../bundled/software-development/software-development-codebase-inspection.md)、[`requesting-code-review`](../../bundled/software-development/software-development-requesting-code-review.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# GitHub

用 `gh` CLI（必要时回退到 REST）端到端操作 GitHub：认证、issue、PR 生命周期、从 issue 到 PR 的交付、代码审查和仓库管理。此技能整合了六个旧技能；每个工作流的完整内容都在对应的参考文件中——在开始该工作流前**始终先读对应参考文件**，下面正文只做路由。

## 路由

| 任务                                           | 先读                            |
| ---------------------------------------------- | ------------------------------- |
| 认证损坏 / 新机器 / 令牌或 SSH 设置 / gh 登录  | `references/auth.md`            |
| 创建、分流、打标签、指派、关闭 issue           | `references/issues.md`          |
| 分支、提交、打开 PR、查看 CI、合并             | `references/pr-workflow.md`     |
| 把一个 ISSUE 推进到已验证的 PR（完整交付循环） | `references/issue-to-pr.md`     |
| 审查他人 PR：diff、内联评论、结论              | `references/code-review.md`     |
| 克隆/创建/派生仓库、远程、发布                 | `references/repo-management.md` |

辅助资源：`scripts/gh-env.sh` + `scripts/git-credential-token.py`（认证助手）、`templates/`（PR 正文、bug 报告、功能请求）、`references/ci-troubleshooting.md`、`references/conventional-commits.md`、`references/github-api-cheatsheet.md`、`references/review-output-template.md`。

## 核心纪律（适用于所有工作流）

- 每个会话预检一次：`gh auth status`——若失败，先去 `references/auth.md`。
- 优先用 `gh` 而非原始 REST；仅在 porcelain 缺少端点时才降级到 `gh api`（速查表列出这些端点）。
- 未经自己检查 `gh pr checks`，不得报告 CI 通过；未经验证 `state,mergedAt`，不得声称已合并。
- 写之前先读完整上下文：`gh issue view --comments` / `gh pr view --comments`——决策在讨论串里，不在标题里。
- 创建任何内容前先排查重复：`gh pr list --search` / `gh issue list --search`。

## 验证

- 该工作流的参考文件定义了完成标准。
- 跨切面：所有关于远程状态的声明（CI、合并、发布、issue 状态）都必须有最新的 `gh` 读取作支撑，绝不凭记忆。
