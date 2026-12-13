---
title: "Switching to a Source Install"
description: "Run a separate source checkout without overwriting packaged files or losing track of user data"
---

# Switching to a source install

source checkout 与 packaged app 是 separate installations。bundled app 继续用 its own payload；它不 adopt 附近 checkout。用 source-built desktop 当你想 GUI run modified code。

User data 通常 live outside application：

| Host                      | Default data location                |
| ------------------------- | ------------------------------------ |
| Linux, macOS, WSL, Termux | `~/.hermes/`                         |
| Native Windows            | `%LOCALAPPDATA%\hermes\`             |
| Official Docker container | `/opt/data/`, mapped to host storage |

`HERMES_HOME` 与 selected agent 可 override these defaults。change installations 前 record actual source 与 destination homes。

## 1. Back up and stop the old runtime

从 existing installation，run：

```bash
hermes backup
hermes gateway status
```

Keep backup outside any directory 你 plan to remove。Backups 可 contain credentials，protect accordingly。

handoff 前 quit desktop 与 stop 你 own 的 gateways/services。Desktop quit 与 `hermes gateway stop` 是 different operations：quit app 不 necessarily stop independently managed messaging gateway。

per-agent gateway lock 防止 duplicate gateways。Session locks 与 SQLite concurrency 是 separate concerns；启动 second process 不 itself switch SQLite journal mode。handoff 时，避免 mixed code versions 写 same home while either version performs migrations。

## 2. Clone an independent checkout

```bash
git clone https://github.com/NousResearch/hermes-agent.git
cd hermes-agent
```

development 时，clone your fork 并 add canonical repository as `upstream`。prepare dependencies 前 select branch 或 commit。不要 clone into signed app package 或 overwrite packaged runtime。

## 3. Prepare the source runtime

读 [developer workflow](../reference/package-management.md#developer-workflow) 了解 native build prerequisites 与 current bootstrap limitations。prepare 前 select intended `HERMES_HOME`，然后 activate。Activation runs bootstrap itself：

```bash
source ./activate
hermes --version
```

Native Windows 用 PowerShell：

```powershell
. .\activate.ps1
hermes --version
```

bootstrap 从 `pm/lock.json` 读 tool pins 并 delegate installation 到 PM。Current first-party code 跑 on Python 3.14。更宽的 `>=3.11,<3.15` package metadata 仅让 older installs run updater before PM switches them 到 3.14；不是 runtime support range。source default 是 `all` extra，不是 desktop bundle 的 `--all-extras`。

Activation composes installed tool environment 并 define `hermes` as this worktree's CLI。function hides older `hermes` command 或 MSIX alias 并 refuses outside worktree。`deactivate` restore shell environment 并 removes function when you finish。

test dependencies 与 manual environments 用 [development setup](../developer-guide/contributing.md)。selected Python generations 与 writable tool storage 见 [Package management](../reference/package-management.md)。

要 build source desktop，从 prepared checkout run `hermes desktop`。打开 old packaged app 仍 starts its packaged backend。

## 4. Select data deliberately

normal use on same host，select same `HERMES_HOME` 与 agent as previous installation。development 时，separate home 更安全，因为 new code 可 migrate stored data。

POSIX example：

```bash
export HERMES_HOME="$HOME/hermes-source-data"
hermes setup
hermes
```

PowerShell example：

```powershell
$env:HERMES_HOME = Join-Path $HOME 'hermes-source-data'
hermes setup
hermes
```

如果 prepare PM state 后 change home，run bootstrap for that home before relying on its selected dependencies。不要 assume changing environment variable moves data 或 copies runtime state。

To build source desktop，从 prepared checkout run `hermes desktop`。打开 old packaged app 仍 starts its packaged backend。

## Docker users

`/opt/data` 是 container path，不 necessarily usable host path。bind mount 用 host-side directory 作为 source process 的 `HERMES_HOME`。named volume 或 Docker Desktop VM storage，先 stop old gateway。然后 export/import backup 或 copy data through controlled mount。检查 destination 的 ownership 与 permissions。

local `docker build -t hermes-agent .` 产生 another image-managed install。它不 turn running container 成 self-updating source checkout。用 that image recreate container。见 [Docker](./docker.md)。

## Nix and Termux users

local `nix run .` 仍跑 Nix-owned derivation。其 package files remain immutable，updates stay with Nix。用 `nix develop` for development shell，或在 host supports 时用 above source procedure。

Termux distribution 是 bionic APT package。desktop/server source bootstrap 不是其 supported development 或 repair route。package 与 build boundaries 见 [Termux guide](../getting-started/termux.md)。

## Switch back without assuming a downgrade is safe

stop source runtime，leave its activation，open packaged app。use `hermes` 前 inspect which CLI command resolves：

```bash
command -v hermes
```

Windows 用 `Get-Command hermes -All`。不要 replace unrelated command 或 execution alias without checking its owner。

newer source revision 可 change data formats。returning 到 older package 不是 schema migration 的 reverse。preserve current data 并 restore compatible pre-switch backup 如果 older package requires it。

deleting source checkout 不 remove packaged app。它 also 不 automatically collect every PM tool entry 或 Python generation。用 PM's diagnostics 与 garbage collection 而非 deleting shared data root。

## Troubleshooting

- **Wrong version：** inspect command resolution，然后 use `hermes --version` from activated checkout。
- **Missing dependencies：** 从 intended source environment run `python -m pm.cli install`，然后 restart affected Hermes process。
- **Gateway already running：** inspect `hermes gateway status` for selected agent。stop identified owner；不要 kill unrelated processes。
- **Different skills after first run：** newer code 可 sync bundled skills into data home。source checkout 不是 read-only view of that home。
