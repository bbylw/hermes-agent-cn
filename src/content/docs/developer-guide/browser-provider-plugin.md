---
sidebar_position: 13
title: "浏览器提供商插件"
description: "如何为 Hermes Agent 构建云浏览器后端插件"
---

# 构建浏览器提供商插件

浏览器提供商插件注册一个**云浏览器后端**：当 `browser.cloud_provider` 选中它时，`browser_exec`（以及 CDP 工具 `browser_cdp`、`browser_dialog`、`browser_vault`）驱动它创建的远程浏览器会话，而不是本地 Chromium。内置提供商——Browserbase、Browser Use 和 Firecrawl——全部作为 `plugins/browser/<name>/` 下的插件发布。你可以通过在旁边放置目录来添加新的，或覆盖捆绑的。

:::tip
浏览器后端是 Hermes 支持的多种**后端插件**之一。其他（各有自己的 ABC）包括 [Web 搜索提供商插件](./web-search-provider-plugin.md)（此 ABC 故意镜像它）、[图像生成](./image-gen-provider-plugin.md)、[视频生成](./video-gen-provider-plugin.md)、[记忆提供商](./memory-provider-plugin.md)、[上下文引擎](./context-engine-plugin.md)、[秘密来源](./secret-source-plugin.md) 和 [模型提供商](./model-provider-plugin.md)。通用的工具/钩子/CLI 插件在[构建 Hermes 插件](./plugins/index.md)中。
:::

## 它如何组合

浏览器提供商**不**实现浏览。它实现**会话生命周期**：创建远程浏览器会话，返回 CDP websocket URL，并在结束时拆除会话。Hermes 把你返回的 CDP URL 交给 `browser_exec`，由它驱动页面——每个提供商都免费获得完整的浏览器工具集（`browser_exec`、`browser_cdp`、`browser_dialog`、`browser_vault`）。

活跃提供商由 `config.yaml` 中的 `browser.cloud_provider` 选择；`browser/session_cloud.py` 中的解析器是纯注册表查询，没有针对特定提供商的条件分支。

## 发现

Hermes 在三个位置扫描浏览器后端：

1. **内置** —— `<repo>/plugins/browser/<name>/`（带 `kind: backend` 自动加载）
2. **用户** —— `~/.hermes/plugins/browser/<name>/`（通过 `plugins.enabled` 或 `hermes plugins enable <name>` 选择启用）
3. **Pip** —— 声明 `hermes_agent.plugins` entry point 的包

每个插件的 `register(ctx)` 调用 `ctx.register_browser_provider(...)`，把实例放入 `agent/browser_registry.py` 的注册表。

## 目录结构

```
plugins/browser/my-backend/
├── __init__.py     # register() 入口
├── provider.py     # BrowserProvider 子类
└── plugin.yaml     # 带 kind: backend 和 provides_browser_providers 的清单
```

`plugin.yaml`：

```yaml
name: browser-my-backend
version: 1.0.0
description: "My cloud browser backend. Requires MY_BACKEND_API_KEY."
author: you
kind: backend
provides_browser_providers:
  - my-backend
```

`__init__.py`：

```python
from plugins.browser.my_backend.provider import MyBackendProvider


def register(ctx) -> None:
    ctx.register_browser_provider(MyBackendProvider())
```

## BrowserProvider ABC

实现 `agent.browser_provider.BrowserProvider`。三个生命周期方法加身份：

```python
from agent.browser_provider import BrowserProvider


class MyBackendProvider(BrowserProvider):
    @property
    def name(self) -> str:
        return "my-backend"          # browser.cloud_provider 配置值

    @property
    def display_name(self) -> str:
        return "My Backend"          # 显示在 `hermes tools` 中

    def is_available(self) -> bool:
        """仅做便宜检查——env var 是否存在、依赖是否可导入。
        无网络调用：在工具注册时和每次 `hermes tools` 绘制时运行。"""
        return bool(os.environ.get("MY_BACKEND_API_KEY"))

    def create_session(self, task_id: str) -> dict:
        """创建远程浏览器会话；返回会话元数据契约。"""
        session = my_api.create_browser(...)
        return {
            "session_name": f"my-backend-{task_id}",  # 唯一会话名称
            "bb_session_id": session.id,              # 提供商会话 ID（用于清理）
            "cdp_url": session.cdp_ws_url,            # CDP websocket URL
            "features": {"stealth": True},            # 你启用的功能标志
        }

    def close_session(self, session_id: str) -> bool:
        """按提供商会话 ID 终止。出错时记录日志并返回 False——
        绝不抛出，以便分发器的清理循环继续。"""
        ...

    def emergency_cleanup(self, session_id: str) -> None:
        """atexit/signal 处理器中的尽力拆除。绝不抛出。"""
        ...
```

### 会话元数据契约

`create_session()` 必须至少返回 `session_name`、`bb_session_id`、`cdp_url` 和 `features`。两个值得了解的怪癖：

- **`bb_session_id` 是为向后兼容保留的遗留键名**——它保存的是*你*的提供商会话 ID，无论厂商。不要重命名它。
- `create_session()` **可能抛出**——凭据缺失抛 `ValueError`，网络/API 失败抛 `RuntimeError`。分发器把这些暴露给用户。这与 `close_session`/`emergency_cleanup` 不同，后者绝不抛出。

可选的 `external_call_id` 键支持托管网关计费。

### `get_setup_schema()` —— `hermes tools` 选择器行

覆盖它以作为浏览器自动化选择器中的一等选项出现，并带 API 密钥提示（可选的 `post_setup` 键命名选择后运行的安装钩子）：

```python
def get_setup_schema(self) -> dict:
    return {
        "name": "My Backend",
        "badge": "paid",
        "tag": "Cloud browser with stealth and proxies",
        "env_vars": [
            {"key": "MY_BACKEND_API_KEY",
             "prompt": "My Backend API key",
             "url": "https://mybackend.example"},
        ],
    }
```

按项目标准，工具后端：如果后端不能通过 `hermes tools` 选择和配置，就不算完成——"手动设置这个 env var"不是集成。

## 用户配置

```yaml
browser:
  cloud_provider: my-backend
```

## 参考实现

`plugins/browser/` 下的三个捆绑提供商是规范示例，按复杂度递增：`firecrawl`（最简单）、`browser_use` 和 `browserbase`（带优雅回退的 stealth/proxy/keep-alive 功能标志，当付费功能不可用时）。复制最接近的一个。

## 检查清单

- [ ] `name` 小写且稳定（用户会写进配置值）
- [ ] `is_available()` 不发任何网络请求
- [ ] `create_session()` 返回完整元数据契约（`bb_session_id` 键名不变）
- [ ] `close_session()` / `emergency_cleanup()` 绝不抛出
- [ ] `get_setup_schema()` 暴露你的 env var，以便 `hermes tools` 能配置后端
- [ ] `plugin.yaml` 声明 `kind: backend` + `provides_browser_providers`
