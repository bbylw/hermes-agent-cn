---
title: "Gateway Command Parity"
description: "把 slash commands 从 CLI 映射到 messaging gateway 并保持一致"
---

# Gateway Command Parity

把 slash commands 从 CLI 映射到 messaging gateway 并保持一致。本指南说明 Hermes 如何在 CLI 和 messaging gateway（Telegram、Discord、Slack 等）之间保持 command parity，以及如何在添加新 command 时维护这种一致性。

## Overview

Hermes Agent 支持两种 interface：CLI（terminal）和 messaging gateway（Telegram、Discord、Slack、WhatsApp 等）。为了提供一致的 user experience，slash commands 应该在两个 interface 上 behaves identically。

### Command Flow

```
User Input (CLI or Gateway)
       │
       ▼
┌─────────────────────────────────┐
│     Command Parser               │
│  (gateway/command_parser.py)     │
└─────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│     Command Registry             │
│  (gateway/commands.py)           │
└─────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│     Command Handler              │
│  (cli/commands.py or            │
│   gateway/handlers.py)           │
└─────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────┐
│     Response Formatter           │
│  (CLI: terminal output)         │
│  (Gateway: platform message)     │
└─────────────────────────────────┘
```

## Command Registration

### Central Registry

所有 commands 在 `gateway/commands.py` 中注册：

```python
from dataclasses import dataclass
from typing import Callable, Optional

@dataclass
class Command:
    name: str
    description: str
    handler: Callable
    aliases: list[str] = None
    platforms: list[str] = None  # None = all platforms
    requires_auth: bool = False
    hidden: bool = False

COMMANDS = {
    "help": Command(
        name="help",
        description="Show available commands",
        handler=handle_help,
        aliases=["h", "?"],
    ),
    "status": Command(
        name="status",
        description="Show agent status",
        handler=handle_status,
    ),
    # ... more commands
}
```

### CLI Registration

CLI commands 在 `cli/commands.py` 中注册，引用相同 handler：

```python
# cli/commands.py
from gateway.commands import COMMANDS

def register_cli_commands():
    for name, cmd in COMMANDS.items():
        if cmd.platforms is None or "cli" in cmd.platforms:
            cli.add_command(name, cmd.handler, cmd.description)
```

### Gateway Registration

Gateway commands 在 `gateway/handlers.py` 中注册：

```python
# gateway/handlers.py
from gateway.commands import COMMANDS

def register_gateway_commands():
    for name, cmd in COMMANDS.items():
        if cmd.platforms is None or platform in cmd.platforms:
            register_command(name, cmd.handler)
```

## Command Parity Principles

### 1. Same Handler, Different Formatter

Command logic 应该在 shared handler 中，platform-specific formatting 在 formatter 中：

```python
def handle_status(context):
    """Shared handler - platform agnostic."""
    status = get_agent_status()
    return StatusResponse(
        model=status.model,
        tools=status.tools,
        uptime=status.uptime,
    )

# CLI formatter
def format_status_cli(response):
    print(f"Model: {response.model}")
    print(f"Tools: {', '.join(response.tools)}")
    print(f"Uptime: {response.uptime}")

# Gateway formatter
def format_status_gateway(response):
    return f"**Model:** {response.model}\n**Tools:** {', '.join(response.tools)}\n**Uptime:** {response.uptime}"
```

### 2. Consistent Aliases

Aliases 应该在所有 platform 上工作：

```python
COMMANDS = {
    "help": Command(
        name="help",
        aliases=["h", "?"],  # Works everywhere
        ...
    ),
}
```

### 3. Platform-Specific Commands

Some commands 只在特定 platform 上有意义：

```python
COMMANDS = {
    "voice": Command(
        name="voice",
        description="Toggle voice mode",
        handler=handle_voice,
        platforms=["cli", "telegram"],  # Not Discord
    ),
    "image": Command(
        name="image",
        description="Send image",
        handler=handle_image,
        platforms=["telegram", "discord"],  # Not CLI
    ),
}
```

## Adding a New Command

### Checklist

1. **Define command** in `gateway/commands.py`
2. **Implement handler** (platform-agnostic)
3. **Add CLI formatter** in `cli/commands.py`
4. **Add gateway formatter** in `gateway/handlers.py`
5. **Update help text** in both interfaces
6. **Add tests** for both CLI and gateway
7. **Update documentation**

### Example: Adding `/memory` Command

```python
# 1. Define in gateway/commands.py
COMMANDS["memory"] = Command(
    name="memory",
    description="Manage agent memory",
    handler=handle_memory,
    aliases=["mem"],
)

# 2. Implement handler
def handle_memory(context, action: str = "list", key: str = None, value: str = None):
    memory = context.agent.memory

    if action == "list":
        return MemoryResponse(items=memory.list())
    elif action == "get":
        return MemoryResponse(item=memory.get(key))
    elif action == "set":
        memory.set(key, value)
        return MemoryResponse(success=True)
    elif action == "delete":
        memory.delete(key)
        return MemoryResponse(success=True)

# 3. CLI formatter
def format_memory_cli(response):
    if response.items:
        for item in response.items:
            print(f"{item.key}: {item.value}")
    elif response.item:
        print(f"{response.item.key}: {response.item.value}")
    elif response.success:
        print("Done")

# 4. Gateway formatter
def format_memory_gateway(response):
    if response.items:
        lines = [f"`{item.key}`: {item.value}" for item in response.items]
        return "\n".join(lines)
    elif response.item:
        return f"`{response.item.key}`: {response.item.value}"
    elif response.success:
        return "✅ Done"
```

## Command Categories

### Core Commands

| Command   | Description        | Platforms |
| --------- | ------------------ | --------- |
| `/help`   | Show help          | All       |
| `/status` | Agent status       | All       |
| `/clear`  | Clear conversation | All       |
| `/reset`  | Reset session      | All       |

### Session Commands

| Command    | Description         | Platforms     |
| ---------- | ------------------- | ------------- |
| `/session` | Session info        | All           |
| `/export`  | Export conversation | CLI, Telegram |
| `/import`  | Import conversation | CLI           |

### Tool Commands

| Command   | Description   | Platforms |
| --------- | ------------- | --------- |
| `/tools`  | List tools    | All       |
| `/skills` | List skills   | All       |
| `/memory` | Manage memory | All       |

### Platform-Specific Commands

| Command  | Description | Platforms                |
| -------- | ----------- | ------------------------ |
| `/voice` | Voice mode  | CLI, Telegram            |
| `/image` | Send image  | Telegram, Discord        |
| `/file`  | Send file   | Telegram, Discord, Slack |

## Testing Command Parity

### Unit Tests

```python
# tests/test_command_parity.py
import pytest
from gateway.commands import COMMANDS

def test_command_has_handler():
    for name, cmd in COMMANDS.items():
        assert cmd.handler is not None

def test_command_has_description():
    for name, cmd in COMMANDS.items():
        assert cmd.description

def test_aliases_registered():
    for name, cmd in COMMANDS.items():
        if cmd.aliases:
            for alias in cmd.aliases:
                assert alias not in COMMANDS or COMMANDS[alias] == cmd
```

### Integration Tests

```python
def test_cli_gateway_parity():
    """Ensure commands work identically on both platforms."""
    cli_result = run_cli_command("/status")
    gateway_result = run_gateway_command("/status")

    # Compare semantic content, not exact format
    assert cli_result.model == gateway_result.model
    assert cli_result.tools == gateway_result.tools
```

## Common Issues

### Command Not Found on Gateway

- Check `platforms` list includes gateway platform
- Verify registration in `gateway/handlers.py`
- Check command name spelling

### Different Behavior Between Platforms

- Ensure shared handler is used
- Check platform-specific code paths
- Verify formatter doesn't change semantics

### Missing Help Text

- Update help in both `cli/help.py` and `gateway/help.py`
- Ensure description is set in command definition

## See Also

- [CLI Commands](../user-guide/cli-commands.md)
- [Gateway Setup](../user-guide/messaging.md)
- [Configuration](../configuration.md)
