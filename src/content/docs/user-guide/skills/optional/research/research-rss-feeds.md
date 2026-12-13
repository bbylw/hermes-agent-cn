---
title: "Rss Feeds — 读取 RSS、Atom、JSON feeds；发现页面背后的 feed"
sidebar_label: "Rss Feeds"
description: "Read RSS, Atom, JSON feeds; discover feeds behind a page"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Rss Feeds

读取 RSS、Atom、JSON feeds；发现页面背后的 feed。

## 技能元数据

|          |                                                                                                                                                                                                                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/research/rss-feeds` 安装                                                                                                                                                                                                                                                                                                                       |
| 路径     | `optional-skills/research/rss-feeds`                                                                                                                                                                                                                                                                                                                                                        |
| 版本     | `1.0.0`                                                                                                                                                                                                                                                                                                                                                                                     |
| 作者     | Teknium (teknium1), Hermes Agent                                                                                                                                                                                                                                                                                                                                                            |
| 许可证   | MIT                                                                                                                                                                                                                                                                                                                                                                                         |
| 平台     | linux, macos, windows                                                                                                                                                                                                                                                                                                                                                                       |
| 标签     | `RSS`、`Atom`、`Feeds`、`Monitoring`、`Research`、`Blogs`、`Releases`                                                                                                                                                                                                                                                                                                                       |
| 相关技能 | [`reddit-reading`](../../optional/social-media/social-media-reddit-reading.md)、[`competitor-news-monitor`](../../bundled/research/research-competitor-news-monitor.md)、[`grounded-citations`](../../bundled/research/research-grounded-citations.md)、[`youtube-content`](../../bundled/media/media-youtube-content.md)、[`blogwatcher`](../../optional/research/research-blogwatcher.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# RSS Feeds 技能

把任何 RSS 2.0、RSS 1.0/RDF、Atom 或 JSON Feed URL 读为干净的、按日期排序的条目列表，并发现普通页面 URL 背后的 feed（`<link rel="alternate">` 或常见的 `/feed`、`/rss.xml`、`/atom.xml` 路径）。仅标准库，无需安装。它不获取完整文章正文——把条目的 link 传给 `web_extract` 即可。

## 何时使用

- "X 博客/站点有什么新内容"、"Y GitHub repo 的最新发布"、"Z subreddit 的最近帖子"、"读这个 feed"、"这个站点有 RSS feed 吗"。
- 用 `cronjob_manage` 构建循环 digest（feeds 比每轮抓取 HTML 首页更便宜、更稳定）。跨许多 feeds 维护持久已读/未读数据库时安装可选的 `blogwatcher` 技能；本技能是零安装读取。
- 任何结构化 `title / link / date / author / summary` 列表胜过渲染页面的场景：播客、changelog、YouTube 频道、新闻室、论坛分类。

## 前置条件

无。Python 3.10+，能访问 feed 主机的网络。

## 如何运行

通过 `terminal` 用技能相对脚本路径运行：

```bash
python3 scripts/feed.py read https://hnrss.org/frontpage --limit 10
python3 scripts/feed.py read https://simonwillison.net/            # 页面 URL → 发现 feed
python3 scripts/feed.py read URL --since 2026-09-01 --json          # 仅更新的条目，机器可读
python3 scripts/feed.py discover https://example.com/               # 列出候选 feed URL
```

## 快速参考

| 来源                                  | Feed URL 模式                                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GitHub releases / commits / tags      | `https://github.com/OWNER/REPO/releases.atom`、`…/commits/BRANCH.atom`、`…/tags.atom`                                |
| Subreddit / Reddit search             | `https://www.reddit.com/r/NAME/.rss`、`https://www.reddit.com/search.rss?q=…`（匿名 1 req/min；见 `reddit-reading`） |
| YouTube channel                       | `https://www.youtube.com/feeds/videos.xml?channel_id=UC…`                                                            |
| Hacker News                           | `https://hnrss.org/frontpage`、`https://hnrss.org/newest?q=TERM`                                                     |
| arXiv category                        | `https://rss.arxiv.org/rss/cs.CL`                                                                                    |
| Substack / Medium / WordPress / Ghost | `SITE/feed`、`medium.com/feed/@user`、`SITE/rss/`                                                                    |
| Podcasts                              | 来自主页的 show RSS URL（`discover` 找到它）                                                                         |

每条输出字段：`title`、`link`、`published`（UTC ISO 8601）、`author`、`summary`（HTML 去除，≤ 2000 字符）。条目按最新优先排序。

## 流程

① 若只有站点 URL，直接对它运行 `read`；脚本发现 feed 并报告使用的 URL（`discovered_from`）。当你想在多个广告 feed 中选择（评论 feed vs 文章 feed、按分类 feed）时用 `discover`。

② 限制请求：`--limit` 用于 "最新 N"，`--since YYYY-MM-DD` 用于 "自上次检查"。cron digest 持久化最后看到的 `published` 值，下次运行作为 `--since` 传入。

③ 获取全文：把条目 `link` 交给 `web_extract`；feed 摘要经常被截断或仅第一段。

④ 当结果供报告使用时，引用条目 `link` 而非 feed URL（`grounded-citations`）。

## 陷阱

- 200 响应带 HTML 意味着 URL 是页面而非 feed；脚本自动回退到发现，但无 `<link rel="alternate">` 且无常见路径的站点报告 `no feed found`——在断定没有之前检查站点页脚或 `/sitemap.xml`。
- Reddit feeds 共享 Reddit 的匿名限流（每 IP 约每分钟一次）。需要多次 Reddit 调用时通过 `reddit-reading` 链式，它会等待限流窗口。
- 日期：RSS `pubDate` 是 RFC 822，Atom 用 ISO 8601；脚本把两者规范化为 UTC。省略日期的 feeds 排在底部，被 `--since` 丢弃。
- 有些 feeds 在 Cloudflare 后面，403 非浏览器客户端；`blocked-page-recovery` 处理该类。

## 验证

`python3 scripts/feed.py read https://github.com/NousResearch/hermes-agent/releases.atom --limit 1` 打印一条带 `releases/tag/` link 与 `[atom]` format tag 的条目；`discover https://simonwillison.net/` 打印一个 `/atom/` URL。
