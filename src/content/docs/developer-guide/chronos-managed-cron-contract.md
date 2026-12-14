---
title: "Chronos 托管定时任务契约"
description: "Chronos 定时任务提供程序在 Agent 与 NAS 之间的通信契约"
---

# Chronos 托管定时任务 —— Agent ↔ NAS 通信契约

**状态：** Chronos 定时任务提供程序的权威通信规范。
**适用对象：** NAS 侧 `agent-cron` 端点（`nous-account-service`）的实现者，以及所有需要调试托管定时任务链路的人员。

Chronos 允许托管的 Hermes Gateway 在空闲时**缩容至零（scale to zero）**，同时仍能按时触发定时任务。Agent 不再使用进程内的 60 秒轮询定时器，而是请求 NAS **为每个任务在其真实的下一次触发时间精确配置一个外部一次性触发器（one-shot）**。到了触发时间，NAS 通过经过身份验证的 Webhook 回调 Agent；Agent 执行任务后，再重新配置下一次一次性触发器。在两次触发之间，Agent 进程可以完全停止——仅在真正需要触发时才被唤醒。

NAS 用来实现一次性触发器的外部调度器属于 **NAS 内部实现细节**。Agent 从不直接与该调度器通信，不持有其凭据，也不关心其具体名称。Agent 仅需了解以下三个 NAS 端点。

```
create/update/pause/resume/remove a cron job (agent side)
  │
  ▼
ChronosCronScheduler.reconcile()        ── agent computes next_run_at
  │  POST {portal}/api/agent-cron/provision   (auth: agent's Nous access token)
  ▼
NAS arms a one-shot for fire_at         ── NAS owns scheduler + its creds
  │
  ⏰ at fire_at
  ▼
scheduler → POST {portal}/api/agent-cron/relay   (auth: scheduler signature, NAS-verified)
  │
  ▼
NAS mints a short-lived agent-audience JWT (purpose=cron_fire)
  │  POST {agent_callback_url}/api/cron/fire        (auth: that JWT)
  ▼
agent verifies NAS JWT → store CAS claim → run_one_job → re-arm next one-shot
```

## 信任模型（必读）

| 跳数 | 调用方与被调用方 | 认证机制 | 验证方 |
| --- | --- | --- | --- |
| 1 | Agent → NAS（`provision`/`cancel`/`list`） | Agent 现有的 **Nous Portal 访问令牌**（Bearer）——对于托管 Agent，这是 NAS 写入 `auth.json` 中的**引导会话令牌（bootstrap-session token）**（客户端为 `hermes-cli-vps`），而非 `agent:*` 客户端令牌 | NAS（沿用其常规 Agent 令牌验证路径） |
| 2 | 调度器 → NAS（`relay`） | 调度器的请求**签名** | NAS（沿用其已有的签名验证路径） |
| 3 | NAS → Agent（`/api/cron/fire`） | **NAS 签发的短期 JWT**（`aud=agent:{instance_id}`，`purpose=cron_fire`） | Agent（通过 PyJWT 对照 NAS JWKS 进行验证） |

> **第 1 跳究竟使用哪个令牌。** 托管 Agent 从不持有 `agent:{instance_id}` 形式的 OAuth 客户端凭据——该形式仅通过交互式 Dashboard 授权码流程（浏览器用户）签发。对于自身发起的所有出站 Portal 调用，Agent 均使用**引导会话访问令牌**（`resolve_nous_access_token`），该令牌以仅用于引导的客户端 `hermes-cli-vps` 签发，并在首次启动时注入容器。因此，NAS 必须能够从以下任一来源解析调用方 Agent 的实例 ID：要么是 `agent:{id}` 客户端（自托管/Dashboard 调用方），要么——对于引导令牌——是在所属组织作用域内匹配令牌会话 ID（`sid`）的 `AgentInstance.bootstrapSessionId`。无论采用哪种方式，第 3 跳签发的触发 JWT 仍携带 `aud=agent:{instance_id}`。（如果第 1 跳仅放行 `agent:*` 客户端，所有真实托管 Agent 的 provision 请求都会返回 403——参见 `src/server/agent-cron/instance-auth.ts`。）

之所以由 NAS 中转而不是由调度器直接调用 Agent，是因为调度器使用 **NAS 的**密钥签名，而 Agent 并不持有（也不应持有）这些密钥。Agent 只能验证 **NAS 签发的**令牌——这是它本就具备的信任路径。这样就能将所有调度器凭据完全隔离在 NAS 内部。（完整设计依据参见方案文档中的 DQ-4。）

Agent 侧未引入任何新密钥：第 1 跳复用 Agent 访问 Portal 本就使用的令牌，第 3 跳复用 Agent 本就执行的 NAS-JWT 验证逻辑。

---

## 端点 1 — `POST /api/agent-cron/provision`（Agent → NAS）

为一个任务幂等地配置（或重新配置）唯一的一次性触发器。

- **认证：** `Authorization: Bearer <agent Nous access token>`。NAS 通过常规 Agent 令牌路径进行验证，并将数据行限定在当前调用的 Agent/组织作用域内。
- **请求体：**
  ```json
  {
    "job_id": "ab12cd34",
    "fire_at": "2026-06-18T12:34:56+00:00",
    "agent_callback_url": "https://agent-xyz.fly.dev",
    "dedup_key": "ab12cd34:2026-06-18T12:34:56+00:00"
  }
  ```
  - `fire_at` —— ISO 8601 格式，**由 Agent 计算**。未来可能会精确到秒级（低于 1 分钟）；NAS 必须支持秒级粒度（时间由 Agent 掌控，因此调度器不应设置 1 分钟的下限）。
  - `agent_callback_url` —— Agent 自身可公网访问的基础 URL。NAS 会在触发时间向 `{agent_callback_url}/api/cron/fire` 发送 POST 请求。
  - `dedup_key` —— `"{job_id}:{fire_at}"`。NAS **按 `(agent_id, job_id)` 执行 upsert（更新或插入）**，使针对同一次触发的重复配置保持幂等（不会产生重复的一次性触发器）。同一 `job_id` 若传入新的 `fire_at`，则会覆盖此前的配置。
- **操作：** 配置一个在 `fire_at` 触发的一次性触发器，目标指向 NAS 的 **relay** 路由（端点 3）——而非直接指向 Agent，以确保 NAS 始终处于链路中并负责签发 Agent JWT。持久化保存 `(agent_id, job_id, schedule_id, agent_callback_url)`。
- **响应：** `200 {"schedule_id": "<opaque>"}`。

## 端点 2 — `POST /api/agent-cron/cancel`（Agent → NAS）

- **认证：** 与端点 1 相同。
- **请求体：** `{"job_id": "ab12cd34"}`。
- **操作：** 取消 `(agent_id, job_id)` 对应的已配置一次性触发器，并删除该记录。具备幂等性——取消未知任务时返回 200 且不执行任何操作（no-op）。
- **响应：** `200 {"ok": true}`。

## 端点 3 — `POST /api/agent-cron/relay`（调度器 → NAS，触发中继）

- **认证：** 调度器的请求**签名**，由 NAS 使用其已有的签名验证路径校验。这是触发链路的信任边界——伪造的中继请求必须在此处被拒绝。
- **操作：**
  1. 从持久化记录中查询 `(agent_id, job_id) → agent_callback_url`。
  2. 签发**短期** JWT：`aud = "agent:{instance_id}"`、`iss = {portal_url}`、`purpose = "cron_fire"`，较短的 `exp`（约 60–120 秒），并使用 NAS 常规的非对称签名密钥（通过 JWKS 公开发布）进行签名。
  3. 向 `{agent_callback_url}/api/cron/fire` 发送 `POST` 请求，附带 `Authorization: Bearer <that JWT>` 以及请求体 `{"job_id": "...", "fire_at": "..."}`。
  4. 将 Agent 返回的非 2xx 响应视为**可重试**失败（交由调度器重试中继）。Agent 侧的存储 CAS 会对重复触发去重，因此重试是安全的。
- **向调度器返回的响应：** 一旦 Agent 的 POST 请求被接收（202），即返回 2xx，以免调度器对已投递的触发进行重试。

---

## 入站 `POST /api/cron/fire`（NAS → Agent）—— Agent 侧已实现

这是 NAS 在端点 3 第 3 步中调用的 Agent 端点。在托管部署环境中包含两跳：

1. **Dashboard 应用**（`hermes_cli/web_server.py`）—— Agent 唯一对外暴露的 HTTP 入口（Fly 代理仅暴露一个端口，即 Dashboard 端口）。该路径位于 `PUBLIC_API_PATHS` 中，因此 Dashboard 的 Cookie 拦截器会放行携带 Bearer JWT 的回调请求进入验证器。Dashboard 验证 JWT、解析任务对应的 Agent，然后**将触发请求移交**至第 2 跳并保留 NAS Bearer 令牌——它自身并不执行任务。
2. **Gateway `cron-fire` 控制套接字指令**（`gateway/cron_fire.py`）—— Gateway 仅限所有者访问的本地控制套接字，每个运行中的 Gateway 都会绑定该套接字，因此这一跳不依赖 API 服务器通道（该通道可能未开启或未配置密钥）。处于激活状态的定时任务提供程序会重新验证 JWT（`CronScheduler.verify_fire`，纵深防御），并借助 Gateway 的**实时平台适配器（live platform adapters）**执行任务，从而使中继前端逻辑平台与端到端加密（E2EE）房间均可正常投递（独立发送路径无法支持这两者）。若自托管 API 服务器部署将回调直接指向 api_server，则会改由其 `POST /api/cron/fire` 路由（`gateway/platforms/api_server.py`）接收，适用相同的准入规则。

若从第 1 跳无法连通 Gateway（例如从缩容至零刚唤醒仍在启动、处于重启窗口期或 Gateway 已停止），Dashboard 会返回 **503**，NAS 随即重试（非 2xx 均视为可重试，见下文）；存储层的 CAS 会对最终可能出现的重复触发进行去重。系统特意不提供在 Dashboard 内直接执行任务的回退逻辑。验证器位于 `plugins/cron_providers/chronos/verify.py`。

- **认证：** `Authorization: Bearer <NAS-minted JWT>`。Agent 会校验以下内容：
  - 使用 NAS JWKS（`cron.chronos.nas_jwks_url`）验证签名，
  - `aud` == `cron.chronos.expected_audience`（当前 Agent 的 `agent:{instance_id}`），
  - `iss` == `cron.chronos.portal_url`，
  - `exp` / `nbf`（允许 30 秒时间偏差），
  - `purpose == "cron_fire"` —— 通用 Agent JWT（无 purpose 或其他 purpose）将被拒绝，防止其被重放用于此端点。
- **请求体：** `{"job_id": "ab12cd34", "fire_at": "..."}`。`fire_at` 指明此次触发最初配置的目标时间槽；Dashboard 会将其转发给 Gateway。
- **行为：**
  - 令牌无效、缺失、伪造、过期、`aud` 不匹配或 `purpose` 错误 → 返回 **401**，不执行任务。
  - 缺少 `job_id` → 返回 **400**。
  - 当 Gateway 正在运行内置轮询定时器（存在多个 profile，见下文）时收到 `cron-fire` 指令 → 返回 **200 `{"status": "gone"}`**，不认领任务：该任务将由内置定时器负责执行。
  - Gateway 仍在启动中（缩容至零后刚被唤醒）→ 触发请求会从收到时起最多等待 7 秒，以待 Gateway 完成启动。若超时仍未就绪，或在此期间开始排空退出（drain）→ 返回 **503** `{"error": "gateway unreachable; retry"}` 并附带 `Retry-After: 60` 请求头，不认领任务（由 NAS 重试）。
  - 校验通过 → 立即返回 **202 `{"status": "accepted", "job_id": "..."}`**，任务在后台异步执行。先返回 202 再执行意味着耗时较长的 Agent 回合不会触发中继的 HTTP 超时。
- **最多一次（At-most-once）语义：** Agent 在执行任务前会通过存储级别的比较并交换（CAS，`claim_job_for_fire`）来认领任务。当首次触发仍在执行中（或已完成）时到达的中继/调度器重试请求会认领失败，不会重复执行：任务完成后认领锁已释放，此时依靠重试请求中的 `fire_at` 来识别该次触发。对于仍在执行中或已完成的对应时间槽，接口将返回 **200 `{"status": "duplicate"}`**。这同样覆盖了以下场景：Dashboard 因等待超时返回 503，但 Gateway 仍在等待繁忙的账本（ledger）锁并随后实际执行了该次触发。未携带 `fire_at` 的触发请求则仅执行认领锁检查。

---

## 最多一次（At-most-once）与重新配置语义

- **周期性任务（cron/interval）：** 触发时，Agent 会在存储锁保护下推进 `next_run_at` 作为认领过程的一部分，执行任务，随后为新的 `next_run_at` 重新配置一次性触发器。针对旧 `fire_at` 的重复中继请求会发现该时间槽已被认领或时间已推进，从而被丢弃。
- **一次性任务（`30m`、`+90s` 等）：** 仅触发一次；`mark_job_run` 会将其标记为已完成，不会重新配置。
- **`repeat.times = N`：** 达到次数上限时 `mark_job_run` 会删除任务，因此最后一次触发后 `get_job` 会返回 `None` → Agent **不会**重新配置 → 调度干净地停止，不会留下孤立的一次性触发器。
- **多副本 Agent：** 在共享同一个 `HERMES_HOME` 的 N 个 Gateway 副本之间，存储层的 CAS 保证每次触发最多执行一次——严格只有单个副本会执行该次触发。

## 调和（自愈）

Agent 会在以下时机将期望状态（`jobs.json`）与已配置状态进行调和（reconcile）：

- `start()`（Gateway 启动或唤醒时），
- 每次任务变更成功后（`on_jobs_changed`），
- 每次触发完成后顺带执行（重新配置下一次触发）。

调和机制会补齐缺失或触发时间已变更的任务，并取消孤立的触发器。遗漏的 provision 请求（如 NAS 短暂故障导致）会在下一次调和时自动自愈。系统**不会周期性唤醒**休眠中的 Agent——否则就会破坏缩容至零的设计初衷。
## 配置（Agent 侧）

全部为非敏感配置（位于 `config.yaml` 中的 `cron.chronos.*`）；Agent 本身不持有任何调度器凭据。对于托管 Agent，NAS 会在置备（provision）时设置以下配置项：

| 配置项                           | 含义                                                |
| -------------------------------- | --------------------------------------------------- |
| `cron.provider`                  | 设为 `"chronos"` 以启用（留空则使用内置定时器）     |
| `cron.chronos.portal_url`        | NAS 基础 URL（同时也是预期的 JWT `iss`）            |
| `cron.chronos.callback_url`      | Agent 自身的公开基础 URL，用于 NAS→Agent 的触发回调 |
| `cron.chronos.expected_audience` | 该 Agent 的 JWT `aud`（`agent:{instance_id}`）      |
| `cron.chronos.nas_jwks_url`      | 用于验证触发 JWT 的 NAS JWKS 地址                   |

NAS 仅将这些配置写入**根（root）** Hermes 主目录的 `config.yaml`（托管 Agent 上为 `HERMES_HOME=/opt/data`），并在该位置对其进行检查。这些配置描述的是宿主机器而非单个 Agent，因此无论是多路复用 `/p/<profile>/` 作用域下运行的请求，还是以某个 Agent 身份启动的进程，布防（arming）逻辑与两个触发验证器都会从根配置中读取所有 `cron.chronos.*` 键（参见 `plugins/cron_providers/chronos/settings.py`）。具名 Agent 在克隆或导入时带入的自身副本（可能来自其他 Agent，或来自迁移宿主机之前）会被忽略。`cron.provider` 仍从当前活跃的 Agent 中读取。

如果 `callback_url` / `portal_url` 为空，或 Agent 没有 Nous 登录凭据，`is_available()` 会返回 False，解析器将回退到内置的进程内定时器——定时任务绝不会丢失触发机会。

**运行时身份拒绝（`403 invalid_client`）。** `is_available()` 仅检查配置，因此无法判断已存储的 Nous 令牌是否就是 NAS 映射到已置备实例的身份（即上文中的第 1 跳）。当 `provision` 返回 403 `invalid_client` 时——说明 `auth.json` 中的令牌是普通的 `hermes-cli` 用户登录凭据，而非 `hermes-cli-vps` 引导会话或 `agent:*` 客户端——该拒绝结果在凭据的整个生命周期内都是确定性的：每次布防、重新布防以及 `list` 请求都会以同样的方式失败，而通过 `hermes auth` 重新登录会使其成为永久状态（因为这会_覆盖_引导会话；只有 NAS 才能重新签发）。因此，提供器仅会记录一条指明补救措施的警告日志，停止调用 NAS，并在进程的剩余生命周期内启动内置定时器，使任务能够继续按时触发，而不是只能依赖滞后的错失扫描（`cron.misfire_grace_minutes`）。瞬态故障（5xx、传输层错误）不会触发降级；下次对账（reconcile）时会重试这些请求。

**多配置文件（profile）场景。** NAS 注册表以实例而非配置文件为键，因此 Chronos 仅服务于单配置文件宿主机。在其他情况下，Gateway 会运行内置定时器，且所有布防路径都会询问同一个 `effective_cron_scheduler()`，从而确保不会在 NAS 中进行任何布防。回退到本地模式的 Gateway 会在启动时尽力（best-effort）取消为各个配置文件任务所布防的一次性触发器。

## 应急后备方案（非默认）

入站 `/api/cron/fire` 验证器是可插拔的（`get_fire_verifier()`）。如果经过 NAS 的中继流量达到饱和，可以采用由 NAS 为每个任务签发 cron-key 的调度器→Agent 直连模式，直接替换 NAS-JWT 验证器，而**无需修改 webhook 处理程序**。默认模式仍为通过 NAS 中继（即本契约）。
