---
title: "像素画 — 复古时代调色板像素画（NES、Game Boy、PICO-8）"
sidebar_label: "像素画"
description: "复古时代调色板像素画（NES、Game Boy、PICO-8）"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# 像素画

使用时代特色调色板（NES、Game Boy、PICO-8）生成像素画。

## 技能元数据

|          |                                                                                        |
| -------- | -------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/creative/pixel-art` 安装                   |
| 路径     | `optional-skills/creative/pixel-art`                                                   |
| 版本     | `2.0.0`                                                                                |
| 作者     | dodo-reach                                                                             |
| 许可证   | MIT                                                                                    |
| 支持平台 | linux, macos, windows                                                                  |
| 标签     | `creative`, `pixel-art`, `arcade`, `snes`, `nes`, `gameboy`, `retro`, `image`, `video` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 像素画

将任意图像转换为复古像素画，并可选择为其添加符合时代风格的动态特效（如雨景、萤火虫、雪花、余烬），生成短视频 MP4 或 GIF。

本技能附带两个脚本：

- `scripts/pixel_art.py` — 照片 → 像素画 PNG（Floyd-Steinberg 抖动算法）
- `scripts/pixel_art_video.py` — 像素画 PNG → 动态 MP4（+ 可选 GIF）

两个脚本均可作为模块导入或直接运行。预设模式可在需要精确还原时代色彩时对齐硬件调色板（NES、Game Boy、PICO-8 等），也可使用自适应 N 色量化来呈现街机/SNES 风格。

## 适用场景

- 用户希望将源图像转换为复古像素画
- 用户指定要求 NES / Game Boy / PICO-8 / C64 / 街机 / SNES 风格
- 用户希望制作循环播放的短动画（如雨夜、星空、雪景等）
- 海报、专辑封面、社交媒体配图、游戏精灵（Sprite）、角色、头像

## 工作流

在生成之前，请先与用户确认风格。不同预设生成的画面效果差异很大，重新生成的成本较高。

### 第 1 步 — 提供风格选项

调用 `clarify` 提供 4 个具有代表性的预设选项。请根据用户的需求挑选合适的选项，不要把全部 14 种预设一股脑都列出来。

当用户意图尚不明确时的默认菜单：

```python
clarify(
    question="Which pixel-art style do you want?",
    choices=[
        "arcade — bold, chunky 80s cabinet feel (16 colors, 8px)",
        "nes — Nintendo 8-bit hardware palette (54 colors, 8px)",
        "gameboy — 4-shade green Game Boy DMG",
        "snes — cleaner 16-bit look (32 colors, 4px)",
    ],
)
```

当用户已经指定了时代风格（例如“80 年代街机”、“Gameboy”）时，跳过 `clarify`，直接使用对应的预设。

### 第 2 步 — 提供动画选项（可选）

如果用户要求生成视频/GIF，或画面加上动态效果会更出彩，请询问要使用哪种场景：

```python
clarify(
    question="Want to animate it? Pick a scene or skip.",
    choices=[
        "night — stars + fireflies + leaves",
        "urban — rain + neon pulse",
        "snow — falling snowflakes",
        "skip — just the image",
    ],
)
```

切勿连续调用 `clarify` 超过两次：一次用于确认风格，若有动画需求再用一次确认场景。如果用户在消息中已经明确指定了风格和场景，则完全跳过 `clarify`。

### 第 3 步 — 生成图像与动画

先运行 `pixel_art()`；如果用户请求了动画效果，再将输出结果传入 `pixel_art_video()` 继续处理。

## 预设目录

| 预设             | 时代/风格        | 调色板       | 像素块 | 适用场景                   |
| ---------------- | ---------------- | ------------ | ------ | -------------------------- |
| `arcade`         | 80 年代街机      | 自适应 16 色 | 8px    | 粗犷海报、主视觉图         |
| `snes`           | 16 位主机        | 自适应 32 色 | 4px    | 角色立绘、精细场景         |
| `nes`            | 8 位主机         | NES（54 色） | 8px    | 纯正 NES 视觉风格          |
| `gameboy`        | DMG 掌机         | 4 阶绿色     | 8px    | 单色绿屏 Game Boy          |
| `gameboy_pocket` | Pocket 掌机      | 4 阶灰度     | 8px    | 黑白灰屏 GB Pocket         |
| `pico8`          | PICO-8           | 固定 16 色   | 6px    | 幻想主机风格               |
| `c64`            | Commodore 64     | 固定 16 色   | 8px    | 8 位家用电脑风格           |
| `apple2`         | Apple II 高分辨率 | 固定 6 色    | 10px   | 极致复古、6 色效果         |
| `teletext`       | BBC Teletext     | 8 种纯色     | 10px   | 高饱和大色块原色风格       |
| `mspaint`        | Windows 画图     | 固定 24 色   | 8px    | 怀旧桌面风格               |
| `mono_green`     | CRT 荧光绿       | 2 阶绿色     | 6px    | 终端 / CRT 显示器美学      |
| `mono_amber`     | CRT 琥珀色       | 2 阶琥珀色   | 6px    | 琥珀色单色显示器风格       |
| `neon`           | 赛博朋克         | 10 种霓虹色  | 6px    | 蒸汽波 / 赛博风            |
| `pastel`         | 柔和粉彩         | 10 种粉彩色  | 6px    | 可爱 / 柔和风格            |

命名调色板定义在 `scripts/palettes.py` 中（完整列表请参阅 `references/palettes.md`，共 28 种命名调色板）。任意预设参数均可手动覆盖：

```python
pixel_art("in.png", "out.png", preset="snes", palette="PICO_8", block=6)
```

## 场景目录（用于视频生成）

| 场景         | 效果                     |
| ------------ | ------------------------ |
| `night`      | 闪烁星光 + 萤火虫 + 飘落树叶 |
| `dusk`       | 萤火虫 + 微光粒子        |
| `tavern`     | 浮尘微粒 + 暖色微光      |
| `indoor`     | 浮尘微粒                 |
| `urban`      | 雨景 + 霓虹脉冲闪烁      |
| `nature`     | 飘落树叶 + 萤火虫        |
| `magic`      | 魔法星点 + 萤火虫        |
| `storm`      | 暴雨 + 闪电              |
| `underwater` | 气泡 + 水下光斑          |
| `fire`       | 飞舞余烬 + 火花微粒      |
| `snow`       | 飘落雪花 + 微光粒子      |
| `desert`     | 热浪扭曲 + 沙尘微粒      |

## 调用方式

### Python（模块导入）

```python
import sys
import os
sys.path.insert(0, os.path.expanduser("~/.hermes/skills/creative/pixel-art/scripts"))
from pixel_art import pixel_art
from pixel_art_video import pixel_art_video

# 1. Convert to pixel art
out = os.path.expanduser("~/.hermes/cache/scratch")
pixel_art("/path/to/photo.jpg", f"{out}/pixel.png", preset="nes")

# 2. Animate (optional)
pixel_art_video(
    f"{out}/pixel.png",
    f"{out}/pixel.mp4",
    scene="night",
    duration=6,
    fps=15,
    seed=42,
    export_gif=True,
)
```

### CLI

```bash
cd ~/.hermes/skills/creative/pixel-art/scripts

python pixel_art.py in.jpg out.png --preset gameboy
python pixel_art.py in.jpg out.png --preset snes --palette PICO_8 --block 6

python pixel_art_video.py out.png out.mp4 --scene night --duration 6 --gif
```

## 处理流程与原理

**像素画转换：**

1. 增强对比度、色彩饱和度与锐度（调色板颜色越少，增强幅度越大）
2. 进行色调分离（Posterize），在量化前简化色阶区域
3. 使用 `Image.NEAREST` 按 `block` 大小进行下采样（保留硬朗像素边界，不做插值平滑）
4. 采用 Floyd-Steinberg 抖动算法进行色彩量化——目标可为自适应 N 色调色板或命名硬件调色板
5. 使用 `Image.NEAREST` 放大回原尺寸

在下采样之后执行量化，可以确保抖动纹理与最终的像素网格严格对齐；如果在下采样之前量化，误差扩散会被浪费在随后就会丢失的细节上。

**视频特效叠加：**

- 每一帧复制静态底图作为背景
- 叠加无状态的逐帧粒子绘制（每种特效对应一个绘制函数）
- 通过 ffmpeg 的 `libx264 -pix_fmt yuv420p -crf 18` 参数编码输出
- 可选通过 `palettegen` + `paletteuse` 滤镜生成 GIF

## 依赖环境

- Python 3.9+
- Pillow（`pip install Pillow`）
- PATH 中可用的 ffmpeg（仅生成视频时需要——Hermes 会负责安装此软件包）

## 常见注意事项

- 调色板键名区分大小写（如 `"NES"`、`"PICO_8"`、`"GAMEBOY_ORIGINAL"`）。
- 尺寸过小的原图（宽度 <100px）在 8–10px 像素块大小下会丢失结构、崩坏失真。如果原图太小，请先放大后再处理。
- 非整数的 `block` 或 `palette` 值会导致量化报错——请确保它们均为正整数。
- 动画粒子数量针对约 640x480 的画布进行了调优。对于超大尺寸图像，可能需要用不同种子值（seed）再叠加一次以增加粒子密度。
- `mono_green` / `mono_amber` 会强制设置 `color=0.0`（去色）。如果你覆盖该设置并保留色度，2 色调色板可能会在平滑过渡区域产生条纹伪影。
- `clarify` 调用上限：每轮对话最多调用两次（一次选风格，一次选场景）。不要用过多选项反复追问用户。

## 结果验证

- 目标输出路径已生成 PNG 文件
- 能看到符合预设像素块大小的清晰方形像素块
- 颜色数量与预设匹配（可通过肉眼观察或运行 `Image.open(p).getcolors()` 检查）
- 生成的视频为有效 MP4 文件（可被 `ffprobe` 正常读取）且文件大小非零

## 致谢与版权声明

命名硬件调色板以及 `pixel_art_video.py` 中的程序化动画循环移植自 [pixel-art-studio](https://github.com/Synero/pixel-art-studio)（MIT 许可证）。详情请参阅本技能目录下的 `ATTRIBUTION.md`。
