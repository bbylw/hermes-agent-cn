---
title: "Terminal Environment Plugin"
description: "Hermes Agent terminal tool 的可插拔 backend 接口"
---

# Terminal Environment Plugin

Hermes Agent terminal tool 的可插拔 backend 接口。Terminal tool 通过 `TerminalEnvironment` ABC（`tools/terminal_tool.py`）与所有 execution backend 交互。任何 backend 都必须实现此接口，才能与 Hermes 的 terminal tool、approval system 和 session lifecycle 集成。

本文档描述 interface contract、所有必需和可选方法、以及编写 custom backend 的步骤。

## Overview

Terminal environment 为 agent 提供 shell command execution。Backend 可以在本地、Docker、SSH、Singularity 或任何其他 environment 中执行命令。Hermes 在 `tools/terminal_tool.py` 中提供 base class `TerminalEnvironment`，每个 backend 都会继承它。

### Architecture

```
┌─────────────────────────────────────────────┐
│           Hermes Agent Core                  │
│  ┌──────────────────────────────────────┐   │
│  │     Terminal Tool (terminal_tool.py)  │   │
│  │  ┌────────────────────────────────┐  │   │
│  │  │    TerminalEnvironment ABC     │  │   │
│  │  └────────────────────────────────┘  │   │
│  └──────────────────────────────────────┘   │
└─────────────────────────────────────────────┘
           │
           ├── LocalEnvironment
           ├── DockerEnvironment
           ├── SSHEnvironment
           ├── SingularityEnvironment
           └── YourCustomEnvironment
```

## The `TerminalEnvironment` ABC

Base class 定义在 `tools/environments/terminal_environment.py`（或 `tools/terminal_tool.py`）。所有 backend 必须继承它并实现 required methods。

### Required Methods

```python
class TerminalEnvironment(ABC):
    """Abstract base class for terminal execution environments."""
    
    @abstractmethod
    def execute(self, command: str, timeout: int = 30) -> ExecutionResult:
        """Execute a command and return result."""
        pass
    
    @abstractmethod
    def is_available(self) -> bool:
        """Check if environment is available."""
        pass
    
    @abstractmethod
    def get_name(self) -> str:
        """Return environment name."""
        pass
```

### Optional Methods

```python
class TerminalEnvironment(ABC):
    # ... required methods ...
    
    def setup(self) -> bool:
        """Initialize environment. Return True if successful."""
        return True
    
    def teardown(self) -> None:
        """Clean up resources."""
        pass
    
    def get_working_directory(self) -> str:
        """Get current working directory."""
        return os.getcwd()
    
    def set_working_directory(self, path: str) -> bool:
        """Set working directory. Return True if successful."""
        return False
    
    def get_environment_variables(self) -> dict:
        """Get environment variables."""
        return {}
    
    def set_environment_variable(self, key: str, value: str) -> bool:
        """Set environment variable."""
        return False
```

## ExecutionResult

All `execute()` calls return an `ExecutionResult` object:

```python
@dataclass
class ExecutionResult:
    stdout: str
    stderr: str
    exit_code: int
    duration_ms: int
    timed_out: bool = False
    error: Optional[str] = None
```

## Implementing a Custom Backend

### Step 1: Create Environment Class

```python
from tools.terminal_tool import TerminalEnvironment, ExecutionResult
import subprocess
import time

class MyCustomEnvironment(TerminalEnvironment):
    def __init__(self, config: dict):
        self.config = config
        self._available = False
    
    def get_name(self) -> str:
        return "my-custom"
    
    def is_available(self) -> bool:
        # Check if your backend is available
        return self._available
    
    def setup(self) -> bool:
        # Initialize your backend
        try:
            # ... setup logic ...
            self._available = True
            return True
        except Exception:
            return False
    
    def execute(self, command: str, timeout: int = 30) -> ExecutionResult:
        start_time = time.time()
        try:
            result = subprocess.run(
                command,
                shell=True,
                capture_output=True,
                text=True,
                timeout=timeout
            )
            duration_ms = int((time.time() - start_time) * 1000)
            return ExecutionResult(
                stdout=result.stdout,
                stderr=result.stderr,
                exit_code=result.returncode,
                duration_ms=duration_ms
            )
        except subprocess.TimeoutExpired:
            return ExecutionResult(
                stdout="",
                stderr="Command timed out",
                exit_code=-1,
                duration_ms=int((time.time() - start_time) * 1000),
                timed_out=True
            )
        except Exception as e:
            return ExecutionResult(
                stdout="",
                stderr=str(e),
                exit_code=-1,
                duration_ms=int((time.time() - start_time) * 1000),
                error=str(e)
            )
    
    def teardown(self) -> None:
        # Clean up
        pass
```

### Step 2: Register Backend

Register your backend in `tools/terminal_tool.py`:

```python
# In terminal_tool.py
ENVIRONMENTS = {
    "local": LocalEnvironment,
    "docker": DockerEnvironment,
    "ssh": SSHEnvironment,
    "singularity": SingularityEnvironment,
    "my-custom": MyCustomEnvironment,  # Add here
}
```

Or use dynamic registration:

```python
from tools.terminal_tool import register_environment

register_environment("my-custom", MyCustomEnvironment)
```

### Step 3: Configure

Add to `~/.hermes/config.yaml`:

```yaml
terminal:
  backend: "my-custom"
  my_custom:
    # Backend-specific config
    host: "localhost"
    port: 8080
```

## Backend-Specific Considerations

### Docker Environment

```python
class DockerEnvironment(TerminalEnvironment):
    def __init__(self, config):
        self.image = config.get("image", "python:3.11")
        self.container = None
    
    def setup(self):
        # Pull image, create container
        pass
    
    def execute(self, command, timeout=30):
        # docker exec ...
        pass
```

### SSH Environment

```python
class SSHEnvironment(TerminalEnvironment):
    def __init__(self, config):
        self.host = config["host"]
        self.user = config["user"]
        self.key_path = config.get("key_path")
    
    def execute(self, command, timeout=30):
        # ssh user@host command
        pass
```

### Singularity Environment

```python
class SingularityEnvironment(TerminalEnvironment):
    def __init__(self, config):
        self.image = config["image"]
    
    def execute(self, command, timeout=30):
        # singularity exec image command
        pass
```

## Integration Points

### Approval System

Terminal tool integrates with approval system for dangerous commands。Backend must handle approval callbacks:

```python
def execute_with_approval(self, command, approval_callback):
    if is_dangerous(command):
        approved = approval_callback(command)
        if not approved:
            return ExecutionResult(
                stdout="",
                stderr="Command blocked by approval system",
                exit_code=-1
            )
    return self.execute(command)
```

### Session Lifecycle

Backends should respect session lifecycle:

```python
def on_session_start(self, session_id):
    """Called when session starts."""
    pass

def on_session_end(self, session_id):
    """Called when session ends."""
    pass
```

### Working Directory Persistence

Some backends maintain working directory across calls:

```python
def get_working_directory(self):
    return self._cwd

def set_working_directory(self, path):
    if os.path.isdir(path):
        self._cwd = path
        return True
    return False
```

## Testing Your Backend

### Unit Tests

```python
import pytest
from my_backend import MyCustomEnvironment

def test_availability():
    env = MyCustomEnvironment({})
    assert env.is_available() == False  # Not set up yet

def test_setup():
    env = MyCustomEnvironment({})
    assert env.setup() == True
    assert env.is_available() == True

def test_execute():
    env = MyCustomEnvironment({})
    env.setup()
    result = env.execute("echo hello")
    assert result.stdout.strip() == "hello"
    assert result.exit_code == 0

def test_timeout():
    env = MyCustomEnvironment({})
    env.setup()
    result = env.execute("sleep 10", timeout=1)
    assert result.timed_out == True
```

### Integration Tests

```python
def test_with_terminal_tool():
    from tools.terminal_tool import TerminalTool
    
    tool = TerminalTool(backend="my-custom")
    result = tool.run("echo test")
    assert "test" in result
```

## Best Practices

1. **Always handle timeouts** — never let commands hang indefinitely
2. **Capture both stdout and stderr** — users need both for debugging
3. **Return meaningful exit codes** — 0 for success, non-zero for failure
4. **Clean up resources** — implement teardown properly
5. **Validate inputs** — sanitize commands to prevent injection
6. **Log errors** — but never log secrets
7. **Support working directory** — maintain state across calls
8. **Handle signals** — support SIGINT/SIGTERM for cancellation

## Common Pitfalls

- **Not handling shell escaping** — use `shlex.quote()` for arguments
- **Ignoring exit codes** — always check and return them
- **Blocking on long commands** — use timeout and background execution
- **Leaking resources** — close connections, kill processes
- **Not thread-safe** — terminal tool may be called concurrently

## See Also

- [Terminal Tool Documentation](../tools/terminal.md)
- [Approval System](../security.md)
- [Session Management](../sessions.md)
