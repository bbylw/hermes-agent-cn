---
sidebar_position: 11
title: "Language Packs"
description: "Add or override UI languages for the CLI, gateway, TUI and Desktop with a plugin or a personal overlay"
---

# Language Packs

Hermes 提供 17 种 UI 语言（`display.language`）。列表是**可插拔的**：language pack 是一个插件（或 Hermes home 中的文件夹），为 Python side（CLI approval prompts、gateway replies、tool verbs、tips）、`hermes --tui` interface 与 Desktop app 添加新语言或覆盖已有语言的 wording——全部来自一个 pack。

pack 翻译的是**静态 UI text**。Agent responses、tool output、logs 与 slash-command *names* 保持原样；要让 agent 本身用另一种语言回答，在 prompt 中说明即可。

## Where languages come from

Hermes 查 string 时按层遍历，从上到下，取首个 hit：

1. **Plugin language packs** —— 每个声明 `provides_locales` 的已安装插件（两个 pack 覆盖同一 key 时最后加载的赢）。
2. **Your overlay** —— `<HERMES_HOME>/locales/<lang>.yaml`（per agent：每个 agent home 有自己的 `locales/` 文件夹）。
3. **Bundled** —— Hermes 自带的 `locales/<lang>.yaml` 文件。
4. 同三层 English，然后 raw key。

每层都可以是**partial**：pack 或 overlay 只需它要改的 keys。

`hermes config set display.language <id>` 接受任一层提供的 id。未知 id 被拒绝并列出可用语言：

```
$ hermes config set display.language pl
✗ Unknown language 'pl' for display.language. Available: en, af, ar, de, es, ...
  Install a language pack plugin (hermes plugins install <pack>) or drop <HERMES_HOME>/locales/<id>.yaml to add one.
```

## 使用 pack

```bash
hermes plugins install https://github.com/teknium1/hermes-lang-pl   # 或 catalog name
hermes config set display.language pl
```

重启 running gateways/TUIs 以 picked up pack。TUI 与 Desktop language switchers 按 native name（endonym）列出 bundled languages、your overlay languages 与每个已安装 pack。`.env` 中的 `HERMES_LANGUAGE` entry 仍覆盖 `display.language`。

## 编写 pack

pack **不需要 Python code**。最小 layout：

```
hermes-lang-pl/
  plugin.yaml
  locales/
    pl.yaml            # core: Python-side strings (approval.*, gateway.*, cli.*, display.*, slash.*, tips.*, ...)
    pl.tui.yaml        # optional: hermes --tui strings
    pl.desktop.yaml    # optional: Hermes Desktop strings
```

`plugin.yaml`：

```yaml
name: hermes-lang-pl
version: 1.0.0
description: Polish language pack for Hermes
provides_locales:
  - id: pl            # lowercase BCP-47-style tag: pl, pt-br, zh-hant
    endonym: Polski   # shown in language switchers
    rtl: false        # true for right-to-left scripts (flips the Desktop layout)
```

`provides_locales` entries 也可以是 plain ids（`- pl`）；endonym 默认为 id。当 manifest 声明 `provides_locales` 时，plugin loader 自动注册每个 `locales/<lang>[.tui|.desktop].yaml`。

### Files and keys

- **`pl.yaml`（core）** mirror bundled `locales/en.yaml` 的结构。Nested YAML flatten 为 dotted keys（`approval.denied`、`gateway.goal_cleared`）。复制 `en.yaml`，翻译 values，删除不想 override 的。
- **`pl.tui.yaml` / `pl.desktop.yaml`** mirror TUI 与 Desktop apps 的 English catalogs。key sets 导出到 Hermes repo 的 `locales/_keys.tui.json` 与 `locales/_keys.desktop.json`，validator 据此检查。
- redesigned Desktop interface 把部分 wording 放在 catalog 之外，一次一个 area。`pl.desktop.yaml` 在 `redesign.<area>.*` 下翻译（例如 `redesign.settingsHome.sections.account.title` 或 `redesign.connections.page.title`）。这些 keys 也在 `_keys.desktop.json` 中。list entry 取其 position 作为 last key segment（`redesign.pinnedEmpty.0`）。
- YAML values 必须是 **text**。number、list、`true`/`false` 或 empty value 被拒绝。
- 永远不要用 YAML reserved words（`on`、`off`、`yes`、`no`）作 keys。

### Placeholders

- Core（Python）strings 用 **named** placeholders，与 English 完全一致：`"⏳ Draining {count} active agent(s)..."`。保留 English value 中的每个 `{name}`；missing 或拼错 placeholder 会使 Hermes 对该 key 回退到 untranslated string。
- English value 是 *function*（接受参数）的 TUI/Desktop entries 用 YAML 字符串写 **positional** placeholders：`"{0} of {1} sessions"`。

### Validate

```bash
hermes plugins validate ./hermes-lang-pl
```

validator 检查每个 declared id 有 `locales/<id>.yaml`，每个文件 parse 且 text-only（non-text value 是 **error**），并 **warn**——列出它们——关于在 English catalog 中不存在的 keys（harmless 但无效）。当 corresponding `_keys.*.json` export 存在时，运行 `.tui.yaml` / `.desktop.yaml` checks。

### Register from Python（optional）

已含 Python code 的 plugin 可自行 register catalogs：

```python
from pathlib import Path

def register(ctx):
    here = Path(__file__).parent
    ctx.register_locale("pl", here / "locales" / "pl.yaml", endonym="Polski")
    ctx.register_locale("pl", {"approval": {"denied": "      ✗ Odrzucono"}})          # dict, nested or flat
    ctx.register_locale("pl", here / "locales" / "pl.tui.yaml", surface="tui")
    ctx.register_locale_dir(here / "locales")                                         # everything at once
```

`register_locale(lang, source, *, endonym=None, rtl=False, surface="core")` 接受 YAML path 或 mapping；`surface` 为 `core`、`tui` 或 `desktop`。plugin unload 时 registration 被撤销，永远不改变 `display.language`。

## Personal overrides without a plugin

把 partial file drop 进 Hermes home：

```yaml
# ~/.hermes/locales/en.yaml — only the keys you want to change
approval:
  denied: "      ✗ Nope."
```

overlay 仅 apply 到 that agent（named agent 为 `~/.hermes/profiles/<name>/locales/`）。Hermes 不 bundle 的语言的 overlay file 也使该语言可选。编辑在下次启动或下次 `display.language` change 时读取。

## Troubleshooting

- **`Unknown language ... for display.language`** —— pack 未安装或未启用（`hermes plugins list`），或 `provides_locales` 中的 id 不匹配 file name（`pl` 需要 `locales/pl.yaml`）。
- **翻译后的 string 仍显示英文** —— key 不在 English catalog 中（跑 `hermes plugins validate`；unknown keys 被列出），或 placeholder set 与 English 不同。
- **语言列出但 TUI/Desktop 仍英文** —— pack 没有 `.tui.yaml` / `.desktop.yaml`；那些 surfaces 渲染 English 加上 pack 提供的内容。对于 16 种 bundled languages，TUI 自带 `locales/<lang>.tui.yaml` 在 Hermes tree 中（Desktop 在 app 内 bundle 翻译），所以针对之一的 pack 只需它想 override 的 keys。
