---
title: "发布站点 — 面向 GitHub/Cloudflare/Netlify Pages 的版本化站点部署"
sidebar_label: "发布站点"
description: "面向 GitHub/Cloudflare/Netlify Pages 的版本化站点部署"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# 发布站点

面向 GitHub/Cloudflare/Netlify Pages 的版本化站点部署。

## 技能元数据

|          |                                                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 来源     | 可选 — 使用 `hermes skills install official/web-development/publish-site` 安装                                                            |
| 路径     | `optional-skills/web-development/publish-site`                                                                                            |
| 版本     | `1.0.0`                                                                                                                                   |
| 作者     | Hermes Agent (Nous Research)                                                                                                              |
| 许可证   | MIT                                                                                                                                       |
| 适用平台 | linux, macos, windows                                                                                                                     |
| 标签     | `publish`, `deploy`, `hosting`, `github-pages`, `cloudflare-pages`, `netlify`, `static-site`, `versioning`, `rollback`, `web-development` |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# 发布站点

将用户构建（或你代为构建）的网站、仪表板或 Web 应用上线到用户自有基础设施——默认使用 GitHub Pages，有更高需求时使用 Cloudflare Pages 或 Netlify。核心规范：本地预览并确认、每次部署用 Git 标签记录版本、按托管平台优先级阶梯部署、用真实的 HTTP 请求验证线上 URL，并保证回滚只需一条命令。

本技能涵盖静态站点和 SPA 构建产物（纯 HTML/CSS/JS，或 Vite/Next-export/Astro 等生成的 `dist/`/`build/` 目录）。不涵盖服务端运行时——如果只需零账号配置的一次性无服务器部署，请改用可选技能 `cloudflare-temporary-deploy`。

## 适用场景

当用户要求执行以下操作时加载此技能：

- **将站点上线** — “发布这个站点”、“找个地方托管一下”、“给我一个可分享的链接”
- **部署仪表板、报告、作品集、文档站或原型**（例如你刚生成的内容）
- **使用新内容更新已发布站点**（重新部署 = 发布新版本）
- **回滚**有问题的部署到上一版本
- **选择托管平台** — 用户不关心具体托管在哪里，只想要一个可用 URL

## 前置条件

至少具备**一个**已完成认证的托管商 CLI（按以下顺序检查）：

- **GitHub Pages（默认）：** `gh auth status` 执行成功，同时需要 `git`。
- **Cloudflare Pages：** `wrangler whoami` 执行成功（或已设置 `CLOUDFLARE_API_TOKEN`）。安装方式：`npm i -g wrangler` 或直接使用 `npx wrangler@latest`。
- **Netlify（备选）：** `netlify status` 执行成功。安装方式：`npm i -g netlify-cli`。

此外还需满足：

- 一个包含待发布静态产物的目录（站点根目录或 `dist/`/`build/` 目录）。如果项目需要构建步骤，请先执行构建并发布输出目录，切勿直接发布源码。
- 如需共享本地预览：`cloudflared`（可选 —— 仅本地预览时，`python3 -m http.server --bind 127.0.0.1` 即可满足）。

## 运行方式

以下所有命令均通过 `terminal` 工具在站点的项目目录中运行。整体流程始终遵循相同的五个步骤：

1. 构建 → 2. 预览并确认 → 3. 提交并打标签（先版本化再部署） → 4. 按托管平台优先级阶梯部署 → 5. 用 `curl` 验证线上 URL 并向用户汇报。

## 快速参考

| 步骤                      | 命令                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| 本地预览                  | `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`                              |
| 可分享预览                | `cloudflared tunnel --url http://127.0.0.1:8080`                                             |
| 为部署记录版本            | `git add -A && git commit -m "deploy: <what>" && git tag deploy-YYYYMMDD-HHMM`               |
| GitHub Pages（分支模式）  | `git subtree push --prefix dist origin gh-pages`                                             |
| 在仓库中启用 Pages        | `gh api repos/{owner}/{repo}/pages -X POST -f 'source[branch]=gh-pages' -f 'source[path]=/'` |
| Cloudflare Pages          | `npx wrangler@latest pages deploy dist --project-name <name>`                                |
| Netlify                   | `netlify deploy --prod --dir dist`                                                           |
| 回滚                      | `git checkout <previous-tag> -- . && redeploy`（或通过托管平台控制台操作）                   |
| 验证线上状态              | `curl -sS -o /dev/null -w '%{http_code}' <url>` → 预期返回 `200`                             |

## 操作流程

### 1. 构建并本地预览

如有需要请先构建（`npm run build` 等），并确认输出目录。启动本地服务：

```bash
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

如果需要可分享的预览链接（例如用户在另一台设备上查看，或需要对方先确认再上线），可在后台 `terminal` 会话中开启一个临时隧道：

```bash
cloudflared tunnel --url http://127.0.0.1:8080
```

将 `https://*.trycloudflare.com` 链接提供给用户，并在部署前获得确认。确认后关闭该隧道。

### 2. 先版本化再部署 — 无一例外

每次部署都必须来自一个 Git 提交，这样才能保证每次部署都可复现且易于回滚。

```bash
git init 2>/dev/null; git add -A
git commit -m "deploy: <short description>"
git tag "deploy-$(date +%Y%m%d-%H%M)"
```

如果项目已有仓库，只需执行提交 + 打标签。切勿部署未提交的文件。

### 3. 部署 — 托管平台优先级阶梯

**第一梯队 — GitHub Pages（默认：免费，若 `gh` 已认证则无需额外账号）：**

```bash
gh repo create <name> --public --source . --push   # skip if repo exists
git subtree push --prefix dist origin gh-pages      # publish build output
gh api "repos/{owner}/<name>/pages" -X POST \
  -f 'source[branch]=gh-pages' -f 'source[path]=/'  # first time only
```

站点将发布在 `https://<owner>.github.io/<name>/`。如果站点本身就在仓库根目录（无独立构建目录），直接推送 `main` 并将 Pages 源设置为 `main`，而不要使用 subtree。对于有构建步骤且需要频繁重新部署的项目，建议优先配置官方的 `actions/deploy-pages` 工作流，以便在推送时自动发布。

**第二梯队 — Cloudflare Pages（当用户需要自定义域名、重定向/响应头或 Functions 时使用）：**

```bash
npx wrangler@latest pages deploy dist --project-name <name>
```

首次运行会创建项目并输出 `https://<name>.pages.dev` URL。自定义域名可通过 Cloudflare 控制台绑定（Pages → 项目 → Custom domains）。

**第三梯队 — Netlify（备选方案，或用户本就使用该平台时）：**

```bash
netlify deploy --prod --dir dist
```

执行 `netlify deploy --dir dist`（不带 `--prod`）可生成一个预览草稿 URL —— 适合用作第二阶段的预览确认。

### 4. 回滚

回滚 = 重新部署之前的某个标签版本。切勿直接手改线上产物。

```bash
git checkout deploy-<previous> -- .   # or: git checkout deploy-<previous>; rebuild
# then rerun the same deploy command from step 3
```

Cloudflare Pages 和 Netlify 也会在各自的控制台保留每次部署的历史记录（“Rollback to this deploy”），手头不方便用 CLI 时在控制台操作会更快。

### 5. 密钥与环境变量

- **切勿提交密钥、API Key 或 `.env` 文件** — Pages 托管环境下这些内容会直接公开。首次提交前请用 `git status` 检查，并确保 `.env*` 已加入 `.gitignore`。
- 运行时环境变量应配置在托管平台的控制台中：Cloudflare Pages → Settings → Environment variables；Netlify → Site settings → Environment variables。GitHub Pages 仅支持纯静态托管，没有服务端环境变量；任何打包进产物的内容本质上都是公开的。如果发现构建产物内联了密钥，请务必提醒用户。

## 常见陷阱

- **SPA 路由在 GitHub Pages 上返回 404。** GitHub Pages 不支持重写规则。请在输出目录中将 `index.html` 复制为 `404.html`（`cp dist/index.html dist/404.html`），以便客户端路由接管恢复。Cloudflare Pages 和 Netlify 则通过 `_redirects`（`/* /index.html 200`）处理 SPA 路由。
- **GitHub Pages 构建延迟。** 首次启用后站点可能需要 1–10 分钟才会生效，后续每次推送约需 1 分钟。不要一看到首次 404 就判定失败 —— 先用 `curl` 轮询几次再排查原因。
- **路径大小写敏感。** Pages 主机运行在区分大小写的 Linux 上；在 macOS/Windows 上正常运行的站点，如果引用了 `Logo.PNG` 而提交的文件名是 `logo.png`，上线后就会 404。遇到资源 404 时，用 `search_files` 检查 HTML 中是否存在大小写不匹配。
- **项目页基础路径问题。** `https://<owner>.github.io/<name>/` 托管在 `/<name>/` 子路径下 —— 类似 `/app.js` 的绝对资源路径会失效。请改用相对路径，或设置构建工具的 base 配置（如 `vite build --base=/<name>/`）。
- **`wrangler` 认证流程需要浏览器。** `wrangler login` 会打开 OAuth 页面；在无头环境中建议优先使用 `CLOUDFLARE_API_TOKEN`（由用户在 dash.cloudflare.com → API Tokens 创建），并注意切勿将令牌回显到日志中。
- **自定义域名的 DNS 生效延迟。** 新建 CNAME 记录可能需要数分钟到数小时才会生效。请先通过托管商默认 URL（`*.pages.dev`、`*.netlify.app`、`*.github.io`）验证部署是否成功，再单独排查自定义域名，不要把两类问题混为一谈。
- **误将源码当作构建产物部署。** 当真正站点位于 `dist/` 时若发布了仓库根目录，线上只会显示目录列表或原始 JSX。务必确认输出目录内确实包含 `index.html`。

## 验证

切勿仅凭部署日志就汇报成功。在通知用户前，必须完成以下检查：

1. `curl -sS -o /dev/null -w '%{http_code}' <live-url>` 返回 `200`（首次部署到 GitHub Pages 时，可在约 2 分钟内重试确认）。
2. `curl -sS <live-url> | head -30` 显示预期的 `index.html` 内容 —— 如有需要，也可对线上 URL 使用 `web_extract` 确认页面结构。
3. 对于 SPA，还需用 `curl` 请求至少一个深层路由（例如 `/about`），确认其返回 `200` 而非 `404`。
4. `git tag --list 'deploy-*'` 能列出本次部署对应的标签。

确认无误后，再将线上 URL 以及可用于回滚的部署标签一并汇报给用户。
