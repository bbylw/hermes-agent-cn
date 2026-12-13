---
sidebar_position: 4
title: "Remote Config"
description: "Serve each agent's config from the config plane instead of config.yaml"
---

# Remote Config

**Remote config mode** 替换 `config.yaml` with config plane：each agent's config 是 plane resolve for this Hermes instance 与 that agent 的 document。plane layers it from global、tenant、group、owner 与 instance settings，with agent's own settings last。Administrators can lock keys at upper level，且 agent cannot change locked key。

Remote config 是 for fleet deployments，例如 Hermes Cloud。single machine with one user 应 keep `config.yaml`。

## Turning it on

Set following in environment、in `~/.hermes/.env`，或 in managed `/etc/hermes/.env`（which wins over other two）。`config.yaml` 中的 value cannot select backend，because backend 是 what serves config。

| Variable                       | Meaning                                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `HERMES_CONFIG_BACKEND=remote` | Use config plane instead of `config.yaml`（default `file`）。                                               |
| `HERMES_CONFIG_INSTANCE_ID`    | This agent's id in plane。Hermes Cloud sets it；on-prem operator sets it when registering agent。Required。 |
| `HERMES_CONFIG_REMOTE_URL`     | plane's base URL（default `https://config-config.nousresearch.com`）。                                      |

agent authenticates as itself：

- **Hermes Cloud**：agent's `auth.json` 中的 Nous access token。
- **On-prem**：OAuth2 client-credentials token from your identity provider，configured in `.env` with `GATEWAY_RELAY_IDP_TOKEN_URL`、`GATEWAY_RELAY_IDP_CLIENT_ID`、`GATEWAY_RELAY_IDP_CLIENT_SECRET`，且 optionally `GATEWAY_RELAY_IDP_SCOPE`。

这些 values，与上面 `HERMES_CONFIG_*` variables，must come from `auth.json`、`.env` file（agent's、Hermes command loads 的 project `.env`，或 managed one）、或 process environment。如果 `secrets:` source（1Password、Bitwarden、command）supplies any of them，Hermes refuses to start。same holds for `HERMES_PORTAL_BASE_URL`、`NOUS_PORTAL_BASE_URL` 与 `HERMES_SHARED_AUTH_DIR`（they decide where Cloud token is read 与 sent）。multi-agent process（gateway、dashboard）that serves an agent whose `secrets:` source supplies one of these names refuses to serve that agent。

Hermes process started for another agent（`hermes -p <name>` worker、agent's cron job 或 chat child）keeps `HERMES_CONFIG_*` deployment of process that started it，so it reads that agent's config from plane too。It does not inherit plane credential：on-prem，put `GATEWAY_RELAY_IDP_*` values where every agent reads them（managed `/etc/hermes/.env`）或 in each agent's `.env`。Without one，process exits with error rather than read local file。

## What changes

- **Startup fetches config and fails closed。** Every Hermes process（gateway、dashboard、CLI、terminal children）fetches its agent's config when it loads `.env`。If plane cannot be reached after about 30 seconds of retries，或 refuses agent，process exits with error。It never falls back to local file 或 defaults。
- **No local config file。** `config.yaml` neither read nor written，且 no local cache。running process keeps config it last fetched in memory。If plane becomes unreachable while Hermes runs，process keeps its in-memory config 且 retries on next poll。
- **Changes arrive by polling。** Each process checks for changes every 5 minutes。change made in plane reaches running agent within one interval。
- **Writes go to the agent's own level。** `hermes config set`、`/model`、dashboard 与 every other config writer send only keys that changed，guarded against concurrent edits。If another process changed agent's config meanwhile，Hermes re-reads it 且 applies only its own change on top，never undoing other one。Removing a key removes it from agent level only：if upper level also sets it，that value still applies，且 Hermes warns you。
- **Locked keys are refused。** `hermes config set`（以及 TUI 或 desktop app 中 changed 的 any setting，including prompt、reasoning display 与 details-mode settings）on locked key reports which level locks it 并 changes nothing。When whole document saved，locked keys left out，且 Hermes prints note listing them。
- **Secrets stay out of the plane。** secret-shaped key such as `api_key` accepts only `${VAR}` reference，never secret itself。Put value in `.env` 或 secret source 并 set reference：

  ```bash
  hermes config set model.api_key '${OPENROUTER_API_KEY}'
  ```

- **`secrets:` comes from the plane** like any other key，so administrators can centrally manage 与 lock secret-source settings。
- **Schema migrations run in memory。** document written by older Hermes migrated when read，且 result not written back。later write from newer Hermes keeps agent's stored schema version unless data already current，so every later reader still migrates it。These in-memory migrations change only config document：steps that also tidy local files（removing retired section from `SOUL.md`、clearing old values from `.env`）do not run in remote mode。For same reason，setting value that one of those migrations rewrites（for example `compression.threshold_tokens: 256000`，old default，on agent stored at older schema）is refused with message naming key：it would be saved then never read back。
- **Unknown keys** in fetched document ignored with warning，for example key added by newer Hermes。

## Managed scope

`/etc/hermes/config.yaml`（见 [Managed Scope](./managed-scope.md)）在 remote mode **ignored**：config 与 locks come only from plane。Hermes warns at startup，且 `hermes doctor` flags file。managed `/etc/hermes/.env` still applies。

## Commands that work on the config file

这些 commands copy 或 edit `config.yaml` 且 refused in remote mode：

- `hermes config edit`（use `hermes config set` instead）
- agent clone、agent rename（plane keeps agent's settings under its name）、agent distribution install
- `hermes backup`、`hermes import` 与 snapshot restore
- `hermes gateway --config <file>`

`hermes doctor` reports backend instead of file：plane URL、agent、agent level's version、number of locks 与 when config last fetched。
