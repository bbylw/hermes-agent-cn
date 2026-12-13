---
title: "Billing Lifecycle (TUI)"
description: "从每个计费/订阅状态和类型化拒绝到精确 TUI 文案与恢复动作的映射"
---

# Billing lifecycle: client-side state, errors, and recovery

这是从 gateway 服务（来自 NAS）的每个 `billing.*`/`subscription.*` 状态形状到终端实际渲染内容的映射，以及从每个类型化拒绝/错误码到其精确用户面向文案和恢复动作的映射。保证：没有 NAS 计费状态和没有类型化拒绝会落入通用 toast —— 下面每个情况都是 `ui-tui/src/app/slash/commands/topup.ts`、`ui-tui/src/components/billingOverlay.tsx` 或 `ui-tui/src/components/subscriptionOverlay.tsx` 中的显式分支。**未知** 码仍优雅降级：它命中 `default` 分支（从服务器 payload 拉取的通用但真实的 message，从不是空白 toast），而不是崩溃或静默丢弃拒绝。

## 1. `billing.state` shapes → render

来源：`ui-tui/src/components/billingOverlay.tsx`（`OverviewScreen`、`BuyScreen`、`AutoReloadScreen`），`ui-tui/src/app/slash/commands/topup.ts`（`/billing topup` 运行）。

| 状态形状 | 渲染 |
|---|---|
| 已登出（`s.logged_in === false`） | 覆盖层从不打开。`sys`：`💳 Not logged into Nous Portal — run /portal to log in, then /billing topup.` |
| `billing.state` RPC 获取失败（传输/超时） | **Fail-closed**：`.catch(ctx.guardedErr)` —— 覆盖层从不打开，不假设任何状态。`sys`：`error: <message or "request failed">`。从不渲染 "no card" 或任何其他猜测状态；用户必须重试 `/billing topup`。 |
| `card: null`（无保存的卡），完整菜单（`is_admin && cli_billing_enabled`） | 概览显示 `No saved card on file — "Add funds" walks you through adding one.` "Add funds" 打开 **add-card 路径**：`Add a card on the portal` / `I've added it — check again` / `Back`（永远不是金额选择器，那会 403 `no_payment_method`）。 |
| `card` 存在，`resolved_via` 设置 | `Card: {display}`（例如 `Visa ····4242 — the card on your subscription`）使用来源感知的 `display` 字段。 |
| `card` 存在，`resolved_via` 缺失（较旧 NAS） | 回退到通用 `Card: {masked}`；Confirm 屏幕添加 `Your card saved on the portal will be charged.` |
| `auto_reload: null` | 完全没有 auto-reload 行（`autoReloadLine` 返回 `null`）—— 功能未呈现。 |
| `auto_reload.card.kind: 'canonical'` | 无 distinct-card 警告；卡行回退到文件上的卡。 |
| `auto_reload.card.kind: 'distinct'` | Auto-reload 屏幕中的 `⚠ Auto-refill is charging {brand} ••{last4} — not your card on file.`（分歧通知）。 |
| `auto_reload.card.kind: 'none'` | 与 `canonical` 渲染相同 —— 不显示 distinct-card 警告。 |
| `monthly_cap` 存在，`limit_usd != null` | `{spent_display} of {limit_display} used this month`（+ 若 `is_default_ceiling` 则 ` (default ceiling)`）。 |
| `monthly_cap` 缺失或 `limit_usd == null` | `No monthly cap visible (managed on the portal).` |
| 无计费能力的角色（`!is_admin`，菜单折叠） | 注意：`Billing actions need someone with billing permissions (owner, admin, or finance admin).` 菜单折叠为 `Manage on portal` / `Cancel`。 |
| Org kill-switch 关闭（`is_admin` 但 `!cli_billing_enabled`） | 注意：`Remote spending is off for this org — a billing admin can turn it on from the portal's Hermes Agent page.` 相同折叠菜单。 |

注意：`full = s.is_admin && s.cli_billing_enabled` 门控 **org 级别** 开关，不是每终端的 `billing:manage` 范围 —— 那是反应式发现的（charge 403s `insufficient_scope`）并路由到可恢复的 step-up 屏幕，而不是 preflight 检查。

## 2. Refusal codes (`renderBillingError`, in code order)

来源：`renderBillingError` 在 `ui-tui/src/app/slash/commands/topup.ts:37-149`。"Portal" 行 = 每个码（包括 default）在 `portal_url` 存在时追加 `sys('Portal: {portal_url}')`。

| `error` 码 | 文案 | Portal URL | `retry_after` |
|---|---|:-:|:-:|
| `insufficient_scope` | `This needs Remote Spending allowed. Start a top-up to allow it, then retry.` | 如果存在 | — |
| `remote_spending_revoked` (CF-4) | `{An admin stopped remote spending for this terminal. \| You stopped remote spending for this terminal.}`（按 `actor`）`Reconnect to restore — run /portal to re-authorize this terminal.` 同时立即清除 `billing` 覆盖层状态（不等 token refresh）。 | 如果存在 | — |
| `session_revoked` | `Your session was logged out. Run /portal to log in again.` 同时清除 `billing` 覆盖层状态。 | 如果存在 | — |
| `cli_billing_disabled` / `remote_spending_disabled`（双发） | `Remote spending is off for this account — a billing admin can turn it on from the portal's Hermes Agent page.` | 如果存在 | — |
| `role_required` | `Adding funds needs someone with billing permissions (owner, admin, or finance admin), or manage this on the portal.` | 如果存在 | — |
| `consent_required` | `This action needs a one-time card confirmation and consent step on the portal before it can proceed.` | 如果存在 | — |
| `org_access_denied` | `This token isn't bound to an org you can manage. Sign in with the right org, or manage this on the portal.` | 如果存在 | — |
| `upgrade_cap_exceeded` | `🔴 Daily plan-change limit reached (5 per org) — try again tomorrow, or manage this on the portal.` | 如果存在 | — |
| `auto_top_up_disabled_failures` | `Auto-reload was turned off after repeated charge failures. Fix the card issue, then re-enable it from /billing topup → Auto-reload.` | 如果存在 | — |
| `idempotency_conflict` | `🔴 That charge key was already used for a different amount. Start a fresh top-up.` | 如果存在 | — |
| `no_payment_method` | `💳 No saved card for terminal charges yet. Set one up on the portal (one-time credit buys don't save a reusable card).` | 如果存在 | — |
| `monthly_cap_exceeded` | 若 `payload.remainingUsd` 存在：`🔴 Monthly spend cap reached — ${remainingUsd} headroom left.`，否则 `🔴 Monthly spend cap reached.` | 如果存在 | — |
| `rate_limited` / `temporarily_unavailable` | `🟡 Too many charges right now{ (try again in ~N min)}. This isn't a payment failure.` | 如果存在 | **是** —— 分钟按 `max(1, round(retry_after/60))` 计算 |
| `stripe_unavailable` | `🟡 Stripe is having trouble right now — try again shortly{ (try again in ~N min)}.` | 如果存在 | **是**（相同公式） |
| *default（unknown/other）* | `🔴 {message \|\| error \|\| 'Billing request failed.'}` —— 仍呈现服务器所说的内容，从不是空白 toast。 | 如果存在 | — |

## 3. Charge settlement outcomes (`pollCharge` / `renderChargeFailed`)

来源：`pollCharge`（`ui-tui/src/app/slash/commands/topup.ts:170-258`）和 `renderChargeFailed`（`:260-290`）。轮询节奏：2s 间隔，5 分钟上限（`POLL_INTERVAL_MS=2000`，`POLL_CAP_MS=5*60*1000`），应用于 **每个** 非终端路径（pending *和* 被限流），因此持续的 429/503 不能永远保持轮询存活。

| 结果 | 文案 | 说明 |
|---|---|---|
| `status: 'settled'` | `✅ ${amount_usd} added.`（若无金额则 `✅ Credits added.`） | 终端成功。 |
| `status: 'failed'`，`reason: 'authentication_required'` | `🔴 Your bank requires verification (3DS). Complete it on the portal to finish this purchase.` | + 若有 `portalUrl` 则 `Portal:` 行。 |
| `status: 'failed'`，`reason: 'payment_method_expired'` | `🔴 Your card has expired. Update it on the portal.` | + `Portal:` 行。 |
| `status: 'failed'`，`reason: 'card_declined'` | `🔴 Your card was declined. Try another card on the portal.` | + `Portal:` 行。 |
| `status: 'failed'`，`reason: 'processing_error'` | `🔴 The charge didn't go through (processing_error).` | + `Portal:` 行。 |
| `status: 'failed'`，未识别/缺失 `reason` | `🔴 The charge didn't go through ({reason \|\| 'processing_error'}).` | 相同 portal 漏斗 —— 与 `cli.py` 的 `_billing_portal_hint` 一致。 |
| 轮询超时（过去 5 分钟上限仍 `pending`） | `🟡 Still processing after 5 minutes — this is a timeout, not a failure. Check /billing topup or the portal shortly.` | + 若有 `portalUrl` 则 `Portal:` 行。明确 **不是** 失败。 |
| 轮询中撤销（轮询时 `remote_spending_revoked` / `session_revoked`） | 渲染匹配的 §2 文案，**然后** 追加：`🟡 Your last charge's outcome is unconfirmed — check your balance/history before retrying.` | CF-7 规则 4：轮询时的 post-revoke 403 是歧义的（charge 可能已结算）—— 永远不称其"failed"。 |
| 轮询时 429/503（`rate_limited`/`temporarily_unavailable`/`stripe_unavailable`） | 不显示错误；用 `retry_after` 退避（默认 5s，上限 30s）并持续轮询直到 5 分钟上限，然后读作超时。 | 不是支付失败。 |
| 其他 `!ok` 状态检查错误 | `🔴 Could not check the charge: {message \|\| error \|\| 'error'}` | |
| 传输丢失（poll RPC 抛出/拒绝） | `🟡 Your last charge's outcome is unconfirmed — check your balance/history before retrying.`（`UNCONFIRMED_CHARGE_MESSAGE`） | 与轮询中撤销相同的"未确认，检查余额" framing —— 一个断开的连接永远不能被读作"failed"。 |

## 4. Subscription preview / pending-change / upgrade outcomes

来源：`previewAndRoute`、`applyPendingAndRoute`、`upgradeResult`、`stepUpDenialResult` 在 `ui-tui/src/components/subscriptionOverlay.tsx`。

**Preview `effect` 值**（驱动 Confirm 屏幕）：

| `effect` | Confirm 屏幕文案 | 主要动作 |
|---|---|---|
| `charge_now` | `Upgrade to {target}. You will be charged {amount} now (prorated).`（+ monthly-credits delta，+ 若 resolver 有信心则显示哪张卡） | `Pay {amount} & upgrade now` |
| `scheduled` | `Change to {target} — takes effect {date}. No charge now; you keep your current plan until then.` | `Schedule change to {target}` |
| `no_op` | `You are already on {target} — nothing to change.` | 无（仅 Back） |
| `blocked` | `{preview.reason}` 或回退 `That change cannot be made here — manage it on the portal.` | `Manage on portal` |
| Preview RPC 返回 `null`/传输失败 | 直接路由到 Result：`Could not preview that change.` | — |
| Preview `!ok`，`insufficient_scope` | 路由到 `stepup` 屏幕（`{kind:'preview', tierId}`） | — |
| Preview `!ok`，其他错误 | 路由到 Result，带 `errorResult(p)`（`message \|\| error \|\| 'Something went wrong. Try again, or manage on the portal.'`） | — |

**Pending-change apply 结果**（`applyPendingAndRoute`）：

| `pending.kind` | 成功文案 |
|---|---|
| `cancellation` | `Scheduled — your plan stays active until the end of the billing period, then it cancels. Nothing changes today.` |
| `tier_change`（降级/安排） | `Scheduled — your plan doesn't change today. You keep your current plan until the end of the billing period, then it switches.` |
| `upgrade` | 路由通过 `upgradeResult`（下文） |
| 任意 kind，mutation `insufficient_scope` | 路由到 stepup（`{kind:'apply'}`） |

**Upgrade `status` × `reason` 矩阵**（`upgradeResult`，按此顺序检查 —— `reason` 在 `status` *之前* 检查）：

| 条件 | 结果 |
|---|---|
| `r === null`（charging 路由的传输失败） | `Couldn't confirm the upgrade — your card may or may not have been charged. Re-run /billing upgrade to check your plan before trying again.` —— 歧义，从不盲目重试。 |
| `reason: 'authentication_required'` **或** `reason: 'subscription_payment_intent_requires_action'` | `Please verify your card in the portal to finish this upgrade.` → `recovery_url`。**两个 reason 映射到相同 SCA 文案** —— 客户端按 `reason` 分支，而非 `status`，专门以便 pre-#711 NAS 用 `status: 'payment_failed'`（尚无区分 reason）误标 SCA 情况仍路由到正确的 "verify your card" 文案，而不是读作硬拒绝。 |
| `reason: 'card_declined'` | `Your card was declined — try a different card on the portal.` → `recovery_url`。 |
| `ok && status: 'already_on_tier'` | `You are already on {target_tier_name}.`（成功） |
| `ok && status: 'upgraded'` | `Upgraded to {target_tier_name}. Your new monthly credits land in a moment.` —— 启动 eventual-consistency apply-poll（下文）。 |
| `status: 'requires_action'`（无区分 reason） | `This upgrade needs extra verification (3DS). Finish it on the portal.` → `recovery_url`。 |
| `status: 'payment_failed'`（无区分 reason） | `Your card was declined. Update your payment method on the portal and try again.` → `recovery_url`。 |
| 其他 | `errorResult(r)`：`message \|\| error \|\| 'Something went wrong. Try again, or manage on the portal.'` |

**Eventual-consistency apply-poll**（`ResultScreen`，仅在 `status: 'upgraded'` 之后）：每 2s 轮询 `billing`/subscription 状态（`UPGRADE_CONFIRM_INTERVAL_MS`），最多 15 次（`UPGRADE_CONFIRM_ATTEMPTS`，即 ~30s），直到 `current.tier_id` 翻转到 target。等待时屏幕显示 `Applying…`；如果在预算内从不翻转，显示 `Still applying` / `Your upgrade succeeded and is still applying — refresh in a moment.` —— 升级从不仅因为 NAS 还没赶上就被重新报告为失败。

**Step-up denial 文案**（`stepUpDenialResult`，subscription 流程）：

| `error` | 文案 |
|---|---|
| `session_revoked` | `Your session expired — run /portal to log in again, then retry the change.` |
| `remote_spending_revoked` | `{message}` 或 `Remote spending was stopped for this terminal — reconnect from the portal, then retry.` |
| `rate_limited` | `Too many attempts — wait a moment, then try again.` |
| 其他/未知 | `{message}` 或 `Remote Spending was not allowed — someone with billing permissions (owner, admin, or finance admin) must approve it. You can also make this change on the portal.` |

在授予后重放期间的 **重复** scope 拒绝从不重新进入 step-up 屏幕（它已经挂在那里 —— 重新 patch 会冻结它）；`allowStepUp=false` 改为呈现终端结果：`Remote Spending still isn’t active for this terminal — the authorization didn’t take. Retry, or make this change on the portal.`

## Text-mode (CLI) parity

`cli.py` 的 `_show_billing` / `_billing_overview` 和 `_show_subscription` / `_subscription_overview` 渲染相同的状态形状（余额标题、两栏美元使用、auto-reload 行、卡行、monthly cap）并共享 "logged-out/portal-hiccup 时 fail-open，从不崩溃" 纪律。CLI 的 `/billing upgrade` 给交互上下文中的付费 admin/owner **完整的终端内变更流程**（tier picker → preview → confirm → apply，与 TUI 覆盖层一致）；成员和非交互上下文回退到 `_billing_portal_hint` 的深度链接到 `subscription_manage_url`。`/billing topup` 的交互模态框（prompt_toolkit）同样镜像 TUI 覆盖层，非交互上下文回退到相同文本 + portal-link 渲染，从不提示。

| CLI 表面 / 状态 | 行为（与 TUI / desktop 一致） |
| --- | --- |
| `/billing upgrade` 在 **Free** + admin/owner + 交互 | `_subscription_free_catalog` 从 TUI 使用的相同 `tiers[]` 数据打印计划目录 —— 每个启用的付费 tier 一行，最便宜优先，`name · $/mo · $credits/mo`（monthly credits 是 DOLLARS → `$22 credits/mo`，从不是裸数字）。编号选择打开 `/manage-subscription` 深度链接，追加 `plan=<tier_id>`，以便 portal 预选所选计划。开始新订阅需要新卡，因此唯一动作是 portal 交接（终端这里从不收费）。 |
| 任何 CLI 构建的 manage/subscribe URL | `subscription_manage_url(state, tier_id=…)` 追加 `plan=<tier_id>`（稳定的 `tiers[]` id，从不是 name/slug）**仅当选了 tier 时**（Free 目录）。Portal 服务端验证它并忽略未知 tier，因此 CLI 在选择时无条件追加，镜像 TUI 的 `?plan=`。`org_id` 先发出，`plan` 第二。 |
| CLI 中的 **降级** | 对正常变更保持 **native / in-app**（通过 `put_subscription_pending_change` 的免费安排）。被阻塞的降级仍可能打印通用 manage URL，但它从不带 `plan=<tier_id>` —— 选中的 tier 深度链接保留给新订阅和升级。 |
| `/billing topup` 概览动作文案 | 把 one-time top-up 与 automatic refill 分开，区别在每个第一句前置陈述：`Add funds now — a single charge, added to your balance today.` vs `Refill when low — charges $X automatically when your balance falls below $Y.`（"credits" 留在仅美元的 `/topup` 表面之外 —— "Add funds now" 不带它就携带 one-time 含义）。当 auto-reload 关闭时，automatic 行省略具体金额。 |

## Forward compatibility

上面表格中任何 `error`/`status`/`reason` 码不在表格中的，落在 `renderBillingError`（§2）或 `errorResult`/`upgradeResult` 的 fallthrough（§4）的 `default` 分支：它仍渲染服务器自己的 `message`（从不空白，从不崩溃），只是没有定制文案或类型化恢复 affordance。NAS W3 引入的 card-health 码（`card_paused`、`card_expired`、`card_mismatch`）这里尚未类型化 —— 直到客户端更新添加显式分支，它们会作为未知码到达并降级到这个默认路径。
