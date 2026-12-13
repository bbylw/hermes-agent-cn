---
title: "Evaluating Llms Harness — lm-eval-harness：benchmark LLM（MMLU、GSM8K 等）"
sidebar_label: "Evaluating Llms Harness"
description: "lm-eval-harness: benchmark LLMs (MMLU, GSM8K, etc.)"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Evaluating Llms Harness

lm-eval-harness：benchmark LLM（MMLU、GSM8K 等）。

## 技能元数据

|        |                                                                                                                                                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/mlops/evaluating-llms-harness` 安装                                                                               |
| 路径   | `optional-skills/mlops/evaluation/evaluating-llms-harness`                                                                                                     |
| 版本   | `1.0.1`                                                                                                                                                        |
| 作者   | Orchestra Research                                                                                                                                             |
| 许可证 | MIT                                                                                                                                                            |
| 依赖   | `lm-eval`、`transformers`、`vllm`                                                                                                                              |
| 平台   | linux, macos                                                                                                                                                   |
| 标签   | `Evaluation`、`LM Evaluation Harness`、`Benchmarking`、`MMLU`、`HumanEval`、`GSM8K`、`EleutherAI`、`Model Quality`、`Academic Benchmarks`、`Industry Standard` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# lm-evaluation-harness - LLM Benchmarking

## 内容

跨 60+ 学术 benchmark 评估 LLM（MMLU、HumanEval、GSM8K、TruthfulQA、HellaSwag）。用于 benchmark 模型质量、对比模型、报告学术结果、或跟踪训练进度。EleutherAI、HuggingFace 与主要 labs 使用的行业标准。支持 HuggingFace、vLLM、APIs。

## 快速开始

lm-evaluation-harness 用标准化 prompts 与 metrics 跨 60+ 学术 benchmark 评估 LLM。

**安装**：

```bash
pip install lm-eval
```

**评估任意 HuggingFace 模型**：

```bash
lm_eval --model hf \
  --model_args pretrained=meta-llama/Llama-2-7b-hf \
  --tasks mmlu,gsm8k,hellaswag \
  --device cuda:0 \
  --batch_size 8
```

**查看可用 tasks**：

```bash
lm-eval ls tasks
```

## 常见工作流

### 工作流 1：标准 benchmark 评估

在核心 benchmarks（MMLU、GSM8K、HumanEval）上评估模型。

复制此清单：

```
Benchmark Evaluation:
- [ ] Step 1: Choose benchmark suite
- [ ] Step 2: Configure model
- [ ] Step 3: Run evaluation
- [ ] Step 4: Analyze results
```

**步骤 1：选择 benchmark suite**

**核心推理 benchmarks**：

- **MMLU**（Massive Multitask Language Understanding）- 57 subjects，multiple choice
- **GSM8K** - 小学数学 word problems
- **HellaSwag** - 常识推理
- **TruthfulQA** - 真实性与 factuality
- **ARC**（AI2 Reasoning Challenge）- 科学问题

**代码 benchmarks**：

- **HumanEval** - Python 代码生成（164 problems）
- **MBPP**（Mostly Basic Python Problems）- Python coding

**标准 suite**（模型发布推荐）：

```bash
--tasks mmlu,gsm8k,hellaswag,truthfulqa,arc_challenge
```

**步骤 2：配置模型**

**HuggingFace 模型**：

```bash
lm_eval --model hf \
  --model_args pretrained=meta-llama/Llama-2-7b-hf,dtype=bfloat16 \
  --tasks mmlu \
  --device cuda:0 \
  --batch_size auto  # 自动检测最优 batch size
```

**量化模型（4-bit/8-bit）**：

```bash
lm_eval --model hf \
  --model_args pretrained=meta-llama/Llama-2-7b-hf,load_in_4bit=True \
  --tasks mmlu \
  --device cuda:0
```

**自定义 checkpoint**：

```bash
lm_eval --model hf \
  --model_args pretrained=/path/to/my-model,tokenizer=/path/to/tokenizer \
  --tasks mmlu \
  --device cuda:0
```

**步骤 3：运行评估**

```bash
# 完整 MMLU 评估（57 subjects），标准 5-shot
lm_eval --model hf \
  --model_args pretrained=meta-llama/Llama-2-7b-hf \
  --tasks mmlu \
  --num_fewshot 5 \
  --batch_size 8 \
  --output_path results/ \
  --log_samples  # 保存 individual predictions

# 一次多个 benchmarks
lm_eval --model hf \
  --model_args pretrained=meta-llama/Llama-2-7b-hf \
  --tasks mmlu,gsm8k,hellaswag,truthfulqa,arc_challenge \
  --num_fewshot 5 \
  --batch_size 8 \
  --output_path results/llama2-7b-eval.json
```

**步骤 4：分析结果**

结果保存到 `results/llama2-7b-eval.json`：

```json
{
  "results": {
    "mmlu": {
      "acc": 0.459,
      "acc_stderr": 0.004
    },
    "gsm8k": {
      "exact_match": 0.142,
      "exact_match_stderr": 0.006
    },
    "hellaswag": {
      "acc_norm": 0.765,
      "acc_norm_stderr": 0.004
    }
  },
  "config": {
    "model": "hf",
    "model_args": "pretrained=meta-llama/Llama-2-7b-hf",
    "num_fewshot": 5
  }
}
```

### 工作流 2：跟踪训练进度

训练期间评估 checkpoints。

```
Training Progress Tracking:
- [ ] Step 1: Set up periodic evaluation
- [ ] Step 2: Choose quick benchmarks
- [ ] Step 3: Automate evaluation
- [ ] Step 4: Plot learning curves
```

**步骤 1：设置周期性评估**

每 N 个训练 steps 评估：

```bash
#!/usr/bin/env bash
# eval_checkpoint.sh

CHECKPOINT_DIR=$1
STEP=$2

# 0-shot 以提速
lm_eval --model hf \
  --model_args pretrained=$CHECKPOINT_DIR/checkpoint-$STEP \
  --tasks gsm8k,hellaswag \
  --num_fewshot 0 \
  --batch_size 16 \
  --output_path results/step-$STEP.json
```

**步骤 2：选择快速 benchmarks**

频繁评估的快速 benchmarks：

- **HellaSwag**：1 GPU ~10 分钟
- **GSM8K**：~5 分钟
- **PIQA**：~2 分钟

频繁 eval 避免（太慢）：

- **MMLU**：~2 小时（57 subjects）
- **HumanEval**：需要代码执行

**步骤 3：自动化评估**

集成到训练脚本：

```python
# 在训练循环中
if step % eval_interval == 0:
    model.save_pretrained(f"checkpoints/step-{step}")

    # 运行评估
    os.system(f"./eval_checkpoint.sh checkpoints step-{step}")
```

或用 PyTorch Lightning callbacks：

```python
from pytorch_lightning import Callback

class EvalHarnessCallback(Callback):
    def on_validation_epoch_end(self, trainer, pl_module):
        step = trainer.global_step
        checkpoint_path = f"checkpoints/step-{step}"

        # 保存 checkpoint
        trainer.save_checkpoint(checkpoint_path)

        # 运行 lm-eval
        os.system(f"lm_eval --model hf --model_args pretrained={checkpoint_path} ...")
```

**步骤 4：画 learning curves**

```python
import json
import matplotlib.pyplot as plt

# 加载所有结果
steps = []
mmlu_scores = []

for file in sorted(glob.glob("results/step-*.json")):
    with open(file) as f:
        data = json.load(f)
        step = int(file.split("-")[1].split(".")[0])
        steps.append(step)
        mmlu_scores.append(data["results"]["mmlu"]["acc"])

# 画图
plt.plot(steps, mmlu_scores)
plt.xlabel("Training Step")
plt.ylabel("MMLU Accuracy")
plt.title("Training Progress")
plt.savefig("training_curve.png")
```

### 工作流 3：对比多个模型

用于模型对比的 benchmark suite。

```
Model Comparison:
- [ ] Step 1: Define model list
- [ ] Step 2: Run evaluations
- [ ] Step 3: Generate comparison table
```

**步骤 1：定义模型列表**

```bash
# models.txt
meta-llama/Llama-2-7b-hf
meta-llama/Llama-2-13b-hf
mistralai/Mistral-7B-v0.1
microsoft/phi-2
```

**步骤 2：运行评估**

```bash
#!/usr/bin/env bash
# eval_all_models.sh

TASKS="mmlu,gsm8k,hellaswag,truthfulqa"

while read model; do
    echo "Evaluating $model"

    # 提取模型名用于输出文件
    model_name=$(echo $model | sed 's/\//-/g')

    lm_eval --model hf \
      --model_args pretrained=$model,dtype=bfloat16 \
      --tasks $TASKS \
      --num_fewshot 5 \
      --batch_size auto \
      --output_path results/$model_name.json

done < models.txt
```

**步骤 3：生成对比表**

```python
import json
import pandas as pd

models = [
    "meta-llama-Llama-2-7b-hf",
    "meta-llama-Llama-2-13b-hf",
    "mistralai-Mistral-7B-v0.1",
    "microsoft-phi-2"
]

tasks = ["mmlu", "gsm8k", "hellaswag", "truthfulqa"]

results = []
for model in models:
    with open(f"results/{model}.json") as f:
        data = json.load(f)
        row = {"Model": model.replace("-", "/")}
        for task in tasks:
            # 获取每个 task 的 primary metric
            metrics = data["results"][task]
            if "acc" in metrics:
                row[task.upper()] = f"{metrics['acc']:.3f}"
            elif "exact_match" in metrics:
                row[task.upper()] = f"{metrics['exact_match']:.3f}"
        results.append(row)

df = pd.DataFrame(results)
print(df.to_markdown(index=False))
```

输出：

```
| Model                  | MMLU  | GSM8K | HELLASWAG | TRUTHFULQA |
|------------------------|-------|-------|-----------|------------|
| meta-llama/Llama-2-7b  | 0.459 | 0.142 | 0.765     | 0.391      |
| meta-llama/Llama-2-13b | 0.549 | 0.287 | 0.801     | 0.430      |
| mistralai/Mistral-7B   | 0.626 | 0.395 | 0.812     | 0.428      |
| microsoft/phi-2        | 0.560 | 0.613 | 0.682     | 0.447      |
```

### 工作流 4：用 vLLM 评估（更快推理）

用 vLLM backend 加速 5-10 倍。

```
vLLM Evaluation:
- [ ] Step 1: Install vLLM
- [ ] Step 2: Configure vLLM backend
- [ ] Step 3: Run evaluation
```

**步骤 1：安装 vLLM**

```bash
pip install vllm
```

**步骤 2：配置 vLLM backend**

```bash
lm_eval --model vllm \
  --model_args pretrained=meta-llama/Llama-2-7b-hf,tensor_parallel_size=1,dtype=auto,gpu_memory_utilization=0.8 \
  --tasks mmlu \
  --batch_size auto
```

**步骤 3：运行评估**

vLLM 比标准 HuggingFace 快 5-10×：

```bash
# Standard HF: 7B model MMLU ~2 小时
lm_eval --model hf \
  --model_args pretrained=meta-llama/Llama-2-7b-hf \
  --tasks mmlu \
  --batch_size 8

# vLLM: 7B model MMLU ~15-20 分钟
lm_eval --model vllm \
  --model_args pretrained=meta-llama/Llama-2-7b-hf,tensor_parallel_size=2 \
  --tasks mmlu \
  --batch_size auto
```

## 何时使用 vs 替代方案

**用 lm-evaluation-harness 当：**

- 为学术论文 benchmark 模型
- 跨标准 tasks 对比模型质量
- 跟踪训练进度
- 报告标准化 metrics（所有人用相同 prompts）
- 需要可复现评估

**改用替代方案：**

- **HELM**（Stanford）：更广评估（fairness、efficiency、calibration）
- **AlpacaEval**：用 LLM judges 评估 instruction-following
- **MT-Bench**：对话式多轮评估
- **Custom scripts**：领域特定评估

## 常见问题

**问题：评估太慢**

用 vLLM backend：

```bash
lm_eval --model vllm \
  --model_args pretrained=model-name,tensor_parallel_size=2
```

或减少 fewshot examples：

```bash
--num_fewshot 0  # 而非 5
```

或评估 MMLU 子集：

```bash
--tasks mmlu_stem  # 仅 STEM subjects
```

**问题：OOM**

减少 batch size：

```bash
--batch_size 1  # 或 --batch_size auto
```

用量化：

```bash
--model_args pretrained=model-name,load_in_8bit=True
```

启用 CPU offloading：

```bash
--model_args pretrained=model-name,device_map=auto,offload_folder=offload
```

**问题：结果与报告不同**

检查 fewshot count：

```bash
--num_fewshot 5  # 大多数论文用 5-shot
```

检查精确 task name：

```bash
--tasks mmlu  # 不是 mmlu_direct 或 mmlu_fewshot
```

验证 model 与 tokenizer 匹配：

```bash
--model_args pretrained=model-name,tokenizer=same-model-name
```

**问题：HumanEval 不执行代码**

执行代码的 tasks（HumanEval、MBPP 等）behind 显式确认 flag——必须传 `--confirm_run_unsafe_code` 才能运行：

```bash
lm_eval --model hf \
  --model_args pretrained=model-name \
  --tasks humaneval \
  --confirm_run_unsafe_code  # 运行执行生成代码的 tasks 必需
```

没有此 flag，lm-eval 拒绝运行 task，而不是悄悄跳过代码执行。

## 高级主题

**Benchmark descriptions**：见 [references/benchmark-guide.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/evaluation/evaluating-llms-harness/references/benchmark-guide.md) 了解所有 60+ tasks 的详细描述、测量内容与解读。

**Custom tasks**：见 [references/custom-tasks.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/evaluation/evaluating-llms-harness/references/custom-tasks.md) 了解创建领域特定评估 tasks。

**API evaluation**：见 [references/api-evaluation.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/evaluation/evaluating-llms-harness/references/api-evaluation.md) 了解评估 OpenAI、Anthropic 与其他 API models。

**Multi-GPU strategies**：见 [references/distributed-eval.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/mlops/evaluation/evaluating-llms-harness/references/distributed-eval.md) 了解 data parallel 与 tensor parallel 评估。

## 硬件要求

- **GPU**：NVIDIA（CUDA 11.8+），可在 CPU 运行（非常慢）
- **VRAM**：
  - 7B model：16GB（bf16）或 8GB（8-bit）
  - 13B model：28GB（bf16）或 14GB（8-bit）
  - 70B model：需要 multi-GPU 或量化
- **时间**（7B model，单 A100）：
  - HellaSwag：10 分钟
  - GSM8K：5 分钟
  - MMLU（完整）：2 小时
  - HumanEval：20 分钟

## 资源

- GitHub：https://github.com/EleutherAI/lm-evaluation-harness
- 文档：https://github.com/EleutherAI/lm-evaluation-harness/tree/main/docs
- Task library：60+ tasks 包括 MMLU、GSM8K、HumanEval、TruthfulQA、HellaSwag、ARC、WinoGrande 等
- Leaderboard：https://huggingface.co/spaces/HuggingFaceH4/open_llm_leaderboard（用此 harness）
