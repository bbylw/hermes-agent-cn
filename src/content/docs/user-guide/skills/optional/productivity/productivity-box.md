---
title: "Box — Box 云存储技能"
sidebar_label: "Box"
description: "Box 云存储技能"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Box

Box 云存储技能。

## 技能元数据

|        |                                                                           |
| ------ | ------------------------------------------------------------------------- |
| 来源   | 可选 — 使用 `hermes skills install official/productivity/box` 安装        |
| 路径   | `optional-skills/productivity/box`                                        |
| 版本   | `1.0.0`                                                                   |
| 作者   | Hermes Agent                                                              |
| 许可证 | MIT                                                                       |
| 平台   | linux, macos, windows                                                     |
| 标签   | `box`, `cloud-storage`, `files`, `api`                                    |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Box 云存储

使用 Box REST API 从命令行管理文件、文件夹、评论、协作、共享链接和元数据。主要用例包括文件上传/下载、文件夹管理、共享以及与其他工作流的集成。

## 先决条件

- 已在 [Box Developer Console](https://app.box.com/developers/console) 配置 **Box 开发者应用**
- **访问令牌**（或用于用户身份验证的 OAuth2 流程）
- **Python 3** 及 `requests` 库

## 配置步骤

### 1. 创建 Box 应用

1. 前往 [Box Developer Console](https://app.box.com/developers/console)
2. 创建新应用（使用 OAuth 2.0 或 JWT 的自定义应用）
3. 配置权限范围（按需选择读取/写入）
4. 记录 **Client ID** 和 **Client Secret**

### 2. 获取访问令牌

**选项 A：开发者令牌（快速测试）**

- 在 Developer Console → 你的应用 → Configuration → Developer Token
- 生成令牌（60 分钟后过期）

**选项 B：OAuth2（生产环境）**

- 使用 OAuth2 流程获取用户访问令牌
- 保存刷新令牌（Refresh Token）以进行长期访问

### 3. 设置环境变量

```bash
export BOX_ACCESS_TOKEN="your_access_token_here"
# Optional: for OAuth2 refresh
export BOX_CLIENT_ID="your_client_id"
export BOX_CLIENT_SECRET="your_client_secret"
export BOX_REFRESH_TOKEN="your_refresh_token"
```

## 核心操作

### 文件操作

**列出文件夹内容：**

```bash
python3 scripts/box_api.py list /path/to/folder
# or by folder ID
python3 scripts/box_api.py list --id 12345
```

**上传文件：**

```bash
python3 scripts/box_api.py upload local_file.txt /remote/folder/
# or to root
python3 scripts/box_api.py upload local_file.txt
```

**下载文件：**

```bash
python3 scripts/box_api.py download 12345 ./local_file.txt
# or by path
python3 scripts/box_api.py download /path/to/file.txt ./local_file.txt
```

**获取文件信息：**

```bash
python3 scripts/box_api.py info 12345
```

**删除文件：**

```bash
python3 scripts/box_api.py delete 12345
```

**移动文件：**

```bash
python3 scripts/box_api.py move 12345 /new/folder/path
```

**复制文件：**

```bash
python3 scripts/box_api.py copy 12345 /destination/folder/
```

### 文件夹操作

**创建文件夹：**

```bash
python3 scripts/box_api.py mkdir "New Folder" /parent/path
```

**删除文件夹：**

```bash
python3 scripts/box_api.py rmdir 12345
```

### 共享与协作

**创建共享链接：**

```bash
python3 scripts/box_api.py share 12345 --access open
# access: open, company, collaborators
```

**添加协作者：**

```bash
python3 scripts/box_api.py collaborate 12345 user@example.com editor
# roles: editor, viewer, previewer, uploader, previewer uploader, viewer uploader, co-owner
```

### 搜索

**搜索文件：**

```bash
python3 scripts/box_api.py search "quarterly report"
```

### 元数据

**获取文件元数据：**

```bash
python3 scripts/box_api.py metadata 12345
```

### 评论

**添加评论：**

```bash
python3 scripts/box_api.py comment 12345 "Great work on this document!"
```

## 高级功能

### 大文件分块上传

对于大于 50MB 的文件，请使用分块上传：

```bash
python3 scripts/box_api.py upload-large large_file.zip /folder/
```

### 批量操作

批量处理多个文件：

```bash
python3 scripts/box_api.py batch upload *.pdf /documents/
```

### Webhook

为文件事件设置 Webhook：

```bash
python3 scripts/box_api.py webhook create /folder/ https://your-server.com/webhook
```

## 错误处理

常见错误及解决方案：

| 错误                    | 原因                   | 解决方案                           |
| ----------------------- | ---------------------- | ---------------------------------- |
| `401 Unauthorized`      | 令牌无效或已过期       | 刷新令牌或获取新的开发者令牌       |
| `403 Forbidden`         | 权限不足               | 检查应用权限范围和文件夹权限       |
| `404 Not Found`         | 文件或文件夹不存在     | 核对 ID 或路径                     |
| `409 Conflict`          | 项目已存在             | 使用其他名称或处理冲突             |
| `429 Too Many Requests` | 触发速率限制           | 等待后使用退避策略重试             |

## 安全最佳实践

1. **切勿将令牌提交到**版本控制系统中
2. **使用环境变量**存储凭据
3. **定期轮换令牌**（开发者令牌将在 60 分钟后过期）
4. **遵循最小权限原则** - 仅申请所需的权限范围
5. **校验文件路径**，防止路径遍历攻击
6. **所有 API 调用均使用 HTTPS**

## 参考文档

- [Box API Reference](https://developer.box.com/reference/)
- [Box Python SDK](https://github.com/box/box-python-sdk)
- [Authentication Guide](https://developer.box.com/guides/authentication/)
- [Rate Limiting](https://developer.box.com/guides/api-calls/permissions-and-errors/rate-limits/)

## 文件说明

本技能包含的脚本：

- `scripts/box_api.py` - 主 API 封装脚本

## 注意事项

- Box API 设有速率限制（通常为每分钟 1000 次请求）
- 大文件（>50MB）需要使用分块上传
- 部分操作需要特定权限
- 开发者令牌将在 60 分钟后过期
- 生产环境中请使用带刷新令牌的 OAuth2
- 文件夹 ID "0" 代表根文件夹
- 文件和文件夹名称区分大小写
