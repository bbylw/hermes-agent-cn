---
title: "AI 主播视频 — 根据脚本与图片生成经过验证的 AI 主播视频"
sidebar_label: "AI 主播视频"
description: "根据脚本与图片生成经过验证的 AI 主播视频"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# AI 主播视频

根据脚本与图片生成经过验证的 AI 主播视频。

## 技能元数据

|          |                                                                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 来源     | 可选 — 使用 `hermes skills install official/creative/ai-presenter-video` 安装                                                                                                                                            |
| 路径     | `optional-skills/creative/ai-presenter-video`                                                                                                                                                                            |
| 版本     | `1.0.0`                                                                                                                                                                                                                  |
| 作者     | cclank (https://github.com/cclank/lanshu-create-ai-presenter-video)，由 Hermes Agent 移植                                                                                                                                |
| 许可证   | MIT                                                                                                                                                                                                                      |
| 支持平台 | linux, macos                                                                                                                                                                                                             |
| 标签     | `video`, `presenter`, `avatar`, `lipsync`, `tts`, `captions`, `creative`                                                                                                                                                 |
| 相关技能 | [`hyperframes`](../../optional/creative/creative-hyperframes.md), [`kanban-video-orchestrator`](../../optional/creative/creative-kanban-video-orchestrator.md), [`comfyui`](../../optional/creative/creative-comfyui.md) |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# AI 主播视频

将主题（或完整脚本）加上**一张**经授权的成年人主播图片，转化为完整、可直接发布的主播口播视频：锁定旁白配音、带口型同步质检的虚拟人生成、字幕、确定性剪辑、响度标准化母版/分享编码，以及机器与视觉验收报告。

本技能既适用于新建主播视频，也适用于继续、修改、添加字幕、修复口型同步或重新导出已有的主播视频任务。该工作流不绑定特定服务商：请根据当前会话中实际可用的能力进行选择（通过 `image_generate` 和视频生成插件调用 FAL 视频/图像模型、通过 `text_to_speech` 进行 TTS、通过 whisper/STT 工具进行 ASR，以及使用 ffmpeg 完成所有确定性处理）。

> 移植自 cclank/lanshu-create-ai-presenter-video（MIT）。上游主体内容基本原样保留在 `references/` 中；Hermes 适配说明位于本入口文件。所有脚本均为确定性脚本（无网络请求，无需凭据）。

## Hermes 适配说明（必读）

- **技能目录解析** — 上游硬编码了其自身智能体的技能路径。在 Hermes 中，加载器会将 `${HERMES_SKILL_DIR}` 展开为该技能的安装目录，因此下文的所有命令都直接使用该占位符：

  ```bash
  SKILL_DIR="${HERMES_SKILL_DIR}"
  ```

  Shell 变量不会在工具调用之间保留——在每次使用它的终端调用中，请重新粘贴该赋值语句（或展开后的路径）。

- **能力映射** — 参考文档中提到“语音生成能力”时，请使用 `text_to_speech`（根据用户配置选择 OpenAI/Edge/ElevenLabs）；“主播/虚拟人生成” → 通过已配置的视频工具调用 FAL 图生视频模型系列（Kling、Wan、MiniMax H3 等），或用户有权限访问的虚拟人/口型同步接口；“词级时间戳 ASR” → 通过 STT 工具使用 whisper 或在虚拟环境中使用 `faster-whisper`；“确定性合成器” → ffmpeg 滤镜图，或在已安装时使用 `hyperframes` 技能（剪辑参考文档中有直接对应的 HyperFrames 章节）。
- **视觉质检（QA）** — 使用 `vision_analyze` 对生成的缩略图拼版（contact sheet）以及抽样帧执行“常速视觉审阅”步骤（检查人物身份一致性、口型时机、手部、眨眼与连贯性）。数值检查则来自脚本的 ffprobe 输出。
- **付费生成授权** — 远程虚拟人/TTS 生成属于计费操作。请遵循上游操作规范：在首次付费调用前，明确说明待上传素材、请求时长、已知费用、试生成规模及重试上限，并获得用户的明确同意。在 `job.json` 中的 `remote_upload_approved` 为 `true` 之前，绝不要将主播图片上传到远程服务商。
- **授权标志位于 `input` 下** — `rights_confirmed`、`adult_presenter_confirmed`、`remote_upload_approved` 和 `voice_clone_approved` 均位于 `job.json` 的 `input` 对象内（初始化参数会设置它们；手动编辑时也必须针对 `input.*`，而非任务根节点）。`manual_input_review.*` 则位于根节点。`preflight.py` 会区分 `errors`（阻断所有操作）和 `remote_blockers`（仅阻断远程生成）——当远程操作被阻断时，本地脚本与音频处理仍可继续进行。

## 工作流程

1. **启动或恢复任务。** 新建任务：

   ```bash
   python3 "$SKILL_DIR/scripts/init_job.py" \
     --job-dir ~/Videos/my-presenter-video \
     --presenter-image /path/to/presenter.png \
     --topic "explain context engineering in one minute" \
     --duration 60 --aspect 9:16 \
     --rights-confirmed --adult-presenter-confirmed
   ```

   如果已有脚本文件，请使用 `--script`；其他参数包括：`--voice-sample`、`--supporting-media`、`--width`、`--height`、`--fps`、`--watermark`、`--cta`。对于已有任务，请读取 `job.json` 和 QA 报告，从最早的未完成状态继续——切勿重新生成已通过验收的内容。

2. **人工输入审阅。** 实际查看主播图片（`vision_analyze`）并试听语音样本；通过在 `job.json` 中设置 `manual_input_review` 布尔值来记录结果，例如：

   ```bash
   python3 - <<'PY'
   import json
   p = "~/Videos/my-presenter-video/job.json"  # expand ~ or use an absolute path
   import os; p = os.path.expanduser(p)
   j = json.load(open(p))
   j["manual_input_review"].update(image_viewed=True, single_clear_face=True,
                                   image_has_no_unwanted_text=True)
   json.dump(j, open(p, "w"), indent=2)
   PY
   ```

   然后运行前置检查：

   ```bash
   python3 "$SKILL_DIR/scripts/preflight.py" ~/Videos/my-presenter-video/job.json
   ```

   仅当 `ok: true` 时才继续；仅当 `remote_ready: true` 时才执行远程生成。注意：preflight 还会原地更新 `job.json`（记录报告路径）——运行后请重新读取该文件，而不要编辑旧副本。

3. **锁定内容与音频** — 阅读 `references/generation.md`。脚本 → 通过 `text_to_speech` 生成完整旁白 → 使用 ASR 将旁白与脚本进行核对 → 记录真实时长。锁定后的音频是下游所有环节的主时钟。

4. **规划并生成主播画面** — 阅读 `references/generation.md`。先进行短时、低成本的试生成；仅当试生成通过身份一致性和口型时机审阅后，才执行全量生成。

5. **剪辑** — 阅读 `references/editing.md`。由锁定音频驱动的确定性时间线；仅在音频与画面素材最终确定后，再添加字幕与关键词提示框。

6. **验证与交付** — 阅读 `references/qa-recovery.md`，完成渲染，然后运行：

   ```bash
   bash "$SKILL_DIR/scripts/finalize_delivery.sh" \
     ~/Videos/my-presenter-video/renders/rendered.mp4 \
     ~/Videos/my-presenter-video/outputs my-video
   ```

   终检交付脚本会保留画面宽高比、执行双遍（two-pass）响度标准化（节目响度 ≈ −16 LUFS）、生成母版与分享版编码、对两者进行解码验证、写入交付报告 JSON，并输出一张 9 帧缩略图拼版。在声称任务完成前，请务必使用 `vision_analyze` 检查该缩略图拼版。

## 操作准则（不可妥协）

- 在执行相应远程操作前，必须确认图片版权、成年人身份、远程上传授权以及声音克隆授权。
- 绝不要从图片推断或克隆真实人物的声音；请使用经授权的语音样本或内置 TTS 音色。
- 在生成主播视频、校准字幕时间轴或确定最终场景边界之前，先锁定完整旁白。
- 在最终合成中将视频源素材静音；仅由经批准的旁白和有意混入的音轨承载音频。
- 保留服务商请求体和任务 ID（去除凭据和会过期的 URL）。对于中断的任务，先轮询状态再决定是否重新提交——避免重复计费。
- 若连续 3 个付费候选结果被拒，立即停止并总结失败原因。
- 在最终文件完全通过解码验证且已审阅缩略图拼版或完整回放之前，切勿声称已完成。

## 最小输入时的默认配置

9:16、1080×1920、30fps；基于主题生成的视频目标时长为 45–75 秒；无授权样本时使用默认音色；主播主导布局，结构为“开场钩子 → 2–4 个核心段落 → 结尾”；除非明确要求，否则不加背景音乐或行动号召（CTA）；语言根据用户请求推断。

## 参考文档索引

- `references/generation.md` — 需求接入、内容、配音、能力选择、主播提示词、付费生成、服务商切换。
- `references/editing.md` — 时间线约定、片头/片尾、字幕、关键词提示预设、HyperFrames 合成、导出。
- `references/qa-recovery.md` — 技术验收、视觉验收，以及针对口型同步/身份/手部/曝光/定格/字幕/音频故障的恢复方案。

## 常见陷阱

- `preflight.py` 依赖 ffprobe；在裸机环境中请先安装 ffmpeg。
- 初始化参数设置的授权布尔值保存在 `input.*` 下；如果直接编辑 `job.json` 根节点不会生效（preflight 会继续阻断）。
- `finalize_delivery.sh` 需要 bash + jq + awk 以及完全可解码的输入文件——被截断的渲染结果必然无法通过解码检查，这是有意设计的保护机制而非故障。
- 较长的虚拟人片段容易出现形象漂移：优先选择在音频时间线上切分单个连续的主播源视频，而不是反复重新生成多个分章节片段（跨多次重新生成导致的身份漂移是视觉 QA 中最常见的失败原因）。
- FAL i2v 接口存在时长上限（通常为 5–15 秒）；请据此规划章节级的主播片段，并在接口支持的情况下复用试生成阶段的 seed 和参数以保持一致性。

## 验证情况

已实地验证（2026 年 8 月）：`init_job.py` → 生成带有正确状态机的 `job.json`；`preflight.py` 正确阻断未经审阅的输入，在设置审阅布尔值后翻转为 `ok: true`，并在 `input.remote_upload_approved` 启用前保持 `remote_ready: false`；`finalize_delivery.sh` 在合成的 5 秒 1080×1920 渲染视频上成功生成通过解码验证的母版（631kbit/s）和分享版编码、交付报告 JSON 以及 9 帧缩略图拼版，退出码为 0。
