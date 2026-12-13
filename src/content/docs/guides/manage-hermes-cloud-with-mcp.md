---
sidebar_position: 16
title: "Manage Hermes Cloud with MCP"
description: "Connect Hermes Agent to the Nous Portal MCP server so your local agent can list, start, stop, and manage your Hermes Cloud instances conversationally"
---

# Manage Hermes Cloud with MCP

本页的 Python dependency commands 用 [PM-prepared source checkout](../reference/package-management.md#developer-workflow)。dependency change 后，reactivate checkout 并 restart Hermes。

[Hermes Cloud](https://portal.nousresearch.com/cloud) 为你跑 hosted Hermes Agent instances。通常从 [Nous Portal](../integrations/nous-portal.md) 的 `/agents` page 管理。本 guide 连接你的 **local** Hermes Agent 到 Portal 的 MCP server，以便 conversationally 管理 those cloud instances——"list my cloud agents"、"restart the stopped one"、"what's it costing me"——without leaving terminal。

这是 Nous Research hosted 的 standard [MCP](../user-guide/features/mcp.md) server，gated by same OAuth login 你 already 用 for Portal。一旦连接，Hermes gets two tools 它可 on your behalf 调用。

## What you can do with it

一旦连接，model 可 on your Hermes Cloud org 调用这些：

| Ask for…                                 | Under the hood                      |
| ---------------------------------------- | ----------------------------------- |
| "List my cloud agents"                   | `agents` (list)                     |
| "What's the status of `<name>`?"         | `agents` (get / status)             |
| "Roughly what is this instance costing?" | `agents` (cost_estimate)            |
| "Start / stop / restart `<name>`"        | `agent` (start / stop / restart)    |
| "Spin up a new instance called `<name>`" | `agent` (create)                    |
| "Destroy `<name>`"                       | `agent` (destroy)                   |
| "Update the env / image on `<name>`"     | `agent` (update_env / update_image) |

Every call runs against **your** org with your Portal identity，且 membership re-checked on each call——connection 只能 touch instances 你 already control from web UI。

## Prerequisites

- [Nous Portal](../integrations/nous-portal.md) account with [Hermes Cloud](https://portal.nousresearch.com/cloud) access（at least one instance，或 ability to create one）。
- MCP support installed。如果你用 standard install script 它 already there；otherwise：

  ```bash
  cd ~/.hermes/hermes-agent
  python -c "import pm; pm.sync_venv(['mcp'], explicit=True)"
  ```

你 **不** 需要 separate API key 或 client secret——server 用 OAuth with PKCE，login 是 browser round-trip。

## Step 1: add the server

```bash
hermes mcp add --url https://portal.nousresearch.com/mcp --auth oauth hermes-cloud
```

`--auth oauth` tells Hermes 这是 OAuth-protected HTTP server。On first connect Hermes：

1. Discovers server's OAuth endpoints automatically（RFC 9728 / 8414 metadata）。
2. Registers itself as client（RFC 7591 Dynamic Client Registration）——no secret to copy。
3. Opens your browser to Portal to sign in and authorize。
4. Stores resulting token under `~/.hermes/mcp-tokens/` 并 reuses it（refresh automatic）。

### Choosing an organization

如果你的 Portal account 属于 **more than one organization**，browser 在 authorization 时 shows **org picker**——pick which org 这个 connection 应管理。choice made once，在 browser；nothing to pass on command line。Single-org accounts skip this step 并 bind automatically。

如果你 ever 需 point connection 到 different org，remove 并 re-add server（`hermes mcp remove hermes-cloud`，然后 add command），并 pick other org in browser。

## Step 2: verify it connected

```bash
hermes mcp test hermes-cloud
```

然后 start（或 reload）session：

```bash
hermes chat
```

```text
/reload mcp
```

Ask read-only question to confirm tools live：

```text
List my Hermes Cloud agents and their current status.
```

You 应 get back same instances 你 see on Portal 的 `/agents` page。

## Step 3: use it

Read-only questions always safe：

```text
Which of my cloud agents is currently running, and roughly what is each one costing?
```

Lifecycle actions map to plain requests：

```text
Restart the instance called research-bot.
```

```text
Create a new Hermes Cloud instance named scratch, then tell me when it's ready.
```

Hermes reports what each tool returned——instance list、new status、created instance's details——so you 可 confirm action landed。

## Configuration

After `hermes mcp add`，server lives in `~/.hermes/config.yaml`：

```yaml
mcp_servers:
  hermes-cloud:
    url: "https://portal.nousresearch.com/mcp"
    auth: oauth
```

No credentials go in `config.yaml`——OAuth token kept separately under `~/.hermes/mcp-tokens/`，same way Portal refresh token stays out of config。

### Limiting the tool surface

Server exposes both read（`agents`）与 mutating（`agent`）tools。如果你 want connection **read-only**——list 与 inspect，but never start/stop/create/destroy——restrict to `agents` tool：

```yaml
mcp_servers:
  hermes-cloud:
    url: "https://portal.nousresearch.com/mcp"
    auth: oauth
    tools:
      include: [agents]
```

Run `/reload mcp` after changing config。full filtering model（`include`/`exclude`、`prompts`、`resources`）见 [Use MCP with Hermes](./use-mcp-with-hermes.md)。

## Troubleshooting

### The browser shows an org picker and I'm not sure which to choose

你 belong to multiple Portal organizations。Pick org whose Hermes Cloud instances 你 want manage from this connection。unsure 时，it's org that owns instances 你 see on Portal `/agents` page。可 re-choose later by removing and re-adding server。

### "invalid_client" or "unknown client" on connect

Stored client registration no longer matches server（for example，你 previously connected to different environment）。Clear this server's cached OAuth state 并 re-add it：

```bash
hermes mcp remove hermes-cloud
rm -f ~/.hermes/mcp-tokens/hermes-cloud.*
hermes mcp add --url https://portal.nousresearch.com/mcp --auth oauth hermes-cloud
```

### The tools aren't showing up after adding the server

Reload MCP inside session 并 re-check：

```text
/reload mcp
```

```text
Tell me which MCP-backed tools are available right now.
```

如果 still missing，run `hermes mcp test hermes-cloud` to see connection error directly。

### It asks me to log in again

OAuth tokens refresh automatically，but if Portal invalidates your session（password change、revoke、expiry）next call asks you re-authorize。Re-run `hermes mcp add` command——browser flow re-mints token。

### Headless / SSH / remote host

OAuth browser callback runs on machine where Hermes is running。remote host 上，forward loopback port over SSH——same pattern as any other OAuth login。见 [OAuth over SSH / Remote Hosts](./oauth-over-ssh.md)。

## See also

- **[Nous Portal](../integrations/nous-portal.md)** — subscription、models 与 Tool Gateway behind same login
- **[Use MCP with Hermes](./use-mcp-with-hermes.md)** — connecting and filtering MCP servers in general
- **[MCP feature overview](../user-guide/features/mcp.md)** — what MCP is and how Hermes uses it
- **[MCP configuration reference](../reference/mcp-config-reference.md)** — every `mcp_servers` field，including `auth: oauth`
- **[OAuth over SSH](./oauth-over-ssh.md)** — logging in from remote or browser-only environments
