---
title: "Hermes S6 容器进程监管 — 修改或调试 Hermes Docker 镜像中的 s6 服务"
sidebar_label: "Hermes S6 容器进程监管"
description: "修改或调试 Hermes Docker 镜像中的 s6 服务"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Hermes S6 容器进程监管

修改或调试 Hermes Docker 镜像中的 s6 服务。

## 技能元数据

|          |                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/devops/hermes-s6-container-supervision` 安装        |
| 路径     | `optional-skills/devops/hermes-s6-container-supervision`                                        |
| 版本     | `1.0.0`                                                                                         |
| 作者     | Hermes Agent                                                                                    |
| 许可证   | MIT                                                                                             |
| 支持平台 | linux                                                                                           |
| 标签     | `docker`, `s6`, `supervision`, `gateway`, `profiles`                                            |
| 相关技能 | [`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md)       |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Hermes s6-overlay 容器进程监管

## 何时使用此技能

当你处理以下任务时加载此技能：

- 在 Hermes Docker 镜像中添加或移除静态服务（即每次容器启动时都需要受监管运行的服务，例如 dashboard）
- 诊断按 profile 隔离的 Gateway 为何无法启动、重启或在 `docker restart` 后未能恢复
- 理解容器的 CMD 为何是 `/opt/hermes/docker/main-wrapper.sh`，以及带短横线前缀的参数如何传递给用户程序
- 修改 `cont-init.d` 启动脚本（UID 重映射、卷数据初始化、profile 状态协调）
- 更改按 profile 隔离的 Gateway 所生成的运行脚本（第 4 阶段）

如果你只是想运行 Hermes Agent 并使用 Docker，请参阅 `apps/docs/content/en/user-guide/docker.md`。

## 架构概览

<!-- ascii-guard-ignore -->

```
/init                                  ← PID 1 (s6-overlay v3.2.3.0)
├── cont-init.d                        ← oneshot setup, runs as root
│   ├── 01-hermes-setup                ← docker/stage2-hook.sh
│   │   ├── UID/GID remap
│   │   ├── chown /opt/data
│   │   ├── chown /opt/data/profiles (every boot)
│   │   ├── seed .env / config.yaml / SOUL.md
│   │   └── skills_sync.py
│   └── 02-reconcile-profiles          ← hermes_cli.container_boot
│       ├── mkdir+chown /run/hermes-service (hermes-owned gateway scandir; /run/service stays root)
│       └── walk $HERMES_HOME/profiles/<name>/gateway_state.json
│           → recreate /run/hermes-service/gateway-<name>/
│           → auto-start only those with prior_state == "running"
│
├── s6-rc.d (static services, in /etc/s6-overlay/s6-rc.d/)
│   ├── main-hermes/run                ← exec sleep infinity (no-op slot)
│   ├── dashboard/run                  ← if HERMES_DASHBOARD=1, runs `hermes dashboard`
│   └── profile-gateways/run           ← `s6-setuidgid hermes s6-svscan /run/hermes-service`
│
├── /run/hermes-service (hermes s6-svscan from s6-rc `profile-gateways` watches; tmpfs)
│   ├── gateway-coder/                 ← runtime-registered per-profile
│   │   ├── type        ("longrun")
│   │   ├── run         ("#!/command/with-contenv sh ... exec s6-setuidgid hermes hermes -p coder gateway run")
│   │   ├── down        (marker — present means "registered but don't auto-start")
│   │   └── log/run     (s6-log → $HERMES_HOME/logs/gateways/coder/current)
│   └── ...
│
└── CMD ( "main program" )               ← /opt/hermes/docker/main-wrapper.sh
    └── routes user args: bare exec | hermes subcommand | hermes (no args)
        — exec'd by /init with stdin/stdout/stderr inherited (TTY for --tui)
```

<!-- ascii-guard-ignore-end -->

## 关键文件

| 路径                                                         | 职责                                                                                                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Dockerfile`                                                 | 安装 s6-overlay + 配置 cont-init.d 衔接 + 设置 `ENTRYPOINT [" /opt/hermes/docker/entrypoint-dispatch.sh"]`                                                                                       |
| `docker/entrypoint-dispatch.sh`                              | PID 1 分发器：当镜像拥有 PID 1 时，exec `/init` + main-wrapper；在受封装的运行时（Fly Machines、`docker run --init`）中，先恢复 s6 辅助工具 PATH（#38349），再直接回退到 stage2-hook + main-wrapper。 |
| `docker/stage2-hook.sh`                                      | “旧版入口点逻辑” — 负责 UID 重映射、chown、种子文件初始化与技能同步。作为 cont-init.d/01-hermes-setup 运行。                                                                                     |
| `docker/cont-init.d/02-reconcile-profiles`                   | 在每次启动时调用 `hermes_cli.container_boot`，从持久化卷恢复各 profile 的 Gateway 槽位。                                                                                                         |
| `docker/main-wrapper.sh`                                     | 容器的 CMD。负责路由用户参数、通过 `s6-setuidgid` 降权切换至 hermes 用户，并 exec 所选程序。                                                                                                     |
| `docker/s6-rc.d/main-hermes/run`                             | 空操作 `sleep infinity` — 仅作为占位槽位以确保 s6-rc 的 user bundle 有效；主 hermes 进程作为 CMD 运行，而不是作为受监管服务运行。                                                               |
| `docker/s6-rc.d/dashboard/run`                               | 条件服务 — 除非 `HERMES_DASHBOARD` 为真值，否则执行 `exec sleep infinity`。                                                                                                                      |
| `docker/entrypoint.sh`                                       | 向后兼容垫片脚本，用于 `exec` stage2 hook。硬编码了旧入口点路径的外部脚本仍可正常工作。                                                                                                          |
| `hermes_cli/service_manager.py`                              | `S6ServiceManager`：`register_profile_gateway`、`unregister_profile_gateway`、`start/stop/restart/is_running`、`list_profile_gateways`。                                                         |
| `hermes_cli/container_boot.py`                               | `reconcile_profile_gateways()` — 遍历持久化 profile，重新生成 s6 槽位，并输出 `container-boot.log`。                                                                                              |
| `hermes_cli/gateway.py::_dispatch_via_service_manager_if_s6` | 拦截 `hermes gateway start/stop/restart`，并在容器中运行时将其路由至 s6。                                                                                                                        |

## 为何采用架构 B（以 CMD 作为主程序，而不由 s6 监管）

最初的方案（v1–v3）计划让主 hermes 作为受监管的 s6-rc 服务运行。但 s6-overlay v3 的两个实际机制阻碍了这一方案：

1. **cont-init.d 脚本接收不到 CMD 参数** — 因此 stage2 hook 无法解析 `docker run <image> chat -q "hi"` 来设置 `HERMES_ARGS` 供服务 `run` 脚本使用。
2. **`/run/s6/basedir/bin/halt` 不会传播退出码**（即使写入了 `/run/s6-linux-init-container-results/exitcode`）。无论如何设置，容器总是以 143（SIGTERM）退出。s6 作者 skarnet 在 [issue #477](https://github.com/just-containers/s6-overlay/issues/477) 中确认了这一点：_“如果你希望关闭容器，要么让你的 CMD 退出，要么在没有 CMD 的情况下先写入所需的容器退出码，然后再调用 halt”_。

因此，我们通过分发器采用 s6-overlay 原生的 CMD 模式：`ENTRYPOINT ["/opt/hermes/docker/entrypoint-dispatch.sh"]`，在 PID 1 下它会 exec `/init /opt/hermes/docker/main-wrapper.sh "$@"`。该包装脚本会自动前置到用户参数之前——因此 `docker run <image> --version` 会变为 `/init main-wrapper.sh --version`，从而避免 `--version` 被 /init 的 POSIX shell 拦截。包装脚本通过 `s6-setuidgid` 降权为 hermes 用户，随后 exec 所选程序。该程序的退出码即为容器的退出码，与引入 s6 之前基于 tini 的契约完全一致。当入口点并非 PID 1 时（如 Fly Machines、`docker run --init`），分发器会完全跳过 `/init`（否则 `/init` 会因 `can only run as pid 1` 而中止），恢复 s6 辅助工具 PATH，运行 stage2-hook.sh，并直接 exec main-wrapper.sh——此路径下不会启动受监管服务（#38349）。

权衡点：主 hermes 在 s6 下处于非受监管状态。这与它在 tini（引入 s6 之前的镜像）下的行为完全一致。Dashboard 监管是唯一**新增**的保障——此外 `/run/hermes-service/` 下按 profile 隔离的 Gateway 也能获得完整的进程监管。

## 常用操作

### 验证运行中的容器内 s6 是否为 PID 1

```sh
docker exec <c> sh -c 'cat /proc/1/comm; readlink /proc/1/exe'
# Expect: s6-svscan or init / /package/admin/s6/.../s6-svscan
```

### 检查 profile Gateway 服务状态

```sh
# /command/ isn't on docker-exec PATH — use absolute path
docker exec <c> /command/s6-svstat /run/hermes-service/gateway-<name>
# "up (pid …) … seconds"            → running
# "down (exitcode N) … seconds, normally up, want up, …" → s6 wants it up but the process keeps exiting (crash loop)
# "down … normally up, ready …"     → user stopped it
```

### 手动启停服务

```sh
docker exec <c> /command/s6-svc -u /run/hermes-service/gateway-<name>   # up
docker exec <c> /command/s6-svc -d /run/hermes-service/gateway-<name>   # down
docker exec <c> /command/s6-svc -t /run/hermes-service/gateway-<name>   # SIGTERM (restart)
```

### 查看 cont-init 状态协调器日志

```sh
docker exec <c> tail -n 50 /opt/data/logs/container-boot.log
# 2026-05-21T06:18:05+0000 profile=coder prior_state=running action=started
# 2026-05-21T06:18:05+0000 profile=writer prior_state=stopped action=registered
```

### 添加新的静态服务

1. 创建 `docker/s6-rc.d/<name>/type`（内容为 `longrun\n`）以及 `docker/s6-rc.d/<name>/run`（使用 `#!/command/with-contenv sh` + `# shellcheck shell=sh`）。
2. 在 run 开头通过 `s6-setuidgid hermes` 降权切换至 hermes 用户（除非你明确需要 root 权限）。
3. 创建空文件 `docker/s6-rc.d/<name>/dependencies.d/base`，使其等待 base bundle 就绪。
4. 创建空文件 `docker/s6-rc.d/user/contents.d/<name>`，使其加入 user bundle。
5. Dockerfile 中的 `COPY docker/s6-rc.d/` 会自动包含该服务——无需其他修改。

### 更改按 profile 隔离的 Gateway 运行命令

编辑 `hermes_cli/service_manager.py` 中的 `S6ServiceManager._render_run_script`。该函数在启动协调期间也会被 `hermes_cli/container_boot.py::_register_service` 调用，因此它是唯一的事实来源。同时更新 `tests/hermes_cli/test_service_manager.py::test_s6_register_creates_service_dir_and_triggers_scan` 中对应的断言。

### 运行 Docker 测试套件

```sh
docker build -t hermes-agent-harness:latest .
HERMES_TEST_IMAGE=hermes-agent-harness:latest scripts/run_tests.sh tests/docker/ -v
# Expect 19 passed, 0 xfailed against the s6 image
```

该测试套件位于 `tests/docker/`，当 Docker 不可用时会自动跳过。单个测试的超时时间已提高至 180s（参见 `tests/docker/conftest.py`）。
## 常见陷阱

### 通过 `docker exec` 执行时出现“command not found”

`/command/`（s6-overlay 存放其二进制文件的位置）仅在监管树派生的进程（服务、cont-init.d、main-wrapper.sh）的 PATH 中可用。执行 `docker exec <c> s6-svstat …` 会因“command not found”而失败；请始终使用绝对路径 `/command/s6-svstat`。`hermes` 二进制文件可以直接运行，是因为 Dockerfile 将 `/opt/hermes/.venv/bin` 添加到了运行时的 `ENV PATH` 中。

### Profile 目录所有权

cont-init 协调器以 hermes 用户身份运行（通过 `02-reconcile-profiles` 中的 `s6-setuidgid hermes`）。如果某个 profile 目录最终归 root 所有（例如由于 `docker exec <c> hermes profile create …` 默认以 root 身份运行），协调器将无法读取 SOUL.md 并因 `PermissionError` 而失败。缓解措施：`stage2-hook.sh` 会在**每次**启动时幂等地将 `$HERMES_HOME/profiles` 的所有权更改为 hermes。切勿移除该代码块。

### 通过 `docker exec` 写入的文件归 root 所有

`docker exec` 默认以 root 身份运行。请传入 `--user hermes`，或依赖下次重启时的 stage2 所有权清理。不要手动以 root 身份向 `$HERMES_HOME/profiles/<name>/` 下写入文件——虽然下一次协调流程会清理它们，但正在进行中的操作可能会遇到权限错误。

### Root 代码不得在 `/run/hermes-service` 内操作

Gateway 的扫描目录（scandir）归 hermes 所有，因此 hermes 可以重命名其中的任何内容并在原位留下符号链接。而在该目录下以 root 身份执行的写入、chmod 和 chown 操作都会跟随该符号链接。因此，root 注册逻辑会在 `/run/.hermes-service.staging`（归 root 所有、权限 0700、位于同一 tmpfs）中构建每个槽位，并通过一次 `rename` 操作发布；当以 root 身份调用时，`S6ServiceManager` 会通过 `s6-setuidgid hermes` 来运行 `s6-svc`、`s6-svwait` 和 `s6-svscanctl`。所有新增的 root 侧代码都必须遵循这些路径。

### 服务槽位已存在，但 s6-svstat 提示“s6-supervise not running”

服务目录位于 tmpfs 上，会在容器重启时被清空。此时要么是 cont-init 协调器尚未运行（在执行 `docker restart` 后稍等片刻），要么是协调器运行失败。请运行 `docker logs <c> | grep '02-reconcile'` 进行检查。

### Gateway 启动后立即退出（svstat 中显示 `down (exitcode 1)`）

最可能的原因是该 profile 未配置模型或身份认证。服务槽位本身是正确的——只是 Gateway 尚未完成配置。请先运行 `hermes -p <profile> setup`。s6 监管进程会持续重启该服务，这是预期行为（当你修复配置后，下一次启动尝试就会成功并保持运行）。

### 协调器跳过了某个 profile

协调器以**是否存在 `SOUL.md`** 作为“有效 profile”的判定标志。`hermes profile create` 始终会自动创建该文件。如果某个 profile 目录缺少 SOUL.md（例如残留目录、部分恢复的目录或正在备份中的目录），协调器会刻意跳过它。只需添加一个 `SOUL.md` 文件（即使是空文件）即可重新纳入管理。

### “救命，容器以退出码 143 退出了！”

检查是否有进程正在调用 `s6-svscanctl -t` 或 `/run/s6/basedir/bin/halt`——这两者都会触发 /init 开始第 3 阶段关闭流程，但会返回 143（SIGTERM）而不是预期的退出码。这正是第 2 阶段架构从方案 A 转向方案 B 的原因。若要让容器以真实的退出码关闭，必须让 CMD（main-wrapper.sh）正常退出；切**勿**尝试从 finish 脚本中控制容器退出。

## 相关技能

- `hermes-agent-dev`：常规 hermes-agent 代码库导航
- `hermes-tool-quirks`：特定 Hermes 工具的变通方案（sed/grep 等）——在调试 s6 技术栈与 hermes 内置工具的交互时加载。
