---
title: 委托提供方插件
sidebar_label: 委托提供方插件
---

# 委托提供方插件

委托提供方决定**每个 `delegate_task` 任务如何转换为子运行**：包括子智能体使用的模型、提供商、端点和推理力度，或者以哪个 Hermes 智能体身份运行。它还可以向 `delegate_task` 模式中添加按任务配置的参数（例如智能体名称枚举或带标题的模型选项枚举），以便模型为每个任务选择路由。

Hermes 核心负责整个子智能体生命周期：创建、隔离、叶节点/编排器角色、深度限制、并发控制、后台完成单元、停止扇出（stop fan-out）、结果组装、`output_schema` 校验以及进度上报。提供方只需回答“这个任务走哪条路由”。

当前生效的提供方由 `config.yaml` 中的 `delegation.backend` 指定；提供方自身的设置位于 `delegation.backends.<backend name>` 下。`default` 策略即现有的默认行为：每个子运行遵循 `delegation` 配置节（`delegation.provider`、`delegation.model`、`delegation.base_url` 等），当这些字段为空时则继承父级的路由。它本身也是一个插件，即内置的 `plugins/delegation/default/`（`kind: backend`，始终加载），通过与你编写的插件相同的 `ctx.register_delegation_provider()` 接缝进行注册；它同时也是最小的可完整运行示例。如果已配置的后端未安装或报告不可用，系统会**故障关闭（fail closed）**：`delegate_task` 返回包含该后端名称及修复方式的工具错误，不会启动任何子运行，且其模式参数也不会出现。使用 `/delegation` 可切换后端（见下文的 `agent.delegation_backends`）。

## 基本骨架

```python
# ~/.hermes/plugins/delegation-tiers/__init__.py
from agent.delegation_provider import DelegationProvider, DelegationRouteError


class Tiers(DelegationProvider):
    @property
    def name(self) -> str:
        return "tiers"                      # delegation.backend: tiers

    def task_parameters(self, config):
        tiers = self.settings(config).get("tiers") or []  # delegation.backends.tiers.tiers
        return {"tier": {
            "type": "string",
            "enum": [t["name"] for t in tiers],
            "description": "; ".join(f"{t['name']}: {t['description']}" for t in tiers),
        }}

    def description(self, config):
        return "Set `tier` per task to pick the model that fits it."

    def route_task(self, task, config):
        for t in self.settings(config).get("tiers") or []:
            if t["name"] == task.get("tier"):
                return {"provider": t["provider"], "model": t["model"], "label": t["name"]}
        if task.get("tier"):
            raise DelegationRouteError(f"Unknown tier {task['tier']!r}.")
        return dict(config)                 # no tier: the default route


def register(ctx):
    ctx.register_delegation_provider(Tiers())
```

```yaml
# plugin.yaml
name: delegation-tiers
version: 1.0.0
description: Pick a model tier per subagent.
```

```yaml
# config.yaml
delegation:
  backend: tiers
  backends:
    tiers: # == the backend name
      tiers:
        - {
            name: quick,
            description: Lookups and summaries.,
            provider: openrouter,
            model: google/gemini-3-flash-preview,
          }
```

```bash
hermes plugins enable delegation-tiers
```

## 接口定义

`DelegationProvider`（位于 `agent/delegation_provider.py`）继承自共享基类 `ProviderBase`。每个方法都会接收 `config`，即当前活动代理 `config.yaml` 中的 `delegation` 配置节：`dict(config)` 为默认路由，而 `self.settings(config)` 则是你所属后端的专属配置块 `delegation.backends.<name>`（未设置时为空）。请务必将自定义设置存放在此处，切勿直接放在核心 `delegation` 键的同级位置。

| 成员 | 是否必需 | 契约说明 |
| --- | --- | --- |
| `name` | 是 | `delegation.backend` 的配置值。`default` 保留给内置默认策略。 |
| `route_task(task, config)` | 是 | 返回单个任务的路由字典。`task` 包含 `goal`、`context`、`index` 以及模型为你声明的参数所提供的值。若要拒绝任务，请抛出 `DelegationRouteError`；其异常消息将作为模型读取到的工具错误返回。 |
| `task_parameters(config)` | 否 | 返回 `{name: json_schema}`，会合并到 `tasks.items.properties` 中。核心会在 `route_task` 运行前强制校验 `enum`，并拒绝与核心自有字段重名的参数（`goal`、`context`、`index`、`output_schema`、`images`、`group`、`role`、`toolsets`、`provider`、`model`、`base_url`、`api_key`、`api_mode`、`acp_command`、`acp_args`）。 |
| `description(config)` | 否 | 追加到 `delegate_task` 工具描述末尾的引导说明。 |
| `is_available()` | 否 | 不应发起网络调用。当你的后端被选中但该方法返回 `False` 时，委托会故障关闭：`delegate_task` 将返回指明后端名称及修复命令（`/delegation default` 或 `hermes config set delegation.backend default`）的工具错误；系统绝不会自行回退切换到 `default`。 |
| `settings(config)` | 继承 | 以映射形式返回 `delegation.backends.<name>`（未设置时为空）。请勿重写此方法。 |

### 路由

路由是一个字典，可包含以下任意键：

- `model`、`provider`、`base_url`、`api_key`、`api_mode`、`request_overrides`、`reasoning_effort`、`fallback_providers`：结构与 `delegation` 配置节完全一致，并由同一套凭据解析器进行解析。空路由会继承父级路由；`dict(config)` 即为默认路由。如果 `reasoning_effort` 不是已知的级别（`none`、`minimal`、`low`、`medium`、`high`、`xhigh` 等），系统会直接以工具错误拒绝该任务，而不会回退到父级级别；`delegation.reasoning_effort` 配置值本身仍保留其常规的“发出警告并继承”规则。
- `service_tier`：可设为 `normal`、`fast` 或 `ultrafast`。核心会使用与 `/fast` 相同的准入条件针对解析后的路由进行检查（对于 `ultrafast`，还会检查已登录 Codex 账号的模型目录）。如果路由不提供所请求的档位，该任务将被拒绝；否则该档位仅应用于当前子运行，并在子运行构建完成后重新应用，因此自定义提供商的 `extra_body` 无法将其恢复为其他档位。
- `profile`：某个 Hermes 智能体的名称。子运行将**以该智能体身份运行**：使用其 `config.yaml`、主模型与凭据（`model.default` 别名或命名提供商的解析方式与 CLI 启动时完全一致）、凭据池、回退链、推理配置（`agent.reasoning_effort` 和 `agent.reasoning_overrides`）、技能、`SOUL.md` 以及终端策略。核心会在子运行的构建、凭据租借以及每一轮对话期间绑定该智能体的作用域（HERMES_HOME 覆盖、密钥作用域、多路复用语义、终端策略），这与多路复用网关在路由对话轮次上应用的绑定机制相同，从而确保不会从发起方代理的环境中读取目标代理缺失的密钥。子运行的对话记录仍保存在发起方代理的会话数据库中（因为这属于父级任务的工作），且子运行会保留父级的工具集。在代理路由中，其他路由键会被忽略。
- `label`：用于标识该路由的简短文本（例如选项标题、智能体名称）。

未知的键会被丢弃。在代理路由中，`service_tier` 和 `reasoning_effort` 同样会被忽略。

未自带 `fallback_providers` 的非代理路由会继承 `delegation.fallback_providers`；若要为某条路由禁用回退，请返回 `"fallback_providers": []`。代理路由则会保留目标代理自身的回退链。

### 拒绝粒度为单个任务

来自 `route_task` 的 `DelegationRouteError`、后端未声明的参数、超出参数 `enum` 范围的值、未知的 `reasoning_effort`、路由不提供的服务档位，或无法解析路由凭据，都**只会拒绝该单个任务**：系统不会为其构建子运行，其结果条目为 `{"status": "error", "error": "<your message>", "route": {"backend": "<name>", "refused": true}}`，而其余任务仍会正常执行。后台调用会在其分派载荷的 `refused` 字段下列出被拒绝的条目。只有当所有任务均被拒绝时，整次调用才会作为工具错误返回。

### 结果中的 `route` 字段

由非默认后端路由的任务，其每条结果都会携带 `route` 字段：包括后端名称、标签（如有设置），以及组装结果时从子运行中读取到的实际运行信息：

```json
"route": {"backend": "model_map", "label": "deep", "provider": "openai-codex", "model": "gpt-6-astra",
          "reasoning_effort": "high", "service_tier": "fast"}
```

当应用提供商默认值时，`reasoning_effort` 为 `null`；当回退提供商接管执行时，会附加 `fallback_activated: true`。`default` 后端的子运行则不会改动结果条目。

## 选择器元数据与切换后端

`display_name` 和 `summary`（面向用户的单行描述，绝不会展示给模型）用于在 `/delegation` 等选择器中标注你的后端。插件通过 `ctx.delegation_backends` 进行访问（方法签名相同，`list_backends()` 返回普通字典）。它是一个宿主远程门面（host remote facade），因此在 `plugins.isolation: host` 模式下作用于 Hermes 主进程，而非插件宿主进程。核心代码则直接调用 `agent.delegation_backends`：

| 调用 | 作用 |
| --- | --- |
| `list_backends() -> list[BackendInfo]` | 首先列出 `default`，随后列出每个已注册的后端：`name`、`label`、`description`、`available`、`reason`（不可用时的修复方法）。 |
| `set_global_backend(name, *, session_key="", apply_now=False)` | 将 `delegation.backend` 写入当前活动代理的 `config.yaml`。当 `apply_now=True` 时，还会在下一轮对话重建 `session_key` 所指定会话的工具列表。在由包管理器管理的安装环境中会抛出 `PermissionError`；若后端无法运行（或在未提供 `session_key` 时设置 `apply_now`），则会抛出附带原因的 `ValueError`，此时不会写入任何配置。 |

用于编辑模型路由的插件命令可以在自定义标题下复用交互式模型选择器：`hermes_cli.auth_model_picker.prompt_model_selection(model_ids, current_model="", title="Select the model for this route:")` 会返回所选的模型 ID，或在用户取消时返回 `None`。

`session_key` 即插件命令处理器接收到的 `session_key`。一个会话会基于构建其 `delegate_task` 模式（即你的参数定义）时所用的后端来进行路由：核心会将其与会话的工具列表一并捕获，并共同固定在会话数据库行中，因此当新智能体继续该会话（如通过 Gateway 或 `--resume`）时，两者都会被一并恢复。由于该模式属于已缓存提示词的一部分，因此保存配置或手动编辑 `delegation.backend` 都不会影响正在运行中的会话，而只会从下一个会话（`/new`）开始生效。相反，传入 `apply_now=True`（即 `/delegation <backend> --now` 传入的参数）会在该会话的下一轮对话时重建工具列表，路由后端也随之切换：这相当于由用户主动选择触发一次提示词缓存失效，与 `/skills install --now` 的主动启用机制一致。此外，上下文压缩本身就会重建工具列表，并同步应用已保存的后端配置。如果某个任务携带了当前会话后端未声明的参数（例如模型自行编造的参数），系统会单独拒绝该任务，绝不会丢弃参数后按默认路由运行：

```
Task 0: the delegation backend is 'profile_routes', which does not take 'option' (declared by 'model_map'), so
this task was not started. This session's delegate_task was built for another backend: run
`/delegation profile_routes --now` to rebuild this session's delegate_task for 'profile_routes', or start a new
session with /new.
```

对于任何已安装后端均未声明的参数，系统也会以相同方式拒绝，并在提示开头附上“Resend it without ...”。
## 提示词缓存

`delegate_task` 的定义（包括你的参数和描述）在组装会话的工具列表时只会构建一次。对于给定的 `config`，`task_parameters` 和 `description` 必须是确定性的：相同的配置必须生成完全相同的字节内容。切勿根据时钟、网络或任何在会话期间会发生变化的内容来派生它们。

## 进程隔离

每个参数和返回值都是纯 JSON，因此提供程序在 `plugins.isolation: host` 下无需任何修改即可运行：Hermes 会持有一个继承自 `DelegationProvider` 的代理，且每次调用都会在插件宿主进程中运行。

## 测试

通过真实的发现路径，使用临时 `HERMES_HOME`（在其 `config.yaml` 中设置 `plugins.enabled`、`delegation.backend` 和 `delegation.backends.<name>`）加载插件，然后对行为进行断言：来自 `tools.registry.registry.get_definitions({"delegate_task"})` 的 `delegate_task` 定义包含你的参数，且 `agent.subagents.spawn.delegate_task(...)` 会将你选择的路由传递给每个子智能体。Hermes 仓库中的 `tests/tools/test_delegation_backends.py` 是一个完整示例。