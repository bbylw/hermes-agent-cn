---
title: "Cloudflare Temporary Deploy — 通过 wrangler --temporary 部署 Worker，无需账号"
sidebar_label: "Cloudflare Temporary Deploy"
description: "Deploy a Worker live, no account, via wrangler --temporary"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Cloudflare Temporary Deploy

通过 `wrangler deploy --temporary` 部署 Worker，无需账号。

## 技能元数据

|        |                                                                                                      |
| ------ | ---------------------------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/web-development/cloudflare-temporary-deploy` 安装       |
| 路径   | `optional-skills/web-development/cloudflare-temporary-deploy`                                        |
| 版本   | `1.0.0`                                                                                              |
| 作者   | Hermes Agent                                                                                         |
| 许可证 | MIT                                                                                                  |
| 平台   | linux, macos, windows                                                                                |
| 标签   | `cloudflare`、`workers`、`wrangler`、`deploy`、`temporary`、`agent`、`serverless`、`web-development` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Cloudflare Temporary Deploy 技能

用 `wrangler deploy --temporary` 把 Cloudflare Worker 部署到实时 `workers.dev` URL，零账号设置。Cloudflare 预置 throwaway 账号、部署，并打印 60 分钟有效的 claim URL；未认领的账号自动删除。这给智能体一个紧密的 write → deploy → verify 循环，无需 OAuth、注册或令牌复制粘贴。

本技能**不**涵盖生产部署（生产用 `wrangler login` + 永久账号），也不涵盖临时账号限制之外的其他 Cloudflare 产品。

## 何时使用

用户希望：

- **把智能体编写的代码发布到实时 URL**，无需先创建 Cloudflare 账号——"部署这个并给我链接"
- **在后台/自主会话中迭代**，浏览器 OAuth 步骤会卡住
- **快速原型或评估 Workers**，用 throwaway、可认领的目标
- **构建自验证的部署循环**——部署、`curl` 实时 URL、确认输出与代码一致、重新部署

## 何时不使用

- **生产或 CI/CD** → 用永久账号（`wrangler login` 或 `CLOUDFLARE_API_TOKEN`）。若存在凭证，`--temporary` 会报错。
- **Wrangler 已认证** → `--temporary` 设计上会返回错误。只有用户明确想要 throwaway 部署时才运行 `wrangler logout`。
- **长期托管** → 临时部署 60 分钟后删除，除非认领。

## 前置条件

- **Wrangler 4.102.0 或更新。** 这是引入 `--temporary` 的版本。更早版本没有它。用 `npx wrangler@latest --version` 验证。
- **Node 18+ / npm**（或 `npx`、`yarn`、`pnpm`）。无需全局安装——`npx wrangler@latest` 可用。
- **不存在 Cloudflare 凭证。** `--temporary` 只在 Wrangler 未认证时工作：无 OAuth 登录、无 `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_API_KEY` 环境变量、无 `~/.wrangler` / `~/.config/.wrangler` 缓存的 OAuth。按原样使用 `terminal` 工具的环境；不要设置这些变量。
- 能访问 `cloudflare.com` 与 `workers.dev` 的网络出口。
- 使用 `--temporary` 即接受 Cloudflare 的服务条款与隐私政策。

## 如何运行

每一步都用 `terminal` 工具。始终固定版本（`wrangler@latest` 或 `wrangler@4.102.0` 或更新），以免不小心运行缺少该标志的旧全局 wrangler。

1. **搭建最小 Worker**（项目已存在则跳过）。Worker 需要 `wrangler.toml`（或 `wrangler.jsonc`）与入口脚本。最小 TypeScript 示例——用 `write_file` 写入：

   `wrangler.jsonc`：

   ```jsonc
   {
     "name": "hello-agent",
     "main": "src/index.ts",
     "compatibility_date": "2025-01-01",
   }
   ```

   `src/index.ts`：

   ```typescript
   export default {
     async fetch(): Promise<Response> {
       return new Response("hello cloudflare");
     },
   };
   ```

2. **用 `--temporary` 部署**，在项目目录：

   ```
   npx wrangler@latest deploy --temporary
   ```

   工作量证明检查会加入短暂的自动延迟。成功时 Wrangler 打印 `Account: <name> (created)`（或 `(reused)`）行、`Claim URL` 与实时 `https://<worker>.<account>.workers.dev` URL。

3. **从该输出解析 URL**。用辅助工具可靠提取，而不是肉眼：

   ```
   npx wrangler@latest deploy --temporary 2>&1 | python scripts/parse_deploy_output.py
   ```

   （把 `scripts/parse_deploy_output.py` 解析为此技能的绝对路径。）它打印 JSON：`{"live_url", "claim_url", "account", "account_state", "expires_minutes", "deployed"}`。

4. **验证部署确实实时**——不要只信部署日志。`curl` 实时 URL 并确认 body 与代码返回的一致：

   ```
   curl -sS <live_url>
   ```

5. **迭代。** 编辑代码，用相同命令重新部署 `npx wrangler@latest deploy --temporary`。60 分钟窗口内 Wrangler 复用缓存的临时账号（`Account: <name> (reused)`），因此 URL 保持稳定。再次 `curl` 确认变更。

6. **把 claim URL 交给用户。** 告诉他们：60 分钟内打开以保留部署与资源；不认领则全部自动删除。把 claim URL 当作秘密——它授予账号所有权。

## 快速参考

| 步骤                      | 命令                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------- |
| 检查版本（需要 4.102.0+） | `npx wrangler@latest --version`                                                        |
| 部署（无账号）            | `npx wrangler@latest deploy --temporary`                                               |
| 部署 + 解析 URL           | `npx wrangler@latest deploy --temporary 2>&1 \| python scripts/parse_deploy_output.py` |
| 验证实时                  | `curl -sS <live_url>`                                                                  |
| 清除缓存的临时账号        | `npx wrangler@latest logout`                                                           |

### 临时账号产品限制

| 产品            | 临时账号上的限制                      |
| --------------- | ------------------------------------- |
| Workers         | 部署到 `workers.dev`                  |
| Static Assets   | 最多 1000 文件，每个 5 MiB            |
| KV              | 允许                                  |
| D1              | 1 个数据库，每库 100 MB / 总计 100 MB |
| Durable Objects | 允许                                  |
| Hyperdrive      | 2 个配置，10 个连接                   |
| Queues          | 最多 10 个                            |
| SSL/TLS 证书    | 允许                                  |

## 陷阱

- **`--temporary` 不在 `wrangler deploy --help` 中，也不是全局标志。** 它被有意隐藏并动态暴露：当未认证的 `wrangler deploy` 失败时，Wrangler 打印"rerun with `--temporary`"。不要仅因 `--help` 省略就断定标志缺失——先检查版本。
- **旧全局 wrangler。** 过时的全局安装 `wrangler`（`< 4.102.0`）静默缺少该标志。始终调用 `npx wrangler@latest`（或固定 `>=4.102.0`）以控制版本。
- **认证存在 → 硬错误。** 若曾运行 `wrangler login`，或设置了 `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_API_KEY`，`--temporary` 会报错。为此 shell 取消该变量或 `wrangler logout`。绝不要在未告知用户的情况下移除用户的真实凭证。
- **速率限制。** 创建临时账号过快会失败。在 60 分钟窗口内复用缓存账号（仅重新部署）而不是强制新建；若被限速，等待或使用永久账号。
- **60 分钟硬过期，不可延长。** 若部署必须存活超过一小时，用户必须认领。清楚地表面这一点。
- **重新部署后 `curl` 可能短暂返回旧 body。** `workers.dev` 有短暂的边缘缓存；`(reused)` 行加上新的 `Current Version ID` 确认部署成功，即使 `curl` 几秒内显示旧内容。重新 curl，或添加 cache-busting 查询字符串，再断定重新部署失败。
- **不要把 claim URL 记录到共享转录中"仅作链接"。** 它等同于凭证。

## 验证

- `npx wrangler@latest --version` 返回 `>= 4.102.0`。
- `npx wrangler@latest deploy --temporary` 打印 `workers.dev` 实时 URL 与 `claim-preview?claimToken=` claim URL。
- `curl -sS <live_url>` 返回 Worker 代码产生的确切 body。
- 第二次部署报告 `Account: <name> (reused)` 且实时 URL 不变。
- 解析器脚本自测通过：`python scripts/parse_deploy_output.py --selftest`。
