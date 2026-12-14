---
title: "Stripe Link Cli — 通过 Stripe Link 实现的智能体支付：虚拟卡、SPT 与审批"
sidebar_label: "Stripe Link Cli"
description: "通过 Stripe Link 实现的智能体支付——虚拟卡、SPT 与审批"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Stripe Link Cli

通过 Stripe Link 实现的智能体支付——虚拟卡、SPT 与审批。

## 技能元数据

|          |                                                                             |
| -------- | --------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/payments/stripe-link-cli` 安装 |
| 路径     | `optional-skills/payments/stripe-link-cli`                                  |
| 版本     | `0.1.0`                                                                     |
| 作者     | Teknium (teknium1), Hermes Agent                                            |
| 许可证   | MIT                                                                         |
| 平台     | linux, macos                                                                |
| 标签     | `Payments`、`Stripe`、`Link`、`Checkout`、`MPP`                             |
| 相关技能 | [`stripe-projects`](../../optional/payments/payments-stripe-projects.md)    |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Stripe Link CLI 技能

封装了 [@stripe/link-cli](https://github.com/stripe/link-cli)，使 Hermes 能够使用一次性虚拟卡或共享支付令牌（Shared Payment Tokens，简称 SPT）代表用户完成购买。每笔支出都必须经过 Link 移动应用或网页应用中的应用内审批——Hermes 无法自行批准。

目前仅限美国地区使用（Link 账户要求）。上游 CLI 不支持 Windows——此技能仅限在 `[linux, macos]` 平台上使用。

## 适用场景

触发短语：

- "buy X"（购买 X）、"pay for X"（为 X 付款）、"make a purchase"（购买商品）、"complete checkout"（完成结账）
- "get me a card"（给我一张卡）、"I need a payment method"（我需要一种支付方式）
- "log in to Link"（登录 Link）、"connect my Link wallet"（连接我的 Link 钱包）
- 来自商户 API 的 HTTP 402 响应，且包含 `www-authenticate: ... method="stripe"`

如果用户希望进行付费 API 调用（返回 HTTP 402，无结账表单），则不应使用 `card` 路径——请通过同一技能改用 SPT，或安装 `pay` 插件（`hermes plugins install pay`）以进行 x402/MPP 支付。

## 前置条件

- `PATH` 中可用的 Node.js 20+（可通过 `node --version` 验证）
- 位于美国地区（Link 账户要求）

在 Hermes 尝试支付之前，无需预先配置 Link 账户、支付方式和支出审批应用——CLI 会在首次运行时引导用户完成以下设置：

- https://app.link.com 上的 Link 账户 —— 在首次执行 `link-cli` 认证时创建或关联
- 至少一种支付方式 —— 在首次运行时于 https://app.link.com/wallet 添加
- Link 移动应用或网页应用 —— 在首次发起支出请求时打开以进行审批

无需配置环境变量——认证状态由 CLI 保存在其自身的本地配置目录中。

## 安装

全局安装一次即可：

```
npm install -g @stripe/link-cli
```

也可以通过 `npx @stripe/link-cli` 临时调用。下方的技能流程默认使用已安装的 `link-cli` 命令形式。

## 运行方式

所有命令均通过 `terminal` 工具运行。CLI 会自动检测非 TTY 调用方，并默认输出紧凑的 `toon` 格式——这很适合模型读取。如果某个步骤需要解析结构化字段，请传入 `--format json`。

查看可用命令：`link-cli --llms-full`。在调用命令前获取其 schema：`link-cli <command> --schema`。

## 操作流程

### 1. 检查或建立认证

```
link-cli auth status
```

如果尚未认证，请使用清晰的客户端名称登录（该标签会显示在用户的 Link 应用中）：

```
link-cli auth login --client-name "Hermes" --interval 5 --timeout 300
```

`--interval`/`--timeout` 参数形式会以内联方式轮询，因此智能体无需手动处理 `_next` 步骤。请将验证 URL 和短语打印给用户，并等待 CLI 返回结果。

**在 `auth status` 确认已登录之前，切勿继续执行后续步骤。**

### 2. 创建支出请求前评估商户

确定凭证类型：

| 商户界面                                                      | `--credential-type`    |
| ------------------------------------------------------------- | ---------------------- |
| 标准网页结账表单 / Stripe Elements                            | `card`（默认）         |
| 在 `www-authenticate` 中返回带 `method="stripe"` 的 HTTP 402   | `shared_payment_token` |
| 返回不带 `method="stripe"` 的 HTTP 402                        | 不支持 —— 停止操作     |

对于 402 响应，切勿手动解码 challenge。请直接传入原始请求头：

```
link-cli mpp decode --challenge '<full WWW-Authenticate header>'
```

该命令会验证 challenge，并提取网络 ID 及解码后的请求体。

### 3. 列出支付方式与收货地址

```
link-cli payment-methods list
link-cli shipping-address list
```

除非用户另有指定，否则使用第一项。`payment-methods list` 返回的 `id` 将作为下一步中的 `--payment-method-id`。

### 4. 创建支出请求

在发出命令前，请先与用户确认最终总金额。金额单位为美分（cents）。

```
link-cli spend-request create \
  --payment-method-id <pm_id> \
  --merchant-name "<name>" \
  --merchant-url "<url>" \
  --context "<one sentence: what is being purchased and why>" \
  --amount <cents> \
  --line-item "name:<item>,unit_amount:<cents>,quantity:1" \
  --total "type:total,display_text:Total,amount:<cents>" \
  --request-approval
```

对于 MPP 商户，请添加 `--credential-type shared_payment_token`。

`--request-approval` 会向用户的 Link 应用发送通知并持续轮询，直到用户批准或拒绝。若被拒绝或超时，CLI 将以非零状态码退出。

### 5. 安全获取凭证

**切勿将卡号等详细信息打印到标准输出（stdout）。** 请务必使用 `--output-file`，以确保主账号（PAN）绝不会进入智能体的对话记录或日志中：

```
link-cli spend-request retrieve <lsrq_id> \
  --include card \
  --output-file ~/.hermes/cache/scratch/link-card.json \
  --format json
```

写入的文件权限为 `0600`；stdout 仅显示脱敏字段（brand、last4、expiry）以及 `card_output_file` 路径。

### 6. 使用凭证

- 对于网页结账：将文件路径交给用户，或传递给直接从磁盘读取并填写表单的浏览器驱动工具。绝不能使用 `read_file` 或 `cat` 将卡信息文件读入智能体的推理上下文中。
- 对于 MPP 商户：

  ```
  link-cli mpp pay <merchant-url> \
    --spend-request-id <lsrq_id> \
    --method POST \
    --data '<json body>'
  ```

### 7. 清理临时文件

购买完成后立即删除卡信息文件：

```
rm -f ~/.hermes/cache/scratch/link-card.json
```

## 可选：改为作为 MCP 服务器运行

`@stripe/link-cli --mcp` 可通过 stdio 将相同命令暴露为 MCP 工具。要将其注册到 Hermes 原生 MCP 中，请运行：

```
hermes mcp add stripe-link --command "npx" --args "@stripe/link-cli --mcp"
```

随后 `hermes mcp list` 应会显示 `stripe-link`。同样的审批规则依然适用——MCP 不会绕过 Link 应用的审批步骤。

## 注意事项与常见陷阱

- **仅限美国地区。** 在美国以外地区，`auth login` 会失败。请直接告知用户，不要反复重试。
- **卡片 PAN 绝不能进入智能体上下文。** 每次都必须使用 `--output-file`。如果已经未使用该参数获取了卡片，仅立即执行 `link-cli auth logout` 并不足够——虽然该卡片为一次性使用，但仍应注重凭证轮换与安全规范。
- **`--request-approval` 会阻塞等待用户操作。** 如果用户未及时响应（例如正在休息），CLI 将会超时。请提前向用户说明预期情况。
- **多步骤 `_next` 命令。** 部分命令会返回 `_next.command`，必须继续执行该命令才能推进流程。若有疑问，请优先使用内联轮询参数（`--interval`/`--timeout`）。
- **在非 TTY 模式下输出格式默认为 `toon`。** 这对于文本理解没有问题，但如果下游步骤需要解析特定字段，请传入 `--format json`。
- **不要默认使用 `card`。** 第 2 节中的商户评估步骤之所以必要，是因为选错凭证类型会导致购买静默失败，或者泄露超出必要范围的数据。

## 验证

```
link-cli --version && link-cli auth status
```

退出码为 0 表示已安装且已登录。
