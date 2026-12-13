---
title: "Session Storage Recovery"
description: "What to do when Hermes says another process holds an old copy of the session database's write-ahead log, and what the files beside state.db are"
---

# Session storage recovery

Hermes 把每个 conversation 保存在 per agent 的一个 SQLite 文件 `state.db`，带 SQLite 自己管理的两个 sidecar files：`state.db-wal`（write-ahead log）与 `state.db-shm`。多个 Hermes processes 可以 safely share 该 file——gateway、Desktop app、dashboard、cron 与 CLI commands 全部通过 SQLite 自己的 locking 写入。

有一件事 unsafe：**在另一个 process 正在 write 时 rewrite store**。发生时，仍持有 _old_ copy of log 的 processes 有目的 stop writing，每个 turn 回答消息如：

> another Hermes process still holds an old copy of the session database's write-ahead log, so Hermes stopped writing to keep the file safe …

这页是 that message 链接的 guide。看到它时 nothing is lost；refusal 存在 precisely so nothing gets lost。

## The fix in three steps

1. **Quit every Hermes process on that agent。** Desktop app、gateway、dashboard、cron：

   ```bash
   hermes gateway stop          # add -p <profile> for a named profile
   ```

   然后从 menu quit Desktop app 并 stop 任何 dashboard（`hermes dashboard --stop`）或 custom service 你 run。Restarting _one_ of them 不够——a single process left holding old log keeps every new one refusing。

2. **Ask doctor who is still holding the log。**

   ```bash
   hermes doctor                # add -p <profile> for a named profile
   ```

   While anything still holds retired log，doctor prints 每个 holder as `PID N (command)` with same remedy，并 skips its health probes 与 any `--fix` work，so it cannot become another writer。Stop listed processes 并 rerun until line gone。

3. **Start Hermes again**（one process first——gateway 或 Desktop app）并 send your message once more。Your conversation resumes from where it stopped。

## Do not

- **Do not run `hermes doctor --fix` while processes are running。** Doctor refuses checkpoint while it can see process holding retired log，但在 host where it cannot inspect processes，fix path 是 exactly the second writer caused the problem。
- **Do not delete `state.db-wal` 或 `state.db-shm`。** log holds committed conversations not yet in `state.db`。Deleting it 是 the one action that turns refusal into real data loss。
- **Do not copy `state.db` alone。** 三个 files 是 one image。用 snapshot（`hermes backup`）或 `hermes sessions recover`，never `cp state.db somewhere/`。
- **Do not ask the agent to fix it。** agent's own session 在 same store；它会 hit same refusal。

## Maintenance commands refuse while someone is writing

`hermes sessions optimize`、`hermes sessions optimize-storage` 与 `hermes sessions prune` rewrite store（VACUUM、full-text index rebuild、bulk deletes）。在 live gateway 下 run one of them 是 how a fleet of agents ends up in refusal above，所以 they now check first 并 refuse while another process holds database：

```text
Refusing `hermes sessions optimize-storage`: another process is using ~/.hermes/state.db.
  PID 41230 (hermes gateway run): state.db, state.db-shm, state.db-wal
  PID 41355 (hermes serve --profile work): state.db-wal
Rewriting the database under a live writer is how every agent ends up refusing turns with the
retired state.db-wal error. Nothing is lost.
Stop them first (`hermes gateway stop`, quit the Desktop app, pause cron), then re-run.
Override with --force if you accept the risk.
```

`--dry-run` previews never blocked。`--force` runs anyway——use it only when you know listed processes are idle（you started yourself 的 reader，for example）。same check runs when you type `sessions optimize` in Desktop console。`optimize-storage` keeps watching while it runs：whenever another process holds database（under `--force`，或 one that opens it mid-run）它 pauses between chunks so that process's writes get through，这 makes it much slower。

`hermes sessions prune` 是 exception while gateway running：gateway owns `state.db`，所以 prune shows preview from read-only view 且 gateway itself deletes selected sessions（skipping any with turn still running）。它 refuses as above 仅当 no gateway running 且 some other process holds database。

## Files you may find beside `state.db`

| File or directory                                        | What it is                                                                                                                                                                      | What to do                                                                                                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state.db-wal`, `state.db-shm`                           | SQLite 的 live write-ahead log 与 shared-memory index。large `-wal` normal while gateway 或 Desktop running。                                                                   | Leave them alone。They shrink on their own at next checkpoint。                                                                                                                                           |
| `state.db.retired-wal-<timestamp>-<pid>/`                | capture Hermes made of log copy a process was still holding when it refused to write，plus `manifest.json` describing it。Forensic evidence，not a backup you restore blindly。 | Keep it。If conversations from just before incident missing after recovery，attach directory to bug report；maintainer can tell from `manifest.json` whether those frames belong on top of current file。 |
| `state.db.pre-update-emergency-<timestamp>.bak`          | snapshot Desktop updater takes before it touches store。                                                                                                                        | Keep it until you have used updated app for a while。Restore only with every Hermes process stopped：`hermes sessions recover --source <file> --inspect-only` first。                                     |
| `state.db.corrupt.<timestamp>.bak`, `*.malformed-backup` | copies of file Hermes found damaged before it repaired or quarantined it。                                                                                                      | Do not restore them over `state.db`——they are same damage。Keep for report；safe to delete once back to normal。                                                                                          |
| `state-snapshots/`                                       | quick snapshots `hermes update` 与 `hermes backup` take。                                                                                                                       | Restore with every Hermes process stopped；see [`hermes backup`](../reference/cli-commands.md#hermes-backup)。                                                                                            |

## When the three steps do not work

If every Hermes process stopped，`hermes doctor` no longer lists holder，且 gateway still refuses to write when you start it，file itself may be damaged。Stop everything again 并 inspect without writing：

```bash
hermes sessions recover --source ~/.hermes/state.db --inspect-only
```

`--inspect-only` never modifies file。If it reports store as recoverable，follow command it prints，或 restore newest snapshot from `state-snapshots/`。mechanics behind all this 在 developer guide：[State DB recovery](../developer-guide/state-db-recovery.md) 与 [Session storage](../developer-guide/session-storage.md)。
