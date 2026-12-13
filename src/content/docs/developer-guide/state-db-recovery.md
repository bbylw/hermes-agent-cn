---
title: "State DB Recovery"
description: "How Hermes recovers state.db when the FTS index or the file itself is corrupt"
---

# 状态数据库与 FTS 恢复

面向用户的 walkthrough（停什么、`state.db` 旁的文件是什么、为什么维护命令在 writer 存活时拒绝）见 [会话存储恢复](../user-guide/session-storage-recovery.md)。

`state.db` 存储两类不同数据：

- `sessions` 与 `messages` 是规范转录。
- `messages_fts*` 表及其同步触发器是派生搜索索引。

派生索引可能被暂时分离。它们绝不能把实时消息写入或搜索变成无界的全转录重建。

## FTS 损坏时的实时行为

若 FTS 写入或搜索报告损坏错误类，SQLite store：

1. 记录持久的 `fts_stale` 标记；
2. 在同一事务中移除 FTS 同步触发器；
3. 在无派生索引 sink 的情况下重试规范写入；并
4. 通过 `LIKE` 回退从规范行服务搜索。

失败的实时操作从不运行 `FTS5('rebuild')`。现有恢复所有权不变：稍后的 store 打开可能在跨进程准入锁与外部持有者 guard 下重建。若该 guard 重建无法运行，FTS 保持分离，规范写入保持可用，`hermes doctor` 报告显式修复命令。

## 文件本身损坏时的实时行为

若实时写入报告裸的 `SQLITE_CORRUPT` / `SQLITE_NOTADB`（`database disk image is malformed`、`file is not a database`）且无 FTS 来源，损坏在规范 B-tree、schema 或 freelist 中。store 然后隔离该 handle（`StoreQuarantined`；SQLite 后端内为 `StateDbCorruptError`）：

1. 失败的写入传播类型化错误，不重试；
2. handle 上后续写入立即失败，不触碰文件；
3. handle 在 `close()` 后从不重新打开连接；并
4. `close()` 跳过其显式 WAL checkpoint。

停止写入就是保护。在实际中，一个 handle 在首次结构错误后继续写入 ~50 分钟，关闭时在错误的页号下 checkpoint 了 15 页（page 1 收到 `messages_fts_trigram_data` 叶子），把一个损坏但可读的文件变成完全打不开。跳过显式 checkpoint 是第二道防线；在 Python 3.12+ 上，隔离还禁用 SQLite 自己的最后连接 checkpoint（`SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE`），因此 `-wal` sidecar 在 `close()` 时存活以供取证。在 Python 3.11 上该开关不可用，SQLite 仍可能在关闭时 checkpoint 一次，因此在重启任何东西之前把 `state.db`、`state.db-wal` 与 `state.db-shm` 一起复制。

网关与 agent flush 路径把隔离视为被替换的文件：待处理转录进入 `sessions/<id>.jsonl` 与网关 `pending_messages/` spool，而不是重试队列，且 FTS 一次性重建从不在损坏文件上运行。隔离是按进程的——共享 handle 对所有持有者保持 poisoned，直到进程在修复或恢复的文件上重启。网关仍运行时不要运行 `hermes doctor --fix`。下一步：

```bash
hermes gateway stop
HERMES_HOME="$HOME/.hermes" hermes sessions recover --source "$HOME/.hermes/state.db" --inspect-only
# 若可恢复：
HERMES_HOME="$HOME/.hermes" hermes sessions recover --source "$HOME/.hermes/state.db" --output "$HOME/recovered-state.db"
```

或从 `state-snapshots/` 恢复最新快照。

## 显式修复

在修复前停止所有能打开 agent 数据库的进程。在整个修复与验证窗口保持它们停止。

```bash
hermes gateway stop
HERMES_HOME="$HOME/.hermes" hermes sessions repair --check-only
HERMES_HOME="$HOME/.hermes" hermes sessions repair
```

`sessions repair` 默认创建 SQLite 备份，并通过仓库的 guard snapshot-and-promotion 路径执行结构工作。不要用 `cp` 独立复制 `state.db`、`state.db-wal` 与 `state.db-shm`；这些文件是一张实时 SQLite 镜像。

修复后，重启网关前验证健康探针、stale 标记、触发器集与规范行计数：

```bash
HERMES_HOME="$HOME/.hermes" hermes sessions repair --check-only
sqlite3 "$HOME/.hermes/state.db" \
  "SELECT key, value FROM state_meta WHERE key = 'fts_stale';"
sqlite3 "$HOME/.hermes/state.db" \
  "SELECT type, name FROM sqlite_master WHERE name IN
   ('messages_fts_insert','messages_fts_update','messages_fts_delete')
   ORDER BY name;"
sqlite3 "$HOME/.hermes/state.db" \
  "SELECT 'sessions', COUNT(*) FROM sessions
   UNION ALL SELECT 'messages', COUNT(*) FROM messages;"
```

标记查询应返回无行，预期 FTS 触发器应存在，且规范行计数不得减少。若修复失败，保留实时数据库与报告的备份；绝不要删除规范行以让派生索引错误消失。
