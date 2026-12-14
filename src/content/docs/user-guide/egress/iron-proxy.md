# 出站凭证注入代理（iron-proxy）

当 Hermes 在 Docker 终端沙箱中运行你的 Agent 时，该沙箱通常会持有你真实的上游 API 密钥（如 `OPENROUTER_API_KEY`、`OPENAI_API_KEY` 等）。沙箱中遭到提示词注入（prompt-injected）的 Agent 可以通过 `cat ~/.config/openrouter/auth.json` 或 `printenv | grep -i key` 读取并将其窃取外传。

出站代理（egress proxy）解决了这个问题：沙箱中只持有不透明的**代理令牌（proxy tokens）**，绝不持有真实密钥。沙箱的所有出站流量都会路由至宿主机上本地运行的 [iron-proxy](https://github.com/ironsh/iron-proxy) 守护进程（Apache-2.0 协议，Go 编写），由该进程终结 TLS 连接，并在将请求转发至上游之前，将代理令牌替换为真实凭证。即使沙箱被攻破，攻击者拿到的也只是仅在**已配置的可信代理边界**后方才有效的令牌——CA 私钥和代理端点的完整性均属于该边界的一部分。如果流量可以被重定向至攻击者控制的代理基础设施（例如 CA 私钥被盗或代理端点被劫持），该令牌的保护机制将不再有效。

当前版本仅将出站代理接入了 Docker 后端。Modal、Daytona、SSH 和 Singularity 暂**不会**接收代理环境变量或 CA 挂载。

## 它是什么

- 一个运行在宿主机上的 `iron-proxy` 子进程，其固定版本的二进制文件保存在 PM 工具存储目录中
- 一个位于 `~/.hermes/proxy/ca.crt` 的本地 CA 证书，沙箱会信任该证书，以便 iron-proxy 对 TLS 进行中间人（MITM）解密并重写请求头
- 一个位于 `~/.hermes/proxy/proxy.yaml` 的配置文件，列出你允许访问的上游主机以及密钥转换（secrets-transform）映射规则
- 一个 `mappings.json` 文件，记录每个代理令牌与对应真实环境变量之间的映射关系

沙箱会获得 `HTTPS_PROXY=http://host.docker.internal:9090`、`HTTP_PROXY=http://host.docker.internal:9091`，并将 `OPENROUTER_API_KEY` 等标准提供商环境变量设置为不透明的代理令牌。同时还会导出对应的 `HERMES_PROXY_TOKEN_<ENV_NAME>` 别名用于诊断排查。现有的提供商 SDK 会像往常一样读取这些环境变量名，在 `Authorization` 中发送代理令牌，而 iron-proxy 的 `secrets` 转换规则会将其替换为从宿主机守护进程环境中获取的真实密钥值。

## 它不是什么

- 它**不是**入站命令 `hermes proxy`（后者是一个 OAuth 聚合反向代理）。命令不同（`hermes egress`），流量方向也不同。
- 它**不会**介入你的本地终端与提供商之间——仅介入沙箱与提供商之间。
- 它**不会**重写宿主机进程自身发起的进程内 LLM 调用凭证。这些调用仍直接使用你 `.env` 中的密钥。这里的威胁模型针对的是_沙箱_，而非宿主机。

## 快速开始

```bash
# 1. 安装 iron-proxy 二进制文件（固定版本，经过 SHA-256 校验）
hermes egress install

# 2. 运行配置向导：生成 CA，为环境中的每个提供商密钥签发代理令牌，
#    并写入 proxy.yaml。
hermes egress setup

# 3. 启动代理守护进程
hermes egress start

# 4. 检查状态
hermes egress status
```

`hermes egress setup` 会从你的环境中发现提供商密钥。如果你的密钥仅保存在 `~/.hermes/.env` 中（未导出到当前 shell），`setup` 会自动读取该文件——你无需先手动 `export`。

当你在之后重新运行 `setup` 时（例如新增允许列表主机、轮换令牌、切换凭证来源），由于正在运行的守护进程会将配置保留在内存中，向导会先停止该守护进程，然后**询问是否为你重启它**以使更改立即生效。在 TTY 交互终端下它会提示确认；传入 `--restart` 可始终自动重启，传入 `--no-restart` 则保持停止状态。其他时候如需应用配置变更，可使用单条命令 `hermes egress restart` 完成先停后启。

一旦运行起来，Docker 终端后端会自动执行以下操作：

- 将 `~/.hermes/proxy/ca.crt` 挂载到沙箱中的 `/etc/ssl/certs/hermes-egress-ca.crt`
- 设置 `HTTPS_PROXY`、`HTTP_PROXY`、`REQUESTS_CA_BUNDLE`、`SSL_CERT_FILE`、`CURL_CA_BUNDLE`、`NODE_EXTRA_CA_CERTS`，使所有常见 HTTP 运行时都通过代理路由流量并信任该 CA
- 设置 `NODE_OPTIONS=--use-openssl-ca`（追加到你在 `docker_env.NODE_OPTIONS` 中已有的配置之后），使 Node.js 使用由其他 CA 证书包环境变量控制的 OpenSSL 证书存储——关于残余限制，请参阅下方的 [Node.js 非对称 CA 注意事项](#nodejs-asymmetric-ca-caveat)
- 添加 `--add-host=host.docker.internal:host-gateway`，使沙箱在 Linux 上也能访问宿主机侧的代理（macOS 和 Windows 上的 Docker Desktop 会自动处理此映射）
- 在标准提供商环境变量名（例如 `OPENROUTER_API_KEY`）下导出代理令牌，并为每个签发的映射额外导出一个 `HERMES_PROXY_TOKEN_<ENV_NAME>` 诊断别名

## 配置

完整配置位于 `~/.hermes/config.yaml` 的 `proxy:` 节点下。以下内联注释了各默认值；所有配置项均可选。

```yaml
proxy:
  # 总开关。设为 false 时该功能完全不执行任何操作——不下载二进制文件、
  # 不添加 docker 挂载、也不启动子进程。
  enabled: false

  # 隧道监听端口。沙箱通过 http://host.docker.internal:<port> 访问。
  tunnel_port: 9090

  # 首次使用时自动下载固定版本的 iron-proxy 二进制文件。
  auto_install: true

  # iron-proxy 在出站时查找真实上游密钥的来源。
  #   env       — 进程环境变量（默认）。以代理启动时 ~/.hermes/.env 中的
  #               内容作为权威来源。
  #   bitwarden — 每次代理重启时从 Bitwarden Secrets Manager 重新获取。
  #               在 BW Web 应用中轮换密钥无需修改 .env 即可生效。
  #               需要设置 `secrets.bitwarden.enabled: true`。
  credential_source: env

  # 设为 true（默认）时，如果代理已启用但未运行，Docker 后端将拒绝启动沙箱。
  # 设为 false 则在代理不可用时回退到旧版“在沙箱内放置真实凭证”的模式。
  enforce_on_docker: true

  # 当 `credential_source: bitwarden` 但缺少 BWS 访问令牌或 project_id，
  # 或者 bws 未能为已映射的提供商返回任何值时，守护进程默认会抛出异常
  # （符合“我要求使用轮换密钥——不要静默使用过期的环境变量值”的原则）。
  # 设为 true 可重新启用旧版宿主机环境变量回退机制——适用于正准备切换到
  # BW 模式但尚未配置好所有密钥的迁移阶段。
  allow_env_fallback: false

  # 应用于出站流量的 SSRF 拒绝列表。省略或保持 null 以使用安全默认值：
  # 回环地址（v4 + v6）、链路本地地址（包括 169.254.169.254 的云元数据 IP）、
  # RFC1918、IPv6 ULA、IPv4 映射的 IPv6 地址、CGNAT 以及 RFC2544 基准测试网段。
  # 显式设为 `[]` 可完全停用此限制（仅在隔离测试环境中有意义）。
  upstream_deny_cidrs: null

  # 在内置默认列表之外额外允许的上游主机。
  # 支持通配符（`*.foo.com`）。默认列表涵盖 OpenRouter、OpenAI、Anthropic、
  # Google、xAI、Mistral、Groq、Together、DeepSeek 以及 Nous Research。
  extra_allowed_hosts: []
```

### 默认允许的上游主机

```
openrouter.ai           *.openrouter.ai
api.openai.com          api.anthropic.com
generativelanguage.googleapis.com
api.x.ai                api.mistral.ai
api.groq.com            api.together.xyz
api.deepseek.com        inference.nousresearch.com
```

如果你的 Agent 需要访问列表之外的上游服务——例如自托管推理端点、其他云端 LLM 或 MCP 服务器——请将其添加到 `proxy.extra_allowed_hosts`。通配符会针对完整主机名进行匹配（`*.example.com` 匹配 `api.example.com` 和 `staging.example.com`，但不匹配 `example.com` 本身）。

### 默认 SSRF 拒绝 CIDR 列表

无论允许列表如何配置，以下规则都会生效。iron-proxy 会在网络边界处拒绝这些网段，从而防止通过已允许主机名发起的 DNS 重绑定攻击触及 IMDS 或你的内网：

| CIDR                                            | 用途                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `127.0.0.0/8`, `::1/128`                        | 回环地址（v4 + v6）                                                |
| `169.254.0.0/16`, `fe80::/10`                   | 链路本地地址 — **包含位于 `169.254.169.254` 的 AWS / GCP / Azure IMDS** |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | RFC1918 私有网段                                                   |
| `fc00::/7`                                      | IPv6 ULA（唯一本地地址）                                           |
| `::ffff:0:0/96`                                 | IPv4 映射的 IPv6 地址 — 封堵双栈 IMDS 绕过途径                     |
| `100.64.0.0/10`                                 | RFC6598 CGNAT（用于 AWS VPC、K8s Pod 网络）                        |
| `198.18.0.0/15`                                 | RFC2544 基准测试网段                                               |

如需覆盖默认配置：将 `proxy.upstream_deny_cidrs` 设置为你自己的列表。如需完全停用（例如在需要访问回环地址上游的隔离测试中）：将其设为空列表 `[]`。

### 绑定策略

代理永远不会绑定到 `0.0.0.0`。由于 iron-proxy v0.39 每个守护进程仅支持**单一绑定地址**，默认绑定地址取决于具体平台：

- **Linux：** 绑定到 Docker 网桥网关（默认为 `172.17.0.1:<tunnel_port>`）。容器通过 `host.docker.internal` 访问代理，而 `--add-host=host.docker.internal:host-gateway` 正好将其解析为该网桥网关 IP——如果仅绑定回环地址，沙箱内部将无法访问。该网桥 IP 是宿主机 `docker0` 接口上的地址，因此不会暴露给局域网；默认网桥网络上的其他容器**确实**可以访问该地址，但请求仍需提供已签发的代理令牌且目标必须是允许列表中的上游主机。如果未检测到 Docker 网桥（例如未安装或未启动 Docker），绑定地址会回退到回环地址并发出警告。
- **macOS / Windows Docker Desktop：** 绑定到回环地址（`127.0.0.1:<tunnel_port>`）。Docker Desktop 的 VPNkit 会将 `host.docker.internal` 路由至宿主机，因此容器可以访问回环地址，这也是暴露面最小的选择。

即使同一局域网内的其他主机拿到了泄露的代理令牌，也无法使用该代理——上述两种绑定地址均无法从外部网络访问。

我们还将 `metrics.listen: 127.0.0.1:0` 固定下来，以便守护进程内置的指标服务器使用一个临时的回环端口，而不是其默认的 `:9090`——否则它会与 `tunnel_port: 9090` 争抢同一个套接字，导致守护进程因“address already in use”而拒绝启动。请注意，`:0` 临时端口在每次启动时随机分配且不会在任何地方输出，因此指标服务在此固定配置下实际上处于禁用状态。

如果 PATH 中排在前面的恶意 `ip` 垫片程序（shim）企图注入一个非私有 IPv4 地址作为网桥地址（如 `0.0.0.0`、公网地址、组播地址、链路本地地址等），回退到回环地址的机制依然会生效——我们绝不会绑定任何未通过 `ipaddress.IPv4Address` 及 `is_*` 检查验证的地址。

## 支持的认证方案

只要代理令牌出现在匹配的位置，`secrets` 转换规则就会将其替换——它支持的远不止 `Authorization: Bearer`：

| 提供商                                                           | 环境变量                            | 替换位置                                                                                                       |
| ---------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| OpenRouter, OpenAI, Groq, Together, DeepSeek, Mistral, xAI, Nous | `*_API_KEY`                         | `Authorization` 请求头                                                                                         |
| Anthropic 原生                                                   | `ANTHROPIC_API_KEY`                 | `x-api-key` + `Authorization`                                                                                  |
| Azure OpenAI                                                     | `AZURE_OPENAI_API_KEY`              | `api-key` + `Authorization`（`*.openai.azure.com`、`*.cognitiveservices.azure.com`、`*.services.ai.azure.com`） |
| Google AI Studio (Gemini)                                        | `GEMINI_API_KEY` / `GOOGLE_API_KEY` | `x-goog-api-key` 请求头或 `?key=` 查询参数                                                                     |

`GEMINI_API_KEY` 和 `GOOGLE_API_KEY` 会被视为同一个凭证：系统只会签发一个代理令牌，并同时以**这两个**变量名注入到沙箱中；宿主机环境中只要存在其中任意一个，即可满足自动发现条件。

## 未覆盖的提供商

涉及请求签名或由 SDK 动态签发 OAuth 的认证方案无法通过静态请求头替换来完成交换——如果存在这些提供商的环境变量，沙箱中就会持有它们的**真实凭证**，出站隔离保障对这些提供商而言是不完整的：

| 环境变量                                     | 提供商                  | 原因                           |
| -------------------------------------------- | ----------------------- | ------------------------------ |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | AWS Bedrock / SageMaker | 请求采用 SigV4 签名            |
| `GOOGLE_APPLICATION_CREDENTIALS`             | GCP Vertex AI           | 基于服务账号文件动态签发 OAuth |

在大多数开发者的笔记本电脑上，这些环境变量通常是为其他无关工具（如 terraform、gcloud、aws CLI、ECR push）配置的。它们会在配置向导和 `hermes egress status` 中以警告形式显示，但绝不会阻止代理启动。如果你不会在沙箱中使用这些提供商，可以通过 `unset` 取消这些变量以消除警告。
## Bitwarden 集成

如果你已经通过 [`hermes secrets bitwarden setup`](../secrets/bitwarden) 使用 Bitwarden Secrets Manager，出站代理可以从中拉取真实凭据，而不是从 `os.environ` 读取：

```bash
hermes egress setup --from-bitwarden
```

这会将配置设为 `proxy.credential_source: bitwarden`，并从你的 BW 项目中自动发现提供商环境变量名。

### 轮换语义

当配置为 `credential_source: bitwarden` 时，iron-proxy 守护进程**每次启动时**都会通过 `bws secret list <project_id>` 从 BWS 重新获取密钥。因此，密钥轮换流程如下：

1. 在 Bitwarden 网页应用中轮换密钥。
2. 在宿主机上运行 `hermes egress stop && hermes egress start`。
3. 此后启动的沙盒会将代理令牌替换为新值。

无需编辑 `.env` 文件，也无需在宿主机上重启 Hermes。只有代理守护进程会接触到新值——宿主机进程和 `os.environ` 均不受影响。

### 启动时显式报错（Fail-loud）

当配置为 `credential_source: bitwarden` 时，`hermes egress start` 会在向导层进行预检查，同时 `_build_proxy_subprocess_env` 会在守护进程层进行二次检查：

- BWS 访问令牌环境变量未设置 → 拒绝启动，并提示 `unset` 后重新运行，或运行 `hermes egress setup --no-bitwarden` 切换回 env 模式
- `secrets.bitwarden.project_id` 为空 → 拒绝启动，并提示运行 `hermes secrets bitwarden setup`
- `bws secret list` 未返回一个或多个已映射提供商的值 → 拒绝启动，并列出缺失的名称

这是有意为之的设计。在 BW 模式下回退到宿主机环境变量，恰恰会重新引入 BW 路径原本旨在消除的陈旧凭据问题（运维人员选择 BW 正是为了获得密钥轮换保障；静默回退会破坏这一保障）。

配置项 `proxy.allow_env_fallback: true` 可针对迁移场景重新启用旧版行为（“当 BWS 不可达时静默回退到宿主机环境变量”）。当你逐个将密钥迁移至 BW 且希望守护进程使用当前可用的值启动时，可以使用此配置。

### 切换凭据来源

| 来源      | 目标      | 命令                                   |
| --------- | --------- | -------------------------------------- |
| env       | bitwarden | `hermes egress setup --from-bitwarden` |
| bitwarden | env       | `hermes egress setup --no-bitwarden`   |

**在不带上述任一标志的情况下重新运行 `hermes egress setup`，会保留现有的 `credential_source`**——向导拒绝静默降级回 env 模式。这一点很重要，因为一旦配置了 bitwarden 模式，你就选择了其密钥轮换保障；必须显式表明“我要改回 env”，才能更改该设置。

## 斜杠命令

CLI 子命令树：

```
hermes egress install                  # 下载固定版本的 iron-proxy 二进制文件
hermes egress install --force          # 检查并修复托管副本

hermes egress setup                    # 交互式配置向导
hermes egress setup --tunnel-port N    # 覆盖隧道监听端口
hermes egress setup --from-bitwarden   # 使用 BWS 作为凭据来源（启动失败时显式报错）
hermes egress setup --no-bitwarden     # 显式切换回 env 模式
hermes egress setup --rotate-tokens    # 为每个提供商生成全新令牌
                                       #   （默认保留现有令牌）

hermes egress start                    # 启动托管代理守护进程
hermes egress stop                     # 发送 SIGTERM（5 秒宽限期后发送 SIGKILL）
hermes egress restart                  # 停止（若正在运行）然后启动——当上游 SECRETS
                                       #   变更时（如密钥轮换、新增提供商）需要执行
hermes egress reload                   # 通过管理 API 从 proxy.yaml 热重载规则集——
                                       #   无需重启，不中断连接（用于允许列表/映射编辑）

hermes egress status                   # 查看二进制文件 + 配置 + PID + 监听状态 + 映射关系
hermes egress status --show-tokens     # 完整打印代理令牌
                                       #   （默认仅显示脱敏前缀 + 后缀）

hermes egress disable                  # 将 proxy.enabled 设为 false
                                       #   （不会停止正在运行的代理）

hermes egress config                   # 打印 proxy.yaml 的路径以便调试
```

### 令牌轮换

默认情况下，`hermes egress setup` 会**保留**已有提供商的代理令牌。添加新提供商时，仅会为新提供商生成新令牌；现有令牌保持不变。这样可以避免在重新运行配置向导时导致正在运行的沙盒出现 401 错误。

`--rotate-tokens` 会轮换所有令牌：

```bash
hermes egress setup --rotate-tokens
```

当存在现有令牌且 stdin 为 tty 时，向导会提示确认：

```
⚠  --rotate-tokens will invalidate proxy tokens in every running
   Hermes sandbox.  They will start 401-ing against upstreams until restarted.
Type 'rotate' to confirm:
```

非 tty 调用（CI、脚本）会跳过提示——该标志会被视为有意操作。在执行任何覆盖之前，当前的 `mappings.json` 会被复制到带时间戳的同级备份文件中，以便手动恢复：

```
backup: ~/.hermes/proxy/mappings.json.rotated-20260524T143012
```

当 `hermes egress setup` 重写配置或令牌映射时，会停止正在运行的守护进程，因为守护进程在内存中缓存了旧的 YAML 配置。执行 `--rotate-tokens` 之后，请运行：

```bash
hermes egress start
```

已在运行的容器仍持有旧令牌，需要重启才能获取新令牌。新建的持久化 Docker 容器包含 egress-posture 标签，因此 Hermes 不会为新会话复用启用出站代理之前或令牌轮换之前的容器。

## 状态目录结构

托管二进制文件由 PM 负责管理。在检查 PM 选定版本之前，Hermes 会优先使用 `PATH` 中的 `iron-proxy` 可执行文件。如果两者均不存在，`auto_install` 会根据 PM 的延迟安装策略请求固定版本的安装包。显式安装会检查并修复托管条目，而不会强制重新下载有效文件。有关哈希与签名校验，请参阅 [PM 安全工具](../../reference/package-management.md#optional-security-tools)。

守护进程配置、凭据与日志仍按代理作用域存放在 `$HERMES_HOME/proxy/`（默认为 `~/.hermes/proxy/`）下：

| 路径                       | 权限模式 | 用途                                                                                   |
| -------------------------- | -------- | -------------------------------------------------------------------------------------- |
| `~/.hermes/proxy/`（目录） | `0o700`  | 仅限当前用户拥有并可进入                                                               |
| `ca.crt`                   | `0o644`  | 分发到沙盒中的公共 CA 证书                                                             |
| `ca.key`                   | `0o600`  | CA 签名私钥——永不离开宿主机                                                            |
| `proxy.yaml`               | `0o600`  | iron-proxy 配置；每次执行 `setup` 时重写                                               |
| `mappings.json`            | `0o600`  | 沙盒代理令牌 → 上游环境变量映射                                                        |
| `mappings.json.rotated-*`  | `0o600`  | 由 `--rotate-tokens` 创建的备份文件                                                    |
| `iron-proxy.pid`           | `0o600`  | 正在运行的守护进程的 PID                                                               |
| `iron-proxy.nonce`         | `0o600`  | 每次启动生成的随机数（nonce），用于防御 PID 复用                                       |
| `iron-proxy.log`           | `0o600`  | 守护进程 stdout/stderr——**在 v0.39 中包含单次请求记录**                                |
| `audit.log`                | `0o600`  | 预留用于未来二进制版本的独立单次请求审计流；预先创建以确保上游接入该功能时隐私契约成立 |

CA 私钥是最敏感的文件。它在写入第一个字节时即以 `0o600` 权限创建（避免 umask 时间窗口导致的 TOCTOU 竞态条件），并使用 `O_NOFOLLOW` 标志，防止同 UID 攻击者通过植入符号链接对其进行重定向。PID 文件、nonce 文件、守护进程日志和审计日志也采用相同的处理方式。

### iron-proxy v0.39 的日志记录

在当前固定的二进制版本（**v0.39.0**）中，iron-proxy 会将**所有**输出——包括守护进程级诊断信息以及单次请求记录——全部写入 **`~/.hermes/proxy/iron-proxy.log`**。v0.39 的 `config.Log` 结构体没有单独的 `audit_path` 字段，因此无法将单次请求记录路由到专用日志流中。

我们仍然使用 `O_NOFOLLOW` 以 `0o600` 权限预先创建 `~/.hermes/proxy/audit.log`，原因如下：

1. 为未来版本升级预留路径：当固定版本升级到支持 `log.audit_path` 的版本时，单次请求记录将自动写入该文件，无需运维人员重新配置。**在此之前，该文件将保持 0 字节——目前请勿将监控、告警或取证工具指向该文件。** 当前所有日志分析请统一使用 `iron-proxy.log`。
2. 从首字节起即保持 0o600 权限的保障机制，可防止未来上游在 v0.40+ 中于文件尚不存在时按默认 umask 创建该文件。

在版本升级落地之前，请将 `iron-proxy.log` 视为以下两类受众的唯一数据源：

- 守护进程级事件（启动横幅、绑定错误、关闭原因、转换错误）：用于运维与故障排查。
- 单次请求记录（到允许列表上游的 CONNECT 请求、密钥替换触发、允许列表拒绝）：用于取证与合规审计。

这两个文件在多次重启之间均采用追加写入。如果在长期运行的宿主机上需要控制磁盘占用，请使用 logrotate 对其进行轮转。
## 工作原理

```
┌──────────────┐                ┌──────────────┐                ┌─────────────┐
│ Docker       │ CONNECT /     │ iron-proxy    │ HTTPS w/       │ OpenRouter  │
│ sandbox      ├──────────────▶│ (host:9090)   ├───────────────▶│ / OpenAI /  │
│              │ HTTP forward  │               │ real API key   │ Anthropic …  │
│ has:         │ w/ proxy tok  │ mints leaf    │                │             │
│ - proxy tok  │ in Auth hdr   │ cert from CA  │                │             │
│ - CA cert    │               │ matches token │                │             │
│ - HTTPS_PROXY│               │ swaps secret  │                │             │
└──────────────┘               └──────────────┘                └─────────────┘
                                       │
                                       │ daemon + per-request log (combined on v0.39)
                                       ▼
                              ~/.hermes/proxy/iron-proxy.log
                              (~/.hermes/proxy/audit.log reserved for v0.40+ split stream)
```

1. 沙盒发起一个 HTTPS 请求，例如 `POST https://openrouter.ai/v1/chat/completions`，并携带 `Authorization: Bearer hermes-proxy-openrouter-…`（代理令牌，而非真实密钥）。
2. 由于设置了 `HTTPS_PROXY`，该请求会作为 CONNECT 隧道发送到 iron-proxy。
3. iron-proxy 检查允许列表。`openrouter.ai` 在允许范围内。
4. iron-proxy 为 `openrouter.ai` 签发一张由我们的 CA 签名的叶证书，终止 TLS 连接，并检查请求内容。
5. `secrets` 转换规则会匹配 `Authorization` 请求头中的代理令牌字符串，并将其替换为来自 iron-proxy 自身环境变量的真实 `OPENROUTER_API_KEY` 值。
6. 请求被重新加密并转发至 OpenRouter。
7. 在 v0.39 中，该请求会被记录到 `~/.hermes/proxy/iron-proxy.log`。当固定的二进制版本支持拆分日志流（v0.40+）后，逐条请求记录将写入 `~/.hermes/proxy/audit.log`，而守护进程级别的诊断信息将继续留在 `iron-proxy.log` 中。参见[iron-proxy v0.39 的日志记录](#logging-on-iron-proxy-v039)。

发往不在允许列表中的主机（例如 `https://attacker.example.com/leak?key=...`）的请求，会在任何字节离开宿主机之前被以 HTTP 403 拒绝。该拒绝事件会连同上游主机和来源沙盒一并记录在 `iron-proxy.log` 中。

### 向沙盒分发 CA 证书

当 Docker 后端在 `proxy.enabled: true` 且守护进程正在监听的情况下启动容器时，它会在 `docker run` 中添加以下参数：

| 参数                                                               | 用途                                                                                       |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `-v ~/.hermes/proxy/ca.crt:/etc/ssl/certs/hermes-egress-ca.crt:ro` | 以只读方式挂载 CA 证书                                                                     |
| `-e HTTPS_PROXY=http://host.docker.internal:9090`                  | 适用于 Python httpx / curl / Go 默认传输层 / Node fetch                                    |
| `-e HTTP_PROXY=http://host.docker.internal:9091`                   | 适用于处理明文 HTTP 的 curl 与 wget —— 明文 HTTP 转发监听器运行在 `tunnel_port + 1`        |
| `-e NO_PROXY=127.0.0.1,localhost,::1`                              | 让沙盒内的回环开发服务器绕过代理                                                           |
| `-e REQUESTS_CA_BUNDLE=…ca.crt`                                    | 适用于 Python `requests`                                                                   |
| `-e SSL_CERT_FILE=…ca.crt`                                         | 适用于 Python `ssl` 模块 / OpenSSL —— **替换**系统证书库                                   |
| `-e CURL_CA_BUNDLE=…ca.crt`                                        | 适用于 curl —— **替换**系统证书库                                                          |
| `-e NODE_EXTRA_CA_CERTS=…ca.crt`                                   | 适用于 Node.js —— **追加**到系统证书库                                                     |
| `-e NODE_OPTIONS="<your value> --use-openssl-ca"`                  | 适用于 Node.js —— 路由至 OpenSSL 证书库（以追加方式生效；你原有的 `--max-old-space-size` 等参数会被保留） |
| `-e HERMES_EGRESS_PROXY=1`                                         | 供 Agent 读取的哨兵变量，用于识别当前处于代理感知环境中                                    |
| `-e OPENROUTER_API_KEY=<proxy-token>`                              | 标准提供商环境变量名会接收代理令牌，以便现有 SDK 继续正常工作                              |
| `-e HERMES_PROXY_TOKEN_<NAME>=…`                                   | 每个映射的诊断别名；其值与对应的标准提供商环境变量相同                                     |
| `--add-host=host.docker.internal:host-gateway`                     | 仅限 Linux；Docker Desktop 会自动映射该主机名                                              |

#### Node.js 不对称 CA 注意事项

`REQUESTS_CA_BUNDLE` / `SSL_CERT_FILE` / `CURL_CA_BUNDLE` 会**替换**沙盒内的系统 CA 证书库，而 `NODE_EXTRA_CA_CERTS` 只是向其中**追加**证书。沙盒内的 Node.js 进程原则上可以通过打开原始 `net.Socket` 并自行发起 TLS 握手来绕过代理——由于系统 CA 证书库仍然信任真实的上游证书，这类请求在 Node.js 中会成功，而 Python / curl 则会因校验失败而受阻。

`NODE_OPTIONS=--use-openssl-ca` 会追加到你在 `docker_env.NODE_OPTIONS` 中已有的值之后。这会强制 Node 使用受 `SSL_CERT_FILE` 控制的 OpenSSL 证书库，从而缩小这种不对称性。它**无法**覆盖显式向 `tls.connect()` 或 `https.request()` 传入自定义 `ca` 选项的代码，但堵住了最常见的绕过路径。

这是已知的 v1 版本限制。你可以在 [github.com/ironsh/iron-proxy/issues](https://github.com/ironsh/iron-proxy/issues) 关注上游修复进展；在此期间，如果某个沙盒依赖出站隔离来保障安全，请勿在其中运行会打开原始套接字的不可信 Node 代码。

### docker\_env 冲突

如果你在 `docker_env:` 配置块中设置了控制代理的环境变量（虽然罕见但可能发生），当启用 `enforce_on_docker: true` 时，Hermes 会拒绝启动沙盒。这包括以下两类变量：

- 出站控制变量：`HTTPS_PROXY`、`HTTP_PROXY`、`NO_PROXY`、`REQUESTS_CA_BUNDLE`、`SSL_CERT_FILE`、`CURL_CA_BUNDLE`、`NODE_EXTRA_CA_CERTS`
- 真实提供商环境变量：`mappings.json` 中的所有变量名（例如 `OPENROUTER_API_KEY`、`OPENAI_API_KEY`）

错误示例：

```
docker_env in config.yaml overrides egress-proxy variables
['HTTPS_PROXY', 'OPENROUTER_API_KEY']; enforce_on_docker is enabled.
Remove these keys from docker_env or disable enforce_on_docker to
opt out of egress isolation.
```

当 `enforce_on_docker: false` 时，同样的情况只会显示为一条警告，且你在 `docker_env` 中设置的值会生效——这对迁移或测试很有用，但意味着你明确选择**退出**隔离保障。

## PID 与 Nonce 防护

守护进程的 PID 文件在写入时会使用 `O_EXCL` + `O_NOFOLLOW` 并执行属主检查。并发调用 `hermes egress start` 会产生以下两种结果之一：

- 现有 PID 文件指向一个仍在运行的 iron-proxy → 第二次启动会拒绝执行，并提示 "another start in progress" 以及运行 `hermes egress stop` 的建议
- 现有 PID 文件已过期（守护进程曾崩溃） → 第二次启动会删除该文件并重试一次

此外，每次调用 `start_proxy` 都会在两处写入一个全新的随机 nonce：

- 守护进程环境变量中的 `HERMES_IRON_PROXY_NONCE=<nonce>`
- `~/.hermes/proxy/iron-proxy.nonce`（位于 PID 文件同级目录、权限为 0o600）

当 `hermes egress stop`（或其他任何 `_pid_alive` 检查）需要确认某个 PID 仍指向**我们自己的**守护进程（而不是在 iron-proxy 崩溃后被系统重新分配了相同 PID 的无关进程）时，它会读取 `/proc/<pid>/environ` 并查找该 nonce。磁盘上的副本使这一机制能够跨 CLI 调用生效（内存中的 `_proxy_nonce` 是进程级变量，每次调用 `hermes` 都会重置）。

如果 nonce 检查失败，代码会回退到将 `argv[0]` 的文件名部分与 `iron-proxy` 进行匹配。此外，`stop_proxy` 还会在发送 SIGTERM 之前捕获 `/proc/<pid>/stat` 中的进程启动时间（starttime），并在 5 秒宽限期结束后重新校验——如果启动时间发生变化，说明该 PID 在等待期间已被系统回收，此时会抑制 SIGKILL 并输出警告。

## 安全模型

**可防御的威胁：**

- Docker 沙盒中遭受提示词注入的 Agent 通过读取 `printenv` 或凭据文件来窃取并外传真实密钥。
- 沙盒中受损的依赖项向任意主机回连通信——默认拒绝的允许列表会拦截未知目标。
- Agent 访问云元数据端点（`169.254.169.254`）——iron-proxy 默认通过 `upstream_deny_cidrs` 拒绝此类访问，包括 IPv4 映射的 IPv6 地址形式 `::ffff:169.254.169.254`。
- 通过允许列表中的主机名进行 DNS 重绑定以指向私有 IP——拒绝 CIDR 列表是在建立连接时检查，而非在匹配允许列表时检查。
- 同 UID 的本地进程通过读取 iron-proxy 守护进程的环境变量来搜刮密钥——仅会转发映射关系所引用的环境变量名，而不会传递完整的宿主机环境。
- 局域网内的其他主机持有人利用泄露的沙盒代理令牌消耗你的 API 配额——代理仅绑定 Docker 网桥网关（Linux）或回环地址（Docker Desktop），绝不会绑定 `0.0.0.0`，因此无法从外部网络访问。

**无法防御的威胁：**

- 宿主机进程沦陷。如果 Agent 进程本身沦陷，宿主机 `~/.hermes/.env` 中的真实密钥无论如何都会暴露。这是一项针对**沙盒**沦陷的纵深防御特性，而非针对宿主机沦陷的防护。
- **受信任代理边界本身的失守。** 令牌替换机制的前提假设是沙盒信任所挂载的 CA 证书（`/etc/ssl/certs/hermes-egress-ca.crt`），并且流量确实到达**我们的** iron-proxy。如果 CA 私钥被盗，或者沙盒出站流量被重定向到攻击者控制的代理基础设施，中间人攻击者（AiTM）就能出示有效的叶证书，代理令牌也将不再构成有效边界（参见 [MITRE ATT&CK T1588.004](https://attack.mitre.org/techniques/T1588/004/) —— 获取 TLS 证书材料以实施 AiTM）。请相应保护好 CA 私钥（权限为 `0600`，仅限宿主机访问）和代理端点。
- 沙盒进程通过使用原始套接字绕过 `HTTPS_PROXY`。代理无法拦截未路由至其自身的流量。对于 Node.js，可通过 `NODE_OPTIONS=--use-openssl-ca` 部分缓解此问题（参见前文注意事项）。
- 显式挂载到 Docker 中的凭据文件（`terminal.credential_files` 或技能注册的挂载目录）。出站代理仅保护提供商环境变量，不会检查任意挂载的文件。请勿将真实的提供商凭据挂载到强制出站隔离的沙盒中。
- 经由允许列表主机的数据外传。如果 `api.openai.com` 在允许范围内，Agent 仍可将待外传的数据嵌入发往该主机的请求体中。守护进程日志会记录请求曾发生，但无法阻止其内容外传。
- 未覆盖的提供商（AWS Bedrock SigV4、GCP Vertex 服务账号 OAuth）。它们的环境变量仍保留在沙盒内；如果你启用了这些提供商，相关凭据将完全绕过代理。参见[未覆盖的提供商](#uncovered-providers)。
- iron-proxy 内存中的密钥清零问题。该 Go 二进制程序会在进程内存中持有替换后的真实凭据；如果同 UID 的攻击者读取核心转储（core dump）或 `/proc/<pid>/mem`，这些凭据就会暴露。这超出了当前防护层的范围。

## 故障模式

- **未安装二进制文件，且 `auto_install: true`** —— 首次执行 `hermes egress setup` 或 `hermes egress start` 时会自动下载，并依据上游 `checksums.txt` 校验 SHA-256。
- **未安装二进制文件，且 `auto_install: false`** —— `start` 会失败，并给出清晰的手动安装指引提示。
- **`enabled: true` 但代理未运行** —— 当 `enforce_on_docker: true`（默认）时，Docker 沙盒在创建时会拒绝启动并报错说明原因；当 `enforce_on_docker: false` 时，会回退为携带真实凭据直连出站并记录一条警告。
- **端口冲突** —— iron-proxy 会立即退出；`hermes egress start` 会输出最后 20 行日志并以非零状态码退出。
- **上游主机被拒绝** —— 沙盒会从代理收到 HTTP 403 响应，响应体中会说明具体哪个主机未被允许。Agent 会看到该错误并将其上报。
- **请求云元数据 IP（169.254.169.254）** —— 无论允许列表如何配置，都会被 `upstream_deny_cidrs` 拒绝。
- **`docker_env` 与代理控制变量冲突（已开启强制执行）** —— 沙盒创建会被拒绝，并列出冲突的键名。
- **`docker_forward_env` 试图转发受保护的提供商密钥（已开启强制执行）** —— 沙盒创建会被拒绝；请从 `docker_forward_env` 中移除该键，或通过设置 `proxy.enforce_on_docker: false` 退出强制隔离。
- **`docker_extra_args` 覆盖了代理环境变量/网络控制（已开启强制执行）** —— 沙盒创建会被拒绝；用户提供的 `-e HTTPS_PROXY=...`、`--env-file` 或 `--network` 参数会在 Hermes 生成的参数之后生效，从而可能绕过出站隔离。
- **在 `credential_source: bitwarden` 模式下缺少 BWS 访问令牌** —— `hermes egress start` 会拒绝启动，并提示使用 `--no-bitwarden` 作为恢复方式。
- **iron-proxy 在 5 秒内未能绑定端口** —— 进程会被终止，PID 文件会被删除，错误信息中会指明端口以及 `iron-proxy.log` 的末尾内容。
- **并发调用 `hermes egress start`** —— 如果第一个调用启动的守护进程仍在运行，第二次调用会拒绝并提示 "another start in progress"；否则第二次调用会删除过期的 PID 文件并继续执行。
## 故障排查

### "Refusing to start: BWS_ACCESS_TOKEN is not set"

你启用了 `credential_source: bitwarden`，但当前 Shell 中未设置该访问令牌环境变量。你可以选择以下任一方式：

```bash
export BWS_ACCESS_TOKEN=…   # one-shot
hermes egress start
```

或者将其写入 `~/.hermes/.env`。也可以切换回环境变量模式：

```bash
hermes egress setup --no-bitwarden
```

### "iron-proxy exited immediately"

请查看 `~/.hermes/proxy/iron-proxy.log` 的最后 20 行。常见原因包括：

- 端口已被占用 → 修改 `proxy.tunnel_port` 或终止占用 9090 端口的进程
- `proxy.yaml` 无效 → 运行 `hermes egress setup` 重新生成
- CA 证书 / 密钥权限有误 → 执行 `chmod 0o600 ~/.hermes/proxy/ca.key`

### "iron-proxy did not bind \<bind-host\>:9090 within 5s"

守护进程已启动，但未能成功绑定监听地址。这通常意味着二进制文件卡住，或在启动时执行了耗时过长的操作。请检查 `~/.hermes/proxy/iron-proxy.log`。系统会自动终止孤立进程并清理 pidfile，因此你可以直接重试 `hermes egress start`。

### 沙箱连接代理超时（Linux）

容器将 `host.docker.internal` 解析为 Docker 网桥网关，且代理已绑定到该地址，但宿主机防火墙（常见为默认拒绝 INPUT 流量的 `ufw`）丢弃了 `docker0` 上从容器发往宿主机的流量。可在容器内进行验证：

```bash
docker run --rm --add-host host.docker.internal:host-gateway busybox \
  nc -zv -w 3 host.docker.internal 9090
```

如果上述命令超时，而 `hermes egress status` 显示状态为 `listening`，请在防火墙中放行该网桥子网，例如对于 ufw：

```bash
sudo ufw allow in on docker0 to any port 9090 proto tcp
sudo ufw allow in on docker0 to any port 9091 proto tcp
```

（9091 为位于 `tunnel_port + 1` 的明文 HTTP 转发监听端口。）

### 沙箱从代理收到 `HTTP 403`

沙箱内的 Agent 尝试访问未包含在 `proxy.extra_allowed_hosts` 中的主机。403 响应体中会说明具体是哪个主机。如需放行，请将其添加到配置文件中：

```yaml
proxy:
  extra_allowed_hosts:
    - api.example.com
    - "*.staging.example.com"
```

随后运行 `hermes egress setup`（重新生成 `proxy.yaml`）以及 `hermes egress stop && hermes egress start`。

### 沙箱出现 SSL 验证错误

这要么是因为沙箱中未挂载 CA 证书（较少见；当 `proxy.enabled: true` 时，Docker 后端会自动完成挂载），要么是因为你的镜像中的 HTTP 客户端正在读取非标准的环境变量。

```bash
# Inside the sandbox:
cat /etc/ssl/certs/hermes-egress-ca.crt | head -1
# Should print: -----BEGIN CERTIFICATE-----
env | grep -E "^(REQUESTS|CURL|SSL|NODE).*CA"
# Should list all four CA-bundle env vars pointing at /etc/ssl/certs/hermes-egress-ca.crt
```

如果证书不存在，请确认 `proxy.enabled: true` 且 `hermes egress status` 显示 `Listening yes`。如果缺少环境变量，可能是沙箱镜像的 entrypoint 清理了这些变量——请检查你的 `docker_env` 配置。

### 沙箱从上游收到 `HTTP 401`

常见原因有两种：

1. **重新初始化导致令牌被覆盖。** 你运行了 `hermes egress setup --rotate-tokens`（或通过其他方式轮换了令牌），而正在运行的沙箱仍持有旧令牌。请重启这些沙箱。
2. **Bitwarden 刷新静默失败。** 新的快速显式报错行为下通常不会发生这种情况，但如果你设置了 `proxy.allow_env_fallback: true`，守护进程可能会使用过期的环境变量值启动。请检查守护进程的环境（`/proc/<iron-proxy-pid>/environ`）中是否包含预期的 `OPENROUTER_API_KEY` 等变量。

### 父进程终止后出现 "Address in use"

在执行 `hermes egress start` 期间，Hermes 父进程意外终止（例如在监听探测期间按下 Ctrl-C、发生 OOM 或 panic）。新的修复逻辑会在 `Popen` 后立即写入 pidfile，因此孤立进程可以恢复处理：

```bash
hermes egress stop   # finds the orphan via the pidfile, kills it
hermes egress start
```

如果 `hermes egress stop` 提示 "iron-proxy was not running"，但你在 `ps` 中仍能看到该守护进程，说明 pidfile 已不同步。手动恢复步骤如下：

```bash
pkill -TERM iron-proxy
rm -f ~/.hermes/proxy/iron-proxy.pid ~/.hermes/proxy/iron-proxy.nonce
hermes egress start
```

### 检查单次请求行为

在当前锁定的二进制版本（**v0.39**）中，守护进程级事件和单次请求记录均写入 `~/.hermes/proxy/iron-proxy.log`，格式为按行分隔的 JSON。筛选特定上游的请求记录：

```bash
grep '"upstream":"openrouter.ai"' ~/.hermes/proxy/iron-proxy.log | tail -20
```

或者实时查看：

```bash
tail -f ~/.hermes/proxy/iron-proxy.log | jq
```

当锁定版本升级到 v0.40+（新增了 `log.audit_path`）后，单次请求记录将迁移至 `~/.hermes/proxy/audit.log`，而 `iron-proxy.log` 将仅保留守护进程级事件。在此版本升级之前，`audit.log` 只是一个空占位文件（预先以 `0o600` 权限创建，以便后续守护进程继承严格的权限限制）——目前请将你的 logrotate / 监控工具指向 `iron-proxy.log`，并在版本升级后再计划接入 `audit.log`。

## 限制（v1）

- 仅支持 Docker 后端。Modal、Daytona 和 SSH 的接入将在后续单独的 PR 中提供。
- 使用基于签名认证的提供商（AWS SigV4、GCP 服务账号 OAuth）会完全绕过代理——请参阅[未覆盖的提供商](#uncovered-providers)。基于请求头令牌的提供商（bearer、`x-api-key`、`api-key`、`x-goog-api-key`）均已覆盖。
- 上游未提供原生 Windows 二进制文件。请在 Linux / macOS / WSL 上运行。
- 首次生成时会创建一个有效期为 10 年的自签名 CA 证书。轮换证书需要手动执行 `openssl genrsa ...`（或等待后续版本提供 `hermes egress rotate-ca`）。
- 在重写配置或映射后，重新运行 setup 会停止正在运行的守护进程；请重新启动守护进程（若仅变更规则集，可使用 `hermes egress reload`），并在令牌轮换后重启已在运行的沙箱。
- iron-proxy 的内存密钥清零由上游控制。具有 `/proc/<pid>/mem` 读取权限的同 UID 攻击者可以从守护进程内存中读取替换进去的密钥。
- iron-proxy v0.39 每个守护进程仅支持**单个绑定地址**（在 Linux 上绑定 Docker 网桥网关，在 Docker Desktop 上绑定回环地址），并将守护进程事件与单次请求记录合并输出到同一个日志流。待上游新增 `proxy.http_listens`（复数）和 `log.audit_path` 后，即可通过升级版本来接入多地址绑定和专用审计日志流。

## 另请参阅

- 上游项目：[github.com/ironsh/iron-proxy](https://github.com/ironsh/iron-proxy)
- 上游文档：[docs.iron.sh](https://docs.iron.sh/)
- Bitwarden 集成：[`hermes secrets bitwarden`](../secrets/bitwarden)
- Hermes Docker 终端后端：[Docker](../docker)
- 开发者 / 贡献者参考：[出站代理内部机制](../../developer-guide/egress-internals)
