---
sidebar_position: 17
title: "会话心跳（现为 /loop）"
description: "/heartbeat 已并入 /loop：/heartbeat every 10m X 现为 /loop 10m X --later --forever。"
---

# 会话心跳（现为 `/loop`）

`/heartbeat`（别名 `/hb`）已并入 [`/loop`](./loops.md)。输入它不会执行任何操作，只返回：

```
`/heartbeat` is now `/loop … --later --forever`.
```

心跳就是一种循环：首次运行会等待一个间隔，且没有运行次数限制：

| 旧写法                                      | 新写法                                             |
| ------------------------------------------- | -------------------------------------------------- |
| `/heartbeat every 10m Check the deployment` | `/loop 10m Check the deployment --later --forever` |
| `/heartbeat` 或 `/heartbeat status`         | `/loop status`                                     |
| `/heartbeat pause` / `/heartbeat resume`    | `/loop pause` / `/loop resume`                     |
| `/heartbeat clear`                          | `/loop stop`（或 `/loop off`）                     |

`/heartbeat` 接受的间隔写法（`90s`、`10min`、`1.5h`、`2hours`、`1d`）在 `/loop` 中同样可用。如果一个固定间隔的 `/loop` tick 赶上还有回复正在运行，它会像心跳一样排队等待，不会打断当前回复。

## 已有的心跳

在此次变更之前保存的心跳会继续以旧日程无限触发。`/loop status` 会把它显示为一个循环：

```
↻ Loop (active, every 10m, no limit, next in 4m): Check the deployment
```

只要会话里没有自己的 `/loop`，`/loop pause`、`/loop resume` 和 `/loop stop` 都可以作用于它。

更多关于 `/loop` 的功能，请参阅[循环任务](./loops.md)；关于在对话之外运行的持久日程，请参阅 [`hermes cron`](./cron)。
