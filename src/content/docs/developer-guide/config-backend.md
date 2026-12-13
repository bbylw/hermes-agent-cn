---
sidebar_position: 12
title: "Config Backend Seam"
description: "Where an agent's user config.yaml is read and written: the ConfigBackend seam, the file and remote backends, and the CI lints that keep every caller on it"
---

# Config Backend Seam

智能体用户 `config.yaml` 的每次读取、stat、存在性检查与写入都经过 `hermes_cli/config_backend.py`。后端按进程从 `HERMES_CONFIG_BACKEND` 选择一次，从不从配置值选择：`file` 是默认，`remote` 是 [Remote Config](../user-guide/remote-config.md)（`plugins/config_backends/remote/`）。

## 辅助函数

| 辅助函数                                                                  | 用途                                                                                                                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read_config_doc(path)`                                                   | 解析后的用户层（抛出异常如 `open` + `fast_safe_load`）                                                                                                                |
| `read_config_doc_readonly(path)`                                          | 签名缓存读取；从不修改结果                                                                                                                                            |
| `config_version(path)`                                                    | 变更签名（文件的 stat 元组，或远程版本）                                                                                                                              |
| `config_cache_version(path)`（`config_cache_version_or_none`）            | 解析缓存的签名：stat 元组加上内容摘要，当 mtime 与 ctime 中较晚者比 `utils.RACY_MTIME_WINDOW_NS`（文件后端用 `utils.file_cache_version`）更年轻时；远程后端用远程版本 |
| `config_exists(path)`                                                     | 层是否存在（远程层始终存在）                                                                                                                                          |
| `config_version_or_none(path)` / `version_token(version)`                 | 版本，或缺失时为 None；随版本变化的数字（TUI/会话 `mtime`）                                                                                                           |
| `probe_config_readable(path)`                                             | 层不可读时抛出 `OSError`（不解析）；远程后端在平面无法服务时抛出 `ConfigBackendUnavailable`                                                                           |
| `write_config_document(path, doc)` / `write_config_key(path, key, value)` | 写入；调用方通常使用 `atomic_config_write` / `atomic_config_replace`                                                                                                  |
| `supports_file_tooling()` / `require_file_tooling(what)`                  | 门禁：复制、编辑或备份文件本身的工具（`config edit`、备份/恢复、agent clone）                                                                                         |

只有 `<home>/config.yaml` 是用户层。传给这些辅助函数的任何其他文件（导入源、fixture）都在原地读取与写入，无论选择哪个后端。解析缓存按 `config_cache_version` 而非 `config_version` 键控：在没有 multigrain 时间戳的内核上，tick 内的同大小原地重写保持 mtime、ctime、size 与 inode，因此 stat 元组在整个进程生命周期内锁定较旧的解析（轮换的 `api_key` 是常见受害者）。其他任何缓存派生文件（`auth.json`、配对列表、`.env`、令牌文件、托管 overlay）按键 `utils.file_cache_version(path)`；签名存储并在很久之后比较时（变化检测器的假阳性会重连某物、解析失败记录）传 `always_digest=True`，因为 racy digest 一旦文件稳定就变空（skills manifest、hook-consent、free-tier 与 onboarding stamps）。"近期"按 ctime 与 mtime 两者判断，因为 `cp -p` 或 `rsync --inplace -t` 在写入后恢复更旧的 mtime。绑定到冻结配置快照的 worker 永远不对 `config.yaml` 哈希：其键在那里保持 stat-only，因此内容检查从不打开 agent 文件。按 `config_cache_version` 键控的缓存在远程 poll 安装新层时 miss，与本地文件编辑后完全一样。文件后端下，托管范围（`/etc/hermes`）保持用户层之上的 overlay。远程后端忽略托管的 `config.yaml`：config 与锁仅来自 Remote Config，`hermes doctor` 在文件存在时标记它。托管的 `.env` 在两种模式下都适用。

必须一起变化的相关键（模型切换的 `model.*` 键、TUI 的 `/verbose focus` 切换）通过 `write_config_keys(path, {key: value, ...})`。远程后端把它们作为一次 CAS 写入发送，因此这些键中任一被锁定都会拒绝全部。

## Lints

- `scripts/check_config_yaml_writers.py` 拒绝直接 YAML dump 配置路径。
- `scripts/check_config_yaml_readers.py` 拒绝直接 `open` / `read_text` / `stat` / `exists` / YAML load 配置路径。真正的假阳性（其他产品的配置文件，或已门禁在 `supports_file_tooling()` 上的文件工具）在该行携带 `# config-reader: ok — <why>`。
