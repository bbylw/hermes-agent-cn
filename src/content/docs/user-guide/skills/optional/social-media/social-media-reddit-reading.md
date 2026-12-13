---
title: "Reddit Reading — 读 Reddit：subreddits、search、threads、users"
sidebar_label: "Reddit Reading"
description: "Read Reddit: subreddits, search, threads, users"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Reddit Reading

读 Reddit：subreddits、search、threads、users。No browser。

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

# Reddit Reading Skill

读 Reddit content——subreddit listings、site 或 subreddit search、full threads with comments 与 user activity——从 server 或 headless machine where normal routes dead。It does not post、vote 或 log in as user。Idea credit：[Agent Reach](https://github.com/Panniantong/Agent-Reach) 中 per-platform backend routing。

## When to Use

- "What is r/LocalLLaMA saying about X"、"find Reddit threads on Y"、"summarise this Reddit thread"、"what has u/someone posted lately"。
- Any `reddit.com` URL user shares。`web_extract`、`browser_exec` 与 `.json` endpoints all fail from server IPs（403 或 "Prove your humanity" wall）；this skill 是 working path。
- Not for posting、voting、messaging 或 anything needing user login。

## Prerequisites

**None。** No Reddit account、login、cookie 或 API key needed。default backend 是 Reddit's public Atom feeds（`.rss` endpoints），the only unauthenticated route Reddit still serves to non-residential IPs。It is throttled to about one request per minute per IP 并 returns thinner data（no scores、top-level comments only），fine for a few calls。

**Optional upgrade (app credentials, still no user login):** for sustained use 或 full data，register free "script" type app at https://www.reddit.com/prefs/apps 并 put its two values in `~/.hermes/.env`：

```
REDDIT_CLIENT_ID=...
REDDIT_CLIENT_SECRET=...
```

This is an application registration，not a login：script uses app-only `client_credentials` grant，never username、password 或 browser cookie，never acts as user。With both values set it switches to OAuth API automatically（~100 requests per minute、scores、nested comments、`num_comments`）；if missing 或 rejected it falls back to anonymous feeds 并 says so on stderr。

|                | Anonymous feeds (default)            | OAuth app credentials                        |
| -------------- | ------------------------------------ | -------------------------------------------- |
| Setup          | nothing                              | 1-minute app registration，two `.env` values |
| Rate limit     | ~1 request / minute / IP             | ~100 requests / minute                       |
| Thread data    | post + top-level comments，no scores | nested comments、scores、comment counts      |
| Acts as a user | no                                   | no                                           |

## How to Run

Run every command through `terminal` with skill-relative script path：

```bash
python3 scripts/reddit.py doctor                                  # which backend, current rate-limit window
python3 scripts/reddit.py sub LocalLLaMA --sort hot --limit 15
python3 scripts/reddit.py search "hermes agent" --sub LocalLLaMA --sort new
python3 scripts/reddit.py thread https://www.reddit.com/r/x/comments/abc123/slug/ --limit 40
python3 scripts/reddit.py user spez --limit 10
python3 scripts/reddit.py --json search "topic"                  # machine-readable
```

## Quick Reference

Every command works on both backends；script chooses backend，you never pass flag。

| Need                 | Command                                               | Anonymous                   | OAuth            |
| -------------------- | ----------------------------------------------------- | --------------------------- | ---------------- |
| Subreddit front page | `sub NAME --sort hot\|new\|top\|rising [--time week]` | ✔                           | ✔                |
| Search all of Reddit | `search "q" --sort relevance\|new\|top\|comments`     | ✔                           | ✔                |
| Search one subreddit | `search "q" --sub NAME`                               | ✔                           | ✔                |
| Thread + comments    | `thread URL --limit N`                                | ✔ top-level only, no scores | ✔ nested, scores |
| User posts/comments  | `user NAME`                                           | ✔                           | ✔                |
| Backend + rate limit | `doctor`                                              | ✔                           | ✔                |

## Procedure

① `doctor` once per task if you have not called it this session——it tells you which backend is live 与 how many seconds remain in anonymous window。

② Plan your calls before making them。Anonymous Reddit allows roughly **one request per minute per IP**；script sleeps until window resets on 429 并 retries once，so five-call plan costs about five minutes。Prefer one `search --sub` over several `sub` listings，且 read one thread rather than whole listing。

③ For "what is the community saying" questions，read thread bodies（`thread`）rather than stopping at titles；listing only carries first ~300 characters of each post。

④ Cite permalink（`url` field），not listing page，when result feeds a report。`grounded-citations` registers these URLs like any other source。

⑤ If user needs sustained Reddit access（monitoring、more than ~10 calls），stop 并 ask them to register app credentials（Prerequisites）rather than grinding through throttle。Tell them plainly：it is free app registration，not logging Hermes into their account。Never ask for Reddit password 或 browser cookies。

## Pitfalls

- `www.reddit.com/…/.json`、`api.reddit.com` 与 `old.reddit.com` return 403 或 empty "Welcome to Reddit" shell for datacentre IPs。Do not fall back to them；do not spoof browser User-Agent（also 403）。
- `r.jina.ai` 与 `browser_exec` tool hit same block（"blocked by network security" / humanity check）。`blocked-page-recovery` 的 Wayback route can still recover an **old** thread that was archived；it cannot fetch fresh ones。
- Anonymous thread feeds only contain post plus top-level comments（Reddit caps feed at handful of entries）；scores 与 reply nesting are OAuth-only。
- Reddit's `limit` on feeds is advisory——expect 5–25 entries regardless of what you ask。
- Never paste `REDDIT_CLIENT_SECRET` into chat 或 log；script reads it from environment only。
- Do not "fix" a 429 by retrying in loop 或 adding proxy；throttle is per IP 且 script already waits out window once。More than one 429 in a row means task needs app credentials。

## Verification

`python3 scripts/reddit.py doctor` prints `anonymous_feed: ok` 与 `x-ratelimit-reset` value；`sub announcements --limit 1` returns one entry with `reddit.com/r/announcements/comments/` URL。With credentials set，`doctor` prints `active_backend: oauth` 且 `thread …` output shows numeric scores。
