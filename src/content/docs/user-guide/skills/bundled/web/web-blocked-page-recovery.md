---
title: "Blocked Page Recovery — 当 fetch 失败时使用：403/429、付费墙、WAF、机器人墙"
sidebar_label: "Blocked Page Recovery"
description: "Use when a fetch fails: 403/429, paywall, WAF, bot wall"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Blocked Page Recovery

当 fetch 失败时使用：403/429、付费墙、WAF、机器人墙。

## 技能元数据

|          |                                                                               |
| -------- | ----------------------------------------------------------------------------- |
| 来源     | 内置（默认安装）                                                              |
| 路径     | `skills/web/blocked-page-recovery`                                            |
| 版本     | `1.0.0`                                                                       |
| 作者     | Hermes Agent                                                                  |
| 许可证   | MIT                                                                           |
| 平台     | linux, macos, windows                                                         |
| 标签     | `Research`、`Archives`、`Wayback`、`Paywall`、`WAF`、`Fallback`               |
| 相关技能 | [`grounded-citations`](../../bundled/research/research-grounded-citations.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Blocked-Page Recovery

当页面无法抓取——403/429、Cloudflare "Just a moment..."、付费墙、或机器人检测插页——不要放弃，也不要在同一 URL 上循环。第三方服务通常持有页面的**副本**。按阶梯从最便宜的开始。

## 阶梯

```
1. Wayback Machine  — archive.org "available" API  (snapshot + timestamp)
2. archive.today    — domain rotation: archive.ph → .md → .li → .is
3. Jina Reader      — 仅当设置了 JINA_API_KEY  (live server-side render)
4. API-first pivot  — 在同一 host 上寻找 /api/、/graphql、.json 或 RSS
5. Real browser     — 作为最后、最昂贵的手段的 browser tool
```

用内置脚本一次性跑完：

```bash
python3 scripts/recover_page.py "https://example.com/blocked-article" --json
```

脚本按顺序尝试每条路线，验证每个 body（见下文 "Fake successes"），并打印首个 genuine hit 及其 provenance。

## Provenance discipline（不可协商）

每个恢复的副本都带 provenance，引用时必须保留：

| 路线                    | Provenance | 如何引用                                                                                           |
| ----------------------- | ---------- | -------------------------------------------------------------------------------------------------- |
| Wayback / archive.today | `snapshot` | 必须带 snapshot 日期引用："as archived 2026-08-06"。永远不要把 snapshot 当 live 页面——它可能过时。 |
| Jina Reader             | `live`     | 服务器端重新渲染的 live 页面；正常引用。                                                           |
| Live fetch / browser    | `live`     | 正常引用。                                                                                         |

如果用户需要 _当前_ 数据（价格、可用性、突发新闻），snapshot 只是上下文，不是答案——明确说明并注明其年龄。

## 手动路线

### 1. Wayback Machine（最佳 provenance，先试）

```bash
# Discovery：返回最近的 snapshot URL + timestamp，JSON
curl -sL "https://archive.org/wayback/available?url={URL}"
# 然后抓取 archived_snapshots.closest.url
```

要枚举大量 snapshots（或恢复已删除页面），用 CDX index：

```bash
curl -sL "https://web.archive.org/cdx/search/cdx?url={URL}&output=json&limit=10"
```

CDX 在负载下会间歇性返回 503——如果这样，回退到 `available` API；不要重试 hammer 它。

适用于：任何公开爬取的 URL。失败于：robots-blocked 站点、从未爬取的 URL、JS-only SPA（snapshots 不渲染）。

### 2. archive.today（付费墙、已删除内容）

用户提交的 archives——常有 Wayback 没有的付费新闻文章。限流激进（429）且轮换域名，因此迭代：

```bash
for d in archive.ph archive.md archive.li archive.is; do
  curl -sL --max-time 20 "https://$d/newest/{URL}" -o ~/.hermes/cache/scratch/page.html \
    -w "%{http_code}" && break
done
```

**验证 body，不是状态码**——429 仍会附带若干 KB 的 rate-limit HTML，单靠大小检查看起来像成功。

### 3. Jina Reader（需要 JINA_API_KEY）

`r.jina.ai` 在真实浏览器中服务器端重新渲染 live 页面并返回 markdown。匿名访问已死（401 → Turnstile）；需要 key：

```bash
curl -s -H "Authorization: Bearer $JINA_API_KEY" "https://r.jina.ai/{URL}"
```

处理 archives 无法处理的 JS SPA。env var 未设置时完全跳过此路线。

### 4. API-first pivot

WAF 保护 HTML 表面远比其后的数据端点激进。在站点被拦截 2-3 次后，停止与 HTML 斗争，寻找：

- 页面 URL 的 `/api/...`、`/graphql` 或 `.json` 变体
- RSS/Atom feed（`/feed`、`/rss`、或任何恢复副本中的 `<link rel="alternate">`）
- sitemap（`/sitemap.xml`）揭示可能未被 gate 的 canonical URLs

## Fake successes——会撒谎的路线

这些返回 HTTP 200 附带貌似 plausible 的 body，但不是页面。脚本自动拒绝；手动也应拒绝：

- **Google Cache 已死**（自 2024 年中期）。`webcache.googleusercontent.com` 返回 200 + 数十 KB，但它是一个带 JS redirect 的 Google Search interstitial，不是缓存。永远不要用。
- **AMP caches**（`*.cdn.ampproject.org`）大多返回 ~300 字节的 `<title>Redirecting</title>` meta-refresh stub，指向原（被拦截）URL。把这当成功会创建 fetch 循环。
- **Rate-limit bodies**：archive.today 的 429 页面是多 KB 的 HTML。检查目标的实际内容（title 词、期望字符串），而非仅大小。

脚本应用的检测启发式：body 低于每路线的字节下限；meta-refresh/JS-redirect stub 其 target 是原 host；interstitial titles（"Just a moment"、"Redirecting"、"Google Search"、"Attention Required"）。

## Proxy relays：不要

通用 "web proxy" relay 从构造上就是 man-in-the-middle。永远不要通过它发送 cookies 或 Authorization headers，也不要在用户会依赖的事物上使用——provenance 不可验证。优先 archives，它们至少 timestamp 自己的副本。
