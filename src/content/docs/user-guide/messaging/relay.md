---
sidebar_position: 30
title: "Hermes Relay"
description: "通过 connector 连接 Hermes 到 messaging platforms，connector 持有 platform credentials —— enrollment、capabilities、config 和 troubleshooting"
---

# Hermes Relay (Connector)

:::warning[Experimental]
Relay 是 **experimental**。wire contract、auth scheme 和 configuration 在系统 being validated 期间 may change without deprecation cycle。
:::

Hermes Relay 不是 chat platform 本身 —— 它是 **connector system**，让你的 gateway front one or more real messaging platforms（Discord、Telegram、Slack、WhatsApp、…）**without holding any platform credentials**。一个 separate service，_connector_，owns platform bot tokens 和 sockets。你的 gateway **out** dials connector over a single authenticated WebSocket， receives capability descriptor at handshake，然后 exchanges normalized message events（inbound）and actions（outbound）over that socket。

Key properties：

- **Outbound-only networking.** Gateway never opens inbound port。Inbound messages ride back down same WebSocket gateway dialed，因此 relay works behind NAT and on hosts with no public IP。
- **No platform secrets on the gateway.** Bot tokens live on connector。Auth-gated platform media URLs re-hosted connector-side，因此 platform credentials never cross wire。
- **Platform-agnostic.** Gateway learns what fronted platform can do（message length limits、markdown dialect、edit/thread/streaming support 和 exact set of supported operations）from handshake descriptor，not from hardcoded platform logic。

formal gateway ⇄ connector interface lives in repository at `docs/relay-connector-contract.md`。

## When to use Relay

Relay 用于 deployments where a hosted or shared connector service manages platform side —— 例如 multi-tenant hosting where one shared bot fronts many users' agents，或 setups where you don't want bot tokens on gateway machine。若你 run your own bots directly，use native platform adapters（[Telegram](./telegram.md)、[Discord](./discord.md) 等）instead。

## Enrollment

self-hosted gateway authenticates to connector with per-gateway secret。`hermes gateway enroll` redeems a **single-use enrollment token**（minted by connector when tenant's route provisioned and delivered with gateway config）for that secret：

```bash
hermes gateway enroll \
  --token <enrollment-token> \
  --connector-url wss://connector.example.com/relay
```

What it does：

1. Resolves fresh Nous Portal access token from existing login（`~/.hermes/auth.json`）—— proves which Nous org（tenant）you own。If `gateway.idp.token_url` configured，your own IdP used instead（air-gapped / self-hosted-IdP path，no Nous Portal involved）：with `client_id`/`client_secret` configured performs generic OAuth2 client-credentials grant；with neither configured URL treated as ambient token endpoint（plain GET whose response body is token — metadata-server pattern，例如 Domino's `$DOMINO_API_PROXY/access-token`）。Configuring only one of two credentials 是 an error。
2. POSTs enrollment token and gateway id to connector's `/relay/enroll` endpoint over TLS。
3. Connector verifies token（signature、single-use、tenant match），mints per-gateway secret plus per-tenant delivery key，returns them once。
4. Persists credentials into `~/.hermes/.env`：`GATEWAY_RELAY_ID`、`GATEWAY_RELAY_SECRET`、`GATEWAY_RELAY_DELIVERY_KEY`（plus `GATEWAY_RELAY_URL` / `GATEWAY_RELAY_WAKE_URL` when supplied）。

Restart gateway afterwards to pick up new environment。

Flags：

| Flag              | Description                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--token`         | The single-use enrollment token。Also settable via `GATEWAY_RELAY_ENROLL_TOKEN`。                                                                                                                                                            |
| `--connector-url` | Connector base or relay URL（`wss://…/relay` or `https://…`）。Also settable via `GATEWAY_RELAY_URL` or `gateway.relay_url` in `config.yaml`。                                                                                               |
| `--gateway-id`    | Stable id for this gateway instance（used for kill-switch granularity）。Defaults to `gw-<hostname>`。                                                                                                                                       |
| `--wake-url`      | Optional reachable URL connector pokes（payload-free GET）to wake this gateway when buffered work arrives while idle。Persisted as `GATEWAY_RELAY_WAKE_URL`。Without it gateway still drains buffered messages whenever it next reconnects。 |

:::note[Managed installs]
`hermes gateway enroll` refuses to run in managed/hosted installs — there hosting platform provisions relay secret directly into container environment。
:::

## Configuration

Relay activates when connector relay URL configured。To keep an agent off relay even when deployment injects URL，disable platform in `config.yaml`：

```yaml
platforms:
  relay:
    enabled: false
```

- **Explicit disable wins.** With `enabled: false` gateway does not resolve identity token、provision or rewrite `GATEWAY_RELAY_*` credentials、register relay adapter or send relevance policy — even with `gateway.relay_url` or `GATEWAY_RELAY_URL` set。Native messaging adapters connect as if no relay URL present，and cron delivery treats no platform as relay-fronted。
- **Omitting `enabled` keeps URL-based activation.** `enabled: true` still needs connector URL。`gateway.json` `enabled: false` is advisory，as for every other platform；put opt-out in `config.yaml`（user or managed）。

verdict comes from same files and merge gateway loader uses（top-level or `gateway.platforms` block，managed overlay）and applied at activation time。Restart gateway after changing it；open relay socket not torn down。`hermes gateway enroll` remains available while runtime relay disabled。

connector URL must use `wss://` or `https://`。Plaintext `ws://` and `http://` accepted only for connector on same machine（loopback address such as `localhost`、`127.0.0.1` or `::1`），and those requests skip any configured HTTP proxy。For any other host，`hermes gateway enroll` stops with error，and gateway skips self-provisioning、relevance policy and authenticated WebSocket dial，because each would send token or relay secret unencrypted。Connector redirect to such plaintext URL refused same way。

| Setting                                                     | Where                  | Meaning                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GATEWAY_RELAY_URL`                                         | env (`~/.hermes/.env`) | Connector relay WebSocket URL。Enables relay unless explicitly disabled in platform configuration。                                                                                                                                                                           |
| `gateway.relay_url`                                         | `config.yaml`          | Same as above，config-file form（env takes precedence）。                                                                                                                                                                                                                     |
| `GATEWAY_RELAY_ID`                                          | env                    | This gateway instance's id（written by `enroll`）。                                                                                                                                                                                                                           |
| `GATEWAY_RELAY_SECRET`                                      | env                    | Per-gateway secret authenticating WebSocket upgrade（written by `enroll`）。                                                                                                                                                                                                  |
| `GATEWAY_RELAY_DELIVERY_KEY`                                | env                    | Per-tenant delivery key（written by `enroll`；retained for forward-compat）。                                                                                                                                                                                                 |
| `GATEWAY_RELAY_WAKE_URL` / `gateway.relay_wake_url`         | env / `config.yaml`    | Optional wake-poke target for idle/suspended gateways。                                                                                                                                                                                                                       |
| `GATEWAY_RELAY_DISPLAY_NAME` / `gateway.relay_display_name` | env / `config.yaml`    | Name connector shows for this gateway。Defaults to skin's agent name。                                                                                                                                                                                                        |
| `GATEWAY_RELAY_PLATFORMS`                                   | env                    | Comma-separated list of platforms this gateway fronts over one connection（e.g. `discord,telegram`）。Usually stamped by deployment/orchestrator。                                                                                                                            |
| `GATEWAY_RELAY_BOT_IDS`                                     | env                    | JSON map of per-platform bot identities，e.g. `{\"discord\": {\"botId\": \"…\"}}`。Paired with `GATEWAY_RELAY_PLATFORMS`。                                                                                                                                                    |
| `gateway.idp.token_url`                                     | `config.yaml`          | When set，enrollment/provisioning authenticates against your own IdP instead of Nous Portal：OAuth2 client-credentials when `gateway.idp.client_id`/`client_secret` also set；otherwise ambient token endpoint（plain GET returning token，raw or `{\"access_token\": …}`）。 |

## Supported capabilities

What actually works over relay connection negotiated at handshake：connector advertises `supported_ops` list，gateway only uses operation connector explicitly advertises（older connectors fall back to legacy `send`/`edit`/`typing`/`follow_up` set）。Per-platform capability flags（edit-based streaming、threads、draft streaming、markdown dialect、message length limit）also come from handshake descriptor。Subject to that negotiation，relay supports：

- **Text messages and streaming** — sends、replies 和 progressive edit-based streaming when fronted platform supports message editing；otherwise output degrades to one message per segment。
- **Media, both directions** — outbound images、voice、audio、video 和 documents uploaded to connector（or referenced by public URL）and delivered through each platform's native upload lane，with captions。Inbound attachments localized to files for agent；auth-gated platform URLs re-hosted connector-side so platform credentials never reach gateway。Media re-hosts capped at 25 MB and expire（~1 hour）。
- **Native interactive prompts** — exec approvals、confirmations 和 clarify questions render with **native platform controls**（Discord buttons、Telegram inline keyboards、Slack Block Kit actions、WhatsApp button/list messages）instead of numbered-text fallbacks。Button presses come back as authenticated prompt responses from actual clicking user，因此 gateway's authorization gates apply exactly as to typed reply。Prompt expiry enforced gateway-side。
- **Reaction ack lifecycle** — bot's processing-status reactions（👀 while working、✅/❌ on completion）work over relay。Reactions best-effort：failed reaction never fails turn。
- **Thread lifecycle** — creating handoff threads and renaming threads（including LLM-titled semantic renames）through platform-abstract `thread_create` / `thread_rename` operations，with no-clobber guard so human's manual rename wins。Availability depends on platform（e.g. Slack threads can't be renamed；WhatsApp has no threads）。
- **Typing indicators** — gateway egresses typing（and stop-typing）through connector while processing。
- **Chat metadata** — `get_chat_info` lookups proxied to connector when advertised。
- **Buffered delivery and wake** — when gateway goes idle or disconnects，connector buffers inbound messages durably and replays them in order on reconnect（ack-gated，no loss or duplication）。If wake URL registered，connector pokes it when buffered work arrives for sleeping gateway。

Multi-platform fronting supported：one gateway can front several platforms（e.g. Discord _and_ Telegram）over single relay connection，with each outbound message tagged for platform it targets。

## Troubleshooting

**Enrollment fails with 401** — connector could not verify identity token。Re-login with `hermes auth add nous`（or `hermes setup`）and retry。

**Enrollment fails with 403** — enrollment token invalid、expired、already used，or belongs to different tenant。Enrollment tokens single-use；request fresh one from whoever provisioned tenant route。

**"Could not reach the connector"** — check connector URL。You can paste either `wss://…/relay` dial URL or `https://…` base URL；CLI maps between them automatically。

**`enroll` refuses to run** — you are in managed/hosted install，where relay secret provisioned by hosting platform。Self-enrollment only for self-hosted gateways。

**Relay platform shows as disabled after it previously worked** — WebSocket close with code 4401 _after_ successful handshake means gateway's secret was revoked（e.g. instance deprovisioned）。Gateway deliberately stops reconnecting and reports relay as disabled rather than retrying。4401 _before_ any successful handshake treated as transient not-yet-provisioned race and retried normally。

**Nothing changed after enrolling** — gateway reads `GATEWAY_RELAY_*` at startup。Restart it（`hermes gateway restart`）。

**Inbound attachments are missing and log says a `/relay/media/` URL "is not on the relay origin"** — gateway sends bearer only to origin of `GATEWAY_RELAY_URL`，but connector mints re-host URLs from its `PUBLIC_BASE_URL`。Point both at same scheme、host and port。

**A feature (buttons, media, threads…) silently degrades to plain text** — connector for your platform did not advertise that operation in handshake `supported_ops`。Gateway intentionally falls back to text behavior rather than sending op connector can't handle。
