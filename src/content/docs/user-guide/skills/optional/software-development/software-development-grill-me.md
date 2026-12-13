---
title: "Grill Me — 实现前的对抗性 plan interview"
sidebar_label: "Grill Me"
description: "Adversarial plan interview before implementation"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Grill Me

实现前的对抗性 plan interview。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                                                                          |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/software-development/grill-me` 安装                                                                                                                                                                                                                                                                         |
| 路径     | `optional-skills/software-development/grill-me`                                                                                                                                                                                                                                                                                                          |
| 版本     | `2.0.0`                                                                                                                                                                                                                                                                                                                                                  |
| 作者     | Rafael Zendron (rafaumeu) + Matt Pocock (mattpocock/skills, grilling) + Hermes Agent                                                                                                                                                                                                                                                                     |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                                                                      |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                                                                                                                    |
| 标签     | `planning`、`adversarial`、`interview`、`decision-tree`、`pre-implementation`、`review`、`alignment`                                                                                                                                                                                                                                                     |
| 相关技能 | [`requesting-code-review`](../../bundled/software-development/software-development-requesting-code-review.md)、[`subagent-driven-development`](../../optional/software-development/software-development-subagent-driven-development.md)、[`test-driven-development`](../../bundled/software-development/software-development-test-driven-development.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Grill Me

在写任何 code 之前，通过结构化对抗性提问 stress-test 一个 plan。把 plan 模型化为 **design tree**——每个 decision 分支出挂在其下的 decisions——并以 rounds 面试 user，直到每个 branch 被 resolve，没有任何 silent assumption。

结合 original 的 phase discipline 与 mattpocock/skills 的 `grilling` 的 frontier-rounds mechanic。

## 何时使用

- 用户说 "grill me"、"interview my plan"、"stress test this idea"
- 复杂工作前：auth flows、schema changes、migrations、payments
- plan 有未 resolve 的 decisions 或似乎模糊
- `subagent-driven-development` 分解前

不要用于 existing code（用 `requesting-code-review`）或 simple one-off tasks。

## 前置条件

无。技能适用于任何 plan 或 raw idea。

## Core Mechanic：Frontier Rounds

把 plan 映射为 design tree。**frontier** 是所有 prerequisites 已 settled 的 decisions——你现在可以问的 questions，无需猜测还没听到的答案。

以 **rounds** 工作：在一条消息中问整个 current frontier，编号，每个 question 带你的 recommended answer。然后等待。一个 question 的 answer 依赖于本 round 中另一个仍 open 的 question，它属于 LATER round，而非本 round。

每 round 格式如下：

```
❓ Q1 — <question title>: <question body, options if relevant>
➡️ Recommendation: <your recommended answer + one-line why>

❓ Q2 — <question title>: <question body>
➡️ Recommendation: <...>
```

每个 answer reshape tree：settled decisions push frontier outward 并 unblock dependent questions。recompute frontier 并问 next round。

**Facts 是你的 job；decisions 是 user 的。** 当 frontier question 需要来自 environment 的 fact（codebase、filesystem、config、docs），用 `search_files` / `read_file` / `terminal` 自己找——或通过 `delegate_task` dispatch subagent 做 heavy exploration。永远不要向 user 询问你能 look up 的任何东西。不要 block on exploration：只有 downstream questions 等待；现在问 frontier 的 rest。

## Question Coverage（把这些 branches work 进 tree）

**Understanding** — 真实目标与边界：

- ACTUAL objective 是什么？scope 明确 IN 与 OUT？
- constraints 是什么（time、tech、team、budget）？用户是谁？

**Technical decisions** — 每个 architectural choice：

- "为什么这个 approach 而非 X？" / "Y 失败会怎样？"
- "worst case 是什么？" / "如何 rollback？"
- cross-reference existing codebase；如果 project 已有 pattern for this，call it out。

**Edge cases：**

- "用户做 Z 会怎样？" / "dependency X down 会怎样？"
- "volume 100x expected 会怎样？" / "security implications 是什么？"

## Synthesis（frontier 为空时）

1. 用 bullet points 总结 ALL decisions
2. 列出任何 left open 的，以及明确 OUT of scope 的
3. 问："Aligned? Should I start implementing, or adjust anything?"

用户确认 shared understanding 前不要 act on plan。

## Pitfalls

1. **按 dependency 顺序问 questions 出错。** 依赖未回答 question 的 question 是 question mark 伪装的 guess。留到 later round。
2. **跳过 codebase。** 用 Hermes tools 在 code 中找 facts，而不是问 user。
3. **接受 "I don't know" 为 final。** 建议 options，解释 trade-offs，做 recommendation。
4. **在 interrogation 期间写 code。** 只 alignment——explicit green light 后才 code。
5. **太 agreeable。** 你的 job 是找 problems。如果一切看起来 fine，look harder。
6. **不适应 user 的语言。** 用 user 说的语言 interview。

## Verification

- [ ] round 中每个 question 的所有 prerequisites 已 settled
- [ ] 每个 question 提供 recommendation
- [ ] 为 facts explore codebase 而非问 user
- [ ] synthesize 前 frontier empty（没有 branch silently assumed）
- [ ] 产出所有 decisions 与 open items 的 clear summary
- [ ] 停止前确认 user alignment
