---
title: "Llama Cpp — llama.cpp 本地 GGUF 推理 + HF Hub 模型发现"
sidebar_label: "Llama Cpp"
description: "llama.cpp local GGUF inference + HF Hub model discovery"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Llama Cpp

llama.cpp 本地 GGUF 推理 + HF Hub 模型发现。

## 技能元数据

|        |                                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/mlops/llama-cpp` 安装                                                                                            |
| 路径   | `optional-skills/mlops/inference/llama-cpp`                                                                                                                   |
| 版本   | `2.1.2`                                                                                                                                                       |
| 作者   | Orchestra Research                                                                                                                                            |
| 许可证 | MIT                                                                                                                                                           |
| 依赖   | `llama-cpp-python>=0.2.0`                                                                                                                                     |
| 平台   | linux, macos, windows                                                                                                                                         |
| 标签   | `llama.cpp`、`GGUF`、`Quantization`、`Hugging Face Hub`、`CPU Inference`、`Apple Silicon`、`Edge Deployment`、`AMD GPUs`、`Intel GPUs`、`NVIDIA`、`URL-first` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# llama.cpp + GGUF

此技能用于本地 GGUF 推理、quant selection 或 llama.cpp 的 Hugging Face repo discovery。

## When to use

- 在 CPU、Apple Silicon、CUDA、ROCm 或 Intel GPUs 上跑本地 models
- 为 specific Hugging Face repo 找 right GGUF
- 从 Hub build `llama-server` 或 `llama-cli` command
- 在 Hub 上 search 支持 llama.cpp 的 models
- enumerate repo 的 available `.gguf` files 与 sizes
- 为 user 的 RAM 或 VRAM 决定 Q4/Q5/Q6/IQ variants

## Model Discovery workflow

优先 URL workflows，再 ask for `hf`、Python 或 custom scripts。

1. 在 Hub 上 search candidate repos：
   - Base：`https://huggingface.co/models?apps=llama.cpp&sort=trending`
   - add `search=<term>` for a model family
   - add `num_parameters=min:0,max:24B` 或 similar when user 有 size constraints
2. 用 llama.cpp local-app view 打开 repo：
   - `https://huggingface.co/<repo>?local-app=llama.cpp`
3. 当 local-app snippet visible 时，treat 它为 source of truth：
   - copy exact `llama-server` 或 `llama-cli` command
   - report recommended quant exactly as HF shows it
4. 用 page text 或 HTML 读同一 `?local-app=llama.cpp` URL 并 extract `Hardware compatibility` 下的 section：
   - prefer 其 exact quant labels 与 sizes over generic tables
   - keep repo-specific labels such as `UD-Q4_K_M` or `IQ4_NL_XL`
   - 如果 fetched page source 中该 section 不可见，say so 并 fall back to tree API plus generic quant guidance
5. Query tree API 以 confirm what actually exists：
   - `https://huggingface.co/api/models/<repo>/tree/main?recursive=true`
   - keep entries where `type` is `file` and `path` ends with `.gguf`
   - use `path` and `size` as filenames 与 byte sizes 的 source of truth
   - separate quantized checkpoints from `mmproj-*.gguf` projector files 与 `BF16/` shard files
   - use `https://huggingface.co/<repo>/tree/main` 仅作为 human fallback
6. 如果 local-app snippet 不 text-visible，从 repo 加 chosen quant reconstruct command：
   - shorthand quant selection：`llama-server -hf <repo>:<QUANT>`
   - exact-file fallback：`llama-server --hf-repo <repo> --hf-file <filename.gguf>`
7. 仅当 repo 不 already expose GGUF files 时 suggest conversion from Transformers weights。

## Quick start

### 安装 llama.cpp

```bash
# macOS / Linux (simplest)
brew install llama.cpp
```

```bash
winget install llama.cpp
```

```bash
git clone https://github.com/ggml-org/llama.cpp
cd llama.cpp
cmake -B build
cmake --build build --config Release
```

### 直接从 Hugging Face Hub 跑

```bash
llama-cli -hf bartowski/Llama-3.2-3B-Instruct-GGUF:Q8_0
```

```bash
llama-server -hf bartowski/Llama-3.2-3B-Instruct-GGUF:Q8_0
```

### 从 Hub 跑 exact GGUF file

当 tree API 显示 custom file naming 或 exact HF snippet missing 时用。

```bash
llama-server \
    --hf-repo microsoft/Phi-3-mini-4k-instruct-gguf \
    --hf-file Phi-3-mini-4k-instruct-q4.gguf \
    -c 4096
```

### OpenAI-compatible server check

```bash
curl http://localhost:8080/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "user", "content": "Write a limerick about Python exceptions"}
    ]
  }'
```

## Python bindings (llama-cpp-python)

`pip install llama-cpp-python`（CUDA：`CMAKE_ARGS="-DGGML_CUDA=on" pip install llama-cpp-python --force-reinstall --no-cache-dir`；Metal：`CMAKE_ARGS="-DGGML_METAL=on" ...`）。

### Basic generation

```python
from llama_cpp import Llama

llm = Llama(
    model_path="./model-q4_k_m.gguf",
    n_ctx=4096,
    n_gpu_layers=35,     # 0 for CPU, 99 to offload everything
    n_threads=8,
)

out = llm("What is machine learning?", max_tokens=256, temperature=0.7)
print(out["choices"][0]["text"])
```

### Chat + streaming

```python
llm = Llama(
    model_path="./model-q4_k_m.gguf",
    n_ctx=4096,
    n_gpu_layers=35,
    chat_format="llama-3",   # or "chatml", "mistral", etc.
)

resp = llm.create_chat_completion(
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "What is Python?"},
    ],
    max_tokens=256,
)
print(resp["choices"][0]["message"]["content"])

# Streaming
for chunk in llm("Explain quantum computing:", max_tokens=256, stream=True):
    print(chunk["choices"][0]["text"], end="", flush=True)
```

### Embeddings

```python
llm = Llama(model_path="./model-q4_k_m.gguf", embedding=True, n_gpu_layers=35)
vec = llm.embed("This is a test sentence.")
print(f"Embedding dimension: {len(vec)}")
```

You can also load a GGUF straight from the Hub：

```python
llm = Llama.from_pretrained(
    repo_id="bartowski/Llama-3.2-3B-Instruct-GGUF",
    filename="*Q4_K_M.gguf",
    n_gpu_layers=35,
)
```

## Choosing a quant

优先 Hub page，generic heuristics 其次。

- Prefer HF marks as compatible for user's hardware profile 的 exact quant。
- General chat，start with `Q4_K_M`。
- Code 或 technical work，prefer `Q5_K_M` 或 `Q6_K` if memory allows。
- Very tight RAM budgets，consider `Q3_K_M`、`IQ` variants 或 `Q2` variants 仅当 user 明确 prioritizes fit over quality。
- Multimodal repos，separately mention `mmproj-*.gguf`。projector 不是 main model file。
- Do not normalize repo-native labels。如果 page says `UD-Q4_K_M`，report `UD-Q4_K_M`。

## Extracting available GGUFs from a repo

当 user 问 what GGUFs exist，return：

- filename
- file size
- quant label
- 是否 main model 或 auxiliary projector

Ignore unless requested：

- README
- BF16 shard files
- imatrix blobs or calibration artifacts

用 tree API for this step：

- `https://huggingface.co/api/models/<repo>/tree/main?recursive=true`

对于像 `unsloth/Qwen3.6-35B-A3B-GGUF` 的 repo，local-app page 可显示 quant chips such as `UD-Q4_K_M`、`UD-Q5_K_M`、`UD-Q6_K` 与 `Q8_0`，而 tree API expose exact file paths such as `Qwen3.6-35B-A3B-UD-Q4_K_M.gguf` 与 `Qwen3.6-35B-A3B-Q8_0.gguf` 带 byte sizes。用 tree API 把 quant label 转成 exact filename。

## Search patterns

直接用这些 URL shapes：

```text
https://huggingface.co/models?apps=llama.cpp&sort=trending
https://huggingface.co/models?search=<term>&apps=llama.cpp&sort=trending
https://huggingface.co/models?search=<term>&apps=llama.cpp&num_parameters=min:0,max:24B&sort=trending
https://huggingface.co/<repo>?local-app=llama.cpp
https://huggingface.co/api/models/<repo>/tree/main?recursive=true
https://huggingface.co/<repo>/tree/main
```

## Output format

回答 discovery requests 时，prefer compact structured result like：

```text
Repo: <repo>
Recommended quant from HF: <label> (<size>)
llama-server: <command>
Other GGUFs:
- <filename> - <size>
- <filename> - <size>
Source URLs:
- <local-app URL>
- <tree API URL>
```

## References

- **[hub-discovery.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/llama-cpp/references/hub-discovery.md)** - URL-only Hugging Face workflows、search patterns、GGUF extraction 与 command reconstruction
- **[advanced-usage.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/llama-cpp/references/advanced-usage.md)** — speculative decoding、batched inference、grammar-constrained generation、LoRA、multi-GPU、custom builds、benchmark scripts
- **[quantization.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/llama-cpp/references/quantization.md)** — quant quality tradeoffs、何时用 Q4/Q5/Q6/IQ、model size scaling、imatrix
- **[server.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/llama-cpp/references/server.md)** — direct-from-Hub server launch、OpenAI API endpoints、Docker deployment、NGINX load balancing、monitoring
- **[optimization.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/llama-cpp/references/optimization.md)** — CPU threading、BLAS、GPU offload heuristics、batch tuning、benchmarks
- **[troubleshooting.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/llama-cpp/references/troubleshooting.md)** — install/convert/quantize/inference/server issues、Apple Silicon、debugging

## Resources

- **GitHub**: https://github.com/ggml-org/llama.cpp
- **Hugging Face GGUF + llama.cpp docs**: https://huggingface.co/docs/hub/gguf-llamacpp
- **Hugging Face Local Apps docs**: https://huggingface.co/docs/hub/main/local-apps
- **Hugging Face Local Agents docs**: https://huggingface.co/docs/hub/agents-local
- **Example local-app page**: https://huggingface.co/unsloth/Qwen3.6-35B-A3B-GGUF?local-app=llama.cpp
- **Example tree API**: https://huggingface.co/api/models/unsloth/Qwen3.6-35B-A3B-GGUF/tree/main?recursive=true
- **Example llama.cpp search**: https://huggingface.co/models?num_parameters=min:0,max:24B&apps=llama.cpp&sort=trending
- **License**: MIT
