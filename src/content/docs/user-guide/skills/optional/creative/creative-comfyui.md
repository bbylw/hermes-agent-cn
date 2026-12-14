---
title: "Comfyui — 通过扩散工作流生成图像、视频和音频"
sidebar_label: "Comfyui"
description: "通过扩散工作流生成图像、视频和音频"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Comfyui

通过扩散工作流生成图像、视频和音频。

## 技能元数据

|           |                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源      | 可选 — 使用 `hermes skills install official/creative/comfyui` 安装                                                                              |
| 路径      | `optional-skills/creative/comfyui`                                                                                                              |
| 版本      | `5.1.0`                                                                                                                                         |
| 作者      | ['kshitijk4poor', 'alt-glitch', 'purzbeats']                                                                                                    |
| 许可证    | MIT                                                                                                                                             |
| 支持平台  | macos, linux, windows                                                                                                                           |
| 标签      | `comfyui`, `image-generation`, `stable-diffusion`, `flux`, `sd3`, `wan-video`, `hunyuan-video`, `creative`, `generative-ai`, `video-generation` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# ComfyUI

通过 ComfyUI 生成图像、视频、音频和 3D 内容，使用官方 `comfy-cli` 进行安装和生命周期管理，并通过直接的 REST/WebSocket API 执行工作流。

## 技能内容概览

**参考文档（`references/`）：**

- `official-cli.md` — 所有 `comfy ...` 命令及其参数标志
- `rest-api.md` — REST + WebSocket 端点（本地 + 云端）及请求载荷结构
- `workflow-format.md` — API 格式 JSON、常见节点类型及参数映射
- `template-integrity.md` — 将 `comfyui-workflow-templates` 从编辑器格式转换为 API 格式：Reroute 绕过、点分动态输入键（`values.a`、`resize_type.width`）、云端特性与限制（302 重定向、免费版单并发任务限制、1080p 显存上限）、兼容 Discord 的 ffmpeg 拼接。由 [@purzbeats](https://github.com/purzbeats) 编写。每当基于官方模板开始时，请先加载此文档。

**脚本（`scripts/`）：**

| 脚本                | 用途                                                                   |
| ------------------- | ---------------------------------------------------------------------- |
| `_common.py`        | 共享 HTTP 请求、云端路由、节点目录（请勿直接运行）                     |
| `hardware_check.py` | 探测 GPU/显存/磁盘空间 → 推荐本地运行或 Comfy Cloud                    |
| `comfyui_setup.sh`  | 硬件检测 + 安装 comfy-cli 与 ComfyUI + 启动 + 验证                     |
| `extract_schema.py` | 读取工作流 → 列出可控制参数与模型依赖                                  |
| `check_deps.py`     | 针对运行中的服务器检查工作流 → 列出缺失节点/模型                       |
| `auto_fix_deps.py`  | 运行 check_deps 后自动执行 `comfy node install` / `comfy model download` |
| `run_workflow.py`   | 注入参数、提交任务、监控进度并下载输出（HTTP 或 WS）                   |
| `run_batch.py`      | 使用参数扫描多次提交工作流，并按账户等级并发执行                       |
| `ws_monitor.py`     | 实时 WebSocket 任务执行查看器（实时进度）                              |
| `health_check.py`   | 验证检查清单运行器 — comfy-cli + 服务器 + 模型 + 冒烟测试              |
| `fetch_logs.py`     | 获取指定 prompt_id 的回溯日志或状态消息                                |

**示例工作流（`workflows/`）：** SD 1.5、SDXL、Flux Dev、SDXL img2img、SDXL 局部重绘（inpaint）、ESRGAN 放大、AnimateDiff 视频、Wan T2V。请参阅 `workflows/README.md`。

## 适用场景

- 用户要求使用 Stable Diffusion、SDXL、Flux、SD3 等模型生成图像
- 用户希望运行特定的 ComfyUI 工作流文件
- 用户希望串联多个生成步骤（文生图 → 放大 → 人脸修复）
- 用户需要 ControlNet、局部重绘（inpainting）、图生图（img2img）或其他高级流水线
- 用户要求管理 ComfyUI 队列、检查模型或安装自定义节点
- 用户希望通过 AnimateDiff、Hunyuan、Wan、AudioCraft 等生成视频/音频/3D 内容

## 架构：双层设计

<!-- ascii-guard-ignore -->

```
┌─────────────────────────────────────────────────────┐
│ Layer 1: comfy-cli (official lifecycle tool)        │
│   Setup, server lifecycle, custom nodes, models     │
│   → comfy install / launch / stop / node / model    │
└─────────────────────────┬───────────────────────────┘
                          │
┌─────────────────────────▼───────────────────────────┐
│ Layer 2: REST/WebSocket API + skill scripts         │
│   Workflow execution, param injection, monitoring   │
│   POST /api/prompt, GET /api/view, WS /ws           │
│   → run_workflow.py, run_batch.py, ws_monitor.py    │
└─────────────────────────────────────────────────────┘
```

<!-- ascii-guard-ignore-end -->

**为什么采用双层架构？** 官方 CLI 非常适合安装和服务器管理，但对工作流执行的支持非常有限。REST/WS API 恰好填补了这一空白 — 脚本负责 CLI 无法完成的参数注入、执行监控和输出下载。

## 快速开始

### 检测环境

```bash
# What's available?
command -v comfy >/dev/null 2>&1 && echo "comfy-cli: installed"
curl -s http://127.0.0.1:8188/system_stats 2>/dev/null && echo "server: running"

# Can this machine run ComfyUI locally? (GPU/VRAM/disk check)
python scripts/hardware_check.py
```

如果尚未安装任何组件，请参阅下方的**安装与引导** — 但请务必先运行硬件检查。

### 一行命令健康检查

```bash
python scripts/health_check.py
# → JSON: comfy_cli on PATH? server reachable? at least one checkpoint? smoke-test passes?
```

## 核心工作流程

### 第 1 步：获取 API 格式的工作流 JSON

工作流必须采用 API 格式（每个节点包含 `class_type`）。获取来源包括：

- ComfyUI Web UI → **Workflow → Export (API)**（新版 UI）或旧版 UI 中的“Save (API Format)”按钮
- 本技能的 `workflows/` 目录（开箱即用的示例）
- 社区下载（Civitai、Reddit、Discord）— 通常为编辑器格式，必须先加载到 ComfyUI 中再重新导出

编辑器格式（顶层包含 `nodes` 和 `links` 数组）**无法直接执行**。脚本会检测到此格式并提示你重新导出。

### 第 2 步：查看可控制的参数

```bash
python scripts/extract_schema.py workflow_api.json --summary-only
# → {"parameter_count": 12, "has_negative_prompt": true, "has_seed": true, ...}

python scripts/extract_schema.py workflow_api.json
# → full schema with parameters, model deps, embedding refs
```

### 第 3 步：带参数运行

```bash
# Local (defaults to http://127.0.0.1:8188)
python scripts/run_workflow.py \
  --workflow workflow_api.json \
  --args '{"prompt": "a beautiful sunset over mountains", "seed": -1, "steps": 30}' \
  --output-dir ./outputs

# Cloud (export API key once; uses correct /api routing automatically)
export COMFY_CLOUD_API_KEY="comfyui-..."
python scripts/run_workflow.py \
  --workflow workflow_api.json \
  --args '{"prompt": "..."}' \
  --host https://cloud.comfy.org \
  --output-dir ./outputs

# Real-time progress via WebSocket (requires `pip install websocket-client`)
python scripts/run_workflow.py \
  --workflow flux_dev.json \
  --args '{"prompt": "..."}' \
  --ws

# img2img / inpaint: pass --input-image to upload + reference automatically
python scripts/run_workflow.py \
  --workflow sdxl_img2img.json \
  --input-image image=./photo.png \
  --args '{"prompt": "make it watercolor", "denoise": 0.6}'

# Batch / sweep: 8 random seeds, parallel up to cloud tier limit
python scripts/run_batch.py \
  --workflow sdxl.json \
  --args '{"prompt": "abstract"}' \
  --count 8 --randomize-seed --parallel 3 \
  --output-dir ./outputs/batch
```

将 `seed` 设为 `-1`（或在使用 `--randomize-seed` 时省略该参数）会为每次运行生成一个新的随机种子。

### 第 4 步：展示结果

脚本会向 stdout 输出 JSON，描述每个输出文件：

```json
{
  "status": "success",
  "prompt_id": "abc-123",
  "outputs": [
    {
      "file": "./outputs/sdxl_00001_.png",
      "node_id": "9",
      "type": "image",
      "filename": "sdxl_00001_.png"
    }
  ]
}
```

## 决策树

| 用户意图                                 | 工具      | 命令                                                                       |
| ---------------------------------------- | --------- | -------------------------------------------------------------------------- |
| **生命周期管理（使用 comfy-cli）**       |           |                                                                            |
| “安装 ComfyUI”                           | comfy-cli | `bash scripts/comfyui_setup.sh`                                            |
| “启动 ComfyUI”                           | comfy-cli | `comfy launch --background`                                                |
| “停止 ComfyUI”                           | comfy-cli | `comfy stop`                                                               |
| “安装 X 节点”                            | comfy-cli | `comfy node install <name>`                                                |
| “下载 X 模型”                            | comfy-cli | `comfy model download --url <url> --relative-path models/checkpoints`      |
| “列出已安装的模型”                       | comfy-cli | `comfy model list`                                                         |
| “列出已安装的节点”                       | comfy-cli | `comfy node show installed`                                                |
| **工作流执行（使用脚本）**               |           |                                                                            |
| “一切都准备好了吗？”                     | 脚本      | `health_check.py`（可附加 `--workflow X --smoke-test`）                    |
| “这个工作流里有哪些参数可以修改？”       | 脚本      | `extract_schema.py W.json`                                                 |
| “检查 W 的依赖是否满足”                  | 脚本      | `check_deps.py W.json`                                                     |
| “修复缺失的依赖”                         | 脚本      | `auto_fix_deps.py W.json`                                                  |
| “生成一张图像”                           | 脚本      | `run_workflow.py --workflow W --args '{...}'`                              |
| “使用这张图像”（img2img）                | 脚本      | `run_workflow.py --input-image image=./x.png ...`                          |
| “用随机种子生成 8 个变体”                | 脚本      | `run_batch.py --count 8 --randomize-seed ...`                              |
| “向我展示实时进度”                       | 脚本      | `ws_monitor.py --prompt-id <id>`                                           |
| “获取任务 X 的报错信息”                  | 脚本      | `fetch_logs.py <prompt_id>`                                                |
| **直接调用 REST API**                    |           |                                                                            |
| “队列里有什么任务？”                     | REST      | `curl http://HOST:8188/queue`（本地）或 `--host https://cloud.comfy.org`   |
| “取消当前任务”                           | REST      | `curl -X POST http://HOST:8188/interrupt`                                  |
| “释放 GPU 显存”                          | REST      | `curl -X POST http://HOST:8188/free`                                       |
## 安装与入门

当用户要求配置 ComfyUI 时，**首先要做的是询问他们希望使用 Comfy Cloud（云端托管、零安装、通过 API 密钥使用）还是本地部署（在自己机器上安装 ComfyUI）**。在用户回答之前，不要开始运行安装命令或硬件检查。

**官方文档：** https://docs.comfy.org/installation
**CLI 文档：** https://docs.comfy.org/comfy-cli/getting-started
**Cloud 文档：** https://docs.comfy.org/get_started/cloud
**Cloud API：** https://docs.comfy.org/development/cloud/overview

### 第 0 步：询问使用本地还是云端（始终放在第一步）

建议话术：

> "你想在本地机器上运行 ComfyUI，还是使用 Comfy Cloud？
>
> - **Comfy Cloud** — 托管在 RTX 6000 Pro GPU 上，预装所有常用模型，零配置。需要提供 API 密钥（实际运行工作流需要付费订阅；免费档仅支持只读浏览）。如果你没有满足条件的 GPU，这是最佳选择。
> - **本地运行（Local）** — 免费，但你的机器必须满足以下硬件要求：
>   - 配备 **≥6 GB 显存** 的 NVIDIA GPU（SDXL 需 ≥8 GB，Flux/视频生成需 ≥12 GB），或者
>   - 支持 ROCm 的 AMD GPU（Linux），或者
>   - 配备 **≥16 GB 统一内存** 的 Apple Silicon Mac（M1 及以上，推荐 ≥32 GB）。
>   - Intel Mac 和无可用 GPU 的机器无法运行 —— 请改用 Cloud。
>
> 你想选择哪种方式？"

路由选择：

- **Cloud** → 跳至 **路径 A**。
- **Local** → 先运行硬件检查，再根据判定结果从路径 B–E 中选择对应方案。
- **不确定** → 运行硬件检查，由判定结果决定。

### 第 1 步：验证硬件（仅当用户选择本地运行时执行）

```bash
python scripts/hardware_check.py --json
# Optional: also probe `torch` for actual CUDA/MPS:
python scripts/hardware_check.py --json --check-pytorch
```

| 判定结果   | 含义                                                                             | 操作                                                    |
| ---------- | -------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `ok`       | ≥8 GB 显存（独立显卡）或 ≥32 GB 统一内存（Apple Silicon）                        | 本地安装 —— 使用报告中的 `comfy_cli_flag`               |
| `marginal` | 可运行 SD1.5；运行 SDXL 较吃力；不太可能跑得动 Flux/视频生成                     | 轻量工作流可本地运行，否则选择 **路径 A（Cloud）**      |
| `cloud`    | 无可用 GPU、&lt;6 GB 显存、&lt;16 GB Apple 统一内存、Intel Mac、Rosetta Python   | **切换至 Cloud**，除非用户明确强制要求本地安装          |

该脚本还会检测并输出 `wsl: true`（带 NVIDIA 直通的 WSL2）和 `rosetta: true`（Apple Silicon 上的 x86_64 Python —— 必须重新安装为 ARM64 版本）。

如果判定结果为 `cloud` 但用户仍希望本地运行，切勿静默继续。请原样展示 `notes` 数组内容，并询问用户是希望 (a) 切换至 Cloud，还是 (b) 强制进行本地安装（在现代模型上将出现显存溢出 OOM 或慢到无法使用）。

### 选择安装路径

请优先使用硬件检查。当用户已经告知其硬件配置时，可参考下表作为备选方案：

| 适用情况                              | 推荐路径                                      |
| ------------------------------------- | --------------------------------------------- |
| 硬件检查返回 `verdict: cloud`         | **路径 A：Comfy Cloud**                       |
| 无 GPU / 想先体验而不做本地投入       | **路径 A：Comfy Cloud**                       |
| Windows + NVIDIA + 非技术用户         | **路径 B：ComfyUI Desktop**                   |
| Windows + NVIDIA + 技术用户           | **路径 C：Portable** 或 **路径 D：comfy-cli** |
| Linux + 任意 GPU                      | **路径 D：comfy-cli**（最简单）               |
| macOS + Apple Silicon                 | **路径 B：Desktop** 或 **路径 D：comfy-cli**  |
| 无头环境 / 服务器 / CI / Agent        | **路径 D：comfy-cli**                         |

如需全自动安装流程（硬件检查 → 安装 → 启动 → 验证）：

```bash
bash scripts/comfyui_setup.sh
# Or with overrides:
bash scripts/comfyui_setup.sh --m-series --port=8190 --workspace=/data/comfy
```

它会在内部运行 `hardware_check.py`，当判定结果为 `cloud` 时拒绝本地安装（除非指定 `--force-cloud-override`），自动选择合适的 `comfy-cli` 参数，并优先使用 `pipx`/`uvx` 而非全局 `pip`，以避免污染系统 Python 环境。

---

### 路径 A：Comfy Cloud（无需本地安装）

适用于没有合适 GPU 或希望零配置上手的用户。托管在 RTX 6000 Pro 上。

**文档：** https://docs.comfy.org/get_started/cloud

1. 在 https://comfy.org/cloud 注册账号
2. 在 https://platform.comfy.org/login 生成 API 密钥
3. 设置密钥：
   ```bash
   export COMFY_CLOUD_API_KEY="your-comfyui-key"
   ```
4. 运行工作流：
   ```bash
   python scripts/run_workflow.py \
     --workflow workflows/flux_dev_txt2img.json \
     --args '{"prompt": "..."}' \
     --host https://cloud.comfy.org \
     --output-dir ./outputs
   ```

**定价：** https://www.comfy.org/cloud/pricing
**并发任务数：** Free/Standard 为 1，Creator 为 3，Pro 为 5。免费档 **无法通过 API 运行工作流** —— 仅支持浏览模型。使用 `/api/prompt`、`/api/upload/*`、`/api/view` 等接口需要付费订阅。

---

### 路径 B：ComfyUI Desktop（Windows / macOS）

面向非技术用户的一键安装程序。目前处于 Beta 测试阶段。

**文档：** https://docs.comfy.org/installation/desktop

- **Windows (NVIDIA):** https://download.comfy.org/windows/nsis/x64
- **macOS (Apple Silicon):** https://comfy.org

Desktop 版**不支持** Linux —— 请使用路径 D。

---

### 路径 C：ComfyUI Portable（仅限 Windows）

**文档：** https://docs.comfy.org/installation/comfyui_portable_windows

从 https://github.com/comfyanonymous/ComfyUI/releases 下载并解压，运行 `run_nvidia_gpu.bat`。通过 `update/update_comfyui_stable.bat` 进行更新。

---

### 路径 D：comfy-cli（全平台 —— 推荐 Agent 使用）

官方 CLI 是无头环境及自动化部署的最佳选择。

**文档：** https://docs.comfy.org/comfy-cli/getting-started

#### 安装 comfy-cli

```bash
# Recommended:
pipx install comfy-cli
# Or use uvx without installing:
uvx --from comfy-cli comfy --help
# Or (if pipx/uvx unavailable):
pip install --user comfy-cli
```

以非交互方式禁用遥测分析：

```bash
comfy --skip-prompt tracking disable
```

#### 安装 ComfyUI

```bash
comfy --skip-prompt install --nvidia              # NVIDIA (CUDA)
comfy --skip-prompt install --amd                 # AMD (ROCm, Linux)
comfy --skip-prompt install --m-series            # Apple Silicon (MPS)
comfy --skip-prompt install --cpu                 # CPU only (slow)
comfy --skip-prompt install --nvidia --fast-deps  # uv-based dep resolution
```

默认安装位置：`~/comfy/ComfyUI`（Linux）、`~/Documents/comfy/ComfyUI`（macOS/Win）。可通过 `comfy --workspace /custom/path install` 覆盖默认路径。

#### 启动 / 验证

```bash
comfy launch --background                       # background daemon on :8188
comfy launch -- --listen 0.0.0.0 --port 8190    # LAN-accessible custom port
curl -s http://127.0.0.1:8188/system_stats      # health check
```

---

### 路径 E：手动安装（进阶 / 不受支持的硬件）

适用于昇腾（Ascend）NPU、寒武纪（Cambricon）MLU、Intel Arc 或其他暂未受支持的硬件。

**文档：** https://docs.comfy.org/installation/manual_install

```bash
git clone https://github.com/comfyanonymous/ComfyUI.git
cd ComfyUI
pip install torch torchvision torchaudio --extra-index-url https://download.pytorch.org/whl/cu130
pip install -r requirements.txt
python main.py
```

---

### 安装后步骤：下载模型

```bash
# SDXL (general purpose, ~6.5 GB)
comfy model download \
  --url "https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors" \
  --relative-path models/checkpoints

# SD 1.5 (lighter, ~4 GB, good for 6 GB cards)
comfy model download \
  --url "https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/main/v1-5-pruned-emaonly.safetensors" \
  --relative-path models/checkpoints

# Flux Dev fp8 (smaller variant, ~12 GB)
comfy model download \
  --url "https://huggingface.co/Comfy-Org/flux1-dev/resolve/main/flux1-dev-fp8.safetensors" \
  --relative-path models/checkpoints

# CivitAI / gated HuggingFace: pass the token via env for this run only
# (--set-civitai-api-token / --set-hf-api-token persist it to comfy-cli's config.ini)
CIVITAI_API_TOKEN="$CIVITAI_API_TOKEN" comfy model download \
  --url "https://civitai.com/api/download/models/128713" \
  --relative-path models/checkpoints
```

列出已安装的模型：`comfy model list`。

### 安装后步骤：安装自定义节点

```bash
comfy node install comfyui-impact-pack             # popular utility pack
comfy node install comfyui-animatediff-evolved     # video generation
comfy node install comfyui-controlnet-aux          # ControlNet preprocessors
comfy node install comfyui-essentials              # common helpers
comfy node update all
comfy node install-deps --workflow=workflow.json   # install everything a workflow needs
```

### 安装后步骤：验证

```bash
python scripts/health_check.py
# → comfy_cli on PATH? server reachable? checkpoints? smoke test?

python scripts/check_deps.py my_workflow.json
# → are this workflow's nodes/models/embeddings installed?

python scripts/run_workflow.py \
  --workflow workflows/sd15_txt2img.json \
  --args '{"prompt": "test", "steps": 4}' \
  --output-dir ./test-outputs
```

## 图像上传（图生图 img2img / 局部重绘 Inpainting）

最简单的方法是在调用 `run_workflow.py` 时使用 `--input-image`：

```bash
python scripts/run_workflow.py \
  --workflow workflows/sdxl_img2img.json \
  --input-image image=./photo.png \
  --args '{"prompt": "make it cyberpunk", "denoise": 0.6}'
```

该参数会上传 `photo.png`，然后将其在服务端的文件名注入到 schema 中名为 `image` 的参数里。若需进行局部重绘（inpainting），请同时传入两张图片：

```bash
python scripts/run_workflow.py \
  --workflow workflows/sdxl_inpaint.json \
  --input-image image=./photo.png \
  --input-image mask_image=./mask.png \
  --args '{"prompt": "fill with flowers"}'
```

通过 REST 接口手动上传：

```bash
curl -X POST "http://127.0.0.1:8188/upload/image" \
  -F "image=@photo.png" -F "type=input" -F "overwrite=true"
# Returns: {"name": "photo.png", "subfolder": "", "type": "input"}

# Cloud equivalent:
curl -X POST "https://cloud.comfy.org/api/upload/image" \
  -H "X-API-Key: $COMFY_CLOUD_API_KEY" \
  -F "image=@photo.png" -F "type=input" -F "overwrite=true"
```

## 云端特性与差异说明

- **基础 URL：** `https://cloud.comfy.org`
- **鉴权方式：** `X-API-Key` 请求头（WebSocket 连接则使用 `?token=KEY`）
- **API 密钥：** 设置一次 `$COMFY_CLOUD_API_KEY`，脚本即可自动读取
- **输出下载：** `/api/view` 会返回指向签名 URL 的 302 重定向；脚本会跟随重定向，并在向存储后端发起请求前移除 `X-API-Key`（避免将 API 密钥泄露给 S3/CloudFront）。
- **与本地 ComfyUI 的接口差异：**
  - `/api/object_info`、`/api/queue`、`/api/userdata` —— **免费档返回 403**；仅限付费用户使用。
  - `/history` 在云端重命名为 `/history_v2`（脚本会自动路由）。
  - `/models/<folder>` 在云端重命名为 `/experiment/models/<folder>`（脚本会自动路由）。
  - WebSocket 中的 `clientId` 目前会被忽略 —— 同一用户的所有连接都会收到相同的广播消息。请在客户端按 `prompt_id` 进行过滤。
  - 上传时接受 `subfolder` 参数但会被忽略 —— 云端采用扁平命名空间。
- **并发任务数：** Free/Standard：1，Creator：3，Pro：5。超出的任务会自动排队。使用 `run_batch.py --parallel N` 可跑满当前订阅等级的并发上限。

## 队列与系统管理

```bash
# Local
curl -s http://127.0.0.1:8188/queue | python -m json.tool
curl -X POST http://127.0.0.1:8188/queue -d '{"clear": true}'    # cancel pending
curl -X POST http://127.0.0.1:8188/interrupt                      # cancel running
curl -X POST http://127.0.0.1:8188/free \
  -H "Content-Type: application/json" \
  -d '{"unload_models": true, "free_memory": true}'

# Cloud — same paths under /api/, plus:
python scripts/fetch_logs.py --tail-queue --host https://cloud.comfy.org
```
## 常见陷阱

1. **必须使用 API 格式** —— 所有脚本和 `/api/prompt` 端点都需要 API 格式的工作流 JSON。脚本会自动检测编辑器格式（顶层包含 `nodes` 和 `links` 数组），并提示你通过“Workflow → Export (API)”（新版 UI）或“Save (API Format)”（旧版 UI）重新导出。

2. **服务端必须处于运行状态** —— 所有执行操作都需要连接运行中的服务端。可使用 `comfy launch --background` 在后台启动，并通过 `curl http://127.0.0.1:8188/system_stats` 验证是否启动成功。

3. **模型名称必须精确匹配** —— 区分大小写，且包含文件扩展名。`check_deps.py` 支持模糊匹配（忽略扩展名或文件夹前缀），但工作流本身必须使用规范名称。可使用 `comfy model list` 查看已安装的模型。

4. **缺少自定义节点** —— 出现 “class_type not found” 表示所需的节点尚未安装。`check_deps.py` 会报告需要安装的扩展包；`auto_fix_deps.py` 可为你自动执行安装。

5. **工作目录** —— `comfy-cli` 会自动检测 ComfyUI 工作区。如果命令失败并提示 “no workspace found”，请使用 `comfy --workspace /path/to/ComfyUI <command>` 或 `comfy set-default /path/to/ComfyUI`。

6. **云端免费版 API 限制** —— 免费版账号调用 `/api/prompt`、`/api/view`、`/api/upload/*` 和 `/api/object_info` 均会返回 403 错误。`health_check.py` 和 `check_deps.py` 会妥善处理该情况并给出明确的提示信息。

7. **视频/音频工作流超时时间** —— 当检测到输出节点为 `VHS_VideoCombine`、`SaveVideo` 等时，默认超时时间会自动从 300 秒延长至 900 秒。也可通过 `--timeout 1800` 显式覆盖该设置。

8. **输出文件名中的路径穿越风险** —— 服务端返回的文件名会经过 `safe_path_join` 处理，拒绝任何逃逸出 `--output-dir` 的路径。请保持此项保护开启——包含自定义保存节点的工作流可能会生成任意路径。

9. **工作流 JSON 等同于任意代码执行** —— 自定义节点会运行 Python 代码，因此提交未知工作流的安全风险等级与执行 `eval` 相同。在运行来自不可信来源的工作流前，请务必先行检查。

10. **自动随机种子** —— 在 `--args` 中传入 `seed: -1`（或使用 `--randomize-seed` 并省略 seed），即可在每次运行时生成新的随机种子。实际使用的种子值会记录到 stderr 中。

11. **`tracking` 提示** —— 首次运行 `comfy` 时可能会提示是否启用分析统计。可使用 `comfy --skip-prompt tracking disable` 以非交互方式跳过并禁用该功能。`comfyui_setup.sh` 会自动为你完成此配置。

## 验证清单

可使用 `python scripts/health_check.py` 一次性运行全部检查项。手动核对清单如下：

- [ ] `hardware_check.py` 的判定结果为 `ok`，或者用户已明确选择使用 Comfy Cloud
- [ ] `comfy --version` 可正常运行（或 `uvx --from comfy-cli comfy --help` 可正常运行）
- [ ] `curl http://HOST:PORT/system_stats` 返回 JSON 数据
- [ ] `comfy model list` 显示至少一个 checkpoint 模型（本地模式），或者 `/api/experiment/models/checkpoints` 返回模型列表（云端模式）
- [ ] 工作流 JSON 为 API 格式
- [ ] `check_deps.py` 报告 `is_ready: true`（或在云端免费版下仅返回 `node_check_skipped`）
- [ ] 使用小型工作流进行测试运行并顺利完成；输出文件保存在 `--output-dir` 中
