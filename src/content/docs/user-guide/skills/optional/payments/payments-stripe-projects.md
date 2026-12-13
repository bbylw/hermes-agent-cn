---
title: "Stripe Projects — 通过 Stripe Projects 预置 SaaS 服务 + 同步凭证"
sidebar_label: "Stripe Projects"
description: "Provision SaaS services + sync creds via Stripe Projects"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Stripe Projects

通过 Stripe Projects 预置 SaaS 服务 + 同步凭证。

## 技能元数据

|          |                                                                             |
| -------- | --------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/payments/stripe-projects` 安装 |
| 路径     | `optional-skills/payments/stripe-projects`                                  |
| 版本     | `0.1.0`                                                                     |
| 作者     | Teknium (teknium1), Hermes Agent                                            |
| 许可证   | MIT                                                                         |
| 平台     | linux, macos                                                                |
| 标签     | `Payments`、`Stripe`、`Projects`、`Provisioning`、`Infrastructure`          |
| 相关技能 | [`stripe-link-cli`](../../optional/payments/payments-stripe-link-cli.md)    |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Stripe Projects 技能

封装 [Stripe Projects](https://projects.dev) CLI 插件，使 Hermes 能预置 SaaS 服务（Neon、Twilio、Vercel 等）、生成并同步凭证到用户的 `.env`，并从一处管理跨提供商的计费。

门控 `[linux, macos]`，等待更广泛的 payments cluster 在 Windows 上成熟。Stripe CLI 本身跨平台；此门控是 cluster 的姿态，不是硬限制。

## 何时使用

触发短语：

- "set up &lt;provider>"、"provision &lt;Neon|Twilio|Vercel|...>"、"create a database"
- "give me a &lt;Postgres|Redis|Twilio number|...> for this project"
- "manage my stack credentials"、"rotate this key"、"upgrade my plan"
- "what providers can I add?"

若用户已有提供商账号，本技能仍可用 `stripe projects link <provider>` 连接它。若用户想用现有提供商资源（如现有数据库或 Vercel 项目），先检查提供商支持；许多提供商当前支持预置新资源但不支持导入现有资源。

## 前置条件

- 安装 Stripe CLI（macOS 用 Homebrew，Linux 用包管理器，或从 https://docs.stripe.com/stripe-cli/install 下载）
- 安装 Stripe Projects 插件
- Stripe 账号。若用户尚无，CLI 可在设置期间引导浏览器登录或创建账号。

## 安装

macOS：

```
brew install stripe/stripe-cli/stripe
stripe plugin install projects
```

Linux：按平台特定安装 https://docs.stripe.com/stripe-cli/install，然后：

```
stripe plugin install projects
```

## 如何运行

所有命令通过 `terminal` 工具在用户项目目录内运行（CLI 把 `.env` 与 `.projects/vault/vault.json` 写入 CWD）。

## 流程

### 1. 初始化项目

```
cd <project-root>
stripe projects init
```

创建 `.projects/vault/vault.json`（加密凭证存储）并准备项目接收提供商。

### 2. 发现可用提供商

```
stripe projects catalog
```

列出 Stripe Projects 支持的每个提供商——数据库、托管、认证、AI、分析、消息等。

### 3. 添加服务

```
stripe projects add <provider>/<service>
```

示例：

- `stripe projects add neon/postgres`
- `stripe projects add twilio/sms`
- `stripe projects add runloop/sandbox`

CLI 在用户的提供商账号中预置服务，生成凭证，同步到 `.env`，并在 vault 中记录资源。用户可能需要确认 tier 选择或定价提示。

### 4. 验证

```
stripe projects list
```

应显示新添加的提供商及其 `.env` 键。

### 5. 管理 / 升级 / 移除

```
stripe projects upgrade <provider>     # tier 变更
stripe projects remove <provider>      # 取消预置
stripe projects rotate <provider>      # 轮换凭证
```

## 陷阱

- **`.env` 写入是真实写入。** CLI 追加到项目根目录的 `.env`。若用户的 `.env` 已 gitignore（正常），键安全落地；若未 ignore，本技能可能是凭证泄露向量。始终先检查 `.gitignore`。
- **按项目状态。** `.projects/vault/vault.json` 是按项目的。在两个不同项目中预置同一服务会创建两个独立资源——和两张账单。
- **计费发生在 Stripe 侧。** `add`/`upgrade` 期间的 tier 提示是真实收费；确认前向用户表面。
- **提供商可用性变化。** catalog 在增长；若用户命名的提供商未列出，先 `stripe projects catalog | grep <name>` 而不是让 `add` 调用失败。
- **vault 中的凭证加密，但 `.env` 是明文。** 标准 `.env` 卫生适用——永远不要提交它。
- **移除服务并不总是销毁底层资源。** 有些提供商留下暂停/休眠资源。对高成本服务（尤其是托管数据库）在 `remove` 后检查提供商自己的 dashboard。

## 验证

```
stripe projects --version && stripe projects list
```

在已初始化项目内退出码 0 表示插件健康。
