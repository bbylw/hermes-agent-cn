# Command Helper 秘密来源

通过在启动时运行你自己的 helper 命令来解析凭证——任何带 CLI 的秘密库都可以：`keepassxc-cli`、`secret-tool`（GNOME Keyring）、`pass`、`gpg`、Vaultwarden 的 CLI，或一个 cat 出 tmpfs env 文件的脚本。helper 在 stdout 上打印 `KEY=VALUE` 行；Hermes 通过与 [Bitwarden](./bitwarden) 和 [1Password](./onepassword) 相同的编排器应用它们，因此你可以同时启用任意组合的来源。

## 工作原理

1. 你在 `config.yaml` 中配置 helper 命令（永远不在 `.env` 中——命令是配置，`.env` 存放值）。
2. 启动时，在 `.env` 加载之后，Hermes 通过 `/bin/sh -c` 运行 helper 一次，并用与 `.env` 相同的分词器读取其 stdout：`export` 前缀、`KEY = value`、引号与多行值，以及 `#` 注释都与 `.env` 中一样处理。`${VAR}` 引用不会展开。未加引号的值在 ` #` 处被截断（行内注释），因此包含行内注释的值请加引号。带引号的值会解码反斜杠转义（`\\`，双引号中还包括 `\n`、`\"` 等）。
3. 解析出的键流经标准优先级阶梯：除非 `override_existing: true`，否则 `.env`/shell 胜出；映射来源在争用变量上胜过这个批量来源；先认领者胜出。

```yaml
secrets:
  command:
    enabled: true
    command: "cat /run/user/1000/hermes-secrets.env"
    # 或任何输出 KEY=VALUE 行的 vault CLI：
    # command: "pass show hermes/env"
    # command: "secret-tool lookup service hermes-env"
```

## 配置

| 键                       | 默认值  | 作用                                                                                                       |
| ------------------------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `enabled`                | `false` | 总开关。                                                                                                   |
| `command`                | `""`    | 通过 `/bin/sh -c` 运行的 helper；必须在 stdout 打印 `KEY=VALUE` 行。                                       |
| `helper_timeout_seconds` | `3`     | 单次 helper 运行的硬超时。刻意收紧——helper 必须快速且**非交互**（无解锁提示、无触摸/PIN）。                |
| `override_existing`      | `false` | helper 值覆盖 `.env`/shell 值。默认关闭（与 Bitwarden/1Password 不同），因为本地 helper 不是集中轮换权威。 |

## 安全模型

- helper 命令字符串是**你的**配置——与你控制的 `.env` 文件同级信任。
- 输出硬限制 1 MiB；失控的 helper 无法卡住启动（超时时杀掉进程组）。
- helper 的 **stderr 被丢弃**——vault CLI 的诊断信息可能携带秘密材料，因此绝不会进入 Hermes 输出。失败只记录结构化字段（退出码 / 信号 / errno），绝不记录命令字符串。
- 仅空白的值被视为"无值"——占位条目永远不会流入 Authorization 头。
- 仅 POSIX（需要 `/bin/sh`）。Windows 上此来源报告自身未配置，启动继续。

## 失败模式

启动永远不会被阻塞。错误打印一行加 `→` 修复提示：

| 症状                                    | 原因                     | 修复                                                                |
| --------------------------------------- | ------------------------ | ------------------------------------------------------------------- |
| `secrets.command.command is empty`      | 启用但未设命令           | 在 config.yaml 中设置 `secrets.command.command`                     |
| `helper command failed`                 | 非零退出、超时、启动失败 | 在 shell 中手动运行 helper 查看真实错误（Hermes 故意丢弃其 stderr） |
| `helper output was not a KEY=VALUE map` | helper 打印了裸值或垃圾  | 让 helper 输出 dotenv 形式的行                                      |

## 何时用这个而非插件

命令来源是为没有捆绑集成的 vault 提供的逃生舱。如果你发现自己在长脚本里包装复杂的 CLI 操作，考虑改用真正的[秘密来源插件](../../developer-guide/secret-source-plugin.md)——插件提供缓存、来源标签和类型化配置。
