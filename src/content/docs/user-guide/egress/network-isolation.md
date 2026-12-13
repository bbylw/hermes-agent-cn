---
title: "Docker 网络出站隔离"
description: "分段 Docker 网络，使智能体沙箱只能访问允许列表中的主机"
---

# Docker 部署的网络出站隔离

在 Docker 中运行 Hermes 时，默认的 `network_mode: host` 给智能体进程不受限制的出站网络访问。本指南展示如何分段流量，使智能体核心只能访问它需要的服务，同时阻止任意出站连接。

这主要是针对通过 `curl`、`wget` 或工具生成的 shell 命令中的原始 HTTP 进行数据泄露的提示注入攻击的防御。

## 威胁模型

Hermes 的 [SECURITY.md](https://github.com/NousResearch/hermes-agent/blob/main/SECURITY.md) §2 定义了信任模型。终端后端是主要执行边界。然而，运行 `network_mode: host` 时，智能体执行的任何命令都可以到达网络上的任何端点，包括外部端点。

网络出站隔离增加第二层：即使恶意命令在容器内执行，也无法到达允许列表之外的端点。

## 架构

```
┌─────────────────────────────────────────────┐
│  Docker Network: internal (无互联网)         │
│                                             │
│   ┌──────────────┐   ┌──────────────────┐   │
│   │ hermes-agent │   │ hermes-dashboard │   │
│   └──────┬───────┘   └────────┬─────────┘   │
│          │                    │              │
│          ▼                    │              │
│   ┌──────────────┐            │              │
│   │ hermes-gtw   │◄───────────┘              │
│   └──────┬───────┘                           │
│          │                                   │
└──────────┼───────────────────────────────────┘
           │
┌──────────┼───────────────────────────────────┐
│  Docker Network: egress (可联网)              │
│          │                                   │
│          ▼                                   │
│   ┌─────────────────┐                        │
│   │ egress-proxy     │──► 允许的主机          │
│   │ (squid / envoy)  │                       │
│   └─────────────────┘                        │
└──────────────────────────────────────────────┘
```

两个 Docker 网络：

- **`internal`** — 无默认路由，无互联网访问。智能体、仪表板和网关运行于此。
- **`egress`** — 有互联网访问。只有需要访问外部 API 的服务挂载到此网络。

网关服务双归属（同时挂载两个网络），以便接收来自 Telegram/Slack 等的入站消息并转发给内部网络上的智能体。

## Compose 配置

用 `docker-compose.override.yml` 覆盖默认的 `docker-compose.yml`：

```yaml
# docker-compose.override.yml
# 生产部署的网络出站隔离。
#
# 用法：
#   HERMES_UID=$(id -u) HERMES_GID=$(id -g) docker compose up -d
#
# 此配置用隔离的 Docker 网络替代 network_mode: host。

networks:
  internal:
    driver: bridge
    internal: true          # 无默认路由，无互联网
  egress:
    driver: bridge

services:
  gateway:
    network_mode: ""        # 清除 host 模式默认值
    networks:
      - internal
      - egress              # 需要出站访问 Telegram、LLM API
    ports:
      - "127.0.0.1:9119:9119"   # 仪表板代理，仅 localhost

  dashboard:
    network_mode: ""
    networks:
      - internal            # 仅内部，无需出站
```

### 使用出站代理（推荐）

为获得更细粒度控制，将所有出站流量通过带显式允许列表的 HTTP 代理路由：

```yaml
# docker-compose.override.yml（带出站代理）

networks:
  internal:
    driver: bridge
    internal: true
  egress:
    driver: bridge

services:
  gateway:
    network_mode: ""
    networks:
      - internal
      - egress
    environment:
      - HTTP_PROXY=http://egress-proxy:3128
      - HTTPS_PROXY=http://egress-proxy:3128
      - NO_PROXY=hermes,hermes-dashboard,localhost

  dashboard:
    network_mode: ""
    networks:
      - internal

  egress-proxy:
    image: ubuntu/squid:6.10-24.04_edge
    networks:
      - egress
    volumes:
      - ./config/squid-allowlist.conf:/etc/squid/conf.d/allowlist.conf:ro
    restart: unless-stopped
```

`config/squid-allowlist.conf` 示例：

```
# 仅允许 HTTPS CONNECT 到这些主机
acl allowed_hosts dstdomain api.openai.com
acl allowed_hosts dstdomain api.anthropic.com
acl allowed_hosts dstdomain openrouter.ai
acl allowed_hosts dstdomain generativelanguage.googleapis.com
acl allowed_hosts dstdomain api.telegram.org
acl allowed_hosts dstdomain api.github.com
acl allowed_hosts dstdomain discord.com

http_access allow CONNECT allowed_hosts
http_access deny all
```

根据你的 LLM 提供商和消息平台调整允许列表。

## 验证设置

启动堆栈后，验证隔离：

```bash
# 从智能体容器：应失败（无出站）
docker compose exec gateway \
  curl -sf --max-time 5 https://example.com && echo "FAIL: egress not blocked" || echo "OK: egress blocked"

# 从智能体容器：应成功（内部网络）
docker compose exec gateway \
  curl -sf --max-time 5 http://hermes-dashboard:9119/health && echo "OK: internal reachable" || echo "FAIL"

# 使用出站代理时：应成功（允许列表内）
docker compose exec gateway \
  curl -sf --max-time 5 --proxy http://egress-proxy:3128 https://api.openai.com/v1/models && echo "OK" || echo "FAIL"
```

## 限制

- **DNS 解析：** `internal` 网络仍可解析外部 DNS 名称，除非你还运行一个阻止外部查询的本地 DNS 解析器。对大多数威胁模型而言这是可接受的，因为 DNS 解析本身不会泄露有意义的数据。
- **不能替代沙箱后端：** 本指南隔离的是智能体*容器*的网络。如果你使用默认的本地终端后端，工具命令会在同一容器内执行。要获得更强隔离，将网络分段与沙箱化终端后端（Docker、Modal、Daytona）结合使用。
- **平台适配器需要出站：** 网关服务需要出站访问才能到达消息平台 API。如果你添加了新的平台适配器，把它们的 API 端点加入代理允许列表。

## 相关

- [SECURITY.md](https://github.com/NousResearch/hermes-agent/blob/main/SECURITY.md) — Hermes 信任模型与漏洞报告
- [Docker](../docker.md) — 在容器中运行 Hermes
- [出站代理](iron-proxy.md) — 沙箱的凭证注入防火墙
- [docker-compose.yml](https://github.com/NousResearch/hermes-agent/blob/main/docker-compose.yml) — 默认 compose 配置
