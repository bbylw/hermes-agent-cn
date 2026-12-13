# 跨本地 profile 所有者的托管 rooms [#hosted-rooms-across-local-profile-owners]

托管 room 执行使用规范会话权威。每个 agent 运行自己的普通网关进程，只拥有自己的状态数据库。源 room 驱动器通过其私有的 OS 认证控制套接字联系目标所有者；它从不启动遗留会话 worker，也不打开目标数据库。

一个 room 可以容纳其网关服务的 agent：网关自己的 agent，以及在 `gateway.multiplex_profiles` 下多路复用器当前服务的每个 agent（每个被服务的 agent 在那里获得自己的权威与数据库）。对于主机作用域的连接（Desktop 的共享套接字、dashboard）这些不需要配置；这是 Desktop 的 New Group Chat 所走的路径。绑定到单个 agent 的连接容纳该 agent 加上其 `hosted_rooms.profiles` 条目命名的 agent，如前所述；命名被服务 agent 的条目必须指向其被服务的 home。另一个本地网关拥有的 agent 仅作为源 agent 配置中的显式目的地加入：

```yaml
hosted_rooms:
  profiles:
    helper: /absolute/path/to/profiles/helper
```

名字必须匹配目的地 agent 名，且目的地需要一个存活的所有者：它自己的网关（`gateway.standalone` agent）或另一个服务它的本地多路复用器。一个 home 对应一个名字。在主机作用域的连接上，被服务的 agent 无论其条目如何都保留其被服务的 home。命名已被其他名字容纳的 home 的条目，或格式错误的条目，被忽略并记录一行日志，且只有命名它的新成员被拒绝；已经容纳此类别名的 room 继续运行其其他成员。目录存在本身并不授权执行，因此已安装但未在此服务的 agent（parked，或被本 agent 无条目的网关拥有）在 room 创建时被拒绝，成员在拒绝中被命名。被服务 agent 的 `profiles/<name>` 目录是链接的也被拒绝：成员传输还不能按其名字到达它。配置条目作为 roster 元数据暴露，而不读取目的地 config 或 sessions。

同一多路复用器服务的两个 agent 之间的执行由驱动真实私有控制套接字的进程内测试覆盖。它尚未在实时多 agent 安装上认证，且 agent 目录是链接的成员不能运行 turn。

目的地在 submit 时与 dequeue 前，对源反查当前 room 所有权、成员资格、精确的持久 task 身份、hosted generation 与冻结的 prompt。它在自己的数据库中保留源命名空间的绑定。不可用的源或目的地失败关闭；保留的工作不会被静默重路由。此私有生产者接口不对公共 WebSocket 客户端可用。本地同 OS 用户信任适用于控制套接字。

启动在托管恢复之前发布 adapters。规范监督替换遗留 room 驱动器，避免竞争租约。完成的重试恢复相同 receipt 而无新推理。所有者崩溃后开始的工作是未知的，并暂停 followers。重试不能重放未知工作。拥有用户必须对确切的 room、member、task 与 hosted generation 使用 Discard；规范未知解析在源驱动器取消 receipt 之前提交。重复该确切 discard 会恢复丢失的确认。

Desktop 发现规范组并向捕获的连接、agent 与 room 发送控制。未知工作提供确认的 Discard，从不 Retry。现有仅渲染器的组需要显式的新的规范 room 创建；历史不会自动重放为新工作。规范工作区当前处理文本与执行控制；附件发布仍然是独立的 room 能力。
