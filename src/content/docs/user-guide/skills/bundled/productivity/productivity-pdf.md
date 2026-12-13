---
title: "Pdf — PDF 文件：创建、读取、合并、填充、OCR、编辑文本"
sidebar_label: "Pdf"
description: "PDF 文件：创建、读取、合并、填充、OCR、编辑文本"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Pdf

PDF 文件：创建、读取、合并、填充、OCR、编辑文本。

## Skill metadata

|                |                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Source         | Bundled (installed by default)                                                                                 |
| Path           | `skills/productivity/pdf`                                                                                      |
| Version        | `1.1.0`                                                                                                        |
| Author         | Nous Research                                                                                                  |
| License        | MIT                                                                                                            |
| Platforms      | linux, macos, windows                                                                                          |
| Tags           | `pdf`, `documents`, `forms`, `ocr`, `text-extraction`, `reportlab`, `pypdf`, `pdfplumber`, `pymupdf`, `marker` |
| Related skills | [`microsoft-office`](../../bundled/productivity/productivity-microsoft-office.md)                              |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# PDF Skill

从结构化规格创建 PDF，构建并填充 AcroForm 表单（带布局 linting 和视觉覆盖），提取文本/表格/元数据，合并/拆分/旋转/水印/盖章页面，导出页面图像，管理元数据和附件，加密/解密 —— 使用 pypdf、reportlab 和 pdfplumber。两个吸收的能力位于 references/（在这些任务前读取匹配文件）：

- **扫描/仅图像 PDF 与 OCR**（pymupdf 快速路径、marker-pdf 质量路径、scripts/extract_pymupdf.py + scripts/extract_marker.py）：`references/ocr-extraction.md`
- **通过自然语言提示编辑现有 PDF 中的文本**（nano-pdf CLI）：`references/nano-pdf-editing.md`

## When to Use

- 生成报告、发票或多页文档作为 PDF。
- 从 JSON 规格构建可填充的 AcroForm（文本/复选框/单选/下拉），先 lint 布局。
- 从 PDF 中提取文本、表格（JSON/CSV）、元数据或表单字段值。
- 合并、拆分、旋转、提取页面子集、水印、在坐标处盖章文本/图像、书签或压缩 PDF。
- 导出页面为 PNG 以便视觉审查或 OCR 交接；设置/清除文档元数据；添加/提取文件附件。
- 填充或展平 AcroForm 表单；用密码加密或解密。
- **不** 用于扫描/仅图像 PDF（使用 `references/ocr-extraction.md`）且 **不** 用于像素完美的 HTML 转 PDF 渲染（使用无头浏览器）。

## Prerequisites

- Python 3.10+ 与 `pypdf`、`reportlab`、`pdfplumber`。
- 用 `terminal` 选择解释器。当它已导入这些库时使用 `python`（Hermes Docker 镜像附带它们）。否则，当 `hermes` 在 PATH 上时，让 Hermes 在 Hermes home 下构建其共享、固定的 documents 环境：它在容器重启后存活，从不触及 Hermes 安装本身，并且从多个 agent 并发运行安全。当它不在（terminal 在 Docker sandbox 中运行，没有 Hermes）时，该块在 sandbox home 中构建 venv，使用相同的固定版本。在每个 document skill 中使用这个确切块，以便它们共享一个环境：

  ```bash
  python -c "import pypdf, reportlab, pdfplumber" 2>/dev/null && PY=python || if command -v hermes >/dev/null 2>&1; then
    PY="$(hermes pm environment documents --extra documents --extra documents-pdf)"
  else
    PY="$HOME/.cache/hermes-docs-venv/bin/python"
    "$PY" -c "import docx, openpyxl, pptx, reportlab, pypdf, pdfplumber, pypdfium2" 2>/dev/null || (
      # Safe to run from several agents at once: each caller builds a private venv,
      # a symlink publishes the first finished one atomically, the others delete theirs;
      # a published build is replaced and deleted only while it still fails to import.
      mkdir -p "$HOME/.cache" && cd "$HOME/.cache" && stage="$(mktemp -d hermes-docs-venv.XXXXXX)" || exit 1
      old="$(readlink hermes-docs-venv)"  # the published build, if any (another agent may have just published it)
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
  "$PY" scripts/pdf_create.py --help
  ```

  在每个 document skill 中运行每个助手时用 `"$PY"`。PowerShell（Hermes 运行在该主机上，因此在 PATH）：`$env:PY = hermes pm environment documents --extra documents --extra documents-pdf`。永远不要 `pip install` 到运行 Hermes 的解释器或 `hermes pm environment` 的解释器；Hermes 拥有两者。

- 页面光栅化（`pdf_page_image.py`、覆盖渲染）使用 `pypdfium2`，documents 环境已带（如果你的 `python` 缺它，用上面的命令把 `PY` 切到该环境），或 PATH 上的 poppler `pdftoppm`。脚本回退 pypdfium2 → pdftoppm，当两者都不存在时报告 `{\"rendered\": false, \"missing\": [...]}`（exit 0）。
- 每个助手脚本懒加载导入，若依赖缺失打印安装提示。

## How to Run

所有助手位于 `scripts/`，是 argparse CLI —— 用 `terminal` 工具运行；每个支持 `--help`。它们严格按 UTF-8 读写 JSON，把 JSON 结果打印到 stdout，失败时非零退出。

```bash
python scripts/pdf_create.py spec.json -o out.pdf         # 从 JSON 规格构建 PDF
python scripts/pdf_make_form.py formspec.json -o form.pdf # 从 JSON 规格构建可填充 AcroForm
python scripts/pdf_form_layout.py formspec.json           # 构建前 lint 表单布局
python scripts/pdf_form_layout.py formspec.json --render-overlay boxes.png [--pdf form.pdf]
python scripts/pdf_read.py doc.pdf --text                 # 按页文本（JSON）
python scripts/pdf_read.py doc.pdf --tables --csv-dir t/  # 表格到 JSON + CSV 文件
python scripts/pdf_read.py doc.pdf --meta                 # 元数据、页面尺寸、加密/扫描标志
python scripts/pdf_read.py form.pdf --fields              # 表单字段：名称、类型、值
python scripts/pdf_merge.py a.pdf b.pdf -o merged.pdf [--bookmarks]
python scripts/pdf_split.py doc.pdf --pages 1-3,7 -o part.pdf [--rotate 90]
python scripts/pdf_fill_form.py form.pdf --fields-json values.json -o filled.pdf [--flatten]
python scripts/pdf_secure.py doc.pdf --encrypt -o enc.pdf --user-password your-password
python scripts/pdf_secure.py enc.pdf --decrypt -o dec.pdf --password your-password
python scripts/pdf_watermark.py doc.pdf --stamp mark.pdf -o stamped.pdf [--under]
python scripts/pdf_stamp.py doc.pdf -o out.pdf --text "DRAFT" --x 150 --y 400 \
    --font-size 60 --rotation 45 --opacity 0.3 --color "#cc0000" [--pages 1-3]
python scripts/pdf_stamp.py doc.pdf -o out.pdf --image sig.png --x 400 --y 60 --width 120
python scripts/pdf_page_image.py doc.pdf --pages 1-3 --dpi 150 --out-dir imgs/
python scripts/pdf_meta.py doc.pdf --set-meta --title "T" --author "A" -o out.pdf
python scripts/pdf_meta.py doc.pdf --attach data.csv -o out.pdf
python scripts/pdf_meta.py doc.pdf --list-attachments | --extract-attachments dir/
```

## Quick Reference

| 任务                          | 工具                  | 命令 / API                                                  |
| ----------------------------- | --------------------- | ----------------------------------------------------------- |
| 创建文档（标题、表格、图像）  | reportlab platypus    | `pdf_create.py spec.json -o out.pdf`                        |
| 构建可填充表单                | reportlab acroForm    | `pdf_make_form.py formspec.json -o form.pdf`                |
| Lint 表单布局 / 覆盖图像      | pure python + PIL     | `pdf_form_layout.py formspec.json [--render-overlay o.png]` |
| 按页文本                      | pdfplumber            | `pdf_read.py f.pdf --text`                                  |
| 表格 → JSON/CSV               | pdfplumber            | `pdf_read.py f.pdf --tables`                                |
| 元数据 / 尺寸 / 加密 / 扫描   | pypdf + pdfplumber    | `pdf_read.py f.pdf --meta`                                  |
| 合并（+ 大纲）                | pypdf                 | `pdf_merge.py a.pdf b.pdf -o m.pdf`                         |
| 拆分 / 提取 / 旋转            | pypdf                 | `pdf_split.py f.pdf --pages 2-5 --rotate 90`                |
| 列出 / 填充 / 展平表单        | pypdf                 | `pdf_read.py --fields`、`pdf_fill_form.py`                  |
| 加密 / 解密（AES-256）        | pypdf                 | `pdf_secure.py --encrypt/--decrypt`                         |
| 水印 / 盖章 PDF 页面          | pypdf                 | `pdf_watermark.py f.pdf --stamp w.pdf`                      |
| 在坐标处盖章文本/图像         | reportlab + pypdf     | `pdf_stamp.py f.pdf --text "Sign here" --x 400 --y 60`      |
| 页面 → PNG（审查 / OCR 交接） | pypdfium2 或 pdftoppm | `pdf_page_image.py f.pdf --pages 1-3 --out-dir imgs/`       |
| 设置/清除元数据、附件         | pypdf                 | `pdf_meta.py --set-meta / --attach / --extract-attachments` |
| 压缩内容流                    | pypdf                 | `pdf_split.py f.pdf --pages 1-N --compress`                 |

## Procedure

1. **先检查。** 运行 `pdf_read.py file.pdf --meta`。检查 `encrypted`（如果为 true，先用 `pdf_secure.py --decrypt` 解密）和 `likely_scanned_pages`。如果页面仅图像，用 `pdf_page_image.py --pages <scanned> --dpi 300 --out-dir imgs/` 导出它们，并把 PNG 交给 `references/ocr-extraction.md` 技能 —— 不要把空文本报告为"无内容"。
2. **创建。** 用 `write_file` 写 JSON 规格（元素：`heading`、`paragraph`、`table`、`image`、`pagebreak`；可选 `title`/`author` 元数据；页码自动添加），然后运行 `pdf_create.py`。如果布局重要，用 `vision_analyze` 在渲染的页面图像上视觉验证。
3. **提取。** `--text` 给出按页字符串的 JSON 列表；`--tables` 给出每页行数组，也可以发出 CSV 文件。用 `read_file` 读取结果；永远不要直接目测二进制 PDF。
4. **操作。** `pdf_merge.py` 连接并可以每源文件添加一个书签；`pdf_split.py` 处理页面范围（1-based，例如 `1-3,5,9-`）、90° 步进旋转和 `--compress`。水印通过准备单页盖章 PDF（例如通过 `pdf_create.py`）并用 `pdf_watermark.py` 覆盖；对于单行盖章（"sign here"、对角 DRAFT、角标标签）使用 `pdf_stamp.py` 以文本或图像在显式坐标处。
5. **构建表单。** 写一个表单规格 JSON（字段带 PDF 点中的 `label_box`/`entry_box` —— 见 `references/forms.md`），用 `pdf_form_layout.py` lint 它并修复每个报告的问题，可选地用 `vision_analyze` 审查 `--render-overlay` PNG，然后用 `pdf_make_form.py` 构建并用 `pdf_read.py --fields` 确认。
6. **填充表单。** 列出字段（`--fields`）以了解确切名称和类型，用 `write_file` 写 UTF-8 JSON `{\"FieldName\": \"value\"}`（复选框接受 `true`/`false`；单选/选择值必须匹配字段的导出选项），然后 `pdf_fill_form.py`。用 `--fields` 重新读取以确认值落地。
7. **元数据与附件。** `pdf_meta.py --set-meta` 写入 Title/Author/Subject/Keywords（DocInfo）；`--clear-meta` 删除它们；`--attach`/`--list-attachments`/`--extract-attachments` 往返嵌入文件。
8. **安全。** 用不同的用户/所有者密码和 AES-256 加密。要移除你知道的密码，`--decrypt` 写入未加密副本。
9. **验证**（见下文）再报告成功。

## Pitfalls

- **扫描 PDF**：空的 `extract_text()` 加页面图像意味着没有文本层。路由到 `references/ocr-extraction.md`；不要编造文本。
- **展平限制**：`pdf_fill_form.py --flatten` 使用 pypdf 的展平支持，把 widget 外观转换为页面内容。它对纯文本字段和复选框可靠，但可能丢失或错误渲染异域 widget（富文本、自定义外观流、某些单选组）。用 `vision_analyze` 视觉验证展平输出；万无一失的展平使用外部渲染器（例如 Ghostscript 或 `pdftoppm`+重新组装）作为回退。
- **NeedAppearances**：填充后，查看器只有在外观流存在时才渲染值。填充脚本设置 AcroForm `NeedAppearances` 标志，以便兼容查看器重新生成；某些最小查看器忽略它 —— 如果显示保真度重要就展平。
- **非拉丁表单值**：值正确存储（UTF-16），但字段的默认字体可能缺少字形，因此查看器可以显示空白，即使数据往返。用 `--fields` 验证，而不仅是视觉。
- **压缩期望**：`--compress` 只 deflate 内容流。典型节省 0–20%；对以图像为主或已压缩流的 PDF 没有效果。它不能替代图像降采样（Ghostscript 领域）。
- **权限标志不强制**：所有者密码权限位（禁止打印、禁止复制）是查看器可能遵守的礼貌请求；任何库（包括 pypdf）都可以读取并剥离它们。只有用户密码通过加密真正门控内容。永远不要把权限标志呈现为安全。
- **表格提取是启发式的**：pdfplumber 从标尺线/词对齐检测表格；无边框或合并单元格表格可能需要 `table_settings` 调整或手动清理。
- **页面索引**：助手 CLI 接受 1-based 页面；pypdf API 是 0-based。脚本转换 —— 不要双重转换。
- **旋转盖章文本提取**：pdfplumber 的行分组会扰乱旋转字形（45° 的 "DRAFT" 提取为散乱字母）；用 pypdf 的 `extract_text()` 或渲染图像验证旋转盖章。
- **单选组**：reportlab 需要每组 ≥2 个 `radio()` widget，填充需要斜杠导出值（`\"/red\"`），展平保真度对单选最差 —— 见 `references/forms.md`。
- **元数据范围**：`pdf_meta.py` 只写经典 DocInfo 字典；嵌入的 XMP 元数据（如果有）保持不变，某些查看器可能显示不同值。
- **PDF/A 超出范围**：pypdf/reportlab 不能产生或验证符合的 PDF/A。如果需要归档符合性，通过 `terminal` 工具运行 Ghostscript（例如 `gs -dPDFA=2 -dPDFACompatibilityPolicy=1 -sColorConversionStrategy=UseDeviceIndependentColor -sDEVICE=pdfwrite -o out.pdf in.pdf` 配合适当的 ICC profile）并用 veraPDF 验证 —— 两者都是外部安装，结果仍需验证而非假设。
- 旋转必须是 90 的倍数；加密输入必须在任何其他操作前解密。

## Verification

- 创建/合并/拆分后：`pdf_read.py out.pdf --meta` —— 确认 `page_count`，以及旋转时每页 `rotation`。
- 提取后：检查 JSON 非空并抽查已知字符串或单元格。
- 表单设计循环：`pdf_form_layout.py spec.json` 必须以 0 退出；然后 `--render-overlay boxes.png --pdf form.pdf` 并用 `vision_analyze` 审查 PNG（红色 = 带字段名的 entry boxes，蓝色 = label boxes），询问重叠、错位和与字段分离的标签。迭代 spec → lint → overlay 直到干净。
- 构建表单后：`pdf_read.py form.pdf --fields` 列出每个 spec 字段，类型和选项正确。
- 表单填充后：`pdf_read.py filled.pdf --fields` 并比较值（精确匹配，包括非 ASCII）。
- 盖章后：重新提取文本（旋转盖章用 pypdf）或用 `pdf_page_image.py` 渲染页面并用 `vision_analyze` 检查。
- 元数据/附件编辑后：`pdf_read.py --meta` / `pdf_meta.py --list-attachments`，并重新提取附件以字节比较。
- 加密后：`--meta` 显示 `\"encrypted\": true` 且无密码打开失败；解密后，文本提取与原文匹配。
- 对任何视觉内容（水印、展平表单），渲染并用 `vision_analyze` 检查。
