---
title: "Dynamic Workflow — Plan-in-code fan-outs, adversarial verification, waves"
sidebar_label: "Dynamic Workflow"
description: "Plan-in-code fan-outs, adversarial verification, waves"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Dynamic Workflow

Plan-in-code fan-outs, adversarial verification, waves.

## Skill metadata

|                |                                                                                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source         | Optional — install with `hermes skills install official/autonomous-ai-agents/dynamic-workflow`                                                                                         |
| Path           | `optional-skills/autonomous-ai-agents/dynamic-workflow`                                                                                                                                |
| Version        | `2.1.0`                                                                                                                                                                                |
| Author         | Teknium + Hermes Agent                                                                                                                                                                 |
| License        | MIT                                                                                                                                                                                    |
| Platforms      | linux, macos, windows                                                                                                                                                                  |
| Tags           | `orchestration`, `fan-out`, `subagents`, `delegation`, `verification`, `migration`, `audit`, `research`, `campaign`                                                                    |
| Related skills | [`hermes-agent`](../../bundled/autonomous-ai-agents/autonomous-ai-agents-hermes-agent.md), [`simplify-code`](../../bundled/software-development/software-development-simplify-code.md) |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Dynamic Workflow Skill

把 large fan-out work 作为 workflow 运行：plan、loop 和 every intermediate result live in a script and on disk，因此 parent's context 只 holds verified results。Covers one-shot fan-outs、adversarial convergence（attempts + refuters）和 multi-wave campaigns that integrate dozens of worker branches。It does not make `delegate_task` durable across restarts；那是 kanban swarm's job。

## When to Use

当 unit of work clear（a file、an endpoint、a record）且 units more than one context can hold。Skip under ~10 units or serial chains。For refactor or fix campaign on hermes-agent itself，load `hermes-agent`（dev workflow）alongside；this skill owns fan-out shape。

## Prerequisites

- `delegate_task` available and `delegation.max_concurrent_children` sized for wave（default 10；runtime rejects `tasks=[]` larger than that with clear error rather than queueing）。`delegation.max_spawn_depth >= 2` only if children must fan out themselves。

<!-- no-tmp: ok — explains why a literal /tmp is wrong -->

- Writable run directory resolved from terminal environment's temp dir (`$TMPDIR`, else platform temp dir)。Never literal `/tmp`：Termux has no such directory and native Windows breaks on it。Use `<tmp>/wf_<name>_<uuid>/`, unique per run，so interrupted earlier run cannot leave stale outputs to be misread。
- `execute_code` for deterministic layer（only `web_search`, `web_extract`, `read_file`, `write_file`, `search_files`, `terminal`, `patch` exist inside it）。

## How to Run

Two layers，split by real capability boundary：

|             | Layer A - `execute_code` script                                                                                     | Layer B - `delegate_task` batch                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use for     | DETERMINISTIC work: fetch N URLs, parse N files, run N commands, template N outputs, build manifests, merge outputs | LLM-JUDGMENT work: classify, review, decide, write, refute, refactor one unit                                                                        |
| Holds       | loop, branching, intermediate variables                                                                             | nothing; one call with `tasks=[...]`, each task its own isolated agent                                                                               |
| Tools       | sandbox set above; it can NOT call `delegate_task`                                                                  | parent's toolsets, inherited unchanged (no per-task narrowing); children lose `delegate_task`, `clarify`, `memory`, `send_message`, `cronjob_manage` |
| Concurrency | yours (`ThreadPoolExecutor`, batches)                                                                               | bounded by `delegation.max_concurrent_children`                                                                                                      |
| Cost        | tool calls only                                                                                                     | one full agent tree per task; multiplies linearly                                                                                                    |

Do deterministic part in Layer A first, fan out only irreducibly-LLM step in Layer B, synthesize on parent。

### Background-first: results re-enter as messages

Top-level `delegate_task` returns immediately with one handle per task；each child's result re-enters conversation as new message when finishes。You cannot read `out_*.csv` on line after call。Finish whatever does not depend on children, give one-line status, and END YOUR TURN；act on each result message as it lands。Ordinary follow-up user message does not cancel children；`/stop`、`/new` and process exit do。Only delegation issued by orchestrator subagent (depth > 0) is synchronous。

## Quick Reference

- Unit must be answerable without sibling output, else it is serial。
- Delete fake edges: an "and then" between two steps is fake only when next step does not read previous one's output, they share no mutable state (files, git index, ports, test runners), and user asked for no order。Then run both in parallel。
- Manifest: one unit per line in `<run>/manifest.jsonl`；print count + run dir。
- Per child: ~8-12 mechanical edits, or ~2-3k lines of reading, or ~50-70 KB of corpus；size by LARGEST unit。Structured output goes to files, never `summary` field (it truncates under load)；delimiter-separated lines over JSON。
- Parent verifies file count and per-run freshness before merging。
- A "stalled" child usually completed its write; check filesystem first。
- Scoped slice first (one directory, 20 records), report token cost, then scale。

## Procedure

### One-shot fan-out

1. Decompose into independent units。
2. Layer A pre-pass writes manifest。
3. Size chunks against limits above；for more tasks than `max_concurrent_children`, issue bounded waves yourself。
4. Layer B: one `delegate_task(tasks=[...])`；each task reads its slice, writes `<run>/out_<i>.csv`, prints status word, stops。
5. End turn。As result messages arrive, read files, verify, merge；cross-cutting synthesis stays on parent。

### Adversarial convergence (finding-quality work)

1. Independent attempts: SAME question to N children (2-4) with DIFFERENT framings in each `context`, each writing one claim per line to `<run>/attempt_<i>.md`。Located, individually falsifiable claims only (`"POST /api/users/:id/role in src/routes/users.ts:142 has no role check"`); refuter cannot break "the auth layer has problems"。
2. Merge and dedupe on parent；note agreement count per claim。
3. Refuters: second batch told to BREAK each claim with counter-evidence, emitting `claim_idx|survives|counter_evidence`。Give them sources, not attempts' reasoning。
4. Surface only survivors；drop refuted claims with one-line reason。
5. Feed new claims from round 2 through one more refutation；stop when round adds no survivors, cap at 3 rounds。

Same mechanic protects parent from own wrong premises：when you hand children a heuristic ("every patch target on a facade is a dead seam"), tell them to refute it with evidence before acting on it。Four squads doing so turned a 647-site blanket rewrite into 59 real fixes and saved 130+ green tests。

### Campaign shape (dozens of workers, several waves, hours)

One-shot recipe does not scale to whole-codebase pass。What did：

1. Measure first (LOC, hotspots, dead symbols, oracle corpora) and write ONE shared `BRIEF.md` plus per-cluster `task_<cluster>.md`。Every child reads both。When fleet drifts (children shaving docstrings instead of cutting code), patch brief once and steer；re-dispatched children inherit fix。
2. Exclusive ownership: one cluster of files per worker, edits outside it discarded at integration。Sub-fan-outs inside one file own line RANGES and define helpers inside their range so diffs merge cleanly。
3. Commit per verified step, locally, no push, no PR, no rebase from children。Committed state is only handoff；every worker that died mid-campaign lost exactly its uncommitted tail。A worker sharing worktree index commits with `git commit -- <paths>` only；a bare commit swept sibling's staged hunks。
4. Fleet size 12-16 concurrent。Above ~40 processes on one OAuth grant hourly token refresh stampedes into 401s and kills wave。Queue rest。
5. Parent liveness: child reporting `completed` with few dozen log lines, or with 0 commits on branch, has not finished；look for sub-branches or re-dispatch with predecessor's worktree and diff。
6. Integration per round: freeze base SHA, rebase clean branches mechanically, give each conflicting branch own rebase worker ("main's behaviour wins, re-applied inside new structure"), merge onto one integration branch, run FULL suite on combined tree。Collisions every branch passed alone appear only here。Next round branches from integrated commit so workers cannot conflict with each other。
7. Before declaring round integrated: `git rev-list --count <integration>..<branch>` is 0 for EVERY branch。Workers keep committing after you merge their tip；168 commits across six slices were once left behind that way。
8. Test runs: exactly one runner on box, behind lock file, at high `-j`。Many parallel low-`-j` runners slower AND killed each other's process groups。Red files re-run on bare `origin/main` worktree in same venv；identical per-file failure sets are pre-existing, not yours。
9. Forward-port at end, not per round: freeze main's SHA, fan out conflicted files by directory to workers editing ONE merge worktree with no commits, then parent commits merge once。CI never runs on conflicted PR, so re-merge main before every push。
10. Live QA is own wave: one squad per surface, isolated `HERMES_HOME`, expectation written before check, evidence on disk, report only, and PR-vs-main difference is only thing counts as regression。Green unit tests missed one P0 (logged-in code path no test exercised)。
11. Reviewer claims get same treatment as child claims: A/B against base before "restoring" anything。Several confidently stated review deltas already behaved that way on base。
12. Parent restart needs `HANDOFF.md`: why it died, which handles dead, per-branch scorecard (LOC delta, import smoke, targeted tests), and exact re-dispatch text。Snapshot every dirty worktree into `wip:` commit first。

## Pitfalls

- Calling `delegate_task` inside an `execute_code` script: not in sandbox。
- Synthesizing on same turn as fan-out call: files do not exist yet。
- Promising background-durable-for-days from `delegate_task`: it is turn-scoped and dies with process。Durable graph = kanban swarm；one-off = `cronjob`。
- Trusting `summary` for content, or `status=completed` for completion。
- Same framing in every "independent" attempt: they collapse to one answer。
- Splitting sequential work: multi-agent setups lose to one agent when each step needs full picture。Split only pieces that never read each other's results, and keep exactly one owner of merge (unowned merges compound errors)。
- Irreversible steps (send, publish, delete, deploy, refund) inside fan-out: route each through user's approval, placed where mistake expensive to undo, not on every step。
- `git stash` anywhere in worktree campaign: `refs/stash` shared across worktrees and another worker will pop your edits。Compare via temp worktree。
- Reporting hit target when honest number lower。Say "16% so far, here is path to 30%" and run next round。

## Verification

- Manifest line count matches expected unit count。
- Every `out_*.csv` exists and was written this run。
- Every dropped claim has recorded counter-evidence；every surfaced claim went through refutation。
- Campaign: every branch at 0 unmerged commits, full suite on integrated tree with reds triaged against bare main, live QA report per surface, token cost reported on scoped slice before full run。
