---
sidebar_position: 5
title: "TUI & Desktop from Worktrees"
description: "Run the Ink TUI and Electron desktop app from a git worktree without a full pnpm install per checkout"
---

# TUI & Desktop from Worktrees

Python core 在任何 [git worktree](../user-guide/git-worktrees.md) 中都能跑——`cd` 进去 `hermes` 就 work。两个 TypeScript surfaces 不行：`ui-tui/` 与 `apps/desktop/` 各需 populated `node_modules`，fresh `pnpm install` per worktree 慢且每个 checked-out branch 都重复。

`htui` 与 `hgui` 是两个 shell helpers 关闭这个 gap。每个从 **current worktree** launch 其 surface，同时 borrow `node_modules` from 一个 canonical checkout——所以 throwaway branch 花一个 symlink，不是 install。

它们是 developer conveniences，不是 shipped commands。Drop 进 `~/.zshrc`；paths 按 taste adjust。

## The deps-sharing model

一个 checkout 是 **deps checkout**——唯一真正跑 `pnpm install` 的地方。其他每个 worktree link against 它，且仅当 lockfile diverge 时才 locally re-install（bumps dependency 的 branch 必须不 silent run against stale packages）。

```mermaid
flowchart TD
    A[htui / hgui in a worktree] --> B{pnpm-lock.yaml<br/>matches deps checkout?}
    B -- yes --> C[symlink node_modules<br/>from deps checkout]
    B -- no --> D[local pnpm install<br/>in this worktree]
    C --> E[launch surface]
    D --> E
```

两个 env vars name canonical checkout：

| Variable                   | Meaning                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `HERMES_MAIN_CHECKOUT`     | deps checkout——`node_modules` 真正 live 的地方，whose `.venv/bin/python` runs backend。                                        |
| `HERMES_GUI_DEPS_CHECKOUT` | desktop deps（`apps/desktop/node_modules`）live 的地方。默认 `HERMES_MAIN_CHECKOUT`；仅当 desktop deps 另处 keep 时 override。 |

Neither 由 Hermes 本身读——private to these helpers。Hermes _does_ 读的 variables 见 [Environment Variables](../reference/environment-variables.md)。

## `htui` — TUI from the worktree

Ink TUI 已有 dev path：`hermes --tui --dev` 通过 `tsx` 运行 TypeScript sources 而非 prebuilt bundle。`htui` 是 one-liner over it，也 point run at current worktree 的 `ui-tui/`：

```bash
htui() {
  local root
  root="$(_hermes_root)" || { echo "htui: not in a Hermes checkout" >&2; return 1; }
  ( cd "$root" && PYTHONPATH="$root" \
      "$HERMES_MAIN_CHECKOUT/.venv/bin/python" -m hermes_cli.main --tui --dev "$@" )
}
```

`--dev` 从 source compile，所以当 root lockfile matches 时 link `ui-tui/node_modules` from `HERMES_MAIN_CHECKOUT`，否则 locally install（见 [`_hermes_root` / linking helpers](#shared-helpers)）。

:::warning[`--dev` 与 `HERMES_TUI_DIR` 互斥]
`HERMES_TUI_DIR` point Hermes at a _prebuilt_ bundle（Nix、system packages），没有 source to hot-reload。如果 shell 中 set，`hermes --tui --dev` exits with error。`htui` 前 `unset HERMES_TUI_DIR`。
:::

## `hgui` — desktop app from the worktree

desktop app 需要 dependencies at repo root 与 `apps/desktop/`、Vite server、Python backend。stock `pnpm run dev` pin Vite 到 `5174`；Electron 也 default CDP port `9222` 并取 single-instance lock on 其 user-data directory。只改 Vite port 不够 run two desktops。

这个 **zsh** example 给每个 launch 一个 explicit slot（`HGUI_SLOT`，default `0`）。每个 terminal 用不同 slot。它用 [shared helpers](#shared-helpers) below 并需要 `lsof`：

```bash
hgui() (
  local root deps desktop slot="${HGUI_SLOT:-0}" vite_port cdp_port port
  [[ "$slot" == [0-9] ]] || { print -u2 'hgui: HGUI_SLOT must be 0-9'; return 1; }
  vite_port=$((5174 + slot))
  cdp_port=$((9222 + slot))
  for port in "$vite_port" "$cdp_port"; do
    if lsof -nP -t -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
      print -u2 "hgui: port $port is busy; choose another HGUI_SLOT"
      return 1
    fi
  done

  root="$(_hermes_root)" || { print -u2 'hgui: not in a Hermes checkout'; return 1; }
  deps="${HERMES_GUI_DEPS_CHECKOUT:-$HERMES_MAIN_CHECKOUT}"
  desktop="$root/apps/desktop"

  if cmp -s "$root/pnpm-lock.yaml" "$deps/pnpm-lock.yaml"; then
    _hermes_link_deps "$desktop" "$deps/apps/desktop" || return 1
    _hermes_link_deps "$root" "$deps" || return 1
  else
    ( cd "$root" && pnpm install --frozen-lockfile ) || return 1
  fi

  cd "$desktop" || return 1
  export PATH="$desktop/node_modules/.bin:$root/node_modules/.bin:$PATH"
  export HERMES_DESKTOP_HERMES_ROOT="$root"
  export HERMES_DESKTOP_PYTHON="$HERMES_MAIN_CHECKOUT/.venv/bin/python"
  export HERMES_DESKTOP_CWD="$root"
  export HERMES_DESKTOP_DEV_SERVER="http://127.0.0.1:$vite_port"
  export HERMES_DESKTOP_CDP_PORT="$cdp_port"
  export HERMES_DESKTOP_USER_DATA_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/hermes-hgui/slot-$slot"
  # A userData override would otherwise also relocate the agent's home.
  export HERMES_HOME="${HERMES_HOME:-$HOME/.hermes}"
  export XCURSOR_SIZE=24

  # Mirror the dev scripts, replacing their fixed ports. No repo edits needed.
  concurrently -k -n "vite,electron" \
    "node scripts/assert-root-install.mjs && pnpm run clean:renderer && vite --host 127.0.0.1 --port $vite_port --strictPort" \
    "tsc --build tsconfig.electron.json && wait-on http://127.0.0.1:$vite_port && node scripts/bundle-electron-main.mjs --dev && electron ."
)
```

例如，设置 `HERMES_MAIN_CHECKOUT` 并 source helpers 后：

```bash
# Terminal 1: main checkout
cd "$HERMES_MAIN_CHECKOUT"
HGUI_SLOT=0 hgui

# Terminal 2: an existing worktree
cd /path/to/hermes-worktree
HGUI_SLOT=1 hgui
```

Slot `0` 用 ports `5174`/`9222`；slot `1` 用 `5175`/`9223`。Slots 由 caller assign，非 atomically reserved：simultaneous starts 始终用 distinct slots。Busy ports 被 reject，never evicted。用 separate checkouts for separate builds 因 launches in same checkout still share build outputs。

| Variable                       | Role in `hgui`                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `HGUI_SLOT`                    | helper-only slot number，`0`–`9`；不是 Hermes setting。                                     |
| `HERMES_DESKTOP_HERMES_ROOT`   | 从 this worktree run backend，不是 packaged/PATH runtime。                                  |
| `HERMES_DESKTOP_PYTHON`        | 复用 main checkout 的 Python environment。为用 `venv` 而非 `.venv` 的 installation adjust。 |
| `HERMES_DESKTOP_CWD`           | roots new desktop work in worktree。                                                        |
| `HERMES_DESKTOP_DEV_SERVER`    | point Electron at this instance 的 Vite server。                                            |
| `HERMES_DESKTOP_CDP_PORT`      | 给每个 instance its own renderer debugging port。                                           |
| `HERMES_DESKTOP_USER_DATA_DIR` | 分离 Electron 的 single-instance lock、browser storage 与 desktop preferences。             |
| `HERMES_HOME`                  | 显式 preserve agent home 尽管 Electron user-data override。                                 |

每个 slot 以 fresh desktop preferences 启动并在 later launches remember。这个 example 不 copy browser storage、saved navigation 或 backend ownership from running app。

:::warning[Separate desktops are not separate agent data]
默认 `HERMES_HOME` 共享：sessions、configuration、credentials 与 agents 保持相同。避免从 both instances 编辑 same conversation。destructive tests 或 incompatible database migrations，pass separate temporary `HERMES_HOME` 并 independently configure that sandbox。
:::

正常 quit app 或在 launching terminal 按 Ctrl-C。`concurrently -k` 管理 own child commands，Electron own its backend shutdown。不要 add global `killport`、`pkill electron` 或 sweep all `serve`/`dashboard --port 0` processes：那些可 terminate another instance。替换 earlier version helper 时移除 old `_hermes_gui_cleanup` trap。

## Shared helpers

两个 functions 用相同方式 resolve enclosing checkout 并 link deps：

```bash
# The enclosing worktree, verified as a real Hermes checkout.
_hermes_root() {
  local root
  root="$(git rev-parse --show-toplevel 2>/dev/null)" || return 1
  [[ -f "$root/hermes_cli/main.py" && -d "$root/ui-tui" ]] && print -r "$root"
}

# Symlink node_modules from the deps checkout — never over an existing tree.
_hermes_link_deps() {
  local target="${1%/}" source="${2%/}"
  [[ -d "$source/node_modules" ]] || return 1
  [[ -e "$target/node_modules" ]] || ln -s "$source/node_modules" "$target/node_modules"
}
```

:::info[Why link only when locks match]
symlink 到 divergent `node_modules` 比 no install 更糟——worktree 会 build against 其 own lockfile 从未 declare 的 packages。byte-comparing `pnpm-lock.yaml` 是 cheap、exact guard：same lock ⇒ safe to borrow；different lock ⇒ `pnpm install --frozen-lockfile` locally。Vite realpaths symlinks before enforcing `server.fs.allow`，这就是 `apps/desktop/vite.config.ts` whitelists real `node_modules` location 的原因。
:::

## See also

- [Git Worktrees](../user-guide/git-worktrees.md) — 这些 helpers build on 的 isolation model
- [TUI](../user-guide/tui.mdx) — `hermes --tui --dev` 与 `HERMES_TUI_DIR` prebuild path
- [Desktop App](../user-guide/desktop.md) — 从 source build 与 backend resolution ladder
- [`apps/desktop/README.md`](https://github.com/NousResearch/hermes-agent/blob/main/apps/desktop/README.md) — dev server、sandbox script 与 packaging
- [Environment Variables](../reference/environment-variables.md) — 每个 `HERMES_*` variable Hermes reads
