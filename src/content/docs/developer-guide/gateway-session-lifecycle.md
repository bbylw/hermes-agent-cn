---
title: "Gateway 会话生命周期"
description: "Gateway 中的 SessionSource、SessionEntry、SessionStore、会话键规则及多用户隔离机制"
---

# 会话生命周期

> **目标读者：** Gateway 开发者与维护者
> **源文件：** `gateway/session.py`（约 1200 行及同级 `session_*.py` 文件）、`gateway/run.py`（约 5500 行门面及各阶段 `run_*.py` 文件）、`gateway/config.py`
> **最后更新：** 2026-06-16

## 概述

**会话（session）**代表 Agent 与消息平台上一名或多名用户之间的一段连续对话。会话生命周期决定了对话何时持久化、何时重置、如何在 Gateway 重启后恢复，以及在并发操作期间如何对消息进行排队。

会话系统主要位于以下两个模块中：

- `gateway/session.py` — 数据模型（`SessionSource`、`SessionEntry`、`SessionContext`）、键生成（`build_session_key`）以及主存储（`SessionStore`）。
- `gateway/run.py` — Gateway 运行器（`GatewayRunner`）门面，负责将会话接入消息处理管线；各个执行阶段位于同级的 `run_*.py` 文件中：会话内务管理（`run_watchers.py`）、Agent 缓存（`run_agent_cache.py`）、重启恢复（`session_recovery.py`）以及消息排队（`run_busy.py`）。

---

## 1. SessionSource — 消息来源描述符

`SessionSource` 是一个不可变记录（frozen record），用于描述_消息来自何处_。它附加在每一条传入的 `MessageEvent` 上，用于路由、隔离和上下文注入。

### 字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `platform` | `Platform` | _（必填）_ | 标识消息平台的枚举值（telegram、discord、slack、signal、whatsapp、matrix、local 等）。 |
| `chat_id` | `str` | _（必填）_ | 平台级的聊天/群组/频道标识符。会经过适配器的 `chat_id_key` 转换处理。 |
| `chat_name` | `Optional[str]` | `None` | 聊天或群组的人类可读名称。 |
| `chat_type` | `str` | `"dm"` | 取值为 `"dm"`、`"group"`、`"channel"` 或 `"thread"` 之一。控制会话键的生成与隔离方式。 |
| `user_id` | `Optional[str]` | `None` | 平台特定的用户标识符。用于权限校验和按用户的会话隔离。 |
| `user_name` | `Optional[str]` | `None` | 消息发送者的显示名称。会注入到系统提示词中。 |
| `thread_id` | `Optional[str]` | `None` | 论坛主题 / Discord 线程 / Slack 线程标识符。用于区分线程化对话。 |
| `chat_topic` | `Optional[str]` | `None` | 频道主题或描述（Discord 频道主题、Slack 频道用途）。 |
| `user_id_alt` | `Optional[str]` | `None` | 平台特定的稳定替代 ID（如 Signal UUID、飞书 union_id）。在 `user_id` 为临时 ID 时使用。 |
| `chat_id_alt` | `Optional[str]` | `None` | Signal 群组内部 ID —— 将 Signal 群组 V2 标识符映射为其规范形式。 |
| `is_bot` | `bool` | `False` | 当消息发送者为机器人或 Webhook（如 Discord 机器人）时为 True。 |
| `guild_id` | `Optional[str]` | `None` | Discord 服务器（guild）/ Slack 工作区 / Matrix 服务器作用域标识符。 |
| `parent_chat_id` | `Optional[str]` | `None` | 当 `chat_id` 指向某个线程时，表示其父级频道 ID。 |
| `message_id` | `Optional[str]` | `None` | 触发消息的 ID。用于置顶/回复/表情回应操作以及 Discord ID 注入（注入的 `[Triggering message id: …]` 注释仅随发往 API 的消息携带；持久化存储的用户记录仍保留原始输入文本）。 |
| `role_authorized` | `bool` | `False` | 当适配器通过平台角色（而非单个用户 ID）授予访问权限时为 True。 |

### 核心方法

- **`description`**（属性：`str`）— 人类可读的摘要，例如 `"DM with Alice"`、`"group: My Group, thread: 12345"`。
- **`to_dict()` / `from_dict()`** — 序列化与反序列化往返方法，用于在 `sessions.json` 中进行持久化存储。

---
## 2. SessionEntry — 活跃会话记录

`SessionEntry` 是存储在内存中并持久化到
`{sessions_dir}/sessions.json` 的单会话元数据记录。每条记录将一个 `session_key` 映射到其当前的 `session_id`。

### 字段

| 字段 | 类型 | 默认值 | 说明 |
| -------------------- | ------------------------- | ------------ | ----------------------------------------------------------------------------------------------- |
| `session_key` | `str` | _（必填）_ | 用于标识对话通道的确定性键（参见 §4）。 |
| `session_id` | `str` | _（必填）_ | 该特定对话实例的唯一标识符。格式：`YYYYMMDD_HHMMSS_<8hex>`。 |
| `created_at` | `datetime` | _（必填）_ | 该会话实例的创建时间。 |
| `updated_at` | `datetime` | _（必填）_ | 用于资源清理维护的最后活动时间戳。 |
| `origin` | `Optional[SessionSource]` | `None` | 创建此会话的来源，用于投递路由。 |
| `display_name` | `Optional[str]` | `None` | 聊天显示名称（来自 `SessionSource.chat_name`）。 |
| `platform` | `Optional[Platform]` | `None` | 为跨重启路由而持久化的平台枚举值。 |
| `chat_type` | `str` | `"dm"` | 聊天类型，同样持久化以便进行策略查询。 |
| `input_tokens` | `int` | `0` | 累计消耗的 LLM 输入（prompt）token 数。 |
| `output_tokens` | `int` | `0` | 累计消耗的 LLM 输出（completion）token 数。 |
| `cache_read_tokens` | `int` | `0` | 累计 prompt 缓存读取 token 数。 |
| `cache_write_tokens` | `int` | `0` | 累计 prompt 缓存写入 token 数。 |
| `total_tokens` | `int` | `0` | 所有轮次的总 token 数。 |
| `estimated_cost_usd` | `float` | `0.0` | 估算的累计美元费用。 |
| `cost_status` | `str` | `"unknown"` | 费用追踪状态标签。 |
| `last_prompt_tokens` | `int` | `0` | 最近一次 API 上报的 prompt token 数，用于精确的压缩预检查。 |

### 布尔标志（状态机）

SessionEntry 包含多个布尔标志，它们构成了一个简单的状态机，用于控制会话在下次访问时的行为。

| 标志 | 类型 | 默认值 | 说明 |
| ----------------------- | -------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `was_auto_reset` | `bool` | `False` | 当显式挂起导致创建替代会话时设置。同时作为历史记录保留。 |
| `auto_reset_reason` | `Optional[str]` | `None` | 显式挂起时为 `"suspended"`；较早的记录可能保留历史重置原因。 |
| `reset_had_activity` | `bool` | `False` | 被替换的会话此前是否有过活动。 |
| `is_fresh_reset` | `bool` | `False` | 由显式 `/new` 或 `/reset` 命令设置。会在首条消息时触发主题/频道技能的重新注入。与 `was_auto_reset` 区分开，以避免误导性的“会话已过期”提示。 |
| `expiry_finalized` | `bool` | `False` | 为恢复目的保留的历史终结屏障；当前没有定时器会写入该字段。 |
| `suspended` | `bool` | `False` | 硬性强制清除信号。由 `/stop` 或卡死循环升级机制（连续 3 次及以上重启失败）设置。在下次调用 `get_or_create_session()` 时，无论 `resume_pending` 状态如何，都会强制分配新的 `session_id`。 |
| `resume_pending` | `bool` | `False` | 软恢复标记。由 `recover_interrupted_turns()`（针对已标记但未回复轮次的崩溃恢复）或排空（drain）超时设置。下次访问时会保留现有的 `session_id`——用户将继续沿用同一份对话记录。在下一次成功完成对话轮次后清除。 |
| `resume_reason` | `Optional[str]` | `None` | 标记恢复的原因：`"restart_timeout"`、`"shutdown_timeout"`、`"restart_interrupted"`。 |
| `last_resume_marked_at` | `Optional[datetime]` | `None` | 最近一次标记待恢复（resume-pending）的时间戳。 |

### 状态转换逻辑（get_or_create_session）

```
                    ┌──────────┐
                    │  Incoming │
                    │  Message  │
                    └────┬─────┘
                         │
                         ▼
              ┌──────────────────────┐
              │  session_key exists  │──── No ──► Create fresh SessionEntry
              │  AND !force_new      │
              └──────────┬───────────┘
                         │ Yes
                         ▼
              ┌──────────────────────┐
              │  entry.suspended?    │──── Yes ──► Auto-reset: new session_id
              └──────────┬───────────┘           (reason="suspended")
                         │ No
                         ▼
              ┌──────────────────────┐
              │ entry.resume_pending?│──── Yes ──► Return existing entry
              └──────────┬───────────┘           (preserve session_id)
                         │ No                     Clear flag on next successful turn
                         ▼
              ┌──────────────────────┐
              │   Policy says reset? │──── Yes ──► Auto-reset: new session_id
              └──────────┬───────────┘           (reason="idle"/"daily")
                         │ No
                         ▼
              ┌──────────────────────┐
              │  Return existing     │
              │  entry, bump         │
              │  updated_at          │
              └──────────────────────┘
```

**`get_or_create_session()` 中的优先级顺序：**

1. `suspended=True` → 始终强制重置（硬清除）
2. `resume_pending=True` → 保留 session_id（软恢复）
3. 无触发条件 → 返回现有记录（更新 `updated_at`）

---
## 3. SessionStore — 存储与操作

`SessionStore` 是主要的存储层。它维护一个持久化到 `sessions.json` 的内存字典（`_entries`），并以 SQLite（存储接口的 `sessions` 和 `messages` 仓库）作为会话元数据和消息记录的权威存储。

### 构造函数

```python
SessionStore(sessions_dir: Path, config: GatewayConfig, has_active_processes_fn=None)
```

- `sessions_dir` — `sessions.json` 所在的目录。
- `config` — 用于路由和常规维护设置的 `GatewayConfig` 实例。
- `has_active_processes_fn` — 可选回调函数，以 `session_key` 为键检查是否存在正在运行的后台进程。包含活跃进程的会话会受到保护，不会在路由条目清理时被移除。

### 操作（方法）

| 方法 | 说明 |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_or_create_session(source, force_new=False)` | 核心入口点。返回现有或新建的 `SessionEntry`。评估显式挂起与重启恢复状态。创建/结束 SQLite 记录。 |
| `update_session(session_key, last_prompt_tokens=None)` | 交互后的轻量级元数据更新。更新 `updated_at`，并可选记录 `last_prompt_tokens`。 |
| `reset_session(session_key, display_name=None)` | 显式重置（来自 `/new` 或 `/reset`）。创建新的 `session_id`，设置 `is_fresh_reset=True`。结束旧的 SQLite 会话并创建新会话。 |
| `switch_session(session_key, target_session_id, *, expected_session_id=None)` | 切换到另一个现有的会话 ID（来自 `/resume`）。结束当前 SQLite 会话并重新打开目标会话。指定 `expected_session_id=` 时，重指向为比较并交换（compare-and-swap）操作：当该键不再指向该会话时返回 `None` 而不执行切换，从而避免在跨越 `await` 的快照上解析的调用方（异步委派重固定、Telegram 话题绑定修复）覆盖并发的 `/new` 或 `/resume`。 |
| `suspend_session(session_key)` | 将会话标记为 `suspended=True`（来自 `/stop`）。在下次访问时强制自动重置。 |
| `mark_resume_pending(session_key, reason)` | 将会话标记为 `resume_pending=True`（来自排空超时）。在下次访问时保留 `session_id`。不会覆盖 `suspended=True`。 |
| `clear_resume_pending(session_key)` | 在恢复的回合成功后清除 `resume_pending`。在 `run_conversation()` 返回后由 Gateway 调用。 |
| `recover_interrupted_turns(max_age_seconds)` | 崩溃恢复：将已退出进程遗留的持久化活跃回合标记提升为 `resume_pending=True`（`restart_interrupted`）。没有标记的会话已完成其回合，保持不变。在异常关闭后的启动阶段调用。 |
| `prune_old_entries(max_age_days)` | 删除超过 `max_age_days` 的条目（基于 `updated_at`）。跳过已处于 `suspended` 状态的条目以及存在活跃进程的会话。 |
| `list_sessions(active_minutes=None)` | 返回所有会话，可选按近期活跃时间过滤。按 `updated_at` 降序排列。 |
| `lookup_by_session_id(session_id)` | 查找持久化会话 ID 对应的活跃 `SessionEntry`。 |
| `has_any_sessions()` | 检查是否曾经创建过任何会话（使用 SQLite 查询历史记录，而不仅限于内存字典）。 |
| `append_to_transcript(session_id, message, skip_db=False)` | 向 SQLite 会话记录追加一条消息。`skip_db=True` 可在 Agent 已完成持久化时防止重复写入。 |
| `rewrite_transcript(session_id, messages)` | 完全替换会话记录（由 `/retry`、`/undo`、`/compress` 使用）。 |
| `load_transcript(session_id)` | 从指定会话的 SQLite 会话记录加载所有消息。 |
| `rewind_session(session_id, n=1)` | 通过软删除（保留审计追踪）回退 `n` 个用户回合；它是对存储层 `messages.rewind_user_turn`（`persistence/sqlite/conversation/_store/rewind.py`）的薄封装，与 CLI `/undo`/`/retry` 及 TUI 共用同一套回退逻辑。返回 `{rewound_count, turns_undone, target_text}`。 |

### 内部辅助方法

- `_ensure_loaded()` / `_ensure_loaded_locked()` — 将 `sessions.json` 加载到 `_entries` 字典中。
- `_save()` — 通过临时文件 + `atomic_replace` 对 `sessions.json` 执行原子写入。
- `_generate_session_key(source)` — 结合配置参数委派给 `build_session_key()`。

### 存储布局

```
{sessions_dir}/
  sessions.json          # In-memory _entries dict, persisted as JSON
                           Maps session_key → SessionEntry (metadata only)
  {session_id}.jsonl     # (Legacy, removed in spec 002)
```

权威会话记录存储是通过存储接口（`persistence_assembly.open_persistence`）访问的 SQLite。`sessions.json` 文件持久化了 `session_key → session_id` 映射及条目元数据（标志位、时间戳、token 计数）。如果 SQLite 不可用，存储层会回退到 JSONL，但这属于降级路径。

---

## 4. SessionKey 生成规则

会话键（SessionKey）是用于标识对话通道的确定性字符串，由 `build_session_key(source, group_sessions_per_user, thread_sessions_per_user)` 生成。

### 键格式

```
agent:main:{platform}:{chat_type}[:{chat_id}][:{thread_id}][:{participant_id}]
```

### 私聊（DM）规则

| 场景 | 键 |
| --------------------------------------- | ------------------------------------------- |
| 带 `chat_id` 的私聊 | `agent:main:telegram:dm:12345` |
| 带 `chat_id` + 话题线程的私聊 | `agent:main:telegram:dm:12345:thread_678` |
| 无 `chat_id`、带 `participant_id` 的私聊 | `agent:main:signal:dm:user_abc` |
| 无 `chat_id` 且无 `participant_id` 的私聊 | `agent:main:telegram:dm` |
| WhatsApp 私聊（已规范化） | `agent:main:whatsapp:dm:{canonical_number}` |

- 只要存在 `chat_id`，私聊始终会包含它，从而隔离每个私人对话。
- `thread_id` 用于进一步区分同一私聊中的不同话题线程。
- 若没有 `chat_id`，则回退使用 `user_id_alt` 或 `user_id` 作为 `participant_id`。
- 若没有任何标识符，该平台上的所有私聊都会合并为一个共享会话。

### 群组/频道规则

| 场景 | 键 |
| ------------------------------ | -------------------------------------------------------- |
| 群聊 | `agent:main:telegram:group:-10012345` |
| 群聊，按用户隔离 | `agent:main:telegram:group:-10012345:user_abc` |
| 群组中的话题线程，共享 | `agent:main:discord:group:12345:thread_678` |
| 群组中的话题线程，按用户隔离 | `agent:main:discord:group:12345:thread_678:user_abc` |
| 频道 | `agent:main:slack:channel:C12345` |
| WhatsApp 群组（已规范化） | `agent:main:whatsapp:group:{canonical_id}:{participant}` |

- `chat_id` 用于标识父级群组/频道。
- `thread_id` 用于区分该父级群组/频道内的不同话题线程。
- **按用户隔离**（追加 `participant_id`）由以下配置控制：
  - `group_sessions_per_user`（默认：`True`）— 群组/频道会话按用户隔离。
  - `thread_sessions_per_user`（默认：`False`）— 话题线程默认**共享**（Telegram 论坛话题、Discord 子区、Slack 线程均按线程共享同一会话）。
- `participant_id` = `user_id_alt` 或 `user_id`（按此优先级）。
- WhatsApp 标识符会经过规范化处理，以应对 JID/LID 别名切换问题。

### 特殊情况：WhatsApp

WhatsApp 电话号码会经过 `canonical_whatsapp_identifier()` 处理，该函数会去除 `@s.whatsapp.net` 后缀并标准化为 E.164 格式。这可以防止桥接层返回同一电话号码的不同别名形式时导致会话碎片化。

---
## 5. 多用户隔离策略

多用户隔离决定了同一聊天中的多个用户是共享同一个对话，还是各自拥有独立的私密会话。

### 决策逻辑（`is_shared_multi_user_session`）

```python
def is_shared_multi_user_session(source, *, group_sessions_per_user, thread_sessions_per_user):
    if source.chat_type == "dm":
        return False  # DMs are always private
    if source.thread_id:
        return not thread_sessions_per_user  # Threads: shared unless per-user
    return not group_sessions_per_user       # Groups: isolated unless shared
```

### 汇总

| 聊天类型 | 默认行为 | 配置项控制 |
| --- | --- | --- |
| 私信（DM） | 私密（绝不共享） | 无 |
| 群组/频道 | 按用户隔离 | `group_sessions_per_user`（默认：True） |
| 话题/子区（论坛、Discord） | 共享（所有参与者看到同一上下文） | `thread_sessions_per_user`（默认：False） |

### 对系统提示词的影响

当 `shared_multi_user_session=True` 时，系统提示词会省略固定的用户名，转而声明：_"Multi-user \{thread|session\} — messages are prefixed with [sender name]. Multiple users may participate."_ 网关会在运行时为每条用户消息加上发送者名称前缀，从而保留提示词缓存（系统提示词不会在每轮对话中发生变化）。

---

## 6. 显式对话边界

非活跃状态和实际流逝时间（wall-clock time）绝不会触发对话轮转。`/new` 和 `/reset` 会创建显式边界；上下文压缩会继续负责管理长历史记录。旧版定时器配置将被忽略。

显式挂起仍会在下一条入站轮次时创建边界。恢复机制会尊重显式边界和历史已完结边界，而不会重新打开它们。仅因资源触发的驱逐以及 WebSocket 孤立连接清理会保持对话处于可恢复状态。

---

## 7. 重启恢复流程

重启恢复系统可确保进行中的会话在网关重启、崩溃和排空超时（drain timeout）期间得以保留。它是针对 issue #7536 的解决方案。

### 启动恢复顺序

```
Gateway starts
       │
       ▼
┌───────────────────────────────┐
│ Check for .clean_shutdown     │── Exists? ──► Skip suspension (clean exit)
│ marker                        │
└───────────────────────────────┘
       │ Missing
       ▼
┌───────────────────────────────┐
│ _recover_unclean_sessions()   │── Marked turn with a persisted reply
│                               │   → delivery ledger (sent, marked);
│                               │   marked turn without one →
│                               │   resume_pending (once)
└───────────────────────────────┘
       │
       ▼
┌───────────────────────────────┐
│ _suspend_stuck_loop_sessions()│── Suspends sessions that have been
│                               │   active across 3+ restarts
└───────────────────────────────┘
       │
       ▼
┌───────────────────────────────┐
│ Queue inbound messages while  │
│ startup restore runs          │
│ (_startup_restore_in_progress)│
└───────────────────────────────┘
       │
       ▼
┌───────────────────────────────┐
│ For each adapter, find        │
│ resume_pending sessions →     │
│ synthesize MessageEvent and   │
│ run _handle_message to let    │
│ the agent auto-continue       │
└───────────────────────────────┘
```

### 崩溃恢复（`_recover_unclean_sessions`）

当不存在 `.clean_shutdown` 标记（发生崩溃或意外退出）时，网关会在启动时调用该函数。它仅针对持久化的活跃轮次标记执行操作，绝不依据最近活跃时间：在崩溃前不久刚刚活跃过的聊天已完成其轮次，不会再次被回复。

该标记在轮次开始时设置，并一直保留到最终回复写入投递账本（适配器在 `record_delivery_obligation` 之后立即释放该标记），或直到不再有待投递内容为止（如流式回复、被抑制或空响应）。因此，启动时仍残留标记意味着以下两种情况之一：

- **回复已持久化但尚未记入账本。** 已存储的对话记录回复会被记录为一条无归属（unowned）的账本行并清除标记；启动扫描会附带“Recovered reply”提示将其投递一次。该轮次不会重新生成。系统会以实时投递相同的方式判定该回复：内部轮次上的纯静默标记（`[SILENT]`、`NO_REPLY` 等），或对聊天策略已静音的诊断唤醒的回复，均无需投递任何内容（清除标记，不发送也不恢复）。人类轮次的纯静默标记则会转为与实时路径相同的“returned only a silence marker”提示并发送。
- **尚未持久化任何回复。** `recover_interrupted_turns()` 会设置 `resume_pending=True` 和 `resume_reason="restart_interrupted"`，随后该轮次会自动恢复一次。

标记的开始时间以带时区的 UTC 时间存储，并按 Unix 纪元秒数（epoch seconds）进行比较，因此在不同的本地时区（例如夏令时切换、容器与单元之间的 `TZ` 差异）重启时，既不会把新鲜标记误判为过期而丢弃，也不会把上一轮的回复误认为本轮的回复。由旧版本写入的标记（不带时区的本地时间）会按宿主机本地时间读取。

已存在于账本中的轮次会由账本扫描重新投递，同时清除该会话上的所有 `resume_pending` 标记，从而绝不会出现既投递旧回复又重新作答的情况。

### 死循环检测（`_suspend_stuck_loop_sessions`）

通过一个 JSON 文件（`{HERMES_HOME}/restart_counts.json`）统计连续重启次数。如果某个会话在连续 3 次及以上重启期间始终处于活跃状态，系统会自动将其挂起，以便为用户提供全新的状态。

### 排空超时标记

在优雅关闭或重启时，当排空超时触发时，排空系统会为任何当时仍处于轮次中途的会话调用 `mark_resume_pending()`。原因包括：

- `"restart_timeout"` — 在重启排空期间被终止
- `"shutdown_timeout"` — 在关闭排空期间被终止
- `"restart_interrupted"` — 对已标记但未回复轮次的崩溃恢复（来自 `recover_interrupted_turns`）

这三种原因都包含在 `_AUTO_RESUME_REASONS` 中，均符合启动时自动恢复的条件。

如果适配器对某轮次报告 `reply_is_private(event)`，则该轮次不会获得这两种标记，其最终回复也不会记入账本。目前这种情况指的是频道中的 Slack 原生斜杠命令。它的私密通道（该命令的 `response_url`）无法在进程重启后存活，而账本扫描和自动恢复是通过公共通道进行投递的。因此，此类轮次在重启后不会通过这些路径恢复，需要用户重新运行该命令。该检查针对当前正在运行的轮次进行判定：包括在起始任务中带内（in-band）运行的后续追问，以及队列链最外层最终结果所对应的最后一轮。对于没有自身事件的后续消息（例如延迟的 `/steer`、中断文本），系统会依据运行器为其解析出的事件（`_follow_up_turn_event`，即其处理钩子所绑定的事件）来进行判定。私密轮次仅在其会话没有任何残留标记时才会启动（`_private_turn_may_start`）：在带内执行时，会先清除起始轮次的标记；全新轮次则会清除已存储的过期标记。如果所有清除写入操作均失败，带内后续追问会退回队列头部，起始轮次保留其令牌；全新轮次则不会启动，并回复历史记录不可用的提示。如果在公共起始轮次（其可能已被标记）之后关机流程已经开始，私密后续追问同样会退回队列。在私密轮次之后带内运行的普通后续追问不会获得标记：在它自身的输入被存储之前，对话记录末尾未作答的内容仍是该私密轮次的输入，因此它在异常重启后不会被恢复。从带内交接开始，关闭恢复标记会采用与活跃轮次标记相同的判定结果。覆盖的路径包括：活跃轮次标记、关闭恢复标记以及投递账本。启动时重放的原生会话队列准入记录（admissions）不会参考此项检查。由会话排空运行的记录行会根据 `_admission_raw` 中调用的所有者来判定（其事件重建时不带 `raw_message`）；重启后恢复的记录行没有该所有者信息，因此会被判定为公共轮次。

### 下次访问时自动恢复

当 `get_or_create_session()` 遇到 `resume_pending=True` 时：

1. 返回现有条目，**不会**创建新的 `session_id`。
2. 完整加载现有的对话记录。
3. 此处不会清除该标记——它会一直保留到下一次轮次成功完成（当 `run_conversation()` 返回真实响应后，由网关调用 `clear_resume_pending()`）。
4. 如果恢复的轮次再次被中断，`resume_pending` 标志会保持设置状态，并在下次重启时重试。死循环计数器会处理最终升级策略（重试 3 次 → 挂起）。

### 正常关闭标记（`.clean_shutdown`）

在优雅关闭结束时写入。下次启动时：

- 如果存在：完全跳过崩溃恢复，并丢弃孤立的轮次标记。活跃的 Agent 已被排空，因此不存在卡住的会话。
- 随后删除该标记。

这样可以防止在执行 `hermes update`、`hermes gateway restart` 或 `/restart` 后出现意外的自动重置。

---

## 8. 消息排队流程

消息排队系统处理以下两种场景：

1. **中断追问** — 当 Agent 正在处理任务而用户发送了多条消息时，后续消息会作为单槽位待处理消息排队。
2. **`/queue` 先进先出（FIFO）** — 显式的 `/queue` 命令，每条命令都必须按顺序各自触发一次完整的 Agent 轮次，且不得合并。

### 数据结构

```
adapter._pending_messages: Dict[session_key, MessageEvent]
    └── Single "next-up" slot per session. Overwritten on repeat sends
        (burst collapse). Shared with photo-burst follow-ups.

SessionState.conversation.queued_events: List[MessageEvent]  (one per session_key)
    └── Overflow buffer. Each /queue invocation appends here when the
        slot is occupied. Promoted one-at-a-time after each drain.
```

### 入队（`_enqueue_fifo`）

```
_enqueue_fifo(session_key, event, adapter)
       │
       ▼
┌───────────────────────────────────────┐
│ Is slot free?                         │
│ (session_key NOT in _pending_messages)│── Yes ──► Place event in slot
└───────────────────────────────────────┘
       │ No
       ▼
Append to the session's queued_events (overflow tail)
```

### 出队 / 晋升（`_promote_queued_event`）

在槽位被消费后的排空位置调用。如果存在溢出项：

- 当 `pending_event is None`（槽位为空）时，将溢出队列的头部作为新事件返回。
- 当 `pending_event` 存在时，将溢出队列的头部暂存到槽位中，供下一次递归使用。
- 如果没有可用的适配器，则将其放回会话的 `queued_events`（不要静默丢弃）。

### 队列深度

`_queue_depth(session_key, adapter)` 返回 `len(overflow) + (1 if slot occupied else 0)`。

### 清理

执行 `/new` 和 `/reset` 时，会通过 `_handle_reset_command` 清除会话的已排队事件。`/stop` 会丢弃用户在被中断轮次期间发送的单槽位追问消息。而停留在任一存储位置的**内部**唤醒事件（异步委派完成通知、看板/定时任务的 `notify+wake`）在这三个命令下都会保留：`_interrupt_and_clear_session` 会将其留在槽位中（当被丢弃的人类追问占用着槽位时，会将其从溢出队列晋升出来），这样命令执行后的排空就能立即启动它，而不必让会话空闲等待下一条用户消息。至于绑定到刚刚被 `/new` 关闭的会话上的唤醒事件是否仍可运行，则在处理时由 `_resolve_async_delegation_session` 决定（采用 fail-closed 策略）。

这两个命令还会终止会话的**后台委派任务**（`agent.subagents.background.interrupt_for_session`，按路由键和发起者的持久化会话 ID 选取）：`_interrupt_and_clear_session` 会在繁忙路径下扇出停止信号，而 `_handle_stop_command` 也会对派发轮次已结束的空闲会话执行同样操作（回复“Stopped”而非“No active task to stop”）。轮次自身的硬中断绝不会触达这些单元——它们在派发时就已从 `_active_children` 中分离——因此若不进行扇出停止，它们会一直运行到完成，并在几分钟后再次唤醒聊天。每个被停止的单元仍会正常完成收尾，并作为附带 `status="interrupted"` 及子任务部分输出的完成通知重新进入队列。`/new` 和 `/reset` 已经在 `_handle_reset_command` 中做了这一步；共享辅助函数此前在那里的调用是幂等的（请求两次硬中断等同于一次停止）。

### FIFO 不变量

每次 `/queue` 调用都会严格按 FIFO 顺序产生一次完整的 Agent 轮次，不会进行合并。单槽位 `_pending_messages` 与溢出队列 `queued_events` 的设计，确保了在活跃轮次期间重复发送消息不会导致乱序处理。

---
## 9. 会话上下文注入

`SessionContext` 由 `SessionSource` 和 `GatewayConfig` 构建，并注入到智能体的系统提示词中。它用于告知智能体：

- 当前消息的来源
- 已连接的平台
- 可以将定时任务输出投递到何处
- 当前是否为共享的多用户会话

### 构建方式（`build_session_context`）

```python
def build_session_context(source, config, session_entry=None) -> SessionContext
```

1. 从配置中收集已连接的平台。
2. 收集每个平台的主频道（home channel）。
3. 通过 `is_shared_multi_user_session()` 判断 `shared_multi_user_session`。
4. 如果提供了 `session_entry`，则附加会话元数据（键、ID、时间戳）。

### PII 脱敏（`build_session_context_prompt`）

动态系统提示词片段（`## Current Session Context`）可在发送给 LLM 之前选择性地对个人身份信息（PII）进行脱敏处理：

- 用户 ID → `user_<12hex>`（SHA-256 前缀）
- 聊天 ID → `<platform>:<12hex>` 或仅 `<12hex>`
- 豁免脱敏的平台：Discord（需要原始 ID 来处理 `@mentions`），以及任何未标记为 `pii_safe` 的插件注册平台。

脱敏仅作用于系统提示词文本。路由、会话键（session key）和适配器操作始终使用原始值。

---

## 10. 后台清理与维护

`_session_housekeeping_watcher` 会定期清理空闲的缓存智能体、在内存压力下释放缓存条目，并每小时修剪一次旧的路由条目。它绝不会因为不活动或时间变化而结束任何对话记录。

TTL、LRU 以及内存压力驱逐都会在软释放客户端之前，将实时对话记录提交至记忆提供方。正在进行的轮次会受到保护；终端、浏览器和后台进程资源在软释放后仍会保留。路由条目修剪会保留规范的 SQLite 对话记录，且活跃进程会保护其对应的路由条目不被修剪。历史遗留的 `expiry_finalized` 标记仍作为恢复屏障保留，但不再由定时器监控器写入。

---

## 11. 智能体缓存

Gateway 维护了一个以 `session_key` 为键的 `AIAgent` 实例 LRU 缓存，以在多轮对话之间保留提示词缓存（prompt caching）。

### 缓存属性

- **最大容量：** 128 个条目（`agent.agent_cache.max_size`，默认值为 `_AGENT_CACHE_MAX_SIZE`）。
- **驱逐策略：** 最近最少使用（通过 `OrderedDict` 实现的 LRU）。
- **空闲 TTL：** 3600 秒（1 小时）—— `agent.agent_cache.idle_ttl_secs`，由 `_session_housekeeping_watcher` 强制执行。
- **内存预算：** `agent.agent_cache.memory_high_mb`（默认 `auto`）—— 详见下文。
- **锁：** `_agent_cache_lock`（threading），用于保证线程安全。

### 内存压力驱逐

缓存中的智能体会固定 `_session_messages`，即包含工具输出在内的完整实时对话记录——对于包含 100 次以上工具调用的会话，这可能会占用数十 MB 内存。条目上限和空闲 TTL 对此都无能为力：服务于大量聊天的 Gateway 会让每一个活跃的对话记录持续常驻内存（在 TTL 内有轮次交互的智能体绝不会被空闲清理），从而导致 RSS 不断攀升，直至 cgroup 触发限流，使 SIGTERM 无法在 systemd 的停止超时时间内完成刷盘（#80764）。

`_sweep_agent_cache_under_pressure()` 就是应对这一问题的调节阀。每次监控器滴答（tick）时，它都会将匿名内存用量与 `memory_high_mb` 进行对比——当 Gateway 运行在 cgroup 限制下时，取该 cgroup 自身的 `memory.stat` `anon` 值（即预算所核算的作用域，因此同一单元下的子进程如 `execute_code` 内核也会计入；#110549 —— 而前台 `terminal` 命令仅在未包装运行时计入，因为带有用户会话的 systemd Gateway 会为其分配独立的 `hermes-fg-*` 作用域），否则取进程自身的匿名 RSS；若超出预算，它会沿用容量上限执行器所用的相同软释放路径（`_commit_then_release_soft`）来驱逐 LRU 智能体，随后运行 `malloc_trim`，使释放的内存页真正归还给操作系统。被驱逐的会话将在下一轮对话时从已持久化的会话数据中重建其对话记录。

有三类会话绝不会被驱逐：

- 当前正处于轮次执行中的智能体（其客户端和沙箱正在使用中）；
- 最近最常使用的 `protect_recent` 个会话（它们的提示词缓存价值最高）；
- 尚未将实时对话记录完全写入磁盘的会话——`transcript_persistence_caught_up()` 会将 `_last_flushed_db_idx` 与 `len(_session_messages)` 进行比较，这与 FTS 写入损坏防护在检测到实时历史领先于滞后对话记录时优先保留实时历史所依据的是同一差异判定。

`memory_high_mb: auto` 会根据 Gateway 所处的 cgroup 限制推算内存预算（依次检查 `memory.high`、`memory.max`，然后是 cgroup v1），在未设限时回退至系统总 RAM。可通过设置具体数值来固定该上限，或设为 `0`/`off` 以完全禁用此轮检查。相关辅助函数位于 `gateway/agent_cache_pressure.py`。

### 缓存生命周期

```
Message arrives
    │
    ▼
get_or_create_session()  →  session_key obtained
    │
    ▼
Lookup _agent_cache[session_key]
    │
    ├── Hit → move_to_end(), reuse AIAgent (preserves prompt cache)
    │
    └── Miss → create new AIAgent, store in cache
                (if at capacity, popitem(last=False) evicts LRU entry)
    │
    ▼
run_conversation()  →  agent processes message
    │
    ▼
Housekeeping soft-releases idle agents without ending transcripts
```

### 清理流程

资源驱逐会移除缓存中的智能体，并在软释放客户端之前提交记忆。完整的 `_cleanup_agent_resources(agent)` 资源销毁流程仅保留用于实际的对话边界以及服务关闭时。

---

## 附录：关键配置

| 配置项 | 类型 | 默认值 | 说明 |
| ------------------------------------------ | ----------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `group_sessions_per_user` | `bool` | `true` | 按用户隔离群组/频道会话 |
| `thread_sessions_per_user` | `bool` | `false` | 按用户隔离话题（thread）会话 |
| `session_store_max_age_days` | `int` | `90` | 每小时清理一次空闲超过 N 天的路由条目（0=禁用）；可配置在 `config.yaml` 顶层或 `gateway.session_store_max_age_days` |
| `agent.gateway_auto_continue_freshness` | `int` | `3600` | 恢复新鲜度窗口的秒数 |
| `agent.gateway_timeout` | `int` | `1800` | 智能体单轮超时时间（默认 30 分钟） |
| `agent.agent_cache.max_size` | `int` | `128` | 缓存 AIAgent 的 LRU 条目上限 |
| `agent.agent_cache.idle_ttl_secs` | `int` | `3600` | 驱逐空闲达到此时长的智能体 |
| `agent.agent_cache.memory_high_mb` | `int`/`str` | `auto` | 匿名 RSS 预算，超出此值时将清理 LRU 对话记录 |
| `agent.agent_cache.max_evictions_per_pass` | `int` | `16` | 单次内存压力清理最多驱逐的会话数 |
| `agent.agent_cache.protect_recent` | `int` | `8` | 内存压力清理绝不触碰的 MRU 会话数 |

## 状态数据库与 FTS 恢复

规范的对话记录存储在 `sessions` 和 `messages` 表中。FTS5 表及其同步触发器属于衍生索引，可以在不删除规范消息的情况下进行分离与重建。有关有界实时故障模式及显式修复步骤，请参阅[状态数据库恢复](state-db-recovery.md)。

### 对话生命周期

不支持任何基于空闲或每日定时重置的配置。显式的 `/new` 和 `/reset`、压缩、挂起以及崩溃恢复各自保留其独立的生命周期职责。
