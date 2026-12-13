---
title: "Stripe Link Cli — 通过 Stripe Link 的 agent 支付——cards、SPT、approvals"
sidebar_label: "Stripe Link Cli"
description: "Agent payments via Stripe Link — cards, SPT, approvals"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Stripe Link Cli

通过 Stripe Link 的 agent 支付——cards、SPT、approvals。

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

# Stripe Link CLI Skill

Wraps [@stripe/link-cli](https://github.com/stripe/link-cli) so Hermes can complete purchases on user's behalf using one-time-use virtual cards 或 Shared Payment Tokens (SPT)。Every spend gated by in-app approval in Link mobile/web app——Hermes cannot self-approve。

当前 US-only（Link account requirement）。Windows 不 supported by upstream CLI——此 skill gated `[linux, macos]`。

## When to Use

Trigger phrases：

- "buy X", "pay for X", "make a purchase", "complete checkout"
- "get me a card", "I need a payment method"
- "log in to Link", "connect my Link wallet"
- HTTP 402 response from merchant API with `www-authenticate: ... method="stripe"`

如果 user 想 paid API call（HTTP 402，no checkout form），`card` path wrong——用 SPT via this same skill，或 install `pay` plugin（`hermes plugins install pay`）for x402/MPP payments。

## Prerequisites

- Node.js 20+ available on `PATH` (`node --version`)
- US-based（Link account requirement）

Link account、payment method 与 spend-approval app 不 need set up before Hermes attempts to pay——CLI walks user through them on first run：

- Link account at https://app.link.com — created/linked during first `link-cli` auth
- At least one payment method — added during first run at https://app.link.com/wallet
- Link mobile/web app — opened to approve first spend request when it's made

No env vars required——auth state stored locally by CLI under its own config directory。

## Install

Install once，globally：

```
npm install -g @stripe/link-cli
```

Or invoke ad-hoc via `npx @stripe/link-cli`。skill below uses installed `link-cli` form。

## How to Run

All commands run through `terminal` tool。CLI auto-detects non-TTY callers 并 emits compact `toon` output by default——fine for model。Pass `--format json` if step needs structured fields。

Discover commands：`link-cli --llms-full`。Get command's schema before invoking：`link-cli <command> --schema`。

## Procedure

### 1. Check / establish auth

```
link-cli auth status
```

If not authenticated，log in with clear client name（this label shows in user's Link app）：

```
link-cli auth login --client-name "Hermes" --interval 5 --timeout 300
```

`--interval`/`--timeout` form polls inline so agent doesn't need manage `_next` step。Print verification URL + phrase to user 并 wait for CLI to return。

**Do not proceed past this step until `auth status` confirms login。**

### 2. Evaluate the merchant before creating a spend request

Decide credential type：

| Merchant surface                                              | `--credential-type`    |
| ------------------------------------------------------------- | ---------------------- |
| Standard web checkout form / Stripe Elements                  | `card` (default)       |
| Returns HTTP 402 with `method="stripe"` in `www-authenticate` | `shared_payment_token` |
| Returns HTTP 402 without `method="stripe"`                    | unsupported — stop     |

For 402 responses，do NOT decode challenge manually。Pass raw header：

```
link-cli mpp decode --challenge '<full WWW-Authenticate header>'
```

This validates challenge 并 extracts network ID + decoded request body。

### 3. List payment methods + shipping

```
link-cli payment-methods list
link-cli shipping-address list
```

Use first entry unless user specifies otherwise。`payment-methods list` 的 `id` is `--payment-method-id` in next step。

### 4. Create the spend request

Confirm final total with user before issuing command。Amounts in cents。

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

For MPP merchants add `--credential-type shared_payment_token`。

`--request-approval` pings user's Link app 并 polls until they approve or deny。CLI exits non-zero on deny / timeout。

### 5. Retrieve the credential — SECURELY

**Do not print card details to stdout。** Use `--output-file` so PAN never enters agent's transcript 或 logs：

```
link-cli spend-request retrieve <lsrq_id> \
  --include card \
  --output-file ~/.hermes/cache/scratch/link-card.json \
  --format json
```

File written with `0600` perms；stdout shows only redacted fields（brand、last4、expiry）plus `card_output_file` path。

### 6. Use the credential

- For web checkout：hand file path to user，OR pass it to browser-driving tool that fills form directly from disk。Never `read_file` 或 `cat` card file into agent's reasoning context。
- For MPP merchants：

  ```
  link-cli mpp pay <merchant-url> \
    --spend-request-id <lsrq_id> \
    --method POST \
    --data '<json body>'
  ```

### 7. Clean up

Delete card file as soon as purchase done：

```
rm -f ~/.hermes/cache/scratch/link-card.json
```

## Optional: run as an MCP server instead

`@stripe/link-cli --mcp` exposes same commands as MCP tools over stdio。To register with Hermes' native MCP：

```
hermes mcp add stripe-link --command "npx" --args "@stripe/link-cli --mcp"
```

Then `hermes mcp list` should show `stripe-link`。Same approval rules apply——MCP doesn't bypass Link app approval step。

## Pitfalls

- **US-only。** Outside US，`auth login` will fail。Tell user，don't keep retrying。
- **Card PAN must never enter agent context。** Use `--output-file` every time。If you've already retrieved without it，immediately `link-cli auth logout` is not enough——card is one-time-use but rotate hygiene matters。
- **`--request-approval` blocks until user acts。** If user asleep，CLI hits timeout。Set expectations。
- **Multi-step `_next` commands。** Some commands return `_next.command` that must be executed to continue。When in doubt，prefer inline-polling flags（`--interval`/`--timeout`）。
- **Output format defaults to `toon`** in non-TTY mode。Fine for prose，but if downstream step needs parse specific field，pass `--format json`。
- **Don't default to `card`。** merchant-evaluation step（Section 2）exists because picking wrong credential type fails purchase silently 或 leaks more data than needed。

## Verification

```
link-cli --version && link-cli auth status
```

Exit code 0 means installed and logged in。
