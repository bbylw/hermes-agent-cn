---
title: "Social Media Content Calendar — 规划多平台社交活动：从 brief 到发布"
sidebar_label: "Social Media Content Calendar"
description: "Plan multi-platform social campaigns: briefs to posting"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Social Media Content Calendar

规划多平台社交活动：从 brief 到发布。

## 技能元数据

|          |                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 —— 通过 `hermes skills install official/creative/social-media-content-calendar` 安装                              |
| 路径     | `optional-skills/creative/social-media-content-calendar`                                                               |
| 版本     | `0.1.0`                                                                                                                |
| 作者     | Ben Barclay (benbarclay), Hermes Agent                                                                                 |
| 许可证   | MIT                                                                                                                    |
| 平台     | linux, macos, windows                                                                                                  |
| 标签     | `Social-Media`、`Content-Calendar`、`Campaigns`、`Publishing`                                                          |
| 相关技能 | [`xurl`](../../bundled/social-media/social-media-xurl.md)、[`humanizer`](../../bundled/creative/creative-humanizer.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Social Media Content Calendar

规划跨选定社交平台的具体日历。本技能拥有活动结构、帖子 brief、渠道适配、审批与发布验证；平台技能如 `xurl` 拥有 API 命令。对没有连接器的平台，已验证的交接在已批准的草稿处结束——要说清楚，而不是声称已发布。

## 何时使用

- "建立下个月的社交日历。"
- "把这次发布转为 X、LinkedIn、Instagram 与 TikTok 的帖子。"
- "起草并安排活动。"
- "把这些文章/视频复用为社交内容。"

不适用于：单条一次性帖子（直接用平台技能）。

## 流程

### 1. 定义活动约束

记录目标、受众、offer/消息、平台、日期范围、节奏、语气、必含/禁止声明、链接、追踪约定、本地化与审批/发布权限。Done when 每条拟议帖子都有清晰的业务目的。

### 2. 盘点源材料

用 `read_file` 与 `web_extract` 收集已验证的产品事实、发布、文章、媒体、经许可的证言、品牌资产与关键日期。标记声明所有者与过期时间。Done when 不支持的声明与缺失资产可见。

### 3. 构建主题与日历槽位

创建平衡的组合，如教育、证明、产品、社区、事件、幕后与对话。考虑平台节奏与活动里程碑。Done when 日期、平台、主题与目标形成连贯的日历，而不是重复的跨平台帖子。

### 4. 写平台特定 brief

对每条帖子指定 hook、核心消息、格式、文案长度、CTA、链接、资产尺寸/内容、无障碍文本、标签/提及与成功指标。适配而非跨平台复制粘贴。Done when 创作者无需隐藏上下文即可产出资产。

### 5. 起草文案与资产

为语气加载 `humanizer`；需要资产时用 `image_generate` 工具生成视觉。保留事实声明与共享活动身份，同时尊重平台规范。Done when 每个日历槽位都有草稿文案与资产状态。

### 6. 运行编辑与风险审查

检查事实准确性、语气、重复、权利/许可、无障碍、披露、链接目的地、日期相关性与危机敏感性。标记 `draft`、`needs review` 或 `approved`；不要从 draft 发布。Done when 每条帖子都有处置与所有者。

### 7. 安排或交接

呈现审批批次。仅用可用平台技能（X 用 `xurl`）发布/安排已批准的帖子；对没有连接器的平台，交付已批准的包（文案、资产、时机）给用户的调度工具并把那些槽位标记为 handed-off 而非 published。对任何实际发布的，读回安排时间、账号、内容预览与提供商 post/job ID。Done when 日历反映每槽位已验证的发布或交接状态。

## 陷阱

- 每个平台相同文案。
- 用低价值重复帖子填满节奏。
- 发布未验证的指标、证言或未来声明。
- 把生成资产完成与已安排发布混淆。
- 对交接在草稿处结束的平台声称"已安排"。

## 验证

- [ ] 每条帖子追溯到活动目标与已验证的声明清单。
- [ ] 没有帖子从 `draft` 或 `needs review` 状态发布。
- [ ] 已发布槽位有提供商确认的 ID；已交接槽位按此标记。
- [ ] 任何发布前检查权利、许可与披露。
