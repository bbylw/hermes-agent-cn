---
title: "Decision Questionnaire — 把无法回答的决策转为问卷文档"
sidebar_label: "Decision Questionnaire"
description: "Turn an unanswerable decision into a questionnaire doc"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Decision Questionnaire

把无法回答的决策转为问卷文档。

## 技能元数据

|          |                                                                                                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/productivity/decision-questionnaire` 安装                                                                                                       |
| 路径     | `optional-skills/productivity/decision-questionnaire`                                                                                                                                        |
| 版本     | `1.0.0`                                                                                                                                                                                      |
| 作者     | Matt Pocock (mattpocock/skills, to-questionnaire) + Hermes Agent                                                                                                                             |
| 许可证   | MIT                                                                                                                                                                                          |
| 平台     | linux, macos, windows                                                                                                                                                                        |
| 标签     | `questionnaire`、`decision`、`async`、`stakeholder`、`discovery`、`communication`                                                                                                            |
| 相关技能 | [`meeting-action-items`](../../bundled/productivity/productivity-meeting-action-items.md)、[`document-to-action-items`](../../bundled/productivity/productivity-document-to-action-items.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Decision Questionnaire

把用户单独无法回答的东西变成**问卷**：一个 Markdown 文档，交给一个人异步填写，或在会议中一起填写。接收者持有用户缺乏的知识；问卷把它从他们身上拉出来。

移植自 mattpocock/skills 的 MIT 许可 `to-questionnaire` 技能。

## 何时使用

- 决策阻塞于某人持有的事实或判断（领域专家、干系人、供应商联系人、ops）
- 用户说"我需要问 X 关于这个"或不断推迟决策等待他人输入
- 准备一场必须得到具体回答的会议

当答案可从环境发现时（代码库、文档、web）不要用——先自己找到。

## 核心原则：采访发送者，而非主题

用户无法回答主题问题（这正是重点），但他们**总是**能回答关于发送者的问题。只就这一点采访他们，两次简短交流：

1. **发给谁？** 角色、专长、与用户的关系。这固定问卷语气与它必须携带多少上下文。当你知道接收者是谁、他们知道什么而用户不知道时，完成。
2. **你需要什么回来？** 用户独自无法解决的具体决策或事实。当你有用户必须能做或决定什么的具象列表时，完成。

然后**写出问卷**：起草问题，瞄准接收者知道而用户需要之间的缺口，按下面结构。写入当前目录的 `decision-questionnaire-<slug>.md`（slug 来自主题）并报告绝对路径。文件存在且步骤 2 的每项都被问题覆盖时，完成。

## 文档结构

把它框定为**发现问卷**：用户缺乏上下文，接收者持有它。问题按最重要优先排序（异步意味着你可能只有一轮）。一旦超过几条，按主题分组在 `##` 标题下。

模板：

```markdown
# <问卷标题>

**Purpose:** 为什么这个问卷存在以及 rides on it 的决策。

**From:** <用户> · **To:** <接收者> ·
**How your answers will be used:** <它们去哪里>

## Context

一个段落，给不在用户脑子里的接收者定向。回答得好所需的足够内容，不是一整页。

## How to answer

截止日期与粗略工作量。部分答案与 "I don't know" 都有用：标记任何你不确定的，而不是跳过。

## <主题标题>

### <一个问题——单一想法，绝不复合>

_Why this matters: <一行，仅当问题可能被误读或引出敷衍回答时>._

>

## Anything else?

收尾 catch-all：我们没问但应该知道的任何事？
```

每个问题下方直接有答案 stub（`>`）。

## 陷阱

1. **拷问用户关于主题。** 他们答不出来——这正是文档存在的原因。只采访发送者。
2. **复合问题。** 一个问题一个想法；拆分 "and/or" 问题。
3. **埋没关键问题。** 最重要优先；异步接收者会衰减。
4. **上下文倾倒。** 一个定向段落，不是整段历史。
5. **在明确问题上跳过 "why this matters" 行。** 是它把敷衍回答变成有用回答——但不要加到已经明确的问题上。

## 验证

- [ ] 接收者角色/知识与需要的成果在起草前两次交流捕获
- [ ] 步骤 2 的每项至少被一个问题覆盖
- [ ] 问题单一想法、最重要优先、答案 stub 存在
- [ ] 文件已写入且绝对路径报告给用户
