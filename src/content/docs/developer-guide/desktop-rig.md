---
sidebar_position: 6
title: "Desktop Rig: Before/After Screenshots and Live Tests"
description: "One command that starts headless Desktop legs at any git ref, fake remote machines at any version and a spend-free model, drives scenario scripts over CDP and publishes the shots"
---

# Desktop Rig

`just desktop-rig` builds rig every Desktop before/after screenshot 或 live test needs，keeps slow parts warm between runs，且 tears down exactly what it started。

Use it when Desktop change needs evidence from real app talking to real backends：PR 的 `main | head` screenshots，cross Electron bridge 的 click-through，或 check app behaves against older Hermes on remote machine。renderer-only checks 时 Vitest 与 Playwright suites in `apps/desktop` stay cheaper。

## What one run is

- **App legs**：one headless Electron + Vite dev server per leg，each at git ref（`origin/main`、sha、`<sha>~2`、`v1.0.2`、`pr:<number>`）或 existing checkout path。Each leg 有 own fake `HOME`/`HERMES_HOME`/XDG dirs、own Electron `userData` 与 CDP port。
- **Fake machines**：a `hermes gateway run` + `hermes serve` pair per machine，at any ref or tag（`HEAD` means last leg's tree）。Every leg gets own copy of each machine，pre-saved as token connection，because backend trusts exactly one dev-renderer origin（`HERMES_DESKTOP_DEV_SERVER`），且 because one leg's update checks 或 chats must not leak into other leg's evidence。
- **Fake model**：loopback OpenAI-compatible server every home is configured for；every turn answers `done` and logged to `<run>/requests.jsonl`。Nothing billed。

## Commands

```bash
# Start a run (prints ports, CDP endpoints and per-step timings as JSON)
just desktop-rig up --leg main=origin/main --leg head=. \
    --machine "Studio box=HEAD" --machine "Cloud box=v1.0.2"

# Run a scenario against every leg, assert recorded values, save full-window PNGs
just desktop-rig shoot scripts/desktop_rig/scenarios/about_updates.py \
    --expect "main.window_machine_row=Cloud box" --expect "head.window_machine_row=Cloud box"

# Upload shots to a new public gist (or --gist <id>), verify raw URLs, print a main|head table;
# --pr <N> also writes table into that PR's body between desktop-rig markers. It uploads only
# shots of last `shoot` that finished with every `--expect` met, never PNGs a failed or
# older attempt left behind
just desktop-rig publish --legs main,head

just desktop-rig down          # stop newest run (or --run <id>)
just desktop-rig status        # live runs; --all includes stopped ones
just desktop-rig gc --days 7   # drop cached trees and run dirs unused for 7 days
```

`up` runs `down` on its own failure，so half-started run leaves nothing behind。

## Scenarios

scenario 是 Python file with `run(leg)`。`leg` drives one CDP page session：

| Call                                   | Does                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| `goto(route)`                          | sets hash route，e.g. `goto("/settings?tab=about")`                            |
| `switch_machine(label)`                | puts window on saved connection named `label` (`None`: This device)            |
| `click(text)` / `click(selector=css)`  | trusted mouse click on visible control                                         |
| `wait_text(text)`, `wait_for(js_expr)` | poll until true                                                                |
| `dom_text(selector)`, `eval(js_expr)`  | read DOM                                                                       |
| `assert_redesign_shell()`              | `html[data-shell=portal]` and `[data-slot=global-nav]`                         |
| `shot(name)`                           | full-window PNG `<run>/shots/<leg>-<name>.png`；refuses outside redesign shell |
| `record(key, value)`                   | a value `shoot --expect leg.key=value` asserts                                 |

Before `run(leg)`，`shoot` waits for redesign shell 并 clicks through first-run cards。viewport 是 1440 x 900：headless Electron lays out at few hundred pixels until CDP metrics override，且 override lives only as long as one socket，所以 scenario drives and shoots in one session。`scripts/desktop_rig/scenarios/about_updates.py` 是 worked example。

## Caches and where things live

| What                      | Where                                                               | Reused by                                                                   |
| ------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Leg and machine checkouts | `<hermes home>/cache/desktop-rig/trees/<slot>` (detached worktrees) | next run in that slot：`git checkout --detach` keeps `node_modules`         |
| Node packages             | pnpm's own content-addressed store                                  | `scripts/build/node-deps.mjs --reuse` (`--frozen-lockfile`, prefer offline) |
| Electron binary           | `@electron/get`'s download cache                                    | repo's `electron-runtime` preparation inside `node-deps.mjs`                |
| Python envs               | each tree's own PM env (its activation)                             | every run of that tree                                                      |
| One run                   | `<hermes home>/cache/scratch/desktop-rig-<run>/`                    | `state.json`、logs、fake homes、shots                                       |

Slots named per leg（`leg-main`、`leg-head`）and per machine ref（`machine-v1.0.2-<hash>`，hash of exact ref，so refs that slug alike never share tree），so run at new sha re-links only what lockfile changed。Nothing symlinked between checkouts：borrowed `node_modules` 或 `.venv` re-pointed by next `pm sync` in other checkout。

**Why not old "borrow an Electron dist" trick:** since Electron 42 package never downloads its binary at `require` time，so plain `pnpm install` leaves `node_modules/electron/dist` empty。`node-deps.mjs` runs explicit `electron-runtime` preparation after install，unpacks lock-pinned binary from download cache。

**Python:** app legs run tree's own activation（`scripts/hermes-python`），syncs that tree's PM env 并 stages `<tree>/.hermes/bin/hermes`；Electron backend then runs on that env's `venv/bin/python`。Machines use venv of env `desktop-rig` itself runs in（`--machine-python` overrides）。fake home needs venv interpreter：PM's store Python with site-packages `PYTHONPATH` refuses to start without committed env for fake home。

**About's "Desktop app" version:** dev (unpackaged) Electron has no install stamp，所以 row comes from `<tree>/.hermes/bin/hermes --version` run with app's `HERMES_HOME`。That launcher finds env through `<HERMES_HOME>/installs/<key>`，fake home lacks，so row would read "Version unavailable"。rig links fake home's `installs/<key>` to tree's own record so legs show real version。

## Teardown guarantees

Every process rig starts runs in own session 并 carries `DESKTOP_RIG_RUN=<run id>` in environment。`down`：

1. stops recorded roots newest-first，each **root first**：SIGTERM root alone，wait for it to reap its own tree，且 only then signal surviving members of its process group。Chromium treats death of zygote 或 GPU child as fatal 并 dumps core，so children-first sweep turns ordinary exit into crash（order desktop hang-repro harness adopted）；
2. sweeps live processes whose environment carries run tag（backend an Electron leg starts in own session），TERM then KILL；
3. checks every recorded port free 且 deletes run's socket dir。

Nothing matched by command-line substring，no `hermes gateway stop`，no service manager：user's own gateway 与 app carry no run tag 且 out of reach。

Chromium puts unix sockets under `TMPDIR`，且 socket path capped at 108 bytes，so legs use short per-run socket dir directly under system temp root；`down` removes it。

## Not covered

Linux only（`/proc` for process records，headless Ozone）。Real-provider turns not wired：homes always point at fake model。Packaged-build legs（DMG、MSIX、AppImage）out of scope；use release smoke jobs for those。
