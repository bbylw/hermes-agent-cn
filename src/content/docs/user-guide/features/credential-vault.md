---
title: "凭据保险库"
description: "用于技能与工具的加密凭据存储"
---

# 凭据保险库

凭据保险库（Credential Vault）是 Hermes 用于存储技能和工具所需敏感凭据的加密本地存储。它会将机密信息保存在 `~/.hermes/` 目录下，使用 Fernet 对称加密，并要求用户在每次会话中解锁。该保险库由 `hermes_cli/vault.py` 实现。

## 概述

凭据保险库提供以下特性：

- **加密存储** — 所有机密信息均使用 Fernet（AES-128-CBC + HMAC-SHA256）加密，加密密钥由用户密码派生
- **基于会话解锁** — 用户在每次会话中输入密码；密码本身不会被持久化存储
- **技能集成** — 技能可以声明所需的机密信息；保险库会按需提示用户输入
- **工具集成** — 工具可以在运行时请求凭据；保险库会自动提示并缓存
- **安全性** — 密码不存储在磁盘上；会话密钥仅保存在内存中

## 工作原理

```
┌─────────────────────────────────────────────────────────────┐
│                    Credential Vault                          │
├─────────────────────────────────────────────────────────────┤
│  ~/.hermes/                                                 │
│  ├── vault.enc          (encrypted secrets)                 │
│  ├── vault.meta.json    (metadata, no secrets)              │
│  └── .vault_session     (session key, ephemeral)            │
├─────────────────────────────────────────────────────────────┤
│  Encryption: Fernet (AES-128-CBC + HMAC-SHA256)            │
│  Key Derivation: PBKDF2-HMAC-SHA256 (100,000 iterations)   │
│  Salt: Random 16 bytes, stored in vault.meta.json          │
└─────────────────────────────────────────────────────────────┘
```

## CLI 命令

### vault init

使用密码初始化保险库：

```bash
hermes vault init
```

提示输入：

- 输入密码（至少 8 个字符）
- 确认密码

创建文件：

- `~/.hermes/vault.enc` — 加密后的空保险库
- `~/.hermes/vault.meta.json` — 盐值与元数据

### vault unlock

为当前会话解锁保险库：

```bash
hermes vault unlock
```

提示输入密码。验证成功后，会话密钥会保存在 `~/.hermes/.vault_session` 中（仅限当前会话有效）。

### vault lock

锁定保险库并清除会话：

```bash
hermes vault lock
```

从内存和磁盘中移除会话密钥。

### vault status

查看保险库状态：

```bash
hermes vault status
```

输出示例：

```
Vault: initialized
Status: locked
Secrets: 5
```

### vault add

添加一项机密信息：

```bash
hermes vault add API_KEY "your-secret-value"
```

或者通过交互式方式添加：

```bash
hermes vault add
# Prompts for name and value
```

### vault get

获取一项机密信息：

```bash
hermes vault get API_KEY
```

### vault list

列出所有机密信息的名称（不显示具体值）：

```bash
hermes vault list
```

### vault remove

移除一项机密信息：

```bash
hermes vault remove API_KEY
```

### vault change-password

更改保险库密码：

```bash
hermes vault change-password
```

使用新密码重新加密所有机密信息。

## 技能集成

技能可以在其 `SKILL.md` 中声明所需的机密信息：

```yaml
---
name: my-skill
required_secrets:
  - API_KEY
  - DATABASE_URL
---
```

激活技能时，Hermes 会检查所需的机密信息是否已存在于保险库中。如果缺失，则会提示用户添加。

### 自动提示

当技能运行并需要某项机密信息时：

1. 保险库检查该机密信息是否存在
2. 如果缺失，则提示用户：“Skill 'my-skill' requires API_KEY. Enter value:”
3. 用户输入对应的值
4. 将该值存入保险库
5. 技能携带该机密信息继续执行

### 编程方式访问

技能可以通过代码访问保险库中的机密信息：

```python
from hermes_cli.vault import get_secret

api_key = get_secret("API_KEY")
```

## 工具集成

工具可以在运行时请求凭据：

```python
from hermes_cli.vault import request_secret

# In tool implementation
token = request_secret("GITHUB_TOKEN", prompt="Enter GitHub token:")
```

保险库将会执行以下步骤：

1. 检查该机密信息是否存在
2. 如果存在，直接返回（并在当前会话期间缓存）
3. 如果不存在，提示用户输入并存储

## 安全模型

### 加密细节

- **加密算法**：Fernet（AES-128-CBC + HMAC-SHA256）
- **密钥派生**：PBKDF2-HMAC-SHA256
- **迭代次数**：100,000
- **盐值**：16 字节随机数据，存储在 `vault.meta.json` 中
- **密码**：永不存储；仅用于派生密钥

### 会话管理

- 会话密钥存储在 `~/.hermes/.vault_session` 中
- 文件权限：0600（仅限所有者访问）
- 终端关闭或调用 `vault lock` 时，会话即过期失效
- 出于设计考量，不提供持久化的“记住我”选项

### 威胁模型

**可防范的威胁：**

- 磁盘被盗（静态加密存储）
- 同一台机器上的其他用户（文件权限隔离）
- 日志中意外泄露机密信息（绝不会记录具体值）

**无法防范的威胁：**

- 解锁状态下的内存转储
- 以同一用户身份运行的恶意代码
- 会话未锁定状态下的物理接触

### 最佳实践

1. **使用高强度密码**（至少 12 个字符，包含大小写字母、数字和符号）
2. **不使用时及时锁定保险库**（`hermes vault lock`）
3. **不要在多台机器之间共享保险库文件**
4. **同时备份 `vault.enc` 和 `vault.meta.json`**（两者缺一不可）
5. **定期轮换机密信息**，使用 `vault change-password` 更改密码

## 配置

保险库设置位于 `~/.hermes/config.yaml`：

```yaml
vault:
  enabled: true
  session_timeout: 3600 # seconds (1 hour)
  auto_lock: true # lock on inactivity
  iterations: 100000 # PBKDF2 iterations
```

## 故障排查

### "Vault not initialized"

请先运行 `hermes vault init`。

### "Vault is locked"

请运行 `hermes vault unlock` 并输入密码。

### "Wrong password"

密码错误时无法解锁保险库。如果忘记密码，必须删除保险库文件并重新初始化（原有机密信息将会丢失）。

### "Permission denied"

确保 `~/.hermes/` 目录归当前用户所有：

```bash
chown -R $(whoami) ~/.hermes/
```

### 忘记密码后的恢复

系统**不提供密码找回功能**。如果忘记密码：

1. 删除 `~/.hermes/vault.enc` 和 `~/.hermes/vault.meta.json`
2. 使用新密码运行 `hermes vault init`
3. 重新添加所有机密信息

## 迁移

### 从环境变量迁移

将现有的环境变量导入保险库：

```bash
hermes vault import-env
```

该命令会扫描常见的机密信息模式并将其导入。

### 导出机密信息

导出加密备份：

```bash
hermes vault export backup.vault
```

在新机器上导入：

```bash
hermes vault import backup.vault
```

## API 参考

### Python API

```python
from hermes_cli.vault import (
    init_vault,
    unlock_vault,
    lock_vault,
    get_secret,
    set_secret,
    list_secrets,
    remove_secret,
    is_unlocked,
    request_secret,
)

# Initialize
init_vault(password="secure-password")

# Unlock
unlock_vault(password="secure-password")

# Store secret
set_secret("API_KEY", "secret-value")

# Retrieve
value = get_secret("API_KEY")

# List names
names = list_secrets()

# Remove
remove_secret("API_KEY")

# Check status
if is_unlocked():
    print("Vault is unlocked")

# Request with prompt
token = request_secret("TOKEN", prompt="Enter token:")
```

### CLI 参考

| 命令                       | 说明                   |
| -------------------------- | ---------------------- |
| `vault init`               | 初始化保险库           |
| `vault unlock`             | 为当前会话解锁         |
| `vault lock`               | 锁定保险库             |
| `vault status`             | 查看状态               |
| `vault add [name] [value]` | 添加机密信息           |
| `vault get <name>`         | 获取机密信息值         |
| `vault list`               | 列出机密信息名称       |
| `vault remove <name>`      | 移除机密信息           |
| `vault change-password`    | 更改密码               |
| `vault import-env`         | 从环境变量导入         |
| `vault export <file>`      | 导出加密备份           |
| `vault import <file>`      | 从备份导入             |

## 另请参阅

- [技能系统](skills.md)
- [配置](../configuration.md)
- [安全](../security.md)