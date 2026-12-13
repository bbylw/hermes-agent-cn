---
title: 后台完成积压
sidebar_label: 完成积压
---

# 后台完成积压

交互式界面会把同一段对话里已经就绪的连续后台进程完成合并成单条通知轮次。这不会增加延迟，也不会承诺把在不同时刻完成的任务合并。失败和成功输出都保留在批次中；其中一项完成保持原始文本。

进程身份在分派前一直可用。显式的 `process_manage` wait/log/kill 消费因此可以在 CLI 完成离开进程注册表、进入输入队列之后，仍然抑制它。完全被消费的批次不会启动新轮次。观看输出和异步委派结果仍作为独立通知，按原始顺序投递，不折叠进完成批次。

## 消费者与归属

- **经典 CLI：** `hermes_cli/cli_process_notifications.py` 负责空闲/轮次后的排空、压缩感知的归属和最终输入解包。
- **TUI 与桌面：** `tui_gateway/session_notifications.py` 在检查归属后，把轮询器的就绪快照分组。每个进程仍发出自己的 UI 状态。繁忙会话重新排队结构化事件，而不是渲染后的批次字符串。
- **轮次后 TUI 安全网：** `tui_gateway/prompt_turn.py` 使用相同的路由与渲染路径。桌面与仪表板聊天客户端共享此后端。
- **消息网关：** `gateway/run_notifications.py` 已使用自己的按路由键分组的短窗口批处理。本次交互式积压变更不替换该机制，也不改变适配器发送。
- **非交互/无头消费者：** 本次变更不会为 API 请求、ACP 客户端或一次性 CLI 创建新的自主通知循环。

共享渲染器是 `agent/completion_notices/rendering.py::ProcessNotificationBatch`。批次及其投递状态都不会持久化到系统提示中。被寻址的事件仍需要可证明的所有者，其他活跃会话不能接管。委派投递继续通过其现有的持久认领/完成账本，按每次委派一次，而不是按每次进程批次一次。

## 本地验证及其限制

`evals/completion_backlog_probe.py REPO OUTPUT.json` 会在临时目录启动真实的本地 shell 子进程，读取它们真实的完成事件，并驱动生产 CLI、TUI 轮询器和轮次后通知路由。一个环回 HTTP 轮次接收器替代了 `chat` / `_run_prompt_submit`；它记录实际分派，但**不**执行模型推理、原生渲染器交互或宿主平台。合成的 watch 与 delegation 封套是标记过的夹具；delegation 认领使用真实的临时 SQLite 账本。积压用例包含非零退出码。

探针检查就绪积压、单个精确载荷、被显式消费的结果、外来归属，以及与完成交错的 watch/delegation。它测量通知边界处的轮次准入，而非模型 token 节省。
