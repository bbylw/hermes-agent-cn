---
title: "应用声明"
description: "插件如何声明 MCP 服务器所对接的桌面应用程序，以及核心如何依据该结果对工具和技能进行门控"
---

# 应用声明

当插件的 MCP 服务器对接桌面应用程序时，需声明目标应用是什么以及服务器对该应用有哪些要求。核心会在宿主机上评估该声明，并依据评估结果对该服务器的工具以及任何指名该应用的技能进行门控。解析器仅导入标准库与 `hermes_platform`。

声明词表定义在 `hermes_platform/declaration.py` 中。一条声明由数据与策略组成，从纯映射结构（已解码的 YAML、JSON 或字典字面量——解析器从不直接读取文件）解析而来：

```python
from hermes_platform import declaration

decl = declaration.parse_declaration(
    "my-server",
    raw_app={"linux": {"presence": "executable", "location": "/opt/my-app/server"}},
    raw_requires={"app": True},
    where="my-plugin/plugin.yaml",   # 用于错误消息的可读标签
)
declaration.register("my-server", decl)
```

`register(server_name, decl)` 会在进程局部注册表中，以配置的服务器名称为键存储一条声明。加载器集成属于独立工作；核心不会自动读取插件的 YAML 文件。

未注册的 MCP 服务器保留原有的纯连接检查。明确指名未注册服务器的技能将被隐藏。`clear()` 会清除所有注册项，而非按插件单独卸载。注册状态的作用域为整个进程，而非单个 Agent。

## `app` — 如何在各操作系统上查找应用

```yaml
app:
  win32:
    presence: executable
    location: "%ProgramFiles%/Vendor/Vendor App/McpServer/Server.exe"
    version: { kind: uninstall_registry, display_name_prefix: "Vendor App" }
    liveness:
      kind: server_json
      path: "%LOCALAPPDATA%/Vendor/Vendor App/McpServer/server.json"
      pid_key: pid
      url_key: http
      token_key: token
      endpoint_path: /mcp
  darwin:
    presence: bundle
    location: /Applications/Vendor.app
    version: { kind: plist }
```

`location` 可以是单个路径，也可以是按顺序查找的位置列表；默认采用第一个存在的位置，但当设置了 `requires.min_version` 时，会读取每个已存在副本的版本号，并采用第一个符合版本要求的副本。列表项可以是路径字符串，也可以是指定位置类型的映射：

```yaml
app:
  win32:
    presence: executable
    location:
      - { kind: uninstall_registry, display_name_prefix: "Vendor App", file: vendor.exe }
      - "%ProgramFiles%/Vendor/Vendor App */vendor.exe"
    version: { kind: pe_resource }
  darwin:
    presence: bundle
    location: [{ kind: app_bundle, name: Vendor.app }]
    version: { kind: plist }
  linux:
    presence: executable
    location:
      - { kind: command, name: vendor }
      - { kind: flatpak, app_id: com.vendor.App }
      - { kind: snap, name: vendor }
```

| 位置类型 | 操作系统 | 键 | 查找位置 |
| -------------------- | -------- | ----------------------------- | ---------------------------------------------------------------------- |
| （路径字符串） | 任意 | — | 该路径本身；`*` 表示带版本号的目录，按版本号从高到低匹配 |
| `command` | 任意 | `name` | `PATH`（仅限 `executable`） |
| `uninstall_registry` | `win32` | `display_name_prefix`, `file` | 每个匹配卸载项的 `InstallLocation`，再与 `file` 拼接 |
| `app_bundle` | `darwin` | `name` | 先查 `/Applications`，再查 `~/Applications`（仅限 `bundle`） |
| `flatpak` | `linux` | `app_id` | 先查系统级 flatpak 的 `exports/bin`，再查当前用户的 flatpak `exports/bin` |
| `snap` | `linux` | `name` | `/snap/bin` |

每种位置类型的操作系统、键名、存在形式（presence）和定位器均对应 `hermes_platform/resolver/app.py` 中的一条 `LOCATION_KINDS` 记录；解析器依据该表进行校验，因此新增一种位置类型只需在此添加一条记录即可。各类位置背后的基准目录定义在 `hermes_platform/resolver/known_dirs.py` 中。

| 字段 | 类型 | 规则 | 对应的 `AppDef` 属性 |
| -------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `<os>` | `win32` \| `darwin` \| `linux` | 至少指定一个；未知键名将报错 | `AppDef.os_family` |
| `presence` | `executable` \| `bundle` | 每个操作系统下均为必填 | `.presence` |
| `location` | str \| list | 必填；路径在 Windows 上须为盘符根路径（`C:\\...`），或以 `~` / `%VAR%` / `$VAR` 开头；拒绝 UNC 路径，以确保存在性检查绝不会触发网络访问；禁止包含 `..` 路径段、`**` 或 URL scheme；在查找时展开变量。列表可包含路径字符串与位置类型映射（见上文） | `.locations` |
| `version.kind` | `pe_resource` \| `plist` \| `uninstall_registry` \| `none` | 默认为 `none`；`pe_resource`/`uninstall_registry` 仅限 `win32` 下使用，`plist` 仅限 `darwin` 下使用 | `.version_kind` |
| `version.display_name_prefix` | str | 使用 `uninstall_registry` 时必填 | `.version_arg` |
| `liveness.kind` | `server_json` \| `none` | 默认为 `none` | `.liveness_kind` |
| `liveness.path` | str | 使用 `server_json` 时必填；规则与 `location` 相同（绝对根路径或以 `~` / `%VAR%` / `$VAR` 开头；禁止 `..` 路径段或 URL scheme） | `.liveness_path` |
| `liveness.pid_key` / `url_key` / `token_key` | str | 默认为 `pid` / `http` / `token`；仅允许简单键名（`[A-Za-z0-9_.-]+`） | `.liveness_*_key` |
| `liveness.endpoint_path` | str | 默认为 `/mcp`；以 `/` 开头的纯路径，字符集为 `[A-Za-z0-9._~/-]`；禁止包含 `@`、`?`、`#`、空白字符或 scheme。它会追加到来自运行时文件的回环 URL 之后，而绝不采用文件中自带的路径 | `.endpoint_path` |

当 `requires.app` 为 `true` 时，若当前操作系统未在 `app:` 中定义，则返回 `unsupported_os`。

## `requires` — 服务器提供服务前需满足的条件

```yaml
requires:
  app: true
  min_version: "2.3.0"
```

| 字段 | 类型 | 规则 |
| ------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app` | bool | 为 `true` 时，必须存在 `app:` 配置块，且服务器将受应用存在性门控 |
| `min_version` | str | 需要同时设置 `app: true`；为点分数字格式；每个 `app.win32` 和 `app.darwin` 都必须声明一个实际的 `version.kind`；`app.linux` 可以省略该字段（Linux 上没有版本来源），此时仅按存在性门控，但仅针对 Linux 的声明不能设置最低版本；按分段进行数值比较，分段内的非数字字符会被忽略（`2.3.0.12594` ≥ `2.3.0`；预发布后缀不参与排序比较） |
| `gpu` | str | `nvidia`；仅当宿主机上 `hermes_platform.host.facts.gpu_class()` 报告对应厂商时才提供该服务器。独立于 `app`：即使没有 `app:` 配置块，服务器也可以要求 GPU。 |

若设置了 `requires.app: true` 却没有 `app:` 配置块，将引发 `DeclarationError`。

`gpu` 适用于没有可检查安装路径的应用，或无论是否已安装都需要特定硬件的应用。`gpu_class()` 在 Windows 上读取注册表，在 Linux 上读取 sysfs，在 macOS 上读取 CPU 架构，绝不启动子进程或调用驱动库。当无法读取 GPU 信息（返回 `unknown`）时，该项要求视为通过：读取失败不应将确实配有该 GPU 的机器拒之门外，且后续的连接检查依然生效。目前仅接受 `nvidia`：`gpu_class()` 报告的是当前存在且优先级最高的厂商，这恰好能准确回答“本机是否有 NVIDIA GPU”，但对于同时配有 NVIDIA GPU 的机器，却无法用同一机制准确判断是否存在 AMD 或 Intel GPU。

## 可用性：所有读取方共用的统一评估逻辑

`hermes_platform/resolver/availability.py::availability(decl) -> Availability`

```
Availability(
  state:   available | installed_not_running | missing_app | version_too_old
         | unsupported_os | unsupported_gpu | no_requirements,
  version: str | None,       # 检测到应用存在时的版本号
  path:    str | None,       # 找到应用的位置或曾查找过的路径
  min_version: str | None,   # 来自 requires
)
```

- `no_requirements`：未设置 `requires.app`，且 `requires.gpu`（如有）已满足；应用门控通过，但连接检查依然适用。
- `unsupported_os`：设置了 `requires.app`，但缺少对应的 `app.<this os>` 配置块。零 I/O 开销。
- `unsupported_gpu`：`requires.gpu` 指定的厂商与当前宿主机的 GPU 不匹配。安装会被拒绝（`… is unavailable: unsupported_gpu, needs an NVIDIA GPU.`），已注册服务器的状态提示语为：“`<app>` 需要 NVIDIA GPU，但本机未找到。请在配备 NVIDIA GPU 的机器上使用 `<app>`。”
- `missing_app`：`locate` 在所有配置的 `location` 中均未找到目标应用。
- `version_too_old`：版本低于最低要求，或无法读取版本号。
- `available`：应用存在，且版本符合要求或未作版本要求。
- `installed_not_running`：保留状态值；当前评估器绝不会返回该状态。

评估过程仅使用 `locate`、可选的版本检测以及已缓存的 GPU 硬件信息，绝不会探测服务器、启动应用程序或建立连接。工具注册表保留其现有的可用性缓存机制。

## 两处门控

- **MCP `check_fn`**（`tools/mcp/handlers.py::_make_check_fn`）：连接保持存活，并且当该服务器注册了带有 `requires.app` 的声明时，`availability(decl).offerable` 必须为真。该函数返回普通的 `bool` 值，因为注册表会缓存 `bool(fn())` 的结果。
- **技能的 `requires_apps:` frontmatter**（`agent/skill_utils.py::skill_matches_apps`）：每个名称都会通过 `declaration.lookup` 解析；遇到未知名称时会隐藏该技能（默认拒绝 / fail closed）。与 `environments:` 一样，它属于提供阶段的过滤器。