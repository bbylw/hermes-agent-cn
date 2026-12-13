---
title: "Sdlc Review — 审查 Kanban 交接并路由已验证的结果"
sidebar_label: "Sdlc Review"
description: "审查 Kanban 交接并路由已验证的结果"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Sdlc Review

审查 Kanban 交接并路由已验证的结果。

## Skill metadata

|           |                                               |
| --------- | --------------------------------------------- |
| Source    | Bundled (installed by default)                |
| Path      | `skills/devops/sdlc-review`                   |
| Version   | `1.1.0`                                       |
| Author    | Jakub Wolniewicz (@frizikk) + Hermes Agent    |
| License   | MIT                                           |
| Platforms | linux, macos, windows                         |
| Tags      | `kanban`, `review`, `quality`, `verification` |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# SDLC Review Skill

独立验证从 Kanban 实现运行交接到审查通道的工作，然后批准它、要求修改，或上报升级。此技能审查交付物及其证据；它不接管实现者的工作。

## When to Use

仅当以下条件全部成立时使用此技能：

- 调度器因从 `review` 通道领取的任务而启动了你；
- 实现者提交了 `review_requested` 交接；
- 任务在完成前需要独立裁决。

不要将其用于单独的下游审查卡片。下游卡片是带有审查导向规格的普通实现工作，并通过其自身生命周期完成。

## Prerequisites

- 带有当前任务和运行标识符的 Kanban 工作上下文。
- 原生 Kanban 工具：`kanban_show`、`kanban_comment`、`kanban_complete`、`kanban_request_changes` 和 `kanban_block`。
- 通过 `read_file`、`search_files` 和 `terminal` 访问工作区（当交付物是代码时）。
- 任务的原始规格、验收标准、交接摘要和先前运行历史必须可通过 `kanban_show` 获取。

## How to Run

此技能由审查调度器自动加载。在检查文件或选择裁决之前，先从 `kanban_show` 开始。

1. 阅读任务规格和最新的 `review_requested` 交接。
2. 检查实际交付物并运行相关验证。
3. 选择恰好一个裁决：批准、要求修改或上报。
4. 在终端 Kanban 转移中记录具体证据。

## Quick Reference

| 裁决     | 何时                   | 最终动作                                        |
| -------- | ---------------------- | ----------------------------------------------- |
| 批准     | 验收标准与验证通过     | `kanban_complete`                               |
| 要求修改 | 仍有可纠正的实现缺陷   | `kanban_comment`，然后 `kanban_request_changes` |
| 上报     | 需要人类决策或外部前提 | `kanban_block`                                  |

要求修改的转移会把任务交还给其原始实现者。当该实现者再次请求审查而未指定审查者时，持久化的审查者来源信息会把复审路由回同一审查者画像。

## Review Lenses

每一轮都应改变你看待工作的方式，而不是重复相同的检查。去相关的视角能捕获不同的缺陷类别：冷读产物会暴露实现者叙述所掩盖的设计与正确性问题，执行会暴露无法复现的声明，严格契约审计会暴露静默的范围漂移。在第 3 轮重复第 1 轮视角大多只会重新发现第 1 轮已经找到的内容。

根据任务记录已提供的历史确定当前轮次：统计你的工作上下文中 "Prior attempts on this task" 部分的 `changes_requested` 条目数量（也可在 `kanban_show` 中作为先前运行看到）。当前审查轮次是该数量加一。因此第 1 轮显示零个 `changes_requested` 尝试；第 2 轮显示一个；依此类推。

| 轮次 | 视角 | 如何应用                                                                                                                       |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1    | 产物 | 在实现者摘要之前冷读 diff 或交付物。形成独立判断，然后与交接叙述对比，并调查每一个不匹配。                                     |
| 2    | 执行 | 检出工作并实际运行它，通过 `terminal`：构建、测试并亲自验证报告的行为。用经验验证每个交接声明，而不是重新读取产物。            |
| 3+   | 契约 | 重新阅读原始任务正文和验收标准，然后严格对照它们审计交付物。同时验证每个先前 `kanban_request_changes` 轮次中的每一项确实落地。 |

Procedure 部分的基础职责在每一轮都适用；视角决定你领先并最重视的检查。

### 用于临时审查扇出的视角变化

相同原则适用于 Kanban 审查通道之外。通过 `delegate_task` 生成多个并行审查者时，给每个审查者不同的视角——一个仅 diff 的简报、一个完整上下文的简报、一个检出并运行的简报——而不是相同的简报。相同的简报会产生相关的裁决和重复发现；不同的简报以相同审查成本覆盖更多缺陷类别。

## Procedure

### 1. 从持久化任务记录中定位

调用 `kanban_show` 并识别：

- 原始任务正文和验收标准；
- 最新的实现摘要和结构化元数据；
- 变更文件、提交标识符和测试证据；
- 早期运行的评论和决定；
- 先前审查轮次的发现。

把交接当作要验证的声明，而不是工作已正确的证明。

### 2. 对比请求的行为与交付的行为

把每个验收标准映射到具体的实现或输出证据。在决定是否运行更深入检查之前，记录遗漏、改变的语义和不相关的范围。

对于代码工作：

1. 使用 `read_file` 和 `search_files` 检查变更路径及其调用者。
2. 使用 `terminal` 检查 diff 并运行项目的现有聚焦测试、lint、类型检查或构建命令。
3. 在可行时演练报告的失败路径和至少一个普通控制路径。
4. 检查与变更相关的错误处理、边界情况、并发边界、数据保留、安全边界和跨平台行为。
5. 确认测试断言行为，而不仅是快照源文本或常量。

对于非代码工作：

1. 检查完整交付物，而不仅是其摘要。
2. 检查正确性、完整性、格式和来源。
3. 当外部事实影响裁决时，使用适当的原生工具验证引用的 URL 或外部事实。

### 3. 选择一个裁决

#### 批准

仅当验收标准得到满足且证据充分时批准。调用：

```text
kanban_complete(
    summary="Reviewed and approved. <what was verified>",
    metadata={"review_outcome": "approved", "reviewer_checks": [...]}
)
```

包含通过的确切检查，以及任何不阻塞接受的有界保留意见。

#### 要求修改

用于具体、可纠正的缺陷。先记录可操作的发现：

```text
kanban_comment(
    task_id="<current-task-id>",
    body="Changes requested:\n1. <file or artifact + defect>\n2. <required correction>",
)
```

然后把同一任务交还给其实现者：

```text
kanban_request_changes(
    reason="<concise summary of the required corrections>"
)
```

说明缺陷所在、如何复现、为何违反任务，以及什么最小结果能解决它。此转移不使用阻塞递归计数。

#### 上报

仅当审查者和实现者无法在没有人类决策或外部前提的情况下解决问题时才上报：

```text
kanban_block(
    reason="escalation: <decision or prerequisite required>"
)
```

解释被阻塞的决定以及继续所需的最少信息。

### 4. 保持角色分离

作为审查者时不要编辑实现。要求修改并让实现者产生下一个候选；然后在下一次审查运行中独立验证该候选。

## Pitfalls

- **橡皮图章**：通过的交接摘要不是独立证据。
- **审查者实现**：编辑交付物会隐藏所有权并削弱复审边界。
- **模糊的发现**："Needs work" 没有给实现者可复现的纠正目标。
- **仅风格阻塞**：当行为和仓库标准满足时，不要因偏好级小问题而要求修改。
- **跳过先前轮次**：复审必须确认要求的纠正和先前通过行为的保留。
- **为普通返工使用阻塞**：可纠正的缺陷属于 `kanban_request_changes`；把 `kanban_block` 留给真正的外部阻塞或人类决定。
- **无证据完成**：每个批准摘要都必须列出实际检查或检查的产物。

## Verification

在提交裁决之前，确认：

- [ ] 已为当前任务和运行读取 `kanban_show`。
- [ ] 每个验收标准都已映射到证据。
- [ ] 已检查实际交付物。
- [ ] 已运行相关聚焦检查，或在执行不可能时记录了明确原因。
- [ ] 复审时重新测试了先前要求的修改。
- [ ] 考虑了不相关的回归和范围变更。
- [ ] 裁决恰好使用一个终端动作。
- [ ] 摘要包含具体、非秘密的证据。
- [ ] 审查者没有编辑任何实现文件。
