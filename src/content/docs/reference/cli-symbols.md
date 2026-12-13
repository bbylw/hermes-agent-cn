---
title: "CLI Symbols Glossary"
description: "What every symbol in the Hermes terminal UI means — transcript markers, status-bar badges, overlay glyphs, and approval prompts."
---

# CLI Symbols Glossary

Hermes terminal interfaces 说一种 compact visual language：dots、chevrons、braille spinners 与 status glyphs。这页是 decoder ring。它 covers [TUI](../user-guide/tui.mdx)（most of these render there）并 notes 与 [Classic CLI](../user-guide/cli.mdx) 共享的 pieces。

:::note[Skins can restyle some of these]
下面标 _themeable_ 的 glyphs 是 brand defaults——[skin](../user-guide/features/skins.md) 可 override 它们（例如 `tool_prefix` 与 prompt symbol）。其他 fixed in renderer。
:::

## Transcript symbols

agent 工作时 conversation flow 中 what you see。

| Symbol          | Meaning                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| `❯`             | Input prompt — 你 type 的地方。_Themeable_（skins set own prompt symbol）。                            |
| `●`             | 一个 tool call。bullet precede tool name 与其 arguments。                                              |
| `┊`             | 与 tool lines 一起显示的 Tool-activity rail。_Themeable_（`tool_prefix`）。                            |
| `✓` / `✗`       | Tool result：succeeded / failed。append to end of completed tool line。                                |
| `▸` / `▾`       | Collapsed / expanded section chevron（thinking、tools、subagents、banner sections）。Click to toggle。 |
| `▍`             | Streaming cursor — blinks while model 仍在 emitting text。                                             |
| `│` `├─` `└─`   | Tree rails — connect parent（delegation、journey）到 child entries；`└─` marks last child。            |
| `◈`             | Display-only timeline event（session notices rendered inline，not user messages）。                    |
| `◇`             | injected reference block，例如 `◇ Reference 1/2 — <label>`。                                           |
| `↳`             | sticky prompt — echoes 用户消息 agent 当前正在 work on。                                               |
| `☐` / `☑` / `•` | Markdown task-list items（open / done）与 plain list bullets。                                         |
| `▶`             | collapsed `<details>` summary inside rendered markdown。                                               |

## Status-bar symbols

TUI 底部的 single line。Segments 仅 relevant 时出现，narrow terminals 上 first drop off。

| Symbol                             | Meaning                                                                                                               |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `⠋⠙⠹…` (braille patterns)          | Busy spinner。Thinking 与 tool phases 用 different braille animation sets。                                           |
| `☤ 🌀 🤔 ✨ 🍵 🔮`                 | `emoji` busy-indicator style 的 frames（`/statusbar indicator emoji`）。default style instead rotates kaomoji faces。 |
| <code>&#124; / - &#92;</code>      | `ascii` busy-indicator style 的 frames。                                                                              |
| `⏱`                                | turn runs 时 per-prompt elapsed time，例如 `⏱ 12s/3m 45s`（turn time / session time）。                               |
| `⏲`                                | 同一 timer，turn 完成后 frozen。                                                                                      |
| `cmp N`                            | session 已 auto-compressed N 次。                                                                                     |
| `▶ N`                              | N `/bg` tasks 当前 running。                                                                                          |
| `⚠ YOLO`                           | YOLO mode on（auto-approval）。也 shown in startup banner。                                                           |
| `⛓ N`                              | N subagents 当前 active。                                                                                             |
| `↩ resumes when subagent finishes` | reassurance shown while 你 idle 但 delegated work 仍在 in flight——result 自动 returns。                               |
| `● REC`                            | Voice mode recording。                                                                                                |
| `◉ STT`                            | Voice recording stopped；speech-to-text transcribing。                                                                |
| `◉ focus`                          | Focus view on（reduced output）。pinned so it never drops off narrow terminal。                                       |
| `♥`                                | Affection flash — Hermes noticed 你 being nice to it。                                                                |
| `⚡` / `🔋`                        | Battery indicator（opt-in）：plugged in / on battery，with percentage。                                               |
| `N bg`                             | N background terminal processes tracked in this session。                                                             |
| `N live sessions`                  | 此 process 中 open TUI sessions — click to open session switcher。                                                    |

## Notices

Short-lived status-bar notices 带 own leading glyph，按 severity 设置：

| Symbol | Meaning                                    |
| ------ | ------------------------------------------ |
| `✓`    | Success notice。                           |
| `•`    | Informational notice。                     |
| `⚠`    | Warning（also used for credit warnings）。 |
| `✕`    | Error notice。                             |

## Approval and confirmation prompts

| Symbol                | Meaning                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| `⚠ approval required` | tool 想跑需要你 explicit yes 的 something（bordered panel with command preview）。 |
| `⚠` / `?`             | Confirmation dialog title：dangerous action / ordinary question。                  |
| `🔐`                  | Sudo password prompt（input masked）。                                             |
| `🔑`                  | Credential/secret input prompt（input masked）。                                   |

## Subagents overlay (`/agents`)

| Symbol     | Meaning                                               |
| ---------- | ----------------------------------------------------- |
| `●`        | Subagent running。                                    |
| `○`        | Queued。                                              |
| `✓`        | Completed。                                           |
| `■`        | Interrupted。                                         |
| `✗`        | Failed。                                              |
| `⌛`       | Timed out。                                           |
| `⚠`        | Errored。                                             |
| `⚡N`      | N currently-active agents in a rollup row。           |
| `▁▂▃▄▅▆▇█` | Activity sparkline — recent event volume per branch。 |

## Session switcher (`Ctrl+X`)

| Symbol    | Meaning                                    |
| --------- | ------------------------------------------ |
| `✓`       | Session idle。                             |
| `…`       | Starting。                                 |
| `?`       | Waiting for input。                        |
| `▶`       | Working。                                  |
| `✎ draft` | 该 session 的 composer 持有 unsent draft。 |

## Pickers and hubs

| Symbol                  | Meaning                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `▸`                     | Current selection row（model picker and friends）。                                                |
| `*`                     | currently-active model / provider。                                                                |
| `●` / `○`               | Provider authenticated / not authenticated（model picker）；plugin state fallback（plugins hub）。 |
| `✓` / `✗`               | Plugin enabled / disabled（plugins hub）。                                                         |
| `↑ N more` / `↓ N more` | More rows above/below visible window of a list。                                                   |
| `┃`                     | Scrollbar thumb on scrollable overlays。                                                           |

## Goals

Goal lifecycle notices（来自 [goals](../user-guide/features/goals.md)）lead with state：

| Symbol | Meaning                                             |
| ------ | --------------------------------------------------- |
| `✓`    | Goal complete。                                     |
| `↻`    | Goal continuing — another iteration was scheduled。 |
| `⏸`    | Goal paused。                                       |

## See also

- [TUI](../user-guide/tui.mdx) — status line、details modes、busy-indicator styles
- [Classic CLI](../user-guide/cli.mdx) — shared keybindings 与 slash commands
- [Skins & Themes](../user-guide/features/skins.md) — which glyphs 与 colors 你能 customize
