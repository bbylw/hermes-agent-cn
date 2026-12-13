---
title: "Python Debugpy — 调试 Python：pdb REPL + debugpy 远程 (DAP)"
sidebar_label: "Python Debugpy"
description: "调试 Python：pdb REPL + debugpy 远程 (DAP)"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Python Debugpy

调试 Python：pdb REPL + debugpy 远程 (DAP)。

## Skill metadata

|                |                                                                                                                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source         | Optional — install with `hermes skills install official/software-development/python-debugpy`                                                                                                                            |
| Path           | `optional-skills/software-development/python-debugpy`                                                                                                                                                                   |
| Version        | `1.0.0`                                                                                                                                                                                                                 |
| Author         | Hermes Agent                                                                                                                                                                                                            |
| License        | MIT                                                                                                                                                                                                                     |
| Platforms      | linux, macos                                                                                                                                                                                                            |
| Tags           | `debugging`, `python`, `pdb`, `debugpy`, `breakpoints`, `dap`, `post-mortem`                                                                                                                                            |
| Related skills | [`systematic-debugging`](../../bundled/software-development/software-development-systematic-debugging.md), [`node-inspect-debugger`](../../optional/software-development/software-development-node-inspect-debugger.md) |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Python Debugger (pdb + debugpy)

## Overview

三个工具，按情境选：

| Tool                     | When                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **`breakpoint()` + pdb** | 本地、交互式、最简单。在源码加 `breakpoint()`，正常运行，就地得到 REPL。                                                             |
| **`python -m pdb`**      | 无源码编辑启动已有脚本 under pdb。用于快速 poking。                                                                                  |
| **`debugpy`**            | 远程 / headless / "attach to already-running process." 走 DAP，可从终端脚本化，适合长生命周期进程（gateway、daemon、PTY children）。 |

**先从 `breakpoint()` 开始。** 它是能工作的最便宜的东西。

## When to Use

- 测试失败且 traceback 没揭示值为何不对
- 需要 step through 函数并观察集合 mutate
- 长运行进程（hermes gateway、tui_gateway）misbehaves 且不能重启
- Post-mortem：异常在 prod-ish 代码中触发，想在 crash site 检查 locals
- 子进程 / child（Python `_SlashWorker`、PTY bridge worker）才是真正的 bug site

**不要用：** `print()` / `logging.debug` 一分钟能解决的事，或 `pytest -vv --tb=long --showlocals` 已揭示的事。

## pdb Quick Reference

在任何 pdb 提示符（`(Pdb)`）内：

| Command              | Action                                           |
| -------------------- | ------------------------------------------------ |
| `h` / `h cmd`        | help                                             |
| `n`                  | next line（step over）                           |
| `s`                  | step into                                        |
| `r`                  | return from current function                     |
| `c`                  | continue                                         |
| `unt N`              | continue until line N                            |
| `j N`                | jump to line N（仅同函数）                       |
| `l` / `ll`           | list source around current line / full function  |
| `w`                  | where（stack trace）                             |
| `u` / `d`            | move up / down in the stack                      |
| `a`                  | print args of current function                   |
| `p expr` / `pp expr` | print / pretty-print expression                  |
| `display expr`       | 每次 stop 自动打印 expr                          |
| `b file:line`        | set breakpoint                                   |
| `b func`             | break on function entry                          |
| `b file:line, cond`  | conditional breakpoint                           |
| `cl N`               | clear breakpoint N                               |
| `tbreak file:line`   | one-shot breakpoint                              |
| `!stmt`              | 执行任意 Python（含 assignments）                |
| `interact`           | 在当前 scope 掉入完整 Python REPL（Ctrl+D 退出） |
| `q`                  | quit                                             |

`interact` 命令最强大 —— 可以 import 任何东西、检查复杂对象、甚至调用 mutate state 的方法。Locals 默认只读；从 `(Pdb)` 提示符用 `!x = 42` mutate。

## Recipe 1: Local breakpoint

最简单。编辑文件：

```python
def compute(x, y):
    result = some_helper(x)
    breakpoint()           # <-- drops into pdb here
    return result + y
```

正常运行代码。你落在 `breakpoint()` 行，完整访问 locals。

**别忘提交前移除 `breakpoint()`。** 用 `git diff` 或 `search_files` with `pattern="breakpoint\(\)"`, `file_glob="*.py"`。

## Recipe 2: Launch a script under pdb (no source edits)

```bash
python -m pdb path/to/script.py arg1 arg2
# Lands at first line of script
(Pdb) b path/to/script.py:42
(Pdb) c
```

## Recipe 3: Debug a pytest test

用 `terminal` 和非交互诊断的 canonical runner：

```bash
# Show locals in tracebacks without pdb:
scripts/run_tests.sh tests/path/to/test_file.py --showlocals --tb=long
```

`scripts/run_tests.sh` 每文件在单独 subprocess 中捕获，因此 `--pdb` 或 `--trace` 不能提供交互 prompt。仅交互式 debugger，用 Recipe 5 准备的独立开发/测试 interpreter（永远不是 production generation）：

```bash
.venv/bin/python -m pytest tests/foo_test.py::test_bar --pdb
```

这绕过 hermetic-env 保证 —— 调试时 fine，但 push 前在 wrapper 下重新跑确认。

## Recipe 4: Post-mortem on any exception

```python
import pdb, sys
try:
    run_the_thing()
except Exception:
    pdb.post_mortem(sys.exc_info()[2])
```

或 wrap 整个脚本：

```bash
python -m pdb -c continue script.py
# When it crashes, pdb catches it and you're in the frame of the exception
```

或在 repl/jupyter 设置全局 hook：

```python
import sys
def excepthook(etype, value, tb):
    import pdb; pdb.post_mortem(tb)
sys.excepthook = excepthook
```

## Recipe 5: Remote debug with debugpy (attach to running process)

长生命周期进程：Hermes gateway、tui_gateway、daemon、已 misbehaving 且不能 clean 重启的进程。

### Setup

对 Hermes，用独立的 development checkout 和 data home，不要 live production generation。遵循 [PM developer workflow](https://hermesagent.com/docs/reference/package-management#developer-workflow) 并激活该 checkout —— PowerShell：`. .\activate.ps1`。声明的 `dev` extra 包含 debugpy，PM activation 不同步（`all` 排除它）。通过 `terminal`，用准备 checkout 的 Python 构建 fresh、caller-owned 的 debug/test environment：

```bash
source ./activate
python -m pm.build_env --source . --out .venv --group dev --group test
.venv/bin/python -c "import debugpy; print(debugpy.__file__)"
```

输出必须尚不存在。停掉其进程并有意只移除那个 disposable environment 再重建。保持相同 isolated `HERMES_HOME` 给 debug target。`.venv/bin/python` 是这个显式构建的 debug environment，不是 guessed application venv，下面 patterns 通过它运行。不要加 debugpy 到 running production environment；只在已准备 debug target 中 reproduce，或在 development environment 安排重启。

### Pattern A: Source-edit — process waits for debugger at launch

在 entry point 顶部（或想调试的函数内）加：

```python
import debugpy
debugpy.listen(("127.0.0.1", 5678))
print("debugpy listening on 5678, waiting for client...", flush=True)
debugpy.wait_for_client()
debugpy.breakpoint()       # optional: attach 后立即 pause
```

启动进程；它在 `wait_for_client()` 阻塞。

### Pattern B: No source edit — launch with `-m debugpy`

```bash
.venv/bin/python -m debugpy --listen 127.0.0.1:5678 --wait-for-client your_script.py arg1
```

Module entry 等价：

```bash
.venv/bin/python -m debugpy --listen 127.0.0.1:5678 --wait-for-client -m your.module
```

### Pattern C: Attach to an already-running process

需要 PID 且 debugpy 已安装在 target environment：

```bash
.venv/bin/python -m debugpy --listen 127.0.0.1:5678 --pid <pid>
# debugpy 注入自身到进程。然后 attach client 如下。
```

一些 kernel/security configs 阻塞 ptrace-based injection（`/proc/sys/kernel/yama/ptrace_scope`）。Fix：

```bash
echo 0 | sudo tee /proc/sys/kernel/yama/ptrace_scope
```

### Connecting a client from the terminal

最易 terminal-side DAP client 是 VS Code CLI 或小脚本。在 Hermes 内你有两个实用选项：

**Option 1: `debugpy`'s own CLI REPL** —— 不是官方 feature，但 tiny DAP client script：

```python
# ~/.hermes/cache/scratch/dap_client.py
import socket, json, itertools, time, sys

HOST, PORT = "127.0.0.1", 5678
s = socket.create_connection((HOST, PORT))
seq = itertools.count(1)

def send(msg):
    msg["seq"] = next(seq)
    body = json.dumps(msg).encode()
    s.sendall(f"Content-Length: {len(body)}\r\n\r\n".encode() + body)

def recv():
    header = b""
    while b"\r\n\r\n" not in header:
        header += s.recv(1)
    length = int(header.decode().split("Content-Length:")[1].split("\r\n")[0].strip())
    body = b""
    while len(body) < length:
        body += s.recv(length - len(body))
    return json.loads(body)

send({"type": "request", "command": "initialize", "arguments": {"adapterID": "python"}})
print(recv())
send({"type": "request", "command": "attach", "arguments": {}})
print(recv())
send({"type": "request", "command": "setBreakpoints",
      "arguments": {"source": {"path": sys.argv[1]},
                    "breakpoints": [{"line": int(sys.argv[2])}]}})
print(recv())
send({"type": "request", "command": "configurationDone"})
# ... loop reading events and sending continue/stepIn/etc.
```

适合 one-off automation 但交互 UX 痛苦。

**Option 2: Attach from VS Code / Cursor / Zed** —— 用户打开时，可加 `launch.json`：

```json
{
  "name": "Attach to Hermes",
  "type": "debugpy",
  "request": "attach",
  "connect": { "host": "127.0.0.1", "port": 5678 },
  "justMyCode": false,
  "pathMappings": [{ "localRoot": "${workspaceFolder}", "remoteRoot": "<hermes-agent-repo>" }]
}
```

**Option 3: Ditch DAP, use `remote-pdb`** —— 通常 terminal agent 真正想要的：

对 independently owned Python project，在该项目 development dependencies 声明 `remote-pdb` 并通过项目 package manager 准备 debug environment。这不是 Hermes SDK install recipe。对 Hermes，优先 declared debugpy dependency；下面 remote-pdb 示例需要 separately declared、freshly built debug environment，永远不是 in-place pip install 到 selected application generation。

代码中：

```python
from remote_pdb import set_trace
set_trace(host="127.0.0.1", port=4444)   # blocks until connection
```

然后 terminal：

```bash
nc 127.0.0.1 4444
# You get a (Pdb) prompt exactly as if debugging locally.
```

`remote-pdb` 是 agent-friendly 的 cleanest choice 当 `debugpy` 的 DAP protocol overkill。仅在真正需要 IDE integration 时用 `debugpy`。

## Debugging Hermes-specific Processes

### Tests

见 Recipe 3。wrapper 捕获 subprocess output，因此为交互 pdb 直接跑 pytest。

### `run_agent.py` / CLI — one-shot

在准备 debug checkout 中，加 `breakpoint()` 近 suspect line，然后运行 `python hermes`。control 返回到 pause point 的 terminal。

### `tui_gateway` subprocess (spawned by `hermes --tui`)

gateway 作为 Node TUI 的 child 运行。选项：

**A. Source-edit the gateway:**

```python
# tui_gateway/server.py near the top of serve()
import debugpy
debugpy.listen(("127.0.0.1", 5678))
debugpy.wait_for_client()
```

从准备 debug checkout 启动 `python hermes --tui`。TUI 会出现 frozen（backend 正在等待）。attach client；continue 时执行恢复。假设它继承 debug environment 前检查 child's interpreter 和 imports。

**B. Use `remote-pdb` at a specific handler:**

```python
from remote_pdb import set_trace
set_trace(host="127.0.0.1", port=4444)   # in the RPC handler you want to trap
```

从 TUI 触发匹配 slash command，然后另一 terminal `nc 127.0.0.1 4444`。

### `_SlashWorker` subprocess

相同模式 —— `remote-pdb` with `set_trace()` inside worker's `exec` path。worker 在 slash commands 间 persistent，因此 first trigger blocks 直到你 connect；后续 slash commands 通过 normally 除非 re-arm。

### Gateway (`gateway/run.py`)

长生命周期。用 handler 中的 `remote-pdb`，或若 anyway 重启 gateway 则 `debugpy` with `--wait-for-client`。

## Common Pitfalls

1. **pdb under a parallel/output-capturing runner silently does nothing.** 你看不到 prompt，test 只 hang（pytest-xdist 和 `scripts/run_tests.sh` 的 captured per-file subprocesses 真实如此）。为交互调试直接跑 single file 的 pytest。
2. **`breakpoint()` in CI / non-TTY contexts hangs the process.** 本地 safe；永远不要 commit。加 pre-commit grep 作 safety net。
3. **`PYTHONBREAKPOINT=0`** disables all `breakpoint()` calls。breakpoint 不 hitting 时检查 env：`echo $PYTHONBREAKPOINT`。
4. **`debugpy.listen` blocks only if you also call `wait_for_client()`.** 不然执行继续，first breakpoint 可能在 client attach 前触发。
5. **Attach to PID fails on hardened kernels.** `ptrace_scope=1`（Ubuntu default）只允许 same-user ptrace of child processes。Workaround：`echo 0 > /proc/sys/kernel/yama/ptrace_scope`（needs root）或从 start 下 launch under `debugpy`。
6. **Threads.** `pdb` 只调试 current thread。对 multithreaded code，用 `debugpy`（thread-aware DAP）或 per thread 设置 `threading.settrace()`。
7. **asyncio.** `pdb` 在 coroutines 工作，但 older versions pdb 内 `await` 需 Python 3.13+ 或 `interact` mode。3.11/3.12，用 `asyncio.run_coroutine_threadsafe` tricks 或 `!stmt`-based awaits via `asyncio.ensure_future`。
8. **`scripts/run_tests.sh` strips credentials and sets `HOME=<tmpdir>`.** 若 bug 依赖 user config 或 real API keys，wrapper 下不会 reproduce。先用 raw `pytest` repro，再在 wrapper 下 re-confirm。
9. **Forking / multiprocessing.** pdb 不 follow forks。每个 child 需自己的 `breakpoint()` 或 `set_trace()`。对 Hermes subagents，一次 debug 一个 process。

## Verification Checklist

- [ ] 在 independently built debug environment 确认：`.venv/bin/python -c "import debugpy; print(debugpy.__version__); print(debugpy.__file__)"`
- [ ] 对 remote debug，确认 port 真 listening：`ss -tlnp | grep 5678`
- [ ] First breakpoint 真 hitting（若没有，可能 `PYTHONBREAKPOINT=0`、under parallel/capturing runner、或 execution 在 attach 前完成）
- [ ] `where` / `w` 显示 expected call stack
- [ ] Post-debug cleanup：提交代码中无 stray `breakpoint()` / `set_trace()`（`search_files` with `pattern="breakpoint\(\)|set_trace\(|debugpy\.listen"`, `file_glob="*.py"`）

## One-Shot Recipes

**"Why is this dict missing a key?"**

```python
# add above the KeyError site
breakpoint()
# then in pdb:
(Pdb) pp d
(Pdb) pp list(d.keys())
(Pdb) w                # how did we get here
```

**"This test passes in isolation but fails in the suite."**

```bash
scripts/run_tests.sh tests/the_test.py   # confirm it fails under the isolated runner first
# For interactive debugging, or if it only fails WITH other tests, use the
# independent development/test interpreter prepared in Recipe 5:
.venv/bin/python -m pytest tests/ -x --pdb
# Now it pdb-traps at the exact failing test after state accumulated.
```

**"My async handler deadlocks."**

```python
# Add at handler entry
import remote_pdb; remote_pdb.set_trace(host="127.0.0.1", port=4444)
```

Trigger the handler。`nc 127.0.0.1 4444`，然后 `w` 看 suspended frame，`!import asyncio; asyncio.all_tasks()` 看其他 pending。

**"Post-mortem on a crash in an Ink child process / subprocess."**

```bash
PYTHONFAULTHANDLER=1 python -m pdb -c continue path/to/entrypoint.py
# On crash, pdb lands at the frame of the exception with full locals
```
