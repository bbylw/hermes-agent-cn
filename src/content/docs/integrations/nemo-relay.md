---
sidebar_position: 5
title: "NeMo Relay"
description: "记录 Hermes 模型与工具调用、导出追踪数据并配置 NeMo Relay 插件"
---

# NeMo Relay

[NeMo Relay](https://docs.nvidia.com/nemo/relay/v0.11.1/about-nemo-relay/overview) 可以让你沿着模型请求、工具调用和委派代理完整追踪一次 Hermes 对话。你可以查看运行了哪些命令、返回了什么结果、哪些模型请求进行了重试，以及本次运行的耗时分布。

Hermes 原生支持 Relay。只需正常启动 Hermes 即可，无需单独运行 Relay 守护进程、执行 `nemo-relay run` 命令或安装 Hermes 可观测性插件。

你可以先从本地追踪文件开始，随后按需选择保留文件、将追踪数据发送到仪表板，或保存完整的执行轨迹用于分析。Relay 插件还可以对导出数据进行脱敏处理，并补充成本和资源消耗指标。

除可观测性之外，Hermes 还会将模型和工具调用经过 Relay 的[中间件](https://docs.nvidia.com/nemo/relay/v0.11.1/about-nemo-relay/concepts/middleware)处理（包括异步中间件）。已配置的插件可以检查或修改请求与结果、执行策略检查，以及返回缓存的响应。可观测性脱敏则与此相互独立：它仅修改导出的副本，不会改变实时模型或工具的负载数据。

:::note[与 Hermes Relay 的区别]
NeMo Relay 负责代理的可观测性与中间件功能；而 [Hermes Relay](../user-guide/messaging/relay.md) 则用于将 Hermes gateway 连接到各消息平台。
:::

## 记录内容

Relay 会记录所有经由 Hermes `AIAgent` 对话路径执行的工作。当使用该路径时，这包括来自 CLI、TUI、Desktop、仪表板、ACP、消息 gateway、API 服务器、定时与批处理任务以及 Python 库的对话。

| 活动 | 可检查的信息 |
| --- | --- |
| 会话与轮次 | 开始/结束时间、父子关系、轮次结果以及已知情况下的工作目录。 |
| 模型请求与响应 | 提供商与模型、保留的消息及请求字段、模型输出、耗时与结果。 |
| 重试与回退 | 同一次逻辑模型调用下的独立提供商请求尝试，有助于区分单次面向用户的调用与完成该调用所需的多次尝试。 |
| Token 用量与成本 | 由提供商上报的用量。可选的定价插件在匹配到模型价格和可用用量数据时，还会补充估算成本。 |
| 工具调用 | 工具名称、调用 ID、参数、返回结果、耗时以及托管调用的结果。对于终端命令，还可以检查返回的输出和退出状态：以数据形式返回的错误不一定会把该 span 标记为失败。 |
| 流式输出 | 流生命周期、分块接收元数据、可用的用量与结束信息，以及在提供商格式支持时重构的完整最终响应。 |
| 委派代理 | 当 Hermes 存在此类关联时，记录启动它们的轮次下的子 Hermes 会话。 |
| 技能、记忆与 MCP | 通过 Hermes 工具发起的调用及其参数和结果。这些属于常规工具记录，并非对这些系统内部所有细节的单独追踪。 |

可用字段取决于提供商、编解码器、插件和导出格式。OpenAI Chat Completions、OpenAI Responses 和 Anthropic Messages 使用[提供商感知编解码器](https://docs.nvidia.com/nemo/relay/v0.11.1/integrate-into-frameworks/provider-codecs)。其他路由则使用通用 JSON 映射，可能会缺少规范化的模型字段。

### 解读单次运行

假设你让 Hermes 排查一个失败的测试。在追踪数据中，可以关注以下记录：

1. **`hermes.session`** 表示整个对话，**`hermes.turn`** 表示你的单次请求。
2. **`hermes.logical_llm_call`** 表示一次逻辑模型调用，其下会包含每次提供商尝试的子记录，例如 `openai.chat_completions`。
3. **`terminal`** 或其他工具作用域记录了 Hermes 运行的命令、参数、结果和持续时间。
4. 随着 Hermes 逐步得出答案，该轮次下还会记录后续的模型调用与工具调用。被委派的 Hermes 智能体可以拥有各自独立的子会话。

这能让你区分究竟是提供商请求过慢还是工具执行过慢，也能区分一次成功执行的工具调用与一次需要多次尝试才完成的模型请求。

### 不会自动记录的内容

Relay 不会捕获 Hermes 或你本机上的所有活动。斜杠命令、消息投递、语音转录和调度器内部账务记录均位于该对话路径之外。对外部 MCP 服务器的调用只会记录 Hermes 层面的请求和结果，不会记录该服务器内部的工具、子进程或网络活动。

流式分块标记仅包含接收元数据，而非每一个原始文本片段。资源测量是可选的：resource-metrics 插件会添加主机/进程级别的读数，而不是自动按工具或按沙箱统计。请参阅[可用插件](#available-relay-plugins)。

## 选择输出格式

你可以通过同一个可观测性组件将同一次运行导出为多种格式。不同格式用途各异，保留细节的方式也不尽相同。

| 输出格式 | 包含内容 | 适用场景 |
| --- | --- | --- |
| [ATOF](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/atof) | 以 JSONL 格式增量写入的单条作用域起止事件和标记。 | 检查已记录的字段、调试单次运行或将事件发送到自定义收集器。 |
| [ATIF](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/atif) | 按对话和工具步骤组织的完整 JSON 轨迹，在顶层代理作用域关闭时写入。 | 离线分析以及准备评估或训练数据集。 |
| [OpenTelemetry / OTLP](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/opentelemetry) | 发送到 OTLP 收集器的追踪数据，日志与指标可单独配置。已完成的 span 可在整个会话结束前显示。 | 在 Phoenix 或其他可观测性后端中查看耗时、失败情况和嵌套调用。 |

如果你想精确查看 Hermes 到底记录了什么，**请从 ATOF 开始**。如需追踪仪表板请使用 **OpenTelemetry**，如需完整的轨迹文件请使用 **ATIF**。ATIF 并非能够自动重放所有外部工具或模型调用的录制文件。

[快速入门](#quick-start-write-a-local-trace)会写入 ATOF 格式数据。下文的示例还将介绍如何接入 [Phoenix](#arize-phoenix)、[其他 OpenTelemetry 收集器](#other-opentelemetry-collectors) 或导出 [ATIF](#atif-trajectories)。

## 快速入门：写入本地追踪文件

### 开始之前

请先完成 Hermes 的常规安装配置，并确认你可以与你的模型提供商正常进行对话。

Hermes 使用 `nemo-relay>=0.11,<0.12`。其依赖配置会在以下平台的 **Python 3.14** 环境中安装 Relay：

| 操作系统 | 架构 |
| --- | --- |
| macOS | Apple silicon |
| Linux（包括 glibc 和 musl 发行版） | x86_64 或 ARM64 |
| Windows | x86_64 或 ARM64 |

该集成不支持 Intel Mac 和 Android/Termux。缺少 Relay 绑定不会阻止 Hermes 运行，但 Relay 记录与中间件功能将不可用。请使用常规的 Hermes 安装或更新流程，不要直接修改其托管环境中的软件包。请参阅 Relay 的[支持矩阵](https://docs.nvidia.com/nemo/relay/v0.11.1/reference/support-matrix)。

运行 `hermes doctor` 可检查当前机器是否已应用 Relay 配置。Hermes 会读取 Relay 的用户级和系统级配置文件；下方的可选覆盖配置仅替换用户级文件。已启用的可观测性组件也可能会继承环境中原有的 OTLP 端点设置。在假定某次测试仅会导出到本地文件之前，请先查阅[配置说明](#how-configuration-is-applied)。

### 1. 创建配置文件

在你准备启动 Hermes 的目录中，将以下内容保存为 `relay-plugins.toml`：

```toml
version = 1

[[components]]
kind = "observability"
enabled = true

[components.config]
version = 4
enable_full_payloads = false

[components.config.atof]
enabled = true

[[components.config.atof.sinks]]
type = "file"
output_directory = "./hermes-relay"
filename = "events.jsonl"
mode = "append"
```

这会将 [ATOF 事件](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/atof)写入 `./hermes-relay/events.jsonl`。相对输出路径基于 Hermes 的工作目录，而非配置文件所在目录。如果作为后台服务运行，请使用绝对输出路径。

`enable_full_payloads = false` 会减少重复记录的模型历史消息；但它**不会**移除提示词、响应、工具参数或工具结果。请将该文件视为敏感数据妥善保管。

### 2. 指定配置文件并运行 Hermes

在 macOS 或 Linux 上：

```bash
export HERMES_NEMO_RELAY_PLUGINS_TOML="$PWD/relay-plugins.toml"
hermes chat --oneshot -q "Use the terminal tool to run pwd, then report the result."
```

在 Windows PowerShell 中：

```powershell
$env:HERMES_NEMO_RELAY_PLUGINS_TOML = Join-Path (Get-Location) "relay-plugins.toml"
hermes chat --oneshot -q "Use the terminal tool to run pwd, then report the result."
```

该覆盖设置仅对从当前 Shell 启动的 Hermes 进程生效。对于日常使用，建议直接配置 Relay 的用户级文件，或者在启动 Hermes 服务的环境中设置该覆盖变量。修改 Relay 配置后请重启 Hermes。

### 3. 检查输出

在 macOS 或 Linux 上：

```bash
wc -l ./hermes-relay/events.jsonl
tail -n 1 ./hermes-relay/events.jsonl | python3 -m json.tool
```

在 Windows PowerShell 中：

```powershell
(Get-Content .\hermes-relay\events.jsonl).Count
Get-Content .\hermes-relay\events.jsonl -Tail 1
```

在输出中查找名称为 `hermes.session`、`hermes.turn` 以及对应模型操作的记录。如果 Hermes 运行了所请求的工具，还会出现 `terminal` 记录。每个作用域通常包含一条开始记录和一条结束记录，二者具有相同的 `uuid`；`parent_uuid` 则用于将其关联到父级作用域。记录条数取决于具体运行情况，且追加模式会在同一文件中保留之前运行的数据。

如果没有生成文件，请运行 `hermes doctor` 并检查 `hermes logs --level WARNING`。Relay 初始化失败不一定会阻止 Hermes 正常响应。

移除该环境变量覆盖只会恢复正常的 Relay 配置发现流程，**不会**关闭用户级或系统级的导出器。若要停止导出，请更新启用了对应导出目标的配置文件并重启 Hermes。`OTEL_SDK_DISABLED=true` 会禁用 Relay 的 OTLP 导出器，但不会禁用 ATOF 或 ATIF。
## 导出到收集器

在配置远程目标时，请保留一份本地 ATOF 文件。这有助于区分问题是出在 Hermes 的记录环节，还是出在导出器或收集器环节。

### Arize Phoenix

按照 [Phoenix 安装说明](https://arize.com/docs/phoenix/self-hosting)启动本地 Phoenix 实例。如需进行本地 Docker 测试，可运行：

```bash
docker run -d --rm --name hermes-relay-phoenix \
  -p 127.0.0.1:6006:6006 \
  arizephoenix/phoenix:latest
```

在 `relay-plugins.toml` 中现有的可观测性（observability）组件下添加以下配置块：

```toml
[components.config.opentelemetry]
enabled = true

[[components.config.opentelemetry.endpoints]]
type = "openinference"
endpoint = "http://127.0.0.1:6006/v1/traces"
transport = "http_binary"
service_name = "hermes-agent"

[components.config.opentelemetry.endpoints.resource_attributes]
"openinference.project.name" = "hermes-relay"
```

启动一个新的 Hermes 进程并完成一次请求。打开 [http://127.0.0.1:6006](http://127.0.0.1:6006) 并选择 `hermes-relay` 项目。请等待几秒钟以便批量导出完成。测试结束后，使用 `docker stop hermes-relay-phoenix` 停止本地测试实例。

此示例将 Phoenix 绑定到本机且未启用身份验证。对于共享部署环境，请遵循所用收集器的身份验证和部署说明。关于导出的字段详情，请参阅 Relay 的 [OpenInference 参考文档](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/openinference)。

### 其他 OpenTelemetry 收集器

Relay 提供三种 OpenTelemetry 链路追踪投影（projection）。投影决定了 Relay 事件如何转换为 span 和属性，而并非另一种文件格式。

| 投影            | 适用场景                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| `openinference` | 兼容 OpenInference 的 Agent、模型和工具 span，包括上文的 Phoenix 示例。                                               |
| `gen_ai`        | 适用于遵循标准 OpenTelemetry GenAI 约定的收集器。该模式会省略链路追踪中的 Relay 专属属性和非指标类标记。              |
| `full`          | 当你需要在 OTLP 后端查看详细事件视图时，保留 Relay 的作用域层级、元数据和非指标类标记。                               |

请选择收集器支持的投影类型。不同的投影必须使用各自独立的目标地址；Relay 会拒绝在同一端点上配置相互冲突的投影类型。如果你需要日志和指标信号，请单独配置对应的管道。

启用 Relay 的可观测性组件后，无需显式配置端点块，即可通过标准 OTLP 端点环境变量配置自动导出。显式配置的端点与自动导出器可以共存。在添加其他目标之前，请检查已继承的端点和请求头环境变量。详情请参阅 [OpenTelemetry 配置文档](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/opentelemetry)。

### ATIF 轨迹

要写入已完成的轨迹（trajectory），请添加以下配置：

```toml
[components.config.atif]
enabled = true
agent_name = "Hermes Agent"
model_name = "unknown"
output_directory = "./hermes-relay"
filename_template = "trajectory-{session_id}.json"
```

[ATIF](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/atif) 会在顶层 Agent 作用域关闭时写入轨迹。因此，长期运行的 Gateway 会话在生成完整的会话轨迹之前，可能就已经显示了单轮对话的 span；请参阅[持续运行 Gateway 会话](#continuous-gateway-sessions)。

文件名使用的是 Relay 轨迹标识符，不一定与 `hermes sessions` 显示的 ID 一致。如果需要将 ATIF 文件与链路追踪关联，请参阅 Relay 的[关联参考文档](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/about#correlating-trajectories-and-traces)。

## 可用的 Relay 插件

Relay 插件与 [Hermes 插件](../user-guide/features/plugins.md)相互独立。请在 Relay 的 `plugins.toml` 中配置它们，而不是使用 `hermes plugins enable`。Hermes 所使用的 Relay Python 包中包含以下组件：

| 插件                                                                                                    | 功能说明                                                                                                     | 是否影响实时调用？                                                                 |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [`observability`](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/about)     | 生成 ATOF 和 ATIF 文件，或进行 OpenTelemetry 导出。                                                          | 否；仅导出已记录的活动。                                                           |
| [`pii_redaction`](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/pii-redaction/about)     | 在导出前从可观测性数据副本中移除检测到的敏感值。                                                             | 否；模型和工具的载荷保持不变。                                                     |
| [`pricing`](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/model-pricing)                 | 根据配置的价格和上报的用量估算模型调用成本。                                                                 | 否；估算需要匹配的价格配置和可用的用量数据。                                       |
| [`resource_metrics`](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/resource-metrics)     | 通过轮询或快照收集 CPU、内存、进程、磁盘、网络以及受支持的 GPU 指标。轮询在启用前处于关闭状态。              | 不改写调用。部分读数为系统/设备级全局数据；可用性取决于平台和驱动程序。            |
| [`adaptive`](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/adaptive/about)               | 提供提示词缓存规划、响应缓存以及其他自适应功能。                                                             | 可能会影响。缓存命中时可跳过真实的提供商或工具调用。                               |
| [`nemo_guardrails`](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/nemo-guardrails/about) | 旧版 Guardrails 策略检查。**已弃用；新建配置请勿选择此项。**                                                 | 是；策略检查可能会影响实时执行。                                                   |

[NeMo Switchyard](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/switchyard) 是需要单独安装的 NVIDIA 模型路由插件，未随 Hermes 捆绑。请使用与你的 Relay 版本兼容的发布版本，并按照其安装说明进行安装。

若要配置可观测性，建议先启用 `observability`，按需添加 `pii_redaction`，然后再考虑成本估算或资源指标监控。会改变执行行为的插件需要结合你实际使用的提供商和工具进行测试。注意，可观测性脱敏不会清理响应缓存中的内容。

## 配置 Relay 插件

以下示例在快速入门的 `relay-plugins.toml` 基础上进行了扩展。对于其他组件，请点击上方列表中的配置链接查看。文件结构详见 Relay 的[配置参考文档](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/plugin-configuration-files)。

### 对导出数据中的常见敏感值进行脱敏

在同一个文件中添加第二个组件：

```toml
[[components]]
kind = "pii_redaction"
enabled = true

[components.config]
version = 1

[[components.config.profiles]]
mode = "builtin"
priority = 80

[components.config.profiles.builtin]
action = "redact"
detector = "email"

[[components.config.profiles]]
mode = "builtin"
priority = 90

[components.config.profiles.builtin]
action = "redact"
detector = "api_key"
```

此配置会从复制出来的可观测性数据中脱敏检测到的电子邮箱和 API 密钥。它不会对实时的工具或模型载荷进行脱敏，也无法覆盖所有类型的敏感数据。关于检测器类型和详细配置，请参阅 [PII 脱敏文档](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/pii-redaction/configuration)。

### 加载动态插件

按照插件作者的说明安装插件及其依赖项，然后将插件清单（manifest）添加到 Relay 配置中：

```toml
[[plugins.dynamic]]
manifest = "./plugins/example/relay-plugin.toml"
```

清单路径是相对于该配置文件而言的。如果插件文档中说明了配置字段，请将其放在 `[plugins.dynamic.config]` 下。

Hermes 会将配置传递给 Relay 的插件宿主（plugin host），由后者应用校验、兼容性、完整性和信任规则。仅添加清单条目无法绕过这些检查。请使用与你的 Relay 版本兼容的插件发行版，并遵循 Relay 的[安装与校验说明](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/discoverable-plugins)。

Hermes 不会在对话开始时下载构件或安装依赖项。原生插件在 Hermes 进程内运行；工作进程插件虽然在独立进程中运行，但并非安全沙箱。修改配置后请重启 Hermes，并测试插件文档中描述的行为以确认其正常工作。

:::caution[执行覆盖范围]
当初始化失败时，Hermes 仍可能在未加载 Relay 插件的情况下继续运行。对于同一会话中后续重叠的对话轮次，或嵌套在活跃托管回调内部的模型/工具调用，Hermes 也会跳过托管记录和中间件。当必须对每一项操作都进行检查时，切勿将此集成视为唯一的安全边界。
:::

## 配置如何生效

- 在没有显式覆盖的情况下，Relay 会先读取用户级配置文件，再读取系统级配置文件。
- 当设置 `HERMES_NEMO_RELAY_PLUGINS_TOML` 时，所选文件将替代用户级配置文件。但系统级配置文件仍然具有更高优先级。
- 动态插件记录遵循 Relay 的配置和策略规则，而不是由单独的 Hermes 加载器处理。
- 首个托管的 Agent 会为当前进程初始化一个 Relay 插件宿主。同一进程中的其他 Agent 将共享其中间件、导出器目标地址、插件代码以及插件凭据。
- 各个会话仍保持独立的作用域，但这并不意味着独立的插件策略。当不同 Agent 需要不同的导出目标或信任设置时，请使用独立的 Hermes 进程。
- 配置更改在进程重启后生效。如果读取的配置文件中没有任何已启用的组件或已选定的动态插件，则不会启用托管中间件。

运行 `hermes doctor` 可以查看实际生效的文件路径和校验结果。关于配置文件的查找位置和合并规则，请参阅 [Relay 配置参考文档](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/plugin-configuration-files)。

## 持续运行 Gateway 会话

Gateway 会话可能会持续打开数天之久。如需定期关闭会话级的 span 和轨迹，可以在 Hermes 的 `config.yaml` 中配置分段（segmentation）：

```yaml
gateway:
  telemetry:
    session_segments:
      on_compaction: false
      max_turns: 0
```

设置 `on_compaction: true` 可在上下文压缩后轮转 Relay 会话作用域；或将 `max_turns` 设为正数，以在完成指定轮次的对话后进行轮转。轮转发生在对话轮次边界处，不会重置 Hermes 对话。上述默认配置表示禁用分段功能。

## 数据与隐私

ATOF、ATIF 和 OpenTelemetry 导出的数据可能包含提示词、响应内容、工具参数与结果、工作目录、元数据以及错误详情。导出前请务必审查目标地址和具体数据内容。

- `enable_full_payloads = false` 仅能减少重复的历史记录，并不能过滤所有敏感内容。
- 请检查主机全局的 Relay 配置以及继承的 OTLP 端点变量；仅移除显式的文件路径覆盖并不代表退出数据导出。
- 建议优先使用 SDK 或环境变量为模型提供商配置身份验证。自定义请求字段和 `extra_headers` 可能会出现在复制的载荷中；切勿假定自定义凭据会被自动剥离。
- 必要时请配置并测试可观测性脱敏器（sanitizer）。它仅修改导出的副本，不会改变发送给模型或工具的数据。
- 正常关闭可以让 Relay 完成队列中的任务；而崩溃或强制退出可能会丢失缓冲中的记录。每个远程导出器都有各自的投递行为。

### 共享指标相互独立

Hermes 可选的[共享指标（shared metrics）](../developer-guide/relay-shared-metrics.md)收集的是有界的用量计数器，而非完整对话内容。数据收集与远程发送拥有各自独立的设置：

```yaml
telemetry:
  shared_metrics:
    enabled: true
    send: false
```

此示例仅启用了本地收集，而未启用共享指标发送器的远程发送功能。`send: false` 并不会禁用 Relay 导出器（包括通过继承的 OTLP 设置启用的自动导出）。配置 Relay 导出器也不会自动启用共享指标。当两者同时启用时，共享指标记录也会发送至 Relay 已配置的订阅者。专用的技能生命周期和加载计数器属于此可选模式；常规的技能工具参数和结果仍属于普通工具数据。
## 迁移旧版配置

此前的 Hermes `observability/nemo_relay` 插件以及旧版 `HERMES_NEMO_RELAY_ATOF_*` / `HERMES_NEMO_RELAY_ATIF_*` 导出器环境变量已不再作为配置方式。

`hermes update` 会迁移 Hermes `.env` 中受支持的旧版导出器变量。如需手动执行迁移：

```bash
hermes migrate relay
```

使用 `hermes migrate relay --all-profiles` 可迁移所有智能体主目录。除非已经设置了显式覆盖项，否则迁移命令会校验生成的配置，写入 `<hermes home>/relay-plugins.toml`，在该智能体的 `.env` 中设置覆盖项，并注释掉旧变量。生成的文件会替换用户配置文件；系统级配置仍然生效。请重启 Hermes 并检查输出。

请同时从 `plugins.enabled` 中移除此前的 Hermes 插件条目；导出器迁移不会自动为您执行此操作。如需手动迁移，请将导出器设置移入 `plugins.toml`。[内置插件迁移说明](../user-guide/features/built-in-plugins.md#nemo-relay-native-integration-migration-note)中提供了完整的迁移后配置示例。

## 故障排查

| 症状 | 排查项 |
| --- | --- |
| 没有生成追踪文件 | 运行 `hermes doctor`，检查 Relay 初始化警告，并确认输出目录可写。如果使用了覆盖配置，请检查对应文件是否存在。 |
| 文件位于非预期目录中 | 相对输出路径基于 Hermes 的工作目录。针对服务场景，请使用绝对路径。 |
| 出现重复记录 | 共享同一 UUID 的开始/结束记录对属于正常现象。如果出现重复的开始或结束记录，请检查旧的追加模式输出，以及是否有多个导出器指向同一目标。 |
| Hermes 正常工作但某个 Relay 插件未生效 | 初始化失败可能不会中断 Hermes 运行。请检查配置校验、插件兼容性、完整性、信任策略以及启动警告。 |
| 配置更改未生效 | 重启所属的 Hermes 进程。检查系统配置以及首个代理的进程级全局配置。 |
| 轮次已出现但父会话未出现 | 会话作用域可能仍处于打开状态。请正常结束会话或配置分段。 |
| 缺少某个模型调用或工具调用 | 检查是否存在重叠轮次、嵌套的托管回调、代理轮次之外的操作，以及所选提供商的编解码器支持情况。 |
| 出现非预期的远程导出 | 检查用户/系统配置以及继承的 `OTEL_EXPORTER_OTLP_*ENDPOINT` 环境变量。显式的 Relay 端点与自动导出可以共存。 |

如需了解更多详情，请在启动新的 Hermes 进程前启用 [Relay 运行日志](https://docs.nvidia.com/nemo/relay/v0.11.1/reference/operational-logging)。Relay 的运行日志与其导出的 OpenTelemetry 日志是相互独立的。

## 相关文档

- [Relay 可观测性](https://docs.nvidia.com/nemo/relay/v0.11.1/configure-plugins/observability/about)
- [Relay 插件开发](https://docs.nvidia.com/nemo/relay/v0.11.1/build-plugins/about)
- [Hermes 环境变量](../reference/environment-variables.md#nemo-relay)
- [Hermes 会话](../user-guide/sessions.mdx)
- [Hermes 委派](../user-guide/features/delegation.md)
