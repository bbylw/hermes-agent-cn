---
sidebar_position: 3
title: "Document Extraction"
description: "How read_file converts PDFs, Office documents, and notebooks to text — and what to do when a PDF is scanned images"
---

# 文档提取

`read_file` 工具自动把常见文档格式转为可读文本，因此智能体能像读源代码一样检查 PDF 或电子表格。

## 支持的格式

| 格式               | 扩展名                                 | 转换器               | 可用性              |
| ------------------ | -------------------------------------- | -------------------- | ------------------- |
| Jupyter notebooks  | `.ipynb`                               | 内置（stdlib）       | 始终                |
| Word documents     | `.docx`                                | 内置（stdlib）       | 始终                |
| Excel workbooks    | `.xlsx`                                | 内置（stdlib）       | 始终                |
| SQLite databases   | `.db`、`.sqlite`、`.sqlite3`           | 内置（stdlib）       | 始终                |
| PDF                | `.pdf`                                 | 可选 `anydoc` 转换器 | 首次使用时自动安装* |
| Legacy Office      | `.doc`、`.ppt`、`.xls`、`.pptx` 及变体 | 可选 `anydoc` 转换器 | 首次使用时自动安装* |
| OpenDocument       | `.odt`、`.ods`、`.odp`                 | 可选 `anydoc` 转换器 | 首次使用时自动安装* |
| Rich text / eBooks | `.rtf`、`.epub`                        | 可选 `anydoc` 转换器 | 首次使用时自动安装* |

\\* 可选转换器是 `firecrawl-anydoc` 包，在允许安装的地方惰性安装（`config.yaml` 中的 `security.allow_lazy_installs`）。没有它，三个 stdlib 格式仍可用；其他格式回退到二进制文件 guard。

SQLite 文件渲染为 schema 概览而非 dump：每个表的 `CREATE` 语句、行数与前五行，加上索引、视图与触发器列表。数据库以只读打开（`mode=ro&immutable=1`，因此另一个进程持有的实时数据库仍可读而不锁）；预览之外的任何东西，用 `sqlite3` 从终端查询。不是 SQLite 的 `.db`（magic bytes 不匹配）以真实原因被拒绝。Hermes 自己的读 denylist 在提取前应用，因此 `HERMES_HOME` 下的受保护存储保持不可读。

`read_file` 也标记未解决的 git 合并冲突：当返回范围包含平衡的 `<<<<<<< ` / `>>>>>>> ` 标记行时，结果携带 `conflict_blocks: N` 与在它们周围编辑前解决的提示。字符串内或测试 fixture 中的单个标记不计数。

转换输出是 Markdown，通过 `read_file` 的正常 `offset`/`limit` 窗口分页。东亚拼音指南（XLSX `rPh`、DOCX ruby 文本）注释单元格或 run 文本，不是提取值的一部分：持有 東京 与指南 トウキョウ 的单元格读作 `東京`。超过 50 MB 的文档被拒绝以保持工具 turn 有界。

Notebook cell 输出超过 20,000 字符被截断；截断标记携带一个 `jq` 命令，命名 notebook 的完整 shell 引用路径，以便从原文件拉取被省略的输出。

提取与远程终端后端（Docker、Modal、SSH）协作：文件字节跨后端边界传输并在 host 侧转换，因此沙箱内的文档读起来与本地相同。

## 扫描 PDF：覆盖警告

PDF 转换**仅读取文本层**。扫描图像的页面——法律文档、转售包、签名合同、传真常见——没有文本层，静默转为空。 telltale 签名是带空 body 的 section header。

当有意义比例的页面产出无文本（超过文档 20%，或绝对 10+ 页），`read_file` 在提取前加上警告。每个不可读缺口都用其前最后提取的文本——通常是 section divider——标注，因此智能体可以只针对它实际需要的缺口，而不是 OCR 整个文档：

```
[EXTRACTION COVERAGE WARNING: 198 of 311 pages in this PDF yielded no
text. ... Unreadable gaps, each labeled with the last text extracted
before it:
  pages 42-77 (36 pages) — after "Antigua Maintenance Corp Bylaws" (p41)
  pages 92-213 (122 pages) — after "... Covenants, Codes and Regulations" (p91)
  page 224 (1 page) — after "... Insurance Declaration Pages" (p223)
Decide which gaps you actually need — do NOT OCR or render everything. ...]
```

警告列出确切页码范围与恢复路径：

1. **几页——渲染 + vision。** 把页面转为图片，用 vision 工具读取：
   ```bash
   pdftoppm -jpeg -r 150 -f 92 -l 94 document.pdf $TMPDIR/page
   ```
   然后用 `vision_analyze` 检查每张图片。零额外依赖（检测本身需要 poppler）。
2. **许多页——OCR。** `ocr-and-documents` 技能涵盖用 marker-pdf 批量 OCR（90+ 语言，处理公式与表格；~3-5 GB 安装）。

检测使用 poppler 的 `pdftotext` 做每页文本计数。若 poppler 未安装，提取仍可用——覆盖检查静默跳过。

:::tip
智能体自行处理警告——它会提供渲染或 OCR 缺失页。若你自己读提取结果，把"带空 body 的 header"视为扫描 section，而不是缺失。
:::
