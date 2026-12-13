---
title: 公共子智能体生命周期 API
sidebar_label: 子智能体生命周期 API
---

# 公共子智能体生命周期 API

插件可以在不导入 `agent.subagents.spawn`、网关内部、TUI 状态或 `AIAgent` 字段的情况下，启动并监督全新的 Hermes 子会话。服务从当前智能体轮次解析父级，因此在 CLI、网关、非交互和 kanban-worker 会话中都能工作。在活跃的智能体轮次之外启动会以 `No active Hermes parent session` 失败关闭。当插件运行在 `plugins.isolation: host` 下时，门面也仍然可用。

请求接受 `goal`、`context`、`role`、`model`、`provider`、`allowed_toolsets`、`blocked_tools`、`working_directory`、`parent_session_id`、`correlation_id`、`metadata` 和 `timeout_seconds`，受下列限制约束。

```python
from agent.subagent_lifecycle import SubagentLaunchRequest

def launch_review(ctx):
    # 在智能体轮次活跃时，从插件工具或钩子中调用。
    service = ctx.subagent_lifecycle
    handle = service.launch(SubagentLaunchRequest(
        goal="Review this change for regressions.",
        context="Only inspect the supplied repository.",
        role="leaf",
        correlation_id="review-42",
        allowed_toolsets=("file",),
    ))
    # 如需，持久化 handle.to_dict()。
    if service.wait(handle, timeout_seconds=2).timed_out:
        return handle.to_dict()
    return service.result(handle)
```

`SubagentHandle` 可序列化，携带版本化的不透明能力。请求和句柄也可以以映射形式到达，包括插件宿主的 wire 记录。把句柄传回 `status`、`wait`、`cancel`、`steer`、`result` 或 `reconnect`；畸形或伪造的句柄返回 `UNKNOWN`/`UNKNOWN_HANDLE`，无法访问子进程。

`steer(handle, text)` 把文本排队到子进程的下一次迭代边界，并在子进程仍接受引导时返回 `True`。对空文本、未知或伪造句柄、归属其他父会话的句柄，或已完成/停止接受引导的子进程，返回 `False`。

稳定状态为 `PENDING`、`STARTING`、`RUNNING`、`SUCCEEDED`、`FAILED`、`INTERRUPTED`、`CANCEL_REQUESTED`、`CANCELLED` 和 `UNKNOWN`。

`cancel(handle, reason=...)` 是协作式的：它请求子智能体在下一个安全边界中断，并返回 `CANCEL_REQUESTED`；只有 `wait` 或 `result` 观察到终态时才声称完成。终态结果不可变、幂等、限制在 32k 字符内，省略转录和隐藏推理，并包含稳定的 result hash。

此 API 是生命周期管理的异步执行。子进程的构造与完成使用与 `delegate_task` 相同的宿主所有路径，包括父工具解析恢复、内存通知、序列化的 `subagent_stop` 钩子、资源清理和子进程成本汇总。它不改变 `delegate_task` 工具、批处理委派或其网关/TUI 显示。初始实现把元数据和终态结果在进程内保留一小时。进程重启后，`reconnect` 返回 `RECONNECT_UNAVAILABLE`，绝不启动替代子进程。运行中的 Python 线程也无法在进程退出后存活；调用方必须把那些句柄视为因进程退出而中断。

请求是失败关闭的：goal/context/metadata 大小有上限，未知或可能放宽父级范围的工具集被拒绝（插件注册的工具集算已知），按工具阻断、工作目录覆盖和每次启动的超时都明确被拒绝，直到 Hermes 能在不削弱隔离的前提下支持它们。用 `allowed_toolsets` 收窄子进程；Hermes 现有的不安全工具阻断仍然强制执行。

## 路由

子进程遵循 `delegation` 配置（`provider`、`model`、`base_url`、`api_key`、`api_mode`、`request_overrides`），与 `delegate_task` 子进程完全一致。请求的 `model` 覆盖配置的模型。可选的 `provider` 为本次启动命名一个已配置的提供商，优先级：请求 > 委派配置 > 父级；所选提供商提供自己的凭证包。无法解析的提供商在启动前抛出 `SubagentLifecycleError`。核心不对模型暴露 `provider`：由插件选择，例如来自操作员配置。

生命周期 API 不查询 `delegation.backend`：启动子进程的插件已经选择了路由。要改变 `delegate_task` 如何路由模型的子智能体，请编写[委派提供商插件](delegation-provider-plugin.md)。
