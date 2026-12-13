---
title: "Serving Llms Vllm — vLLM：高吞吐 LLM 推理、OpenAI API、量化"
sidebar_label: "Serving Llms Vllm"
description: "vLLM: high-throughput LLM serving, OpenAI API, quantization"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Serving Llms Vllm

vLLM：高吞吐 LLM 推理、OpenAI API、量化。

## 技能元数据

|        |                                                                                                                                                           |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/mlops/serving-llms-vllm` 安装                                                                                |
| 路径   | `optional-skills/mlops/inference/serving-llms-vllm`                                                                                                       |
| 版本   | `1.0.1`                                                                                                                                                   |
| 作者   | Orchestra Research                                                                                                                                        |
| 许可证 | MIT                                                                                                                                                       |
| 依赖   | `vllm`、`torch`、`transformers`                                                                                                                           |
| 平台   | linux, macos                                                                                                                                              |
| 标签   | `vLLM`、`Inference Serving`、`PagedAttention`、`Continuous Batching`、`High Throughput`、`Production`、`OpenAI API`、`Quantization`、`Tensor Parallelism` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# vLLM - 高性能 LLM 推理

## 何时使用

部署生产 LLM API、优化推理延迟/吞吐、或在 GPU 内存受限时服务模型时使用。支持 OpenAI 兼容端点、量化（GPTQ/AWQ/FP8）与 tensor parallelism。

## 快速开始

vLLM 通过 PagedAttention（基于块的 KV 缓存）与 continuous batching（混合 prefill/decode 请求）实现比标准 transformers 高 24 倍的吞吐。

**安装**：

```bash
pip install vllm
```

**基础离线推理**：

```python
from vllm import LLM, SamplingParams

llm = LLM(model="meta-llama/Meta-Llama-3-8B-Instruct")
sampling = SamplingParams(temperature=0.7, max_tokens=256)

outputs = llm.generate(["Explain quantum computing"], sampling)
print(outputs[0].outputs[0].text)
```

**OpenAI 兼容服务器**：

```bash
vllm serve meta-llama/Meta-Llama-3-8B-Instruct

# 用 OpenAI SDK 查询
python -c "
from openai import OpenAI
client = OpenAI(base_url='http://localhost:8000/v1', api_key='EMPTY')
print(client.chat.completions.create(
    model='meta-llama/Meta-Llama-3-8B-Instruct',
    messages=[{'role': 'user', 'content': 'Hello!'}]
).choices[0].message.content)
"
```

## 常见工作流

### 工作流 1：生产 API 部署

复制此清单并跟踪进度：

```
Deployment Progress:
- [ ] Step 1: Configure server settings
- [ ] Step 2: Test with limited traffic
- [ ] Step 3: Enable monitoring
- [ ] Step 4: Deploy to production
- [ ] Step 5: Verify performance metrics
```

**步骤 1：配置服务器设置**

按模型大小选配置：

```bash
# 单 GPU 上的 7B-13B 模型
vllm serve meta-llama/Meta-Llama-3-8B-Instruct \
  --gpu-memory-utilization 0.9 \
  --max-model-len 8192 \
  --port 8000

# 用 tensor parallelism 的 30B-70B 模型
vllm serve meta-llama/Meta-Llama-3-70B-Instruct \
  --tensor-parallel-size 4 \
  --gpu-memory-utilization 0.9 \
  --quantization awq \
  --port 8000

# 带缓存的生产（Prometheus 指标在 API 端口的 /metrics 自动暴露）
vllm serve meta-llama/Meta-Llama-3-8B-Instruct \
  --gpu-memory-utilization 0.9 \
  --enable-prefix-caching \
  --port 8000 \
  --host 0.0.0.0
```

**步骤 2：有限流量测试**

生产前运行负载测试：

```bash
# 安装负载测试工具
pip install locust

# 用 sample requests 创建 test_load.py
# 运行：locust -f test_load.py --host http://localhost:8000
```

验证 TTFT（time to first token）&lt; 500ms 与吞吐 > 100 req/sec。

**步骤 3：启用监控**

vLLM 在 API 端口暴露 Prometheus 指标（默认 8000）的 `/metrics`：

```bash
curl http://localhost:8000/metrics | grep vllm
```

要监控的关键指标：

- `vllm:time_to_first_token_seconds` - 延迟
- `vllm:num_requests_running` - 活跃请求
- `vllm:gpu_cache_usage_perc` - KV 缓存利用率

**步骤 4：部署到生产**

用 Docker 一致部署：

```bash
# 在 Docker 中运行 vLLM
docker run --gpus all -p 8000:8000 \
  vllm/vllm-openai:latest \
  --model meta-llama/Meta-Llama-3-8B-Instruct \
  --gpu-memory-utilization 0.9 \
  --enable-prefix-caching
```

**步骤 5：验证性能指标**

检查部署是否达标：

- TTFT &lt; 500ms（短 prompt）
- 吞吐 > 目标 req/sec
- GPU 利用率 > 80%
- 日志无 OOM 错误

### 工作流 2：离线批量推理

处理大数据集，无服务器开销。

复制此清单：

```
Batch Processing:
- [ ] Step 1: Prepare input data
- [ ] Step 2: Configure LLM engine
- [ ] Step 3: Run batch inference
- [ ] Step 4: Process results
```

**步骤 1：准备输入数据**

```python
# 从文件加载 prompts
prompts = []
with open("prompts.txt") as f:
    prompts = [line.strip() for line in f]

print(f"Loaded {len(prompts)} prompts")
```

**步骤 2：配置 LLM 引擎**

```python
from vllm import LLM, SamplingParams

llm = LLM(
    model="meta-llama/Meta-Llama-3-8B-Instruct",
    tensor_parallel_size=2,  # 使用 2 个 GPU
    gpu_memory_utilization=0.9,
    max_model_len=4096
)

sampling = SamplingParams(
    temperature=0.7,
    top_p=0.95,
    max_tokens=512,
    stop=["</s>", "\n\n"]
)
```

**步骤 3：运行批量推理**

vLLM 自动批量请求以提高效率：

```python
# 一次调用处理所有 prompts
outputs = llm.generate(prompts, sampling)

# vLLM 内部处理 batching
# 无需手动 chunk prompts
```

**步骤 4：处理结果**

```python
# 提取生成文本
results = []
for output in outputs:
    prompt = output.prompt
    generated = output.outputs[0].text
    results.append({
        "prompt": prompt,
        "generated": generated,
        "tokens": len(output.outputs[0].token_ids)
    })

# 保存到文件
import json
with open("results.jsonl", "w") as f:
    for result in results:
        f.write(json.dumps(result) + "\n")

print(f"Processed {len(results)} prompts")
```

### 工作流 3：量化模型服务

在有限 GPU 内存中容纳大模型。

```
Quantization Setup:
- [ ] Step 1: Choose quantization method
- [ ] Step 2: Find or create quantized model
- [ ] Step 3: Launch with quantization flag
- [ ] Step 4: Verify accuracy
```

**步骤 1：选择量化方法**

- **AWQ**：最适合 70B 模型，最小精度损失
- **GPTQ**：广泛模型支持，良好压缩
- **FP8**：H100 GPU 上最快

**步骤 2：找到或创建量化模型**

使用 HuggingFace 的预量化模型：

```bash
# 搜索 AWQ 模型
# 示例：TheBloke/Llama-2-70B-AWQ
```

**步骤 3：带量化标志启动**

```bash
# 使用预量化模型
vllm serve TheBloke/Llama-2-70B-AWQ \
  --quantization awq \
  --tensor-parallel-size 1 \
  --gpu-memory-utilization 0.95

# 结果：70B 模型 ~40GB VRAM
```

**步骤 4：验证精度**

测试输出匹配期望质量：

```python
# 比较量化 vs 非量化响应
# 验证任务特定性能未变
```

## 何时使用 vs 替代方案

**用 vLLM 当：**

- 部署生产 LLM API（100+ req/sec）
- 服务 OpenAI 兼容端点
- GPU 内存受限但需要大模型
- 多用户应用（chatbots、assistants）
- 高吞吐下需要低延迟

**改用替代方案：**

- **llama.cpp**：CPU/edge 推理、单用户
- **HuggingFace transformers**：研究、原型、一次性生成
- **TensorRT-LLM**：仅 NVIDIA，需要绝对最大性能
- **Text-Generation-Inference**：已在 HuggingFace 生态

## 常见问题

**问题：模型加载时 OOM**

减少内存使用：

```bash
vllm serve MODEL \
  --gpu-memory-utilization 0.7 \
  --max-model-len 4096
```

或用量化：

```bash
vllm serve MODEL --quantization awq
```

**问题：首 token 慢（TTFT > 1 秒）**

为重复 prompts 启用 prefix caching：

```bash
vllm serve MODEL --enable-prefix-caching
```

长 prompts 启用 chunked prefill：

```bash
vllm serve MODEL --enable-chunked-prefill
```

**问题：模型未找到错误**

自定义模型用 `--trust-remote-code`：

```bash
vllm serve MODEL --trust-remote-code
```

**问题：吞吐低（&lt;50 req/sec）**

增加并发 sequences：

```bash
vllm serve MODEL --max-num-seqs 512
```

用 `nvidia-smi` 检查 GPU 利用率——应 >80%。

**问题：推理比预期慢**

验证 tensor parallelism 用 2 的幂次 GPU：

```bash
vllm serve MODEL --tensor-parallel-size 4  # 不是 3
```

启用 speculative decoding 加速生成（config 作为 JSON 传入；`--speculative-model` 已被 `--speculative-config` 替代）：

```bash
vllm serve MODEL \
  --speculative-config '{"model": "DRAFT_MODEL", "num_speculative_tokens": 5, "method": "draft_model"}'
```

## 高级主题

**服务器部署模式**：见 [references/server-deployment.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/serving-llms-vllm/references/server-deployment.md) 了解 Docker、Kubernetes 与负载均衡配置。

**性能优化**：见 [references/optimization.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/serving-llms-vllm/references/optimization.md) 了解 PagedAttention 调优、continuous batching 细节与 benchmark 结果。

**量化指南**：见 [references/quantization.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/serving-llms-vllm/references/quantization.md) 了解 AWQ/GPTQ/FP8 设置、模型准备与精度对比。

**故障排查**：见 [references/troubleshooting.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/inference/serving-llms-vllm/references/troubleshooting.md) 了解详细错误消息、调试步骤与性能诊断。

## 硬件要求

- **小模型（7B-13B）**：1x A10 (24GB) 或 A100 (40GB)
- **中模型（30B-40B）**：2x A100 (40GB) 带 tensor parallelism
- **大模型（70B+）**：4x A100 (40GB) 或 2x A100 (80GB)，用 AWQ/GPTQ

支持平台：NVIDIA（主要）、AMD ROCm、Intel GPUs、TPUs

## 资源

- 官方文档：https://docs.vllm.ai
- GitHub：https://github.com/vllm-project/vllm
- 论文："Efficient Memory Management for Large Language Model Serving with PagedAttention" (SOSP 2023)
- 社区：https://discuss.vllm.ai
