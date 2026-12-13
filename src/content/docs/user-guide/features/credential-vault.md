---
title: "Credential Vault"
description: "Encrypted credential storage for skills and tools"
---

# Credential Vault

Credential Vault 是 Hermes 用于存储 skills 和 tools 所需敏感凭据的加密本地存储。它会把 secrets 保存在 `~/.hermes/` 下，使用 Fernet 对称加密，并要求用户在每次会话中解锁。Vault 由 `hermes_cli/vault.py` 实现。

## Overview

Credential Vault 提供：

- **Encrypted storage** — 所有 secrets 用 Fernet（AES-128-CBC + HMAC-SHA256）加密，密钥派生自用户密码
- **Session-based unlocking** — 用户在每次会话中输入密码；密码本身不会被持久化
- **Skill integration** — skills 可以声明所需 secrets；vault 会按需提示用户
- **Tool integration** — 工具可以在运行时请求 credentials；vault 会自动提示并缓存
- **Security** — 密码不存储在磁盘上；session 密钥仅保存在内存中

## How It Works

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

## CLI Commands

### vault init

Initialize vault with a password:

```bash
hermes vault init
```

Prompts:

- Enter password (min 8 characters)
- Confirm password

Creates:

- `~/.hermes/vault.enc` — encrypted empty vault
- `~/.hermes/vault.meta.json` — salt and metadata

### vault unlock

Unlock vault for current session:

```bash
hermes vault unlock
```

Prompts for password。成功后 session key 保存在 `~/.hermes/.vault_session`（仅当前 session）。

### vault lock

Lock vault and clear session:

```bash
hermes vault lock
```

Removes session key from memory/disk。

### vault status

Check vault status:

```bash
hermes vault status
```

Output:

```
Vault: initialized
Status: locked
Secrets: 5
```

### vault add

Add a secret:

```bash
hermes vault add API_KEY "your-secret-value"
```

Or interactively:

```bash
hermes vault add
# Prompts for name and value
```

### vault get

Retrieve a secret:

```bash
hermes vault get API_KEY
```

### vault list

List all secret names (values not shown):

```bash
hermes vault list
```

### vault remove

Remove a secret:

```bash
hermes vault remove API_KEY
```

### vault change-password

Change vault password:

```bash
hermes vault change-password
```

Re-encrypts all secrets with new password。

## Skill Integration

Skills can declare required secrets in their `SKILL.md`:

```yaml
---
name: my-skill
required_secrets:
  - API_KEY
  - DATABASE_URL
---
```

When skill is activated, Hermes checks if required secrets exist in vault。If missing, prompts user to add them。

### Automatic Prompting

When a skill runs and needs a secret:

1. Vault checks if secret exists
2. If missing, prompts user: "Skill 'my-skill' requires API_KEY. Enter value:"
3. User enters value
4. Value stored in vault
5. Skill continues with secret

### Programmatic Access

Skills can access vault secrets:

```python
from hermes_cli.vault import get_secret

api_key = get_secret("API_KEY")
```

## Tool Integration

Tools can request credentials at runtime:

```python
from hermes_cli.vault import request_secret

# In tool implementation
token = request_secret("GITHUB_TOKEN", prompt="Enter GitHub token:")
```

The vault will:

1. Check if secret exists
2. If yes, return it (cached for session)
3. If no, prompt user and store

## Security Model

### Encryption Details

- **Algorithm**: Fernet (AES-128-CBC + HMAC-SHA256)
- **Key Derivation**: PBKDF2-HMAC-SHA256
- **Iterations**: 100,000
- **Salt**: 16 random bytes, stored in `vault.meta.json`
- **Password**: Never stored; only used to derive key

### Session Management

- Session key stored in `~/.hermes/.vault_session`
- File permissions: 0600 (owner only)
- Session expires when terminal closes or `vault lock` called
- No persistent "remember me" option by design

### Threat Model

**Protected against:**

- Disk theft (encrypted at rest)
- Other users on same machine (file permissions)
- Accidental secret exposure in logs (values never logged)

**Not protected against:**

- Memory dumps while unlocked
- Malicious code running as same user
- Physical access with unlocked session

### Best Practices

1. **Use strong passwords** (min 12 characters, mixed case, numbers, symbols)
2. **Lock vault when not in use** (`hermes vault lock`)
3. **Don't share vault files** between machines
4. **Backup vault.enc and vault.meta.json** together (both needed)
5. **Rotate secrets periodically** using `vault change-password`

## Configuration

Vault settings in `~/.hermes/config.yaml`:

```yaml
vault:
  enabled: true
  session_timeout: 3600 # seconds (1 hour)
  auto_lock: true # lock on inactivity
  iterations: 100000 # PBKDF2 iterations
```

## Troubleshooting

### "Vault not initialized"

Run `hermes vault init` first。

### "Vault is locked"

Run `hermes vault unlock` and enter password。

### "Wrong password"

Vault cannot be unlocked without correct password。If forgotten, must delete vault files and reinitialize (secrets lost)。

### "Permission denied"

Ensure `~/.hermes/` is owned by current user:

```bash
chown -R $(whoami) ~/.hermes/
```

### Lost Password Recovery

There is **no password recovery**。If password is lost:

1. Delete `~/.hermes/vault.enc` and `~/.hermes/vault.meta.json`
2. Run `hermes vault init` with new password
3. Re-add all secrets

## Migration

### From Environment Variables

Import existing env vars into vault:

```bash
hermes vault import-env
```

Scans for common secret patterns and imports them。

### Export Secrets

Export for backup (encrypted):

```bash
hermes vault export backup.vault
```

Import on new machine:

```bash
hermes vault import backup.vault
```

## API Reference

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

### CLI Reference

| Command                    | Description             |
| -------------------------- | ----------------------- |
| `vault init`               | Initialize vault        |
| `vault unlock`             | Unlock for session      |
| `vault lock`               | Lock vault              |
| `vault status`             | Show status             |
| `vault add [name] [value]` | Add secret              |
| `vault get <name>`         | Get secret value        |
| `vault list`               | List secret names       |
| `vault remove <name>`      | Remove secret           |
| `vault change-password`    | Change password         |
| `vault import-env`         | Import from environment |
| `vault export <file>`      | Export encrypted backup |
| `vault import <file>`      | Import from backup      |

## See Also

- [Skills System](skills.md)
- [Configuration](../configuration.md)
- [Security](../security.md)
