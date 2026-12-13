---
title: "Mixture of Agents (MoA)"
description: "Use multiple AI models together for higher quality responses"
---

# Mixture of Agents (MoA)

Hermes Agent 包含 Mixture of Agents (MoA) —— 一项使用多个 AI models 共同产生更高质量 responses 的 feature。MoA 不依赖单个 model，而是并行运行多个 "reference" models，然后使用更 capable 的 "aggregator" model 将它们的 outputs 合成为单个、更好的 answer。

这基于 research：组合多个 LLMs 的 outputs 可以在 AlpacaEval 2.0 和 MT-Bench 等 benchmarks 上超越 GPT-4。

## How It Works

过程有两层：

1. **Reference models** — 多个 models 并行生成对 prompt 的 responses。每个 model 可能 capture 不同的 aspects、nuances 或 approaches。
2. **Aggregator model** — 更 capable 的 model 接收所有 reference responses 加 original prompt，然后将它们 synthesize 为最终、refined answer。

```
Your prompt
    │
    ├──► Reference Model 1 ──► Response 1 ──┐
    ├──► Reference Model 2 ──► Response 2 ──┤
    ├──► Reference Model 3 ──► Response 3 ──┤
    └──► Reference Model 4 ──► Response 4 ──┤
                                            │
                                            ▼
                                    Aggregator Model
                                            │
                                            ▼
                                    Final Response
```

## When to Use MoA

MoA 最有用 when:

- **Quality matters more than speed** — 你想要 best possible answer
- **Complex reasoning** — 需要 multiple perspectives 的 tasks
- **Creative work** — 结合 different stylistic approaches
- **Analysis** — 不同 models 可能 catch different things

MoA 用处较小 when:

- **Speed is critical** — 它比 single-model responses 花更长时间
- **Simple queries** — trivial questions 的 overhead 不值得
- **Cost-sensitive** — 多个 model calls cost more

## Configuration

在 `~/.hermes/config.yaml` 中配置 MoA：

```yaml
mixture_of_agents:
  enabled: true

  # Models used as references (run in parallel)
  reference_models:
    - "openai/gpt-4o-mini"
    - "anthropic/claude-3-5-sonnet"
    - "google/gemini-2.0-flash"

  # Model used to aggregate/synthesize responses
  aggregator_model: "anthropic/claude-3-opus"

  # Optional settings
  timeout: 120 # seconds
  max_retries: 2
```

### Configuration Options

| Option             | Default | Description                         |
| ------------------ | ------- | ----------------------------------- |
| `enabled`          | `false` | Enable/disable MoA                  |
| `reference_models` | `[]`    | List of models to use as references |
| `aggregator_model` | `""`    | Model for final synthesis           |
| `timeout`          | `120`   | Maximum time to wait for all models |
| `max_retries`      | `2`     | Retries for failed model calls      |

## Using MoA

### CLI Commands

```bash
# Enable MoA for current session
/moa on

# Disable MoA
/moa off

# Check status
/moa status

# Run a single query with MoA
/moa "What are the key differences between REST and GraphQL?"
```

### Programmatic Usage

```python
from hermes_agent import MixtureOfAgents

moa = MixtureOfAgents()
result = await moa.run("Explain quantum computing")
print(result.final_response)
print(result.reference_responses)  # Individual model responses
```

## Model Selection Tips

For best results:

- **Reference models**: Use diverse models with different strengths
- **Aggregator model**: Use most capable model available
- **Avoid**: Using same model family for all references

Example good configuration:

```yaml
reference_models:
  - "openai/gpt-4o-mini" # Fast, good general knowledge
  - "anthropic/claude-3-haiku" # Good reasoning
  - "google/gemini-flash" # Different training data
aggregator_model: "anthropic/claude-3-5-sonnet" # Strong synthesis
```

## Performance Considerations

- **Latency**: Total time ≈ max(reference times) + aggregator time
- **Cost**: Sum of all model costs
- **Rate limits**: Multiple parallel calls may hit rate limits

### Optimization Tips

1. **Limit references**: 3-4 models is usually optimal
2. **Use faster models** for references, capable model for aggregation
3. **Set appropriate timeout**: Balance between completeness and responsiveness
4. **Cache results**: Hermes can cache MoA results for identical prompts

## Troubleshooting

### "MoA timeout"

- Increase `timeout` setting
- Use faster reference models
- Reduce number of reference models

### "Rate limit exceeded"

- Stagger model calls
- Use different providers
- Reduce concurrency

### "Poor quality results"

- Ensure aggregator model is capable enough
- Use more diverse reference models
- Check that reference models are actually different

## Integration with Other Features

MoA works alongside:

- **Smart Model Routing**: MoA can be enabled only for complex tasks
- **Context Compression**: Compressed context passed to all models
- **Tool Use**: MoA responses can include tool calls

## See Also

- [Smart Model Routing](smart-model-routing.md)
- [Configuration](../configuration.md)
- [CLI Commands](../cli-commands.md)
