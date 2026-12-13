---
sidebar_position: 27
title: 'Troubleshooting: "My Agent Feels Dumber"'
description: "当 Hermes 看起来不如以前能干或在会话中途遗忘事情时的诊断清单 — 模型切换、上下文压力、错误的上下文检测和冻结的 memory 快照"
---

# Troubleshooting: "My Agent Feels Dumber"

有时 Hermes 看起来不如昨天敏锐，或忘记了二十分钟前你告诉它的事。这几乎从不是神秘的 — 通常有一个具体、可检查的原因。按此顺序过一遍清单：步骤按每个原因最终成为答案的频率排序。

## 1. 检查会话实际使用的模型

**症状：** 回答更浅、代码质量下降、推理感觉不对 — 全面如此。

**检查：** 运行 `/model` 不带参数显示当前模型，或 `/status` 在一个视图中查看会话的模型、提供商和 agent。

**这意味着什么：** 模型切换是能力变化，而且很容易最终用的模型与你想的不一样：

- 普通的 `/model <name>` 切换默认是 **仅会话** 的（除非设置了 `model.persist_switch_by_default: true`），因此你当前所在的模型可能与 `config.yaml` 中的不匹配。
- 从仪表板 Models 页面更改主模型仅适用于 **新会话** — 已打开的聊天继续运行它开始时的任何模型。
- 如果你为了简单任务切换到更快的模型（[Tips & Best Practices](./tips.md#choose-the-right-model) 推荐的模式），记得为复杂推理工作切换回来。

如果模型错了，`/model <name>` 为本会话修复；加 `--global` 把更改持久化到 `config.yaml`。注意会话中途切换会重置提示缓存，因此下一回合以完整输入价格重新读取对话 — 在长会话中，用正确模型重新开始可能更便宜。

## 2. 检查上下文使用

**症状：** 会话开始时很强，但响应变慢、被截断，或丢失早期细节的跟踪。

**检查：** 运行 `/usage` 查看 token 使用和上下文窗口状态，或 `/context` 查看占用窗口的内容（系统提示、工具定义、skills、memory、对话）与空闲空间的可视化分解。

**这意味着什么：** 扩展的对话累积消息和工具输出，接近上下文限制。当你在长会话中注意到退化时：

```bash
# 压缩对话（总结历史，保留关键上下文）
/compress

# 或开始新会话
/new
```

`/compress` 总结对话历史，大幅减少 token 数量同时保留关键上下文。`/compress here [N]` 保留最近 N 次交换原文并总结其余，焦点主题（`/compress focus <topic>`）缩小完整摘要保留的内容。

:::tip
在长会话中定期使用 `/compress` 而不是等出问题，定期用 `/usage` 看你所处的位置。
:::

## 3. 验证检测到的上下文长度

**症状：** 上下文问题出现得异常早 — 第一个长对话就触及限制，或压缩比模型宣告的窗口所允许的早得多就触发。

**检查：** 看 CLI 启动行 — 它显示检测到的上下文长度（例如 `📊 Context limit: 128000 tokens`）。也可以在会话中用 `/usage` 检查。

**这意味着什么：** Hermes 可能为你的模型自动检测了错误的上下文长度。显式设置它：

```yaml
# 在 ~/.hermes/config.yaml
model:
  default: your-model-name
  context_length: 131072 # 你的模型的实际上下文窗口
```

或对于自定义端点，在提供商条目上按模型：

```yaml
providers:
  my-server:
    api: "http://localhost:11434/v1"
    models:
      qwen3.5:27b:
        context_length: 64000
```

Ollama 用户：如果你设置了自定义 `num_ctx`，在 Hermes 中设置匹配的上下文长度 — Ollama 的 `/api/show` 报告模型的 _最大_ 上下文，不是你配置的有效 `num_ctx`。在运行中的 gateway 上，对 `model.context_length` 或任何 `compression.*` 键的编辑在下一条消息生效 — 无需重启。

见 [Context Length Detection](../integrations/providers.md#context-length-detection) 了解自动检测如何工作及所有覆盖选项。

## 4. "我告诉它某事它忘了" — 冻结的 memory 快照

**症状：** 你要求 Hermes 在本会话记住某事，它确认保存，但同一会话后期它似乎不知道。

**检查：** 什么都没坏 — 检查时机。会话中途保存的 memory 立即写入磁盘，但系统提示直到下一会话才反映它。

**这意味着什么：** 这是记录的、有意的行为。Memory 作为 **会话开始时的冻结快照** 注入系统提示，且该注入在会话中途从不改变 — 它保留 LLM 的前缀缓存以提高性能。当 agent 在会话中添加或移除 memory 条目时，更改立即持久化到磁盘，但只在下一会话开始时出现在系统提示中。工具响应始终显示实时状态，因此保存本身被确认且真实。

:::info
冻结快照实践："记住 X" 在会话中意味着 X 保证在 **下一会话** 可用。在当前会话内，该事实仍存在于对话历史本身 — agent 只有在对话的那部分已被压缩掉时才会忘记它（见步骤 7）。
:::

见 [Persistent Memory](../user-guide/features/memory.md#how-memory-appears-in-the-system-prompt) 了解完整机制。

## 5. Memory 是有界的、经过整理的 — 不是记录

**症状：** Hermes 不回忆上周会话中的细节，尽管你们详细讨论过。

**检查：** Memory 容量和内容。系统提示 memory 头显示使用量（例如 `[67% — 1,474/2,200 chars]`），`hermes journey list` 显示每个保存的 memory 条目和 skill。

**这意味着什么：** 持久 memory 是有意有界的 — MEMORY.md 2,200 字符（~800 tokens），USER.md 1,375 字符（~500 tokens）。它持有整理后的关键事实，不是对话记录。值得保存的是偏好、环境事实、约定和纠正；原始讨论细节按设计不存储在那里。

对于"我们上周讨论过 X 吗？"的回忆，agent 有单独的机制：`session_search` 查询所有过去的会话（存储在带全文搜索的 SQLite 中），即使不在 active memory 中，也能找到几周前讨论的内容。只需问 — "搜索我们过去的会话以查找部署讨论。"

你也可以直接帮助：在富有成效的会话后说"记住这个以备下次"，或当 memory 接近容量时说"清理你的 memory"，以便 agent 整合条目。见 [Memory & Skills tips](./tips.md#memory--skills) 和 [Capacity Management](../user-guide/features/memory.md#capacity-management)。

## 6. 检查 skills 和 tools 是否加载

**症状：** Hermes 曾经专家般处理特定工作流，现在却幼稚地处理，或说它不能做以前能做的事。

**检查：**

- `/skills` — 浏览已安装的 skills（agent 依赖的 skill 可能被移除）。
- `/reload skills` — 重新扫描 `~/.hermes/skills/` 以查找新安装或移除的 skills。
- `/tools list` — 查看可用工具；早前用 `/tools disable` 禁用的工具在该会话中保持在 agent 的 toolset 之外。
- `/context all` — 每 skill 和每 toolset 的成本列表，也作为实际加载内容的清单。

**这意味着什么：** Skills 是 agent 的程序性知识 — 多步工作流和工具特定指令。如果 skill 缺失或 toolset 被修剪（例如会话以 `hermes chat -t "terminal"` 启动以减少提示权重），agent 在该会话中确实有更少可工作的东西。用 `/tools enable` 重新启用工具，或按名称显式调用 skill（`/github-pr-workflow`）以确认它加载。

## 7. 压缩副作用

**症状：** 长会话后（或刚运行 `/compress` 后），Hermes 记得大方向，但丢失了对话早期的细枝末节。

**检查：** 压缩是否已触发 — `/usage` 和 `/context` 在消息平台上显示压缩统计和上下文状态，手动 `/compress` 总是报告其结果。

**这意味着什么：** 压缩用摘要替换较旧的对话历史 — 这是目的，它必然以细节换空间。了解其形态：

- 最近的消息被保护：默认最后 20 条消息保持未压缩（`protect_last_n`），开场交换被固定（`protect_first_n: 3`），以便原始目标保持可见。
- 压缩是非破坏性的：默认 `compression.in_place: true` 时，会话保留一个持久 id，压缩前的轮次被软归档 — 仍可通过 `session_search` 搜索和恢复，不被删除。
- `in_place: false`（旧版行为）时，每次压缩轮换到 **链接到旧会话的新会话** — 一个有标题的会话变成 `"my project" → "my project #2" → "my project #3"`。如果你按标题恢复，`hermes -c "my project"` 自动选择最新变体。
- 焦点主题缩小完整摘要保留的内容：`/compress focus auth-refactor` 以牺牲其余为代价保留该线程的细节。

如果被压缩掉的细节重要，让 agent 搜索它（`session_search` 到达归档的轮次），或把关键事实重新粘贴到对话中。

见 [Context Compression](../user-guide/configuration.mdx#context-compression) 了解完整设置参考，[Auto-Lineage on Compression](../user-guide/sessions.mdx#auto-lineage-on-compression) 了解有标题的会话如何链式连接。

---

## Quick reference

| 症状               | 第一个命令               | 可能原因                          |
| ------------------ | ------------------------ | --------------------------------- |
| 一切感觉不那么能干 | `/model`                 | 会话在与你想的不同的模型上        |
| 长会话退化         | `/usage`                 | 上下文压力 — 压缩或重新开始       |
| 限制异常早触发     | CLI 启动行 / `/usage`    | 错误的自动检测上下文长度          |
| 忘记本会话说过的话 | —（按设计）              | 冻结的 memory 快照 — 下一会话出现 |
| 忘记上周的讨论     | 让它 `session_search`    | Memory 是有界的、仅整理的事实     |
| 丢失特定能力       | `/skills`、`/tools list` | 本会话未加载 skill 或 toolset     |
| 长会话后丢失旧细节 | `/usage`、`/context`     | 压缩总结了较旧的历史              |
