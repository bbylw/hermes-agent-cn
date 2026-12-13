---
sidebar_position: 8
title: "Backup & Transfer"
description: "Back up your whole agent, or replace a Hermes Cloud agent with it, from Settings"
---

# Backup & Transfer

Hermes Desktop（与 Webapp）中的 **Settings ▸ Backup & Transfer** 做两件事：

- **Back up** 保存整个 agent 到一个 file。
- **Transfer to Hermes Cloud** 用此 agent 替换你的 Hermes Cloud agents 之一。可 undo。

在 Hermes Cloud 自己 serve 的 Webapp 上，该 section 称为 **Backup**，只有 backup。那个 tab 本身已是 cloud agent。

## Back up

**Back up** 在 Settings 显示的 agent 上运行 [`hermes backup`](../reference/cli-commands.md#hermes-backup)，然后问保存 zip 的位置。zip 持有整个 Hermes home：所有 agents、memory、persona、skills、conversations、scheduled jobs、settings 与你的 keys/logins（`.env`、`auth.json`）。保持 private。恢复用 `hermes import <zip>`。

## Transfer to Hermes Cloud

1. 如果 section 要求，sign in to Nous Portal。然后它列出你的 Hermes Cloud agents。
2. 选要 replace 的 agent。
3. 阅读 what gets replaced 与 what the agent keeps，tick **I understand this replaces &lt;agent&gt;**，点击 **Replace &lt;agent&gt;**。

Hermes 检查 cloud agent 能 receive transfer（比此 feature 老的说需要 Hermes update），backup 此 agent，几 MB at a time 复制 backup 到 cloud agent，cloud agent 用 `hermes import --keep-host --messaging-off --routines-paused` restore。一旦 gateway 完成正在做的事，且 before it changes anything，cloud agent backup 自己。该 backup 是 undo point。**Cancel** 在 backing up 与 copying 时 available；一旦 restore 开始就不能 stop，所以 button 消失。

**What comes over：** memory、persona（SOUL.md）、skills、conversations、scheduled jobs、every agent、settings 与你的 API keys/logins（Nous Portal 除外）。它 replace agent：backup 没有的被移除。仅 cloud side 存在的 agent 保持原样。永远不移除：cloud agent 的 workspace 与 own dotfiles（`.ssh`、`.gitconfig`、`.config`）。

**What the cloud agent keeps：** 其 Nous Portal sign-in、model 与 provider、Hermes Cloud tools（web、images、voice）、dashboard sign-in 与 scheduler settings。Hermes Cloud set 这些 up，它们 there 已 work。

**Messaging bots**（Telegram、Discord、Slack…）带 tokens、allowlists 与 settings 过来，但在 cloud agent 上 switched off：bot token 一次只能被一个 running Hermes 使用，所以 this computer 继续 answering。done screen 命名 came over switched off 的 bots。ready 时在 **Messaging** page 切换：this computer off，cloud agent on。Undo 把 cloud agent 的 own bots put back as they were。

**Routines**（scheduled jobs）以 paused 到达 cloud agent，before it can run them，所以 each 仅在 this computer 继续 running。done screen 说 pause 了多少，when there were any。ready 时在 **Routines** page move each one：this computer pause，cloud agent resume。transfer paused 的 routine 在 there resume 时从 next scheduled time 开始；paused 期间 missed 的 runs 不 catch up。already paused 的 jobs stay paused 并 resume the way they always have。

done screen 上的 **Undo** 从 undo point restore cloud agent，并移除 transfer 添加的。如果 transfer part-way 失败，error screen 也提供 **Undo** 与 **Retry**；Undo 始终用 first undo point，taken before anything changed。**Start again** 回到 agent list。

**Signing in from the Webapp：** Webapp 用 this install's own Nous Portal sign-in（Settings ▸ Providers）。如果 browser 在 another computer，sign-in to cloud agent 结束于 that computer 无法 open 的 address；paste that address into section 显示的 field 以 finish。

**New cloud agent** 打开 Nous Portal，你在那里 create one。Hermes Desktop cannot create agents yet；`hermes cloud transfer --new` 可以（below）。

## From the command line

没有 screen 的 computer，如 VPS，`hermes cloud` over SSH 做相同 transfer。用 this install's Nous Portal sign-in。如果在 command 存在前 signed in，再 sign in 一次 `hermes auth add nous` 并 keep **Open, create and start your Hermes Cloud machines** ticked on Connect screen。

```bash
hermes cloud list                          # your Hermes Cloud agents
hermes cloud transfer                      # pick one to replace, or create a new one
hermes cloud transfer --agent my-agent     # replace this cloud agent
hermes cloud transfer --new my-agent       # create a cloud agent and move into it
hermes cloud undo --agent my-agent --archive <undo point>
```

What comes over 与 what the cloud agent keeps 与 above 相同：bots arrive switched off，routines arrive paused，cloud agent backs itself up first。command finish 时（或 restore part-way fails）打印 undo point 与 exact `hermes cloud undo` line。stopped 或 sleeping 的 cloud agent 先 started。`--new` 检查 Nous Portal 你的 team 能 create agent，说 per day cost，wait for new agent running before copying anything。`--yes` 跳过 confirmation，for scripts。

手动 instead：

```bash
hermes backup -o my-agent.zip                 # on this computer
# copy my-agent.zip to the cloud agent, then on it:
hermes import my-agent.zip --keep-host        # prints the undo point
hermes import <undo point> --force --keep-host   # undo
```

[`hermes import --keep-host`](../reference/cli-commands.md#--keep-host-replace-an-agent-but-keep-its-hosts-setup) 列出 exactly what it keeps。
