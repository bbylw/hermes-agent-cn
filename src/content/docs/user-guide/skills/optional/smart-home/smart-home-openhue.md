---
title: "Openhue — 通过 OpenHue CLI 控制 Philips Hue 灯光、场景、房间"
sidebar_label: "Openhue"
description: "通过 OpenHue CLI 控制 Philips Hue 灯光、场景、房间"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Openhue

通过 OpenHue CLI 控制 Philips Hue 灯光、场景、房间。

## 技能元数据

|        |                                                                       |
| ------ | --------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/smart-home/openhue` 安装 |
| 路径   | `optional-skills/smart-home/openhue`                                  |
| 版本   | `1.0.1`                                                               |
| 作者   | community                                                             |
| 许可证 | MIT                                                                   |
| 平台   | linux, macos, windows                                                 |
| 标签   | `Smart-Home`、`Hue`、`Lights`、`IoT`、`Automation`                    |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# OpenHue CLI

通过 Hue Bridge 从终端控制 Philips Hue 灯光和场景。

## 前置条件

```bash
# Linux（预编译二进制 —— 发行版提供 tarball，不是裸二进制）
curl -sL "https://github.com/openhue/openhue-cli/releases/latest/download/openhue_Linux_x86_64.tar.gz" \
  | tar -xz -C ~/.hermes/cache/scratch openhue \
  && install -m 0755 ~/.hermes/cache/scratch/openhue ~/.local/bin/openhue
# （ARM64 请使用 openhue_Linux_arm64.tar.gz）

# macOS
brew install openhue/cli/openhue-cli
```

首次运行需要按压 Hue Bridge 上的按钮完成配对。Bridge 必须与运行 Hermes 的机器在同一个本地网络。

## 何时使用

- "开关灯"
- "调暗客厅灯光"
- "设置场景"或"观影模式"
- 控制特定的 Hue 房间、区域或单个灯泡
- 调整亮度、颜色或色温

## 常用命令

### 列出资源

```bash
openhue get light       # 列出所有灯光
openhue get room        # 列出所有房间
openhue get scene       # 列出所有场景
```

### 控制灯光

```bash
# 开关
openhue set light "Bedroom Lamp" --on
openhue set light "Bedroom Lamp" --off

# 亮度（0-100）
openhue set light "Bedroom Lamp" --on --brightness 50

# 色温（暖到冷：153-500 mirek）
openhue set light "Bedroom Lamp" --on --temperature 300

# 颜色（按名称或十六进制）
openhue set light "Bedroom Lamp" --on --color red
openhue set light "Bedroom Lamp" --on --rgb "#FF5500"
```

### 控制房间

```bash
# 关闭整个房间
openhue set room "Bedroom" --off

# 设置房间亮度
openhue set room "Bedroom" --on --brightness 30
```

### 场景

```bash
openhue set scene "Relax" --room "Bedroom"
openhue set scene "Concentrate" --room "Office"
```

## 快速预设

```bash
# 睡前模式（昏暗暖光）
openhue set room "Bedroom" --on --brightness 20 --temperature 450

# 工作模式（明亮冷光）
openhue set room "Office" --on --brightness 100 --temperature 250

# 观影模式（昏暗）
openhue set room "Living Room" --on --brightness 10

# 全部关闭
openhue set room "Bedroom" --off
openhue set room "Office" --off
openhue set room "Living Room" --off
```

## 注意事项

- Bridge 必须与运行 Hermes 的机器在同一个本地网络
- 首次运行需要物理按压 Hue Bridge 上的按钮完成授权
- 颜色仅支持支持颜色的灯泡（不支持仅白光型号）
- 灯光和房间名称区分大小写——用 `openhue get light` 确认准确名称
- 配合 cron 任务可实现定时照明（例如 bedtime 调暗、wake 调亮）
