# macOS bundle 更新

标记版本的 macOS bundle 使用 `electron-updater`。捆绑版与 Light 版本章分别命名其所有者。稳定版与 canary 是独立的应用身份；各自在已烘焙的频道内更新。开发与 bootstrap 安装保留 checkout 更新。

一次性构建携带 `source: commit-build`，没有更新器。其包身份包含短提交 SHA，因此不同提交的构建可以共存。检查与应用请求会说明：开发者必须提供新构建。这适用于桌面及其捆绑的 CLI，不适用于桌面连接的无关远程后端。

## Feed 契约

频道注册位于 R2 的 `releases/channels/NAME.json`，不在检入的频道映射中。频道 bundle 解析该记录及其摘要绑定的构建清单，然后选择不可变的原生 feed。允许的请求保持应用身份在构建之间稳定，并把源提交与递增的原生包版本分开记录。

现有标记版客户端保留其原生 feed URL。通用的 `apps/desktop/update-feed.cjs` 适配器计算这些旧路径；它不注册频道。构建器把旧 URL 写入 `app-update.yml`；`updates.desktop_feed_base_url` 可提供显式的 bucket-base URL。

- 稳定版：`releases/darwin/stable/stable-mac.yml`（以及 `releases/darwin/stable/HermesBundled-mac-arm64.dmg` 处未版本化的 Apple Silicon DMG 别名，在稳定版桌面发布期间更新，带 `Cache-Control: no-store`）
- Canary：`releases/darwin/canary/canary-mac.yml`
- Light：在 `darwin/` 与频道之间插入 `light/` 的相同路径。
- 工件：`releases/tag/TAG/FILENAME`，下载链接与 feed 共用。
- 频道构建工件与原生元数据：`releases/channel-builds/BUILD_ID/`。

停用与原生更新是不同的操作：旧频道指向一个合格的官方目的地，而不是其自身原生 feed 中 differently named 的包。显式的迁移操作必须保留用户状态，并在移除预览应用前验证目的地就绪。保持合格接收方清单不可变，使离线预览在目的地频道推进后也能迁移；之后更新由目的地拥有。

当前工作流仅在 ARM64 runner 上构建捆绑版；没有 Intel (x64) leg。Light 有独立的客户端/feed 路由，但本变更中没有发布矩阵 leg。

`python -m scripts.releases.r2 finalize` 要求恰好一个元数据文件，名为 `arm64-CHANNEL-mac.yml`。它拒绝错误的版本、变体、架构、哈希及不一致的旧路径字段。每个引用的 ZIP/DMG 都被流式读回并按其 SHA-512 与大小检查。发布检查实时版本，按条件替换其 ETag，并读回生成的 feed。相同 tag 的 macOS 工件不能用不同字节覆盖。可变 feed 使用 `Cache-Control: no-store`。Canary 保留保护实时 feed 引用的工件与 blockmap。不可读的 feed 阻止修剪。

## 客户端生命周期

检查从不自动下载。应用会重新检查发布、下载，并等待 Squirrel.Mac 接受签名应用。只有那时 Hermes 才停止其应用拥有的后端并请求安装/重启。无关的退出不会触发安装。下载与原生验证失败会让后端继续运行。并发检查不能替换应用操作的目标。现有 checkout 更新器从不修改密封的应用 bundle。

## 发布环境

现有 `release-signing` 环境提供：

- `CSC_LINK` 与 `CSC_KEY_PASSWORD`：Developer ID Application 签名身份。
- `APPLE_API_KEY_P8`、`APPLE_API_KEY_ID`、`APPLE_API_ISSUER`：公证。
- `CLOUDFLARE_R2_ACCOUNT_ID`、`CLOUDFLARE_R2_ACCESS_KEY_ID`、`CLOUDFLARE_R2_SECRET_ACCESS_KEY`：bucket 访问密钥。
- `CLOUDFLARE_R2_BUCKET`、`CLOUDFLARE_R2_PUBLIC_URL`：仓库/环境变量。

发布需要 Apple 凭证。`afterSign` 钩子拥有 `.app` 公证（因此 electron-builder 的第二公证路径被禁用），而 `artifactBuildCompleted`（`scripts/notarize-dmg.mjs`）用 `--timestamp` 签名外层 `.dmg`，公证并装订，验证 `codesign`、`stapler` 与 `spctl -t open --context context:primary-signature`，并从装订后的字节刷新 `.dmg.blockmap` 与 feed 哈希。发布门禁与 macOS smoke 同时验证外层 `.dmg` 与内含的 `.app`。记录构建时拒绝大小为 1 GiB（1,073,741,824 字节）或更大的更新 ZIP：v0.22.0 搭载的 Squirrel.Mac（Electron 44.7 之前）会把整个 ZIP 读入内存，下载那么大的 ZIP 会崩溃（[electron/electron#55089](https://github.com/electron/electron/issues/55089)）。Darwin 发布作业等待 arm64 构建及其 smoke，并序列化频道写入。

## 验证限制

辅助测试验证策略、原生事件顺序、feed 验证、条件发布与保留。它们不是签名安装或实际应用替换的证明。

原生 macOS 打包更新驱动属于现有 [install/update family](https://github.com/NousResearch/hermes-agent/blob/main/tests/install/BUNDLED_UPDATES.md)。稳定门禁需要两种架构上的签名包转换。每个验收声明需要对确切的旧/新包对进行成功的原生运行。工作流定义与历史辅助结果不能确立当前 head 的验收。参见 [PM audit status](pm-audit-status.md) 了解范围化收据。
