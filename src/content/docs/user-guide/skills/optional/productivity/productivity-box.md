---
title: "Box — Box Cloud Storage skill"
sidebar_label: "Box"
description: "Box Cloud Storage skill"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Box

Box Cloud Storage skill。

## Skill metadata

|           |                                                                           |
| --------- | ------------------------------------------------------------------------- |
| Source    | Optional — install with `hermes skills install official/productivity/box` |
| Path      | `optional-skills/productivity/box`                                        |
| Version   | `1.0.0`                                                                   |
| Author    | Hermes Agent                                                              |
| License   | MIT                                                                       |
| Platforms | linux, macos, windows                                                     |
| Tags      | `box`, `cloud-storage`, `files`, `api`                                    |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Box Cloud Storage

使用 Box 的 REST API 从命令行管理 files、folders、comments、collaborations、shared links 和 metadata。Primary use cases 是 file upload/download、folder management、sharing 以及与其他 workflows 的 integration。

## Prerequisites

- **Box Developer App** configured at [Box Developer Console](https://app.box.com/developers/console)
- **Access Token**（或用于 user authentication 的 OAuth2 flow）
- **Python 3** with `requests` library

## Setup

### 1. Create Box App

1. Go to [Box Developer Console](https://app.box.com/developers/console)
2. Create new app (Custom App with OAuth 2.0 or JWT)
3. Configure scopes (Read/Write as needed)
4. Note **Client ID** and **Client Secret**

### 2. Get Access Token

**Option A: Developer Token (quick testing)**

- In Developer Console → your app → Configuration → Developer Token
- Generate token (expires in 60 minutes)

**Option B: OAuth2 (production)**

- Use OAuth2 flow to get user access token
- Store refresh token for long-term access

### 3. Set Environment Variables

```bash
export BOX_ACCESS_TOKEN="your_access_token_here"
# Optional: for OAuth2 refresh
export BOX_CLIENT_ID="your_client_id"
export BOX_CLIENT_SECRET="your_client_secret"
export BOX_REFRESH_TOKEN="your_refresh_token"
```

## Core Operations

### File Operations

**List folder contents:**

```bash
python3 scripts/box_api.py list /path/to/folder
# or by folder ID
python3 scripts/box_api.py list --id 12345
```

**Upload file:**

```bash
python3 scripts/box_api.py upload local_file.txt /remote/folder/
# or to root
python3 scripts/box_api.py upload local_file.txt
```

**Download file:**

```bash
python3 scripts/box_api.py download 12345 ./local_file.txt
# or by path
python3 scripts/box_api.py download /path/to/file.txt ./local_file.txt
```

**Get file info:**

```bash
python3 scripts/box_api.py info 12345
```

**Delete file:**

```bash
python3 scripts/box_api.py delete 12345
```

**Move file:**

```bash
python3 scripts/box_api.py move 12345 /new/folder/path
```

**Copy file:**

```bash
python3 scripts/box_api.py copy 12345 /destination/folder/
```

### Folder Operations

**Create folder:**

```bash
python3 scripts/box_api.py mkdir "New Folder" /parent/path
```

**Delete folder:**

```bash
python3 scripts/box_api.py rmdir 12345
```

### Sharing & Collaboration

**Create shared link:**

```bash
python3 scripts/box_api.py share 12345 --access open
# access: open, company, collaborators
```

**Add collaborator:**

```bash
python3 scripts/box_api.py collaborate 12345 user@example.com editor
# roles: editor, viewer, previewer, uploader, previewer uploader, viewer uploader, co-owner
```

### Search

**Search files:**

```bash
python3 scripts/box_api.py search "quarterly report"
```

### Metadata

**Get file metadata:**

```bash
python3 scripts/box_api.py metadata 12345
```

### Comments

**Add comment:**

```bash
python3 scripts/box_api.py comment 12345 "Great work on this document!"
```

## Advanced Features

### Chunked Upload for Large Files

For files > 50MB, use chunked upload:

```bash
python3 scripts/box_api.py upload-large large_file.zip /folder/
```

### Batch Operations

Process multiple files:

```bash
python3 scripts/box_api.py batch upload *.pdf /documents/
```

### Webhooks

Set up webhooks for file events:

```bash
python3 scripts/box_api.py webhook create /folder/ https://your-server.com/webhook
```

## Error Handling

Common errors and solutions:

| Error                   | Cause                     | Solution                                 |
| ----------------------- | ------------------------- | ---------------------------------------- |
| `401 Unauthorized`      | Invalid/expired token     | Refresh token or get new developer token |
| `403 Forbidden`         | Insufficient permissions  | Check app scopes and folder permissions  |
| `404 Not Found`         | File/folder doesn't exist | Verify ID or path                        |
| `409 Conflict`          | Item already exists       | Use different name or handle conflict    |
| `429 Too Many Requests` | Rate limit                | Wait and retry with backoff              |

## Security Best Practices

1. **Never commit tokens** to version control
2. **Use environment variables** for credentials
3. **Rotate tokens regularly** (developer tokens expire in 60 min)
4. **Use least privilege** - request only needed scopes
5. **Validate file paths** to prevent path traversal
6. **Use HTTPS** for all API calls

## Reference Documentation

- [Box API Reference](https://developer.box.com/reference/)
- [Box Python SDK](https://github.com/box/box-python-sdk)
- [Authentication Guide](https://developer.box.com/guides/authentication/)
- [Rate Limiting](https://developer.box.com/guides/api-calls/permissions-and-errors/rate-limits/)

## Files

Scripts available in this skill:

- `scripts/box_api.py` - Main API wrapper

## Notes

- Box API has rate limits (typically 1000 requests per minute)
- Large files (>50MB) require chunked upload
- Some operations require specific permissions
- Developer tokens expire after 60 minutes
- For production, use OAuth2 with refresh tokens
- Folder ID "0" represents root folder
- File/folder names are case-sensitive
