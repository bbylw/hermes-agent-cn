---
sidebar_position: 14
title: "出口代理内部原理"
description: "iron-proxy 出口防火墙如何与 Hermes 集成——模块布局、生命周期、安全不变量及扩展点"
---

# 出口代理内部原理

本页从贡献者与插件作者的视角介绍出口凭证注入防火墙（`hermes egress` / iron-proxy）的架构。最终用户的安装与使用文档请参阅[出口代理](../user-guide/egress/iron-proxy.md)。

威胁模型与高层设计已在用户文档页面中概述；本页重点介绍它*如何*集成连接、安全相关代码的所在位置，以及在修改这些代码时必须维护的不变量。

## 模块布局

```text
pm/security_packages.py              Pinned binary acquisition and publication
                                       through PM. Release provenance staging.

agent/proxy_sources/iron_proxy.py     Core: binary lookup, GPG checks, CA gen, config build,
                                       subprocess lifecycle, mappings I/O, PID/nonce
                                       defense.  Pure-function surface where possible.

hermes_cli/proxy_cli.py               Wizard + slash command handlers.
                                       `hermes egress {install,setup,start,stop,
                                       status,disable,config}`.  Wires the
                                       core module into argparse.

hermes_cli/subcommands/egress.py:_dispatch_egress
                                       Top-level subparser dispatcher.
                                       dest='egress_command' (intentionally
                                       disjoint from the inbound OAuth
                                       `hermes proxy` subparser, which uses
                                       dest='proxy_command').

hermes_cli/config.py: proxy schema    The `proxy:` block in DEFAULT_CONFIG.
                                       Adding a knob means: add it here, add a
                                       wizard prompt or `setdefault` in
                                       proxy_cli.cmd_setup, and document it
                                       in the user-guide page.

terminal_backends/docker.py
  _egress_proxy_args_for_docker()     Builds the volume_args / env_overrides /
                                       host_args triple that the Docker backend
                                       injects when `proxy.enabled: true`.

  DockerEnvironment.__init__          Docker-side merge logic: collision
                                       detection against critical egress vars,
                                       NODE_OPTIONS append-merge via the
                                       _HERMES_EGRESS_NODE_OPTIONS_APPEND
                                       sentinel, enforce_on_docker precedence.

tests/agent/test_iron_proxy.py              Hermetic tests (~70).  Binary install
                                       path, config build, mappings I/O,
                                       subprocess lifecycle, docker arg builder,
                                       deny CIDR defaults, bind policy, CA
                                       TOCTOU, ensure_audit_log behaviour, etc.

tests/hermes_cli/test_iron_proxy_cli.py          CLI handler unit tests (~20).  Argparse
                                       wiring, fail-loud paths, BWS refresh
                                       wire-up, dest='egress_command'
                                       regression guard.

tests/agent/test_iron_proxy_e2e.py          Live E2E (gated on HERMES_RUN_E2E=1).
                                       Real iron-proxy binary, real curl,
                                       end-to-end token swap verified.
```

## 生命周期

```text
hermes egress install
  -> agent.proxy_sources.iron_proxy.install_iron_proxy(force=...)
       pm.ensure("iron-proxy", explicit=True) installs or repairs the entry.
       PM checks archive and provenance hashes against pm/lock.json.
       Package staging checks that release checksums cover the pinned archive,
         then calls the GPG checker. Missing GPG permits hash-only installation.
         An explicit signature rejection aborts installation.
       PM publishes the entry and records its identity and digest in facts.
       pm.installed_package("iron-proxy").binary returns the selected path.
       _VERSION_CACHE.pop(target) makes the next status call probe --version.

hermes egress setup [--from-bitwarden | --no-bitwarden] [--rotate-tokens]
  -> proxy_cli.cmd_setup
       Step 1. find_iron_proxy(install_if_missing=False) -> install if absent.
       Step 2. ensure_ca_cert()
                 Run openssl genrsa + req via subprocess.
                 Write CA key via os.open(O_WRONLY|O_CREAT|O_TRUNC|O_NOFOLLOW, 0o600)
                   + os.replace.  Never exists on disk under default umask.
                 Write CA cert with 0o644 (public).
       Step 3. discover_provider_mappings() or pull names from BWS via
                 fetch_bitwarden_secrets() when --from-bitwarden.
                 merge_mappings(existing=load_mappings(), discovered,
                                rotate=args.rotate_tokens) preserves prior
                 tokens unless --rotate-tokens is passed.
                 discover_uncovered_providers() and surface warnings.
       Step 4. ensure_audit_log(audit_log_path)   # raises on OSError
               build_proxy_config(...) with defaults applied at the call site
                 (deny CIDRs default, bind policy from _default_http_listen).
               write_proxy_config(cfg)            # atomic via .tmp + os.replace, 0o600
               write_mappings(mappings)           # atomic, 0o600
       Step 5. proxy_cfg["enabled"] = True; credential_source preservation logic
               (do NOT silently downgrade bitwarden -> env on re-run);
               save_config(cfg).

hermes egress start
  -> proxy_cli.cmd_start
       Pre-checks (refuse-start path):
         - credential_source=bitwarden? -> pre-validate access_token_env + project_id
       -> iron_proxy.start_proxy(
            refresh_secrets_from_bitwarden=...,
            bitwarden_config=...,
          )
            existing=_read_pid(); if alive, idempotent return.
            _build_proxy_subprocess_env(...):  ALLOWLIST + mapped real_env_names,
              strip HTTPS_PROXY/etc. to avoid recursion, optional BWS refresh
              (raises on missing values unless allow_env_fallback=true).
            Plant nonce: _proxy_nonce = sha256(urandom(16)); env[NONCE_ENV] = ...
            Open log_path via O_NOFOLLOW + 0o600 + st_uid check.
            Popen with stdin=DEVNULL, stdout=log_fd, stderr=STDOUT,
              start_new_session=True (POSIX).
            Close parent's log_fd in finally.
            _write_pidfile_safely(pidfile, proc.pid)
              O_EXCL + O_NOFOLLOW + uid check + persisted nonce sidecar.
              FileExistsError -> discriminate live vs stale, retry once if stale.
            Install SIGINT/SIGTERM handlers (main-thread only).
            Poll loop (do-while shape):
              while True:
                if proc.poll() is not None: tail log + unlink pidfile + raise
                if _port_listening(probe_host, tunnel_port): break  # probe_host = configured bind host
                if time.time() >= deadline: break  (do-while: checked AFTER first probe)
                time.sleep(0.1)
            If not listening at exit: _kill_and_wait(proc) + unlink pidfile + raise.

hermes egress stop
  -> iron_proxy.stop_proxy
       _read_pid + _pid_alive guard.
       starttime_before = _pid_proc_starttime(pid)   # Linux only; None elsewhere
       os.kill(pid, SIGTERM)
       Wait up to 5s for graceful exit.
       After grace: re-check starttime + _pid_alive.
         If recycled (starttime drift OR _pid_alive False), DO NOT SIGKILL.
         Otherwise os.kill(pid, _KILL_SIGNAL).
       _cleanup_state_files: unlink pidfile + nonce sibling.
```
## 安全不变量

这些是核心承重属性。如果修改此模块，必须保留它们。有对应回归测试的地方均已标明名称。

### 文件系统权限

| 路径                     | 权限模式 | 测试                                                    |
| ------------------------ | ------- | ------------------------------------------------------- |
| `~/.hermes/proxy/`（目录） | `0o700` | `test_proxy_state_dir_is_0o700`                         |
| `ca.key`                 | `0o600` | `test_ca_key_created_with_0o600`                        |
| `ca.crt`                 | `0o644` | （隐式；在 `ensure_ca_cert` 中调用 chmod）              |
| `proxy.yaml`             | `0o600` | （在 `write_proxy_config` 中原子重命名后调用 chmod）    |
| `mappings.json`          | `0o600` | （在 `write_mappings` 中原子重命名后调用 chmod）        |
| `iron-proxy.pid`         | `0o600` | （在 `_write_pidfile_safely` 中使用 `os.open(..., 0o600)` 模式） |
| `iron-proxy.nonce`       | `0o600` | （在 `_write_pidfile_safely` 中使用 `os.open(..., 0o600)` 模式） |
| `audit.log`              | `0o600` | `test_ensure_audit_log_creates_with_0o600`              |
| `iron-proxy.log`         | `0o600` | （`os.open(..., 0o600)` + `fchmod`）                    |

所有写入路径都使用 `os.open(O_WRONLY | O_CREAT | O_NOFOLLOW, 0o600)` + `os.fstat().st_uid` 检查。禁止使用 `shutil.copy2` + `os.chmod`，因为这会暴露默认 umask 时间窗口。

### 子进程环境变量最小化

`_build_proxy_subprocess_env` 绝对不能使用 `os.environ.copy()`。白名单仅包含 `_PROXY_SUBPROCESS_ENV_ALLOWLIST`（PATH、HOME、locale 等）加上 `load_mappings()` 所引用的环境变量名。其他所有变量都留在宿主机上。

回归测试：`test_subprocess_env_strips_unrelated_secrets`、`test_subprocess_env_strips_proxy_recursion_vars`、`test_subprocess_env_keeps_infrastructure_vars`。

### 绑定策略

`_default_http_listen` 返回单元素列表：在 Linux 上为 Docker 网桥网关 IP（容器通过 `host.docker.internal:host-gateway` 访问代理，该地址会解析为网桥网关——在 Linux 容器内部无法访问回环地址绑定）；在 macOS/Windows Docker Desktop 上为回环地址（VPNkit 会将 `host.docker.internal` 路由到宿主机）。如果 Linux 上检测不到 docker0 网桥，则会发出警告并回退到回环地址。绝对不能使用 `0.0.0.0`，也绝对不能使用 `:PORT`（INADDR_ANY）。

`_detect_docker_bridge_ip` 通过 `ipaddress.IPv4Address` 进行校验，并拒绝 `is_unspecified` / `is_loopback` / `is_multicast` / `is_reserved` / `is_link_local` / `is_global`。PATH 中的恶意 `ip` 垫片程序无法注入 `0.0.0.0`。

**v0.39 配置模式约束与监听器角色（已针对二进制文件实测验证）：** 该二进制文件的 `config.Proxy` 结构体仅包含单数形式的监听器字段——不存在复数形式的 `http_listens` 列表。`tunnel_listen` 是 CONNECT + MITM 监听器（`HTTPS_PROXY` 流量会发往此处）；`http_listen` 仅处理绝对路径形式的纯 HTTP 转发（向其发送 CONNECT 请求会被当作普通请求向上游中继并返回 400）。因此，`build_proxy_config` 将 `tunnel_listen` 绑定到 `tunnel_port`，将 `http_listen` 绑定到 `tunnel_port + 1`，两者均使用对应平台的绑定主机地址。Docker 后端会将 `HTTPS_PROXY` 设为 `tunnel_port`，将 `HTTP_PROXY` 设为 `tunnel_port + 1`。

存活探针（`start_proxy` 轮询循环、`get_status`）通过 `_read_http_listen_from_config()` 读取已配置的绑定主机，并探测**该**主机——硬编码的回环地址探针会把绑定在网桥上的健康守护进程误判为已死亡。

回归测试：`test_default_bind_is_loopback_not_zero_zero`（断言没有 INADDR_ANY 且渲染出的 yaml 中不包含 `http_listens`）、`test_default_bind_uses_docker_bridge_on_linux`、`test_default_bind_falls_back_to_loopback_without_bridge`、`test_default_bind_is_loopback_on_macos`、`test_detect_docker_bridge_ip_rejects_dangerous`（使用 8 组攻击输入进行参数化测试）。

### 指标端口冲突

在 iron-proxy v0.39 中，`metrics.listen` 默认为 `:9090`——这与 Hermes 默认的 `tunnel_port: 9090` 是**同一个**端口。`build_proxy_config` 必须显式将 `metrics.listen` 固定为 `127.0.0.1:0`，使指标绑定分配到临时回环端口，从而无论操作员选择什么 `tunnel_port`，都不会与代理监听器发生端口冲突。

回归测试：`test_metrics_listener_pinned_to_loopback_ephemeral`。

### 默认拒绝 CIDR

`_DEFAULT_UPSTREAM_DENY_CIDRS` 涵盖回环地址（IPv4 + IPv6）、链路本地地址（包括位于 169.254.169.254 的 IMDS 及其 IPv4 映射的 IPv6 形式）、RFC1918 私有地址、IPv6 ULA、CGNAT 以及 RFC2544 基准测试地址段。`build_proxy_config(..., upstream_deny_cidrs=None)` 必须输出默认列表；只有显式传入空列表才能关闭此默认配置。

回归测试：`test_default_deny_cidrs_present_when_unspecified`、`test_default_deny_includes_ipv4_mapped_v6`。

### 审计日志显式失败（fail-loud）

遇到任何 `OSError` 时，`ensure_audit_log` 都会抛出 `RuntimeError`。在当前锁定的 v0.39 版本上，守护进程从不写入该文件（没有 `log.audit_path` 字段），因此 `cmd_setup` 将此失败视为 WARNING（在版本升级前该文件并非核心承重部分），并将成功提示行标注为“reserved”（预留）。当锁定版本升级到支持 `log.audit_path` 的版本时，需要重新评估此处：预创建文件将成为“从首字节起即保持 0o600 权限”保证的核心依赖，安装向导也应恢复为显式报错失败。

**v0.39 配置模式约束：** `log.audit_path` 并非 iron-proxy v0.39 的 `config.Log` 结构体中的字段，因此 `build_proxy_config` 虽然接受 `audit_log` 关键字参数，但不会将其输出到渲染的 yaml 中。在 v0.39 上，逐请求记录会与守护进程级事件一起写入 `iron-proxy.log`。不过，系统仍会使用 `O_NOFOLLOW` 以 `0o600` 权限预创建 `audit.log` 文件，以确保当锁定版本升级到支持独立日志流的版本时，隐私契约依然成立。

回归测试：`test_ensure_audit_log_raises_on_immutable_parent`、`test_audit_log_kwarg_does_not_inject_audit_path_v039`。

### Bitwarden 模式显式失败（fail-loud）

当 `credential_source: bitwarden` 且 `proxy.allow_env_fallback: false`（默认值）时：

- 缺少访问令牌环境变量 -> `cmd_start` 拒绝启动。
- 缺少 `project_id` -> `cmd_start` 拒绝启动。
- `bws secret list` 未返回一个或多个已映射提供商的值 -> `_build_proxy_subprocess_env` 抛出异常。

在 Bitwarden 模式下回退到宿主机环境变量，会重新引入该路径原本要解决的凭证陈旧问题。

回归测试：`test_cmd_start_refuses_when_bitwarden_token_missing`（CLI 层）；`_build_proxy_subprocess_env` 中的严格模式断言（守护进程层）。

### docker_env 冲突检测

当 `enforce_on_docker: true` 时，如果 `docker_env` 覆盖了任何控制出口流量的环境变量（HTTPS_PROXY、SSL_CERT_FILE、NODE_EXTRA_CA_CERTS 等）或任何已映射的 `real_env_name`（OPENROUTER_API_KEY 等），则会在容器启动**之前**抛出 `RuntimeError`。

回归测试：`test_docker_env_collision_with_proxy_raises_when_enforce`。

### PID 复用防御

`_pid_alive` 在信任 `argv[0]` 基名匹配之前，必须先核对进程内的 `_proxy_nonce`（同进程场景）或磁盘上的 `iron-proxy.nonce`（跨 CLI 调用场景）。`stop_proxy` 在发送 SIGKILL 之前必须重新检查 `/proc/<pid>/stat` 中的 starttime，如果检测到 starttime 发生变化，则抑制该信号。

回归测试：`test_stop_proxy_suppresses_sigkill_on_pid_recycle`、`test_pid_proc_starttime_parses_comm_with_parens`、`test_persisted_nonce_roundtrip`。

### 重新配置时保留令牌

`merge_mappings(existing, discovered, rotate=False)` 必须为重叠的提供商返回原有令牌。重新运行 `hermes egress setup` 不能悄无声息地导致运行中的沙箱出现 401 错误。`--rotate-tokens` 是显式启用轮换的选项。

回归测试：`test_merge_mappings_preserves_existing_tokens`、`test_merge_mappings_rotate_mints_fresh_tokens`。

### 保留 `credential_source`

在没有显式传入 `--no-bitwarden` 标志的情况下，重新运行 `cmd_setup` 绝对不能将 `credential_source: bitwarden` 降级为 `env`。运行不带标志的 `hermes egress setup` 会保留此前配置的来源设置。

通过 CLI 测试中的 `cmd_setup` 流程进行验证（当先执行 `--from-bitwarden` 后再执行普通 `setup` 重跑时，即会测试 Bitwarden 配置保留路径）。

## 扩展点

### 添加新的 Bearer Token 提供商

`iron_proxy.py` 中的 `_BEARER_PROVIDERS` 将环境变量名映射到上游主机名元组。添加一个条目即可使其被 `discover_provider_mappings()` 发现；当该环境变量存在时，向导会自动为其签发令牌。

```python
_BEARER_PROVIDERS: Dict[str, Tuple[str, ...]] = {
    ...,
    "MY_PROVIDER_API_KEY": ("api.myprovider.com",),
}
```

同时更新 `_DEFAULT_ALLOWED_HOSTS`，使代理默认允许该上游主机。运行 `test_discover_provider_mappings_*` 以确认无误。

### 添加新的请求头令牌提供商（x-api-key 系列）

如果提供商使用非 Authorization 的静态请求头进行鉴权（例如 Anthropic 的 `x-api-key`、Azure 的 `api-key` 或 Gemini 的 `x-goog-api-key`），请将其添加到 `_HEADER_AUTH_PROVIDERS`——iron-proxy 的 `secrets.replace.match_headers` 支持匹配任意请求头名称，因此这些属于一等支持的凭证替换提供商：

```python
_HEADER_AUTH_PROVIDERS: Dict[str, Dict[str, Tuple[str, ...]]] = {
    ...,
    "MY_PROVIDER_API_KEY": {
        "hosts": ("api.myprovider.com",),
        "match_headers": ("x-my-auth-header", "Authorization"),
        "aliases": (),
    },
}
```

`aliases` **仅**用于指向**同一**凭证的可互换环境变量名（例如用 `GOOGLE_API_KEY` 对应 `GEMINI_API_KEY`）——别名会被合并为单个映射，因为同一主机上如果有两条 `require: true` 规则，它们会互相拒绝彼此的请求。同时请更新 `_DEFAULT_ALLOWED_HOSTS`。

### 添加新的签名鉴权提供商（未覆盖）

如果提供商使用 SigV4、SDK 签发的 OAuth 或请求签名，静态请求头替换无法覆盖这种场景。请将该环境变量添加到 `_NON_BEARER_PROVIDERS`，以便向导和 `hermes egress status` 对此发出警告：

```python
_NON_BEARER_PROVIDERS: Tuple[str, ...] = (
    ...,
    "MY_SIGNED_PROVIDER_ACCESS_KEY",
)
```

### 将 iron-proxy 接入非 Docker 后端

`_egress_proxy_args_for_docker` 是 Docker 专用的。需要类似接入能力的其他后端必须实现各自的对应逻辑，具体要求如下：

1. 读取 `load_config().get("proxy", {})`；如果 `enabled` 为 false，则返回空参数。
2. 调用 `iron_proxy.get_status()`；在 `configured` / `pid` / `listening` / `ca_cert_path` 失败路径上按 `enforce` 语义处理并暴露错误。
3. 调用 `iron_proxy.load_mappings()`；如果映射为空且 `enforce_on_docker: true`，则拒绝挂载。
4. 设置七个环境变量（HTTPS_PROXY、NO_PROXY、REQUESTS_CA_BUNDLE、SSL_CERT_FILE、CURL_CA_BUNDLE、NODE_EXTRA_CA_CERTS、HERMES_EGRESS_PROXY）以及各映射对应的 `HERMES_PROXY_TOKEN_<NAME>` 变量。
5. 将 CA 证书分发到沙箱中运行时信任的路径（通常为 `/etc/ssl/certs/hermes-egress-ca.crt`）。
6. 针对用户特定于后端的环境变量配置实现冲突检测。

Docker 的实现约有 150 行代码；Modal / Daytona / SSH 的实现体量预计也与之相近。

### 订阅逐请求审计事件

在当前锁定的 v0.39 版本上，iron-proxy 会将按行分隔的 JSON 写入 `~/.hermes/proxy/iron-proxy.log`（守护进程事件与逐请求记录合并存放；参见用户指南中的“Logging on iron-proxy v0.39”一节）。插件或外部监听程序可以持续读取（tail）该文件，并对白名单拒绝、密钥替换或上游错误做出响应。当锁定版本升级到支持 `log.audit_path` 的版本后，逐请求日志流将迁移至 `audit.log`，监听该路径的程序无需操作员干预即可自动生效。其数据模式文档见 [docs.iron.sh/audit](https://docs.iron.sh/audit)（链接）。

## 测试

```bash
# Hermetic suite (no network, no real binary)
scripts/run_tests.sh tests/agent/test_iron_proxy.py tests/hermes_cli/test_iron_proxy_cli.py

# Live E2E (real binary, real curl, real CONNECT tunnel)
HERMES_RUN_E2E=1 scripts/run_tests.sh tests/agent/test_iron_proxy_e2e.py

# Live PTY smoke against `hermes egress`
HERMES_HOME=$HOME/.hermes/cache/scratch/hermes-egress-test python3 -m hermes_cli.main egress --help
HERMES_HOME=$HOME/.hermes/cache/scratch/hermes-egress-test python3 -m hermes_cli.main egress setup --help
```

CLI 使用 argparse，因此 `--help` 是检查“我新增的标志是否正确注册”的良好首选探测手段。

## 另请参阅

- 面向用户的配置与故障排除：[出口代理](https://hermesagent.com/docs/user-guide/egress/iron-proxy)
- Docker 后端内部机制：[Docker](https://hermesagent.com/docs/user-guide/docker)
- Bitwarden Secrets Manager 集成：[`hermes secrets bitwarden`](https://hermesagent.com/docs/user-guide/secrets/bitwarden)
- CLI 命令参考：[`hermes egress`](https://hermesagent.com/docs/reference/cli-commands#hermes-egress)
- 沙箱注入的环境变量：[出口代理（沙箱注入）](https://hermesagent.com/docs/reference/environment-variables#egress-proxy-sandbox-injected)
