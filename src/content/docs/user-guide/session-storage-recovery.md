---
title: "会话存储恢复"
description: "当 Hermes 提示另一个进程仍持有会话数据库预写日志的旧副本时该如何处理，以及 state.db 旁各类文件的作用说明"
---

# 会话存储恢复

Hermes 将每个 Agent 的所有对话保存在单个 SQLite 文件 `state.db` 中，并附带两个由 SQLite 自行管理的辅助文件：`state.db-wal`（预写日志，write-ahead log）和 `state.db-shm`。多个 Hermes 进程可以安全地共享该文件——Gateway、桌面端应用、Dashboard、cron 以及 CLI 命令均通过 SQLite 自身的锁机制进行写入。

只有一种操作是不安全的：**在另一个进程仍在写入时重写存储文件**。一旦发生这种情况，仍持有日志*旧*副本的进程会主动停止写入，并在每个对话轮次中返回类似如下的提示：

> 另一个 Hermes 进程仍持有会话数据库预写日志的旧副本，因此 Hermes 已停止写入以确保文件安全……

本页面正是该提示信息所链接的恢复指南。看到这条提示时，没有任何数据丢失；拒绝写入正是为了防止数据丢失。

## 三步修复方法

1. **退出该 Agent 上的所有 Hermes 进程。** 包括桌面端应用、Gateway、Dashboard 和 cron：

   ```bash
   hermes gateway stop          # add -p <profile> for a named profile
   ```

   然后从菜单中退出桌面端应用，并停止所有正在运行的 Dashboard（`hermes dashboard --stop`）或自定义服务。仅重启*其中某一个*进程是不够的——只要还有一个进程持有旧日志，所有新启动的进程都会继续拒绝写入。

2. **运行 doctor 检查是谁仍在持有日志。**

   ```bash
   hermes doctor                # add -p <profile> for a named profile
   ```

   只要仍有进程持有已退役的日志，doctor 就会以 `PID N (command)` 的格式打印出每个持有者并给出相同的处理建议，同时跳过健康检查和所有 `--fix` 修复操作，以免自己变成另一个写入者。请停止列出的所有进程并重新运行命令，直到不再出现相关提示行。

3. **重新启动 Hermes**（先启动单个进程——Gateway 或桌面端应用），然后再次发送你的消息。你的对话将从中断处继续。

## 请勿执行以下操作

- **请勿在仍有进程运行时执行 `hermes doctor --fix`。** 当 doctor 检测到有进程持有已退役日志时，会拒绝执行检查点合并（checkpoint）；但在无法检查主机进程的环境中，修复路径本身就会成为引发问题的第二个写入者。
- **请勿删除 `state.db-wal` 或 `state.db-shm`。** 日志中保存着尚未写入 `state.db` 的已提交对话数据。删除它们是将“拒绝写入保护”变成真正数据丢失的唯一操作。
- **请勿单独复制 `state.db`。** 这三个文件共同构成一个完整镜像。请使用快照（`hermes backup`）或 `hermes sessions recover`，切勿直接执行 `cp state.db somewhere/`。
- **请勿让 Agent 自行修复。** Agent 自身的会话也保存在同一个存储中，同样会触发相同的写入拒绝。

## 当有进程写入时，维护命令会拒绝执行

`hermes sessions optimize`、`hermes sessions optimize-storage` 和 `hermes sessions prune` 会重写存储文件（执行 VACUUM、重建全文索引、批量删除等）。在 Gateway 运行期间执行这些命令，正是导致一批 Agent 陷入上述写入拒绝状态的常见原因。因此，这些命令现在会先进行检查，并在有其他进程占用数据库时拒绝执行：

```text
Refusing `hermes sessions optimize-storage`: another process is using ~/.hermes/state.db.
  PID 41230 (hermes gateway run): state.db, state.db-shm, state.db-wal
  PID 41355 (hermes serve --profile work): state.db-wal
Rewriting the database under a live writer is how every agent ends up refusing turns with the
retired state.db-wal error. Nothing is lost.
Stop them first (`hermes gateway stop`, quit the Desktop app, pause cron), then re-run.
Override with --force if you accept the risk.
```

`--dry-run` 预览永远不会被阻止。使用 `--force` 可强制继续运行——仅当你确认列出的进程均处于空闲状态（例如你自己启动的只读查询进程）时才可使用。在桌面端控制台中输入 `sessions optimize` 时也会执行相同的检查。`optimize-storage` 在运行过程中会持续监控状态：每当检测到有其他进程持有数据库时（无论是通过 `--force` 强制运行，还是运行中途有进程打开了数据库），它都会在分块处理之间暂停，让该进程的写入操作得以完成，这会使其运行速度明显变慢。

当 Gateway 正在运行时，`hermes sessions prune` 是一个例外：由于 Gateway 拥有 `state.db` 的控制权，prune 会通过只读视图显示预览，然后由 Gateway 自身负责删除选中的会话（跳过仍在运行对话轮次的会话）。只有当没有 Gateway 运行、但仍有其他进程占用数据库时，它才会像上面那样拒绝执行。

## 在 `state.db` 旁可能看到的文件

| 文件或目录 | 说明 | 处理方式 |
| --- | --- | --- |
| `state.db-wal`, `state.db-shm` | SQLite 的实时预写日志与共享内存索引。Gateway 或桌面端应用运行时，`-wal` 文件体积较大属于正常现象。 | 保持原样即可。它们会在下次检查点合并（checkpoint）时自动缩小。 |
| `state.db.retired-wal-<timestamp>-<pid>/` | Hermes 在拒绝写入时，对某进程仍持有的日志副本留存的快照，内含用于描述该日志的 `manifest.json`。这是用于排查的取证数据，而非可直接盲目恢复的备份。 | 请保留该目录。如果恢复后发现事发前不久的对话缺失，请将该目录附在 Bug 报告中；维护者可根据 `manifest.json` 判断这些日志帧是否属于当前文件之后的数据。 |
| `state.db.pre-update-emergency-<timestamp>.bak` | 桌面端更新程序在修改存储之前自动创建的快照。 | 在你使用更新后的应用一段时间并确认无误之前请保留它。仅在所有 Hermes 进程均已停止的情况下恢复：先执行 `hermes sessions recover --source <file> --inspect-only` 进行检查。 |
| `state.db.corrupt.<timestamp>.bak`, `*.malformed-backup` | Hermes 在修复或隔离损坏文件之前保存的原文件副本。 | 请勿将它们覆盖恢复回 `state.db`——它们包含相同的损坏数据。可保留用于提交问题报告；一切恢复正常后即可安全删除。 |
| `state-snapshots/` | `hermes update` 与 `hermes backup` 创建的快速快照。 | 请在所有 Hermes 进程均已停止时进行恢复；详见 [`hermes backup`](../reference/cli-commands.md#hermes-backup)。 |

## 如果上述三步无效

如果所有 Hermes 进程都已停止，`hermes doctor` 也不再列出任何持有者，但重新启动 Gateway 时依然拒绝写入，则文件本身可能已经损坏。请再次停止所有进程，并以只读模式进行检查：

```bash
hermes sessions recover --source ~/.hermes/state.db --inspect-only
```

`--inspect-only` 绝不会修改文件。如果它报告存储文件可恢复，请按其打印的命令执行修复，或者从 `state-snapshots/` 恢复最新的快照。有关上述机制的底层原理，请参阅开发者指南：[状态数据库恢复](../developer-guide/state-db-recovery.md) 与 [会话存储](../developer-guide/session-storage.md)。
