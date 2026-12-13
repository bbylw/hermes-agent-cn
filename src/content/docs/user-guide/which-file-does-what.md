---
sidebar_position: 4
title: "Which File Does What?"
description: "SOUL.md vs USER.md vs MEMORY.md vs AGENTS.md — a one-page map of the agent's files, who writes each one, and when the agent actually sees them"
---

# Which File Does What?

"I told my agent something and it forgot." "Which file is my agent's brain?" "I edited SOUL.md — why doesn't it know my name?" 这些 questions all come down to same thing：Hermes Agent shaped by several markdown files，each one has different job。这页 maps them all in one place。depth on any follow links to [Persistent Memory](./features/memory.md)、[Personality & SOUL.md](./features/personality.md) 与 [Context Files](./features/context-files.md)。

## The Master Table

| File                           | What it holds                                                                                     | Who writes it                                                                                                   | When the agent sees it                                                                                                                | Where it lives                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **SOUL.md**                    | agent's primary identity — personality、tone、communication style、what to avoid stylistically    | You。Hermes seeds starter file automatically if one doesn't exist；existing files never overwritten             | Slot #1 of system prompt，at session start                                                                                            | `~/.hermes/SOUL.md`（or `$HERMES_HOME/SOUL.md` with custom home）—— never working directory |
| **USER.md**                    | User profile — your name、role、preferences、communication style、expectations                    | agent，via `memory` tool（you can gate saves with `write_approval`，或 edit entries via `hermes journey edit`） | Injected into system prompt as frozen snapshot at session start                                                                       | `~/.hermes/memories/`                                                                       |
| **MEMORY.md**                  | Agent's personal notes — environment facts、project conventions、tool quirks、things learned      | agent，via `memory` tool（same gating 与 editing options as USER.md）                                           | Injected into system prompt as frozen snapshot at session start                                                                       | `~/.hermes/memories/`                                                                       |
| **AGENTS.md**                  | Project instructions、conventions、architecture — commands、ports、paths、repo-specific workflows | You（or whoever authors project）                                                                               | Loaded into system prompt at startup from working directory；nested copies discovered progressively as agent navigates subdirectories | Project working directory + subdirectories                                                  |
| **.hermes.md** / **HERMES.md** | Project instructions，like AGENTS.md but Hermes-specific 且 highest priority                      | You                                                                                                             | Loaded into system prompt at startup（first match wins over AGENTS.md）                                                               | Your project — discovery walks up to git root                                               |

:::info[One project context file per session]
Only **one** project context type loaded per session，first match wins：`.hermes.md` → `AGENTS.md` → `CLAUDE.md` → `.cursorrules`。`SOUL.md` always loaded independently as agent identity——it is not part of that priority chain。full list including `CLAUDE.md` 与 `.cursorrules` compatibility 见 [Context Files](./features/context-files.md)。
:::

Useful shorthand：

- **SOUL.md** 是 who agent _is_ —— if it should follow you everywhere，it belongs here。
- **USER.md** 是 who _you_ are —— agent maintains it for you。
- **MEMORY.md** 是 what agent has _learned_ —— it maintains this itself too。
- **AGENTS.md**（or `.hermes.md`）是 what _project_ needs —— if it belongs to a project，it belongs here。

## "Why did it forget what I just said?"

Memory（MEMORY.md 与 USER.md）injected into system prompt as **frozen snapshot** captured once at session start——when agent saves something mid-session，change persisted to disk immediately but won't appear in system prompt until next session starts。这是 intentional：preserves LLM's prefix cache for performance，且 tool responses always show live state，so nothing is lost——start new session 且 updated memory is there。full details in [How Memory Appears in the System Prompt](./features/memory.md#how-memory-appears-in-the-system-prompt)。

## Common Mix-Ups

### "I put facts about myself in SOUL.md, but USER.md stayed empty"

`SOUL.md` 与 `USER.md` 是 separate systems that never feed each other。`SOUL.md` 是 personality file **you** edit directly——it shapes tone 与 identity，its content injected verbatim as slot #1 of prompt。`USER.md` 是 part of persistent memory 且 written by **agent** through `memory` tool。如果你 want facts about yourself in USER.md，tell agent（"remember that I prefer concise answers"）且 it saves them——editing SOUL.md won't populate memory，且 memory entries won't change persona。Use SOUL.md for durable voice 与 personality guidance；leave preferences 与 profile facts to memory。见 [What should go in SOUL.md?](./features/personality.md#what-should-go-in-soulmd) 与 [Two Targets Explained](./features/memory.md#two-targets-explained)。

### "I told it my name mid-session and it acted like it never heard it"

If agent saved your name to memory，save worked——check with `memory` tool's responses 或 `hermes journey list`。你 seeing 是 frozen-snapshot rule above：system prompt doesn't refresh mid-session，so _injected_ memory block still shows session-start state。agent can still use what you told it within current conversation（it's in context），且 saved entry will be in system prompt from next session onward。same applies to edits you make to `SOUL.md` 或 `AGENTS.md` while session running：context assembled at session start，so restart session to pick up changes。long-running gateway conversations 你 don't want to reset，`hermes sessions refresh-prompts` makes them adopt updated files on next turn while keeping history（见 [Refresh Prompts After a Profile Update](./sessions.mdx#refresh-prompts-after-a-profile-update)）。

:::tip[Quick decision guide]
- Want to change how agent **talks**? Edit `~/.hermes/SOUL.md` — [Personality & SOUL.md](./features/personality.md)。
- Want agent to **remember a fact**? Just tell it — it saves to memory itself。[Persistent Memory](./features/memory.md)。
- Want to set **project rules**? Put an `AGENTS.md`（or `.hermes.md`）in project — [Context Files](./features/context-files.md)。
- Need a **temporary** personality change? Use `/personality` — it's session-level overlay，no file edits needed。
:::

## Related Docs

- [Persistent Memory](./features/memory.md) — MEMORY.md、USER.md、`memory` tool、capacity limits、`write_approval`
- [Personality & SOUL.md](./features/personality.md) — SOUL.md content guidance、`/personality` presets、prompt stack
- [Context Files](./features/context-files.md) — AGENTS.md、`.hermes.md`、progressive discovery、security scanning
