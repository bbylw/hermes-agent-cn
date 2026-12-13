---
title: "Blogwatcher — 通过 blogwatcher-cli 工具监控博客与 RSS/Atom feeds"
sidebar_label: "Blogwatcher"
description: "Monitor blogs and RSS/Atom feeds via blogwatcher-cli tool"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Blogwatcher

通过 blogwatcher-cli 工具监控博客与 RSS/Atom feeds。

## 技能元数据

|        |                                                                         |
| ------ | ----------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/research/blogwatcher` 安装 |
| 路径   | `optional-skills/research/blogwatcher`                                  |
| 版本   | `2.0.0`                                                                 |
| 作者   | JulienTant (fork of Hyaxia/blogwatcher)                                 |
| 许可证 | MIT                                                                     |
| 平台   | linux, macos, windows                                                   |
| 标签   | `RSS`、`Blogs`、`Feed-Reader`、`Monitoring`                             |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Blogwatcher

用 `blogwatcher-cli` 工具追踪博客与 RSS/Atom feed 更新。支持自动 feed 发现、HTML 抓取回退、OPML 导入与已读/未读文章管理。

## 与 Hermes 工具协作（先读这个）

`blogwatcher-cli` 是 feed 数据库；Hermes 工具围绕它做自动化：

- **循环监控——用 cronjob 工具的 `monitor` 字段，而不是裸调度。** `monitor` 每 tick 运行脚本，仅在输出变化时唤醒 agent：设为运行 `blogwatcher-cli scan >/dev/null 2>&1 && blogwatcher-cli articles` 的脚本（确定性输出；新文章 = 输出变化 = agent 带注入的 diff 唤醒）。不变的 tick 零 LLM 调用。设 `deliver` 把 digest 路由到聊天/频道；加 `continuity: true` 以便连续 digest 去重。
- **读取用户询问的文章**：对 `blogwatcher-cli articles` 中的文章 URL 用 `web_extract([url])`——不要手工重新抓取。
- **无 feed 语义的一次性"监控此页面变化"**：跳过本技能；cronjob 工具的 `monitor` 字段直接接受 http(s) URL。
- **一次性读取 feed 或站点最新文章，无需安装**：捆绑的 `rss-feeds` 技能（`scripts/feed.py read URL`）；当你追踪许多 feeds 并维护已读/未读状态时，blogwatcher 才值得安装。
- **带分析与引用的公司/竞品追踪**：优先 `competitor-news-monitor` 技能；blogwatcher 是它能坐其上的更轻的原始 feed 层。

## 安装

任选一种方法：

- **Go：** `go install github.com/JulienTant/blogwatcher-cli/cmd/blogwatcher-cli@latest`
- **Docker：** `docker run --rm -v blogwatcher-cli:/data ghcr.io/julientant/blogwatcher-cli`
- **Binary（Linux amd64）：** `curl -sL https://github.com/JulienTant/blogwatcher-cli/releases/latest/download/blogwatcher-cli_linux_amd64.tar.gz | tar xz -C /usr/local/bin blogwatcher-cli`
- **Binary（Linux arm64）：** `curl -sL https://github.com/JulienTant/blogwatcher-cli/releases/latest/download/blogwatcher-cli_linux_arm64.tar.gz | tar xz -C /usr/local/bin blogwatcher-cli`
- **Binary（macOS Apple Silicon）：** `curl -sL https://github.com/JulienTant/blogwatcher-cli/releases/latest/download/blogwatcher-cli_darwin_arm64.tar.gz | tar xz -C /usr/local/bin blogwatcher-cli`
- **Binary（macOS Intel）：** `curl -sL https://github.com/JulienTant/blogwatcher-cli/releases/latest/download/blogwatcher-cli_darwin_amd64.tar.gz | tar xz -C /usr/local/bin blogwatcher-cli`

所有发布：https://github.com/JulienTant/blogwatcher-cli/releases

### Docker 持久存储

默认数据库位于 `~/.blogwatcher-cli/blogwatcher-cli.db`。Docker 中容器重启会丢失。用 `BLOGWATCHER_DB` 或卷挂载持久化：

```bash
# 命名卷（最简单）
docker run --rm -v blogwatcher-cli:/data -e BLOGWATCHER_DB=/data/blogwatcher-cli.db ghcr.io/julientant/blogwatcher-cli scan

# 主机 bind 挂载
docker run --rm -v /path/on/host:/data -e BLOGWATCHER_DB=/data/blogwatcher-cli.db ghcr.io/julientant/blogwatcher-cli scan
```

### 从原版 blogwatcher 迁移

从 `Hyaxia/blogwatcher` 升级时，移动数据库：

```bash
mv ~/.blogwatcher/blogwatcher.db ~/.blogwatcher-cli/blogwatcher-cli.db
```

二进制名从 `blogwatcher` 变为 `blogwatcher-cli`。

## 常用命令

### 管理博客

- 添加博客：`blogwatcher-cli add "My Blog" https://example.com`
- 显式 feed 添加：`blogwatcher-cli add "My Blog" https://example.com --feed-url https://example.com/feed.xml`
- HTML 抓取添加：`blogwatcher-cli add "My Blog" https://example.com --scrape-selector "article h2 a"`
- 列出追踪的博客：`blogwatcher-cli blogs`
- 移除博客：`blogwatcher-cli remove "My Blog" --yes`
- 从 OPML 导入：`blogwatcher-cli import subscriptions.opml`

### 扫描与阅读

- 扫描所有博客：`blogwatcher-cli scan`
- 扫描单个博客：`blogwatcher-cli scan "My Blog"`
- 列出未读文章：`blogwatcher-cli articles`
- 列出所有文章：`blogwatcher-cli articles --all`
- 按博客过滤：`blogwatcher-cli articles --blog "My Blog"`
- 按分类过滤：`blogwatcher-cli articles --category "Engineering"`
- 标记文章已读：`blogwatcher-cli read 1`
- 标记文章未读：`blogwatcher-cli unread 1`
- 全部标记已读：`blogwatcher-cli read-all`
- 按博客全部标记已读：`blogwatcher-cli read-all --blog "My Blog" --yes`

## 环境变量

所有标志可通过带 `BLOGWATCHER_` 前缀的环境变量设置：

| 变量                   | 描述                          |
| ---------------------- | ----------------------------- |
| `BLOGWATCHER_DB`       | SQLite 数据库文件路径         |
| `BLOGWATCHER_WORKERS`  | 并发扫描 worker 数（默认：8） |
| `BLOGWATCHER_SILENT`   | 扫描时仅输出 "scan done"      |
| `BLOGWATCHER_YES`      | 跳过确认提示                  |
| `BLOGWATCHER_CATEGORY` | 默认按分类过滤文章            |

## 示例输出

```
$ blogwatcher-cli blogs
Tracked blogs (1):

  xkcd
    URL: https://xkcd.com
    Feed: https://xkcd.com/atom.xml
    Last scanned: 2026-04-03 10:30
```

```
$ blogwatcher-cli scan
Scanning 1 blog(s)...

  xkcd
    Source: RSS | Found: 4 | New: 4

Found 4 new article(s) total!
```

```
$ blogwatcher-cli articles
Unread articles (2):

  [1] [new] Barrel - Part 13
       Blog: xkcd
       URL: https://xkcd.com/3095/
       Published: 2026-04-02
       Categories: Comics, Science

  [2] [new] Volcano Fact
       Blog: xkcd
       URL: https://xkcd.com/3094/
       Published: 2026-04-01
       Categories: Comics
```

## 注意

- 未提供 `--feed-url` 时，自动从博客主页发现 RSS/Atom feeds。
- RSS 失败且配置了 `--scrape-selector` 时，回退到 HTML 抓取。
- 来自 RSS/Atom feeds 的分类被存储，可用于过滤文章。
- 从 Feedly、Inoreader、NewsBlur 等导出的 OPML 文件批量导入博客。
- 数据库默认存储在 `~/.blogwatcher-cli/blogwatcher-cli.db`（用 `--db` 或 `BLOGWATCHER_DB` 覆盖）。
- 用 `blogwatcher-cli <command> --help` 发现所有标志与选项。
