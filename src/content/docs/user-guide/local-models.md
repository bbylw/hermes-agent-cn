---
sidebar_position: 4
title: Local Models
description: 完全在本机运行模型 —— 无需账户、无需 API key、任何内容都不会离开你的电脑。
---

# Local Models

Hermes 可以完全在本机运行开放模型。它下载并管理推理引擎（llama.cpp），为你的硬件挑选每个模型的正确 build，并处理内存，因此你从不配置 context sizes、GPU layers 或 quantization。你选一个模型；Hermes 做其余的事。

任何内容都不会离开你的电脑：无需账户、无需 API key，模型下载后无网络访问。

## Desktop availability and downloads

Local Models 在 desktop app 上对 macOS、Windows 和 Linux（x64 和 arm64）默认开启，在每个 release channel。其他平台启动 app 时加 `--local` 显示它。Desktop bundles 把 llama.cpp 留出 base installer（匹配 source installs），因此用户 upfront 不下载 unused GPU backends；从 **Settings → Providers → Local Models** 或 Quickstart 安装只把 pinned build for your hardware fetch 进 PM 的 writable tools store，不是任意 latest llama.cpp download。Windows 11 在 Smart App Control enforced 时，upstream unsigned llama.cpp downloads 可被 block 直到 signed Windows runtime archives hosted。

在 engine installs、engine updates、catalog models、Hugging Face downloads 和 quickstart 上使用 **Pause** 和 **Resume**。Paused jobs 离开并重新打开 Local Models 时仍可见。Pause 在 chunk boundary 停止 transfer；unpacking、verification 和 server activation 是 separate phases。

PM 从 `pm/lock.json` 中的 URLs 和 SHA-256 pins 下载每个 engine component，包括 CUDA runtime DLLs。Model weights、split GGUF parts、vision projectors 和 draft models 使用 same downloader。Byte progress 覆盖 whole download plan，包括 completed files 和 resumed ranges。Quickstart 把 engine 和 model progress 标为 separate stages。

Partial downloads 使用 PM 的 writable `cache/partials` area，在 signed app package 之外。Range-capable hosts resume missing bytes。无 Range 支持的 hosts 重启 current file。Completed files 被 reuse。

## Getting started

1. 打开 **Settings → Providers → Local Models**（或 onboarding 时选 **Run models locally**）。
2. 点击 **Install runtime**。Hermes 为你的硬件下载 official llama.cpp build（几百 MB），verify 它，并 keeps it updated。
3. 从 catalog 选一个 model 并点击 **Download**。
4. 点击 **Use**。新 chats 现在 run on local model。

这就是 whole flow。server 随 Hermes 启停，restarts survive app restarts，切回 cloud provider 是 model picker 里 one click。

从 terminal，`hermes model` → **Local models** 运行 same setup：它 lists catalog priced for your machine（★ marks recommendation），installs pinned engine，downloads model with live progress，starts server，makes model your default。磁盘上已有 models 也会 offered。Ctrl+C pause 下载；再次选择 model 恢复它。

## How Hermes picks what to download

catalog 中每个 model 在下载前针对 **your machine** priced。每行显示：

- **Memory fit** — green（*Fits your GPU*：完全在 GPU memory 运行）、amber（*Uses system RAM*：works, but slower）或 red（*Too big for this machine*）。
- **Context** — model 启动的 window 和它能 grow to 的 maximum。
- 为你的硬件选中的 build 的 download size。

Models ship in several quality grades（quantizations）。Hermes 挑 highest-quality build that runs fully on your GPU；内存更少的 machines 得到 same model 的 more compact build with same guarantees。低于 4-bit quality loss 太 severe，因此 Hermes 从不 offers 小于 that 的 builds —— 不能在 4-bit build spilled to system RAM 上运行的 machine simply can't run that model。

不适合的 models 仍 visible with reason，因此你 always know hardware upgrade would unlock 什么。

Hermes 推荐 highest-quality model that runs entirely in GPU or unified memory at predicted 20 tokens per second 或更高。machine 的 maker 可设 different default，Hermes whenever it fits 推荐 that model。当没有 model 达到 floor，Hermes 推荐 none，你仍可 choose any model that fits。

## How memory management works

Local models live or die by memory placement，因此 Hermes 端到端 manage 它且 expose 无 knobs：

- **Models start at a context window that fully fits your GPU** 并 grow toward native maximum as conversation needs more room。长 sessions 你可能 see "Context window grown" in status feed —— 那是 window expanding，不是 error。
- **Every recommended model gets at least a 64K context window。** 当 model 比 GPU memory 更大，Hermes deliberate 放 overflow in system RAM in order that hurts least（expert weights first，never attention cache），trading some speed to protect context guarantee。
- **Memory fit includes launch configuration**，不只 model file：context state、runtime buffers、vision projector 和 MTP buffers 全 count。对 multi-token prediction（MTP），Hermes 用 smaller batches 当 larger batches 会在 same context window spill。MTP stays enabled。grown window restored after restart 时 same calculation runs。
- **Conversation compression follows a growth check。** 若 larger window cannot fit、generation 太 slow，或 native maximum reached，Hermes compress instead of claiming server did not receive 的 window。
- Idle models 15 分钟后 unloaded to free GPU memory；下次 message 自动 reload。

## The status bar

Right-click status bar 并 enable **System resources** to see live GPU utilization、GPU memory 和 RAM while local models run。context meter always reflects window model 实际 running with。

## Finding more models

catalog 是 curated starting point，不是 boundary。same page 的 **Find more models** section 搜索 all of Hugging Face：

- Results 显示 download counts 和 per-file fit check sized to your machine，因此下载前 you know whether build runs fully on your GPU。
- 你下载的任何东西 behave exactly like catalog model —— Hermes reads model file itself to pick context window 和 memory placement。唯一 difference：community models 不 carry our "validated" testing badge。
- 已有 `.gguf` on disk？**Add model file** links it into your library without copying（original stays where it is），immediately usable。

## Using your own llama-server

若 llama-server 已在本机 running，Hermes 检测并使用它 instead of starting own。Point a custom endpoint at any OpenAI-compatible server for full manual control — managed runtime 是 default，不是 requirement。你可以输入 server root（例如 `http://127.0.0.1:8080`）或 full `/v1` URL：endpoint test tries both 并 saves variant that actually served `/models`，因此 chat requests go to same prefix model list came from。手动 setups（Ollama、MLX、custom builds、headless CLI machines），见 [Run Hermes Locally with Ollama](../guides/local-ollama-setup.md) 和 [Run Local LLMs on Mac](../guides/local-llm-on-mac.md)。

## Configuration

managed runtime 由 `config.yaml` 的 `local_runtime` section 控制。desktop UI writes these values for you；documented for CLI and headless use：

```yaml
local_runtime:
  enabled: false     # true = start managed server with Hermes.
                     # The desktop "Use" button sets this automatically.
  backend: auto      # auto | cuda | metal | vulkan | hip | cpu
  detect_ports: [8081]  # extra ports to probe for a llama-server you run
                        # yourself (the default probe is :8080 only)
```

Running `llama-server` yourself on fixed port works with same `model.provider: llamacpp` selection — either list port in `local_runtime.detect_ports`，或 define endpoint explicitly under `providers:`（explicit entry wins over server detection）：

```yaml
providers:
  llamacpp:
    base_url: http://127.0.0.1:8081/v1
    model: my-model
```

`/model` → **Local** picker row 和 `provider: llamacpp` resolve to that server；无 server reachable 时 error names local runtime（"the local model server isn't running"）instead of unknown-provider 或 missing-API-key message。

Engine versions 只来自 PM's lockfile，不是 `local_runtime.tag` override。Boot 用 installed PM engine without downloading。新 pin available 时，用 desktop update button install。

Models live in machine-shared `models/` directory。Engine binaries live in PM's store；`runtimes/llamacpp/` holds mutable presets 和 server state。选 local model 作 main model 使用 standard `model.provider: llamacpp` + `model.default` settings。

## Requirements and limits

- **Windows:** CUDA on supported NVIDIA targets，Vulkan on x64，或 CPU。**Linux:** CUDA on x64 和 arm64 NVIDIA（needs CUDA 13 driver），Vulkan，或 CPU。**macOS:** Metal 或 CPU。HIP/ROCm 是 supported x64 targets 上 explicit choice。Unsupported backend/target pairs fail before any download。
- `backend: auto` prefers CUDA for NVIDIA 和 Vulkan for AMD 和 Intel GPUs，然后 falls back to builds listed above for your platform（no GPU 时 CPU）。CUDA build runs RTX 30、40 和 50 series cards on any CUDA 13 driver。older NVIDIA GPU（RTX 20、GTX 16、T4、A100、H100）needs driver at least as new as build's CUDA toolkit；older driver 时 `auto` uses Vulkan，更新 driver 带回 CUDA。`auto` 也 uses Vulkan with driver from before CUDA 13，和 GTX 10 series 或 older card，CUDA build 不支持。`backend: cuda` as given used。Behind Vulkan 或 HIP engine，discrete card sized from own memory（system RAM 是 spill space）且 each launch subtracts what other programs hold on it；integrated GPU shares system RAM 并 sized from that。Quickstart installs engine before choosing model，因此 pick reflects card。
- GPU with 8 GB+ memory comfortably runs small catalog models；16 GB+ runs 27–35B models at high quality。
- Model completeness checked against server's response，不是 catalog size estimates。Interrupted transfers retain partials for resume；incomplete files not published。Engine archives SHA-256 verified before use。
- Deleting a model removes every file it staged，包括 vision adapters 和 speculative-decoding companions。
