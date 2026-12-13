---
sidebar_position: 19
title: "Raft"
description: "通过 wake-channel bridge 将 Hermes Agent 连接到 Raft 作为外部智能体"
---

# Raft 设置

Hermes 通过本地 wake-channel bridge 连接到 [Raft](https://raft.build) 作为外部智能体。适配器启动一个环回 HTTP 端点，接收来自 bridge 的无内容 wake 提示，然后把它们注入 Hermes 网关会话流水线。智能体通过 Raft CLI 读取和发送消息——适配器从不接触消息正文或投递游标。

:::info[职责分工]
- **Bridge** 负责：wake 提示消费、去重、退避、重连、至少一次投递和证明日志。
- **Hermes 适配器** 负责：localhost wake 端点，以及把简短通知注入智能体上下文。
- **智能体** 负责：拉取消息（`raft message check`）、回复（`raft message send`），以及通过 CLI 进行所有其他 Raft 交互。

适配器不持有 Raft 凭证——只持有 bridge 与端点之间 localhost 认证的每会话共享令牌。
:::

---

## 前置条件

- 一个可创建外部智能体的 **Raft workspace**
- 已安装并登录到该外部智能体 profile 的 **Raft CLI**
- **aiohttp** —— Python 包（包含在 Hermes 的 `[all]` extras 中）

在 Raft 中打开 Agents 菜单，创建外部智能体，并按设置卡片安装 Raft CLI 并登录智能体 profile。创建智能体后，Raft 会显示 Hermes 设置指南，其中包含启动网关所需的环境变量和配置。

---

## 设置

添加到 `~/.hermes/.env`：

```bash
RAFT_PROFILE=your-agent-profile
```

就这样——设置 `RAFT_PROFILE` 后适配器自动启用。它会生成每会话的 bridge 令牌，选择一个临时端口，并在网关启动时自动启动 bridge 子进程。

---

## 工作原理

```
Raft Server → Bridge (wake-hints SSE) → POST /wake → Hermes Adapter → Agent context
Agent → raft message check → Raft Server (message bodies)
Agent → raft message send → Raft Server (replies)
```

1. Raft 服务器通过 SSE 向 bridge 进程发送 wake 提示。
2. Bridge 把每条提示作为 `POST /wake` 转发到适配器的环回端点。
3. 适配器验证 bridge 令牌，确认载荷无内容，然后把 wake 通知注入 Hermes 会话。
4. 智能体看到 wake 通知，使用 Raft CLI 读取消息并回复。

Wake 载荷按**契约无内容**——携带元数据（事件 ID、消息 ID、时间戳），但绝不包含消息正文、频道名称或发送者身份。适配器拒绝任何包含内容型字段（`text`、`body`、`content`、`messages` 等）的载荷。

---

## Bridge

适配器自动把 `raft agent bridge` 作为子进程启动，并传入端点 URL 和令牌。Bridge 获得 Hermes 清洗过的子进程环境，加上 `RAFT_PROFILE` 和该令牌，绝不获得 Hermes 的网关令牌或提供商 API 密钥。Bridge 使用配置的 profile 连接 Raft 服务器并开始转发 wake 提示。网关关闭时它被终止。

---

## 环境变量

| 变量           | 描述                                             | 默认值     |
| -------------- | ------------------------------------------------ | ---------- |
| `RAFT_PROFILE` | Raft 智能体 profile slug —— 设置后自动启用适配器 | _（必填）_ |
