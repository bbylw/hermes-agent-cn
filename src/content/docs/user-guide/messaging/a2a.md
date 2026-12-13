# A2A (Agent-to-Agent)

[A2A](https://a2a-protocol.org) 是 open Agent2Agent protocol（v1.0，stewarded by Linux Foundation）for communication between independent AI agents。Hermes A2A plugin works in **both directions**：your agent 可以 call other A2A agents as tools，and other agents 可以 send tasks to your Hermes over HTTP。

It interoperates with any A2A-compliant peer —— another Hermes、LangChain、CrewAI、Google ADK agents 或 anything built on official `a2a-sdk`。

## When to use A2A

- **Hermes ↔ Hermes across machines** —— 让 desktop agent hand tasks to Hermes on server，或 vice versa，each with own memory、tools 和 credentials。
- **Delegating to specialist agents** —— peer that advertises `web_search`/`research`/`coding` skills on its Agent Card 可 discovered and called mid-conversation。
- **Being a callable service** —— expose your Hermes so other frameworks' agents 可 send tasks。

When you want multiple agents on **same machine**，prefer [delegation](../features/delegation.md)（in-process subagents）or [kanban board](../features/kanban.md)（durable multi-agent work queue）—— A2A 是 for crossing process/machine/framework boundaries。

## Enable

```bash
hermes gateway setup      # pick A2A
```

或 in `~/.hermes/config.yaml`:

```yaml
gateway:
  platforms:
    a2a:
      enabled: true
      extra:
        port: 9900
```

Outbound client tools ship as `a2a` toolset，**off by default** —— enable it per platform：

```bash
hermes tools enable a2a --platform cli        # CLI/TUI sessions
hermes tools enable a2a --platform telegram   # or any messaging platform
hermes tools enable a2a --platform a2a        # let inbound A2A tasks call peers (agent chaining)
```

tools available in every process type —— CLI、TUI、gateway 和 cron —— without inbound platform needing enabled。

## Outbound: calling other agents

With `a2a` toolset enabled，agent gets：

| Tool                                          | What it does                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------- |
| `a2a_discover(url)`                           | Fetch and summarize peer's Agent Card                                           |
| `a2a_call(agent, message, context_id?)`       | Send task，get reply；multi-turn via `context_id`                               |
| `a2a_list()`                                  | Configured peers、saved conversations、metrics                                  |
| `a2a_history(context_id)`                     | Recall persisted A2A conversation                                               |
| `a2a_orchestrate(capability, message, mode?)` | Fan task out to every peer advertising a capability（`all` / `first` / `best`） |

Configure known peers in `config.yaml`:

```yaml
a2a_agents:
  researcher:
    url: "http://research-box.local:9900"
    auth: { type: bearer, token: "..." }
    timeout: 120
    capabilities: [web_search, research]
```

Then just ask: _“Ask the researcher agent to summarize today's arXiv postings.”_ Direct URLs work too —— `a2a_call` accepts any A2A endpoint。

## Inbound: being callable

With platform enabled，Hermes serves：

- **Agent Card** at `GET /.well-known/agent-card.json`（canonical v1.0 path；legacy `agent.json` also answers）—— advertises agent's name、skills（derived from enabled toolsets）and auth requirements。
- **JSON-RPC 2.0** at `POST /` —— canonical v1.0 methods（`SendMessage`、`SendStreamingMessage`、`GetTask`、`ListTasks`、`CancelTask`、`SubscribeToTask`、push-notification config CRUD）plus pre-1.0 path-style aliases（`message/send`、…）。
- **SSE streaming** for `SendStreamingMessage`，with spec-correct JSON-RPC-enveloped frames。
- **Push notifications**（webhooks）for long-running tasks，HMAC-SHA256 signed。

Inbound tasks injected into **live gateway session** —— same agent、memory 和 tools that serve your other channels —— final reply returned to caller as task result。Conversations keyed by A2A `contextId`，因此 peer can hold multi-turn exchange。Caller-supplied `contextId` may contain only ASCII letters、digits、`-` and `_`（UUIDs and ids server hands out qualify）；any other rejected。

Interoperability verified against official Python `a2a-sdk`（card resolution、`SendMessage`、streaming）。

## Forwarded agent sessions after the ownership cutover [#forwarded-profile-sessions-after-the-ownership-cutover]

Forwarding to another local agent now submits to that agent's gateway owner；there is no fallback `hermes chat` process writing session database。New forwarded conversations retain exact agent、tenant、authenticated peer and context ID in their owner binding。

Historical forwarded sessions cannot be identified safely from titles。Old adapter used `a2a-{agent}-{sanitized-context}` and omitted peer and tenant identity。Different contexts such as `ctx/exact` and `ctx-exact`，even from different peers，could already share one transcript。Conversation JSONL log also used lossy filename and did not retain complete identity。Peer names inside user-message text are not ownership metadata。

Matching historical title therefore returns `runtime_coordination_required` rather than attaching peer to potentially unrelated history or silently starting replacement。Historical session ID、title and messages remain untouched。Generic CLI resume does not bypass this refusal。

**Automatic migration of these historical forwarded sessions is not yet supported.** Recovery needs explicit local-owner decision about exact session-to-agent/tenant/peer/context binding，particularly for already mixed transcripts。It also needs explicit launch-policy decision：historical rows can retain model and some model parameters without complete original cwd、system prompt or frozen tool/config policy。A title match or current agent configuration cannot recover information old writer never stored。There is currently no supported migration command；do not retitle or edit database rows to bypass ownership check。

## Security model

Secure by default；every widening step explicit：

- **No token ⇒ localhost only.** Server binds `127.0.0.1`。Remote exposure requires bearer token **and** explicit `A2A_HOST`。Without token it also refuses browser-originated POSTs（`Origin` header、cross-site `Sec-Fetch-Site` 或 non-JSON `Content-Type`），因此 web page open on same machine cannot send tasks。Local agents and SDKs that POST JSON unaffected，as long as on Linux they run as gateway's OS user or root（see next item）；otherwise configure token。
- **No token ⇒ your OS user only (Linux).** Every account on machine can reach `127.0.0.1`，因此 without token server on Linux accepts only connections owned by OS user running gateway（or root），and refuses one whose owner it cannot look up。Local reverse proxy running under own account（distribution `nginx`、`caddy`）refused too：configure `A2A_BEARER_TOKEN` or `A2A_PEER_TOKENS`。macOS and Windows offer no unprivileged way to see who owns local connection，there server still accepts every local caller；on machine other people log into，configure token。
- **Per-peer tokens** —— `A2A_PEER_TOKENS="alice:tok1,bob:tok2"` gives each peer own credential；authenticated name drives rate limiting、trust 和 audit，and owns its tasks and conversations：another peer gets "task not found" from `GetTask`/`CancelTask`/`SubscribeToTask`，sees none in `ListTasks`，and message naming that peer's `contextId` rejected。Callers on shared `A2A_BEARER_TOKEN`（or localhost-only mode）share one pool。Conversations logged before ownership recorded，or while no named peers configured，have no owner：once named tokens configured，first caller to send to one claims it，shared-token caller included。
- **Prompt-injection filtering** —— inbound text filtered and framed as untrusted peer input。Remote peers cannot invoke operator slash commands。
- **Outbound redaction** —— credential-shaped strings（API keys、JWTs、tokens）scrubbed from replies。
- **Audit log** —— every exchange appends to `~/.hermes/a2a_audit.jsonl`。
- **Anti-loop** —— per-context turn caps stop two agents ping-ponging forever。
- **Peer Agent Card signatures**（A2A v1.0 §8.4）—— off until set `A2A_TRUSTED_SIGNERS` to JWKS of public keys trusted。Peer card whose signature does not verify against one of them refused by `a2a_discover`、`a2a_call` and `a2a_orchestrate`。Attacker who controls card can also just drop signature，so set `A2A_REQUIRE_CARD_SIGNATURE=true` to refuse unsigned or unfetchable cards too；without it unsigned card still accepted。

## Configuration reference

| Env var                      | Default          | Meaning                                                                                                                                                     |
| ---------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A2A_PEER_TOKENS`            | _(unset)_        | Per-peer credentials `name:token,…`（preferred）                                                                                                            |
| `A2A_BEARER_TOKEN`           | _(unset)_        | Shared token；identity falls back to caller IP                                                                                                              |
| `A2A_HOST`                   | `127.0.0.1`      | Bind host —— only widens when token set。IPv6 literals such as `::1` or `::` work too，bare or bracketed (`[::1]`)                                          |
| `A2A_PORT`                   | `9900`           | Inbound port                                                                                                                                                |
| `A2A_AGENT_NAME`             | hostname-derived | Name on Agent Card                                                                                                                                          |
| `A2A_PUBLIC_URL`             | _(unset)_        | Routable URL advertised on card（reverse proxies / k8s）                                                                                                    |
| `A2A_TRUSTED_PEERS`          | _(unset)_        | Allow-list of authenticated identities                                                                                                                      |
| `A2A_ALLOW_ALL_USERS`        | `false`          | Allow any authenticated peer（dev only）                                                                                                                    |
| `A2A_RATE_LIMIT`             | `60`             | Requests/minute per identity                                                                                                                                |
| `A2A_MAX_PINGPONG_TURNS`     | `5`              | Anti-loop turn cap per context（max 20）                                                                                                                    |
| `A2A_REPLY_TIMEOUT`          | `300`            | Seconds to wait for agent's reply。Orphan-task sweep never fails task before this window elapses（floor 300s），and never while request still waiting on it |
| `A2A_TRUSTED_SIGNERS`        | _(unset)_        | JWKS（inline JSON or file path）of public keys that may sign peer's Agent Card。When set，card whose signature does not verify against one refused          |
| `A2A_REQUIRE_CARD_SIGNATURE` | `false`          | Also refuse peer whose card unsigned or cannot be fetched（calls never fall back to configured URL）                                                        |
| `A2A_PUSH_SECRET`            | bearer token     | HMAC secret for push-notification signing                                                                                                                   |
| `A2A_ADVERTISED_TOOLSETS`    | all registered   | Restrict which skills appear on Agent Card                                                                                                                  |

Behind reverse proxy or Kubernetes Service，set `A2A_PUBLIC_URL`（or rely on `X-Forwarded-Host`/`X-Forwarded-Proto`）so Agent Card advertises URL peers can actually call back。

## Quick test

```bash
# From another machine / agent:
curl http://your-host:9900/.well-known/agent-card.json

curl -X POST http://your-host:9900/ \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <token>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"SendMessage",
       "params":{"message":{"messageId":"m1","role":"ROLE_USER",
                 "parts":[{"text":"What tools do you have?"}]}}}'
```

## Troubleshooting

- **Peers can't reach card URL** — card was advertising bind address；set `A2A_PUBLIC_URL` to externally routable URL。
- **`401 Unauthorized`** — token mismatch；check `A2A_PEER_TOKENS`/`A2A_BEARER_TOKEN` on server and peer's `auth:` block。Every `A2A_PEER_TOKENS` entry must be `name:token`：bare token ignored，and value with no `name:token` pair refuses every caller unless `A2A_BEARER_TOKEN` also set（gateway log has ERROR saying which）。
- **Server won't bind non-localhost** — by design：set bearer token first，then `A2A_HOST=0.0.0.0`。
- **`403` "Host must be a loopback name…" with no token** — without token server answers only requests addressed to loopback name（`localhost`、`127.x.x.x`、`[::1]`）or `A2A_PUBLIC_URL` host，因此 web page on another hostname that resolves to your machine cannot read card or served-agent list。Call it by one of those names，set `A2A_PUBLIC_URL` to name local proxy forwards，or configure token。
- **`403` "caller runs as another OS user" with no token** — on Linux connection came from account other than gateway's（another user，or reverse proxy running as own user），or owner could not be determined（for example `/proc/net/tcp` unreadable in sandbox）。Configure `A2A_BEARER_TOKEN` or `A2A_PEER_TOKENS` and have caller send it。
- **`403` "Content-Type must be application/json" with no token** — POST had missing or non-JSON `Content-Type`（plain `curl -d` sends form type）；add `-H 'Content-Type: application/json'`。
- **`403` "browser-originated" or "cross-site request refused" with no token** — request carried `Origin` header or cross-site `Sec-Fetch-Site`，which only browsers send。Call from local script or SDK，or configure token。
- **Replies time out on long tasks** — raise `A2A_REPLY_TIMEOUT`（orphan sweep follows it，so late reply stored，not discarded），or have caller register push-notification config and poll `GetTask`。
