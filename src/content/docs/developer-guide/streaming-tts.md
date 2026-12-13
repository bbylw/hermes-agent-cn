---
title: "Streaming TTS Internals"
description: "Sentence chunker, streaming provider ABC, capability matrix and how to add a streaming TTS provider"
---

# Streaming TTS

Hermes 可以在音频从提供商到达时流式播放，而不是等待完整音频后再播放。这用于 voice mode（CLI/TUI 实时对话）、dashboard 的 speak-stream WebSocket，以及——通过网关 `StreamingTTSConsumer`——任何 opt-in 流式音频的平台适配器。语音回复在第一句后就开始说话，而不是完整生成 + 合成之后。

## 架构

流式流水线有四个部分：

1. **Producer** —— LLM 在生成回复时发出文本 delta
2. **Sentence chunker** —— `speech.synthesis.streaming.SentenceChunker` 累积 delta，剥离 `<think>` 块（即使跨 delta 分裂），并 flush 完整句子
3. **TTS provider** —— 注册的 `StreamingTTSProvider` 把每句转为原始 PCM chunks（提供商声明的 `sample_rate` 下的 int16 mono）
4. **Audio sink** —— 本地播放用 `sounddevice.OutputStream`（`speech.synthesis.speaker.stream_tts_to_speaker`），或网关平台适配器的 `write_streaming_tts` 接缝（`gateway/streaming_tts_consumer.py`）

没有 chunked API 的提供商仍通过 proven 的同步 `text_to_speech_tool` 路径获得 per-_sentence_ 播放，因此 edge（默认）也是对话式的。所有朗读文本都由 `speech.synthesis.text_normalize.prepare_spoken_text` 清洗（一个 cleaner，所有路径）。

## 如何挑选提供商

默认情况下，dispatcher 在该提供商有 chunked API 时，用你已配置的提供商（`tts.provider`）流式——它从不为了流式而静默把你的声音换成其他提供商。

要覆盖，在 `config.yaml` 中设置 `tts.streaming.provider`：

- 提供商名（`elevenlabs`、`gemini`、`openai`、`xai`）固定该 streamer
- `auto` 走优先级列表 `elevenlabs → gemini → openai → xai`，使用第一个凭证可解析的——显式 opt-in "最佳 chunked 声音可用"

```yaml
tts:
  provider: gemini
  streaming:
    provider: gemini # 或 "auto"
    min_len: 20 # 最短第一句（字符）单独朗读；CJK 设置用 ~6
  gemini:
    model: gemini-2.5-flash-preview-tts
    voice: Kore
```

## 能力矩阵

| 提供商                                                      | 传输                                            | Chunked PCM                   | 凭证                                                                    |
| ----------------------------------------------------------- | ----------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------- |
| elevenlabs                                                  | chunked HTTP (`pcm_24000`)                      | 是                            | `ELEVENLABS_API_KEY` / `tts.elevenlabs`                                 |
| openai                                                      | chunked HTTP (`with_streaming_response`, `pcm`) | 是                            | `tts.openai.api_key` → env → managed gateway                            |
| gemini                                                      | SSE (`streamGenerateContent?alt=sse`)           | 是                            | `GEMINI_API_KEY` / `GOOGLE_API_KEY`                                     |
| xai                                                         | WebSocket (`wss://api.x.ai/v1/tts`)             | 是                            | `XAI_API_KEY` 优先，否则 xAI OAuth（订阅 bearer 在 metered TTS 上 403） |
| edge, piper, kitten, neutts, mistral, minimax, deepinfra, … | —                                               | 否（per-sentence 同步回退）   | 如常                                                                    |
| plugin `TTSProvider` with `streams_pcm`                     | 插件的 `stream(format="pcm")`                   | 是，在其 `stream_sample_rate` | 插件自己的                                                              |

所有凭证查找经 `resolve_provider_secret()`（config > env/.env > credential pool）——从不裸读 env。流式 body 每句上限 16 MiB，镜像同步提供商的有界上游 body 不变量。

## 添加新流式提供商

1. 在 `speech/synthesis/streaming.py` 中子类 `StreamingTTSProvider`
2. 设置 `sample_rate`（非 int16 mono 时设 `channels` / `sample_width`）
3. 实现 `available()`（纯探针——从不安装任何东西）与 `stream(self, text) -> Iterator[bytes]`，产出原始 PCM chunks
4. 用 `@register("yourname")` 装饰
5. 在 `tests/speech/test_tts_streaming.py` 添加测试

ABC 强制契约；registry 使提供商可发现；dispatcher（`stream_tts_to_speaker`）与网关 consumer 免费处理 sentence buffer、stop events 与 audio sink。

## 插件提供商

插件 `TTSProvider`（用 `ctx.register_tts_provider()` 注册）无需 core 改动即可加入此路径。它设置 `streams_pcm = True` 与正的 `stream_sample_rate`，其 `stream(text, format="pcm", voice=, model=, speed=)` 产出 int16 mono PCM。`resolve_streaming_provider` 通过 `speech.synthesis.streaming._PluginPCMStreamer` 适配它，遵循与同步 dispatcher（`speech.synthesis.plugins`）相同的路由规则：内置名从不到达 registry，同名 `type: command` 提供商胜出，插件获得与 `synthesize()` 相同的 `tts.voice` / `tts.model` / `tts.speed`。配置的插件优先流式。在 `tts.streaming.provider: auto` 下，它仅在内置优先列表之后尝试。`streams_pcm`、`stream_sample_rate` 与 `is_available()` 每次解析 streamer 时读取。若 rate 缺失或提供商报告不可用，Hermes 保留 per-sentence 合成。与内置 streamers 一样，speaker 流水线预取最多三句，因此插件的 `stream()` 必须容忍并发调用（同步路径串行化 `synthesize()`；此路径不）。

## 网关流式（平台适配器）

`gateway/streaming_tts_consumer.py` 把 agent delta 桥接到适配器的流式音频接缝。适配器通过覆盖 `BasePlatformAdapter` 上的以下方法 opt-in：

- `supports_streaming_tts(chat_id, audio_format) -> bool`
- `begin_streaming_tts / write_streaming_tts / finish_streaming_tts / abort_streaming_tts`

全部默认为 unsupported/no-op，因此现有适配器不受影响。当 turn 的流式音频完成时，该 turn 的 whole-file auto-TTS 回复被抑制（无双播）；当流式在任何音频可闻前失败，网关回退到 legacy whole-file 语音回复。
