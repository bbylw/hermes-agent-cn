---
title: "Pokemon Player — 通过 headless emulator + RAM reads 玩 Pokemon"
sidebar_label: "Pokemon Player"
description: "通过 headless emulator + RAM reads 玩 Pokemon"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Pokemon Player

通过 headless emulator + RAM reads 玩 Pokemon。

## Skill metadata

|           |                                                                                |
| --------- | ------------------------------------------------------------------------------ |
| Source    | Optional — install with `hermes skills install official/gaming/pokemon-player` |
| Path      | `optional-skills/gaming/pokemon-player`                                        |
| Version   | `1.0.0`                                                                        |
| Author    | Teknium (teknium1), Hermes Agent                                               |
| License   | MIT                                                                            |
| Platforms | linux, macos, windows                                                          |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Pokemon Player

通过 headless emulation 使用 `pokemon-agent` 包玩 Pokemon 游戏。

## When to Use

- 用户说 "play pokemon"、"start pokemon"、"pokemon game"
- 用户问 Pokemon Red、Blue、Yellow、FireRed 等
- 用户想看 AI 玩 Pokemon
- 用户引用 ROM 文件（.gb、.gbc、.gba）

## Startup Procedure

### 1. First-time setup (clone, venv, install)

Repo 是 GitHub 上的 NousResearch/pokemon-agent。Clone 它，然后设置 Python 3.10+ virtual environment。用 uv（speed 首选）创建 venv 并以 editable mode 安装包加上 pyboy extra。若 uv 不可用，fallback 到 python -m venv + pip。

若 checkout 已存在（例如 ~/pokemon-agent 且 venv ready），只需 cd there 并 source .venv/bin/activate，而不是 recloning。

你还需要 ROM 文件。问用户 theirs（previous setup 可能已有 one at roms/pokemon_red.gb inside the checkout）。NEVER 下载或提供 ROM 文件 —— 总是问用户。

### 2. Start the game server

从 pokemon-agent 目录内且 venv activated，运行 pokemon-agent serve with --rom 指向 ROM 和 --port 9876。用 & 在后台运行。要从 saved game resume，加 --load-state with save name。等 4 秒 startup，然后用 GET /health 验证。

### 3. Set up live dashboard for user to watch

用 SSH reverse tunnel via localhost.run 让用户在 browser 查看 dashboard。用 ssh，forward local port 9876 到 remote port 80 on the keyless localhost.run endpoint（ssh -R 80:localhost:9876 ssh://nokey@localhost.run）。Redirect output 到 log file，等 10 秒，然后 search_files log 找 .lhr.life URL。给用户 URL with /dashboard/ appended。tunnel URL 每次变化 —— 重启时给用户 new one。

## Save and Load

### When to save

- 每 15-20 turns gameplay
- gym battles、rival encounters 或 risky fights 前 ALWAYS
- 进入 new town 或 dungeon 前
- 任何你不确定的动作前

### How to save

POST /save with descriptive name。好例子：before_brock、route1_start、mt_moon_entrance、got_cut

### How to load

POST /load with save name。

### List available saves

GET /saves 返回所有 saved states。

### Loading on server startup

启动 server 时用 --load-state flag auto-load a save。这比 startup 后 via API load 更快。

## The Gameplay Loop

### Step 1: OBSERVE — check state AND take a screenshot

GET /state for position、HP、battle、dialog。GET /screenshot 并保存到 ~/.hermes/cache/scratch/pokemon.png，然后用 vision_analyze。Always do BOTH — RAM state gives numbers，vision gives spatial awareness。

### Step 2: ORIENT

- Dialog/text on screen → advance it
- In battle → fight or run
- Party hurt → head to Pokemon Center
- Near objective → navigate carefully

### Step 3: DECIDE

Priority: dialog > battle > heal > story objective > training > explore

### Step 4: ACT — move 2-4 steps max, then re-check

POST /action with a SHORT action list（2-4 actions，不是 10-15）。

### Step 5: VERIFY — screenshot after every move sequence

move sequence 后 take screenshot 并用 vision_analyze 确认你 moved where intended。这是 MOST IMPORTANT step。Without vision 你会 get lost。

### Step 6: RECORD progress to memory with PKM: prefix

### Step 7: SAVE periodically

## Action Reference

- press_a — confirm, talk, select
- press_b — cancel, close menu
- press_start — open game menu
- walk_up/down/left/right — move one tile
- hold_b_N — hold B for N frames（use for speeding through text）
- wait_60 — wait about 1 second（60 frames）
- a_until_dialog_end — press A repeatedly until dialog clears

## Critical Tips from Experience

### USE VISION CONSTANTLY

- 每 2-4 movement steps take screenshot
- RAM state 告诉你 position 和 HP 但 NOT what is around you
- Ledges、fences、signs、building doors、NPCs —— 只 via screenshot visible
- Ask vision model specific questions："what is one tile north of me?"
- When stuck，always screenshot before trying random directions

### Warp Transitions Need Extra Wait Time

walking through a door or stairs 时 screen fades to black during map transition。你 MUST wait for it to complete。任何 door/stair warp 后加 2-3 wait_60 actions。Without waiting，position reads as stale 你会 think you are still in old map。

### Building Exit Trap

exit building 时你 appear directly IN FRONT of door。若你 walk north，你 go right back inside。ALWAYS sidestep first by walking left or right 2 tiles，然后 proceed in intended direction。

### Dialog Handling

Gen 1 text scrolls slowly letter-by-letter。To speed through dialog，hold B for 120 frames then press A。Repeat as needed。Holding B makes text display at max speed。Then press A to advance to next line。a_until_dialog_end action checks RAM dialog flag，但 this flag does not catch ALL text states。若 dialog seems stuck，use manual hold_b + press_a pattern instead 并 via screenshot verify。

### Ledges Are One-Way

Ledges（small cliff edges）只能 jumped DOWN（south），never climbed UP（north）。若 blocked by ledge going north，你必须 go left or right to find gap around it。Use vision identify which direction gap is。Ask vision model explicitly。

### Navigation Strategy

- Move 2-4 steps at a time，然后 screenshot check position
- 进入 new area 时 screenshot immediately to orient
- Ask vision model "which direction to [destination]?"
- If stuck for 3+ attempts，screenshot 并 completely re-evaluate
- Do not spam 10-15 movements — you will overshoot or get stuck

### Running from Wild Battles

battle menu 上 RUN is bottom-right。To reach it from default cursor position（FIGHT, top-left）：press down then right to move cursor to RUN，then press A。Wrap with hold_b to speed through text/animations。

### Battling (FIGHT)

battle menu FIGHT is top-left（default cursor position）。Press A to enter move selection，A again to use first move。Then hold B to speed through attack animations and text。

## Battle Strategy

### Decision Tree

1. Want to catch? → Weaken then throw Poke Ball
2. Wild you don't need? → RUN
3. Type advantage? → Use super-effective move
4. No advantage? → Use strongest STAB move
5. Low HP? → Switch or use Potion

### Gen 1 Type Chart (key matchups)

- Water beats Fire, Ground, Rock
- Fire beats Grass, Bug, Ice
- Grass beats Water, Ground, Rock
- Electric beats Water, Flying
- Ground beats Fire, Electric, Rock, Poison
- Psychic beats Fighting, Poison（dominant in Gen 1!）

### Gen 1 Quirks

- Special stat = both offense AND defense for special moves
- Psychic type is overpowered（Ghost moves bugged）
- Critical hits based on Speed stat
- Wrap/Bind prevent opponent from acting
- Focus Energy bug：REDUCES crit rate instead of raising it

## Memory Conventions

| Prefix        | Purpose              | Example                          |
| ------------- | -------------------- | -------------------------------- |
| PKM:OBJECTIVE | Current goal         | Get Parcel from Viridian Mart    |
| PKM:MAP       | Navigation knowledge | Viridian: mart is northeast      |
| PKM:STRATEGY  | Battle/team plans    | Need Grass type before Misty     |
| PKM:PROGRESS  | Milestone tracker    | Beat rival, heading to Viridian  |
| PKM:STUCK     | Stuck situations     | Ledge at y=28 go right to bypass |
| PKM:TEAM      | Team notes           | Squirtle Lv6, Tackle + Tail Whip |

## Progression Milestones

- Choose starter
- Deliver Parcel from Viridian Mart, receive Pokedex
- Boulder Badge — Brock (Rock) → use Water/Grass
- Cascade Badge — Misty (Water) → use Grass/Electric
- Thunder Badge — Lt. Surge (Electric) → use Ground
- Rainbow Badge — Erika (Grass) → use Fire/Ice/Flying
- Soul Badge — Koga (Poison) → use Ground/Psychic
- Marsh Badge — Sabrina (Psychic) → hardest gym
- Volcano Badge — Blaine (Fire) → use Water/Ground
- Earth Badge — Giovanni (Ground) → use Water/Grass/Ice
- Elite Four → Champion!

## Stopping Play

1. 用 descriptive name via POST /save save game
2. 用 PKM:PROGRESS 更新 memory
3. 告诉用户："Game saved as [name]! Say 'play pokemon' to resume."
4. Kill server 和 tunnel background processes

## Pitfalls

- NEVER 下载或提供 ROM files
- Do NOT send more than 4-5 actions without checking vision
- Always sidestep after exiting buildings before going north
- Always add wait_60 x2-3 after door/stair warps
- Dialog detection via RAM is unreliable — verify with screenshots
- Save BEFORE risky encounters
- tunnel URL 每次 restart 变化
