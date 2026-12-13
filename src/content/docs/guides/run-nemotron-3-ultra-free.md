---
sidebar_position: 0
title: "Run Nemotron 3 Ultra free in Hermes Agent"
description: "Try NVIDIA Nemotron 3 Ultra on Nous Portal — free June 4–18 — with day 0 support in Hermes Agent"
---

# 在 Hermes Agent 中免费运行 Nemotron 3 Ultra

Nous Research 已被纳入 **Nemotron Coalition**，与 **NVIDIA** 等领先 AI 实验室共同推进开放前沿基础模型。为此，我们与 **Nebius** 合作，在 [Nous Portal](https://portal.nousresearch.com) 上提供 **Nemotron 3 Ultra** 两周免费（**6 月 4 日 – 6 月 18 日**）。按下面说明今天就在 Hermes Agent 中试用该模型。

:::info[限时优惠]
`nvidia/nemotron-3-ultra:free` tier 从 **6 月 4 日到 6 月 18 日** 可用。`:free` tag 是把它留在无成本计划上的关键——选那个确切变体。
:::

选适合你的安装方式。**桌面应用**最简单——无需终端。若你生活在终端里，**命令行**安装就在它下面。

## 选项 A —— 桌面应用（推荐）

最简单的路径：一键安装器与引导式点选设置。无需终端。

### 1. 下载并安装

[下载 Hermes Desktop 安装器](https://hermesagent.com/)（macOS 或 Windows），然后打开。首次启动时它完成自身设置（通常不到一分钟）。

### 2. 连接 Nous Portal

应用打开后，你会看到 "Let's get you set up" 屏幕。点击 **Nous Portal**（标记 **Recommended**）。浏览器打开——创建 [Nous Portal](https://portal.nousresearch.com) 账号（或登录），选择 **Free** 计划，并授权 Hermes。应用自动连接。

### 3. 选择免费的 Nemotron 3 Ultra 模型

连接后，应用显示 **Default model** 卡片。点击 **Change**，搜索 **nemotron 3 ultra**，选择标记为 **Free tier** 的变体：

```
nvidia/nemotron-3-ultra:free
```

`:free` tag 是把它留在无成本 tier 上的关键——选那个变体。

### 4. 开始聊天

点击 **Start chatting**。就这样——你在与 Nemotron 3 Ultra 免费对话。

## 选项 B —— 命令行

更喜欢终端？

### 1. 安装 Hermes Agent

在 macOS/Linux/WSL2/Android 上运行：

```bash
curl -fsSL https://hermesagent.com/install.sh | bash
```

在 Windows 上运行：

```powershell
iex (irm https://hermesagent.com/install.ps1)
```

想先审阅？下载 [`install.sh`](https://hermesagent.com/install.sh)，检查它，然后运行。

完成后重新加载 shell：

```bash
source ~/.bashrc   # 或 source ~/.zshrc
```

### 2. 运行 setup

```bash
hermes setup
```

在 **How do you want to power Hermes?**，选择 **Sign in to Nous Portal**。Hermes 打开浏览器 tab 并等待你完成下一步。

### 3. 创建 Nous Portal 账号

在浏览器中，创建 [Nous Portal](https://portal.nousresearch.com) 账号（或登录）并选择 **Free** 计划。

### 4. 连接你的账号

当提示把账号连接到 Hermes Agent，点击 **Connect**。连接后你会看到确认。

### 5. 选择免费的 Nemotron 3 Ultra 模型

返回终端。从模型列表选择：

```
nvidia/nemotron-3-ultra:free
```

`:free` tag 是把它留在无成本 tier 上的关键，因此确保你选那个变体。

### 6. 开始聊天

setup 以简短的后续步骤列表结束。然后运行：

```bash
hermes
```

就这样——你在与 Nemotron 3 Ultra 免费对话。

## 稍后切换到它

已用其他模型设置？

- **桌面应用：** 打开模型选择器，搜索 **nemotron 3 ultra**，选择 **Free tier** 变体。
- **CLI / TUI：** 随时在会话内用 `/model nvidia/nemotron-3-ultra:free` 切换，或运行 `/model` 打开选择器并从列表选择。

## 故障排查

- **列表里看不到模型？** 确保你完成了 Nous Portal 连接且在 **Free** 计划上。CLI 中，`hermes portal info` 确认你已登录并路由经过 Nous。
- **选错了变体？** 重新选择 `nvidia/nemotron-3-ultra:free`——`:free` 后缀是留在无成本 tier 上所必需的。
- **浏览器没打开 / 你在远程主机上（CLI）？** 见 [OAuth over SSH / Remote Hosts](./oauth-over-ssh.md) 的端口转发 workaround。

## 参见

- **[Desktop App](../user-guide/desktop.md)** —— 原生一键应用（macOS、Windows、Linux）
- **[Run Hermes Agent with Nous Portal](./run-hermes-with-nous-portal.md)** —— 完整 Portal walkthrough：模型、Tool Gateway 与验证
- **[Nous Portal integration](../integrations/nous-portal.md)** —— 订阅里有什么
- **[Quickstart](../getting-started/quickstart.mdx)** —— 5 分钟内安装到聊天
