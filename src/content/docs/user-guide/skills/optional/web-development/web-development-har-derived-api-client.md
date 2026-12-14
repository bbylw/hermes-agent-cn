---
title: "基于 HAR 推导 API 客户端 — 将网站 XHR 录制为 HAR 并推导 HTTP 客户端"
sidebar_label: "基于 HAR 推导 API 客户端"
description: "将网站 XHR 录制为 HAR 并推导 HTTP 客户端"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# 基于 HAR 推导 API 客户端

将网站 XHR 录制为 HAR，并推导出 HTTP 客户端。

## 技能元数据

|        |                                                                                               |
| ------ | --------------------------------------------------------------------------------------------- |
| 来源   | 可选 — 使用 `hermes skills install official/web-development/har-derived-api-client` 安装      |
| 路径   | `optional-skills/web-development/har-derived-api-client`                                      |
| 版本   | `0.1.0`                                                                                       |
| 作者   | Hermes Agent                                                                                  |
| 许可证 | MIT                                                                                           |
| 平台   | linux, macos, windows                                                                         |
| 标签   | `Browser`, `HAR`, `API`, `Reverse-Engineering`, `Playwright`                                  |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 基于 HAR 推导的 API 客户端

用真实浏览器操作网站一次并将网络流量录制到 HAR 文件中，再将该 HAR 提炼为网站的私有 JSON API，从而直接通过纯 HTTP 调用它——比每次请求都通过浏览器控制页面更省成本、速度也快得多。致谢：该技巧由 Jared Longster 提出，由 Dax（thdxr）推广。此方法仅用于捕获与重放；它**不会**绕过身份验证、解决验证码（CAPTCHA）或突破反爬检测——如果网站需要已登录会话，你需要沿用其请求头/Cookie，而不是伪造它们。

这些脚本仅依赖标准库与 Playwright：捕获阶段需要 Playwright，推导阶段为纯标准库实现，重放阶段只需要 `requests`/`httpx`（或 `curl`）。

覆盖**所有 Hermes 浏览器路径**：`browser_exec` 驱动的默认本地 Chromium，以及云端/远程后端（Browserbase、Browser-Use、Firecrawl）和任意 `/browser connect` CDP 端点。脚本包含两个捕获器——一个用于你主动启动的浏览器，另一个用于通过 CDP 附加的浏览器——因为这两种情况下 HAR 录制的工作方式不同（参见“运行方式”）。

## 适用场景

- “为 &lt;网站&gt; 构建一个 CLI/客户端”——推导出它的 API，而不是编写点击脚本。
- “这个网站没有公开 API，但页面明显在获取 JSON。”
- 当你正准备为了同一查询反复循环调用 `browser_exec` 导航时——停下来，一次性推导出该端点。
- 逆向分析自动补全、搜索、信息流或结账流程的 XHR 请求。
- 你在云端后端（Browserbase / Browser-Use / Firecrawl）或通过 `/browser connect` 捕获了一个会话，希望直接调用其 API 而无需继续租用浏览器。

## 前置条件

- Playwright + 浏览器二进制文件（仅捕获步骤需要）：
  - 运行 `pip install playwright`，然后运行 `playwright install chromium --no-shell`
  - （如果系统中的 Playwright 已在 `~/.cache/ms-playwright` 下存有浏览器，可直接复用。）
- 重放步骤需要 `requests` 或 `httpx`（使用标准库 `urllib` 也可）。
- 无需 API 密钥。客户端所需的任何密钥或令牌均来自 HAR 捕获的结果。
- 对于 CDP 路径（`har_capture_cdp.py`）：需要一个可访问的 CDP 端点。在 Hermes 中运行 `/browser connect` 可输出当前活动端点，或从配置中读取 `BROWSER_CDP_URL` / `browser.cdp_url`。云端后端通常将其暴露为 `cdpUrl`/`connectUrl`。

## 运行方式

脚本位于本技能的 `scripts/` 目录下，通过 `terminal` 工具调用。**根据浏览器路径选择捕获器**——这是最容易出错的地方：

| 浏览器路径                                  | Hermes 的连接方式     | 捕获器               |
| ------------------------------------------- | --------------------- | -------------------- |
| 本地 Chromium（`browser_exec` 默认浏览器）  | 本地启动              | `har_capture.py`     |
| Browserbase / Browser-Use / Firecrawl（云端） | **CDP** (`cdpUrl`)    | `har_capture_cdp.py` |
| `/browser connect <url>` / `BROWSER_CDP_URL` | **CDP**               | `har_capture_cdp.py` |

经验法则：**如果浏览器是由 Hermes _启动_ 的，使用 `har_capture.py`；如果是通过 CDP _连接_ 到已有浏览器，使用 `har_capture_cdp.py`。** `har_capture.py` 使用 Playwright 的 `record_har_path`，该功能仅在本地拥有的上下文中可用。`har_capture_cdp.py` 则通过 `connect_over_cdp()` 附加，并从 `page.on("request"/"response")` 事件组装 HAR，因为在已连接的浏览器上无法使用 `record_har_path`。

随后，无论哪条路径，都执行：

- `har_to_client.py` — 将 HAR 过滤为 XHR/fetch/JSON 请求，按端点分组，并打印参数、请求头、请求体以及重放提示（User-Agent / Cookie / 认证信息）。

请基于本技能目录解析路径。标准工作流如下：

```bash
# 1a. Capture, LOCAL browser (Hermes launched it)
python3 scripts/har_capture.py "https://SITE/" out.har \
  --action "fill:input[name=search]:my query" --action "sleep:3" --wait 2

# 1b. Capture, CDP browser (cloud backend or /browser connect)
#     get the endpoint from /browser connect or BROWSER_CDP_URL
python3 scripts/har_capture_cdp.py "ws://HOST/devtools/browser/..." out.har \
  --goto "https://SITE/" --action "fill:input[name=search]:my query" \
  --action "sleep:3" --wait 2

# 2. Derive — read the endpoints out of the HAR
python3 scripts/har_to_client.py out.har --host SITE --max-body 400

# 3. Replay — write a tiny client from the printed endpoint (see Procedure)
```

## 快速参考

```
har_capture.py <url> <out.har> [--wait S] [--headed] [--action SPEC ...]
  action SPEC:  fill:SELECTOR:TEXT | press:SELECTOR:KEY | click:SELECTOR
                goto:URL | sleep:SECONDS      (run in order after page load)
  use when Hermes LAUNCHED the browser (local browser_exec default)

har_capture_cdp.py <cdp_url> <out.har> [--goto URL] [--wait S] [--action SPEC ...]
  same action SPEC; attaches to an existing CDP browser and does NOT close it
  use for cloud backends (Browserbase/Browser-Use/Firecrawl) & /browser connect

har_to_client.py <in.har> [--host SUBSTR] [--include-static] [--max-body N]
  default: keeps only XHR/fetch/JSON; --host narrows to one domain
  prints per endpoint: query params, non-boring req headers, req body sample,
                       response status/content-type + body sample
  prints "### Replay hints": the browser User-Agent, cookie/auth presence
```

## 操作流程

0. **按路径选择捕获器**（见“运行方式”表格）。本地启动 → `har_capture.py`；通过 CDP 连接 → `har_capture_cdp.py`。在 Hermes 中，当云端/远程后端处于活动状态时，`/browser connect` 会显示 CDP 端点。
1. **定位交互元素。** 使用 `browser_exec`（`new_tab(url)` + `wait_for_load()`，或带 `--headed` 的捕获）打开网站，通过 `js()` 查看要输入或点击的选择器，并确认是否触发了 JSON XHR：`js("performance.getEntriesByType('resource').filter(e => ['xmlhttprequest','fetch'].includes(e.initiatorType)).map(e => e.name)")`。
2. **通过 `terminal` 工具捕获 HAR。** 按顺序编排 `--action` 以触发请求：先 `fill` 输入框，然后 `sleep` 足够长的时间等待防抖 XHR 发出，并且务必在末尾保留 `--wait` 让延迟响应完成刷新。两个捕获器都会内嵌响应体，以便推导出的客户端看到真实的数据结构。
3. **使用 `har_to_client.py --host <domain>` 进行推导。** 从输出中读取：请求方法、URL/路径模板（数字/UUID 片段会折叠为 `{id}`）、查询参数、请求体 JSON 以及 `### Replay hints` 区块。
4. **编写客户端。** 精确复现该请求——相同的方法、路径、查询参数和请求体。发送网站实际需要的请求头：至少从重放提示中复制 **User-Agent**。如果提示报告存在 Cookie 或认证/令牌请求头，也一并发送。
5. **无浏览器测试。** 通过 `terminal` 工具运行客户端，确认其返回与浏览器所见相同的数据。这就是最终收益：调用链路中不再需要浏览器。
6. **（可选）封装为 CLI** — 在推导出的调用之上编写一个简短的 `argparse` 脚本，例如 `search.py "frank herbert"`。

完整示例（Wikipedia 搜索标题，经推导并实时重放）：

```python
import requests
r = requests.get(
    "https://en.wikipedia.org/w/rest.php/v1/search/title",
    params={"q": "frank herbert", "limit": 5},
    headers={"accept": "application/json",
             "User-Agent": "Mozilla/5.0 ... Chrome/131 Safari/537.36"},  # from HAR
    timeout=15,
)
for p in r.json()["pages"]:
    print(p["title"], "-", p.get("description"))
```

## 常见陷阱

- **HTTP 库默认的 User-Agent 会收到 403。** 许多网站（Wikipedia、接入 Cloudflare 的 API）会拒绝 `python-requests/x.y`。务必发送重放提示中的浏览器 UA。这是浏览器能成功而推导客户端失败的首要原因。
- **失败的 `--action` 会在 HAR 刷新写入前中止** —— 你将得不到任何文件。如果捕获时在某个选择器上报错，该次运行不会产生输出；修复选择器（可用 `--headed` 观察过程）后重跑即可，不要去排查为什么找不到 HAR。
- **服务端渲染（SSR）页面没有可推导的 XHR** — `har_to_client.py` 会输出 `"No API-looking entries"`。数据直接随 HTML 返回了；请抓取 HTML，或寻找确实会获取 JSON 的页面交互。
- **防抖/自动联想 XHR 需要真实的等待间隔。** 在 `fill` 后加上 `--action "sleep:3"`；仅输入文本时，在 HAR 关闭前请求可能尚未发出。
- **需要认证/会话的端点** 依赖捕获到的 `Cookie`/`Authorization` 请求头，而这些凭据会过期。推导客户端的有效期取决于凭据本身；返回 401 时重新捕获即可。HAR 包含真实密钥——请将 `out.har` 视为敏感文件，推导完成后及时删除。
- **`record_har_content="embed"` 会生成很大的 HAR 文件。** 使用 `--max-body` 限制打印内容的大小；对于媒体密集型页面，HAR 文件本身可能会很大。
- **端点可能会变更。** 网站会在不通知的情况下修改私有 API。当客户端失效时，请重新执行“捕获 → 推导”流程，而不是手动修补 URL。
- **选错捕获器 = 空 HAR 或无 HAR。** 在云端/CDP 后端上运行 `har_capture.py` 什么也录不到（它会自己启动一个新的本地浏览器，而不是你想要操作的那个）。`har_capture_cdp.py` 需要传入端点；在 Hermes 中可通过 `/browser connect` 或 `BROWSER_CDP_URL` 获取。请对照“运行方式”表格匹配捕获器与路径。
- **Headless-Chrome UA 是一个明显的特征。** 本地无头模式捕获会生成 `HeadlessChrome/...` 的 User-Agent；部分网站会嗅探其中的 `"Headless"` 标记。云端后端（Browserbase/Browser-Use）发送的是真实桌面 Chrome UA，因此从云端捕获推导出的客户端重放更稳定。如果无头模式推导出的客户端报 403 而浏览器正常，先将 `"Headless"` UA 替换为普通 Chrome UA 字符串，不要急于认定端点已变更。
- **CDP 捕获不会关闭浏览器。** `har_capture_cdp.py` 附加到一个并非由它启动的浏览器上并保持其运行——这对于 Hermes 管理的云端/远程会话是正确行为。不要添加关闭操作；让拥有该浏览器的后端负责销毁它。

## 验证

针对无需 API 密钥的在线网站进行端到端验证：

```bash
python3 scripts/har_capture.py "https://en.wikipedia.org/wiki/Main_Page" ~/.hermes/cache/scratch/wiki.har \
  --action "fill:input[name=search]:dune messiah" --action "sleep:3" --wait 2
python3 scripts/har_to_client.py ~/.hermes/cache/scratch/wiki.har --host wikipedia.org --max-body 200
```

预期推导结果会打印 `GET https://en.wikipedia.org/w/rest.php/v1/search/title`，附带 `q` 和 `limit` 参数以及 JSON 格式的 `pages` 响应——随后使用“操作流程”中的代码片段进行重放，确认通过纯 HTTP 返回了匹配的标题。
