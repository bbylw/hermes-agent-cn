---
sidebar_position: 15
title: "Google Vertex AI"
description: "在 Google Cloud Vertex AI 上使用 Gemini — OAuth2 服务账号或 ADC、GCP 计费与配额、无静态 API 密钥"
---

# Google Vertex AI

Hermes Agent 通过 Vertex 的 OpenAI 兼容端点支持 **Google Cloud Vertex AI 上的 Gemini 模型**。与 [Hermes Agent with Gemini](./google-gemini.md)（通过 Google AI Ultra 计划或 Gemini API 密钥连接 `generativelanguage.googleapis.com`）不同，Vertex 提供**企业级速率限制与 GCP 计费/积分**，当你希望 Gemini 用量计入你的 Google Cloud 账户时，它是正确选择。

:::info[Vertex 使用 OAuth2 认证，而非 API 密钥]
Vertex 的标准端点**没有静态 API 密钥**。每个请求都需要一个从服务账号 JSON 或 Application Default Credentials (ADC) 铸造的短命 **OAuth2 访问令牌**（约 1 小时 TTL）。Hermes 为你铸造并**自动刷新**这些令牌——你从不手动粘贴令牌。这就是为什么把临时令牌粘贴进自定义提供商的 `api_key` 字段不行：它会在会话中途过期。
:::

## 前置条件

- **一个 Google Cloud 项目**，已启用 **Vertex AI API** 且计费已激活。
- **凭证**，二选一：
  - 具有 `roles/aiplatform.user` 角色的 **服务账号 JSON** 密钥文件，或
  - 通过 `gcloud auth application-default login` 的 **Application Default Credentials**（或运行在 GCP VM 上的元数据服务器）。
- **`google-auth`** —— 首次选择 Vertex 时自动安装（惰性安装）。失败时运行 `hermes setup` 修复托管安装。

## 快速开始

```bash
# 选项 A —— 服务账号 JSON（推荐用于服务器 / 网关）
echo "VERTEX_CREDENTIALS_PATH=/path/to/service-account.json" >> ~/.hermes/.env

# 选项 B —— Application Default Credentials（适用于本地开发）
gcloud auth application-default login

# 选择 Vertex 作为提供商
hermes model
# → 选择 "More providers..." → "Google Vertex AI"
# → 输入 GCP 项目 ID（或留空以使用凭证中的项目）
# → 选择区域（默认：global）
# → 选择 Gemini 模型

# 开始聊天
hermes chat
```

## 配置

Vertex 按敏感性拆分设置：

- **凭证路径** 是秘密的指针，位于 `~/.hermes/.env`。
- **项目 ID 与区域** 是非秘密的路由设置，位于 `~/.hermes/config.yaml`。

`~/.hermes/.env`：

```bash
# 二选一（按此顺序检查）；两个都省略则使用 ADC：
VERTEX_CREDENTIALS_PATH=/path/to/service-account.json
GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
```

`~/.hermes/config.yaml`：

```yaml
model:
  default: google/gemini-3-flash-preview
  provider: vertex

vertex:
  project_id: my-gcp-project # 留空 → 使用凭证中嵌入的项目
  region: global # Gemini 3.x 预览需要 "global"
```

:::tip[环境变量优先于 config.yaml]
`VERTEX_PROJECT_ID` 与 `VERTEX_REGION` 覆盖 `config.yaml` 中的 `vertex.project_id` / `vertex.region`。用于按 shell 覆盖；把持久设置留在 `config.yaml`。
:::

### 认证如何工作

1. Hermes 按此顺序解析凭证：`VERTEX_CREDENTIALS_PATH` → `GOOGLE_APPLICATION_CREDENTIALS` → ADC。
2. 它铸造 OAuth2 访问令牌（`cloud-platform` 作用域）并缓存，令牌在过期前 5 分钟内刷新。
3. 令牌交给指向 Vertex 端点的标准 OpenAI 客户端：
   ```text
   https://aiplatform.googleapis.com/v1beta1/projects/{project}/locations/{region}/endpoints/openapi
   ```
   区域位置使用 `{region}-aiplatform.googleapis.com` 主机。
4. 若会话运行时间超过令牌生命周期且请求返回 `401`，Hermes 重新铸造令牌并自动重试。在长时间运行的网关上，若 ADC 的刷新令牌本身已过期，Hermes 会在配置了服务账号 JSON 时回退到它。

## 可用模型

Vertex 要求模型 ID 带 `google/` 厂商前缀。`hermes model` 选择器提供：

| 模型                          | ID                                     |
| ----------------------------- | -------------------------------------- |
| Gemini 3.8 Flash              | `google/gemini-3.8-flash`              |
| Gemini 4 Neon                 | `google/gemini-4-neon`                 |
| Gemini 4 Hydrogen             | `google/gemini-4-hydrogen`             |
| Gemini 4 Carbon               | `google/gemini-4-carbon`               |
| Gemini 4 Argon                | `google/gemini-4-argon`                |
| Gemini 3.7 Flash              | `google/gemini-3.7-flash`              |
| Gemini 3.1 Pro Preview        | `google/gemini-3.1-pro-preview`        |
| Gemini 3 Pro Preview          | `google/gemini-3-pro-preview`          |
| Gemini 3 Flash Preview        | `google/gemini-3-flash-preview`        |
| Gemini 3.5 Flash-Lite         | `google/gemini-3.5-flash-lite`         |
| Gemini 3.1 Flash Lite Preview | `google/gemini-3.1-flash-lite-preview` |

:::warning[Gemini 2.5 弃用（12 月 1 日）]
Google 在 **12 月 1 日** 弃用 `gemini-2.5-pro` 与 `gemini-2.5-flash`。把现有 Vertex 配置从 `google/gemini-2.5-pro` 迁移到 `google/gemini-3.8-flash`，从 `google/gemini-2.5-flash` 迁移到 `google/gemini-3.5-flash-lite`。
:::

:::note[Gemini 3.x 的 `global` 区域]
Gemini 3.x 预览模型与 Gemini 4 模型通过 `global` 端点提供。区域端点（`us-central1` 等）可能对它们返回 404。除非有特定理由固定区域，否则保持 `region: global`。
:::

## 会话中切换模型

```text
/model google/gemini-3-pro-preview
/model google/gemini-3-flash-preview
```

`/model` 在已配置的提供商与模型之间切换；它不收集新凭证。先用 `hermes model` 配置 Vertex。

## 推理 / Thinking

Vertex 通过 OpenAI 兼容表面暴露 Gemini 的 thinking 预算。Hermes 自动把推理努力设置映射到 `extra_body.google.thinking_config`，因此 `reasoning_effort` 的行为与其他 Gemini 表面一致。在 Gemini 4 Hydrogen 与 Neon 上，`xhigh`、`max` 与 `ultra` 努力发送 `xhigh` thinking level；Gemini 4 Argon 与 Carbon 只到 `high`。此表面不支持长解码（输出超过 64K）。

## 诊断

```bash
hermes doctor
```

doctor 报告 Vertex 凭证是否可解析（服务账号路径或 ADC）以及提供商是否已配置。

## 故障排查

### "Vertex AI credentials could not be resolved"

Hermes 既没找到服务账号 JSON 也没找到可用的 ADC。在 `~/.hermes/.env` 中设置 `VERTEX_CREDENTIALS_PATH`，或运行 `gcloud auth application-default login`。若项目未嵌入凭证，设置 `config.yaml` 中的 `vertex.project_id`。

### `google-auth` 未安装

Hermes 在首次选择 Vertex 提供商时惰性安装它。若失败，运行 `hermes setup` 修复托管安装。

### Gemini 3.x 模型 404

你可能在区域端点上。在 `config.yaml` 的 `vertex:` 部分设置 `region: global`（或取消 `VERTEX_REGION`）。

### 403 / permission denied

服务账号（或你的 ADC 身份）需要项目上的 `roles/aiplatform.user` 角色，且该项目必须启用 Vertex AI API。

## 相关

- [Hermes Agent with Gemini](./google-gemini.md) —— 无 GCP 的 Google AI Ultra 计划或 Gemini API 密钥
- [AWS Bedrock](./aws-bedrock.md) —— 另一个原生云提供商集成
- [AI Providers](../integrations/providers.md)
- [Configuration](../user-guide/configuration.mdx)
