---
title: "Grounded Citations — 把回答和文档 grounding 在可引用、可验证的 sources 中"
sidebar_label: "Grounded Citations"
description: "把回答和文档 grounding 在可引用、可验证的 sources 中"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Grounded Citations

把回答和文档 grounding 在可引用、可验证的 sources 中。

## Skill metadata

|                |                                                                                                                                                                                                                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source         | Bundled (installed by default)                                                                                                                                                                                                                                                                                                |
| Path           | `skills/research/grounded-citations`                                                                                                                                                                                                                                                                                          |
| Version        | `1.2.0`                                                                                                                                                                                                                                                                                                                       |
| Author         | Hermes Agent + Teknium                                                                                                                                                                                                                                                                                                        |
| License        | MIT                                                                                                                                                                                                                                                                                                                           |
| Platforms      | linux, macos, windows                                                                                                                                                                                                                                                                                                         |
| Tags           | `Research`, `Citations`, `Grounding`, `Sources`, `Web`, `Reports`                                                                                                                                                                                                                                                             |
| Related skills | [`arxiv`](../../bundled/research/research-arxiv.md), [`pdf`](../../bundled/productivity/productivity-pdf.md), [`reddit-reading`](../../optional/social-media/social-media-reddit-reading.md), [`rss-feeds`](../../optional/research/research-rss-feeds.md), [`youtube-content`](../../bundled/media/media-youtube-content.md) |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Grounded Citations

Every claim taken from an outside source gets an inline numbered citation and a `Sources:` list, Perplexity-style。一个 ledger script 拥有 `url → [n]` mapping，因此 numbers 和 URLs 来自 retrieval，never from memory —— model only emits small integers it was handed。

For high-stakes work the same ledger doubles as a fact-checking chain：verbatim quotes attached to each source（rejected unless they literally appear in fetched page text），claims from model knowledge flagged `[unverified]`，and `verify --evidence` fails any draft whose cited sources carry no evidence。

This skill covers answers in chat、written documents（markdown, PDF, docx, slides）和 research reports。It does not cover academic BibTeX pipelines —— for conference papers use `arxiv` skill，which this skill feeds（see `references/citation-formats.md`）。

## When to Use

Use whenever an answer or artifact rests on information you fetched rather than knew：

- Research, comparisons, news summaries, "what is the current state of X"
- Any deliverable you write to disk that quotes, paraphrases, or reports outside facts — reports, briefs, docs, decks, wiki pages
- Fact-finding where user will want to check your work
- Multi-source synthesis where conflicting sources must be attributed

Skip inline citations when retrieval is incidental to another task —— a quick syntax/version lookup mid-coding, casual conversation, creative writing。Mention a URL only if user would plausibly want the link。

## Prerequisites

None beyond standard toolset。`scripts/sources.py` 是 stdlib-only Python 3。Retrieval comes from whatever configured：`web_search`、`web_extract`、`browser_exec` 或 `terminal`（curl, CLIs）。

Ledger location：`$HERMES_HOME/cache/citations/ledger.json`（profile-aware）。Override per task with `--ledger <path>` or `HERMES_CITATION_LEDGER`。

## How to Run

```bash
S=~/.hermes/skills/research/grounded-citations/scripts/sources.py

python "$S" reset                                  # start a clean ledger
python "$S" add https://example.com/a --title "A"  # prints: [1]
python "$S" add https://example.com/b --title "B"  # prints: [2]
python "$S" list                                   # ledger table
python "$S" render                                 # Sources: block
python "$S" verify draft.md                        # catch bad citations
```

`add` is idempotent and URL-normalized：same page always returns same id within a ledger，因此 ids stay stable across many search/extract rounds。

## Quick Reference

| Action                                   | Command                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| Fresh ledger for a new task              | `sources.py reset`                                                                      |
| Register a source, get its id            | `sources.py add <url> [--title T]`                                                      |
| Register several at once                 | `sources.py add <url1> <url2> ...`                                                      |
| Register from JSON tool output           | `sources.py ingest results.json`                                                        |
| Attach verbatim evidence to a source     | `sources.py quote <id> --text "exact wording" --from page.txt`                          |
| Show ledger                              | `sources.py list [--json]`                                                              |
| Render the Sources block                 | `sources.py render [--style markdown\|plain\|footnotes\|bibtex\|evidence] [--only 1,3]` |
| Render only what a draft cites           | `sources.py render --cited-in draft.md`                                                 |
| Rewrite a draft's Sources block in place | `sources.py render --replace-in draft.md`                                               |
| Check a draft's citations                | `sources.py verify draft.md [--strict] [--min-coverage 0.6] [--evidence]`               |

## Procedure

① **Reset ledger** at start of task that will produce grounded answer or document。Skip reset when continuing work whose ids are already in draft —— reusing ledger keeps numbering stable。

② **Register every source at retrieval time.** After each `web_search` / `web_extract` / `browser_exec` / fetch, pass URLs to `sources.py add`（or pipe raw JSON through `sources.py ingest`）。Do this _before_ writing prose。Registering later, from memory, is failure mode this skill exists to prevent。

③ **Write cite-while-drafting.** Place bracketed id(s) immediately after each sentence source supports：

```
Ice floats because it is less dense than liquid water.[1][2]
```

- No space before bracket；each id in its own brackets。
- Max 3 ids per sentence。Cite per sentence, not one dump at end。
- Only ids ledger returned。Never invent id or URL。
- Claims from your own knowledge get no citation。
- Conflicting sources：present both readings, each with own id。
- Quote exact figures, dates, and names as source states them；flag gaps explicitly ("no source found for X") instead of smoothing them over。

④ **Append Sources block** with `sources.py render --cited-in <draft>` so id → URL mapping generated mechanically from ledger, not retyped。For non-markdown targets pick matching `--style` and follow `references/citation-formats.md` for placement (footnotes in docx, endnotes in PDF/LaTeX, Sources slide in decks, per-page source lists in wiki output)。

⑤ **Verify before delivering** —— `sources.py verify <draft>` exits non-zero on unknown ids, on Sources block that disagrees with ledger, or (with `--min-coverage`) on prose too thinly cited。Fix and re-run。

⑥ **Chat answers** follow same steps with draft in reply：register sources, cite inline, end with rendered `Sources:` list。For short answer you may render block from `sources.py render --only <ids>` instead of writing to file。

## Multi-Platform Sweeps

"What are people saying about X" / "research X across the web" is not one `web_search`。Fan out across source types, collect in parallel, then synthesise with every claim attributed to platform it came from：

| Source type                   | Route                                                  | What it adds                                  |
| ----------------------------- | ------------------------------------------------------ | --------------------------------------------- |
| Open web                      | `web_search` → `web_extract`                           | official docs, articles, announcements        |
| Community discussion          | `reddit-reading` (`search`, `thread`)                  | real user experience, complaints, workarounds |
| Blogs / releases / changelogs | `rss-feeds` (`read`, `discover`)                       | dated primary posts, version history          |
| Video                         | `youtube-content`                                      | walkthroughs, demos, talks                    |
| Code                          | `terminal` with `gh search repos` / `gh search issues` | implementations, open bugs                    |
| X/Twitter                     | `xurl` (needs API access)                              | announcements, developer chatter              |

`reddit-reading` and `rss-feeds` skills optional。If absent, install with `hermes skills install official/social-media/reddit-reading` or `hermes skills install official/research/rss-feeds` before using them。

Register every URL from every route in ledger as it arrives (step ②)。Keep opinion and measurement apart：Reddit thread is evidence users _report_ something, not that it is true；pair with primary source or label as sentiment。Report per-platform coverage gaps ("Reddit search returned nothing newer than March") rather than silently narrowing to what worked。

## Fact-Checking Mode

For work where reader must check chain —— medical, legal, financial, safety, disputed claims, or when user asks for fact-checking —— upgrade from citations to evidence：

① **Attach verbatim quote per source.** After extracting page, save its text to file and attach sentence(s) that carry each claim：

```bash
python "$S" quote 1 --text "Ice is about 9% less dense than liquid water." --from page1.txt
```

Quote rejected unless it appears verbatim in evidence text (insensitive to whitespace, case, and markdown markup —— inline links like `_[ERAP1](https://…)_` in extracted text match plain prose reader sees), so paraphrase or misremembered figure cannot masquerade as evidence。Copy-paste from fetched text；never retype。Quote sentence as reader sees it —— matcher sees through extractor's markup for you, so you don't have to reproduce link syntax or escaped asterisks in quote。

② **Flag model-knowledge claims with `[unverified]`.** Load-bearing claim you could not source gets explicit marker instead of citation：

```
The refactor likely predates the 2.0 release.[unverified]
```

`verify --min-coverage` counts `[unverified]` sentences as covered —— goal is declared provenance for every claim, not citation on every sentence。If key claim can be checked, check it；`[unverified]` for what genuinely cannot be, and fact-check deliverable dominated by `[unverified]` markers should say so in summary。

③ **Cross-check disputed facts against second independent source.** When two sources disagree, cite both readings with own ids and quotes, and say which you weight and why。One source is reporting；two independent sources are corroboration。

④ **Verify with evidence gate and render evidence block:**

```bash
python "$S" verify report.md --evidence --min-coverage 0.5
python "$S" render --style evidence --replace-in report.md
```

`--evidence` fails draft if any cited source has no attached quote。`evidence` render style prints each source's quotes beneath its URL, so deliverable shows claim → source → exact supporting text with nothing taken on faith。Use `--replace-in <draft>` to rewrite existing Sources block in place (idempotent —— safe to re-run after attaching more quotes)；`--cited-in` prints to stdout instead。Both emit heading `## Sources` (`--style plain` emits `Sources:`)。

**What `--min-coverage` counts.** Coverage is `sentences with declared provenance / prose sentences`。A prose sentence is non-empty line fragment of 4+ words after Sources block, headings (`#`), table rows (`|`), and fenced code are dropped；blockquote markers stripped。Provenance declared by either `[n]` citation or `[unverified]` marker, so sentence carrying both counts once。Run `verify` without threshold first and read `info: stats:` line to see counts before picking number。

## Pitfalls

- **Registering after writing.** Ledger must be populated from tool output, not reconstructed from draft —— that reintroduces exactly hallucinated URL risk numbering removes。
- **Renumbering mid-task.** Never hand-edit ids in draft。Ids are ledger identities；if draft cites `[4]`, `[4]` must stay that source。Run `reset` only between tasks。
- **Retyping URLs into Sources block.** Always `render`。Hand-typed URL is unverified claim。
- **Citing a search snippet as if you read page.** `web_search` description supports only what it literally says。Cite extracted page when claim needs body —— `web_extract` it first。
- **Over-citing.** Three ids on sentence is ceiling；citation on every clause makes text unreadable and hides which source carries load。
- **Citing ledger in code/config artifacts.** Source comments belong in prose deliverables and doc headers, not inside generated code。
- **Parallel subagents.** Each subagent has own working directory；point them all at one ledger with `--ledger` (or `HERMES_CITATION_LEDGER`) if outputs get merged, otherwise ids collide。
- **Quoting from snippet instead of page.** Evidence quotes must come from extracted page text, not search-result description —— `web_extract` first, save text, then `quote --from` that file。
- **Paraphrasing into `quote --text`.** Verbatim check will reject it；fix is find actual sentence, not reword until something matches。
- **Using `[unverified]` as escape hatch.** It marks rare claim genuinely cannot be sourced；if most sentences carry it, task needed more retrieval, not more markers。
- **Hand-editing Sources block.** Use `render --replace-in <draft>`；slicing file yourself risks stale or duplicated block that `verify` then flags。

## Verification

```bash
python "$S" verify report.md --strict --min-coverage 0.5
```

Green means: every `[n]` in draft exists in ledger, Sources block lists exactly cited ids with ledger's URLs, and cited share of source-bearing sentences meets threshold。Read warnings even when exit code is 0 —— uncited registered sources usually mean a claim lost attribution during editing。
