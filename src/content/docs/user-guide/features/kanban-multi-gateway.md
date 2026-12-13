---
title: "Kanban 多网关部署"
description: "在多台每智能体网关上运行同一块 kanban 看板：单一调度器，按智能体归属投递"
---

# 多网关部署

Hermes 支持多个网关进程并发运行——每个智能体一个（default、writer、admin、coder、researcher）。每个网关都打开自己的平台 API 连接，并为其智能体的订阅者投递消息。

任务订阅也覆盖审查反馈。`changes_requested` 审查事件会作为可执行的 review-BLOCK 通知投递。使用 `notify+wake` 的订阅还会唤醒最初发起的聊天/线程/会话，让控制者检查现有卡片和当前运行；`notify` 仅被动通知，`wake` 仅唤醒。审查反馈绝不会创建、解除阻塞、重新排队或以其他方式修改任务。

## 单一调度器模式

只有一台网关拥有 kanban 调度器。拥有调度器的网关保留 `kanban.dispatch_in_gateway: true`（默认值）；其他所有网关都设为 `false`。

**为什么重要：** 调度是单所有者模式，避免多台网关争抢生成同一份工作。投递则按智能体归属：每台网关只轮询其托管智能体所订阅的任务。原子性事件认领可防止监听进程间重复投递。

## 配置

在拥有调度权的网关（通常是 `default` 智能体）上，无需任何改动。在其他智能体的网关上，向 `~/.hermes/config.yaml` 添加：

```yaml
kanban:
  dispatch_in_gateway: false
```

或设置环境变量：`HERMES_KANBAN_DISPATCH_IN_GATEWAY=false`

## 每台网关的职责

| 网关角色 | dispatch_in_gateway | 打开已订阅的看板数据库？ | 调度器 | 通知器 |
|---|---|---|---|---|
| default（已确认的调度锁所有者） | true（默认） | 是 | 是 | 归属智能体 + 未打标的旧订阅 |
| writer、admin、coder 等 | false | 当该智能体有订阅时打开 | 否 | 该网关归属的智能体 |

非调度网关仍会为其自己的平台适配器（Telegram、Discord 等）投递消息。它们不调度任务，也会跳过其智能体没有任何订阅的看板。
