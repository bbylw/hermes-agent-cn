---
title: "Actual Setup — 在 Hermes 中设置 Actual Computer (actual.inc) 推理"
sidebar_label: "Actual Setup"
description: "Set up Actual Computer (actual.inc) inference in Hermes"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Actual Setup

在 Hermes 中设置 Actual Computer (actual.inc) 推理。

## 技能元数据

|        |                                                                                 |
| ------ | ------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/devops/actual-setup` 安装          |
| 路径   | `optional-skills/devops/actual-setup`                                           |
| 版本   | `2.0.0`                                                                         |
| 作者   | shl0ms + Hermes Agent                                                           |
| 许可证 | MIT                                                                             |
| 平台   | linux, macos, windows                                                           |
| 标签   | `actual`、`actual-inc`、`provider`、`local-inference`、`relay`、`gguf`、`setup` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Actual Computer Setup Skill

设置 [actual.inc](https://actual.inc)（Actual Computer）为 Hermes inference provider。Actual 把用户的自有硬件变成 private inference cluster，并以 OpenAI-compatible API 两种方式暴露：hosted end-to-end-encrypted relay 于 `https://api.actual.inc`（用 `ac_` key 认证），以及 local on-device daemon 于 `http://127.0.0.1:8080`（loopback 无 auth）。此技能不为用户安装 Actual daemon——device authorization 需要 human in a browser。

## 何时使用

- 用户想添加 actual.inc 为 inference provider（cloud relay 或 local）。
- 用户有 `ac_` key 想通过 Actual cluster 路由 Hermes。
- 用户想通过 Actual daemon 完全 local、on-device inference。
- Troubleshooting：Actual requests 失败并带 cryptic 400s 或 empty streams。

## 前置条件

- Hermes 有 **first-class `actual` provider support**（provider id `actual`，aliases `actual-computer`、`actualcomputer`、`aci`）。不要在 current Hermes 上把 Actual 配置为 `custom_providers` / `providers.actual.*` entry——built-in provider 拥有 name 并处理 base-url normalization、Responses transport 与 local no-auth 自动。
- Relay mode：Actual account 与从 https://actual.inc/user/keys 获取的 `ac_` inference key。
- Local mode：用户已安装 daemon（`curl -fsSL "https://actual.inc/install" | bash`）并完成 device authorization，运行 `actual` 一次并打开 printed `https://actual.inc/device?code=...` URL 在 browser。把该 URL relay 给用户并 WAIT——永远不要 invent email 或代为 authorize。Codes 5 分钟过期；重新运行 `actual` 获取 fresh one。

## 如何运行

### Relay / API mode

1. 把 key 放进 `.env`（secrets only——永远不要 config.yaml）：append `ACTUAL_API_KEY=ac_...` 到 `~/.hermes/.env`。
2. 用 `terminal` 验证 key 并 discover models：
   ```bash
   curl -s https://api.actual.inc/v1/models -H "Authorization: Bearer $ACTUAL_API_KEY"
   ```
3. 选择 provider + model：
   ```bash
   hermes config set model.provider actual
   hermes config set model.default "MODEL_ID_FROM_DISCOVERY"
   ```
4. 端到端验证：
   ```bash
   hermes chat -Q -q "Reply with exactly: ACTUAL_OK" --provider actual -m MODEL_ID
   ```

### Local mode

1. Human 已安装 + authorized daemon（见 Prerequisites）。
2. 下载并 load model（authorized 后 scriptable）：
   ```bash
   actual models search "qwen2.5 0.5b instruct gguf" --limit 8 --no-prompt
   # 下载需要 explicit quantization（否则 409 ambiguous_model_download）：
   actual models download "Qwen/Qwen2.5-0.5B-Instruct-GGUF/Q4_K_M"
   actual models list        # 注意 INSTALLED name（不同于 download id）
   actual models load "qwen2.5-0.5b-instruct-q4_k_m"   # 按 installed name load
   ```
3. 指向 daemon。`ACTUAL_BASE_URL` with loopback host 自动把 built-in provider flip 进 local no-auth mode——不需要 key：append `ACTUAL_BASE_URL=http://127.0.0.1:8080` 到 `~/.hermes/.env`，然后：
   ```bash
   hermes config set model.provider actual
   hermes config set model.default "INSTALLED_MODEL_NAME"
   ```
4. 验证（reduced toolset——见 context-window pitfall below）：
   ```bash
   hermes chat -Q -q "Reply with exactly: LOCAL_OK" --provider actual -m INSTALLED_NAME -t file,web
   ```

## Quick Reference

| Thing                 | Value                                                                     |
| --------------------- | ------------------------------------------------------------------------- |
| Hosted relay          | `https://api.actual.inc/v1`（bare host 自动 normalized）                  |
| Local daemon          | `http://127.0.0.1:8080/v1`（loopback 无 auth）                            |
| Key env var           | `ACTUAL_API_KEY`（`ac_...`）                                              |
| Base URL env var      | `ACTUAL_BASE_URL`（loopback host ⇒ local no-auth mode）                   |
| Provider id / aliases | `actual` / `actual-computer`、`actualcomputer`、`aci`                     |
| Transport             | Responses API（`codex_responses`）—— built-in，不要 override              |
| Cluster pinning       | `X-Cluster-ID` header via `providers.actual.extra_headers` in config.yaml |
| Model size guide      | 0.5B Q4_K_M ~470MB（toy）、7-8B Q4_K_M ~4.5GB（daily driver）、32B ~20GB  |

## Pitfalls

1. **reasoning_effort trap（自 first-class provider 起由 Hermes 处理）。** Actual 的 SGLang/vLLM backends 仅接受 `none/low/medium/high/max`；`xhigh`/`ultra` 曾失败并带 cryptic `Expecting value: line 1 column 1 (char 0)`（wrapped HTTP 400）。built-in provider 在 wire 上 clamp `xhigh→high` 与 `ultra→max`。如果 request 仍这样 400 on old Hermes，设 per-model cap：config.yaml 中 `agent.reasoning_overrides.<model>: high`。
2. **小 local models 的 Context-window overflow。** Hermes 默认 toolset 是 ~26k tokens schemas 加 ~9k-token system prompt。用 32k context load 的 model 在 first turn 前 overflow，llama.cpp-family servers 发出 bare `data: [DONE]`——Hermes 报 `Provider returned an empty stream with no finish_reason`。这 **不是** SSE bug。修复：限制 tools（`-t file,web`）、用更大 `n_ctx` load model、或为 full toolset 选 >=64k-context model。Upstream tracking：#51448（不要 file new issues；在那里 add evidence）。相关但 distinct：#65631（HTTP-200 SSE carrying a 400）、#56516（reasoning-only streams）。
3. **Download ids vs installed names。** `actual models download` 接受 `repo/QUANT` 且无 explicit quantization 时 409；`actual models load` 接受 `actual models list` 的 INSTALLED name。
4. **Reasoning models 返回 empty content。** GLM/Qwen reasoning variants 在 separate `reasoning` field emit thinking，可把小 `max_tokens` 全部 burn 在 reasoning 上。假设 failure 前给 generous max_tokens。
5. **不要创建名为 `actual` 的 custom provider。** older setup guides（pre first-class support）写 `providers.actual.*` config blocks。在 current Hermes 上 built-in provider 赢 name；stale custom blocks 被 ignored 或 conflict。移除它们并用 env vars + model.provider flow above。

## Verification

```bash
# Relay:
hermes chat -Q -q "Reply with exactly: ACTUAL_OK" --provider actual -m MODEL
# Local (small model — reduced toolset):
hermes chat -Q -q "Reply with exactly: LOCAL_OK" --provider actual -m MODEL -t file,web
# Provider status (local no-auth shows key_source=local-offline):
hermes status
```

其他 OpenAI-compatible clients（如 OpenCode），见 `references/opencode.md`。
