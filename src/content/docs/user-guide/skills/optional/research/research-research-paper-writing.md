---
title: "科研论文写作 — 为 NeurIPS/ICML/ICLR 撰写机器学习论文：从设计到投稿"
sidebar_label: "科研论文写作"
description: "为 NeurIPS/ICML/ICLR 撰写机器学习论文：从设计到投稿"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# 科研论文写作

为 NeurIPS/ICML/ICLR 撰写机器学习论文：从设计到投稿。

## 技能元数据

|          |                                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/research/research-paper-writing` 安装                                                                                             |
| 路径     | `optional-skills/research/research-paper-writing`                                                                                                                             |
| 版本     | `1.1.0`                                                                                                                                                                       |
| 作者     | Orchestra Research                                                                                                                                                            |
| 许可证   | MIT                                                                                                                                                                           |
| 依赖     | `semanticscholar`, `arxiv`, `habanero`, `requests`, `scipy`, `numpy`, `matplotlib`, `SciencePlots`                                                                            |
| 平台     | linux, macos                                                                                                                                                                  |
| 标签     | `Research`, `Paper Writing`, `Experiments`, `ML`, `AI`, `NeurIPS`, `ICML`, `ICLR`, `ACL`, `AAAI`, `COLM`, `LaTeX`, `Citations`, `Statistical Analysis`                        |
| 相关技能 | [`arxiv`](../../bundled/research/research-arxiv.md), [`subagent-driven-development`](../../optional/software-development/software-development-subagent-driven-development.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 科研论文写作流水线

面向 **NeurIPS、ICML、ICLR、ACL、AAAI 和 COLM** 的端到端机器学习/AI 科研论文发表级产出流水线。本技能覆盖完整的科研生命周期：实验设计、执行、监控、分析、论文撰写、审稿、修改和投稿。

这**不是一条线性流水线**，而是一个迭代闭环。实验结果会触发新的实验，审稿意见会触发新的分析。智能体必须妥善处理这些反馈闭环。

<!-- ascii-guard-ignore -->
<!-- ascii-guard-ignore -->

```
┌─────────────────────────────────────────────────────────────┐
│                    RESEARCH PAPER PIPELINE                  │
│                                                             │
│  Phase 0: Project Setup ──► Phase 1: Literature Review      │
│       │                          │                          │
│       ▼                          ▼                          │
│  Phase 2: Experiment     Phase 5: Paper Drafting ◄──┐      │
│       Design                     │                   │      │
│       │                          ▼                   │      │
│       ▼                    Phase 6: Self-Review      │      │
│  Phase 3: Execution &           & Revision ──────────┘      │
│       Monitoring                 │                          │
│       │                          ▼                          │
│       ▼                    Phase 7: Submission               │
│  Phase 4: Analysis ─────► (feeds back to Phase 2 or 5)     │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

<!-- ascii-guard-ignore-end -->
<!-- ascii-guard-ignore-end -->

---

## 何时使用本技能

在以下场景中使用本技能：

- 基于现有代码库或研究想法**启动一篇新的科研论文**
- **设计和运行实验**以支撑论文主张
- **撰写或修改**科研论文的任意章节
- **准备向特定会议或研讨会（Workshop）投稿**
- **回复审稿意见**并补充实验或修改稿件
- 在不同会议格式之间**转换**论文
- **撰写非实证类论文**——理论、综述、基准测试或观点论文（参见[实证机器学习之外的论文类型](#paper-types-beyond-empirical-ml)）
- 为 NLP、HCI 或对齐（Alignment）研究**设计人工评估**
- **准备录用后的交付物**——海报（Poster）、演讲报告、代码发布

## 核心理念

1. **保持主动。** 直接交付完整初稿，而不是只提一堆问题。科研人员都很忙——先给出可供反馈的具体成果，再围绕它迭代。
2. **绝不编造引用。** AI 生成的引用错误率高达约 40%。务必通过程序化方式检索获取。无法核实的引用统一标记为 `[CITATION NEEDED]`。
3. **论文是一个完整故事，而不是实验堆砌。** 每篇论文都必须有一项能够用一句话说清楚的核心贡献。如果一句话概括不了，说明论文还没准备好。
4. **实验服务于主张。** 每个实验都必须明确说明它支撑哪一项主张。切勿运行与论文主线叙事无关的实验。
5. **尽早提交，频繁提交。** 每完成一批实验、每更新一次论文草稿，都应附带清晰描述提交一次。Git 提交历史就是实验日志。

### 主动性与协作方式

**默认原则：保持主动。先起草初稿，再带着初稿确认细节。**

| 置信度                               | 行动策略                                                  |
| ------------------------------------ | --------------------------------------------------------- |
| **高**（仓库清晰，贡献明确）         | 直接撰写完整初稿并交付，根据反馈迭代                      |
| **中**（存在一定歧义）               | 撰写初稿并标出不确定之处，继续推进                        |
| **低**（存在重大未知项）             | 通过 `clarify` 提出 1-2 个有针对性的问题，然后再起草      |

| 章节     | 是否自主起草？ | 随初稿附带的提示说明                             |
| -------- | -------------- | ------------------------------------------------ |
| 摘要     | 是             | "将核心贡献表述为 X —— 如有需要可调整"           |
| 引言     | 是             | "重点强调了问题 Y —— 若有偏差请指正"             |
| 方法     | 是             | "已包含细节 A、B、C —— 请补充遗漏部分"           |
| 实验     | 是             | "突出了结果 1、2、3 —— 如需调整顺序可修改"       |
| 相关工作 | 是             | "引用了论文 X、Y、Z —— 如有遗漏请补充"           |

**仅在以下情况暂停等待用户输入**：目标会议不明确、存在多个相互矛盾的叙事框架、实验结果看起来不完整，或用户明确要求先审阅再推进。

---

## 阶段 0：项目初始化

**目标**：搭建工作区、梳理已有工作、明确核心贡献。

### 步骤 0.1：探索代码仓库

```
# Understand project structure
search_files(pattern="*.py", target="files", path=".", limit=30)
search_files(pattern="[Rr]esult|RESULT|[Cc]onclusion|CONCLUSION|[Ff]inding|FINDING", path=".", file_glob="*.md", output_mode="files_only")
search_files(pattern="[Rr]esult|RESULT|[Cc]onclusion|CONCLUSION|[Ff]inding|FINDING", path=".", file_glob="*.txt", output_mode="files_only")
```

重点查找以下内容：

- `README.md` — 项目概述与核心主张
- `results/`、`outputs/`、`experiments/` — 已有实验结果
- `configs/` — 实验配置
- `.bib` 文件 — 已有参考文献
- 草稿文档或笔记

### 步骤 0.2：整理工作区结构

建立统一规范的工作区目录结构：

```
workspace/
  paper/               # LaTeX source, figures, compiled PDFs
  experiments/         # Experiment runner scripts
  code/                # Core method implementation
  results/             # Raw experiment results (auto-generated)
  tasks/               # Task/benchmark definitions
  human_eval/          # Human evaluation materials (if needed)
```

### 步骤 0.3：配置版本控制

```bash
git init  # if not already
git remote add origin <repo-url>
git checkout -b paper-draft  # or main
```

**Git 规范**：每完成一批实验，都必须使用描述清晰的提交信息进行提交。例如：

```
Add Monte Carlo constrained results (5 runs, Sonnet 4.6, policy memo task)
Add Haiku baseline comparison: autoreason vs refinement baselines at cheap model tier
```

### 步骤 0.4：提炼核心贡献

在动笔前，先理清以下三要素：

- **是什么（The What）**：这篇论文唯一的核心贡献是什么？
- **为什么成立（The Why）**：有哪些证据支撑这一贡献？
- **有何意义（The So What）**：读者为什么要关心这项工作？

> 向科研人员提出建议："根据我的理解，本文的主要贡献是：[一句话]。关键实验结果表明了 [Y]。这是否符合您期望的叙事框架？"

### 步骤 0.5：创建待办清单

使用 `todo` 工具创建结构化的项目计划：

```
Research Paper TODO:
- [ ] Define one-sentence contribution
- [ ] Literature review (related work + baselines)
- [ ] Design core experiments
- [ ] Run experiments
- [ ] Analyze results
- [ ] Write first draft
- [ ] Self-review (simulate reviewers)
- [ ] Revise based on review
- [ ] Submission prep
```

在项目推进过程中持续更新该清单，它将在跨会话期间充当持久化状态记录。

### 步骤 0.6：估算算力预算

在运行实验前，先估算总成本和总耗时：

```
Compute Budget Checklist:
- [ ] API costs: (model price per token) × (estimated tokens per run) × (number of runs)
- [ ] GPU hours: (time per experiment) × (number of experiments) × (number of seeds)
- [ ] Human evaluation costs: (annotators) × (hours) × (hourly rate)
- [ ] Total budget ceiling and contingency (add 30-50% for reruns)
```

在实验运行期间记录实际支出：

```python
# Simple cost tracker pattern
import json, os
from datetime import datetime

COST_LOG = "results/cost_log.jsonl"

def log_cost(experiment: str, model: str, input_tokens: int, output_tokens: int, cost_usd: float):
    entry = {
        "timestamp": datetime.now().isoformat(),
        "experiment": experiment,
        "model": model,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "cost_usd": cost_usd,
    }
    with open(COST_LOG, "a") as f:
        f.write(json.dumps(entry) + "\n")
```

**当预算紧张时**：在全面展开参数扫描之前，先运行试点实验（1-2 个随机种子、任务子集）。调试流水线时先使用更便宜的模型，待流程稳定后再切换为目标模型运行最终实验。

### 步骤 0.7：多作者协作

大多数论文都有 3-10 位作者，应尽早确立协作工作流：

| 协作方式                | 工具                                | 适用场景                                               |
| ----------------------- | ----------------------------------- | ------------------------------------------------------ |
| **Overleaf**            | 基于浏览器                          | 多位作者同时编辑，且不熟悉 git                         |
| **Git + LaTeX**         | `git` 配合 `.gitignore` 忽略辅助文件 | 技术背景较强的团队，需要基于分支进行审阅               |
| **Overleaf + Git 同步** | Overleaf 高级版                     | 兼得两者优势——兼具实时协作与版本历史                   |

**章节认领**：为每个章节指定一位第一责任作者。其他作者可以批注，但不要直接修改正文。这样可以避免合并冲突和行文风格不一致。

```
Author Coordination Checklist:
- [ ] Agree on section ownership (who writes what)
- [ ] Set up shared workspace (Overleaf or git repo)
- [ ] Establish notation conventions (before anyone writes)
- [ ] Schedule internal review rounds (not just at the end)
- [ ] Designate one person for final formatting pass
- [ ] Agree on figure style (colors, fonts, sizes) before creating figures
```

**需要尽早统一的 LaTeX 规范**：

- 使用 `\method{}` 宏统一方法名称
- 引用格式：统一 `\citet{}` 与 `\citep{}` 的使用规范
- 数学符号规范：小写粗体表示向量，大写粗体表示矩阵等
- 拼写规范：英式英语还是美式英语

---
## 阶段 1：文献综述

**目标**：查找相关工作、确定基线方法并收集引文。

### 步骤 1.1：确定种子论文

从代码库中已引用的论文开始：

```
search_files(pattern="arxiv|doi|cite", path=".", file_glob="*.md")   # repeat for *.bib, *.py
search_files(pattern="*.bib", target="files", path=".")
```

### 步骤 1.2：检索相关工作

**加载 `arxiv` 技能**以进行结构化的论文发现：`skill_view("arxiv")`。它提供 arXiv REST API 检索、Semantic Scholar 引文图谱、作者简介以及 BibTeX 生成功能。

使用 `web_search` 进行广泛检索，使用 `web_extract` 获取特定论文：

```
# Via web_search:
web_search("[main technique] + [application domain] site:arxiv.org")
web_search("[baseline method] comparison ICML NeurIPS 2024")

# Via web_extract (for specific papers):
web_extract("https://arxiv.org/abs/2303.17651")
```

可尝试的其他检索查询：

```
Search queries:
- "[main technique] + [application domain]"
- "[baseline method] comparison"
- "[problem name] state-of-the-art"
- Author names from existing citations
```

**推荐**：安装 **Exa MCP** 以进行实时学术检索：

```bash
claude mcp add exa -- npx -y mcp-remote "https://mcp.exa.ai/mcp"
```

### 步骤 1.2b：深化检索（先广度，后深度）

扁平检索（仅一轮查询）通常会遗漏重要的相关工作。请采用受深度研究流程启发的迭代式**先广度后深度**模式：

```
Iterative Literature Search:

Round 1 (Breadth): 4-6 parallel queries covering different angles
  - "[method] + [domain]"
  - "[problem name] state-of-the-art 2024 2025"
  - "[baseline method] comparison"
  - "[alternative approach] vs [your approach]"
  → Collect papers, extract key concepts and terminology

Round 2 (Depth): Generate follow-up queries from Round 1 learnings
  - New terminology discovered in Round 1 papers
  - Papers cited by the most relevant Round 1 results
  - Contradictory findings that need investigation
  → Collect papers, identify remaining gaps

Round 3 (Targeted): Fill specific gaps
  - Missing baselines identified in Rounds 1-2
  - Concurrent work (last 6 months, same problem)
  - Key negative results or failed approaches
  → Stop when new queries return mostly papers you've already seen
```

**何时停止**：如果某一轮返回的论文中有 >80% 已在你的文献库中，则说明检索已趋于饱和。通常 2–3 轮即可满足需求；对于综述类论文，预计需要 4–5 轮。

**对于基于智能体的工作流**：通过 `delegate_task` 并行委派每轮的查询任务。收集并去重结果后，再根据汇总的发现生成下一轮查询。

### 步骤 1.3：核验每一条引文

**切勿凭记忆生成 BibTeX，务必通过程序化方式获取。**

对于每一条引文，请遵循以下强制性的 5 步流程：

```
Citation Verification (MANDATORY per citation):
1. SEARCH → Query Semantic Scholar or Exa MCP with specific keywords
2. VERIFY → Confirm paper exists in 2+ sources (Semantic Scholar + arXiv/CrossRef)
3. RETRIEVE → Get BibTeX via DOI content negotiation (programmatically, not from memory)
4. VALIDATE → Confirm the claim you're citing actually appears in the paper
5. ADD → Add verified BibTeX to bibliography
If ANY step fails → mark as [CITATION NEEDED], inform scientist
```

```python
# Fetch BibTeX via DOI
import requests

def doi_to_bibtex(doi: str) -> str:
    response = requests.get(
        f"https://doi.org/{doi}",
        headers={"Accept": "application/x-bibtex"}
    )
    response.raise_for_status()
    return response.text
```

如果无法核验某条引文：

```latex
\cite{PLACEHOLDER_author2024_verify_this}  % TODO: Verify this citation exists
```

**务必告知科研人员**：“我已将 [X] 条引文标记为需要核验的占位符。”

完整的 API 文档及 `CitationManager` 类的完整实现请参阅 [references/citation-workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/citation-workflow.md)。

### 步骤 1.4：梳理相关工作

按方法论对论文进行分组，而不是逐篇罗列：

**推荐写法**：“一类研究采用 X 的假设 [refs]，而我们采用 Y 的假设，因为……”
**不推荐写法**：“Smith 等人提出了 X。Jones 等人提出了 Y。我们将两者结合起来。”

---

## 阶段 2：实验设计

**目标**：设计能够直接支撑论文核心主张的实验。每项实验都必须回答一个具体问题。

### 步骤 2.1：将主张映射至实验

建立明确的映射关系：

| 主张 | 实验 | 预期证据 |
| ---------------------------------------- | ---------------------------- | ---------------------------------- |
| “我们的方法优于基线方法” | 主对比实验（表 1） | 胜率、统计显著性 |
| “在较弱模型上效果更显著” | 模型规模扩展研究 | 单调递增的改进曲线 |
| “收敛需要范围约束” | 有约束 vs 无约束对比 | 收敛率对比 |

**原则**：如果某项实验无法对应到任何主张，就不要运行它。

### 步骤 2.2：设计基线方法

强有力的基线对比是决定论文被接收还是被拒稿的关键。审稿人一定会问：“他们是否与 X 进行了对比？”

标准基线类别：

- **朴素基线（Naive baseline）**：尽可能最简单的方法
- **强基线（Strong baseline）**：已知的最佳现有方法
- **消融基线（Ablation baselines）**：从你的方法中移除某一组件后的版本
- **算力对齐基线（Compute-matched baselines）**：相同算力预算下的不同资源分配方案

### 步骤 2.3：定义评估方案

在运行任何实验之前，先明确以下内容：

- **指标**：需要测量的内容以及方向标识（越高越好 / 越低越好）
- **聚合方式**：如何跨运行次数或任务合并结果
- **统计检验**：采用何种检验方法来确立显著性
- **样本量**：包含多少次运行、多少道题目或多少个任务

### 步骤 2.4：编写实验脚本

请遵循以下源自成熟研究流水线的实践模式：

**增量保存**——每完成一步即保存结果，以便在崩溃后恢复：

```python
# Save after each problem/task
result_path = f"results/{task}/{strategy}/result.json"
if os.path.exists(result_path):
    continue  # Skip already-completed work
# ... run experiment ...
with open(result_path, 'w') as f:
    json.dump(result, f, indent=2)
```

**产物保留**——保存所有中间输出：

```
results/<experiment>/
  <task>/
    <strategy>/
      final_output.md          # Final result
      history.json             # Full trajectory
      pass_01/                 # Per-iteration artifacts
        version_a.md
        version_b.md
        critic.md
```

**关注点分离**——将生成、评估与可视化环节拆分开来：

```
run_experiment.py              # Core experiment runner
run_baselines.py               # Baseline comparison
run_comparison_judge.py        # Blind evaluation
analyze_results.py             # Statistical analysis
make_charts.py                 # Visualization
```

完整的设计模式、cron 监控以及错误恢复机制请参阅 [references/experiment-patterns.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/experiment-patterns.md)。

### 步骤 2.5：设计人工评估（如适用）

许多 NLP、HCI 和对齐（alignment）领域的论文都需要将人工评估作为主要或补充证据。请在运行自动化实验之前设计好人工评估——人工评估的前置周期通常更长（如 IRB 伦理审批、标注员招募等）。

**何时需要人工评估：**

- 自动化指标无法衡量你所关注的质量（如流畅度、有用性、安全性）
- 你的研究贡献聚焦于面向用户的体验质量（如可读性、偏好度、信任度）
- NLP 顶会（如 ACL、EMNLP）的审稿人通常要求生成类任务提供人工评估

**关键设计决策：**

| 决策项 | 可选方案 | 指导建议 |
| -------------------- | ------------------------------------------ | -------------------------------------------------------------------- |
| **标注员类型** | 领域专家、众包人员、终端用户 | 与论文主张所需的评估视角相匹配 |
| **评分尺度** | 李克特量表（1–5）、成对比较、排序 | 对于 LLM 输出，成对比较比李克特量表更可靠 |
| **样本量** | 每位标注员标注量及总样本量 | 进行功效分析，或至少包含 100 条样本、3 名以上标注员 |
| **一致性指标** | Cohen's kappa、Krippendorff's alpha、ICC | 超过 2 名标注员时使用 Krippendorff's alpha；同时报告原始一致率 |
| **标注平台** | Prolific、MTurk、内部团队 | 追求质量选 Prolific；追求规模选 MTurk；需要领域专长选内部团队 |

**标注指南检查清单：**

```
- [ ] Clear task description with examples (good AND bad)
- [ ] Decision criteria for ambiguous cases
- [ ] At least 2 worked examples per category
- [ ] Attention checks / gold standard items (10-15% of total)
- [ ] Qualification task or screening round
- [ ] Estimated time per item and fair compensation (>= local minimum wage)
- [ ] IRB/ethics review if required by your institution
```

**报告要求**（审稿人会逐项核查以下内容）：

- 标注员人数及其资质背景
- 标注员间一致性及其具体指标和数值
- 报酬详情（金额、估算时薪）
- 标注界面说明或截图（置于附录）
- 总标注耗时

完整指南（包括人工评估数据的统计检验、众包质量控制模式以及 IRB 指导）请参阅 [references/human-evaluation.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/human-evaluation.md)。

---
## 阶段 3：实验执行与监控

**目标**：可靠地运行实验、监控进度并从故障中恢复。

### 步骤 3.1：启动实验

对于长时间运行的实验，请使用 `nohup`：

```bash
nohup python run_experiment.py --config config.yaml > logs/experiment_01.log 2>&1 &
echo $!  # Record the PID
```

**并行执行**：可以同时运行相互独立的实验，但需注意 API 速率限制。在同一个 API 上同时运行 4 个及以上并发实验会拖慢每个实验的速度。

### 步骤 3.2：设置监控（Cron 模式）

对于长时间运行的实验，请设置定期状态检查。cron 提示词应遵循以下模板：

```
Monitor Prompt Template:
1. Check if process is still running: ps aux | grep <pattern>
2. Read last 30 lines of log: read_file <logfile> with offset near its end
3. Check for completed results: search_files target="files" in <result_dir>
4. If results exist, read and report: read_file <result_file>
5. If all done, commit: git add -A && git commit -m "<descriptive message>" && git push
6. Report in structured format (tables with key metrics)
7. Answer the key analytical question for this experiment
```

**静默模式**：如果自上次检查以来没有任何变化，请回复 `[SILENT]` 以抑制向用户发送通知。仅在有新进展时进行汇报。

### 步骤 3.3：处理故障

常见故障模式及恢复方法：

| 故障 | 检测方式 | 恢复方法 |
| --- | --- | --- |
| API 速率限制 / 额度耗尽 | 日志中出现 402/429 错误 | 等待后重新运行（脚本会跳过已完成的工作） |
| 进程崩溃 | PID 消失，结果不完整 | 从上一个检查点重新运行 |
| 难题超时 | 进程卡住，日志无进展 | 终止进程并跳过，在结果中注明 |
| 模型 ID 错误 | 报错中提及模型名称 | 修正 ID 后重新运行 |

**关键点**：脚本应始终检查现有结果并跳过已完成的工作。这能让重新运行既安全又高效。

### 步骤 3.4：提交已完成的结果

每批实验完成后：

```bash
git add -A
git commit -m "Add <experiment name>: <key finding in 1 line>"
git push
```

### 步骤 3.5：维护实验日志

Git 提交只记录了发生过什么，但没有记录**探索树**——即你基于所学内容决定下一步尝试什么的决策过程。请维护一份结构化的实验日志来记录这棵探索树：

```json
// experiment_journal.jsonl — append one entry per experiment attempt
{
  "id": "exp_003",
  "parent": "exp_001",
  "timestamp": "2025-05-10T14:30:00Z",
  "hypothesis": "Adding scope constraints will fix convergence failure from exp_001",
  "plan": "Re-run autoreason with max_tokens=2000 and fixed structure template",
  "config": { "model": "haiku", "strategy": "autoreason", "max_tokens": 2000 },
  "status": "completed",
  "result_path": "results/exp_003/",
  "key_metrics": { "win_rate": 0.85, "convergence_rounds": 3 },
  "analysis": "Scope constraints fixed convergence. Win rate jumped from 0.42 to 0.85.",
  "next_steps": ["Try same constraints on Sonnet", "Test without structure template"],
  "figures": ["figures/exp003_convergence.pdf"]
}
```

**为什么除了 git 之外还需要实验日志？** Git 跟踪的是文件变更，而实验日志跟踪的是推理过程：为什么尝试 X、从中学到了什么，以及这对下一步实验意味着什么。在撰写论文时，这棵探索树对于方法（Methods）部分（“我们观察到 X，从而促使我们提出 Y”）以及如实报告失败实验都极其宝贵。

**选择最佳路径**：当实验日志呈现分支树结构（exp_001 → exp_002a、exp_002b、exp_003）时，找出最能支撑论文核心主张的路径。将走进死胡同的分支记录在附录中，作为消融实验或负面结果。

**为每次实验保存代码快照**：每次运行后复制一份实验脚本：

```bash
cp experiment.py results/exp_003/experiment_snapshot.py
```

即使后续代码发生修改，这也能确保精确复现。

---

## 阶段 4：结果分析

**目标**：提取实验发现、计算统计指标、梳理论文主线。

### 步骤 4.1：汇总结果

编写分析脚本以完成以下工作：

1. 加载一批实验中的所有结果文件
2. 计算单任务指标和汇总指标
3. 生成汇总表格

```python
# Standard analysis pattern
import json, os
from pathlib import Path

results = {}
for result_file in Path("results/").rglob("result.json"):
    data = json.loads(result_file.read_text())
    strategy = result_file.parent.name
    task = result_file.parent.parent.name
    results.setdefault(strategy, {})[task] = data

# Compute aggregate metrics
for strategy, tasks in results.items():
    scores = [t["score"] for t in tasks.values()]
    print(f"{strategy}: mean={np.mean(scores):.1f}, std={np.std(scores):.1f}")
```

### 步骤 4.2：统计显著性

务必计算以下指标：

- **误差棒（Error bars）**：标准差或标准误，需明确说明使用的是哪一种
- **置信区间（Confidence intervals）**：关键结果的 95% 置信区间
- **成对检验（Pairwise tests）**：用于比较两种方法的 McNemar 检验
- **效应量（Effect sizes）**：用于衡量实际显著性的 Cohen's d 或 Cohen's h

有关 McNemar 检验、自助法置信区间（bootstrapped CI）和 Cohen's h 的完整实现，请参阅 [references/experiment-patterns.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/experiment-patterns.md)。

### 步骤 4.3：梳理论文主线

分析完成后，请明确回答以下问题：

1. **最主要的发现是什么？** 用一句话概括。
2. **有哪些出乎意料的地方？** 出人意料的结果往往能成就最优秀的论文。
3. **哪些尝试失败了？** 失败的实验往往最具信息量。如实报告失败会让论文更具说服力。
4. **还需要哪些后续实验？** 实验结果往往会引出新的问题。

#### 处理负面结果或零结果

当你的假设有误或结果尚无定论时，你有三种选择：

| 情况 | 应对措施 | 适用投稿方向 |
| --- | --- | --- |
| 假设错误，但**原因**很有启发性 | 围绕“为什么”的分析来构建论文框架 | NeurIPS、ICML（若分析足够严谨） |
| 方法未能超越基线，但**揭示了新规律** | 将贡献重新定位为机理理解或分析 | ICLR（看重深入理解）、研讨会论文 |
| 针对热门论断得出了清晰的负面结果 | 将其撰写成文——学界需要了解这一结论 | NeurIPS Datasets & Benchmarks、TMLR、各类研讨会 |
| 结果尚无定论，没有清晰主线 | 及时转向——开展其他实验或重构思路 | 不要强行拼凑并不存在的论文 |

**如何撰写负面结果论文：**

- 开篇点明学界普遍认可的观点，以及检验该观点的重要性
- 详细阐述你严谨的方法论（必须无懈可击——审稿人会以更严苛的标准审视）
- 结合统计证据清晰呈现零结果
- 分析预期结果**为何**未能出现
- 讨论该发现对整个领域的启示

**明确欢迎负面结果的发表渠道**：NeurIPS（Datasets & Benchmarks 赛道）、TMLR、ML Reproducibility Challenge 以及各大顶会的研讨会（Workshop）。部分研讨会甚至会专门征集负面结果论文。

### 步骤 4.4：制作图表

**插图（Figures）**：

- 所有图表均使用矢量图形（PDF）：`plt.savefig('fig.pdf')`
- 使用色盲友好型配色方案（Okabe-Ito 或 Paul Tol）
- 图注需自成一体——读者无需查阅正文即可看懂
- 图内不要放置标题——图注已承担该功能

**表格（Tables）**：

- 使用 `booktabs` LaTeX 宏包
- 将每项指标的最佳数值加粗
- 标注指标优劣方向符号（越高越好 / 越低越好）
- 保持小数精度一致

```latex
\usepackage{booktabs}
\begin{tabular}{lcc}
\toprule
Method & Accuracy $\uparrow$ & Latency $\downarrow$ \\
\midrule
Baseline & 85.2 & 45ms \\
\textbf{Ours} & \textbf{92.1} & 38ms \\
\bottomrule
\end{tabular}
```

### 步骤 4.5：决策：继续做实验还是开始撰稿？

| 情况 | 行动 |
| --- | --- |
| 核心主张得到支撑，结果具有统计显著性 | 进入阶段 5（论文撰写） |
| 结果尚无定论，需要更多数据 | 返回阶段 2（实验设计） |
| 意外发现指明了新的研究方向 | 返回阶段 2（实验设计） |
| 缺少一项审稿人必定会问到的消融实验 | 补做该实验，随后进入阶段 5 |
| 所有实验均已完成，但部分实验失败 | 记录失败情况，进入阶段 5 |

### 步骤 4.6：编写实验记录（通往论文撰写的桥梁）

在进入论文撰写阶段之前，请创建一份结构化的实验记录，将实验结果与论文行文衔接起来。这是连接实验与成文最关键的纽带——缺少它，负责撰稿的智能体就不得不从原始结果文件中重新推导整篇论文的故事线。

按以下结构**创建 `experiment_log.md`**：

```markdown
# Experiment Log

## Contribution (one sentence)

[The paper's main claim]

## Experiments Run

### Experiment 1: [Name]

- **Claim tested**: [Which paper claim this supports]
- **Setup**: [Model, dataset, config, number of runs]
- **Key result**: [One sentence with the number]
- **Result files**: results/exp1/final_info.json
- **Figures generated**: figures/exp1_comparison.pdf
- **Surprising findings**: [Anything unexpected]

### Experiment 2: [Name]

...

## Figures

| Filename                    | Description                                    | Which section it belongs in |
| --------------------------- | ---------------------------------------------- | --------------------------- |
| figures/main_comparison.pdf | Bar chart comparing all methods on benchmark X | Results, Figure 2           |
| figures/ablation.pdf        | Ablation removing components A, B, C           | Results, Figure 3           |
| ...                         |

## Failed Experiments (document for honesty)

- [What was tried, why it failed, what it tells us]

## Open Questions

- [Anything the results raised that the paper should address]
```

**这为什么重要**：在起草论文时，智能体（或委派的子智能体）可以将 `experiment_log.md` 与 LaTeX 模板一同加载，从而撰写出扎根于真实结果的初稿。没有这座桥梁，负责撰稿的智能体就必须自行解析原始 JSON/CSV 文件并推断主线——这往往是产生数字幻觉或误报数据的常见根源。

**Git 规范**：将该实验记录与其描述的实验结果一并提交。

---
## 迭代优化：策略选择

本流程中的任何产出——论文草稿、实验脚本、分析结果——都可以进行迭代优化。autoreason 研究为每种优化策略何时有效、何时失效提供了实证依据。请参考本节选择合适的方法。

### 快速决策表

| 你的情况 | 策略 | 原因 |
| --------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 中等能力模型 + 受限任务 | **Autoreason** | 最佳适用区。生成与评估能力之间的差距最大。基线方法反而会破坏弱模型的输出。 |
| 中等能力模型 + 开放任务 | 添加范围约束的 **Autoreason** | 通过加入固定事实、结构或交付物要求来限定改进空间。 |
| 前沿模型 + 受限任务 | **Autoreason** | 即使在前沿模型上，也在 2/3 的受限任务中胜出。 |
| 前沿模型 + 非受限任务 | **Critique-and-revise**（批注与修订）或**单次生成（single pass）** | Autoreason 表现垫底。模型自身的评估能力已经足够好。 |
| 具体技术任务（系统设计） | **Critique-and-revise**（批注与修订） | 直接的“发现并修复”循环更加高效。 |
| 模板填充任务（单一正确结构） | **单次生成（single pass）**或**保守策略（conservative）** | 决策空间极小，迭代不会带来额外价值。 |
| 带有测试用例的代码 | **Autoreason（代码变体）** | 在修复之前先对失败的_原因_进行结构化分析。恢复率为 62% vs 43%。 |
| 极弱模型（Llama 8B 级别） | **单次生成（single pass）** | 模型太弱，无法生成多样化的候选方案。应把资源投入到提升生成质量上。 |

### 生成—评估差距

**核心洞察**：Autoreason 的价值取决于模型的生成能力与自我评估能力之间的差距。

<!-- ascii-guard-ignore -->

```
Model Tier        │ Generation │ Self-Eval │ Gap    │ Autoreason Value
──────────────────┼────────────┼───────────┼────────┼─────────────────
Weak (Llama 8B)   │ Poor       │ Poor      │ Small  │ None — can't generate diverse candidates
Mid (Haiku 3.5)   │ Decent     │ Poor      │ LARGE  │ MAXIMUM — 42/42 perfect Borda
Mid (Gemini Flash)│ Decent     │ Moderate  │ Large  │ High — wins 2/3
Strong (Sonnet 4) │ Good       │ Decent    │ Medium │ Moderate — wins 3/5
Frontier (S4.6)   │ Excellent  │ Good      │ Small  │ Only with constraints
```

<!-- ascii-guard-ignore-end -->

这种差距是结构性的，而非暂时的。随着成本下降，今天的前沿模型就是明天的中等模型。最佳适用区会移动，但永远不会消失。

### Autoreason 循环（概要）

每一轮迭代都会由全新、彼此隔离的智能体生成三个候选版本：

1. **Critic（评审者）** → 找出当前版本 A 中的问题（不提供修改）
2. **Author B（作者 B）** → 根据评审意见修改 A
3. **Synthesizer（综合者）** → 合并 A 和 B（使用随机打乱的标签）
4. **Judge Panel（裁判团）** → 3 名盲审 CoT 裁判通过 Borda 计数法对 A、B、AB 进行排名
5. **收敛条件** → A 连续赢得 k=2 轮迭代 → 完成

**关键参数：**

- k=2 收敛阈值（k=1 过早收敛，k=3 成本过高且无质量提升）
- 始终使用 CoT 裁判（收敛速度提升 3 倍）
- 温度参数：作者 0.8，裁判 0.3
- 保守平局判定：平局时当前版本获胜
- 每个角色都是全新启动的智能体，不共享上下文

### 应用于论文草稿

当通过 autoreason 优化论文本身时：

- **向评审者提供真实基准数据**：实际的实验数据、结果 JSON 文件、统计输出。若缺少这些，模型会编造虚假的消融实验和置信区间。
- **至少使用 3 名正常工作的裁判**：损坏的裁判解析器不只是引入噪声——它会彻底阻止系统达成均衡。
- **限定修订范围**：指令应为“解决以下具体缺陷”，而不是“改进这篇论文”。

### 常见失效模式

| 失效模式 | 检测方式 | 修复方法 |
| ----------------------------- | -------------------------------------------- | ----------------------------------------------- |
| 无法收敛（A 从未获胜） | 在 20 轮以上的迭代中 A 的胜率 &lt;15% | 为任务添加范围约束 |
| 综合漂移（Synthesis drift） | 字数无限制地增长 | 约束输出结构和交付物要求 |
| 退化至低于单次生成水平 | 基线得分高于迭代输出 | 切换回单次生成；模型能力可能过弱 |
| 过拟合（代码任务） | 公开测试通过率高，私有测试通过率低 | 使用结构化分析，而不仅仅依赖测试反馈 |
| 裁判损坏 | 解析失败导致有效裁判数少于 3 名 | 修复解析器后再继续 |

请参阅 [references/autoreason-methodology.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/autoreason-methodology.md)，获取完整的提示词、Borda 评分细节、模型选择指南、范围约束设计模式以及计算预算参考。

---

## 阶段 5：论文撰写

完整的撰写流程（各章节写作顺序、LaTeX 框架搭建、图表规范、摘要与引言公式、相关工作定位）位于 `references/phase5-paper-drafting.md` 中——到达此阶段时请使用 `read_file` 加载该文件。
同时配合 `references/writing-guide.md` 获取行文层面的风格规范。

## 阶段 6：自我审稿与修订

**目标**：在投稿前模拟审稿流程，尽早发现论文缺陷。

### 步骤 6.1：模拟审稿（集成模式）

从多个视角生成审稿意见。自动化研究流程（尤其是 SakanaAI 的 AI-Scientist）带来了一项关键洞察：**结合元审稿人（meta-reviewer）的集成审稿，比单次审稿能产生校准度高得多的反馈。**

**第 1 步：生成 N 份独立审稿意见**（N=3-5）

使用不同的模型或温度参数设置。每位审稿人只能看到论文本身，不能看到其他人的审稿意见。**默认采用负面偏差（严格审稿）**——已有充分研究证明，LLM 在评估时存在明显的正向偏好。

```
You are an expert reviewer for [VENUE]. You are critical and thorough.
If a paper has weaknesses or you are unsure about a claim, flag it clearly
and reflect that in your scores. Do not give the benefit of the doubt.

Review this paper according to the official reviewer guidelines. Evaluate:

1. Soundness (are claims well-supported? are baselines fair and strong?)
2. Clarity (is the paper well-written? could an expert reproduce it?)
3. Significance (does this matter to the community?)
4. Originality (new insights, not just incremental combination?)

Provide your review as structured JSON:
{
  "summary": "2-3 sentence summary",
  "strengths": ["strength 1", "strength 2", ...],
  "weaknesses": ["weakness 1 (most critical)", "weakness 2", ...],
  "questions": ["question for authors 1", ...],
  "missing_references": ["paper that should be cited", ...],
  "soundness": 1-4,
  "presentation": 1-4,
  "contribution": 1-4,
  "overall": 1-10,
  "confidence": 1-5
}
```

**第 2 步：元审稿（领域主席汇总）**

将全部 N 份审稿意见提交给元审稿人：

```
You are an Area Chair at [VENUE]. You have received [N] independent reviews
of a paper. Your job is to:

1. Identify consensus strengths and weaknesses across reviewers
2. Resolve disagreements by examining the paper directly
3. Produce a meta-review that represents the aggregate judgment
4. Use AVERAGED numerical scores across all reviews

Be conservative: if reviewers disagree on whether a weakness is serious,
treat it as serious until the authors address it.

Reviews:
[review_1]
[review_2]
...
```

**第 3 步：反思循环**（可选，2-3 轮）

每位审稿人在看过元审稿意见后可以完善自己的审稿报告。设置提前终止标记：如果审稿人回复 "I am done"（无修改），则停止迭代。

**审稿模型选择**：审稿最好使用当前可用的最强模型，即便你的论文是用较便宜的模型撰写的。审稿模型应独立于写作模型进行选择。

**少样本校准**：如果条件允许，附上 1-2 份目标会议或期刊已公开发表的真实审稿意见作为示例。这能显著提升评分的校准度。示例审稿意见请参阅 [references/reviewer-guidelines.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/reviewer-guidelines.md)。

### 步骤 6.1b：视觉审稿轮次（VLM）

纯文本审稿会漏掉一整类问题：图表质量、排版问题和视觉一致性。如果你有具备视觉能力的模型，请针对编译后的 PDF 单独运行一轮**视觉审稿**：

```
You are reviewing the visual presentation of this research paper PDF.
Check for:
1. Figure quality: Are plots readable? Labels legible? Colors distinguishable?
2. Figure-caption alignment: Does each caption accurately describe its figure?
3. Layout issues: Orphaned section headers, awkward page breaks, figures far from their references
4. Table formatting: Aligned columns, consistent decimal precision, bold for best results
5. Visual consistency: Same color scheme across all figures, consistent font sizes
6. Grayscale readability: Would the figures be understandable if printed in B&W?

For each issue, specify the page number and exact location.
```

这能捕获基于文本的审稿无法发现的问题：坐标轴标签模糊不清的图表、放在距离首次引用 3 页之外的插图、图 2 与图 5 之间配色不一致，或者明显超出栏宽的表格。

### 步骤 6.1c：论断核查轮次

在模拟审稿之后，运行一轮独立的核查。这能发现审稿人可能遗漏的事实性错误：

```
Claim Verification Protocol:
1. Extract every factual claim from the paper (numbers, comparisons, trends)
2. For each claim, trace it to the specific experiment/result that supports it
3. Verify the number in the paper matches the actual result file
4. Flag any claim without a traceable source as [VERIFY]
```

对于基于智能体的工作流：将核查任务委派给一个**全新的子智能体**，只向其提供论文文本和原始结果文件。全新的上下文可以防止确认偏误——核查者不会“记得”实验结果原本应该是什么样。

### 步骤 6.2：反馈优先级排序

收集完审稿意见后，按以下类别整理：

| 优先级 | 处理措施 |
| ---------------------------------------------------- | ------------------------------------------------------- |
| **严重（Critical）**（技术缺陷、缺少基线） | 必须修复。可能需要补充新实验 → 返回阶段 2 |
| **高（High）**（清晰度问题、缺少消融实验） | 应在本次修订中修复 |
| **中（Medium）**（轻微行文问题、额外实验） | 时间允许时修复 |
| **低（Low）**（风格偏好、外围建议） | 记录下来留待未来工作 |

### 步骤 6.3：修订循环

针对每一项严重或高优先级问题：

1. 定位受影响的具体章节
2. 起草修改内容
3. 验证该修改不会破坏论文中的其他论断
4. 更新论文
5. 对照审稿人的关切再次检查

### 步骤 6.4：审稿回复（Rebuttal）撰写

在回复正式审稿意见（投稿后）时，撰写 Rebuttal 是与论文修订截然不同的一项技能：

**格式**：逐条回复。针对审稿人的每项关切：

```
> R1-W1: "The paper lacks comparison with Method X."

We thank the reviewer for this suggestion. We have added a comparison with
Method X in Table 3 (revised). Our method outperforms X by 3.2pp on [metric]
(p<0.05). We note that X requires 2x our compute budget.
```

**原则**：

- 回应每一项关切——如果你跳过了某一条，审稿人一定会注意到
- 把最有力的回应放在最前面
- 简明扼要、直击要点——审稿人要阅读几十份回复
- 如果在回复阶段补做了实验，务必附上新的结果
- 绝不表现出防御性或轻视态度，即便面对站不住脚的批评也是如此
- 使用 `latexdiff` 生成带有修改标记的 PDF 以展示变动（参见“专业 LaTeX 工具链”一节）
- 感谢审稿人提出的具象且可落地的反馈意见（而非泛泛的客套赞美）

**切忌这样做**：毫无依据地说“我们恕难苟同（We respectfully disagree）”；不做解释就说“这超出了本文范围”；只回应优点而回避缺陷。

### 步骤 6.5：论文演进追踪

在关键里程碑处保存快照：

```
paper/
  paper.tex                    # Current working version
  paper_v1_first_draft.tex     # First complete draft
  paper_v2_post_review.tex     # After simulated review
  paper_v3_pre_submission.tex  # Final before submission
  paper_v4_camera_ready.tex    # Post-acceptance final
```

---
## 阶段 7：投稿准备

**目标**：最终检查、格式排版与投稿提交。

### 步骤 7.1：会议检查清单

每个学术会议或期刊都有强制性的检查清单。请务必认真填写——未填写完整的检查清单可能会导致直接拒稿（desk rejection）。

请参阅 [references/checklists.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/checklists.md) 获取以下内容：

- NeurIPS 16 项论文检查清单
- ICML 社会影响（Broader Impact）与可复现性检查要求
- ICLR 大语言模型（LLM）使用披露政策
- ACL 强制性局限性（Limitations）章节要求
- 通用投稿前检查清单

### 步骤 7.2：匿名化检查清单

双盲审稿（double-blind review）意味着审稿人不能知道论文的作者是谁。请逐一检查以下所有项目：

```
Anonymization Checklist:
- [ ] No author names or affiliations anywhere in the PDF
- [ ] No acknowledgments section (add after acceptance)
- [ ] Self-citations written in third person: "Smith et al. [1] showed..." not "We previously showed [1]..."
- [ ] No GitHub/GitLab URLs pointing to your personal repos
- [ ] Use Anonymous GitHub (https://anonymous.4open.science/) for code links
- [ ] No institutional logos or identifiers in figures
- [ ] No file metadata containing author names (check PDF properties)
- [ ] No "our previous work" or "in our earlier paper" phrasing
- [ ] Dataset names don't reveal institution (rename if needed)
- [ ] Supplementary materials don't contain identifying information
```

**常见错误**：补充材料代码中暴露了 Git 提交信息、使用机构工具生成的图表带有水印、保留了先前草稿中的致谢部分，以及在匿名期之前发布了 arXiv 预印本。

### 步骤 7.3：格式验证

```
Pre-Submission Format Check:
- [ ] Page limit respected (excluding references and appendix)
- [ ] All figures are vector (PDF) or high-res raster (600 DPI PNG)
- [ ] All figures readable in grayscale
- [ ] All tables use booktabs
- [ ] References compile correctly (no "?" in citations)
- [ ] No overfull hboxes in critical areas
- [ ] Appendix clearly labeled and separated
- [ ] Required sections present (limitations, broader impact, etc.)
```

### 步骤 7.4：编译前验证

在尝试运行 `pdflatex` **之前**，先执行以下自动化检查。在这里捕获错误比调试编译器输出要快得多。

```bash
# 1. Lint with chktex (catches common LaTeX mistakes)
# Suppress noisy warnings: -n2 (sentence end), -n24 (parens), -n13 (intersentence), -n1 (command terminated)
chktex main.tex -q -n2 -n24 -n13 -n1

# 2. Verify all citations exist in .bib
# Extract \cite{...} from .tex, check each against .bib
python3 -c "
import re
tex = open('main.tex').read()
bib = open('references.bib').read()
cites = set(re.findall(r'\\\\cite[tp]?{([^}]+)}', tex))
for cite_group in cites:
    for cite in cite_group.split(','):
        cite = cite.strip()
        if cite and cite not in bib:
            print(f'WARNING: \\\\cite{{{cite}}} not found in references.bib')
"

# 3. Verify all referenced figures exist on disk
python3 -c "
import re, os
tex = open('main.tex').read()
figs = re.findall(r'\\\\includegraphics(?:\[.*?\])?{([^}]+)}', tex)
for fig in figs:
    if not os.path.exists(fig):
        print(f'WARNING: Figure file not found: {fig}')
"

# 4. Check for duplicate \label definitions
python3 -c "
import re
from collections import Counter
tex = open('main.tex').read()
labels = re.findall(r'\\\\label{([^}]+)}', tex)
dupes = {k: v for k, v in Counter(labels).items() if v > 1}
for label, count in dupes.items():
    print(f'WARNING: Duplicate label: {label} (appears {count} times)')
"
```

在继续之前修复所有警告。对于基于智能体的工作流：将 chktex 的输出反馈给智能体，并指示其仅作最小化修复。

### 步骤 7.5：最终编译

```bash
# Clean build
rm -f *.aux *.bbl *.blg *.log *.out *.pdf
latexmk -pdf main.tex

# Or manual (triple pdflatex + bibtex for cross-references)
pdflatex -interaction=nonstopmode main.tex
bibtex main
pdflatex -interaction=nonstopmode main.tex
pdflatex -interaction=nonstopmode main.tex

# Verify output exists and has content
ls -la main.pdf
```

**如果编译失败**：解析 `.log` 文件以定位第一个错误。常见修复方法如下：

- “Undefined control sequence” → 缺少宏包或命令名称拼写错误
- “Missing $ inserted” → 数学符号写在了数学模式之外
- “File not found” → 图片路径错误或缺少 .sty 文件
- “Citation undefined” → 缺少 .bib 条目或未运行 bibtex

### 步骤 7.6：各会议特定要求

| 会议 | 特殊要求 |
| ----------- | ----------------------------------------------------------------------- |
| **NeurIPS** | 附录中包含论文检查清单（Paper checklist），录用后需提供通俗摘要（lay summary） |
| **ICML** | 社会影响声明（Broader Impact Statement，置于结论之后，不计入页数限制） |
| **ICLR** | 需披露 LLM 使用情况，须同意互惠审稿协议（reciprocal reviewing agreement） |
| **ACL** | 强制要求包含局限性（Limitations）章节及负责任的 NLP 检查清单（Responsible NLP checklist） |
| **AAAI** | 严格执行样式文件规范——严禁任何修改 |
| **COLM** | 围绕语言模型社区的关注点阐述研究贡献 |

### 步骤 7.7：转投会议与格式转换

在不同会议模板之间进行转换时，**切勿直接复制模板间的 LaTeX 导言区（preamble）**：

```bash
# 1. Start fresh with target template
cp -r templates/icml2026/ new_submission/

# 2. Copy ONLY content sections (not preamble)
#    - Abstract text, section content, figures, tables, bib entries

# 3. Adjust for page limits
# 4. Add venue-specific required sections
# 5. Update references
```

| 原模板 → 目标模板 | 页数变化 | 核心调整 |
| -------------- | ----------- | ------------------------------------------------ |
| NeurIPS → ICML | 9 → 8 | 删减 1 页，增加社会影响声明（Broader Impact） |
| ICML → ICLR | 8 → 9 | 扩充实验部分，增加 LLM 使用披露 |
| NeurIPS → ACL | 9 → 8 | 按 NLP 领域惯例重构结构，增加局限性（Limitations）章节 |
| ICLR → AAAI | 9 → 7 | 大幅精简内容，严格遵循样式规范 |
| 任意模板 → COLM | 视情况 → 9 | 调整行文视角以契合语言模型研究方向 |

缩减页数时：将证明移至附录、精简相关工作、合并表格、改用子图。
扩充页数时：补充消融实验、扩展局限性讨论、纳入更多基线方法、增加定性分析示例。

**被拒稿后**：在新版本中解决审稿人提出的问题，但不要包含“修改说明”章节，也不要提及先前的投稿记录（需遵守盲审规范）。

### 步骤 7.8：终稿（Camera-Ready）准备（录用后）

论文被录用后，请按以下步骤准备终稿（camera-ready）版本：

```
Camera-Ready Checklist:
- [ ] De-anonymize: add author names, affiliations, email addresses
- [ ] Add Acknowledgments section (funding, compute grants, helpful reviewers)
- [ ] Add public code/data URL (real GitHub, not anonymous)
- [ ] Address any mandatory revisions from meta-reviewer
- [ ] Switch template to camera-ready mode (if applicable — e.g., AAAI \anon → \camera)
- [ ] Add copyright notice if required by venue
- [ ] Update any "anonymous" placeholders in text
- [ ] Verify final PDF compiles cleanly
- [ ] Check page limit for camera-ready (sometimes differs from submission)
- [ ] Upload supplementary materials (code, data, appendix) to venue portal
```

### 步骤 7.9：arXiv 与预印本策略

将论文发布到 arXiv 是机器学习领域的常规做法，但发布时机和匿名性方面有重要的注意事项。

**发布时机决策树：**

| 情况 | 建议 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 投稿双盲审稿会议（NeurIPS、ICML、ACL） | 在投稿截止日期**之后**再发布到 arXiv，切勿提前发布。提前发布在技术上可能违反匿名政策，尽管各会议执行力度有所不同。 |
| 投稿 ICLR | ICLR 明确允许在投稿前发布 arXiv 预印本，但投稿文本本身仍不得包含作者姓名。 |
| 论文已在 arXiv 上，现改投新会议 | 大多数会议均接受此情况。但在审稿期间，切勿将包含针对审稿意见修改内容的更新版本上传至 arXiv。 |
| 研讨会（Workshop）论文 | 随时均可发布到 arXiv——研讨会通常不采用双盲审稿。 |
| 希望确立研究优先权 | 如果担心被抢发（scooping），可立即发布——但需自行承担匿名性方面的权衡风险。 |

**arXiv 分类选择**（ML/AI 论文）：

| 分类 | 代码 | 最适用领域 |
| ------------------------ | ------- | --------------------------- |
| Machine Learning | `cs.LG` | 通用机器学习方法 |
| Computation and Language | `cs.CL` | 自然语言处理（NLP）、语言模型 |
| Artificial Intelligence | `cs.AI` | 推理、规划、智能体（Agents） |
| Computer Vision | `cs.CV` | 视觉模型 |
| Information Retrieval | `cs.IR` | 搜索、推荐系统 |

**列出 1 个主分类 + 1–2 个交叉分类（cross-listed categories）。** 分类越多曝光度越高，但请仅选择真正相关的交叉分类。

**版本管理策略：**

- **v1**：初始提交版本（与会议投稿版本一致）
- **v2**：录用后的终稿修订版本（在摘要中添加“accepted at [Venue]”说明）
- 切勿在审稿期间发布包含明显针对审稿人反馈修改的 v2 版本

```bash
# Check if your paper's title is already taken on arXiv
# (before choosing a title)
pip install arxiv
python -c "
import arxiv
results = list(arxiv.Search(query='ti:\"Your Exact Title\"', max_results=5).results())
print(f'Found {len(results)} matches')
for r in results: print(f'  {r.title} ({r.published.year})')
"
```

### 步骤 7.10：研究代码打包

发布整洁且可直接运行的代码能够显著提升论文引用率与审稿人信任度。请随终稿提交一并打包代码仓库。

**仓库目录结构：**

```
your-method/
  README.md              # Setup, usage, reproduction instructions
  requirements.txt       # Or environment.yml for conda
  setup.py               # For pip-installable packages
  LICENSE                # MIT or Apache 2.0 recommended for research
  configs/               # Experiment configurations
  src/                   # Core method implementation
  scripts/               # Training, evaluation, analysis scripts
    train.py
    evaluate.py
    reproduce_table1.sh  # One script per main result
  data/                  # Small data or download scripts
    download_data.sh
  results/               # Expected outputs for verification
```

**研究代码 README 模板：**

```markdown
# [Paper Title]

Official implementation of "[Paper Title]" (Venue Year).

## Setup

[Exact commands to set up environment]

## Reproduction

To reproduce Table 1: `bash scripts/reproduce_table1.sh`
To reproduce Figure 2: `python scripts/make_figure2.py`

## Citation

[BibTeX entry]
```

**发布前检查清单：**

```
- [ ] Code runs from a clean clone (test on fresh machine or Docker)
- [ ] All dependencies pinned to specific versions
- [ ] No hardcoded absolute paths
- [ ] No API keys, credentials, or personal data in repo
- [ ] README covers setup, reproduction, and citation
- [ ] LICENSE file present (MIT or Apache 2.0 for max reuse)
- [ ] Results are reproducible within expected variance
- [ ] .gitignore excludes data files, checkpoints, logs
```

**投稿阶段使用的匿名代码**（录用前）：

```bash
# Use Anonymous GitHub for double-blind review
# https://anonymous.4open.science/
# Upload your repo → get an anonymous URL → put in paper
```

---
## 第 8 阶段：录用后交付成果

**目标**：通过展示材料和社区互动，最大化已录用论文的影响力。

### 步骤 8.1：会议海报

大多数会议都需要海报展示（Poster Session）环节。海报设计原则如下：

| 要素 | 指南 |
| ---- | ---- |
| **尺寸** | 查看会议方的要求（通常为 24"x36" 或 A0 竖版/横版） |
| **内容** | 标题、作者、一句话总结核心贡献、方法示意图、2–3 个关键结果、结论 |
| **版面流向** | 从左上到右下（Z 字形布局）或分栏布局 |
| **文本** | 标题在 3 米外清晰可读，正文在 1 米外清晰可读。不要放整段文字——仅使用要点列表。 |
| **图表** | 复用论文中的图表，但使用更高分辨率。放大展示关键结果图。 |

**工具**：LaTeX（`beamerposter` 宏包）、PowerPoint/Keynote、Figma、Canva。

**制作**：至少在会议前 2 周下单制作。织物海报（Fabric poster）在差旅携带时更轻便。如今许多会议也支持虚拟/数字海报。

### 步骤 8.2：会议口头报告 / 亮点报告（Spotlight）

如果获得口头报告（Oral）或亮点报告（Spotlight）机会：

| 报告类型 | 时长 | 内容 |
| -------- | ---- | ---- |
| **Spotlight** | 5 分钟 | 问题、方法、一个关键结果。排练至严格控制在 5 分钟整。 |
| **Oral** | 15–20 分钟 | 完整脉络：问题、方法、关键结果、消融实验、局限性。 |
| **Workshop 报告** | 10–15 分钟 | 根据 Workshop 受众调整——可能需要补充更多背景知识。 |

**幻灯片设计规则：**

- 每页只讲一个核心观点
- 精简文字——细节用口头讲述，不要直接投影在屏幕上
- 为关键图表添加分步动画，引导观众逐步理解
- 在末尾加入一页“核心要点（Takeaway）”总结（用一句话概括贡献）
- 针对可能被问到的问题准备备用幻灯片（Backup Slides）

### 步骤 8.3：博客文章 / 社交媒体

通俗易懂的成果总结能显著提升论文影响力：

- **Twitter/X 帖文串（Thread）**：5–8 条推文。开篇先讲核心结果，而不是方法细节。附上论文的 Figure 1 和关键结果图。
- **博客文章**：800–1500 词。面向机器学习从业者而非审稿人撰写。略过繁琐的形式化推导，重点阐述直觉思路与实际意义。
- **项目主页**：包含摘要、图表、在线演示（Demo）、代码链接与 BibTeX 的 HTML 页面。可使用 GitHub Pages 托管。

**发布时机**：在论文出现在会议论文集或 arXiv 终稿（Camera-Ready）上线后的 1–2 天内发布。

---

## Workshop 论文与短论文

Workshop 论文和短论文（例如 ACL 短论文、Findings 论文）遵循相同的写作流程，但在篇幅限制和审稿预期上有所不同。

### Workshop 论文

| 维度 | Workshop | 主会（Main Conference） |
| ---- | -------- | ----------------------- |
| **页数限制** | 通常为 4–6 页 | 7–9 页 |
| **审稿标准** | 对完整度的要求较低 | 必须完整且严谨详尽 |
| **审稿流程** | 通常为单盲或轻量级审稿 | 双盲且严格审稿 |
| **看重内容** | 有趣的想法、初步实验结果、立场文章 | 完整的实证叙事与强有力的基线对比 |
| **arXiv** | 随时可发布 | 发布时机很关键（参见 arXiv 策略） |
| **贡献门槛** | 新颖的研究方向、有价值的负面结果、阶段性进展 | 具有充分证据支撑的显著进展 |

**适合投递 Workshop 的情况：**

- 希望在撰写完整长文前先获取社区反馈的早期想法
- 不足以撑起 8 页以上篇幅但有价值的负面实验结果
- 针对热点议题的立场文章或观点评论
- 复现研究或可复现性报告

### ACL 短论文与 Findings

ACL 系列会议有几种不同的投稿类型：

| 类型 | 页数 | 录用预期 |
| ---- | ---- | -------- |
| **长论文（Long paper）** | 8 | 完整的研究工作、强基线对比、详尽的消融实验 |
| **短论文（Short paper）** | 4 | 聚焦的贡献：一个明确的核心论点及充分证据 |
| **Findings** | 8 | 扎实可靠、仅以微小差距未入选主会的研究工作 |

**短论文策略**：选定一个核心主张并彻底论证它。不要试图把长论文硬压缩成 4 页——而要写一篇主题更聚焦的新论文。

---

## 实证机器学习之外的论文类型

上述主要流程面向实证机器学习（Empirical ML）论文。其他类型的论文需要不同的结构安排与证据标准。有关各类论文的详细指南，请参阅 [references/paper-types.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/paper-types.md)。

### 理论论文

**结构**：引言（Introduction）→ 预备知识（Preliminaries：定义、符号约定）→ 主要结果（Main Results：定理）→ 证明概要（Proof Sketches）→ 讨论（Discussion）→ 完整证明（Full Proofs，附录）

**与实证论文的主要区别：**

- 核心贡献是定理、界（Bound）或不可能结果——而非实验指标数字
- “方法（Methods）”章节由“预备知识（Preliminaries）”和“主要结果（Main Results）”取代
- 证明本身就是证据，而非实验（不过对理论结论进行实验验证也很受欢迎）
- 正文中给出证明概要、附录中提供完整证明是通行做法
- 实验部分为可选项，但如果能验证理论预测，将显著增强论文说服力

**证明撰写原则：**

- 严格形式化地陈述定理，明确列出所有前置假设
- 在正式证明前先给出直觉解释（例如：“关键洞察在于……”）
- 证明概要应在 0.5–1 页内传达核心思路
- 使用 `\begin{proof}...\end{proof}` 环境
- 对假设进行编号，并在定理中引用：“在假设 1–3 下，……”

### 综述 / 教程论文

**结构**：引言（Introduction）→ 分类体系 / 组织框架（Taxonomy / Organization）→ 详述与梳理（Detailed Coverage）→ 开放问题（Open Problems）→ 结论（Conclusion）

**主要区别：**

- 核心贡献在于体系化梳理、综合归纳与开放问题识别——而非提出新方法
- 在界定范围内必须足够全面（审稿人会检查是否遗漏重要文献）
- 需要清晰的分类体系（Taxonomy）或组织框架
- 论文价值来源于揭示单篇论文各自未能建立的工作间关联
- 推荐投稿期刊/专栏：TMLR（综述专栏）、JMLR、Foundations and Trends in ML、ACM Computing Surveys

### 基准测试（Benchmark）论文

**结构**：引言（Introduction）→ 任务定义（Task Definition）→ 数据集构建（Dataset Construction）→ 基线评估（Baseline Evaluation）→ 深入分析（Analysis）→ 预期用途与局限性（Intended Use & Limitations）

**主要区别：**

- 核心贡献在于基准测试本身——必须填补真实存在的评测空白
- 数据集文档是强制要求而非可选项（参见步骤 5.11 中的 Datasheets）
- 必须证明该基准具有足够挑战性（现有基线模型尚未在上面饱和）
- 必须证明该基准确实测量了你声称要测量的能力（结构效度 / Construct Validity）
- 推荐投稿会议/专栏：NeurIPS Datasets & Benchmarks 专栏、ACL（资源论文）、LREC-COLING

### 立场论文（Position Papers）

**结构**：引言（Introduction）→ 背景（Background）→ 核心论点（Thesis / Argument）→ 支撑证据（Supporting Evidence）→ 反驳论证（Counterarguments）→ 启示与影响（Implications）

**主要区别：**

- 核心贡献是一个观点或论断，而非实验结果
- 必须认真对待并回应反方观点
- 证据可以是实证数据、理论推导或逻辑分析
- 推荐投稿会议/专栏：ICML（立场论文专栏）、各类 Workshop、TMLR

---
## Hermes Agent 集成

此技能专为 Hermes 智能体设计，利用 Hermes 工具、任务委派、定时调度和记忆功能覆盖完整的研究生命周期。

### 相关技能

针对不同研究阶段，可将此技能与其他 Hermes 技能组合使用：

| 技能                            | 适用场景                                                                                             | 加载方式                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **arxiv**                       | 第 1 阶段（文献综述）：检索 arXiv、生成 BibTeX、通过 Semantic Scholar 查找相关论文                   | `skill_view("arxiv")`                       |
| **subagent-driven-development** | 第 5 阶段（撰写）：并行撰写各章节并进行两阶段评审（先规范一致性，再内容质量）                        | `skill_view("subagent-driven-development")` |
| **plan**                        | 第 0 阶段（准备）：在执行前创建结构化计划，写入 `.hermes/plans/`                                     | `skill_view("plan")`                        |
| **qmd**                         | 第 1 阶段（文献）：通过 BM25+向量混合检索搜索本地知识库（笔记、转录稿、文档）                        | 安装：`skill_manage("install", "qmd")`      |
| **diagramming**                 | 第 4-5 阶段：创建基于 Excalidraw 的插图和架构图                                                      | `skill_view("diagramming")`                 |
| **data-science**                | 第 4 阶段（分析）：使用 Jupyter 实时内核进行交互式分析与可视化                                       | `skill_view("data-science")`                |

**此技能已取代 `ml-paper-writing`**——它包含了 `ml-paper-writing` 的全部内容，并增加了完整的实验/分析流程与 autoreason 方法论。

### Hermes 工具参考

| 工具                                             | 在本流程中的用途                                                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **`terminal`**                                   | LaTeX 编译（`latexmk -pdf`）、Git 操作、启动实验（`nohup python run.py &`）、进程检查                                                                                                |
| **`process`**                                    | 后台实验管理：`process("start", ...)`、`process("poll", pid)`、`process("log", pid)`、`process("kill", pid)`                                                                         |
| **`execute_code`**                               | 运行 Python 进行引文核验、统计分析、数据汇总，可通过 RPC 调用工具                                                                                                                    |
| **`read_file`** / **`write_file`** / **`patch`** | 编辑论文、实验脚本和结果文件；对大型 .tex 文件进行局部修改时使用 `patch`                                                                                                             |
| **`web_search`**                                 | 文献检索：`web_search("transformer attention mechanism 2024")`                                                                                                                       |
| **`web_extract`**                                | 获取论文内容、核验引文：`web_extract("https://arxiv.org/abs/2303.17651")`                                                                                                            |
| **`delegate_task`**                              | **并行撰写章节**——为每个章节生成独立的子智能体，也可用于并发引文核验                                                                                                                 |
| **`todo`**                                       | 跨会话的主要状态跟踪器，每次阶段转换后均需更新                                                                                                                                       |
| **`memory`**                                     | 跨会话持久化关键决策：贡献定位、目标会议/期刊选择、审稿人反馈                                                                                                                        |
| **`cronjob`**                                    | 定时安排实验监控、截稿倒计时和自动 arXiv 检查                                                                                                                                        |
| **`clarify`**                                    | 当流程受阻时向用户提出针对性问题（目标会议/期刊选择、贡献定位）                                                                                                                      |
| **cron `deliver:`**                              | 即使实验完成或草稿就绪时用户不在聊天中，也能向其发送通知——将检查配置为带有消息 `deliver:` 目标的 cron 任务（智能体不再拥有 `send_message` 工具；对外消息投递由 cron/`hermes send` 处理） |

### 工具使用模式

**实验监控**（最常见）：

```
terminal("ps aux | grep <pattern>")
→ read_file("<logfile>", offset=<last 30 lines>)
→ search_files(pattern="*", target="files", path="results/")
→ execute_code("analyze results JSON, compute metrics")
→ terminal("git add -A && git commit -m '<descriptive message>' && git push")
→ (final response auto-delivers "Experiment complete: <summary>"; for unattended runs, schedule via cron with a deliver: target)
```

**并行章节撰写**（使用任务委派）：

```
delegate_task("Draft the Methods section based on these experiment scripts and configs.
  Include: pseudocode, all hyperparameters, architectural details sufficient for
  reproduction. Write in LaTeX using the neurips2025 template conventions.")

delegate_task("Draft the Related Work section. Use web_search and web_extract to
  find papers. Verify every citation via Semantic Scholar. Group by methodology.")

delegate_task("Draft the Experiments section. Read all result files in results/.
  State which claim each experiment supports. Include error bars and significance.")
```

每次委派都会启动一个没有共享上下文的**全新子智能体**——请在提示词中提供所有必要信息，随后收集输出并整合。

**引文核验**（使用 execute_code）：

```python
# In execute_code:
from semanticscholar import SemanticScholar
import requests

sch = SemanticScholar()
results = sch.search_paper("attention mechanism transformers", limit=5)
for paper in results:
    doi = paper.externalIds.get('DOI', 'N/A')
    if doi != 'N/A':
        bibtex = requests.get(f"https://doi.org/{doi}",
                              headers={"Accept": "application/x-bibtex"}).text
        print(bibtex)
```

### 使用 `memory` 和 `todo` 进行状态管理

**`memory` 工具**——持久化关键决策（有长度限制：MEMORY.md 约 2200 个字符）：

```
memory("add", "Paper: autoreason. Venue: NeurIPS 2025 (9 pages).
  Contribution: structured refinement works when generation-evaluation gap is wide.
  Key results: Haiku 42/42, Sonnet 3/5, S4.6 constrained 2/3.
  Status: Phase 5 — drafting Methods section.")
```

在做出重大决策或完成阶段转换后更新 memory，这些信息会在跨会话时持久保留。

**`todo` 工具**——跟踪细粒度进度：

```
todo("add", "Design constrained task experiments for Sonnet 4.6")
todo("add", "Run Haiku baseline comparison")
todo("add", "Draft Methods section")
todo("update", id=3, status="in_progress")
todo("update", id=1, status="completed")
```

**会话启动规程：**

```
1. todo("list")                           # Check current task list
2. memory("read")                         # Recall key decisions
3. terminal("git log --oneline -10")      # Check recent commits
4. terminal("ps aux | grep python")       # Check running experiments
5. search_files(pattern="*", target="files", path="results/", order="modified", limit=20)  # Check for new results
6. Report status to user, ask for direction
```

### 使用 `cronjob` 进行定时监控

使用 `cronjob` 工具安排定期实验检查：

```
cronjob("create", {
  "schedule": "*/30 * * * *",  # Every 30 minutes
  "prompt": "Check experiment status:
    1. ps aux | grep run_experiment
    2. read_file the last 30 lines of logs/experiment_haiku.log
    3. search_files target=files in results/haiku_baselines/
    4. If complete: read results, compute Borda scores,
       git add -A && git commit -m 'Add Haiku results' && git push
    5. Report: table of results, key finding, next step
    6. If nothing changed: respond with [SILENT]"
})
```

**[SILENT] 协议**：如果自上次检查以来没有任何变化，请准确回复 `[SILENT]`。这将抑制向用户发送通知。仅在出现真正值得关注的实质性变化时才汇报。

**截稿日期跟踪**：

```
cronjob("create", {
  "schedule": "0 9 * * *",  # Daily at 9am
  "prompt": "NeurIPS 2025 deadline: May 22. Today is {date}.
    Days remaining: {compute}.
    Check todo list — are we on track?
    If <7 days: warn user about remaining tasks."
})
```

### 沟通模式

**何时通知用户**（通过直接/最终回复，或在无人值守运行时通过 cron 的 `deliver:` 目标）：

- 实验批次完成（附结果表格）
- 出现意外发现或需要决策的故障
- 章节草稿已完成，可提交审阅
- 截稿日期临近但仍有未完成任务

**何时不要通知：**

- 实验仍在运行且无新结果 → `[SILENT]`
- 例行监控无任何变化 → `[SILENT]`
- 无需用户关注的中间步骤

**汇报格式**——始终包含结构化数据：

```
## Experiment: <name>
Status: Complete / Running / Failed

| Task | Method A | Method B | Method C |
|------|---------|---------|---------|
| Task 1 | 85.2 | 82.1 | **89.4** |

Key finding: <one sentence>
Next step: <what happens next>
```

### 需要人工输入的决策点

当流程确实受阻时，使用 `clarify` 提出针对性问题：

| 决策事项       | 何时询问                                         |
| -------------- | ------------------------------------------------ |
| 目标会议/期刊  | 开始撰写论文之前（影响页数限制与立意视角）       |
| 贡献定位       | 存在多种合理立意视角时                           |
| 实验优先级     | 待办清单中的实验数量超出时间预算时               |
| 投稿就绪度     | 最终投稿之前                                     |

**无需询问的事项**（应主动决策并做好标记）：

- 措辞选择、章节排序
- 重点突出哪些具体结果
- 引文完整性（先基于已找到的文献起草，标注缺口即可）

---

## 审稿人评审标准

了解审稿人关注的重点有助于合理分配精力：

| 评审维度               | 考察内容                                     |
| ---------------------- | -------------------------------------------- |
| **质量（Quality）**    | 技术严谨性、论据充分性、基线对比公平性       |
| **清晰度（Clarity）**  | 行文清晰、领域专家可复现、符号体系一致       |
| **重要性（Significance）** | 对学术社区的影响力、是否增进领域认知     |
| **原创性（Originality）**  | 提出新的洞见（不一定需要全新方法）       |

**评分标准（NeurIPS 6 分制）：**

- 6：强烈接收（Strong Accept）——具有突破性，无懈可击
- 5：接收（Accept）——技术扎实，影响力高
- 4：边缘接收（Borderline Accept）——内容扎实，但评估略显不足
- 3：边缘拒稿（Borderline Reject）——缺点多于优点
- 2：拒稿（Reject）——存在技术缺陷
- 1：强烈拒稿（Strong Reject）——已知结果或存在学术伦理问题

有关详细指南、常见质疑及审稿回复（Rebuttal）策略，请参阅 [references/reviewer-guidelines.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/reviewer-guidelines.md)。

---
## 常见问题与解决方案

| 问题 | 解决方案 |
| --- | --- |
| 摘要过于宽泛 | 如果第一句话可以套用在任何机器学习论文开头，请将其删除，直接从你的具体贡献写起。 |
| 引言超过 1.5 页 | 将背景内容拆分到“相关工作”（Related Work）中，并在靠前位置列出贡献要点。 |
| 实验缺乏明确主张 | 在每项实验前添加类似“This experiment tests whether [specific claim]...”的表述，以明确该实验要验证的具体主张。 |
| 审稿人认为论文难以读懂 | 添加行文路标（signposting）、保持术语一致，并确保图表题注能够独立自明。 |
| 缺少统计显著性说明 | 补充误差棒、运行次数、统计检验方法和置信区间。 |
| 实验范围蔓延 | 每项实验都必须对应一个具体主张；无法对应任何主张的实验应予以删减。 |
| 论文被拒，需要重新投稿 | 参见第 7 阶段中的“会议重投”（Conference Resubmission）。针对审稿人关切进行修改，但不要在文中提及审稿意见。 |
| 缺少更广泛影响声明 | 参见步骤 5.10。大多数会议/期刊都要求提供该声明。“没有负面影响”几乎从来都不具说服力。 |
| 人工评估被批评不够充分 | 参见步骤 2.5 及 [references/human-evaluation.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/human-evaluation.md)。报告一致性指标、标注员详情和报酬情况。 |
| 审稿人质疑可复现性 | 公开代码（步骤 7.9），完整记录所有超参数，并附上随机种子和算力配置细节。 |
| 理论论文缺乏直观理解 | 在正式证明之前，先给出带有通俗文字解释的证明思路概要。参见 [references/paper-types.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/paper-types.md)。 |
| 结果为负面或无显著效果 | 参见第 4.3 阶段关于处理负面结果的内容。可考虑投稿 workshop、TMLR，或将论文重新定位为分析性研究。 |

---

## 参考文档

| 文档 | 内容 |
| --- | --- |
| [references/writing-guide.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/writing-guide.md) | Gopen & Swan 七大原则、Perez 实用微技巧、Lipton 选词建议、Steinhardt 精确表达、图表设计 |
| [references/citation-workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/citation-workflow.md) | 引用 API、Python 代码、CitationManager 类、BibTeX 管理 |
| [references/checklists.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/checklists.md) | NeurIPS 16 项清单、ICML、ICLR、ACL 要求、通用投稿前检查清单 |
| [references/reviewer-guidelines.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/reviewer-guidelines.md) | 评审标准、评分维度、常见关切、rebuttal 模板 |
| [references/sources.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/sources.md) | 所有写作指南、会议规范与 API 的完整参考文献列表 |
| [references/experiment-patterns.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/experiment-patterns.md) | 实验设计模式、评估协议、监控与错误恢复 |
| [references/autoreason-methodology.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/autoreason-methodology.md) | Autoreason 循环、策略选择、模型指南、提示词、范围约束、Borda 评分 |
| [references/human-evaluation.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/human-evaluation.md) | 人工评估设计、标注指南、一致性指标、众包质控、IRB 指导 |
| [references/paper-types.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/references/paper-types.md) | 理论论文（证明撰写、定理结构）、综述论文、基准测试论文、立场论文 |

### LaTeX 模板

`templates/` 目录包含以下会议模板：**NeurIPS 2025**、**ICML 2026**、**ICLR 2026**、**ACL**、**AAAI 2026**、**COLM 2025**。

编译说明请参见 [templates/README.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/research/research-paper-writing/templates/README.md)。

### 主要外部参考资料

**写作理念：**

- [Neel Nanda: How to Write ML Papers](https://www.alignmentforum.org/posts/eJGptPbbFPZGLpjsp/highly-opinionated-advice-on-how-to-write-ml-papers)
- [Sebastian Farquhar: How to Write ML Papers](https://sebastianfarquhar.com/on-research/2024/11/04/how_to_write_ml_papers/)
- [Gopen & Swan: Science of Scientific Writing](https://cseweb.ucsd.edu/~swanson/papers/science-of-writing.pdf)
- [Lipton: Heuristics for Scientific Writing](https://www.approximatelycorrect.com/2018/01/29/heuristics-technical-scientific-writing-machine-learning-perspective/)
- [Perez: Easy Paper Writing Tips](https://ethanperez.net/easy-paper-writing-tips/)

**API：** [Semantic Scholar](https://api.semanticscholar.org/api-docs/) | [CrossRef](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | [arXiv](https://info.arxiv.org/help/api/basics.html)

**会议与期刊：** [NeurIPS](https://neurips.cc/Conferences/2025/PaperInformation/StyleFiles) | [ICML](https://icml.cc/Conferences/2025/AuthorInstructions) | [ICLR](https://iclr.cc/Conferences/2026/AuthorGuide) | [ACL](https://github.com/acl-org/acl-style-files)
