---
title: "Reddit 阅读 — 读取 Reddit：子版块、搜索、帖子与用户动态"
sidebar_label: "Reddit 阅读"
description: "读取 Reddit 内容：子版块、搜索、帖子与用户动态"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Reddit 阅读

读取 Reddit：子版块、搜索、帖子与用户动态，无需浏览器。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/social-media/reddit-reading` 安装                                                                                                                                                                                                    |
| 路径     | `optional-skills/social-media/reddit-reading`                                                                                                                                                                                                                                     |
| 版本     | `1.0.0`                                                                                                                                                                                                                                                                           |
| 作者     | Teknium (teknium1), Hermes Agent                                                                                                                                                                                                                                                  |
| 许可证   | MIT                                                                                                                                                                                                                                                                               |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                                             |
| 标签     | `Reddit`、`Social Media`、`Research`、`Discussions`、`Community`                                                                                                                                                                                                                  |
| 相关技能 | [`rss-feeds`](../../optional/research/research-rss-feeds.md)、[`grounded-citations`](../../bundled/research/research-grounded-citations.md)、[`blocked-page-recovery`](../../bundled/web/web-blocked-page-recovery.md)、[`xurl`](../../bundled/social-media/social-media-xurl.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Reddit 阅读技能

在常规访问路径失效的服务器或无头（headless）机器上读取 Reddit 内容——包括子版块列表、全站或子版块搜索、含评论的完整帖子以及用户动态。本技能不会发帖、投票或以用户身份登录。思路借鉴自 [Agent Reach](https://github.com/Panniantong/Agent-Reach) 的按平台后端路由方案。

## 适用场景

- “r/LocalLLaMA 上大家对 X 怎么看？”、“查找关于 Y 的 Reddit 帖子”、“总结这个 Reddit 帖子”、“u/someone 最近发了什么内容？”
- 用户分享的任何 `reddit.com` URL。从服务器 IP 访问时，`web_extract`、`browser_exec` 以及 `.json` 端点均会失败（返回 403 或触发“Prove your humanity”人机验证拦截）；本技能提供了可行的访问路径。
- 不适用于发帖、投票、发私信或任何需要用户登录的操作。

## 前置条件

**无硬性要求。** 无需 Reddit 账号、登录态、Cookie 或 API 密钥。默认后端使用 Reddit 的公开 Atom 订阅源（`.rss` 端点），这是 Reddit 目前唯一仍向非住宅 IP 开放的免认证路由。该方式限流约为每个 IP 每分钟 1 次请求，且返回的数据较精简（无评分、仅含顶层评论），但足以应对少量调用。

**可选升级（应用凭据，仍无需用户登录）：** 如需持续使用或获取完整数据，可在 https://www.reddit.com/prefs/apps 免费注册一个“script”类型的应用，并将生成的两个参数写入 `~/.hermes/.env`：

```
REDDIT_CLIENT_ID=...
REDDIT_CLIENT_SECRET=...
```

这仅属于应用注册，而非用户登录：脚本使用仅限应用的 `client_credentials` 授权模式，绝不使用用户名、密码或浏览器 Cookie，也绝不会以用户身份执行操作。配置好上述两个参数后，脚本会自动切换至 OAuth API（约每分钟 100 次请求，支持评分、嵌套评论及 `num_comments`）；若缺少参数或认证被拒，则会自动回退至匿名订阅源，并在 stderr 中输出提示。

|                | 匿名订阅源（默认）               | OAuth 应用凭据                           |
| -------------- | -------------------------------- | ---------------------------------------- |
| 配置要求       | 无需配置                         | 1 分钟完成应用注册，填写两项 `.env` 配置 |
| 速率限制       | 约 1 次请求 / 分钟 / IP          | 约 100 次请求 / 分钟                     |
| 帖子数据       | 正文 + 顶层评论，无评分          | 嵌套评论、评分、评论数                   |
| 以用户身份操作 | 否                               | 否                                       |

## 运行方式

通过 `terminal` 使用相对于技能目录的脚本路径运行以下命令：

```bash
python3 scripts/reddit.py doctor                                  # which backend, current rate-limit window
python3 scripts/reddit.py sub LocalLLaMA --sort hot --limit 15
python3 scripts/reddit.py search "hermes agent" --sub LocalLLaMA --sort new
python3 scripts/reddit.py thread https://www.reddit.com/r/x/comments/abc123/slug/ --limit 40
python3 scripts/reddit.py user spez --limit 10
python3 scripts/reddit.py --json search "topic"                  # machine-readable
```

## 快速参考

所有命令均兼容两种后端；脚本会自动选择后端，无需手动传递标志参数。

| 需求           | 命令                                                  | 匿名模式             | OAuth 模式         |
| -------------- | ----------------------------------------------------- | -------------------- | ------------------ |
| 子版块首页     | `sub NAME --sort hot\|new\|top\|rising [--time week]` | ✔                    | ✔                  |
| 全站搜索       | `search "q" --sort relevance\|new\|top\|comments`     | ✔                    | ✔                  |
| 单子版块搜索   | `search "q" --sub NAME`                               | ✔                    | ✔                  |
| 帖子与评论     | `thread URL --limit N`                                | ✔ 仅顶层评论，无评分 | ✔ 嵌套评论，含评分 |
| 用户发帖/评论  | `user NAME`                                           | ✔                    | ✔                  |
| 后端与速率限制 | `doctor`                                              | ✔                    | ✔                  |

## 操作流程

① 若当前会话尚未调用过，在每个任务开始时运行一次 `doctor`——它会告知当前启用的后端类型以及匿名模式限流窗口的剩余秒数。

② 在发起请求前先规划好调用次数。Reddit 匿名访问大约允许**每个 IP 每分钟一次请求**；遇到 429 限流时，脚本会休眠等待窗口重置并重试一次，因此连续五次调用大约需要五分钟。优先使用单次 `search --sub` 替代多次 `sub` 列表查询，并针对性阅读单个帖子而非遍历整个列表。

③ 对于“社区怎么看”类问题，应读取帖子完整正文（`thread`）而不要只停留在标题；列表页仅包含每篇帖子的前约 300 个字符。

④ 当结果用于撰写报告时，请引用永久链接（`url` 字段），而非列表页链接。`grounded-citations` 会像处理其他来源一样记录这些 URL。

⑤ 如果用户需要持续访问 Reddit（例如长期监控、调用超过约 10 次），请暂停并引导其注册应用凭据（见“前置条件”），不要硬顶限流耗时等待。请明确告知用户：这只是免费的应用注册，并非让 Hermes 登录其个人账号。切勿索要用户的 Reddit 密码或浏览器 Cookie。

## 注意事项与常见陷阱

- 对于数据中心 IP，`www.reddit.com/…/.json`、`api.reddit.com` 和 `old.reddit.com` 会返回 403 或空的“Welcome to Reddit”壳页面。不要回退到这些接口，也不要伪造浏览器 User-Agent（同样会返回 403）。
- `r.jina.ai` 和 `browser_exec` 工具也会遇到同样的拦截（“blocked by network security”或人机验证）。`blocked-page-recovery` 中的 Wayback 路由仍可恢复已归档的**历史**帖子，但无法获取最新帖子。
- 匿名帖子订阅源仅包含原帖和顶层评论（Reddit 会将订阅源条目数限制为寥寥几条）；评分与嵌套回复仅在 OAuth 模式下可用。
- Reddit 订阅源的 `limit` 参数仅为参考值——无论请求多少条，通常只会返回 5–25 条记录。
- 切勿将 `REDDIT_CLIENT_SECRET` 粘贴到对话或日志中；脚本仅从环境变量中读取该值。
- 不要试图通过循环重试或挂载代理来“绕过”429 错误；限流基于 IP 计数，且脚本已内置一次等待窗口重置的重试机制。如果连续出现多次 429，说明当前任务需要配置应用凭据。

## 验证

运行 `python3 scripts/reddit.py doctor` 应输出 `anonymous_feed: ok` 及 `x-ratelimit-reset` 数值；运行 `sub announcements --limit 1` 应返回一条包含 `reddit.com/r/announcements/comments/` URL 的记录。配置凭据后，`doctor` 应输出 `active_backend: oauth`，且 `thread …` 的输出中会显示数字评分。
