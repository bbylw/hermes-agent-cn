---
title: "Songsee — 通过 CLI 生成音频频谱图/特征（mel、chroma、MFCC）"
sidebar_label: "Songsee"
description: "通过 CLI 生成音频频谱图/特征（mel、chroma、MFCC）"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Songsee

通过 CLI 生成音频频谱图/特征（mel、chroma、MFCC）。

## 技能元数据

|        |                                                                  |
| ------ | ---------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/media/songsee` 安装 |
| 路径   | `optional-skills/media/songsee`                                  |
| 版本   | `1.0.0`                                                          |
| 作者   | community                                                        |
| 许可证 | MIT                                                              |
| 平台   | linux, macos, windows                                            |
| 标签   | `Audio`、`Visualization`、`Spectrogram`、`Music`、`Analysis`     |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# songsee

从音频文件生成频谱图和多面板音频特征可视化。

## 前置条件

需要 [Go](https://go.dev/doc/install)：

```bash
go install github.com/steipete/songsee/cmd/songsee@latest
```

可选：`ffmpeg`，用于支持 WAV/MP3 之外的格式。

## 快速开始

```bash
# 基础频谱图
songsee track.mp3

# 保存到指定文件
songsee track.mp3 -o spectrogram.png

# 多面板可视化网格
songsee track.mp3 --viz spectrogram,mel,chroma,hpss,selfsim,loudness,tempogram,mfcc,flux

# 时间切片（从 12.5 秒开始，时长 8 秒）
songsee track.mp3 --start 12.5 --duration 8 -o slice.jpg

# 从标准输入
cat track.mp3 | songsee - --format png -o out.png
```

## 可视化类型

使用 `--viz` 传入逗号分隔的值：

| 类型          | 描述                 |
| ------------- | -------------------- |
| `spectrogram` | 标准频率频谱图       |
| `mel`         | Mel 尺度频谱图       |
| `chroma`      | 音高类别分布         |
| `hpss`        | 谐波/打击乐分离      |
| `selfsim`     | 自相似矩阵           |
| `loudness`    | 随时间变化的响度     |
| `tempogram`   | 节奏估计             |
| `mfcc`        | Mel 频率倒谱系数     |
| `flux`        | 频谱通量（起音检测） |

多个 `--viz` 类型会渲染为单张图片中的网格。

## 常用标志

| 标志                        | 描述                                                       |
| --------------------------- | ---------------------------------------------------------- |
| `--viz`                     | 可视化类型（逗号分隔）                                     |
| `--style`                   | 配色方案：`classic`、`magma`、`inferno`、`viridis`、`gray` |
| `--width` / `--height`      | 输出图片尺寸                                               |
| `--window` / `--hop`        | FFT 窗口与步长                                             |
| `--min-freq` / `--max-freq` | 频率范围过滤                                               |
| `--start` / `--duration`    | 音频时间切片                                               |
| `--format`                  | 输出格式：`jpg` 或 `png`                                   |
| `-o`                        | 输出文件路径                                               |

## 注意事项

- WAV 和 MP3 原生解码；其他格式需要 `ffmpeg`
- 输出图片可配合 `vision_analyze` 进行自动化音频分析
- 适用于比较音频输出、调试合成或记录音频处理流程
