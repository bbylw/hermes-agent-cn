---
title: "Setup Wizard Generator — 生成一个 bash wizard 引导 human 通过 manual setup"
sidebar_label: "Setup Wizard Generator"
description: "Generate a bash wizard guiding a human through manual setup"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Setup Wizard Generator

生成一个 bash wizard 引导 human 通过 manual setup。

## 技能元数据

|        |                                                                                                     |
| ------ | --------------------------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/devops/setup-wizard-generator` 安装                    |
| 路径   | `optional-skills/devops/setup-wizard-generator`                                                     |
| 版本   | `1.0.0`                                                                                             |
| 作者   | Matt Pocock (mattpocock/skills, wizard) + Hermes Agent                                              |
| 许可证 | MIT                                                                                                 |
| 平台   | linux, macos                                                                                        |
| 标签   | `wizard`、`setup`、`onboarding`、`credentials`、`secrets`、`migration`、`bash`、`human-in-the-loop` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Setup Wizard Generator

生成交互式 bash **wizard**：一个 script，step by step 引导 human 通过 manual procedure，手动做 tedious 且每次 re-explain 也 tedious。它打开每个 URL，说 exactly 要 click 与 copy 的内容，capture values，写到 where they belong（`.env`、GitHub secrets），每 stage confirm，并显示 how many stages left。

Ported from mattpocock/skills 的 MIT-licensed `wizard` skill。

## When to Use

- Provisioning infrastructure 或 third-party services（Stripe、Supabase、DNS、OAuth apps），仅 human 能 click through dashboard
- 设置 credentials、CI secrets 或 repo variables
- 有 irreversible human-gated steps 的 one-off migrations 或 cutovers
- 任何 user 将 hand 给 teammate 运行的 procedure

Do NOT use for agent 能自己 perform 的 steps——直接做。

## Prerequisites

- `bash`；`gh` CLI 仅当 stages 写 GitHub secrets/variables
- library template：此 skill 目录中的 `templates/template.sh`

## Procedure

### 1. Scope the procedure

弄清 human 必须 take 的每个 manual step 与 along the way capture 的每个 value。先读 repo，don't ask cold：

- Setup：`.env`、`.env.example`、`README`、`docker-compose*`、framework config 与 `.github/workflows/*`（每个 `secrets.*` / `vars.*` reference 是 wizard 必须 produce 的 value）。
- Migration/cutover：current state、target state 与 between them 的 irreversible actions。

向 user 显示 ordered stage list 与 each produces 的 values；他们可 add、drop 或 reorder。Done when 每 stage 按 order named，且 for each captured value，你知道 (a) human 在哪里 get 它，(b) 写到哪里（`.env`、GitHub secret、both 或 nowhere），(c) 是否 secret（hidden entry）或 public。

### 2. Map each stage's journey

for each stage，写 human follow 的 precise path：打开哪个 URL、there 做什么、value 显示在哪——例如 "Dashboard → Developers → API keys → Reveal test key → copy"。不知道 current UI 或 exact command 时，say so 并 check docs 或 ask——永远不要 invent 可能不存在的 steps。

### 3. Author the wizard

复制 `templates/template.sh`（此 skill 目录）到 target path。用一个 `stage` per step 替换 example stage，按 dependency order。设 `TOTAL_STAGES` 为写 stage 的数量。

Library helpers：`stage`、`say`/`step`/`note`/`warn`、`open_url`、`ask`/`ask_secret`、`write_env`、`set_secret`/`set_var`、`pause`/`confirm`、`banner`、`finish`。`STAGES` marker 以上的 library 在每个 wizard 中 identical——never hand-edit；that consistency 是 the point。

Hold template 设的 bar：ask value 前 open URL，secret 用 `ask_secret`，persisted value 用 `write_env`，仅 CI 实际需要的用 `set_secret`，irreversible 前 `confirm`。每个 `stage` clears screen——keep one focused task per stage so human 需要的 nothing scrolls away。

wizard 默认 ephemeral：保存到 scratch 或 `scripts/` path，job done 时 delete。仅当 user 想 repo 中 repeatable setup path 时 commit。

### 4. Verify and hand off

- `bash -n <script>`；有 shellcheck 跑它；`chmod +x <script>`。
- Do NOT 自己 end-to-end run：它打开 browsers 并 blocks on human input。statically trace：step 1 的每个 value captured 且 lands where step 1 said，每个 `set_secret` name exactly matches CI 的 `secrets.*` reference。
- 告诉 user 如何 run。repeatable 时 commit 并 link README。

## Pitfalls

1. **编辑 library section。** `STAGES` marker 以上 everything 是 wizard library；仅 author below it。
2. **Inventing dashboard paths。** third-party UIs drift。 unsure click path 时，verify against current docs 或 flag approximate。
3. **`set_secret` for values CI 不用。** 仅 push to GitHub secrets what workflow actually references。
4. **自己 run wizard。** 它 blocks on human input；static tracing 加 `bash -n` 是 verification。
5. **One mega-stage。** screen clearing per stage 意味着 long stage scrolls critical instructions away；split 它。

## Verification

- [ ] Stage list 在 authoring 前与 user confirmed
- [ ] `bash -n` passes；script executable
- [ ] 每个 captured value traced 到 declared destination
- [ ] 每个 `set_secret` name matches CI `secrets.*` reference
- [ ] Library section untouched from template
