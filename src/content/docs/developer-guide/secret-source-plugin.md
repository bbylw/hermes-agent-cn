---
sidebar_position: 9
title: "密钥源插件"
description: "如何为 Hermes Agent 构建密钥管理器后端插件"
---

# 构建密钥源插件

密钥源（Secret source）会在进程启动时（在 `~/.hermes/.env` 加载之后、Hermes 读取凭据之前），将外部密钥管理器（密钥库、密码管理器、操作系统密钥存储或自定义脚本）中的提供商凭据解析为环境变量。Bitwarden、1Password 以及一个通用的命令行辅助源已内置于源码树中；**其他所有后端均以插件形式提供**。本指南将介绍如何构建密钥源插件。

:::tip
内置后端集合是有意保持封闭的，这与[记忆提供商](./memory-provider-plugin.md)的策略一致：向 `agent/secret_sources/` 目录添加新密钥库后端的 PR 将会被关闭，并附带指向本指南的说明。请将你的后端作为独立插件仓库发布，并在 Nous Research Discord（`#plugins-skills-and-skins`）中分享。
:::

## 首次进程引导时序 {#first-process-bootstrap-timing}

`load_hermes_dotenv()` 通常在导入时运行，此时**早于**插件注册阶段。当配置了任何**已启用**的插件密钥源时，Hermes 会在插件发现完成后重新拉取密钥。启用判定遵循密钥源的 `is_enabled(cfg)` 契约；标准配置形式为 `secrets.<name>.enabled: true`，同时也继续支持自定义激活逻辑。这弥补了“用我的密钥库替换 Bitwarden”时在首次进程启动阶段出现的空白（#64177）。

- 重新拉取是幂等的且采用故障开放（fail-open）策略（绝不会阻塞启动）。
- `hermes update` 绝不会解析外部密钥源——无论是在更新器进程中，还是在其派生的导入健康检查探测中均是如此。更新路径中没有任何环节需要凭据，否则响应缓慢的辅助工具可能会被误报为导入失败（#110823）。
- 密钥源仅通过编排器（orchestrator）提供环境变量；除了你自己的密钥源配置所允许的范围外，**不存在**任何用于转储其他插件或用户整个密钥存储的插件 API。
- 加载完成后，任何进程内代码都可以读取 `os.environ`——信任边界依然是“已启用的插件以 Agent 权限运行”。

## 框架职责与开发者职责划分

编排器（`agent.secret_sources.registry.apply_all`）负责所有涉及安全和优先级的逻辑，因此后端实现不会在这些方面出错：

| 框架负责 | 开发者负责 |
| ----------------------------------------------------- | ----------------------------------------------- |
| 密钥源顺序以及映射型（mapped）与批量型（bulk）的优先级 | 从你的后端获取值 |
| 先占先得（first-claim-wins）的冲突处理与警告 | 验证你的引用格式 |
| `override_existing` 语义（绝不跨源覆盖） | 与你的 CLI/SDK/API 通信 |
| 受保护的引导令牌（bootstrap token） | 声明哪个环境变量是你的引导令牌 |
| 按密钥源计时的挂钟超时（wall-clock timeout） | 保持 `fetch()` 运行速度合理 |
| 按变量记录的来源信息与 `(from X)` 标签 | 提供人类可读的 `label` |
| 写入 `os.environ` | 无需处理——你绝不应直接修改环境变量 |

## 目录结构

```
~/.hermes/plugins/my-vault/
├── plugin.yaml      # name, description
└── __init__.py      # SecretSource subclass + register(ctx)
```

## SecretSource 抽象基类

实现 `agent.secret_sources.base.SecretSource`。只需实现一个必需方法：

```python
from pathlib import Path

from agent.secret_sources.base import (
    ErrorKind,
    FetchResult,
    SecretSource,
    run_secret_cli,
)


class MyVaultSource(SecretSource):
    name = "myvault"          # config section key: secrets.myvault
    label = "My Vault"        # used in startup lines + provenance labels
    shape = "mapped"          # "mapped" (explicit VAR→ref map) or "bulk" (project dump)
    scheme = "mv"             # optional: unique URI scheme you own (mv://...)

    def fetch(self, cfg: dict, home_path: Path) -> FetchResult:
        """Resolve secrets. MUST NOT raise. MUST NOT prompt."""
        result = FetchResult()
        token = os.environ.get("MYVAULT_TOKEN", "").strip()
        if not token:
            result.error = "secrets.myvault.enabled is true but MYVAULT_TOKEN is not set."
            result.error_kind = ErrorKind.NOT_CONFIGURED
            return result

        try:
            proc = run_secret_cli(
                ["myvault-cli", "export", "--json"],
                allow_env=["MYVAULT_TOKEN"],   # ONLY your auth vars — never full os.environ
                timeout=30,
            )
        except RuntimeError as exc:           # spawn failure / timeout
            result.error = str(exc)
            result.error_kind = ErrorKind.BINARY_MISSING
            return result

        if proc.returncode != 0:
            result.error = f"myvault-cli exited {proc.returncode}: {proc.stderr[:200]}"
            result.error_kind = ErrorKind.AUTH_FAILED
            return result

        result.secrets = parse_your_output(proc.stdout)  # {ENV_VAR: value}
        return result

    def protected_env_vars(self, cfg: dict):
        # Your bootstrap token — no source (including yours) may ever overwrite it.
        return frozenset({"MYVAULT_TOKEN"})
```

### 契约规则（强制执行，非建议）

- **`fetch()` 绝不抛出异常。** 所有错误应写入 `result.error` + `result.error_kind`。抛出异常的 `fetch()` 会被编排器捕获并报告为 `INTERNAL`——这属于违反契约，而非正常特性。
- **`fetch()` 绝不弹出交互式提示。** 启动过程会在非 TTY 上下文（Gateway、cron、Docker）中运行。`run_secret_cli()` 会关闭 stdin，以便让试图交互提示的辅助工具快速失败。交互式认证属于你的 CLI 初始化配置流程，绝不应出现在启动路径中。
- **同步执行，且必须在预算时间内完成。** 编排器强制执行挂钟超时限制（默认为 120s，用户可通过 `secrets.<name>.timeout_seconds` 调整）。超时将报告 `TIMEOUT`，且你的返回结果会被丢弃。
- **你负责获取；编排器负责应用。** 返回你_想要_提供的键值映射。绝不要自行写入 `os.environ`——否则你会绕过优先级、冲突检测以及来源追踪机制。
- **API 版本控制。** `SecretSource.api_version` 默认为当前的 `SECRET_SOURCE_API_VERSION`。注册表会跳过（并记录警告）基于其他版本构建的密钥源，而不是让启动过程崩溃。

### 选择你的 `shape`

- `mapped` —— 用户在配置中显式将环境变量名绑定到引用（例如 1Password 的 `env:` 映射）。具有最强意图：在存在竞争的变量上，mapped 声明优先于 bulk 声明。
- `bulk` —— 你隐式注入整个项目或文件夹下的所有密钥（例如 Bitwarden BSM）。优先级低于 mapped 密钥源。

### 可选钩子

| 方法 | 默认值 | 何时重写 |
| ---------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `is_enabled(cfg)` | `cfg.get("enabled")` | 需要自定义激活逻辑时 |
| `override_existing(cfg)` | `cfg.get("override_existing", False)` | 需要不同的默认值时（两个内置密钥源默认均为 `True`，以支持密钥轮换） |
| `protected_env_vars(cfg)` | 空集合 | 当你拥有引导令牌时（几乎所有后端都会有） |
| `fetch_timeout_seconds(cfg)` | 120s | 当你的后端需要不同的超时预算时 |
| `config_schema()` | `{}` | 为配置界面声明配置键时 |
| `remediation(kind, cfg)` | 通用的按 `ErrorKind` 分类的提示 | 当你希望失败警告指向你自己的修复命令时（例如内置密钥源在 `AUTH_FAILED` 时返回 `Run hermes secrets <name> token…`）。必须是一个纯 kind→string 映射：无 I/O、绝不抛出异常。返回 `""` 可抑制提示。 |

## 子进程安全：使用 `run_secret_cli()`

如果你的后端需要调用外部 CLI，请使用共享的辅助函数，而不要直接调用 `subprocess.run`。它可以免费为你提供经过审计的安全保障：仅限 argv（禁用 `shell=True`）、**最小白名单子进程环境**（当密钥源运行时，`os.environ` 中已经保存了 Hermes 所知的所有凭据——绝不能将其全部交给子进程）、`NO_COLOR` 与经过 ANSI 清理的 stderr、关闭 stdin，以及将超时转换为清晰的 `RuntimeError`。请将用户提供的引用字符串放在 argv 中的 `--` 终止符之后，以确保它们绝不会被解析为命令标志。

## 注册

```python
# __init__.py
def register(ctx):
    ctx.register_secret_source(MyVaultSource())
```

遇到以下情况时，注册将被拒绝（记录日志警告，绝不会导致崩溃）：非 `SecretSource` 实例、无效或重复的名称、已被其他密钥源占用的 `scheme`、错误的 `api_version`，或者不在 `mapped`/`bulk` 范围内的 `shape`。

:::note[时序]
插件发现在启动流程中的执行时机晚于首次 `load_hermes_dotenv()` 调用。在发现完成后，Hermes 会立即重新拉取已启用的插件密钥源（`reset_secret_source_cache()` + `load_hermes_dotenv()`），因此执行插件发现的进程_确实_能够获取到这些密钥——参见上文的[首次进程引导时序](#first-process-bootstrap-timing)（#64177）。这种重新拉取采用故障开放策略，且在未启用任何插件密钥源时会被跳过。在插件模块导入期间或 `register(ctx)` 期间读取 `os.environ` 的任何代码仍会在重新拉取之前运行，因此不能依赖由同一密钥源提供的凭据；请将需要凭据的工作保留在 `fetch()` 内部。Gateway、cron 以及子 Agent 进程都会执行相同的发现/重新拉取流程。该重新拉取（以及每次触发 cron 时的重新拉取）仅重置当前正在解析的 home 对应的缓存，因此在多路复用的 Gateway 下，同级 Agent 仍会保留各自已加载的快照；并且如果重新拉取时某些键已经存在于进程环境中（`skipped_existing`，例如上一次应用时写回的键），系统依然会记录该 home 的有效值，因此绝不需要仅仅为了在重新拉取后保留变量而启用 `override_existing`。
:::

## 用户像配置其他密钥源一样进行配置

```yaml
secrets:
  sources: [myvault, bitwarden] # optional ordering
  myvault:
    enabled: true
    # ... your config_schema keys
```

多源优先级、冲突警告以及 `(from My Vault)` 来源标签都会自动生效——请参阅[面向用户的密钥文档](../user-guide/secrets/index.md)了解完整的优先级阶梯。

## 使用合规性测试套件进行验证

在你的插件测试中继承 Hermes 仓库中的测试套件（`tests/secret_sources/conformance.py`）：

```python
import pytest
from tests.secret_sources.conformance import SecretSourceConformance

class TestMyVaultConformance(SecretSourceConformance):
    @pytest.fixture
    def source(self):
        return MyVaultSource()
```

该套件会检查一旦违背就会破坏他人使用体验的各项规则：面对格式错误的配置绝不抛出异常、机器可读的错误类型、默认禁用、正数超时时间、有效的受保护变量名，以及完整的 `apply_all()` 往返流程。通过全部合规性测试是认定后端符合契约要求的审查标准。

## ErrorKind 参考

| 类型 | 含义 |
| ------------------------------ | ---------------------------------------------------------------------------- |
| `NOT_CONFIGURED` | 已启用但缺少 token / project / map |
| `BINARY_MISSING` | 未找到辅助 CLI 或不可执行 |
| `AUTH_FAILED` / `AUTH_EXPIRED` | 凭据错误或已过期 |
| `REF_INVALID` | 密钥引用未通过验证 |
| `NETWORK` | 传输层失败 |
| `EMPTY_VALUE` | 后端针对某引用返回空值——绝不用 `""` 覆盖正常凭据 |
| `TIMEOUT` | 获取操作超出预算时间 |
| `INTERNAL` | 其他任何错误（Bug、意外的数据结构） |
