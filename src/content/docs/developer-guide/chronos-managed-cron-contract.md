---
title: "Chronos Managed-Cron Contract"
description: "Agent ↔ NAS wire contract for the Chronos cron provider"
---

# Chronos managed-cron — agent ↔ NAS wire contract

**Status:** authoritative wire spec for the Chronos cron provider。
**Audience:** NAS-side implementer of `agent-cron` endpoints (`nous-account-service`) and anyone debugging managed-cron path。

Chronos lets a hosted Hermes gateway **scale to zero** while idle and still fire cron jobs。Instead of in-process 60-second ticker, agent asks NAS to arm exactly **one external one-shot per job at that job's real next-fire time**。NAS calls agent back at fire time over authenticated webhook；agent runs job and re-arms next one-shot。Between fires agent process can be fully stopped — it wakes only on genuine fire。

External scheduler NAS uses to implement one-shots is **internal NAS implementation detail**。Agent never talks to it, never holds credentials, never names it。Agent only knows three NAS endpoints below。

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

## Trust model (read this first)

| Hop | Who calls whom                            | Auth mechanism                                                                                                                                                                                    | Verified by                         |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 1   | agent → NAS (`provision`/`cancel`/`list`) | agent's existing **Nous Portal access token** (Bearer) — for hosted agent this is **bootstrap-session token** NAS planted in `auth.json` (client `hermes-cli-vps`), NOT an `agent:*` client token | NAS (its normal agent-token path)   |
| 2   | scheduler → NAS (`relay`)                 | scheduler's request **signature**                                                                                                                                                                 | NAS (signature path it already has) |
| 3   | NAS → agent (`/api/cron/fire`)            | **short-lived NAS-minted JWT** (`aud=agent:{instance_id}`, `purpose=cron_fire`)                                                                                                                   | agent (PyJWT against NAS JWKS)      |

> **Which token, exactly (hop 1).** A hosted agent never holds an `agent:{instance_id}` OAuth client credential — that shape minted only by interactive dashboard auth-code grant (browser user)。For all of its own outbound portal calls agent uses **bootstrap-session access token** (`resolve_nous_access_token`)，minted under bootstrap-only client `hermes-cli-vps` and seeded into container on first boot。NAS therefore must resolve calling agent's instance id from EITHER an `agent:{id}` client (self-hosted/dashboard callers) OR — for bootstrap token — from `AgentInstance.bootstrapSessionId` matching token's session id (`sid`), org-scoped。Fire JWT minted at hop 3 still carries `aud=agent:{instance_id}` regardless。(Gating hop 1 on `agent:*` client alone 403s every real hosted-agent provision — see `src/server/agent-cron/instance-auth.ts`。)

Why NAS-mediated rather than scheduler→agent direct: scheduler signs with **NAS's** keys, which agent does not (and should not) hold。Agent can only verify a **NAS-minted** token — a trust path it already has。This keeps all scheduler credentials inside NAS。(Full rationale: plan's DQ-4。)

No new secret introduced on agent: hop 1 reuses token agent already uses for portal, hop 3 reuses NAS-JWT verification agent already performs。

---

## Endpoint 1 — `POST /api/agent-cron/provision` (agent → NAS)

Arm (or re-arm, idempotently) exactly one one-shot for a job。

- **Auth:** `Authorization: Bearer <agent Nous access token>`。NAS validates via normal agent-token path and scopes row to calling agent/org。
- **Request body:**
  ```json
  {
    "job_id": "ab12cd34",
    "fire_at": "2026-06-18T12:34:56+00:00",
    "agent_callback_url": "https://agent-xyz.fly.dev",
    "dedup_key": "ab12cd34:2026-06-18T12:34:56+00:00"
  }
  ```
  - `fire_at` — ISO 8601, **agent-computed**。May be sub-minute in future；NAS must honor second-granularity (agent owns time, so no 1-minute scheduler floor)。
  - `agent_callback_url` — agent's own publicly-reachable base URL。NAS POSTs `{agent_callback_url}/api/cron/fire` at fire time。
  - `dedup_key` — `"{job_id}:{fire_at}"`。NAS **upserts by `(agent_id, job_id)`** so re-arming same fire idempotent (no duplicate one-shots)。A new `fire_at` for same `job_id` replaces prior arm。
- **Action:** arm one one-shot to fire at `fire_at`, destined for NAS **relay** route (Endpoint 3) — NOT agent directly, so NAS stays in loop to mint agent JWT。Persist `(agent_id, job_id, schedule_id, agent_callback_url)`。
- **Response:** `200 {"schedule_id": "<opaque>"}`。

## Endpoint 2 — `POST /api/agent-cron/cancel` (agent → NAS)

- **Auth:** same as Endpoint 1。
- **Body:** `{"job_id": "ab12cd34"}`。
- **Action:** cancel armed one-shot for `(agent_id, job_id)` and delete row。Idempotent — cancelling unknown job is 200 no-op。
- **Response:** `200 {"ok": true}`。

## Endpoint 3 — `POST /api/agent-cron/relay` (scheduler → NAS, the fire relay)

- **Auth:** scheduler's request **signature**, verified by NAS with signature path it already has。This is trust boundary for fire — forged relay call must be rejected here。
- **Action:**
  1. Look up `(agent_id, job_id) → agent_callback_url` from persisted row。
  2. Mint **short-lived** JWT: `aud = "agent:{instance_id}"`, `iss = {portal_url}`, `purpose = "cron_fire"`, small `exp` (≈60–120s), signed with NAS's normal asymmetric signing key (published via JWKS)。
  3. `POST {agent_callback_url}/api/cron/fire` with `Authorization: Bearer <that JWT>` and body `{"job_id": "...", "fire_at": "..."}`。
  4. Treat non-2xx agent response as **retryable** failure (let scheduler retry relay)。Agent's store CAS de-dupes double fire, so retries safe。
- **Response to scheduler:** 2xx once agent POST accepted (202), so scheduler does not retry delivered fire。

---

## Inbound `POST /api/cron/fire` (NAS → agent) — agent side, already implemented

This is agent endpoint NAS calls in Endpoint 3 step 3。Two hops on hosted deployments:

1. **Dashboard app** (`hermes_cli/web_server.py`) — agent's only public HTTP surface (Fly proxy exposes exactly one port, dashboard's)。It is in `PUBLIC_API_PATHS` so dashboard cookie gate lets bearer-JWT callback through to verifier。Dashboard verifies JWT, resolves job's agent, then **hands** fire to hop 2 with NAS bearer preserved — it does NOT execute job itself。
2. **Gateway `cron-fire` control-socket verb** (`gateway/cron_fire.py`) — gateway's owner-only local control socket, which every running gateway binds, so hop does not depend on API server channel (may be off or no key)。Active cron provider re-verifies JWT (`CronScheduler.verify_fire`, defense in depth) and job runs with gateway's **live platform adapters**, which makes delivery work for relay-fronted logical platforms and E2EE rooms (standalone send path can serve neither)。Self-host API-server deployments that point callback at api_server directly reach its `POST /api/cron/fire` route instead (`gateway/platforms/api_server.py`), with same admission rules。

Gateway unreachable from hop 1 (scale-to-zero wake still booting, restart window, gateway stopped) → dashboard returns **503** and NAS retries (non-2xx = retryable, below); store CAS de-dupes eventual double fire。There is deliberately no in-dashboard execution fallback。Verifier is `plugins/cron_providers/chronos/verify.py`。

- **Auth:** `Authorization: Bearer <NAS-minted JWT>`。Agent verifies:
  - signature against NAS JWKS (`cron.chronos.nas_jwks_url`),
  - `aud` == `cron.chronos.expected_audience` (this agent's `agent:{instance_id}`),
  - `iss` == `cron.chronos.portal_url`,
  - `exp` / `nbf` (30s leeway),
  - `purpose == "cron_fire"` — general agent JWT (no/other purpose) rejected so it can't be replayed against this endpoint。
- **Body:** `{"job_id": "ab12cd34", "fire_at": "..."}`。`fire_at` names slot fire was armed for; dashboard forwards it to gateway。
- **Behavior:**
  - invalid/missing/forged/expired/wrong-aud/wrong-purpose token → **401**, no execution。
  - missing `job_id` → **400**。
  - `cron-fire` verb on gateway running built-in ticker (more than one profile, below) → **200 `{"status": "gone"}`**, nothing claimed: that ticker runs job。
  - gateway still starting (scale-to-zero wake) → fire waits up to 7 s, counted from receipt, for gateway to finish starting。If doesn't, or drain begins meanwhile → **503** `{"error": "gateway unreachable; retry"}` with `Retry-After: 60`, nothing claimed (NAS retries)。
  - valid → **202 `{"status": "accepted", "job_id": "..."}`** immediately, job runs in background。202-before-run means long agent turn never trips relay's HTTP timeout。
- **At-most-once:** agent claims job with store-level compare-and-set (`claim_job_for_fire`) before running。Relay/scheduler retry arriving while first fire in flight (or after completed) loses claim and does not double-run: after completion claim gone, so retry's `fire_at` identifies it。A slot whose run still in flight or completed answers **200 `{"status": "duplicate"}`**。That covers hand-off dashboard timed out on (503) while gateway still waiting on busy ledger and then ran fire anyway。Fire without `fire_at` keeps claim-only check。

---

## At-most-once & re-arm semantics

- **Recurring (cron/interval):** on fire, agent advances `next_run_at` (under store lock) as part of claim, runs job, then re-provisions one-shot for new `next_run_at`。Duplicate relay for old `fire_at` finds claim taken / time advanced and dropped。
- **One-shot (`30m`, `+90s`, etc.):** fires once; `mark_job_run` marks completed。No re-arm。
- **`repeat.times = N`:** `mark_job_run` deletes job at limit, so `get_job` returns `None` after final fire → agent does **not** re-arm → schedule stops cleanly with no orphaned one-shot。
- **Multi-replica agents:** store CAS makes fire at-most-once across N gateway replicas sharing one `HERMES_HOME` — exactly one replica runs each fire。

## Reconcile (self-healing)

Agent reconciles desired (`jobs.json`) vs armed on:

- `start()` (gateway boot / wake),
- every successful job mutation (`on_jobs_changed`),
- piggybacked after each fire (re-arm)。

Reconcile arms missing/changed-time jobs and cancels orphans。Missed provision (transient NAS error) self-heals on next reconcile。There is **no periodic wake** of sleeping agent — that would negate scale-to-zero。

## Config (agent side)

All non-secret (`cron.chronos.*` in `config.yaml`); agent holds no scheduler credentials。For hosted agents NAS sets these at provision time:

| key                              | meaning                                           |
| -------------------------------- | ------------------------------------------------- |
| `cron.provider`                  | `"chronos"` to activate (empty = built-in ticker) |
| `cron.chronos.portal_url`        | NAS base URL (also expected JWT `iss`)            |
| `cron.chronos.callback_url`      | agent's own public base URL for NAS→agent fires   |
| `cron.chronos.expected_audience` | this agent's JWT `aud` (`agent:{instance_id}`)    |
| `cron.chronos.nas_jwks_url`      | NAS JWKS for verifying fire JWT                   |

NAS writes these into **root** Hermes home's `config.yaml` only (`HERMES_HOME=/opt/data` on hosted agents) and checks them there。They describe machine, not agent, so arming and both fire verifiers read every `cron.chronos.*` key from root config for every agent, whether request runs in multiplexed `/p/<profile>/` scope or process launched as agent (`plugins/cron_providers/chronos/settings.py`)。Named agent's own copy, taken when cloned or imported (possibly from another agent, or before host move), ignored。`cron.provider` still read from active agent。

If `callback_url` / `portal_url` blank or agent has no Nous login, `is_available()` returns False and resolver falls back to built-in in-process ticker — cron never loses trigger。

**Identity rejection at runtime (`403 invalid_client`).** `is_available()` config-only, so cannot tell whether stored Nous token is identity NAS maps to provisioned instance (hop 1 above)。When `provision` answers 403 `invalid_client` — token in `auth.json` is plain `hermes-cli` user login rather than `hermes-cli-vps` bootstrap session or `agent:*` client — rejection deterministic for life of credential: every arm, re-arm and `list` would fail same way, and `hermes auth` re-login makes it permanent (it _replaces_ bootstrap session; only NAS can re-mint one)。Provider therefore logs ONE warning naming remedy, stops calling NAS, starts built-in ticker for rest of process so jobs keep firing on time instead of only through late misfire sweep (`cron.misfire_grace_minutes`)。Transient failures (5xx, transport) do not degrade; next reconcile retries them。

**More than one profile.** NAS registry keyed by instance, not profile, so Chronos serves single-profile hosts only。Elsewhere gateway runs built-in ticker, and every arming path asks same `effective_cron_scheduler()`, so nothing armed in NAS。Gateway that fell back cancels one-shots armed for each profile's jobs at start (best-effort)。

## Escape hatch (not default)

Inbound `/api/cron/fire` verifier pluggable (`get_fire_verifier()`)。If relay volume through NAS ever saturates, direct scheduler→agent mode with per-job NAS-minted cron-key can replace NAS-JWT verifier with **no change to webhook handler**。NAS-mediated (this contract) is default。
