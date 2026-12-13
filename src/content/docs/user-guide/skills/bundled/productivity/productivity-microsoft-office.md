---
title: "Microsoft Office — 创建、读取和编辑 Word、PowerPoint 与 Excel 文件"
sidebar_label: "Microsoft Office"
description: "Create, read, and edit Word, PowerPoint, and Excel files"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Microsoft Office

创建、读取和编辑 Word、PowerPoint 与 Excel 文件。

## 技能元数据

|          |                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| 来源     | 捆绑（默认安装）                                                                                              |
| 路径     | `skills/productivity/microsoft-office`                                                                        |
| 版本     | `2.0.0`                                                                                                       |
| 作者     | Nous Research                                                                                                 |
| 许可证   | MIT                                                                                                           |
| 平台     | linux, macos, windows                                                                                         |
| 标签     | `office`、`word`、`docx`、`powerpoint`、`pptx`、`excel`、`xlsx`、`csv`、`documents`、`slides`、`spreadsheets` |
| 相关技能 | [`pdf`](../../bundled/productivity/productivity-pdf.md)                                                       |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Microsoft Office 技能

离线创建、读取、编辑与模板化 Word（`.docx`）、PowerPoint（`.pptx`）与 Excel（`.xlsx`、`.csv`）文件，使用基于 python-docx、python-pptx 与 openpyxl 的小型 Python CLI。从不需要 Office。它不打开旧二进制格式（`.doc`、`.ppt`、`.xls`），没有 LibreOffice 也不渲染页面。

## 何时使用

先选格式，然后用 `skill_view` 读取其参考再工作：

| 文件            | 参考                       | 典型需求                                                   |
| --------------- | -------------------------- | ---------------------------------------------------------- |
| `.docx`         | `references/word.md`       | 报告、信函、合同、`{{token}}` 模板、修订、批注             |
| `.pptx`         | `references/powerpoint.md` | 路演 deck、品牌模板 deck、图表刷新、演讲者备注、幻灯片 PNG |
| `.xlsx`、`.csv` | `references/excel.md`      | 多表样式工作簿、公式、图表、CSV 转换、行列重组             |

更深入的笔记：`references/revisions-and-comments.md`（Word 审阅标记）与 `references/restructuring.md`（Excel 引用偏移）。

- 不用于 `.doc`/`.ppt`/`.xls`：有 LibreOffice 时先用 `soffice --headless --convert-to docx|pptx|xlsx old-file` 转换。
- 不用于 `.odt`/`.odp`/`.ods`，或 WYSIWYG 布局工作。

## 前置条件

- Python 3.10+，带 `python-docx`、`python-pptx` 与 `openpyxl`（导入名 `docx`、`pptx`、`openpyxl`）。
- 用 `terminal` 选择解释器。当它已经导入这些库时用 `python`（Hermes Docker 镜像附带它们）。否则，当 `hermes` 在 PATH 上时，让 Hermes 在 Hermes home 下构建其共享的固定 documents 环境：它在容器重启后保留，从不触碰 Hermes 安装本身，且从多个智能体并发运行是安全的。当它不在 PATH 上时（终端运行在 Docker 沙箱中，没有 Hermes），该块在沙箱 home 下构建 venv，使用相同固定版本。在每个文档技能中使用这个确切块，以便它们共享一个环境：

  ```bash
  python -c "import docx, pptx, openpyxl" 2>/dev/null && PY=python || if command -v hermes >/dev/null 2>&1; then
    PY="$(hermes pm environment documents --extra documents --extra documents-pdf)"
  else
    PY="$HOME/.cache/hermes-docs-venv/bin/python"
    "$PY" -c "import docx, openpyxl, pptx, reportlab, pypdf, pdfplumber, pypdfium2" 2>/dev/null || (
      # 安全地从多个智能体并发运行：每个调用者构建私有 venv，
      # 一个 symlink 原子地发布第一个完成的；其他删除自己的；
      # 已发布的构建只在仍无法导入时被替换与删除。
      mkdir -p "$HOME/.cache" && cd "$HOME/.cache" && stage="$(mktemp -d hermes-docs-venv.XXXXXX)" || exit 1
      old="$(readlink hermes-docs-venv)"  # 已发布的构建（如存在，另一个智能体可能刚发布）
      python3 -m venv "$stage" &&
        "$stage/bin/python" -m pip install -q --disable-pip-version-check python-docx==1.2.0 openpyxl==3.1.5 python-pptx==1.0.2 reportlab==5.1.0 pypdf==6.21.4 pdfplumber==0.11.10 pypdfium2==5.14.0 &&
        "$stage/bin/python" -c "import docx, openpyxl, pptx, reportlab, pypdf, pdfplumber, pypdfium2" &&
        if [ -z "$old" ]; then python3 -c 'import os, sys; os.symlink(*sys.argv[1:])' "$stage" hermes-docs-venv
        elif [ "$(readlink hermes-docs-venv)" = "$old" ] && ! "$old/bin/python" -c "import docx, openpyxl, pptx, reportlab, pypdf, pdfplumber, pypdfium2" 2>/dev/null; then
          ln -s "$stage" "$stage.lnk" && python3 -c 'import os, sys; os.replace(*sys.argv[1:])' "$stage.lnk" hermes-docs-venv &&
            case "$old" in hermes-docs-venv.??????) rm -rf "$old" ;; esac
        fi 2>/dev/null
      [ "$(readlink hermes-docs-venv)" = "$stage" ] || rm -rf "$stage" "$stage.lnk"
    )
  fi
  export PY
  "$PY" scripts/docx_create.py --help
  ```

  在 PowerShell 上运行（Hermes 在该主机运行，因此在 PATH 上）：`$env:PY = hermes pm environment documents --extra documents --extra documents-pdf`。绝不要 `pip install` 到运行 Hermes 的解释器或 `hermes pm environment` 的解释器中；Hermes 拥有两者。

- 可选：LibreOffice（`soffice`）用于 PDF 导出、Excel 重算与幻灯片渲染，以及 poppler（`pdftoppm` 或 `pdftocairo`）用于幻灯片 PNG。需要它们的辅助工具会报告缺失并以 0 退出。

## 如何运行

每个辅助工具位于 `scripts/`，是带 `--help` 的 argparse CLI，把 JSON 打印到 stdout，失败时非零退出。从技能目录用 `terminal` 运行。用 `write_file` 编写 JSON 规格；用 `read_file` 或直接从 stdout 读取结果。

```bash
"$PY" scripts/docx_create.py spec.json out.docx
"$PY" scripts/pptx_create.py deck.json out.pptx
"$PY" scripts/xlsx_create.py spec.json report.xlsx
```

## 快速参考

| 任务             | Word                                                        | PowerPoint                     | Excel                                 |
| ---------------- | ----------------------------------------------------------- | ------------------------------ | ------------------------------------- |
| 从 JSON 规格创建 | `docx_create.py`                                            | `pptx_create.py`               | `xlsx_create.py`、`csv_to_xlsx.py`    |
| 读回             | `docx_read.py --text/--structure`                           | `pptx_read.py --outline`       | `xlsx_read.py --sheets/--json`        |
| 编辑             | `docx_edit.py`                                              | `pptx_edit.py`                 | `xlsx_edit.py`、`xlsx_restructure.py` |
| 填充模板         | `docx_template.py`                                          | `pptx_from_template.py`        | —                                     |
| 审阅 / 检查      | `docx_revisions.py`、`docx_comments.py`、`docx_validate.py` | `pptx_render.py`（幻灯片 PNG） | `xlsx_recalc.py`、`xlsx_to_csv.py`    |

每种格式的参考有完整标志表。

## 流程

1. 从文件扩展名或需求识别格式，并加载其参考（`skill_view`，`file_path=references/<format>.md`）。
2. 每会话一次用前置条件块设置 `PY`。
3. 用该格式的辅助工具创建、编辑或读取；传入输出路径以保留原文件（当辅助工具支持时）。
4. 按参考的验证部分验证结果，然后给用户确切的输出路径。

## 转换为 PDF

安装了 LibreOffice 时，无头转换：

```bash
soffice --headless --convert-to pdf --outdir out/ file.docx   # 也适用于 .pptx、.xlsx
soffice --headless --convert-to csv --outdir out/ report.xlsx # 仅第一张表
```

先用 `command -v soffice || command -v libreoffice` 检查。主机上没有的字体会被替换，因此发布前渲染检查 deck。没有任何纯 Python 的 PDF 路径：若 `soffice` 缺失，要说明，而不是近似。其他表用 `xlsx_to_csv.py --sheet NAME`。

## 陷阱

- **绝不要解压并编辑 XML。** 这些文件是 zip 包；原始文本替换会损坏它们。通过辅助工具（或库）编辑，仅对 JSON 输入使用 `patch`/`write_file`。
- **文本被拆分为 runs。** Word 与 PowerPoint 在编辑边界处分段文本；replace 辅助工具先合并等格式的 runs，但跨不同格式 runs 的匹配取第一个 run 的格式。
- **没有任何东西计算字段或公式。** Word 的 TOC/页码字段与 Excel 公式由 office 应用打开时填充（或由 `xlsx_recalc.py`）。
- **编码。** 以 UTF-8 编写规格；辅助工具显式读取 UTF-8。

格式特定的陷阱在各参考中。

## 验证

- 用格式的读取辅助工具重新读取每个输出，检查期望内容是否存在、旧内容是否已消失。
- Word：修订、批注或字段手术后 `docx_validate.py out.docx` 以 0 退出。
- PowerPoint：用 `pptx_render.py` 渲染，并在渲染工具存在时用 `vision_analyze` 检查每张 PNG。
- Excel：`xlsx_read.py --formulas` 列出写入的公式；缓存值重要时运行 `xlsx_recalc.py`。
- 捆绑测试是完整契约：`"$PY" -m pytest tests/ -q`（解释器中需要 pytest）。
