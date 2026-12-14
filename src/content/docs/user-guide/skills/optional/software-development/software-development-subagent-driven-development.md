---
title: "子智能体驱动开发 — 通过 delegate_task 子智能体执行计划（两阶段审查）"
sidebar_label: "子智能体驱动开发"
description: "通过 delegate_task 子智能体执行计划（两阶段审查）"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# 子智能体驱动开发

通过 delegate_task 子智能体执行计划（两阶段审查）。

## 技能元数据

|          |                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 来源     | 可选 —— 通过 `hermes skills install official/software-development/subagent-driven-development` 安装                                                                                                                            |
| 路径     | `optional-skills/software-development/subagent-driven-development`                                                                                                                                                             |
| 版本     | `1.1.0`                                                                                                                                                                                                                        |
| 作者     | Hermes Agent（改编自 obra/superpowers）                                                                                                                                                                                        |
| 许可证   | MIT                                                                                                                                                                                                                            |
| 平台     | linux, macos, windows                                                                                                                                                                                                          |
| 标签     | `delegation`、`subagent`、`implementation`、`workflow`、`parallel`                                                                                                                                                             |
| 相关技能 | [`requesting-code-review`](../../bundled/software-development/software-development-requesting-code-review.md)、[`test-driven-development`](../../bundled/software-development/software-development-test-driven-development.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 子智能体驱动开发

## 概述

通过为每个任务分派全新的子智能体并配合系统化的两阶段审查来执行实现计划。

**核心原则：** 每个任务使用全新子智能体 + 两阶段审查（先规格、后质量）= 高质量、快速迭代。

## 何时使用

在以下情况下使用此技能：

- 你有一份实现计划（来自 `plan` 技能或用户需求）
- 各任务之间基本相互独立
- 注重代码质量与规格一致性
- 你希望在任务之间进行自动化审查

**对比手动执行：**

- 每个任务拥有全新上下文（不会因累积状态而产生混淆）
- 自动化审查流程能尽早发现问题
- 所有任务保持一致的质量检查标准
- 子智能体可在开始工作前主动提问确认

## 执行流程

### 1. 读取并解析计划

读取计划文件。提前提取所有任务的完整文本和上下文，并创建待办列表：

```python
# Read the plan
read_file("docs/plans/feature-plan.md")

# Create todo list with all tasks
todo([
    {"id": "task-1", "content": "Create User model with email field", "status": "pending"},
    {"id": "task-2", "content": "Add password hashing utility", "status": "pending"},
    {"id": "task-3", "content": "Create login endpoint", "status": "pending"},
])
```

**关键：** 计划文件只读一次，一次性提取全部内容。不要让子智能体自己去读计划文件——而是直接在上下文中提供完整的任务文本。

### 2. 单任务工作流

针对计划中的每一个任务：

#### 第 1 步：分派实现子智能体

使用 `delegate_task` 并传入完整上下文：

```python
delegate_task(
    goal="Implement Task 1: Create User model with email and password_hash fields",
    context="""
    TASK FROM PLAN:
    - Create: src/models/user.py
    - Add User class with email (str) and password_hash (str) fields
    - Use bcrypt for password hashing
    - Include __repr__ for debugging

    FOLLOW TDD:
    1. Write failing test in tests/models/test_user.py
    2. Run: pytest tests/models/test_user.py -v (verify FAIL)
    3. Write minimal implementation
    4. Run: pytest tests/models/test_user.py -v (verify PASS)
    5. Run: pytest tests/ -q (verify no regressions)
    6. Commit: git add -A && git commit -m "feat: add User model with password hashing"

    PROJECT CONTEXT:
    - Python 3.11, Flask app in src/app.py
    - Existing models in src/models/
    - Tests use pytest, run from project root
    - bcrypt already in requirements.txt
    """,
    toolsets=['terminal', 'file']
)
```

#### 第 2 步：分派规格一致性审查员

实现子智能体完成后，对照原始规格进行验证：

```python
delegate_task(
    goal="Review if implementation matches the spec from the plan",
    context="""
    ORIGINAL TASK SPEC:
    - Create src/models/user.py with User class
    - Fields: email (str), password_hash (str)
    - Use bcrypt for password hashing
    - Include __repr__

    CHECK:
    - [ ] All requirements from spec implemented?
    - [ ] File paths match spec?
    - [ ] Function signatures match spec?
    - [ ] Behavior matches expected?
    - [ ] Nothing extra added (no scope creep)?

    OUTPUT: PASS or list of specific spec gaps to fix.
    """,
    toolsets=['file']
)
```

**如果发现规格问题：** 修复遗漏或偏差，然后重新运行规格审查。只有确认符合规格后才可继续。

#### 第 3 步：分派代码质量审查员

在规格一致性审查通过后：

```python
delegate_task(
    goal="Review code quality for Task 1 implementation",
    context="""
    FILES TO REVIEW:
    - src/models/user.py
    - tests/models/test_user.py

    CHECK:
    - [ ] Follows project conventions and style?
    - [ ] Proper error handling?
    - [ ] Clear variable/function names?
    - [ ] Adequate test coverage?
    - [ ] No obvious bugs or missed edge cases?
    - [ ] No security issues?

    OUTPUT FORMAT:
    - Critical Issues: [must fix before proceeding]
    - Important Issues: [should fix]
    - Minor Issues: [optional]
    - Verdict: APPROVED or REQUEST_CHANGES
    """,
    toolsets=['file']
)
```

**如果发现质量问题：** 修复问题并重新审查。只有获得批准后才可继续。

#### 第 4 步：标记任务完成

```python
todo([{"id": "task-1", "content": "Create User model with email field", "status": "completed"}], merge=True)
```

### 3. 最终审查

所有任务完成后，分派最终集成审查员：

```python
delegate_task(
    goal="Review the entire implementation for consistency and integration issues",
    context="""
    All tasks from the plan are complete. Review the full implementation:
    - Do all components work together?
    - Any inconsistencies between tasks?
    - All tests passing?
    - Ready for merge?
    """,
    toolsets=['terminal', 'file']
)
```

### 4. 验证与提交

```bash
# Run full test suite
pytest tests/ -q

# Review all changes
git diff --stat

# Final commit if needed
git add -A && git commit -m "feat: complete [feature name] implementation"
```

## 任务粒度

**每个任务 = 2–5 分钟的专注工作量。**

**粒度过大：**

- “实现用户认证系统”

**粒度适中：**

- “创建包含 email 和 password 字段的 User 模型”
- “添加密码哈希函数”
- “创建登录接口”
- “添加 JWT 令牌生成功能”
- “创建注册接口”

## 红线 —— 绝对禁止的行为

- 没有计划就开始实现
- 跳过审查（无论是规格一致性审查还是代码质量审查）
- 存在未修复的严重或重要问题时继续推进
- 为触及同一批文件的多个任务同时分派多个实现子智能体
- 让子智能体自行读取计划文件（应当在上下文中直接提供完整文本）
- 跳过背景交代上下文（子智能体需要理解当前任务在整个方案中的位置）
- 忽视子智能体的提问（必须先解答再让其继续）
- 在规格一致性上接受“差不多就行”
- 跳过审查循环（审查员发现问题 → 实现者修复 → 再次审查）
- 用实现者的自我审查替代正式审查（两者都需要）
- **在规格一致性审查尚未通过（PASS）之前就开始代码质量审查**（顺序错误）
- 当任一审查仍有未关闭的问题时就进入下一个任务

## 异常处理

### 如果子智能体提出问题

- 清晰、完整地作出解答
- 如有需要，补充额外上下文
- 不要催促其匆忙开始实现

### 如果审查员发现问题

- 由原实现子智能体（或分派一个新的子智能体）负责修复
- 审查员重新进行审查
- 不断重复直至获得批准
- 切勿跳过重新审查

### 如果子智能体任务失败

- 分派一个新的修复子智能体，并附上关于出错原因的具体说明
- 不要在主控会话中尝试手动修复（会造成上下文污染）

## 效率说明

**为什么每个任务使用全新子智能体：**

- 防止因累积状态导致的上下文污染
- 每个子智能体都能获得干净、聚焦的上下文
- 不会受先前任务的代码或推理过程干扰而产生混淆

**为什么采用两阶段审查：**

- 规格审查能够尽早发现实现不足或过度开发的问题
- 质量审查确保实现本身的工程质量过关
- 在问题跨任务累积放大前及时拦截

**成本权衡：**

- 子智能体调用次数会增加（每个任务需要 1 个实现者 + 2 个审查员）
- 但能尽早发现问题（比后期调试叠加复杂问题的成本低得多）

## 与其他技能的集成

### 与 plan 技能配合

此技能负责执行由 `plan` 技能生成的计划：

1. 用户需求 → plan → 实现计划
2. 实现计划 → subagent-driven-development → 可运行代码

### 与 test-driven-development 技能配合

实现子智能体应当遵循 TDD：

1. 先编写会失败的测试
2. 编写最少量的实现代码
3. 验证测试通过
4. 提交更改

请在每个实现子智能体的上下文中都包含 TDD 指令。

### 与 requesting-code-review 技能配合

两阶段审查流程本身就是代码审查。在最终集成审查时，请使用 `requesting-code-review` 技能中的审查维度。

### 与 systematic-debugging 技能配合

如果子智能体在实现过程中遇到 Bug：

1. 遵循 `systematic-debugging` 流程
2. 先定位根本原因，再进行修复
3. 编写回归测试
4. 恢复实现流程

## 工作流示例

```
[Read plan: docs/plans/auth-feature.md]
[Create todo list with 5 tasks]

--- Task 1: Create User model ---
[Dispatch implementer subagent]
  Implementer: "Should email be unique?"
  You: "Yes, email must be unique"
  Implementer: Implemented, 3/3 tests passing, committed.

[Dispatch spec reviewer]
  Spec reviewer: ✅ PASS — all requirements met

[Dispatch quality reviewer]
  Quality reviewer: ✅ APPROVED — clean code, good tests

[Mark Task 1 complete]

--- Task 2: Password hashing ---
[Dispatch implementer subagent]
  Implementer: No questions, implemented, 5/5 tests passing.

[Dispatch spec reviewer]
  Spec reviewer: ❌ Missing: password strength validation (spec says "min 8 chars")

[Implementer fixes]
  Implementer: Added validation, 7/7 tests passing.

[Dispatch spec reviewer again]
  Spec reviewer: ✅ PASS

[Dispatch quality reviewer]
  Quality reviewer: Important: Magic number 8, extract to constant
  Implementer: Extracted MIN_PASSWORD_LENGTH constant
  Quality reviewer: ✅ APPROVED

[Mark Task 2 complete]

... (continue for all tasks)

[After all tasks: dispatch final integration reviewer]
[Run full test suite: all passing]
[Done!]
```

## 谨记

```
Fresh subagent per task
Two-stage review every time
Spec compliance FIRST
Code quality SECOND
Never skip reviews
Catch issues early
```

**质量不是偶然，而是系统化流程的必然结果。**

## 延伸阅读（按需加载）

当编排过程涉及大量上下文消耗、漫长的审查循环或复杂的验证检查点时，请加载以下参考文档以获取专项规范：

- **`references/context-budget-discipline.md`** — 四级上下文退化模型（PEAK / GOOD / DEGRADING / POOR）、随上下文窗口大小动态调整的读取深度规则，以及静默退化的早期预警信号。当某次运行明显会消耗大量上下文（多阶段计划、大量子智能体、大型产物）时加载。
- **`references/gates-taxonomy.md`** — 四种标准关卡类型（Pre-flight、Revision、Escalation、Abort）及其行为、恢复方式与示例。在设计或审查任何带有验证检查点的工作流时加载——请显式使用其中的术语，确保每个关卡都有明确的准入条件、失败处理方式和恢复规则。

两份参考文档均改编自 gsd-build/get-shit-done（MIT © 2025 Lex Christopherson）。
