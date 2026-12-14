---
sidebar_position: 11
title: "唤醒词"
description: "免提“Hey Hermes”唤醒词——像使用“Hey Siri”一样通过语音开启会话"
---

# 唤醒词（“Hey Hermes”）

唤醒词功能可将 Hermes 变为横跨 CLI、TUI 和桌面应用的免提助手：只需开启一项设置，Hermes 便会在后台持续监听口头触发短语。说出唤醒词后，Hermes 会开启一个新会话，打开麦克风，通过常规的[语音流水线](./voice-mode.md)采集你的指令，并给出回复——就像“Hey Siri”或“Alexa”一样。你可以使用 `surface` 来指定由哪个端负责监听。

检测过程**完全在设备本地运行**。常驻监听程序仅关注唤醒短语；在你真正向 Agent 说出指令之前，没有任何音频会离开你的设备。

## 工作原理

1. 当配置 `wake_word.enabled: true`（或执行 `/wake on`）后，一个轻量级热词检测器会在你配置的输入设备上监听；若未设置 `wake_word.input_device`，则使用进程默认麦克风。
2. 听到唤醒短语后，检测器会自动暂停自身（释放麦克风），开启一个新会话，并借助语音模式的静音检测录制一句语音指令。
3. 你的语音会被转录并发送给 Agent。Agent 回复后，监听器会自动恢复，继续等待下一次唤醒词。

该功能**默认关闭**——在你主动开启之前，不会有任何程序进行监听。

在桌面应用中，只需**说出“stop”**（或“never mind”、“goodbye”、“cancel”、“that's all”）即可结束免提语音对话——这些口头指令会直接结束对话，而不会发送给 Agent。只有整句话完全匹配停止指令时才会触发结束，因此像“stop the docker container”这样的正常请求仍会照常执行。

## 远程桌面端（客户端采集）

当桌面应用连接到**远程** Hermes 后端（例如无头 Docker 主机或另一房间里的机器）时，后端通常**没有麦克风**。此时服务端 PortAudio 会报错：“Failed to open the wake-word microphone.”。

针对这种场景，Hermes 支持**客户端采集**（client capture）：

1. 桌面端以 `capture: client` 启动唤醒监听（当后端没有本地输入设备时，GUI 会自动启用该模式，也可按下方配置显式指定）。
2. 所选唤醒引擎依然**在后端运行**（使用相同的引擎和相同的模型）。
3. 桌面端打开**本地 Mac/PC 麦克风**，将音频重采样为 16 kHz 单声道 int16 格式，并通过 `wake.feed` RPC 持续传输短音频帧。
4. 检测到唤醒词后，后端像往常一样发出 `wake.detected` 事件；随后桌面端在客户端麦克风上启动常规语音流水线。

```yaml
wake_word:
  enabled: true
  capture: auto # auto | local | client
  # auto   — local PortAudio unless the desktop arms with client_capture
  # local  — always open the backend mic (CLI/TUI default)
  # client — always expect wake.feed PCM from the desktop (remote-friendly)
```

桌面端 GUI 在调用 `wake.start` 时始终会传入 `client_capture: true`，因此没有麦克风的远程后端会自动以客户端模式就绪监听。CLI 和 TUI 默认保持本地采集，除非你显式设置了 `capture: client`。

隐私说明：启用客户端采集时，唤醒用的 PCM 音频会通过已认证的桌面端↔后端 WebSocket 传输（与会话其余部分共用同一通道）。检测过程仍不会将音频发送给任何第三方唤醒 API；检测引擎仅在后端进程本地运行。

## 检测引擎

| 引擎             | 费用            | API 密钥               | 说明                                                                                                                                      |
| ---------------- | --------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **openWakeWord** | 免费            | 无                     | 通过 `pyopen-wakeword` 调用 TFLite。内置 **“hey hermes”** 模型。自定义模型需提供 `.tflite` 文件。不支持 Intel macOS 或原生 Windows ARM64。 |
| **sherpa**       | 免费            | 无                     | 支持针对输入文本短语的开放词汇检测。首次使用时会自动下载英文模型。支持原生 Windows ARM64。                                                |
| **Porcupine**    | 免费额度 / 付费 | `PORCUPINE_ACCESS_KEY` | Picovoice 引擎；支持内置关键词及自定义 `.ppn` 文件                                                                                        |

默认的提供方（provider）为 **`auto`**。它会按以下顺序选择第一个当前平台支持的引擎：**openWakeWord → sherpa → Porcupine**。这里的平台指的是 Python 后端所在的平台，而非远程桌面客户端：

- **原生 Windows ARM64 与 Intel macOS：** sherpa（免费，无需密钥）。
- **Windows x64、Apple Silicon 及受支持的 Linux 目标平台：** openWakeWord（免费，无需密钥）。

如果显式指定了某个提供方，即使当前平台不支持该引擎，配置也会保留该选择。Hermes 会直接报告环境依赖错误，而不会静默切换引擎。既有的显式配置不会被自动迁移。如需启用自动选择，请运行 `hermes config set wake_word.provider auto`。在你主动开启之前，唤醒词检测会保持**关闭**状态。

默认的短语标签为 **“hey hermes”**。对于 openWakeWord，Hermes 已内置训练好的 TFLite 模型。`pyopen-wakeword` 包中已包含共享的特征提取模型，因此该引擎启动时无需再下载模型。

如果所选引擎缺失，当你在启用唤醒词检测时，Hermes 会请求安装其对应的包管理器（PM）附加依赖。该安装行为受 `security.allow_lazy_installs` 控制。安装新的依赖环境后，可能需要重启 Hermes 才能加载引擎。打包好的发行版中已包含其目标平台所支持的引擎依赖。

尽管 `pyopen-wakeword` 的 macOS wheel 带有 `universal2` 标签，但其中包含的动态库仅支持 ARM64。因此 Hermes 会在 Intel Mac 和原生 Windows ARM64 上排除该引擎，而由 Sherpa 在这两个平台上提供无需密钥的检测能力。

Porcupine 的默认关键词是 **“jarvis”**，而不是“hey hermes”。它的 `phrase` 配置项仅作为显示标签；如需更改实际检测的唤醒词，请选择一个内置关键词或提供自定义的 `.ppn` 模型。你可以在 [console.picovoice.ai](https://console.picovoice.ai) 获取访问密钥，并将 `PORCUPINE_ACCESS_KEY` 保存在 Agent 的 `.env` 文件中，而不是 `config.yaml`。

受支持的 `pyopen-wakeword` wheel 面向搭载 macOS 15 及更高版本的 Apple Silicon、glibc 2.35 及更高版本的 Linux 以及 Windows x64。这些系统要求仅适用于该引擎，而非 Hermes 的全部功能。Termux 的核心/ACP 包中不包含此唤醒词技术栈。

## 快速开始

```bash
# In an interactive `hermes` session:
/wake on        # start listening (installs the engine on first use)
/wake status    # show phrase, provider, and state
/wake off       # stop listening
```

在桌面应用中，将鼠标悬停在输入框内的麦克风图标上，然后点击展开出的耳朵图标即可。当唤醒词处于监听状态时，耳朵图标会显示为实心状态。

该开关**即代表配置本身**：无论是通过 `/wake` 命令还是桌面端的耳朵按钮开启或关闭唤醒词，都会同步将 `wake_word.enabled` 写入 `~/.hermes/config.yaml`，使你的选择在多个会话间持久生效。开启时，只有在 Gateway 的监听器成功启动后才会写入该配置；如果无法启动（例如没有可监听的短语、引擎启动失败、作用域限定在其他端，或已被其他端占用），配置文件将保持原样。当桌面端由自身采集音频时，它会在该步骤之后才打开麦克风，因此如果麦克风权限被拒或设备缺失，配置仍会保持开启状态；此时开关会显示错误信息，你可以手动将其关闭。如果另一个端在监听初始化期间关闭了唤醒词，则以该后发操作为准，监听器会随之停止。如果配置无法写入（例如配置文件为只读），唤醒词在当前会话中仍会保持开启，开关会提示未能保存，并在下一次重新启用监听时再次尝试保存。你也可以手动修改配置：

```yaml
wake_word:
  enabled: true
```

## 配置

```yaml
wake_word:
  enabled: false
  surface: auto # eligible surface: "auto" | "cli" | "tui" | "gui"
  input_device: null # PortAudio input index or device-name substring; null = process default
  capture: auto # auto | local | client — where PCM is captured (see Remote desktop)
  provider: auto # auto | openwakeword | sherpa | porcupine (requires an access key)
  phrase: "hey hermes" # cosmetic label only — detection is keyed by the model/keyword below
  sensitivity: 0.6 # 0.0-1.0 — higher = stricter (fewer false triggers), consistent across all engines
  confirmation_frames: 3 # openWakeWord only — consecutive over-threshold frames required to fire
  start_new_session: true # start a fresh session on wake vs. continue the current one
  openwakeword:
    model: hey_hermes # bundled default, or an absolute path to a custom .tflite
  porcupine:
    keyword: jarvis # built-in keyword OR path to a custom .ppn
```

`sensitivity` 和 `start_new_session` 适用于所有三个引擎。对于 sherpa，`phrase` 用于指定要检测的短语。对于 openWakeWord 和 Porcupine，`phrase` 仅作为显示标签，实际检测的短语分别由其模型或关键词决定。

`input_device` 会直接传递给唤醒词监听器的 PortAudio（`sounddevice`）音频流。你可以填写数字设备索引，或填写能唯一匹配的设备名称子串。该配置仅影响唤醒词的音频采集；桌面端按住说话（push-to-talk）仍使用桌面应用自身的麦克风路径。

### 减少环境人声导致的误触发

openWakeWord 每次只对一个极短（约 80ms）的音频帧进行评分，因此背景对话中的某个杂音或偶然音素有时会让单帧分数超过阈值，从而意外触发唤醒词。以下两个参数可用于控制这一行为：

- **`confirmation_frames`**（默认为 `3`，仅适用于 openWakeWord）——触发唤醒前需要达到阈值的**连续**帧数。真正说出“hey hermes”时会在连续多个帧上保持高分，而环境杂音通常只会拉高单帧分数。如果在嘈杂环境中仍出现误触发，可适当调高该值（例如 `4`–`5`），代价是增加几十毫秒的延迟；设为 `1` 则恢复旧版“首帧超阈值即触发”的行为。
- **`sensitivity`**（默认为 `0.6`）——检测阈值，取值范围为 `0.0`–`1.0`。数值越高越严格（误触发越少）。这一方向在**所有**引擎中保持一致：对于 openWakeWord，它直接对应逐帧原始分数阈值；对于 sherpa，它会映射到关键词阈值；对于 Porcupine，内部会自动取反，以确保“数值越高越严格”同样成立。默认值 `0.6` 高于 openWakeWord 较为宽松的 `0.5` 基准线（该基准线容易放过“hey hor”等近似发音）；如果仍频繁误触发，可向 `0.8` 调高；如果经常漏检真实的“hey hermes”发音，则可适当调低。

`sherpa` 和 `porcupine` 引擎都在内部对完整短语进行解码，因此不存在单帧尖峰误触问题，它们会忽略 `confirmation_frames`（但仍遵循 `sensitivity`）。

现在使用 `openwakeword` 作为提供方名称时，会选用 [pyopen-wakeword](https://github.com/rhasspy/pyopen-wakeword)。其 wheel 包内置了 TFLite 库和共享特征模型。Hermes 默认使用自带的 `hey_hermes.tflite` 模型。ONNX 唤醒模型和 `inference_framework` 配置项已不再支持。

### 运行端（CLI、TUI、GUI）

唤醒词可在 Hermes 的全部三个端中使用，`surface` 用于指定当唤醒词触发时由哪一端持有监听器并开启新会话：

| `surface`      | 行为                                                   |
| -------------- | ------------------------------------------------------ |
| `auto`（默认） | 所有本地端均符合条件；最先启动监听的一端持有监听器。   |
| `cli`          | 仅经典 `hermes` CLI。                                  |
| `tui`          | 仅 `hermes --tui`。                                    |
| `gui`          | 仅桌面应用。                                           |

该检测器在设备本地运行且仅占用单个麦克风，因此同一时间只有一个端可以进行监听，即使各 Hermes 端运行在独立进程中也是如此。监听所有权具有粘性（sticky）：第一个符合条件的请求端会一直持有监听器，直到其主动停止监听、断开连接或进程退出为止。Hermes 不会静默故障转移到另一个已打开的端。如果你希望固定由某一端持有监听，而不是采用先占先得模式，请显式设置 `surface`。TUI 和桌面端 GUI 共用同一个 Python 后端（`tui_gateway`），该后端会在服务端运行检测器，并在录制语音指令期间将麦克风让渡给语音采集模块。
## 使用其他唤醒词

在 openWakeWord 和 sherpa 中，默认检测的唤醒词是“Hey Hermes”。Porcupine 则使用其配置的关键词（默认为“jarvis”）。如果你想使用其他词句来唤醒，在受支持的平台上，最简单的方式是使用开放词汇（open-vocabulary）引擎：

### 方案 A — sherpa（任意唤醒词，零训练）

直接输入你想要的唤醒词，它会在运行时进行分词——例如“hey coder”、“computer”、“wake up neo”，任意词句均可：

```yaml
wake_word:
  enabled: true
  provider: sherpa
  phrase: "hey coder" # detection key — just type your phrase
```

小巧的英文关键词识别（KWS）模型（约 13 MB）会在首次使用时自动下载一次。每个 agent 都可以设置自己的唤醒词——为你运行的每个 agent 配置“hey \<agent\>”。

### 唤醒指定 agent（桌面端） [#waking-a-specific-profile-desktop]

借助 sherpa 引擎，**一个**监听器就能唤醒**任意** agent。所有配置中包含 `wake_word.enabled: true` 的 agent 都会自动注册；未单独设置唤醒词时，默认使用 `hey <profile name>`（默认 agent 为 `hey hermes`）。即使唤醒词功能最初是在另一个 agent 界面下开启的，默认 agent 依然会响应自己的唤醒词；如果你希望阻止通过其他 agent 的监听器触发“hey hermes”，请在默认 agent 自身的配置中设置 `wake_word.enabled: false`。无论监听器是在哪个 agent 界面下启用的，唤醒词的路由规则完全一致，且匹配时不区分大小写、空格或兼容字符形式（例如“Hey Hermes”和全角“Ｈey Hermes”都会被识别为“hey hermes”）。每个 agent 的唤醒词及开关状态均从其加载的配置中读取，因此来自该 agent `.env` 的 `${VAR}` 变量以及托管设置同样生效。如果两个 agent 声明了相同的唤醒词，agent 自行设置的唤醒词优先于默认唤醒词（`hey <name>`，或默认 agent 的 `hey hermes`）；如果两者均为自行设置或均为默认唤醒词，则按 profile 顺序由排在前面的 agent 胜出，其中默认 agent 排在第一位。由哪个 agent 启动的监听器对此毫无影响。关键词模型无法拼读的唤醒词（例如包含重音字母或非拉丁文字的词句）也会被跳过。Gateway 日志以及桌面应用的唤醒词开关都会列出所有未被监听的唤醒词，例如“'Hey Team' is also set for b; it opens a”或“The wake model can't recognise 'Hey José' (Hermes)”。如果所有唤醒词都无法被监听，监听器将不会启动，且开关处会列出具体原因。`wake.status` 和 `wake.start` 会在 `unheard` 字段下返回这些条目，每条都带有值为 `cannot_spell` 或 `taken_by` 的 `reason`（以及保留该唤醒词的 agent）。说出某个 agent 的唤醒词，桌面应用就会实时切换到该 agent、在其中开启新会话并启动免提语音交互：

- “hey hermes” → 默认 agent
- “hey coder” → `coder` agent
- “hey trader” → `trader` agent

在监听器的 agent 上设置 `wake_word.profile_routing: false` 即可退出多 agent 路由，仅监听其自身的唤醒词（若未自定义则为 `hey <its name>`）。CLI 和 TUI 属于单 agent 进程：说出属于其他 agent 的唤醒词时，终端会打印切换命令（`hermes -p <profile>`），而不会直接路由切换。

名称会按其英文子词发音进行声学匹配：带有明显区分度的双词短语，且名称在 2 个音节以上时效果最佳。名称过短、包含大量非英语语音特征，或者两个 agent 名称发音相近，都会降低识别准确率——如有需要，可针对单个 agent 调整 `sensitivity`。

### 方案 B — openWakeWord（免费，已训练模型）

若要使用其他唤醒词，请获取或自行训练一个兼容的 openWakeWord TFLite 模型，并在配置中填写其绝对路径。Hermes 不会自动解析诸如 `hey_jarvis` 之类的内置名称，也不会代为下载对应模型。

```yaml
wake_word:
  enabled: true
  provider: openwakeword
  phrase: "computer"
  openwakeword:
    model: /absolute/path/to/computer.tflite
```

训练参考资料：

- [openWakeWord](https://github.com/dscripka/openWakeWord)
- [2026 training Colab](https://github.com/alfiedennen/openwakeword-colab-2026)

:::tip[选择有辨识度的唤醒词]
不易与日常对话混淆的唤醒词泛化效果最好。由两个音节组成且包含非常见词的短语（“hermes”就符合条件）比“hello”或“stop”等常见词效果更佳。
:::

### 方案 C — Porcupine（几秒内生成自定义关键词）

在 [Picovoice Console](https://console.picovoice.ai/) 中创建一个“Hey Hermes”关键词，下载 `.ppn` 文件，然后按如下方式配置：

```yaml
wake_word:
  enabled: true
  provider: porcupine
  phrase: "hey hermes"
  porcupine:
    keyword: ~/.hermes/wakewords/hey_hermes.ppn
```

在 `~/.hermes/.env` 中设置你的访问密钥：

```bash
PORCUPINE_ACCESS_KEY=your-key-here
```

## 环境要求

- 可用的麦克风以及 `sounddevice` + `numpy` 音频栈（与语音模式共用）。
- 用于转录语音指令的 STT 提供商——本地 `faster-whisper` 开箱即用；完整提供商列表见[语音模式](./voice-mode.md)。
- 用于播报回复的 TTS 提供商（默认的 `edge-tts` 无需密钥即可使用）。唤醒流程为全免提体验，因此只有在 STT 和 TTS 均就绪后开关才允许启用——可通过 `hermes tools`（Voice 部分）进行配置。
- 唤醒引擎依赖（会自动安装，或手动安装 `hermes-agent[wake]`）。

如果监听器无法启动，`/wake status` 会准确报告缺失的项目。

### 显示“Listening”但从未唤醒（macOS）

macOS 是按**进程**授予麦克风访问权限的。桌面应用中的 STT 能正常工作，仅说明*渲染进程（renderer）*拥有麦克风权限——而唤醒监听器运行在 Python *后端（backend）*中，需要单独授权。若未授权，CoreAudio 会向后端提供一个看似“正常”但始终只输出静音的音频流，导致界面显示正在聆听却永远无法触发唤醒。Hermes 能够检测到这一情况（`/wake status` 会显示“mic delivers only silence”；桌面端折叠语音菜单的触发器上也会显示相同提示）。
解决方法：前往“系统设置” → “隐私与安全性” → “麦克风” → 启用 Hermes 后端（在列表中可能显示为你的终端应用、`python` 或 Hermes），然后关闭并重新开启唤醒词开关。

### 显示“Listening”但接收到的全是静音（Windows）

桌面端的按键说话（push-to-talk）与唤醒词采集走的是不同的麦克风通道。按键说话使用桌面应用的浏览器音频采集，而唤醒词监听器则在 Python 后端中打开 PortAudio 流。因此可能出现其中一方正常，另一方却选中了静音或不可用的 Windows 输入设备的情况。

`/wake status` 会报告当前选中的输入设备及 Windows 音频宿主 API。如果它提示静音，请将 `wake_word.input_device` 设为可用 PortAudio 输入设备的数字索引或明确无歧义的名称，然后重新开关一次唤醒词：

```bash
hermes config set wake_word.input_device "Microphone Array"
```

使用 `null` 可恢复为进程默认设备：

```bash
hermes config set wake_word.input_device null
```

## 注意事项与限制

- **仅限本地界面。** 唤醒词功能运行在 CLI、TUI 和桌面 GUI 中——只要有本地麦克风可用即可运行。它不会在没有麦克风的消息 Gateway（Telegram、Discord 等）中运行。
- **同一时间仅占用一个麦克风。** 检测器会在录制指令期间释放麦克风，并在该轮交互结束后重新收回，因此不会与语音采集发生冲突。
- **隐私保护。** 热词检测在本地完成。如果频繁出现误触发，请调高 `sensitivity`；如果经常漏检，请调低该值。
