# 1Password

在进程启动时从 [1Password](https://1password.com/) 解析提供商 API 密钥，而不是把它们以明文存储在 `~/.hermes/.env` 中。你把密钥作为 1Password 条目保留，并通过 `op://vault/item/field` 引用它们；轮换凭证变成 1Password 中的单一更改。

## How it works

1. 你安装官方 [1Password CLI](https://developer.1password.com/docs/cli/get-started/)（`op`）并认证它 — 要么用 **服务账户令牌**（无头服务器），要么用 **交互式/桌面会话**（你的笔记本）。
2. 你在 `~/.hermes/config.yaml` 中把环境变量名映射到 `op://` 引用。
3. 每次 `hermes`（或 gateway，或 cron job）启动时，在 `~/.hermes/.env` 加载之后，Hermes 为每个引用运行 `op read`，并把解析后的值设置到 `os.environ`。
4. 默认 Hermes **覆盖** 环境中已有的值，因此 1Password 是事实来源 — 轮换一次凭证，每个 Hermes 进程在下次启动时取到它。翻转 `override_existing: false` 如果你想让 `.env` 胜出。

Hermes 从不代你认证，也从不下载 `op`：它调用你已安装、已信任的 CLI。如果 `op` 缺失、你的会话被锁定，或引用错误，Hermes 打印一行警告并继续使用 `.env` 已有的凭证 — 它从不阻塞启动。

## Authentication

`op` 支持两种非交互友好的模式；Hermes 与两者都工作：

- **服务账户**（服务器/CI 推荐）：在 1Password 创建服务账户，授予它对相关 vault 的读取访问，把其令牌作为 `OP_SERVICE_ACCOUNT_TOKEN` 导出到 `~/.hermes/.env`。令牌本身就是凭证 — 像任何其他 bearer token 一样对待它。
- **桌面 / 交互式会话**（笔记本）：运行 `op signin`（或在 1Password 应用中启用 CLI 集成）。Hermes 把你的 `OP_SESSION_*` 变量传递给 `op` 子进程；模型运行的命令（terminal、`execute_code`、MCP 服务器）不继承它们。1Password 缓存键包含这些会话变量，因此登录到不同账户从不会服务在先前身份下缓存的值。

## Bootstrap token

当你用 **服务账户令牌** 认证时，该令牌本身就是 Hermes 在能解析任何 `op://` 引用之前需要的 bootstrap 凭证。它必须存在于解析密钥的每个进程的 `os.environ` 中 — 包括 cron jobs（`kanban.dispatch_in_gateway: false`）、子进程调用、CLI 运行、macOS launchd agent 和 Docker 容器 — 而不仅是交互式 gateway。有三种方式让它可用，按优先级：

1. **在 `~/.hermes/.env` 中（推荐）。** `hermes secrets onepassword setup --token <token>` 把令牌写入 `~/.hermes/.env`，与 Bitwarden 的 `BWS_ACCESS_TOKEN` 完全一样。因为 `load_hermes_dotenv()` 总是加载 `.env`，令牌在任何地方可用，零额外设置。这是最简单可靠的选项。

2. **在 `~/.hermes/.op.env` 中（gitignored）。** 如果你更想把服务账户令牌留在 `.env` 之外 — 例如 `.env` 可以检入私有 dotfiles 仓库而令牌留在版本控制外 — 把它放在 `~/.hermes/.op.env`：

   ```bash
   echo 'OP_SERVICE_ACCOUNT_TOKEN=ops_...' > ~/.hermes/.op.env
   chmod 600 ~/.hermes/.op.env
   ```

   Hermes 在启动时自动加载 `.op.env`，**在** `.env` 之后，且 **从不** 覆盖环境中已有的令牌。`.op.env` 被 gitignore，因此令牌从不进入已提交文件。

3. **通过 systemd `EnvironmentFile`（Linux gateway）。** 如果你在 systemd 下运行 gateway，可以直接把令牌注入服务环境：

   ```ini
   [Service]
   EnvironmentFile=-/home/youruser/.hermes/.op.env
   ```

   以这种方式注入的令牌优先 — Hermes 检测到 `OP_SERVICE_ACCOUNT_TOKEN` 已设置，完全跳过加载 `.op.env`。

如果令牌只能通过交互式 shell（`op signin`、`.bashrc` 中的 `OP_SESSION_*` 导出等）到达，它 **不会** 被 cron jobs 或新生成的子进程继承，这些上下文会记录警告并回退到 `.env` 已持有的凭证。对任何非交互式工作负载使用上面三种选项之一。

## Setup

### 1. 安装并登录 `op`

遵循 [1Password CLI getting-started guide](https://developer.1password.com/docs/cli/get-started/)。验证它工作：

```bash
op whoami
```

### 2. 启用集成

```bash
hermes secrets onepassword setup
```

这验证 `op` 在 `PATH` 上（或使用 `--binary-path`），记录你的账户/令牌设置，检查 active session，并翻转 `secrets.onepassword.enabled: true`。非交互式标志：

```bash
hermes secrets onepassword setup \
  --account my.1password.com \
  --token-env OP_SERVICE_ACCOUNT_TOKEN \
  --token "$OP_SERVICE_ACCOUNT_TOKEN"
```

### 3. 映射你的凭证

引用格式是 `op://<vault>/<item>/<field>`：

```bash
hermes secrets onepassword set OPENAI_API_KEY    "op://Private/OpenAI/api key"
hermes secrets onepassword set ANTHROPIC_API_KEY "op://Private/Anthropic/credential"
```

### 4. 预览并确认

```bash
hermes secrets onepassword sync     # dry-run：现在解析，显示将应用什么
hermes secrets onepassword status   # 配置 + 二进制 + 引用 + 认证
```

从现在起，每次 `hermes` 调用在启动时解析引用。第一次在进程中有密钥应用时，你会在 stderr 看到一行摘要。

## CLI

| 命令                                              | 做什么                                                 |
| ------------------------------------------------- | ------------------------------------------------------ |
| `hermes secrets onepassword setup`                | 验证 `op`，设置账户 / 令牌 env var，启用               |
| `hermes secrets onepassword status`               | 显示配置、二进制、认证和配置的引用                     |
| `hermes secrets onepassword token`                | 轮换服务账户令牌：用 `op whoami` 验证，然后存入 `.env` |
| `hermes secrets onepassword set ENV_VAR "op://…"` | 映射 env var 到引用（存储时 strip + 验证）             |
| `hermes secrets onepassword remove ENV_VAR`       | 删除映射                                               |
| `hermes secrets onepassword sync`                 | Dry-run：现在解析引用并显示将应用什么                  |
| `hermes secrets onepassword sync --apply`         | 解析并导出到当前 shell 的环境                          |
| `hermes secrets onepassword disable`              | 翻转 `enabled: false`；保留映射                        |

`op` 和 `1password` 被接受为 `onepassword` 的别名。

## Configuration

`~/.hermes/config.yaml` 中的默认值：

```yaml
secrets:
  onepassword:
    enabled: false
    env:
      OPENAI_API_KEY: "op://Private/OpenAI/api key"
      ANTHROPIC_API_KEY: "op://Private/Anthropic/credential"
    account: ""
    service_account_token_env: OP_SERVICE_ACCOUNT_TOKEN
    binary_path: ""
    cache_ttl_seconds: 300
    override_existing: true
```

| 键                          | 默认                       | 做什么                                                                                                                                    |
| --------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                   | `false`                    | 主开关。为 false 时，从不调用 `op`。                                                                                                      |
| `env`                       | `{}`                       | env-var 名 → `op://vault/item/field` 引用的映射。名称不是有效 env-var 名或值不是 `op://` 引用的条目会被跳过并警告。                       |
| `account`                   | `""`                       | 作为 `op read --account` 传递的账户简写/登录地址。空使用 `op` 的默认账户。                                                                |
| `service_account_token_env` | `OP_SERVICE_ACCOUNT_TOKEN` | Hermes 读取服务账户令牌的 env var。其值作为 `OP_SERVICE_ACCOUNT_TOKEN`（`op` 期望的名称）导出给 `op` 子进程。留空以使用桌面/交互式会话。  |
| `binary_path`               | `""`                       | `op` 的绝对路径。设置后逐字使用，**不**查询 `PATH` —— 固定它以避免信任 `PATH` 上第一个出现的 `op`。                                       |
| `cache_ttl_seconds`         | `300`                      | 解析值被复用多久（进程内和磁盘上）。设为 `0` 以禁用 **两个** 缓存层 —— 不向磁盘写入任何值。                                               |
| `override_existing`         | `true`                     | 为 true 时，解析值覆盖环境中已有的任何东西（因此轮换生效）。翻转为 `false` 让 `.env` / shell 导出胜出；那些引用在调用 `op` 之前就被跳过。 |

## Failure modes

1Password 从不阻塞 Hermes 启动。如果任何事情出错，你会在 stderr 看到一行警告，Hermes 继续：

| 症状                                           | 原因                              | 修复                                                                                      |
| ---------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| `the op CLI was not found on PATH`             | `op` 未安装 / 不在 PATH           | 安装 CLI，或设置 `secrets.onepassword.binary_path`                                        |
| `op read failed for 'op://…': …`               | 会话锁定、令牌过期或无 vault 访问 | `op signin`，运行 `hermes secrets onepassword token` 轮换服务账户令牌，或授予服务账户访问 |
| `op read returned an empty value for 'op://…'` | 引用的字段存在但为空              | 在 1Password 中修复条目/字段（空值从不应用 — 你的现有 env var 保持不变）                  |
| `… is not an op:// secret reference`           | 映射值不是 `op://` 引用           | 用正确的 `op://vault/item/field` 形式重新设置                                             |
| `op read timed out`                            | 网络被阻塞或 1Password 慢         | 检查连接 / 桌面应用集成                                                                   |

启动警告现在包含 `→` 修复行，准确告诉你哪个命令修复失败。

## Caching

成功的、完整的拉取在进程内和磁盘上缓存于 `<hermes_home>/op_cache.json`（原子写入，模式 `0600`），因此背靠背的短寿命 `hermes` 调用不会为每个引用重新 shell `op`。缓存：

- 只存储解析后的密钥 **值** —— 从不存储服务账户令牌或任何原始认证材料（认证被指纹化进缓存键）；
- 当令牌、账户、`OP_SESSION_*` 变量或引用集变化时失效；
- 当拉取有任何每引用错误时 **不** 写入，因此短暂的认证失败不会被冻结 TTL；
- 当 `cache_ttl_seconds: 0` 时完全禁用 —— 读取 **和** 写入。

## Security notes

- 1Password 服务账户令牌可以读取账户有权访问的每个密钥。把它存储在 `~/.hermes/.env`（不是 `config.yaml`），如果泄露就从 1Password 撤销 + 重新生成。
- Hermes 拒绝让解析值覆盖令牌 env var 本身，即使 `override_existing: true`。
- `OP_SERVICE_ACCOUNT_TOKEN` 被从 agent 及其工具生成的进程（terminal、`execute_code`、后台进程、cron 脚本、CLI 助手）中剥离。`terminal.env_passthrough` 和 skill `required_environment_variables` 不能重新允许它，因此 agent 运行的 `op` 永远看不到令牌。同一 agent 的 Hermes 自己进程仍得到它：它的 `op` 子进程、它启动或重启的 gateway，以及 `key_cmd` 助手如 `op read`。要自己用服务账户运行 `op`，用你自己的 shell；要在 agent 的 terminal 中用 `op`，使用桌面应用集成或 Connect 服务器。
- `op` 子进程得到最小允许列表环境（认证/会话 vars + `PATH`/`HOME` 和 `op` 配置位置 vars `OP_CONFIG_DIR`/`XDG_CONFIG_HOME`），而不是 `os.environ` 的完整副本，因此 dotenv 之后的提供商凭证不会全部被子进程继承。当 `~/.config` 对 Hermes 用户不可写时设置 `OP_CONFIG_DIR`（容器中常见）。
- 引用被验证必须以 `op://` 开头，引用在 `--` 选项终止符之后传递，因此精心构造的值不能被解析为 `op` 标志。

## When NOT to use this

- **单机个人设置**，`~/.hermes/.env` 就够用。
- **无法访问 1Password 的气隙环境**。
- **CI/CD**，已有 secrets-injection 机制接好 —— 选一条路径，不要两条。

这个的好场景是多机集群、共享开发机、gateway VPS，或任何你想在多个 Hermes 安装间集中轮换和撤销的地方。
