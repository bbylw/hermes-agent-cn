---
title: Browser Vault Plugins
description: Add a password manager to browser_vault with ctx.register_login_backend, and the isolation rules it runs under
---

# Browser Vault 插件

插件可以为 `browser_vault` 工具添加密码管理器（KeePass、团队 vault、硬件支持的存储）作为登录来源，但仅在来自经验证的来源时：管理器的厂商通过插件目录，或 Nous（见 [谁能注册后端](#who-can-register-a-backend)）。然后智能体像使用内置 Hermes vault、1Password 和 Bitwarden 一样列出并填充该管理器的登录项：它看到 handles 与元数据，永远看不到密码。

浏览器登录后端与 [秘密来源](./secret-source-plugin.md) 是分开的。`SecretSource` 注册不会让密码管理器对 `browser_vault` 可用。

## 注册后端

**进程内**插件继承 `agent.vault_backends.base.LoginBackend` 并注册一个实例：

```python
from agent.vault_backends.base import LoginBackend
from agent.vault_store import VaultItemMeta


class KeePassBackend(LoginBackend):
    name = "keepass"            # 小写标识符；同时也是 config 键
    prefix = "keepass:"         # 必须恰好是 "<name>:"
    display_name = "KeePass"

    def list_items(self) -> list[VaultItemMeta]:
        ...  # 仅元数据：ids "keepass:<opaque>"、精确 HTTPS origins、identifier

    def get_meta(self, handle: str) -> VaultItemMeta | None:
        ...

    def resolve_password(self, handle: str) -> str:
        ...  # 每次填充一次调用，在页面 origin 匹配条目之后


def register(ctx):
    ctx.register_login_backend(KeePassBackend())
```

后端保持关闭，直到用户为智能体打开它：

```yaml
vault:
  keepass:
    enabled: true # 必须恰好是 true；安装的代码从不自动启用
```

无凭证获取或智能体状态读取地构造后端，并惰性读取活跃智能体的配置。注册是智能体作用域的，插件卸载时移除。

## 谁能注册后端

密码管理器集成仅来自经验证的来源。`ctx.register_login_backend` 接受：

- 与 Hermes 捆绑的插件，或
- 从 [Hermes 插件目录](./plugins/catalog-submission.md) 安装的插件，`tier: verified`（由密码管理器厂商自己发布）或 `tier: official`（由 Nous 维护），在目录的 reviewed pin 上。

其他所有插件在注册时被拒绝并记录一行命名此规则：手动放入 `~/.hermes/plugins/` 的插件、Git URL 安装、社区 tier 目录条目、用 `--ref` 移出 pin 的目录安装、用 `--allow-removed` 安装的、项目插件与 pip entry-point 插件。来源从 Hermes 自己的安装记录读取（`plugins/.install-metadata.json`，由安装器写入），从不从插件内的文件读取，因此仓库附带自己的 `.hermes-catalog.json` 也无用。没有 config 键能放宽此规则。

若你构建密码管理器并希望它进入 Hermes，从你自己的仓库提交插件到目录并申请 `verified` tier（目录准入规则 18）。厂商未发布集成的管理器，由 Nous 作为 `official` 条目提供。

## 隔离规则

Hermes 在 vault 工具看到插件后端之前，把它包装在 core 拥有的 adapter 中。这些规则无论插件如何实现其类都成立：

| 规则                    | 对你的后端意味着什么                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **仅自有命名空间**      | 你的 handles 是 `<name>:…`。Hermes 从注册名决定所有权，因此它从不调用你的 `owns()`，也从不把 `vault_…`（Hermes vault）、`op:…`、`bw:…` 或另一个插件的 handle 传给你。你的 `list_items()` 返回 id 在自有命名空间之外的条目被丢弃，`get_meta()` 回答的 id 不是请求的 handle 时被忽略。                                                                 |
| **handle 进，value 出** | `list_items()` 不接受参数；`get_meta()`、`resolve_password()`、`resolve_otp()` 与 `resolve_secret()` 只接受你的 handle，没有其他。你从不接收页面、CDP/浏览器会话、任务、其他 vault 条目或任何其他后端的解密值。                                                                                                                                      |
| **无主密码提示**        | Hermes 的解锁提示保留给内置管理器。`needs_unlock = True` 的后端在注册时被拒绝，插件后端从不提供 `unlock` 动作，因此用户从不被要求把主密码输入插件标注的对话框。通过你管理器自己的 agent、会话或 OS keychain 认证。                                                                                                                                   |
| **保留命名空间**        | 名字 `local`、`onepassword`、`bitwarden`、`vault`、`op` 与 `bw`，以及内置前缀内的任何前缀（`vault_x:`），被拒绝。另一个插件在智能体中已持有的名字也被拒绝：没有后端（内置或插件）可被替换或影射。`name` 与 `prefix` 必须是普通字符串属性，不能是 property，且类不能覆盖 `__getattribute__` 或 `__class__`：Hermes 在不运行你的代码的情况下判断注册。 |
| **默认关闭**            | 只有 `vault.<name>.enabled: true` 打开后端。                                                                                                                                                                                                                                                                                                         |
| **仅进程内**            | `ctx.register_login_backend` 在 `plugins.isolation: host` 下被拒绝，因为 `fill_context()` 是 server-local 上下文管理器。                                                                                                                                                                                                                             |
| **相同填充路径**        | 插件条目（密码与自动一次性码）与内置条目走相同的精确 origin 预检查、页面内 origin 重新断言、supervisor CDP 秘密求值（从不 argv）与支付确认。                                                                                                                                                                                                         |
| **秘密不进入对话**      | 你返回的值在到达页面前注册到浏览器结果脱敏边界。你的后端抛出的任何异常在到达工具结果、日志行或异常链之前被固定消息（`The <name> login backend failed.`）替换，因此错误文本中的秘密不能到达模型。类型错误的值以同样方式被拒绝。Hermes 在同一 guard 内把返回值（元数据字段、密码、码）复制到自己的普通对象，因此读取字段时抛出的错误也得到固定消息。   |

进程内插件是运行在 Hermes 内的普通 Python，因此这些规则是 API 契约，不是沙箱。它们保证 Hermes 从不把另一个后端的数据交给你；它们不能阻止同一进程中的任意代码读取文件。上面的来源规则决定 Hermes 向哪些插件提供此接缝；它也不是沙箱。

## 填充上下文

`fill_context()` 默认是 no-op。后端可以返回自己的上下文管理器，为整个操作锁定填充并冻结凭证引用/origin 配置，以便重载不能把旧元数据与新配置的秘密配对。Hermes 仅在填充你自己的 handles 时进入它（密码填充，以及通过页面内写入的 `browser_vault action=enter_code` 的自动一次性码），且仅在页面 origin 匹配你条目的 `get_meta()` 之后：其他 origin 的页面从不打开你的上下文。在上下文中 Hermes 再次调用 `get_meta()`，除非冻结条目仍绑定该页面 origin 否则拒绝填充，因此检查与解析秘密的 origin 来自同一快照。它以无参调用 `fill_context()`，并以 `(None, None, None)` 退出，因此你从不看到 core 的异常。即使填充失败也要在退出时释放。填充锁不序列化无关的浏览器导航。

## 编写错误

抛出带固定诊断的异常。Hermes 丢弃你的异常文本，但你自己的日志可能仍记录它，因此永远不要把凭证值或秘密管理器响应体放在其中。绝不要暴露返回密码的模型面向工具：它会绕过上面的所有规则。

## 浏览器页面后端

没有 CDP 端点的插件浏览器（Camofox 与自己的 REST 服务器通信）无法被 vault 的 supervisor 到达，因此 `browser_vault` 会以"无法确定当前页面 origin"拒绝每次填充。此类插件注册 `agent.browser_page_backend.BrowserPageBackend`：

```python
from agent.browser_page_backend import BrowserPageBackend


class MyBrowserPages(BrowserPageBackend):
    name = "mybrowser"

    def has_page(self, task_id: str) -> bool:
        ...  # 当此任务已有实时 tab 时为 True；回答时从不打开一个

    def evaluate(self, task_id: str, expression: str, *, secret: bool):
        ...  # 在该 tab 上运行脚本并返回其值；失败时抛出


def register(ctx):
    if hasattr(ctx, "register_browser_page_backend"):  # 旧 core 缺少此接缝
        ctx.register_browser_page_backend(MyBrowserPages())
```

当 `has_page(task_id)` 为 true 时，vault 通过 `evaluate` 而非 CDP 读取页面 origin、检查表单并写入密码。其他一切仍是 core 的：精确 origin 预检查与页面内重新检查、支付确认、Bot Desktop 接管检查、填充值的脱敏。秘密脚本（`secret=True`）到达时被包装，使页面异常在页面内回答，且该路径上的任何失败都以固定文本报告，因此你的异常从不到达模型。只通过把秘密保持在 argv 之外且明文离网的传输发送秘密脚本（loopback 或 HTTPS），绝不跟随带它的重定向，也绝不记录它。

上面的来源规则同样适用（捆绑，或目录 `verified`/`official` 在其 pin），且在 `plugins.isolation: host` 下注册被拒绝，因为填充脚本携带凭证，必须留在 Hermes 进程内。
