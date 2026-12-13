---
title: "Weekly Review Planning — 周度重置：承诺、停滞工作、下周计划"
sidebar_label: "Weekly Review Planning"
description: "Weekly reset: commitments, stalled work, next-week plan"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Weekly Review Planning

周度重置：承诺、停滞工作、下周计划。

## 技能元数据

|          |                                                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 捆绑（默认安装）                                                                                                                         |
| 路径     | `skills/productivity/weekly-review-planning`                                                                                             |
| 版本     | `0.1.0`                                                                                                                                  |
| 作者     | Ben Barclay (benbarclay), Hermes Agent                                                                                                   |
| 许可证   | MIT                                                                                                                                      |
| 平台     | linux, macos, windows                                                                                                                    |
| 标签     | `Weekly-Review`、`Planning`、`Tasks`、`Calendar`、`Productivity`                                                                         |
| 相关技能 | [`obsidian`](../../bundled/note-taking/note-taking-obsidian.md)、[`email-inbox-triage`](../../bundled/email/email-email-inbox-triage.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Weekly Review and Planning

在用户选择的系统上运行有界的周度重置。这是具体的循环任务，不是通用生产力方法论——`weekly-review` Automation Blueprint 把它调度为 cron job。

## 何时使用

- "运行我的周度 review。"
- "我承诺了什么，什么在滑落？"
- "从日历、任务与笔记规划下周。"
- "找停滞的项目与等待项。"
- scheduled weekly review 的 cron tick 触发。

不适用于：每日 brief 或单收件箱分类（`email-inbox-triage`）。

## 流程

### 1. 设置系统与窗口

确认时区、review 周期、规划视野、权威任务/项目存储、日历、收件箱与允许的写入。默认建议/草稿，不是变更。Done when 源真相冲突有声明的胜者。

### 2. Review 日历证据

用托管的 Google Calendar/Outlook 连接器或可选的 `google-workspace` 技能。检查完成周的会议与承诺，然后未来 1-2 周的截止、旅行、准备与容量。捕捉过去事件暗示的跟进与即将到来的冲突。Done when 回顾与视野都覆盖。

### 3. 清空 capture 收件箱

Review 任务收件箱、笔记（`obsidian`、Notion）、标记邮件（`email-inbox-triage` 拥有线程级分类）与其他声明的 capture 点。把每项转为 next action、project、waiting、scheduled、someday、reference、archive 或 delete 提案。未批准 scope 前不变更。Done when 剩余未处理项已计数并说明。

### 4. 对账活跃项目

对每个项目识别期望 outcome、next action、owner、deadline、blocker、上次有意义活动与 source link。标记无 next action、错过日期、重复记录或矛盾状态的项目。Done when 每个活跃项目可行动或显式暂停。

### 5. Review 等待与承诺

找用户做出的承诺与他人欠的项。提出带日期与渠道的跟进。不要推断沉默意味着完成。Done when 每个 waiting 项有 owner 与下次 review/跟进日期。

### 6. 构建容量感知计划

估算固定日历负载，选择少量周度 outcome 加近期 next actions。按后果、deadline、依赖与 effort 排序；不要填满每小时空闲。Done when 计划符合实际容量并命名延后工作。

### 7. 应用已批准更新

仅按批准更新任务/项目、创建日历 hold、归档已处理项、起草跟进。从提供商读回每个变更记录。Done when 已验证写入匹配 review 总结。

## 输出形状

1. Wins 与已完成承诺
2. Overdue 或 at risk
3. Waiting/跟进
4. Stalled 或 ambiguous 项目
5. 下周 outcome 与日历约束
6. 待批准的拟议更新
7. 覆盖缺口

## 陷阱

- 不看日历容量就从任务规划。
- 把每个未完成项都作为高优先级带入。
- 标记无 next action 的项目为 active。
- 静默删除或重新安排个人承诺。
- 把他人的沉默当作完成。

## 验证

- [ ] 完成周与规划视野都覆盖，或缺口已说明。
- [ ] 每个 stalled/waiting flag 追溯到具体记录、事件或线程。
- [ ] 未批准无任务/事件/笔记变更；已批准写入已读回。
- [ ] 计划命名延后了什么，不只是选了什么。
