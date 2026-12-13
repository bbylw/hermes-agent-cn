---
sidebar_position: 17
title: "Recurring Loops"
description: "在 session 内按周期重跑 prompt —— Hermes 对 Claude Code /loop 的版本。"
---

# Recurring Loops (`/loop`)

`/loop` 在你的当前 session 内按 recurring cadence 重跑 prompt（或 slash command）。每次 wakeup 是真实 agent turn：Hermes fresh 读取当前 state —— 最新 CI result、最新 queue depth、文件 as it is now —— 做 work，report back，然后 quiet 直到 next tick。

这是 Hermes 对 **Claude Code's `/loop`** 的 take。哪里 [`/goal`](./goals.md) 是 judge-driven —— "keep working until this objective is achieved" —— `/loop` 是 timer-driven："do this again every N minutes (or whenever it makes sense) until something says stop."

## When to use it

- **Polling external state.** "Watch the deploy / the CI run / the queue and tell me when it changes." canonical use case。
- **Iterate-until-green.** "Run the tests, fix what fails, repeat until they pass."
- **Monitoring during a work session.** 在 same conversation 做别的事时 keep eye on error rates 或 long job's progress。
- **Periodic housekeeping.** 长 session 期间每 N minutes 重跑 lint pass 或 status summary。

当 work 应 **unattended** 运行 —— overnight、real schedule、survive restarts of your terminal —— 用 [cron job](./cron.md) instead。`/loop` live inside session；cron live outside all of them。当 task 是 single objective with definition of done，[`/goal`](./goals.md) 通常 better fit。

## Quick start

```
/loop 5m check the deploy status and tell me if it's live yet
```

你会 see：

1. **Loop accepted** — `↻ Loop set (every 5m): check the deploy status…`
2. **First wakeup fires right away** — 在 next idle poll（gateway：next 5s watcher scan，the cadence heartbeats polled at），Hermes 注入 wakeup 并 run normal turn against current state。
3. **Repeat** — 每 5 分钟 after that，until stop condition fires 或你 stop it。

加 `--later` 跳过 immediate first run：`/loop 5m check the deploy --later` first fires five minutes from now（self-paced loop waits its starting delay）。

loop 站立期间，每个 surface 用 live countdown to next wakeup 保持 visible：

| Surface     | Where                                                                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Classic CLI | live-work dock above prompt 的 row：`↻ loop · every 5m · 2 runs · next in 4m · <prompt>`（minute steps，last minute seconds；wakeup 期间 `running now`；paused 时 pause reason）。Ctrl+R collapse 缩到 `↻ loop next in 4m`。 |
| TUI         | same row under goal bar。                                                                                                                                                                                                    |
| Desktop     | composer 上的 loop card：`Loop active · 2 runs · next 00:04:12`，每秒 count。                                                                                                                                                |

loop slash command 一样容易：

```
/loop 10m /recap
```

## The two cadence modes

**Fixed interval — you set the clock.** 给 interval（`30s`、`5m`、`2h`、`1h30m`，或 single-unit spellings `90sec`、`10min`、`1.5h`、`2hours`、`1d`；front optional `every` 读 same）and loop fires on that schedule。用它当 thing you're watching changes on its own timeline：

```
/loop 2m poll the build at ci.example.com/job/42 and ping me the moment it finishes
```

**Self-paced — Hermes sets the clock.** 省略 interval，loop paces itself：它从 floor（默认 1 分钟）开始，而 agent's replies stop changing 时 backs off exponentially —— 2m、4m、8m，up to ceiling（默认 15 分钟）。reply 与 last one 不同时，cadence snaps back to floor。change detection 是 local digest comparison（timestamps ignored），因此 idle waits cost nothing extra：

```
/loop keep an eye on the migration and summarize progress
```

rule of thumb：**fixed interval when external clock drives work；self-paced when work drives rhythm。**

## Stop conditions

loop 在任何 firing 时结束：

| Condition                | How                                                                                                                                                                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agent decides done       | wakeup prompt 教 agent 当 task finished or moot 时以 `LOOP_COMPLETE` on its own line 结束 reply。                                                                                                                                                                       |
| run cap                  | `--times N` — stop after N wakeups。                                                                                                                                                                                                                                    |
| evidence-based condition | `--until <condition>` — 每 wakeup 后，same auxiliary judge powers `/goal` checks reply against your condition。若 judge rules condition unachievable，loop **pauses** with reason instead of re-firing until tick budget（fail-open：broken judge never wedges loop）。 |
| 你                       | `/loop stop`（或 `/loop pause` to keep it around）。                                                                                                                                                                                                                    |
| backstop budget          | `loops.max_ticks`（默认 100）pauses loop，so unattended session can't burn tokens forever。`0` = unlimited；`--forever` lifts it for one loop。                                                                                                                         |

Examples：

```
/loop 2m poll CI --times 30
/loop 5m watch the queue --until queue depth reaches zero
/loop 30m check the inbox and flag anything urgent --forever
```

`--forever` drops backstop budget for that loop：它 runs until agent says `LOOP_COMPLETE`，`--until` condition met，或你 stop。`--times N` 仍 caps `--forever` loop 若你 give both。

## Commands

| Command                                                                        | What it does                                                                                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `/loop [interval] <prompt> [--times N] [--forever] [--later] [--until <cond>]` | Start（or replace）loop for this session。first wakeup fires immediately（with `--later`，after one interval）；later ones follow cadence。 |
| `/loop` or `/loop status`                                                      | Show cadence、ticks fired、time to next wakeup。                                                                                            |
| `/loop pause`                                                                  | Stop firing without losing loop。                                                                                                           |
| `/loop resume`                                                                 | Pick it back up。                                                                                                                           |
| `/loop stop`（或 `/loop off`）                                                 | End loop。                                                                                                                                  |

Works on CLI、TUI（`hermes --tui`）、web dashboard chat、desktop app 和 every gateway platform（Telegram、Discord、Slack、WhatsApp、…）。On messaging platforms gateway fires wakeups even between your messages — loop belongs to chat's session，its results arrive as ordinary replies — also when that session open in TUI / Desktop app，which leaves routed wakeup to gateway。

In desktop app and dashboard chat，backend keeps firing active loop after you close window or app disconnects：session with active `/loop`（or saved heartbeat）is exempt from disconnected-session reaper，因此 wakeups and results are waiting when you reopen。exemption ends when loop stops、pauses，或 reaches tick budget，session then collected normally。backend process itself must keep running：if it exits with app，nothing fires until back。For unattended loops，run session on long-lived backend（remote `hermes serve`，or dashboard）。

loop set from classic CLI is fired by that CLI while it stays open。If CLI goes away without ending session（reboot、killed terminal）and conversation stays open elsewhere，such as desktop app，gateway picks loop up and keeps firing it there。Quitting CLI normally ends session，its loop stays stopped。

## Mixing with `/goal`

Both features inject synthetic turns at idle boundaries，因此 follow one rule：**an active goal owns the session.** While `/goal` actively driving（judge saying "continue"），loop wakeups defer。loop resume 使用 idle time as soon as goal finishes、pauses，或 parks itself on wait barrier（`/goal wait`，或 judge's automatic WAIT verdict）。parked goal plus `/loop` 是 natural combo：goal waits on big async thing while loop keeps heartbeat on something else。

real user message always wins over both — wakeup never interrupts running reply。

**When wakeup comes due mid-reply.** fixed-interval loop whose tick comes due while reply running waits its turn behind that reply：in messaging gateway it is queued in chat's durable admission queue，in order with anything else waiting there，and runs as soon as running reply finishes，instead of waiting for chat to go fully idle。self-paced loop keeps idle-only behaviour：it fires at next idle poll。

## Behavior details

- **A wakeup is a normal user-role turn.** No system-prompt mutation，no toolset swap — prompt caching stays intact。In messaging gateway a wakeup is not a reply to message that set loop，因此 output posted to chat/topic without quoting that message。
- **Survives `/resume` and compression.** Loop state persists per session and migrates across context-compression boundaries，same as `/goal`。
- **One loop per session.** Setting new `/loop` replaces old one。Run several loops by running several sessions（or use cron for fleet of schedules）。
- **Interrupting a wakeup turn (Ctrl+C) pauses the loop** — recoverable with `/loop resume`，so cancel actually means cancel。
- **Token cost scales with cadence.** Every tick is full agent turn。Match interval to how often state actually changes；prefer self-pacing for idle waits。

## Heartbeats are loops now

`/heartbeat`（alias `/hb`）and `/proactive` retired into `/loop`。Typing one runs nothing and answers with new form。

| Old                                      | New                                    |
| ---------------------------------------- | -------------------------------------- |
| `/heartbeat every 10m <prompt>`          | `/loop 10m <prompt> --later --forever` |
| `/heartbeat status` / `pause` / `resume` | `/loop status` / `pause` / `resume`    |
| `/heartbeat clear`                       | `/loop stop`（or `/loop off`）         |
| `/proactive …`                           | `/loop …`                              |

`--later --forever` reproduces heartbeat exactly：first run waits one interval，no run limit，each run delivered as quietly as heartbeat was（no typing indicator、tool progress or status notices，only reply）。Other loops keep showing progress。

Heartbeats saved before change keep firing，uncapped，on old schedule。`/loop status` lists one as `↻ Loop (active, every 10m, no limit, next in …): <prompt>`，and `/loop pause`、`/loop resume`、`/loop stop` act on it while session has no `/loop` of its own。new `/loop` does not replace saved heartbeat — both run，and `/loop status` lists both。While both exist，controls act on `/loop`；once stopped，`/loop stop` ends heartbeat。

## Configuration

```yaml
# ~/.hermes/config.yaml
loops:
  min_interval_seconds: 30 # floor for fixed intervals
  max_ticks: 100 # backstop budget (0 = unlimited)
  self_paced_floor_seconds: 60 # self-paced starting cadence
  self_paced_ceiling_seconds: 900 # self-paced max backoff
```

`--until` judge routes through `goal_judge` auxiliary task，因此 `auxiliary.goal_judge.*` routing overrides（provider、model）apply to loop conditions too。

## `/loop` vs `/goal` vs cron

|               | `/loop`                               | `/goal`                           | cron                               |
| ------------- | ------------------------------------- | --------------------------------- | ---------------------------------- |
| **Trigger**   | Timer（or self-paced）                | Judge verdict after each turn     | Schedule, outside any session      |
| **Lives in**  | Your current session                  | Your current session              | Its own session per run            |
| **Ends when** | Stop condition / caps / you           | Goal achieved / budget / you      | You remove the job                 |
| **Best for**  | Polling, monitoring, periodic re-runs | One objective, iterate until done | Unattended, long-horizon schedules |
