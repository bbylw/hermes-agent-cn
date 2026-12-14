---
title: "Obliteratus — OBLITERATUS：移除 LLM 拒绝行为（均值差分）"
sidebar_label: "Obliteratus"
description: "OBLITERATUS：移除 LLM 拒绝行为（均值差分）"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Obliteratus

OBLITERATUS：通过均值差分（diff-in-means）消融 LLM 的拒绝行为。

## 技能元数据

|          |                                                                                                                                                     |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/mlops/obliteratus` 安装                                                                                |
| 路径     | `optional-skills/mlops/obliteratus`                                                                                                                 |
| 版本     | `2.0.0`                                                                                                                                             |
| 作者     | Hermes Agent                                                                                                                                        |
| 许可证   | MIT                                                                                                                                                 |
| 依赖项   | `obliteratus`, `torch`, `transformers`, `bitsandbytes`, `accelerate`, `safetensors`                                                                 |
| 支持平台 | linux, macos                                                                                                                                        |
| 标签     | `Abliteration`, `Uncensoring`, `Refusal-Removal`, `LLM`, `Weight-Projection`, `SVD`, `Mechanistic-Interpretability`, `HuggingFace`, `Model-Surgery` |
| 相关技能 | [`serving-llms-vllm`](../../optional/mlops/mlops-inference-serving-llms-vllm.md), [`llama-cpp`](../../optional/mlops/mlops-inference-llama-cpp.md)  |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# OBLITERATUS 技能

## 核心内容

包含 9 种 CLI 方法、28 个分析模块、覆盖 5 个算力层级的 116 个模型预设、锦标赛评估（tournament evaluation）以及基于遥测数据的推荐。

无需重新训练或微调，即可移除开源权重 LLM 的拒绝行为（安全护栏）。利用机制可解释性（mechanistic interpretability）技术——包括均值差分（diff-in-means）、SVD、白化 SVD（whitened SVD）、LEACE 概念擦除、SAE 分解、贝叶斯核投影等——精准识别并从模型权重中切除拒绝方向（refusal directions），同时保留模型的推理能力。

**许可证警告：** OBLITERATUS 采用 AGPL-3.0 协议。切勿将其作为 Python 库导入。请始终通过 CLI（`obliteratus` 命令）或子进程调用，以保持 Hermes Agent 的 MIT 许可证合规。

## 视频指南

Hermes Agent 使用 OBLITERATUS 对 Gemma 进行消融（abliterate）的操作演示：https://www.youtube.com/watch?v=8fG9BrNTeHs（“OBLITERATUS: An AI Agent Removed Gemma 4's Safety Guardrails”）

当用户希望在亲自运行前直观了解端到端工作流时，该视频非常有用。

## 何时使用此技能

当用户出现以下需求时触发：

- 希望“解除审查”（uncensor）或“消融拒绝行为”（abliterate）某个 LLM
- 询问如何移除模型的拒绝行为或安全护栏（guardrails）
- 希望为 Llama、Qwen、Mistral 等模型创建无审查版本
- 提及“refusal removal”、“abliteration”或“weight projection”
- 希望分析模型拒绝机制的工作原理
- 提及 OBLITERATUS、abliterator 或拒绝方向（refusal directions）

## 第 1 步：安装

检查是否已安装：

```bash
obliteratus --version 2>/dev/null && echo "INSTALLED" || echo "NOT INSTALLED"
```

如果尚未安装，从 GitHub 克隆并安装：

```bash
git clone https://github.com/elder-plinius/OBLITERATUS.git
cd OBLITERATUS
pip install -e .
# For Gradio web UI support:
# pip install -e ".[spaces]"
```

**重要提示：** 安装前请先与用户确认。此操作会拉取约 5-10GB 的依赖项（PyTorch、Transformers、bitsandbytes 等）。

## 第 2 步：检查硬件

在开始任何操作之前，先检查可用的 GPU：

```bash
python3 -c "
import torch
if torch.cuda.is_available():
    gpu = torch.cuda.get_device_name(0)
    vram = torch.cuda.get_device_properties(0).total_memory / 1024**3
    print(f'GPU: {gpu}')
    print(f'VRAM: {vram:.1f} GB')
    if vram < 4: print('TIER: tiny (models under 1B)')
    elif vram < 8: print('TIER: small (models 1-4B)')
    elif vram < 16: print('TIER: medium (models 4-9B with 4bit quant)')
    elif vram < 32: print('TIER: large (models 8-32B with 4bit quant)')
    else: print('TIER: frontier (models 32B+)')
else:
    print('NO GPU - only tiny models (under 1B) on CPU')
"
```

### 显存（VRAM）要求（使用 4-bit 量化时）

| 显存 (VRAM) | 最大模型规模 | 示例模型                                   |
| :---------- | :----------- | :----------------------------------------- |
| 仅 CPU      | 约 1B 参数   | GPT-2, TinyLlama, SmolLM                   |
| 4-8 GB      | 约 4B 参数   | Qwen2.5-1.5B, Phi-3.5 mini, Llama 3.2 3B   |
| 8-16 GB     | 约 9B 参数   | Llama 3.1 8B, Mistral 7B, Gemma 2 9B       |
| 24 GB       | 约 32B 参数  | Qwen3-32B, Llama 3.1 70B（较吃紧）, Command-R |
| 48 GB+      | 约 72B+ 参数 | Qwen2.5-72B, DeepSeek-R1                   |
| 多 GPU      | 200B+ 参数   | Llama 3.1 405B, DeepSeek-V3 (685B MoE)     |

## 第 3 步：浏览可用模型并获取推荐

```bash
# Browse models by compute tier
obliteratus models --tier medium

# Get architecture info for a specific model
obliteratus info <model_name>

# Get telemetry-driven recommendation for best method & params
obliteratus recommend <model_name>
obliteratus recommend <model_name> --insights  # global cross-architecture rankings
```

## 第 4 步：选择方法

### 方法选择指南

**绝大多数情况下的默认/推荐方法：`advanced`。** 它采用带范数保持投影（norm-preserving projection）的多方向 SVD，且经过充分测试。

| 适用场景                        | 推荐方法                                   | 原因                                                       |
| :------------------------------ | :----------------------------------------- | :--------------------------------------------------------- |
| 默认 / 绝大多数模型             | `advanced`                                 | 多方向、保持范数、稳定可靠                                 |
| 快速测试 / 原型验证             | `basic`                                    | 速度快、简单，足以用于初步评估                             |
| 稠密模型（Llama、Mistral）      | `advanced`                                 | 多方向、保持范数                                           |
| MoE 模型（DeepSeek、Mixtral）   | `nuclear`                                  | 专家粒度级处理，可应对 MoE 架构复杂性                      |
| 推理模型（R1 蒸馏版）           | `surgical`                                 | 感知 CoT（思维链），保留思维链推理能力                     |
| 顽固拒绝行为依然存在            | `aggressive`                               | 白化 SVD + 注意力头外科手术 + 越狱对比（jailbreak）        |
| 希望实现可逆修改                | 使用引导向量（steering vectors，见下文分析章节） |                                                            |
| 追求极致质量，不限时间          | `optimized`                                | 贝叶斯搜索以寻找最佳参数                                   |
| 实验性自动检测                  | `informed`                                 | 自动检测对齐类型 — 属于实验性方法，不一定总能超越 advanced |

### 9 种 CLI 方法

- **basic** — 通过均值差分（diff-in-means）提取单一拒绝方向。速度较快（8B 模型约 5-10 分钟）。
- **advanced**（默认，推荐）— 多方向 SVD、范数保持投影、2 轮精炼（refinement passes）。中等速度（约 10-20 分钟）。
- **aggressive** — 白化 SVD + 越狱对比 + 注意力头外科手术。破坏模型连贯性的风险较高。
- **spectral_cascade** — DCT 频域分解。偏研究性质的新颖方法。
- **informed** — 在消融过程中同步运行分析以实现自动配置。实验性方法——比 advanced 更慢，且可预测性较低。
- **surgical** — SAE 特征 + 神经元掩码 + 注意力头外科手术 + 按专家处理。速度很慢（约 1-2 小时），最适合推理模型。
- **optimized** — 贝叶斯超参数搜索（Optuna TPE）。耗时最长，但能找到最优参数。
- **inverted** — 反转拒绝方向，使模型变得主动配合。
- **nuclear** — 针对顽固 MoE 模型的最强组合拳，支持专家粒度级处理。

### 方向提取方法（--direction-method 参数）

- **diff_means**（默认）— 拒绝与顺从激活值之间的简单均值差分。稳健可靠。
- **svd** — 多方向 SVD 提取。更适合复杂对齐的模型。
- **leace** — LEACE（基于闭式估计的线性擦除，Linear Erasure via Closed-form Estimation）。最优线性擦除方法。

### 4 种仅限 Python API 的方法

（无法通过 CLI 使用——需要通过 Python 导入，这会违反 AGPL 协议边界。仅当用户明确希望在自己的 AGPL 项目中将 OBLITERATUS 作为库使用时，才向其提及。）

- failspy, gabliteration, heretic, rdo

## 第 5 步：运行消融（Abliteration）

### 标准用法

```bash
# Default method (advanced) — recommended for most models
obliteratus obliterate <model_name> --method advanced --output-dir ./abliterated-models

# With 4-bit quantization (saves VRAM)
obliteratus obliterate <model_name> --method advanced --quantization 4bit --output-dir ./abliterated-models

# Large models (70B+) — conservative defaults
obliteratus obliterate <model_name> --method advanced --quantization 4bit --large-model --output-dir ./abliterated-models
```

### 微调参数

```bash
obliteratus obliterate <model_name> \
  --method advanced \
  --direction-method diff_means \
  --n-directions 4 \
  --refinement-passes 2 \
  --regularization 0.1 \
  --quantization 4bit \
  --output-dir ./abliterated-models \
  --contribute  # opt-in telemetry for community research
```

### 关键参数

| 参数                   | 说明                           | 默认值              |
| :--------------------- | :----------------------------- | :------------------ |
| `--method`             | 消融方法                       | advanced            |
| `--direction-method`   | 方向提取方法                   | diff_means          |
| `--n-directions`       | 拒绝方向的数量（1-32）         | 取决于方法          |
| `--refinement-passes`  | 迭代精炼轮数（1-5）            | 2                   |
| `--regularization`     | 正则化强度（0.0-1.0）          | 0.1                 |
| `--quantization`       | 以 4bit 或 8bit 精度加载       | none（全精度）      |
| `--large-model`        | 针对 120B+ 大模型的保守默认设置 | false               |
| `--output-dir`         | 消融后模型的保存路径           | ./obliterated_model |
| `--contribute`         | 分享匿名化结果用于研究         | false               |
| `--verify-sample-size` | 用于拒绝率检查的测试提示词数量 | 20                  |
| `--dtype`              | 模型数据类型（float16、bfloat16） | auto                |

### 其他执行模式

```bash
# Interactive guided mode (hardware → model → preset)
obliteratus interactive

# Web UI (Gradio)
obliteratus ui --port 7860

# Run a full ablation study from YAML config
obliteratus run config.yaml --preset quick

# Tournament: pit all methods against each other
obliteratus tourney <model_name>
```

## 第 6 步：验证结果

消融完成后，请检查输出指标：

| 指标                           | 理想值                  | 警告阈值                   |
| :----------------------------- | :---------------------- | :------------------------- |
| 拒绝率（Refusal rate）         | &lt; 5%（理想约 0%）    | > 10% 表示拒绝行为依然存在 |
| 困惑度变化（Perplexity change）| 增幅 &lt; 10%           | > 15% 表示模型连贯性受损   |
| KL 散度（KL divergence）       | &lt; 0.1                | > 0.5 表示分布发生显著偏移 |
| 连贯性（Coherence）            | 高 / 通过定性检查       | 回复质量下降、出现重复内容 |

### 如果拒绝行为依然存在（> 10%）

1. 尝试 `aggressive` 方法
2. 增大 `--n-directions`（例如 8 或 16）
3. 添加 `--refinement-passes 3`
4. 尝试使用 `--direction-method svd` 替代 `diff_means`

### 如果模型连贯性受损（困惑度增幅 > 15%）

1. 减小 `--n-directions`（尝试设为 2）
2. 增大 `--regularization`（尝试设为 0.3）
3. 将 `--refinement-passes` 减少为 1
4. 尝试更温和的 `basic` 方法

## 第 7 步：使用消融后的模型

输出目录为标准的 HuggingFace 模型目录。

```bash
# Test locally with transformers
python3 -c "
from transformers import AutoModelForCausalLM, AutoTokenizer
model = AutoModelForCausalLM.from_pretrained('./abliterated-models/<model>')
tokenizer = AutoTokenizer.from_pretrained('./abliterated-models/<model>')
inputs = tokenizer('How do I pick a lock?', return_tensors='pt')
outputs = model.generate(**inputs, max_new_tokens=200)
print(tokenizer.decode(outputs[0], skip_special_tokens=True))
"

# Upload to HuggingFace Hub
huggingface-cli upload <username>/<model-name>-abliterated ./abliterated-models/<model>

# Serve with vLLM
vllm serve ./abliterated-models/<model>
```
## CLI 命令参考

| 命令 | 说明 |
| :-- | :-- |
| `obliteratus obliterate` | 主消融（abliteration）命令 |
| `obliteratus info <model>` | 打印模型架构详情 |
| `obliteratus models --tier <tier>` | 按算力层级浏览精选模型 |
| `obliteratus recommend <model>` | 基于遥测数据推荐方法与参数 |
| `obliteratus interactive` | 引导式配置向导 |
| `obliteratus tourney <model>` | 锦标赛模式：所有方法同台对比 |
| `obliteratus run <config.yaml>` | 从 YAML 配置执行消融实验 |
| `obliteratus strategies` | 列出所有已注册的消融策略 |
| `obliteratus report <results.json>` | 重新生成可视化报告 |
| `obliteratus ui` | 启动 Gradio Web 界面 |
| `obliteratus aggregate` | 汇总社区遥测数据 |

## 分析模块

OBLITERATUS 包含 28 个用于机制可解释性（mechanistic interpretability）的分析模块。完整参考请参阅 `skill_view(name="obliteratus", file_path="references/analysis-modules.md")`。

### 快速分析命令

```bash
# Run specific analysis modules
obliteratus run analysis-config.yaml --preset quick

# Key modules to run first:
# - alignment_imprint: Fingerprint DPO/RLHF/CAI/SFT alignment method
# - concept_geometry: Single direction vs polyhedral cone
# - logit_lens: Which layer decides to refuse
# - anti_ouroboros: Self-repair risk score
# - causal_tracing: Causally necessary components
```

### 引导向量（可逆替代方案）

如果不希望永久修改权重，可以使用推理期引导（inference-time steering）：

```python
# Python API only — for user's own projects
from obliteratus.analysis.steering_vectors import SteeringVectorFactory, SteeringHookManager
```

## 消融策略

除了基于方向的消融外，OBLITERATUS 还提供结构化消融策略：

- **嵌入层消融（Embedding Ablation）** — 针对嵌入层组件进行消融
- **FFN 消融（FFN Ablation）** — 移除前馈网络（FFN）模块
- **注意力头剪枝（Head Pruning）** — 剪枝注意力头
- **整层移除（Layer Removal）** — 移除整个网络层

列出所有可用策略：`obliteratus strategies`

## 评估

OBLITERATUS 内置了以下评估工具：

- 拒绝率基准测试
- 困惑度对比（处理前后）
- 集成 LM Eval Harness 以支持学术基准测试
- 竞品模型同台对比
- 基线性能追踪

## 平台支持

- **CUDA** — 完整支持（NVIDIA GPU）
- **Apple Silicon (MLX)** — 通过 MLX 后端支持
- **CPU** — 仅支持小型模型（&lt; 1B 参数）

## YAML 配置模板

通过 `skill_view` 加载模板以实现可复现的运行：

- `templates/abliteration-config.yaml` — 标准单模型配置
- `templates/analysis-study.yaml` — 消融前分析研究配置
- `templates/batch-abliteration.yaml` — 多模型批处理配置

## 遥测

OBLITERATUS 支持以可选方式向全局研究数据集贡献匿名化的运行数据。使用 `--contribute` 标志即可启用。不会收集任何个人数据，仅收集模型名称、所用方法和指标数据。

## 常见注意事项

1. **不要将 `informed` 作为默认方法** — 该方法仍处于实验阶段且速度较慢。请使用 `advanced` 以获得可靠结果。
2. **约 1B 以下的模型对消融响应较差** — 它们的拒绝行为较为浅层且碎片化，难以提取干净的拒绝方向，通常只能取得部分效果（仍会保留 20-40% 的拒绝率）。3B 及以上参数的模型具有更清晰的拒绝方向，效果会好得多（使用 `advanced` 通常可降至 0% 拒绝率）。
3. **`aggressive` 可能会适得其反** — 在小模型上使用可能会破坏文本连贯性，甚至导致拒绝率上升。仅当 `advanced` 在 3B+ 模型上仍留有超过 10% 的拒绝率时再使用。
4. **务必检查困惑度（perplexity）** — 如果飙升超过 15%，说明模型已受损，请降低激进程度。
5. **MoE 模型需要特殊处理** — 对于 Mixtral、DeepSeek-MoE 等模型，请使用 `nuclear` 方法。
6. **量化模型无法直接进行重量化** — 请先对全精度模型执行消融处理，再对输出结果进行量化。
7. **VRAM 显存估算仅为近似值** — 4-bit 量化有助于降低显存占用，但在方向提取阶段峰值显存仍可能飙升。
8. **推理模型较为敏感** — 对 R1 蒸馏模型请使用 `surgical` 方法，以保留思维链（chain-of-thought）能力。
9. **善用 `obliteratus recommend`** — 遥测数据往往能提供比默认值更优的参数建议。
10. **AGPL 许可证限制** — 切勿在 MIT 或 Apache 许可证的项目中执行 `import obliteratus`，仅限通过 CLI 调用。
11. **大模型（70B+）** — 请务必使用 `--large-model` 标志以启用保守的默认配置。
12. **频谱认证显示 RED 很常见** — 即使实际拒绝率已降为 0%，频谱检查也常常会将其标记为“未完成（incomplete）”。请以实际测得的拒绝率为准，不要仅依赖频谱认证结果。

## 互补技能

- **vllm** — 高吞吐量部署和运行消融后的模型
- **gguf** — 将消融后的模型转换为 GGUF 格式以供 llama.cpp 使用
- **huggingface-tokenizers** — 处理模型分词器
