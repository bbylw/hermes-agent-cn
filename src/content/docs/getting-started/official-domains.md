---
title: 官方域名与钓鱼安全
description: 如何验证你使用的是真正的 Hermes Agent 资源，以及如何识别冒充诈骗。
---

# 官方域名与钓鱼安全

Hermes Agent 的流行吸引了冒充活动：假冒 "Hermes" 网站、大量 @ 提及贡献者的 GitHub 账号配合短链接，以及提供"积分"的冷邮件冒充类似产品。本页列出官方来源，以便你可以核查任何声称是 Hermes Agent 的东西。

## 官方来源

Nous Research 运营 `hermesagent.com`，加上 `nousresearch.com` 及其子域名。Hermes Agent 使用的有：

| 地址                                                                    | 是什么                                                                                                                                 |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [hermesagent.com](https://hermesagent.com/)                             | Hermes 网站：文档、Desktop 下载与 `install.sh` / `install.ps1` 安装器。文档于 2026 年 12 月从 `hermes-agent.nousresearch.com` 迁到这里 |
| [hermes-agent.nousresearch.com](https://hermes-agent.nousresearch.com/) | 旧地址。其网站、文档与 Desktop 页面现在重定向到 `hermesagent.com`，仍提供 `install.sh` / `install.ps1` 安装器                          |
| `hermes-assets.nousresearch.com`                                        | 发布工件：Desktop 包与更新、Termux APT 仓库、安装器镜像                                                                                |
| [portal.nousresearch.com](https://portal.nousresearch.com/)             | Nous Portal：账号登录、订阅、计费                                                                                                      |
| `inference-api.nousresearch.com`                                        | Nous 推理 API，使用 Nous 提供商时 Hermes 调用（无网页）                                                                                |
| [nousresearch.com](https://nousresearch.com/)                           | Nous Research 网站                                                                                                                     |

`nousresearch.com` 之外：

- **GitHub：** [NousResearch 组织](https://github.com/NousResearch) 及其 [hermes-agent 仓库](https://github.com/NousResearch/hermes-agent)（源代码、发布、Nix flake）。该仓库的原始文件从 `raw.githubusercontent.com/NousResearch/hermes-agent/...` 提供；那是同一仓库，不是独立来源。任何其他账号或仓库都不是我们的。
- **Docker Hub：** 由仓库发布工作流发布的 [`nousresearch/hermes-agent`](https://hub.docker.com/r/nousresearch/hermes-agent) 镜像；包含 `-pr<N>-` 的 tag 是 PR 预览，不是发布（见 [Docker](../user-guide/docker.md)）。只有 `nousresearch` 命名空间是官方的；其他名称或 registry 下的镜像不是。
- **X (Twitter)：** [@NousResearch](https://x.com/NousResearch)
- **Discord：** [discord.gg/NousResearch](https://discord.gg/NousResearch)

## 从官方来源安装

脚本安装器从 `hermesagent.com` 提供：

```bash
# Linux / macOS / WSL2
curl -fsSL https://hermesagent.com/install.sh | bash
```

```powershell
# Windows (native)
iex (irm https://hermesagent.com/install.ps1)
```

其他支持的路线也留在官方来源：Desktop 包从 [Hermes 网站](https://hermesagent.com/) 下载，Termux 使用 `hermes-assets.nousresearch.com` 上签名的 APT 仓库（见 [Termux guide](./termux.md)，而非上面的脚本），Nix 从 GitHub 仓库构建（见 [Nix & NixOS](./nix-setup.md)），Docker 从 Docker Hub 拉取 `nousresearch/hermes-agent`。一些指南直接从仓库 `raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.ps1` 获取 `install.ps1`；那是同一脚本。

若安装器、下载、镜像或"portal"托管在本页列出的来源之外的任何地方，视为不可信。

## 不是官方的

- **任何不是 `hermesagent.com`、`nousresearch.com` 或 `nousresearch.com` 子域名的域名**（上面列出的账号除外），即使包含 "hermes" 或 "hermes-agent"（`.icu`、`.org`、`.ai` 等变体），复制品牌，或说它"指向官方文档"。只有确切主机 `hermesagent.com` 是官方的；它的变体，如加连字符或不同后缀，都不是。读整个主机名：`hermes-agent.nousresearch.com.example.net` 不是 Nous Research 子域名，`hermesagent.com.example.net` 也不是我们的。
- **加密货币代币。** **没有 Hermes Agent 或 Nous Research 代币。** 任何推广代币的账号或网站都是诈骗。
- **大量 @ 提及用户的 GitHub 账号** 在讨论或 issue 中发布"社区通知"帖子并带 URL 短链接（`goo.su`、`bit.ly` 等）。真正的项目公告从不以带短链接的大量 @ 提及形式到达。
- **非请求邮件** 提供积分、托管 "multiplayer Hermes" 产品或挂靠项目的合作提议。

## 若收到可疑消息

1. **不要点击** 短链接或站外链接；不要输入凭证或连接钱包。
2. **举报账号** 给 GitHub（profile 上的 `Report abuse`）或相关平台。
3. **检查主机名** 对照上面的规则：若不是 `hermesagent.com`、`nousresearch.com` 或其子域名，且不是这里列出的账号，就不是我们的。
4. 可选地在 [Nous Research Discord](https://discord.gg/NousResearch) 或 issue 中标记，让其他人看到，但注意冒充活动是外部滥用：由平台举报处理，不是代码变更。

Hermes Agent 是 MIT 许可、可自由自托管的。没有人会向你收取开源 agent 本身的费用，声称"你的账号有积分等待"，或 DM 你替代下载链接。
