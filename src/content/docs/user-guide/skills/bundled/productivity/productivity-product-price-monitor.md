---
title: "Product Price Monitor — 监控产品、航班或列表价格；目标价提醒"
sidebar_label: "Product Price Monitor"
description: "Watch product, flight, or listing prices; alert on target"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Product Price Monitor

监控产品、航班或列表价格；目标价提醒。

## 技能元数据

|          |                                                           |
| -------- | --------------------------------------------------------- |
| 来源     | 捆绑（默认安装）                                          |
| 路径     | `skills/productivity/product-price-monitor`               |
| 版本     | `0.1.0`                                                   |
| 作者     | Ben Barclay (benbarclay), Hermes Agent                    |
| 许可证   | MIT                                                       |
| 平台     | linux, macos, windows                                     |
| 标签     | `Prices`、`Availability`、`Shopping`、`Travel`、`Alerts`  |
| 相关技能 | [`maps`](../../bundled/productivity/productivity-maps.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Product Price Monitor

监控具体的可购物品，并对规范化全包价或可用性条件提醒。显式处理变体、税费、费用、货币、库存、取消条款与重复提醒。设置在前台运行一次；循环检查作为 `cronjob` tick 运行（`price-watch` automation blueprint 脚手架它）。

## 何时使用

- "这个笔记本降到 $1,000 以下时提醒我。"
- "监控这些航班的低于 $500 的票价。"
- "这个酒店有可退款房间时告诉我。"
- "追踪票务/列表可用性。"
- 现有价格监控的 cron tick 触发（步骤 4-6）。

不适用于：一次性"这个现在多少钱"查询（直接用 `web_search`/`web_extract`）。

## 流程 —— 设置（前台，一次）

### 1. 定义确切物品

记录来源 URL/提供商、可用的产品/列表 ID、变体、数量、位置、日期、旅行者/客人、会员/登录假设、条件、卖家与可接受替代。Done when 两个变体不会混淆。

### 2. 定义提醒条件

指定货币、全包 vs 税前价、最高价、可用性/库存规则、运费、可退款性、舱位/房型/票类、冷却期与通知目的地。Done when 合成示例有确定性提醒决策。

### 3. 建立实时基线，然后调度

用 `web_extract` 或 `browser_exec` 获取有界实时结果，记录检索时间、来源价、费用/税、可用性与条款。在一次前台抓取成功前不要调度。把 watch contract（物品、条件、基线观察）写入状态文件 `~/.hermes/price-watches/<watch-slug>.json`，然后创建 job：

```
cronjob(action="create",
        schedule="every 6h",
        prompt="Load the product-price-monitor skill and run the tick for the watch contract at ~/.hermes/price-watches/<watch-slug>.json.",
        deliver=<user's destination>)
```

选一个尊重 rate limit 与站点条款的节奏。Done when 基线匹配确切物品 contract 且 job 存在。

## 流程 —— Tick（每次调度运行）

### 4. 抓取与规范化

重新抓取来源。仅用带时间戳的汇率转换货币，保留来源货币。分离 base price、强制费用、运费/税、total 与 availability。排除 volatile 页面元数据。失败的抓取意味着未知状态：报告或跳过，但绝不把错误页覆盖最后的好观察。Done when 观察可与基线比较或显式标记失败。

### 5. 比较与抑制重复

在阈值进入、合格可用性、显著更低价格或恢复时提醒（按请求）。在状态文件存储最后的好观察与最后的提醒 fingerprint。重放相同 offer 不发送第二条提醒；尊重冷却期。Done when 提醒决策对存储状态确定性。

### 6. 投递或静默

条件满足时，提醒包含：确切物品/变体、观察到的全包价与来源货币、可用性/条款、阈值、检索时间戳、来源链接与重要不确定性。绝不声称库存已保留。无合格条件时静默——除非请求了定期 all-clear，否则无"仍在监控"噪音。Done when 状态文件反映本次运行。

## 陷阱

- 把基础票价与全包阈值比较。
- 对错误的尺寸、卖家、舱位、日期或房型条款提醒。
- 把最后已知好值覆盖为错误页。
- 轮询激进到触发封禁或违反站点条款。
- 在单次前台抓取成功前调度。

## 验证

- [ ] watch contract 固定物品，使两个变体不会混淆。
- [ ] 创建 job 前一次前台抓取成功。
- [ ] 提醒决策从状态文件确定性重放；重复被抑制。
- [ ] 失败抓取从不替换最后已知好状态。
- [ ] 提醒携带全包价、来源货币、时间戳与来源链接。
