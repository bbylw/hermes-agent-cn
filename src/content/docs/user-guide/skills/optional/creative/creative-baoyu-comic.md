---
title: "Baoyu Comic — 知识漫画：educational, biography, tutorial"
sidebar_label: "Baoyu Comic"
description: "知识漫画：educational, biography, tutorial"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Baoyu Comic

知识漫画：educational, biography, tutorial。

## Skill metadata

|           |                                                                               |
| --------- | ----------------------------------------------------------------------------- |
| Source    | Optional — install with `hermes skills install official/creative/baoyu-comic` |
| Path      | `optional-skills/creative/baoyu-comic`                                        |
| Version   | `1.56.1`                                                                      |
| Author    | 宝玉 (JimLiu)                                                                 |
| License   | MIT                                                                           |
| Platforms | linux, macos, windows                                                         |
| Tags      | `comic`, `knowledge-comic`, `creative`, `image-generation`                    |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Knowledge Comic Creator

Adapted from [baoyu-comic](https://github.com/JimLiu/baoyu-skills) for Hermes Agent's tool ecosystem。

Create original knowledge comics with flexible art style × tone combinations。

## When to Use

Trigger this skill when user asks to create knowledge/educational comic、biography comic、tutorial comic，或 uses terms like "知识漫画"、"教育漫画"、或 "Logicomix-style"。User provides content（text、file path、URL 或 topic）并 optionally specifies art style、tone、layout、aspect ratio 或 language。

## Reference Images

Hermes' `image_generate` tool is **prompt-only** — it accepts a text prompt and aspect ratio，and returns image URL。It does **NOT** accept reference images。When user supplies reference image，use it to **extract traits in text** that get embedded in every page prompt：

**Intake**：Accept file paths when user provides them（or pastes images in conversation）。

- File path(s) → copy to `refs/NN-ref-{slug}.{ext}` alongside comic output for provenance
- Pasted image with no path → ask user for path via `clarify`，or extract style traits verbally as text fallback
- No reference → skip this section

**Usage modes** (per reference):

| Usage     | Effect                                                                                      |
| --------- | ------------------------------------------------------------------------------------------- |
| `style`   | Extract style traits (line treatment, texture, mood) and append to every page's prompt body |
| `palette` | Extract hex colors and append to every page's prompt body                                   |
| `scene`   | Extract scene composition or subject notes and append to relevant page(s)                   |

**Record in each page's prompt frontmatter** when refs exist:

```yaml
references:
  - ref_id: 01
    filename: 01-ref-scene.png
    usage: style
    traits: "muted earth tones, soft-edged ink wash, low-contrast backgrounds"
```

Character consistency driven by **text descriptions** in `characters/characters.md` (written in Step 3) that get embedded inline in every page prompt (Step 5)。Optional PNG character sheet generated in Step 7.1 is human-facing review artifact, not input to `image_generate`。

## Options

### Visual Dimensions

| Option   | Values                                                                   | Description                                                                                                                               |
| -------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Art      | ligne-claire (default), manga, realistic, ink-brush, chalk, minimalist   | Art style / rendering technique                                                                                                           |
| Tone     | neutral (default), warm, dramatic, romantic, energetic, vintage, action  | Mood / atmosphere                                                                                                                         |
| Layout   | standard (default), cinematic, dense, splash, mixed, webtoon, four-panel | Panel arrangement                                                                                                                         |
| Aspect   | 3:4 (default, portrait), 4:3 (landscape), 16:9 (widescreen)              | Page aspect ratio                                                                                                                         |
| Language | auto (default), zh, en, ja, etc.                                         | Output language                                                                                                                           |
| Refs     | File paths                                                               | Reference images used for style / palette trait extraction (not passed to image model)。See [Reference Images](#reference-images) above。 |

### Partial Workflow Options

| Option          | Description                                             |
| --------------- | ------------------------------------------------------- |
| Storyboard only | Generate storyboard only, skip prompts and images       |
| Prompts only    | Generate storyboard + prompts, skip images              |
| Images only     | Generate images from existing prompts directory         |
| Regenerate N    | Regenerate specific page(s) only (e.g., `3` or `2,5,8`) |

Details: [references/partial-workflows.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/partial-workflows.md)

### Art, Tone & Preset Catalogue

- **Art styles** (6): `ligne-claire`, `manga`, `realistic`, `ink-brush`, `chalk`, `minimalist`。Full definitions at `references/art-styles/<style>.md`。
- **Tones** (7): `neutral`, `warm`, `dramatic`, `romantic`, `energetic`, `vintage`, `action`。Full definitions at `references/tones/<tone>.md`。
- **Presets** (5) with special rules beyond plain art+tone:

  | Preset          | Equivalent                               | Hook                                                          |
  | --------------- | ---------------------------------------- | ------------------------------------------------------------- |
  | `ohmsha`        | manga + neutral                          | Visual metaphors, no talking heads, gadget reveals            |
  | `wuxia`         | ink-brush + action                       | Qi effects, combat visuals, atmospheric                       |
  | `shoujo`        | manga + romantic                         | Decorative elements, eye details, romantic beats              |
  | `concept-story` | manga + warm                             | Visual symbol system, growth arc, dialogue+action balance     |
  | `four-panel`    | minimalist + neutral + four-panel layout | 起承转合 structure, B&W + spot color, stick-figure characters |

  Full rules at `references/presets/<preset>.md` — load file when preset picked。

- **Compatibility matrix** and **content-signal → preset** table live in [references/auto-selection.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/auto-selection.md)。Read it before recommending combinations in Step 2。

## File Structure

Output directory: `comic/{topic-slug}/`

- Slug: 2-4 words kebab-case from topic (e.g., `alan-turing-bio`)
- Conflict: append timestamp (e.g., `turing-story-20260118-143052`)

**Contents**:

| File                                 | Description                                                     |
| ------------------------------------ | --------------------------------------------------------------- |
| `source-{slug}.md`                   | Saved source content (kebab-case slug matches output directory) |
| `analysis.md`                        | Content analysis                                                |
| `storyboard.md`                      | Storyboard with panel breakdown                                 |
| `characters/characters.md`           | Character definitions                                           |
| `characters/characters.png`          | Character reference sheet (downloaded from `image_generate`)    |
| `prompts/NN-{cover\|page}-[slug].md` | Generation prompts                                              |
| `NN-{cover\|page}-[slug].png`        | Generated images (downloaded from `image_generate`)             |
| `refs/NN-ref-{slug}.{ext}`           | User-supplied reference images (optional, for provenance)       |

## Language Handling

**Detection Priority**:

1. User-specified language (explicit option)
2. User's conversation language
3. Source content language

**Rule**: Use user's input language for ALL interactions:

- Storyboard outlines and scene descriptions
- Image generation prompts
- User selection options and confirmations
- Progress updates, questions, errors, summaries

Technical terms remain in English。

## Workflow

### Progress Checklist

```
Comic Progress:
- [ ] Step 1: Setup & Analyze
  - [ ] 1.1 Analyze content
  - [ ] 1.2 Check existing directory
- [ ] Step 2: Confirmation - Style & options ⚠️ REQUIRED
- [ ] Step 3: Generate storyboard + characters
- [ ] Step 4: Review outline (conditional)
- [ ] Step 5: Generate prompts
- [ ] Step 6: Review prompts (conditional)
- [ ] Step 7: Generate images
  - [ ] 7.1 Generate character sheet (if needed) → characters/characters.png
  - [ ] 7.2 Generate pages (with character descriptions embedded in prompt)
- [ ] Step 8: Completion report
```

### Flow

```
Input → Analyze → [Check Existing?] → [Confirm: Style + Reviews] → Storyboard → [Review?] → Prompts → [Review?] → Images → Complete
```

### Step Summary

| Step | Action                                  | Key Output                        |
| ---- | --------------------------------------- | --------------------------------- |
| 1.1  | Analyze content                         | `analysis.md`, `source-{slug}.md` |
| 1.2  | Check existing directory                | Handle conflicts                  |
| 2    | Confirm style, focus, audience, reviews | User preferences                  |
| 3    | Generate storyboard + characters        | `storyboard.md`, `characters/`    |
| 4    | Review outline (if requested)           | User approval                     |
| 5    | Generate prompts                        | `prompts/*.md`                    |
| 6    | Review prompts (if requested)           | User approval                     |
| 7.1  | Generate character sheet (if needed)    | `characters/characters.png`       |
| 7.2  | Generate pages                          | `*.png` files                     |
| 8    | Completion report                       | Summary                           |

### User Questions

Use `clarify` tool to confirm options。Put independent questions in one `questions` array (up to 5); ask separately any question whose options depend on an earlier answer。See [references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/workflow.md) for full Step 2 question set。

**Timeout handling (CRITICAL)**: `clarify` can return `"outcome": "timed_out"` with responses marked `"status": "unanswered"` — this is NOT user consent to default everything。

- Treat it as default **for unanswered questions only**。Each question is independent consent point。
- **Surface default to user visibly** in next message so they have chance to correct it: e.g. `"Style: defaulted to ohmsha preset (clarify timed out). Say the word to switch."` — an unreported default indistinguishable from never having asked。
- Do NOT collapse Step 2 into single "use all defaults" pass after one timeout。If user genuinely absent, equally absent for all five questions — but can correct visible defaults when returns, cannot correct invisible ones。

### Step 7: Image Generation

Use Hermes' built-in `image_generate` tool for all image rendering。Its schema accepts only `prompt` and `aspect_ratio` (`landscape` | `portrait` | `square`); it **returns a URL**, not local file。Every generated page or character sheet must therefore be downloaded to output directory。

**Prompt file requirement (hard)**: write each image's full, final prompt to standalone file under `prompts/` (naming: `NN-{type}-[slug].md`) BEFORE calling `image_generate`。prompt file is reproducibility record。

**Aspect ratio mapping** — storyboard's `aspect_ratio` field maps to `image_generate`'s format as follows:

| Storyboard ratio     | `image_generate` format |
| -------------------- | ----------------------- |
| `3:4`, `9:16`, `2:3` | `portrait`              |
| `4:3`, `16:9`, `3:2` | `landscape`             |
| `1:1`                | `square`                |

**Download step** — after every `image_generate` call:

1. Read URL from tool result
2. Fetch image bytes using **absolute** output path, e.g. `curl -fsSL "<url>" -o /abs/path/to/comic/<slug>/NN-page-<slug>.png`
3. Verify file exists and non-empty at that exact path before proceeding to next page

**Never rely on shell CWD persistence for `-o` paths.** terminal tool's persistent-shell CWD can change between batches (session expiry, `TERMINAL_LIFETIME_SECONDS`, failed `cd` that leaves wrong directory)。`curl -o relative/path.png` is silent footgun: if CWD drifted, file lands somewhere else with no error。**Always pass fully-qualified absolute path to `-o`**, or pass `workdir=<abs path>` to terminal tool。Incident Apr 2026: pages 06-09 of 10-page comic landed at repo root instead of `comic/<slug>/` because batch 3 inherited stale CWD from batch 2 and `curl -o 06-page-skills.png` wrote wrong directory。Agent then spent several turns claiming files existed where they didn't。

**7.1 Character sheet** — generate it (to `characters/characters.png`, aspect `landscape`) when comic is multi-page with recurring characters。Skip for simple presets (e.g., four-panel minimalist) or single-page comics。Prompt file at `characters/characters.md` must exist before invoking `image_generate`。Rendered PNG is **human-facing review artifact** (so user can visually verify character design) and reference for later regenerations or manual prompt edits — it does **not** drive Step 7.2。Page prompts already written in Step 5 from **text descriptions** in `characters/characters.md`; `image_generate` cannot accept images as visual input。

**7.2 Pages** — each page's prompt MUST already be at `prompts/NN-{cover|page}-[slug].md` before invoking `image_generate`。Because `image_generate` prompt-only, character consistency enforced by **embedding character descriptions (sourced from `characters/characters.md`) inline in every page prompt during Step 5**。Embedding done uniformly whether or not PNG sheet produced in 7.1; PNG only review/regeneration aid。

**Backup rule**: existing `prompts/…md` and `…png` files → rename with `-backup-YYYYMMDD-HHMMSS` suffix before regenerating。

Full step-by-step workflow (analysis, storyboard, review gates, regeneration variants): [references/workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/workflow.md)。

## References

**Core Templates**:

- [analysis-framework.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/analysis-framework.md) - Deep content analysis
- [character-template.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/character-template.md) - Character definition format
- [storyboard-template.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/storyboard-template.md) - Storyboard structure
- [ohmsha-guide.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/ohmsha-guide.md) - Ohmsha manga specifics

**Style Definitions**:

- `references/art-styles/` - Art styles (ligne-claire, manga, realistic, ink-brush, chalk, minimalist)
- `references/tones/` - Tones (neutral, warm, dramatic, romantic, energetic, vintage, action)
- `references/presets/` - Presets with special rules (ohmsha, wuxia, shoujo, concept-story, four-panel)
- `references/layouts/` - Layouts (standard, cinematic, dense, splash, mixed, webtoon, four-panel)

**Workflow**:

- [workflow.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/workflow.md) - Full workflow details
- [auto-selection.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/auto-selection.md) - Content signal analysis
- [partial-workflows.md](https://github.com/NousResearch/hermes-agent/blob/main/optional-skills/creative/baoyu-comic/references/partial-workflows.md) - Partial workflow options

## Page Modification

| Action     | Steps                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| **Edit**   | **Update prompt file FIRST** → regenerate image → download new PNG                                                  |
| **Add**    | Create prompt at position → generate with character descriptions embedded → renumber subsequent → update storyboard |
| **Delete** | Remove files → renumber subsequent → update storyboard                                                              |

**IMPORTANT**: When updating pages, ALWAYS update prompt file (`prompts/NN-{cover\|page}-[slug].md`) FIRST before regenerating。This ensures changes documented and reproducible。

## Pitfalls

- Image generation: 10-30 seconds per page; auto-retry once on failure
- **Always download** URL returned by `image_generate` to local PNG — downstream tooling (and user's review) expects files in output directory, not ephemeral URLs
- **Use absolute paths for `curl -o`** — never rely on persistent-shell CWD across batches。Silent footgun: files land in wrong directory and subsequent `ls` on intended path shows nothing。See Step 7 "Download step"。
- Use stylized alternatives for sensitive public figures
- **Step 2 confirmation required** - do not skip
- **Steps 4/6 conditional** - only if user requested in Step 2
- **Step 7.1 character sheet** - recommended for multi-page comics, optional for simple presets。PNG is review/regeneration aid; page prompts (written in Step 5) use text descriptions in `characters/characters.md`, not PNG。`image_generate` does not accept images as visual input
- **Strip secrets** — scan source content for API keys, tokens, or credentials before writing any output file
