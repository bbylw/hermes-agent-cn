---
title: Classic gateway client
description: How hermes chat / --cli attach to the gateway authority
---

# Classic gateway client (initial migration)

Normal `hermes --cli`、`hermes chat`、`hermes chat -q '…' -Q` 与 top-level `hermes -z '…'` use gateway authority。Direct `cli.main` chat launches also hand off before constructing local agent。Local bootstrap uses canonical ensure lifecycle 与 single-use private control ticket，not service installation。Explicit `HERMES_TUI_GATEWAY_URL` remains remote-only：failed connection 或 authentication never launches local replacement。

`hermes profile create` uses same dial（`hermes_cli/profile_provision_gateway.py`）：a ready owner for terminal's agent（discovery only，never started for this）或 URL's gateway runs `profiles.create` in connection's agent 并 returns receipt CLI prints（`report`）。With no owner，或 local one that predates those fields（`-32601` / `4000`），CLI creates in-process；a URL's gateway is never replaced by local create。A refused create keeps its type（`error.data.type`）；a socket lost after request sent，or reply without complete receipt，is reported as unknown，never retried。`~/.local/bin` wrapper written by CLI，never by gateway，且 only when agent gateway made is directory `-p <name>` selects on this machine（loopback URL alone is not enough：tunnel 或 container can serve another home）。

Client prints persisted `Session:` ID to stderr。Resume with `hermes --cli chat --resume ID`。Input admitted with fresh `input_id`；events and final replies come from authority。`/quit`、`/exit`、`/detach`、EOF and closing terminal detach only。`/stop` sends execution-generation-fenced interrupt。Pending approvals display `/approve ID once|deny|…`；clarification uses `/answer ID TEXT`。Client uses displayed prompt ID 与其 captured generation，not locally reconstructed waiter。`/discard ID` acknowledges admission lost across owner restart（`prompt.resolve_unknown`）。`/branch [title]`、`/model <model> [--provider name]` 与 `/compress [here [N] | <focus>] [--preview]` are revision-fenced `session.mutate` operations（`hermes_cli/gateway_mutations.py`）；`/yolo [on|off]` toggles this session's approval bypass on owner（`config.set` key `yolo`）。`/title [name]`（`session.mutate rename`）、`/undo [N]` 与 `/retry`（`session.mutate rewind`；`/undo` puts removed message back in composer）、`/new [title]` / `/reset`（`session.create` with this session's frozen launch request）、`/usage`（owner's report plus last committed turn）与 `/tools`（launch toolsets）run in view（`hermes_cli/gateway_chat_commands.py`）。Every other command goes to owner as `slash.exec`：reviewed reads run there 与 rest print `/x is not available on the shared gateway yet` with link to [command parity table](gateway-command-parity.md)，which lists what every local client does with every command。

One-shot stdout ends with final reply。Without `-Q`，resumed session first prints stored history（`user:` / `assistant:` lines），reply followed by `Resume this session with:` block（see Launch options）；`-Q` prints reply alone。Exit status is 0 for completed admission，1 for failed execution/connection，2 for unsupported frontend options，3 for pending control that requires interactive reattachment 或 turn lost in gateway crash（clear it with `hermes sessions discard <id> --yes`），and 130 for keyboard detach。Pending control does not imply cancellation。`-z` no longer implicitly bypasses approval policy。

## Launch options

Gateway advertises accepted creation parameters through `runtime.describe`（`session_create.parameters`，from `gateway.session_policy.CREATE_FIELDS`）。Client sends creation option only when advertised；requested option older gateway does not advertise is refused（`Gateway does not support creation options: …`）。Caller cwd sent when advertised；old gateway lacking cwd support prints warning it uses configured execution directory，while explicit `--in` rejects。Resume may repeat exact creation flags session frozen with（scripts re-run one command line）；any flag that would change frozen route rejects。

**Accepted and frozen into session at creation**（`_POLICY` in `hermes_cli/gateway_chat.py`）：`--model`、`--provider`、`--base-url`、`--api-key`（memory-only，never persisted）、`--reasoning`、`--toolsets`、`--max-turns`、`--skills`（rendered once into frozen prompt）、`--checkpoints`、`--yolo`、`--accept-hooks`（also `HERMES_ACCEPT_HOOKS=1`）、`--pass-session-id`、`--ignore-rules`、`--ignore-user-config` 与 `--safe-mode`（both need explicit `--model`；safe mode runs turn in isolated worker that never reads agent）。Also accepted：`--source <label>`、`--resume <id-or-title>`、`-c <title>`、`-c <title> --create-if-missing`、`--in <dir>`、`--query-file`、`--format stream-json`、`-z ... --usage-file`、bare `-c`（this terminal's breadcrumb session，else most recent CLI session）、`--resume latest`（most recent CLI session，this workspace first；both resolved by owner，`session.resume latest='cli'`）and `--list-tools` / `--list-toolsets`（print catalog and exit；no session）。`chat -q` without `-Q` ends with main's `Resume this session with: hermes --resume <id>` block。

**Refused with exit 2**（`_UNSUPPORTED` plus selection checks in `validate_options`）；error names where each capability lives now：

| Option                                    | Why                                                               | Use instead                                                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `-w` / `--worktree`                       | Worktree creation is launcher-side step authority does not expose | `hermes --tui -w`                                                                                                     |
| `--image`                                 | No client-side attachment staging on this path                    | attach in `hermes --tui` or Desktop                                                                                   |
| `--run-budget`                            | No per-launch run budget in creation contract                     | `agent.run_budget_seconds` in config.yaml                                                                             |
| `-v` / `--verbose`                        | Display-only；client has no verbose renderer                      | `hermes logs --follow`（refusal also names `hermes chat --tui -v`，whose canonical Ink path does not yet carry flag） |
| `--no-restore-cwd`                        | Gateway keeps session's frozen cwd                                | `--in <dir>`                                                                                                          |
| `--create-if-missing` without `-c <name>` | Nothing to create by name                                         | `-c <name> --create-if-missing`                                                                                       |

`--compact` is not a `hermes chat` option（argparse rejects it）；direct `cli.main` hand-off refuses it and names `display.compact`。

## Current parity limits — not full classic CLI parity

Full legacy presentation、slash registry parity、interactive history editing、auto-reconnect、lost-ACK durable client journals、remote login bootstrap、cold-owner resume and native Windows/macOS QA remain outstanding。Client preserves explicit remote URL's existing authentication mechanism；it does not acquire or mint remote credentials。

`tests/hermes_cli/test_gateway_chat_native.py` exercises native tmux/PTY classic fresh input、detach、persisted-ID resume and one-shot through ordinary daemon with loopback model，isolated HOME/HERMES_HOME and caller cwd。Constructor instrumentation records no client AIAgent、writable session store or GatewayRunner。Test also denies invalid approval choice，then reconnects and consents before real terminal effect on owned fixture。Stale-control/active-Stop native coverage and native clarify interaction remain separate acceptance work。

For two-checkout compatibility testing，load narrowly scoped pytest option plugin and specify disposable gateway peer's checkout（normal runner's hermetic environment deliberately removes arbitrary environment overrides）：

```sh
scripts/run_tests.sh -j 1 --file-retries 0 tests/hermes_cli/test_gateway_chat_native.py \
  -p tests.hermes_cli.gateway_client_options --client-test-runtime-root=/path/to/runtime-checkout
```

Receipt explicitly reports `caller_cwd_effect_verified`。On cwd-capable runtime native client submits model/toolsets/cwd 且 real terminal writes its actual execution directory into owned temporary receipt。On older runtime，explicit `--in` must reject without that effect。Do not count latter as cwd parity。Both client and daemon use isolated test homes；this option does not install service or alter selected checkout。
