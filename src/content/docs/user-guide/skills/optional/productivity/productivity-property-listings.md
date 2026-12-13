---
title: "Property Listings — 将房产与租赁房源呈现为桌面卡片"
sidebar_label: "Property Listings"
description: "Present property and rental listings as desktop cards"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Property Listings

将房产与租赁房源呈现为桌面卡片。

## 技能元数据

|        |                                                                                   |
| ------ | --------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/productivity/property-listings` 安装 |
| 路径   | `optional-skills/productivity/property-listings`                                  |
| 版本   | `0.1.0`                                                                           |
| 作者   | Teknium (teknium1), Hermes Agent                                                  |
| 许可证 | MIT                                                                               |
| 平台   | linux, macos, windows                                                             |
| 标签   | `property`、`rental`、`real-estate`、`listings`、`desktop`、`cards`               |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Property Listings Skill

将调研得到的房产作为可浏览的卡片呈现在 Hermes 桌面 transcript 中。这是展示配方，不是房源搜索服务，也不是投资估值。

## 何时使用

- 展示房产或租赁搜索结果、对比 shortlist、或重新排序房源。
- 跟进已展示的房源：继续用卡片以保持 shortlist 可比。
- 在桌面应用之外，用普通 Markdown 加 source links；其他客户端无需渲染 listing fences。

## 前置条件

- 用于原生卡片的 Hermes 桌面对话；后端可为本地或远程。
- 房源详情由用户提供，或通过本会话可用的 `web_search`、`web_extract` 或 browser tools 验证。
- 卡片格式化不需要额外 API key 或依赖。

## 如何运行

通过 Skills catalog 安装此可选技能，或用 `terminal`：

```text
hermes skills install official/productivity/property-listings
```

展示房源时用 `skill_view(name="property-listings")` 加载。安装不会 retrofit 正在运行的对话的技能索引；启动新对话以自动发现，或现在显式加载已安装的技能。

## 快速参考

发出 fenced code block，语言为 `listing`，body 为有效 JSON。用一个对象、对象数组，或 `{ "listings": [...] }` 做对比。

| 字段            | 形状与含义                                                                       |
| --------------- | -------------------------------------------------------------------------------- |
| `address`       | 必填的非空街道地址或房源 headline。                                              |
| `price`         | 含货币与租赁周期（如适用）的格式化字符串。                                       |
| `beds`, `baths` | 正数计数；未知值省略。                                                           |
| `size`          | 含单位的格式化面积。                                                             |
| `note`          | 为什么值得看。                                                                   |
| `facts`         | 简短的已验证 spec 或 amenities 数组。                                            |
| `catches`       | 看房前要验证的风险或问题数组。                                                   |
| `images`        | listing 顺序的直接 HTTPS 照片 URL；第一张为 hero。                               |
| `links`         | `{ "label": "Source", "url": "https://..." }` 详情页链接数组，不是搜索结果 URL。 |

## 流程

1. 收集 address、price、specs、photos 与 canonical detail URL。区分已验证事实与未知；不要编造价格、amenities 或 photo URL。
2. 将同一房源的 portal 镜像去重为一张卡片，保留有用的 source links。在周围 prose 中保留 source dates 与 availability caveat。
3. 展示的每个房源都发出 `listing` fence，包括 follow-ups 与 re-rankings。facts 保持简短，未解决问题放进 `catches`。
4. 发送前检查 JSON。这个虚构格式示例展示所有字段；用已验证的房源数据替换其值与示例 URL：

```listing
{
  "address": "12 Example Lane",
  "price": "$2,400/mo",
  "beds": 3,
  "baths": 2.5,
  "size": "1,600 sqft",
  "note": "Fits the requested space and budget.",
  "facts": ["12-month lease", "Covered parking"],
  "catches": ["Verify pet policy and total move-in fees"],
  "images": ["https://example.com/property/front.jpg", "https://example.com/property/kitchen.jpg"],
  "links": [{"label": "Listing details", "url": "https://example.com/property/12"}]
}
```

## 陷阱

- 卡片由收集的数据 author，不是从 listing URL 或嵌入的 portal 页 fetch。
- 稀疏卡片只需 address。省略未知字段而非用猜测填充。
- 用直接远程图片 URL，不是本地路径、data URL 或搜索结果页。过期或被拦截的图片会从 gallery 消失；文本与链接仍然重要。
- 一个 fence 最多 24 个房源、每房源 40 张图片、facts/catches/links 各 12 条。文本字段被 renderer 截断到 400 字符。
- malformed JSON 或没有 identity 的卡片回退为普通 code block。有效的卡片不证明底层 listing 当前或准确。

## 验证

- 每个展示的房源有 address 与已验证的 source link；未知显式。
- 桌面显示 address、price、specs、facts、catches、links 为原生卡片。
- 照片组成 gallery；选择照片打开 lightbox。三张或更多照片使用 hero-and-supporting-frames mosaic；额外照片在那里可浏览。
- 卡片渲染失败时，验证 fence language 与 JSON，然后保留含相同 facts 与 links 的可读 Markdown fallback。
