# 共享捆绑包构建

Hermes 将依赖准备、产物构建与分发打包解耦。编译器和 Agent 组装接口位于
[`scripts/build/README.md`](https://github.com/NousResearch/hermes-agent/blob/main/scripts/build/README.md)。这些是当前提供的接口，并不意味着每个分发版本都已通过原生验收测试。

## 提供方、产物与分发版本

| 层级       | 职责                                                         | 实现                                                                      |
| ---------- | ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 依赖提供方 | 准备工具、Python 环境、JavaScript 依赖与原生绑定             | PM（`pm.build_environment`）、`scripts/build/node-deps.mjs`、Nix 和 Termux |
| 产物构建器 | 基于已准备的输入编译图标/TUI/Web/桌面 UI，或组装可运行的 Agent | `scripts/generate_icons.py` 和 `scripts/build/`                           |
| 分发适配器 | 选择产物并针对各自目标平台进行打包                           | `scripts/bundles/`、`Dockerfile`、`nix/` 和 `scripts/termux/`             |

各提供方各自保留自己的包管理器和锁文件。产物构建器不会安装缺失的依赖，也不会下载输入。
Node 依赖提供方使用单个锁定的工作区并集（workspace union）。Nix 提供自己的 Node 和 Python 输入。
Termux 提供 bionic 工具和 wheel 包。共享构建配方并不意味着不同目标平台上的字节内容、依赖选择或 Python 环境完全相同。

| 产物           | 实现                        | 输入                                                   |
| -------------- | --------------------------- | ------------------------------------------------------ |
| 图标           | `scripts/generate_icons.py` | 美术资源以及具备运行时依赖的 Python 环境               |
| TUI            | `scripts/build/tui.mjs`     | 已准备的 TUI 工作区                                    |
| Dashboard      | `scripts/build/web.mjs`     | 已准备的 Web 工作区与生成的图标                        |
| 桌面 UI        | `scripts/build/desktop.mjs` | 已准备的桌面工作区、图标、标记文件（stamp）与原生绑定  |
| 可运行的 Agent | `scripts/build/agent.py`    | 代码、解释器、依赖、独立的 PM 运行时、资源以及所选前端 |

桌面 UI 编译器不依赖 Dashboard。捆绑版（bundled）桌面端会选择包含 TUI 和 Dashboard 产物的 Agent。轻量版（light）桌面端则不选择 Agent 负载（payload）。

## 构建与打包入口

源码更新和源码 UI 启动使用相同的依赖提供方和产物构建器。`hermes_cli/source_build.py` 会选择工作区并集，统一准备一次，然后调用共享配方。更新操作会构建 TUI 和 Web 端，如果更新前本地已存在桌面应用，还会一并构建本地桌面应用。桌面端打包仍然属于本地桌面适配器的职责。

当前检出重试（current-checkout retry）、拉取检出（pulled-checkout）和 ZIP 更新路径均使用 `update_cmd_maint._prepare_updated_checkout`：执行一次 PM 依赖同步，然后在选定的解释器上启动新进程进行前端构建。构建失败会中止更新流程；现有的陈旧产物不会被视为更新成功。不存在特定于更新器的 pnpm store、回退安装、额外刷新或内存提供方重装逻辑。PM 统一管理完整的 Python 依赖并集。

从处于发布标签（release tag）的干净检出目录构建桌面端分发包。开始时宿主机只需具备可运行入口脚本的 Python 和 Git；准备阶段会通过 PM 获取固定版本的 Python、Node 和 pnpm。原生编译器和 SDK 仍作为宿主机输入提供：

```sh
python -m scripts.bundles.desktop --tag=vX.Y.Z
```

在未传入 `--prepared` 时，`desktop.py` 要求恰好提供 `--tag` 或 `--commit` 之一。提交（commit）构建要求提供完整的 commit SHA，且检出目录的 HEAD 必须与之匹配。`--variant` 接受 `bundled`、`store` 或 `light`，默认为 `bundled`。`--repo` 用于选择检出仓库。`--` 之后的参数会传递给已准备好的 Electron Builder 包装器；它们不能替换已准入的目标、工具、输出或打包配置。

驱动程序首先准备完整的依赖集合：托管工具、锁定的 Node 工作区并集、图标环境、Electron 原生绑定、打包实用工具，以及（除 light 变体外）应用环境和独立的 PM 环境。只有在这些准备完成后，它才会编译产物、组装负载并打包 Electron。MSIX 元数据、签名、公证（notarization）以及打包格式仍由适配器负责。

### 拆分桌面端准备与消费阶段

一键构建和 CI 使用相同的准备操作。若要在产物编译和打包之前停止：

```sh
python scripts/bundles/desktop.py --tag vX.Y.Z --variant bundled --prepare-only \
  --work "$PWD/.build/desktop-job" --cache "$PWD/.cache/desktop-inputs"
python scripts/bundles/desktop.py --prepared "$PWD/.build/desktop-job/prepared.json"
```

`--work` 和 `--cache` 是各自独立、由构建流程管理的目录。准备阶段会自行创建并占用工作目录，请勿提前创建。该阶段会在所有提供方均成功后再最后写入 `prepared.json`。该文件包含当前任务的绝对路径和源码标识，并非可移植的缓存凭证（cache receipt）。在移动检出目录、更改源码或锁文件，或者丢失某个输入后，需要重新执行准备阶段。重复执行准备阶段时，可能会复用已准入的依赖字节内容，同时重建与路径绑定的环境。

`--prepared` 不接受新的 tag/commit/work/cache 参数。它会校验干净的检出目录和已准备的输入，如果输入陈旧或缺失则直接失败，而不会尝试安装它们。对于稳定的 tag，Bundled 和 Store 构建可以复用同一份准备结果；light 构建和 commit 构建不能切换为 Store。每次消费时仍会重新运行产物构建。原生暂存（native staging）向此组合流程暴露了 `prepare_native` 和 `finish_native`；`hermes pm bundle` 仍然是一个完整的原生暂存命令，而不是桌面端准备接口。

Windows 和 macOS 发布任务采用 **restore → prepare → save → build** 流程。缓存操作（cache action）负责推导提供方路径并传输候选项；它既不会创建准备工作目录，也不会判定缓存命中是否有效。保存在准备阶段成功后、产物编译或签名之前执行。如果准备阶段失败，已完成的提供方数据会保留在本地，但不会保存整体快照。通用的 `setup-pm` 操作仍可用于其他工作流。

原生 wheel 缓存在 `python/runtime` 下使用紧凑的 128 位分区，键由目标平台以及观测到的编译器/SDK 输入共同决定。缺失标识时仍会分配一个全新分区。uv 会在此缓存内部构建源码分发包（sdist），因此分区名称必须为 Windows `MAX_PATH` 限制下的嵌套编译器输出留出足够余量。自定义 `--cache` 根路径也应保持简短；在操作系统中启用长路径支持并不能让所有原生编译器都具备长路径感知能力。这种目录布局保留了共享缓存传输机制以及所有与目标兼容的 extras（包括 Silk）。

这一严格边界禁止在消费阶段获取依赖，但并非禁止所有网络访问：签名、时间戳服务、公证和发布仍保留其联网职责。在各发布目标上，仍然需要执行一次断网环境下的未签名原生构建，以验证这一边界。

暂存一个包含两个前端产物的原生 Agent（不进行 Electron 打包）：

```sh
python -m scripts.bundles.stage --out /work/agent-payload --ref HEAD
```

如果未提供任何前端产物，此命令会准备并构建 TUI、Dashboard 和 Webapp 产物；`pnpm run dist:bundled` 就是通过这种方式暂存其负载的。它也支持同时传入 `--tui` 和 `--web` 作为已准备的产物根目录，这样生成的负载中将不包含 Webapp。若只传入其中之一的参数，则会被拒绝。独立产物在构建器 README 中有明确的输入/输出契约。

`--ref` 用于选择 Agent 源码快照。自动前端编译会使用同一修订版本的临时快照。显式传入的前端产物也必须来自所选定的修订版本。

`hermes pm bundle --out /work/agent-payload --ref HEAD` 会暂存原生工具、应用环境和 Agent。该 PM 命令不会构建前端。`pnpm --dir apps/desktop run payload` 使用包含前端构建的 stage 驱动程序。这两个命令都不会创建 Electron 安装包。

### 拆分 PM Bundle 准备与组装阶段

PM Bundle 使用相同的隔离工具引导和原生准备切片，而不安装桌面工作区、图标、Electron 绑定或打包器：

```sh
python -S -B scripts/bundles/native_build.py --source "$PWD" \
  --work "$PWD/.build/payload-job" --cache "$PWD/.cache/payload-inputs" \
  --out "$PWD/build/agent-payload" --ref HEAD --prepare-only
python -S -B scripts/bundles/native_build.py \
  --prepared "$PWD/build/agent-payload.prepared.json"
```

请使用处于所选修订版本的干净检出目录。`--ref` 默认为 `HEAD`；`--commit` 则接受精确的完整 SHA。work、cache 和 output 目录必须彼此分离；准备阶段会占用一个此前不存在的 work 目录。如果不传入 `--prepare-only`，驱动程序还会继续执行组装。`--prepared` 不接受新的选择或路径参数，并在组装前校验原生凭证（native receipt）；它绝不会引导或修复依赖。凭证和锁文件是输出目录的同级文件（`agent-payload.prepared.json`、`agent-payload.prepare.lock`），不会作为产物随包分发。与 `hermes pm bundle` 一样，组装阶段特意不提供前端产物。

现有缓存操作上的 `payload-test` 生产者仅选择 `tools`、`python/runtime` 和 `native`。它会排除源码的 `node_modules`、pnpm stores、图标环境和打包器。PM 的托管工具引导仍会包含 Node 和 npm，但不会安装桌面工作区依赖。原生编译器标识和 Windows ARM64 前置条件统一使用同一个共享归属方（shared owner）。缓存命中始终要经过提供方准入校验；原生 SDK/编译器前置条件仍由宿主机负责。PR 任务仅执行恢复（restore）；保存（save）操作则要求在默认分支的可信通道上成功完成准备，且未使用替代源码引用（source ref）。此流程不添加签名或发布步骤。

对于 Termux，工具和 wheelhouse 是前置条件：

```sh
python scripts/termux/build.py --repo /work/source --payload /work/termux-payload \
  --out /work/packages --tag vX.Y.Z
```

Termux 驱动程序接受恰好 `--tag` 或 `--commit` 之一。它会准备 TUI 工作区，调用共享的 TUI 构建器，并将该产物传递给 `build_deb.sh`。它不会添加 Dashboard，也不会取代 bionic 准备流程。

相关 CLI 契约位于 `scripts/bundles/desktop.py`、`scripts/bundles/stage.py`、`pm/cli.py` 和 `scripts/termux/build.py`。

## 共享 Agent 与启动器契约

`AgentInputs` 提供显式路径和放置模式（placement mode）：

- `contained` 将运行时输入保留在原生负载内部。
- `fixed` 保留 Docker 或 Termux 的安装前缀。
- `references` 将已安装的代码和依赖保留在各自独立的 Nix store 路径中。

组装器根据 `[project.scripts]` 推导控制台命令。它会复制源码布局资源和所选前端，或链接显式的引用输入。在结构化组装完成后，它会写入完成清单（completion manifest）。Nix 还会收到一个用于其原生包装器的命令/环境映射。

启动器实现位于 `scripts/build/launchers.py`。`launcher_wrapper.py` 和 `mint_launchers.py` 也位于同一目录下。`scripts/bundles/payload.py` 负责 git 快照、PM 工具信息、PM 运行时封装（sealing）以及便携链接处理。它不再负责前端放置或启动器生成。

桌面标记文件（stamp）携带了声明的启动路径。Electron 直接消费该契约，而不进行负载接管（payload adoption）或修复。非捆绑构建不包含占位用的 Agent 负载。Store 分发包将更新机制声明为 `microsoft-store`。侧载安装包（Sideload bundles）声明为 `app-installer`。

Windows 启动器铸造（minting）会运行负载中的解释器。POSIX 启动器使用显式的解释器、源码和依赖路径。结构化组装不能替代针对目标平台的原生启动测试。仅凭清单文件本身，并不足以证明重定位或签名后的制品可以正常运行。

## 独立的 PM 运行时

PM 依赖来自 `pm/pyproject.toml` 和 `pm/uv.lock`，而非应用程序的依赖图。应用环境与 `pm-runtime` 是传入 Agent 组装的两个独立输入。

原生和 Docker 准备阶段使用 `pm.runtime_stage.stage_runtime`。Termux 将该函数与其离线 wheelhouse 配合使用。Nix 使用独立的 `nix/pm-runtime.nix` 派生（derivation）。原生封装会将负载解释器和仅含 PM 的 site 目录记录在 `pm-runtime.json` 中。

常驻 PM 工作进程（resident PM workers）使用 `-I -S -B` 参数运行声明的解释器。它们仅在工作脚本之前添加声明的 PM 依赖目录，不会借用应用依赖，也不会向调用方的解释器中添加 PM 包。Docker 和 Nix 的标记文件都指向各自声明的 PM 运行时。这些契约定义在 `pm/runtime.py:55–88,171–182` 和 `scripts/bundles/payload.py:58–90`。

常规原生暂存不会扫描用户插件树。它会在一个具有临时 home 目录和 PM 根目录的子进程中运行置备（provisioning），同时使用显式的持久化构建缓存。Windows ARM64 前置条件准备在 HOME 隔离之前运行，并与源码安装和 CI 使用相同的提供方。运行时的 PM 仍保留插件准入、代际选择（generation selection）和事务状态。两条路径均使用 `pm.environment.PythonEnvironment` 来显式构建 uv 环境。
## 分发边界与输出路径

| 分发形态 | 选定产物 | 当前输出布局 |
| --- | --- | --- |
| Desktop 捆绑版 / Store | 图标、TUI、Web、Webapp、Agent、桌面端 UI | 产物：`apps/desktop/build/products/`。Agent：`apps/desktop/build/agent-payload/`。UI：`apps/desktop/dist/`。安装包：`apps/desktop/release/` |
| Desktop 轻量版 | 图标和桌面端 UI | `apps/desktop/dist/` 与 `apps/desktop/release/`，不包含 Agent 载荷 |
| Docker | 图标、TUI、Web、Agent | Agent 位于 `/opt/hermes`，依赖位于 `.venv`，PM 位于 `pm-runtime`，生成的命令位于 `libexec` |
| Nix TUI | TUI | `$out/lib/hermes-tui/{dist/entry.js,package.json}` |
| Nix Web | Web | `$out/index.html` 与静态资源 |
| Nix Agent | 包含 TUI/Web 引用的 Agent | `$out/bin`、`$out/share/hermes-agent`、`$out/ui-tui`、`manifest.json` 和 `command-map.json` |
| Nix Desktop | 图标和桌面端 UI，以及 Nix Agent | `$out/share/hermes-desktop` 与 `$out/bin/hermes-desktop` |
| Termux | TUI 和 Agent | `OUT/hermes-agent_<version>_aarch64.deb`，安装于 `$PREFIX/lib/hermes-agent/` |

原生载荷包含 `hermes-agent`、`tools`、`venv`、`pm-runtime`、`bin`、`uv-cache` 及其清单/事实信息（manifests/facts）。复制后的前端资源位于 `hermes-agent/hermes_cli/tui_dist/` 和 `hermes-agent/hermes_cli/web_dist/`；桌面端捆绑包还在 `hermes-agent/apps/desktop/dist-webapp/` 携带了 Webapp，`hermes webapp` 会直接按出厂状态提供服务，从不重新构建。TUI 资源目录包含 `entry.js` 和模块模式的包元数据。`tools` 存储区会随附用户安装中固定的 PM 工具，但以下情况除外：

- **本地 AI 引擎（`llamacpp-*`）：** macOS、Windows 和 Linux 上的桌面端捆绑包会省略全部五个可选的 llama.cpp 引擎包（`cpu`、`cuda`、`hip`、`metal`、`vulkan`），以免安装包打包进未使用的 GPU 后端（Windows x64 上约 1.04 GiB，Windows ARM64 上约 498 MiB，Linux x64 上约 996 MiB，Linux ARM64 上约 799 MiB）。Local Models 会按需仅将与宿主机匹配的引擎下载到可写存储区中，这与 CLI/源码安装保持一致。
- **macOS 和 Linux 上的 Chromium：** 这些桌面端捆绑包同样将其省略，由浏览器工具在首次使用时将其安装到可写存储区中（每个架构约 200 MiB，从而使 macOS 更新 ZIP 保持在 Squirrel.Mac 于 Electron 44.7 之前的 1 GiB 限制以下）。Windows 捆绑包会保留 Chromium：智能应用控制（Smart App Control）会拦截未签名的可执行文件，除非 Microsoft 云端已信任其精确哈希，而新固定的 Chrome for Testing 版本可能尚未获得信任。在载荷中，捆绑包的签名阶段（`batch-sign-binaries.mjs`）会使用应用证书对每个 `.exe` 和 `.dll` 进行签名。

Docker 会将其现有 TUI 产物保留在 `/opt/hermes/ui-tui`，将 Web 输出保留在 `/opt/hermes/hermes_cli/web_dist`。组装器还会在 `hermes_cli/tui_dist` 下植入共享的 TUI 资源布局。venv 命令符号链接会保留 s6 和降权垫片（privilege-drop shim）所使用的路径。

Docker 前端阶段负责 pnpm 工作区依赖和编译。运行时阶段仅复制前端产物以及用于运行时 lint 检查的锁定版 TypeScript 包。Node/npm 和 Photon 单独安装的边车依赖仍作为运行时输入。Python 依赖准备在应用源码复制之前执行。实际的缓存命中和层大小声明需要以构建证据为准。

Nix 保留了 `fetchPnpmDeps`、uv2nix、平台覆写和 store 引用。其构建器在 derivation 构建期间运行，而不是在求值阶段运行。按产物划分的源码过滤器使前端、Python 和资源输入相互独立。Nix 包装器会消费组装器的命令映射表，并保留各自的 PATH 和额外 Python 冲突策略。

**Nix wheel 策略：** `nix/python.nix:128–135` 仅对 Hermes derivation 设置 `HERMES_NIX_BUILD=1`。`setup.py:34–72` 拒绝通用的 Hermes wheel/sdist 构建。共享组装器直接使用已安装的 Nix 代码，不再另行复制。其他提供方使用源码布局代码和元数据，而不是公开的 Hermes wheel。

Termux 保留了 bionic wheel 编译、离线安装、原生库路径及其固定前缀。其安装根目录包含 `app`、`tools`、`runtime-libs`、`venv`、`pm-runtime`、`bin` 以及清单/事实信息。APT 维护者钩子负责管理 `$PREFIX/bin` 下声明的 CLI 符号链接并拒绝外部冲突，且在安装过程中不会编译依赖。

`stage_apt_repo.py` 负责仓库元数据和签名。稳定版和 Canary 套件分别为 `hermes-stable` 和 `hermes-canary`。软件包文件会在签名元数据之前发布。[稳定版准入流程](stable-releases.md)负责协调跨分发形态的验收与发布。

## 公开制品交接

桌面端发布工作流会在全新的原生运行器上下载并安装每种受支持的捆绑格式，然后运行与 install-e2e 相同的 composer/provider/reply 检查。Windows 通用组装会在冒烟测试之前暂存字节；其 Canary 源仅在两个原生冒烟测试矩阵均通过后才会单独发布。macOS 源发布和稳定版候选验收同样受此门控限制。有关覆盖的格式、检查点证据以及 Store/Linux/不上传的限制，请参阅[安装与对话验收](https://github.com/NousResearch/hermes-agent/blob/main/tests/install/README.md#post-build-artifact-smoke)。

`scripts.releases.handoff fetch --public-base URL` 可在没有 R2 凭据的情况下下载已暂存的制品。需要提供 `--tag TAG --commit SHA` 或 `--commit-build SHA`，以及生产者 `--name`、目标目录 `--root` 和可选的 `--include` 选择器。该命令执行与认证交接相同的回执身份、路径、大小和 SHA-256 校验。带标签的归档与仅限提交的归档相互独立；该命令不会解析可变的 latest 源。

除本地回环测试夹具服务器外，公开读取均要求使用 HTTPS。它会拒绝包含凭据的 URL、不安全路径以及重定向。不完整或损坏的下载无法替换已存在的已验证目标文件。仅当所有选定制品均通过验证后，才会保存回执文件。即使只选择一种桌面端格式，在安装前也仍必须拒绝缺失或存在歧义的匹配项。

## 缓存所有权

PM 二进制下载归档与原生 uv wheel 缓存有着不同的消费者，它们并不是可以互换的清理目标。

- PM 会保留已完成的下载，直到完成包验证与发布。成功安装后会移除对应的精确获取归档；失败则会保留下载以便重试。清理操作不会影响其他无关的半成品文件。
- 原生暂存仅清理其构建自有的工具存储区中的过期条目，不会清理用户机器全局存储区。
- 原生暂存会保留 `uv-cache/`，用于离线的可变环境重建。它会复制解压后的 wheel、构建好的 wheel ZIP 以及索引/修订元数据，但在复制前会排除缓存的 sdist `src/` 目录树（包括 Rust `target/` 输出）。在 macOS 和 Linux 上，uv 的 wheel 条目保持为指向 `archive-v0/` 的相对符号链接，因此每个解包后的 wheel 只分发一份；在 Windows 上，uv 则会改为写入指针文件。在非 Windows 平台上，`archive-v0/` 中与载荷 venv 逐字节一致的文件随后会被替换为指向 venv 副本的相对链接。这缩小了 macOS 更新 ZIP 的体积，因为 Electron 44.7 之前的 Squirrel.Mac 无法下载 1 GiB 及以上的更新包。首次使用时的种子初始化会把这些链接指向的字节复制到机器缓存中。提供方缓存保持不变；原生签名能够触及解压后的二进制文件，而无需扫描仅用于构建的制品。
- PM-runtime 和应用构建共享提供方的持久化 uv 缓存。CI 恢复/保存的是该缓存，而非临时构建的 HOME。构建失败会保留已完成的 wheel。通用 PM 暂存使用其 v2 缓存命名空间；桌面端准备阶段使用其自己的输入快照命名空间。普通的 `uv cache prune` 会移除悬空条目而不会丢弃离线 wheel 输入，但它不会删除所有历史版本，也不会强制实施大小上限。
- 源码构建会在其运行时解释器上渲染图标。桌面端准备阶段和产物暂存阶段没有运行时解释器，因此会在作业工作目录下准备锁定的运行时依赖（不含应用程序）；桌面端的 wheel 缓存位于 `CACHE/python/build`。该环境不会进入最终分发的运行时。
- 前端的 `node_modules` 是提供方输入，而不是前端产物。Docker 的运行时 TypeScript 和 Photon 选定项属于单独的例外情况。

原生缓存行为定义在 `scripts/bundles/native.py` 中。从载荷中移除全部缓存可能会破坏离线环境重建。

桌面端传输通过 `scripts/ci/desktop_build_cache.py` 选择 PM 工具条目、Python 下载/wheel 缓存、pnpm 内容寻址存储区、已准备的工作区依赖以及原生/打包工具输入。它不会选择工作目录、虚拟环境、在线用户主目录、签名令牌或产物。签名结果缓存是独立的。原生 wheel 分区取决于观测到的编译器/SDK/OpenSSL 身份；身份信息不完整时会刻意放弃热复用。这并非一个完全固定的宿主机 SDK。

缓存键只是查找提示，而不是授权凭证。原生构建器将发布执行作业与提交执行作业拆分开来，分别具有字面配置的 `cache-mode: write` 和 `cache-mode: read`。GitHub 会在作用域缓存令牌上强制执行这些权限，因此提交构建即使在自己的脚本中也无法保存缓存。两个分支通过 YAML 锚点共享其矩阵、环境变量和步骤。原有的 `build-win32` 和 `build-darwin` ID 用于聚合这两个分支：在验证与输入归档成功后，必须有且仅有选定的分支成功，而另一个分支必须被跳过。如果选定的构建失败、被取消或意外跳过，整个聚合就会失败，从而不允许发布。现有的发布依赖继续使用这些 ID。仅靠跳过保存或使用不同的键前缀，本身并不能防止脚本污染写入方命名空间。默认分支的 Canary 派发会保留默认分支的缓存作用域；更改检出的 SHA 并不会改变工作流引用的缓存作用域。请参阅 GitHub 的[缓存访问契约](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#controlling-cache-access-with-cache-mode)。

## 固定二进制输入

`python -m scripts.ci.archive_inputs` 会跨所有目标保留 `pm/lock.json` 中的每一个 HTTPS 制品，外加 Termux 运行时库和许可证固定项。`pm/artifact-mirror.json` 负责指定公开镜像位置。对象键为 `upstream/sha256/HASH`，与文件名和发布标签无关。

CI 会优先请求 R2，只有返回 404 时才允许从上游下载。它会在执行不可变的 `If-None-Match: *` 上传之前验证现有 SHA256，然后再下载并验证已存储的对象。损坏的字节、被拒绝的访问以及失败的上传都会中止构建。并发写入方可以复用相同的字节，但不能替换现有对象。

全目标工作流会在 main 分支发生固定项变更时、手动派发时，以及作为已准入发布的前置条件运行。它在固定工具链可用之前使用运行器上的 Python。桌面端作业依赖该前置条件，随后让 PM 在无需归档写入凭据的情况下获取已验证的输入；它们不需要第二条缓存种子通道。其他受保护的工作流可以通过 `setup-pm` 的 `archive-inputs` 输入选择启用归档。定向归档可以使用 `--target` 和 `--store` 为一次性的获取条目填充种子；Termux 还会传递 `--payload` 以归档运行时库。缓存命中不会跳过保留流程。桌面端 R2 凭据仅限用于上传步骤。不受信任的 PR 作业不会获得任何发布凭据。

已安装的 PM 客户端、引导安装器和 Nix 固定项消费者会先使用主 URL，若下载不可用则回退到公开镜像。固定的哈希仍具有约束力；客户端无需任何凭据或上传权限。PM 会维护每个来源的断点续传状态，并报告尝试过的 URL。对于上游已移除的 Termux 文件，CI 发布器可以在上游返回 404/410 后从社区 Internet Archive 中恢复精确的字节，而绝不会重新固定到最新版本的软件包。

该归档不得设置过期生命周期规则，发布清理也不会覆盖其前缀。这涵盖 PM 二进制固定项和 Termux 运行时输入，但不包括未固定的 apt 软件包、OCI 镜像、语言包注册表，或者由各自构建工具独立下载的原生 Electron/SDK 归档。
## 验证边界

以下检查用于区分产品测试与分发验收。
已签名安装包以及 Android 设备上的执行需要各自对应的原生运行器。

macOS 的 dmgbuild 获取负责方属于打包准备阶段，而非严格构建阶段。在工具提供方发生变更后，必须验证原生 DMG 创建、卸载诊断、签名及公证流程。Windows x64/ARM64 与 macOS x64/ARM64 的冷/热环境及已签名产物验收仍与 Linux 辅助测试保持分离。Linux 桌面端 AppImage 会在 canary 标签以及显式启用的 `--with linux` 稳定版声明下作为诊断产物构建，并执行非门禁的安装与对话冒烟测试；仅当两种架构均通过冒烟测试时，canary 订阅源才会通过 `publish-linux-updater` 发布，而显式启用的稳定版声明也会在相同条件下持久化 `linux-evidence.json`，以便 `scripts/releases/sequencer.py` 在发布后执行订阅源对账。

专项辅助测试无法覆盖并验证以下全部要求：

- 基于预先准备好的不可变输入进行离线前端编译。
- 独立 TUI 交互以及控制台后端与静态资源行为。
- 各目标平台上的原生 Electron 绑定及最终已签名启动器。
- 原生负载重定位后的包管理器（PM）隔离性。
- 基于保留缓存离线重建可变应用环境。
- Docker 非 root 用户的 CLI/TUI/Web/浏览器行为，以及每个镜像层的内容。
- 通过基于引用的包装器执行实际的 Nix 软件包。
- 全新断网环境下的 Termux 软件包安装与 Android 设备行为。

请使用 `tests/install/BUNDLED_UPDATES.md`、`tests/docker/`、Nix 检查以及 `scripts/termux/check_deb.sh` 配合 `validate_installed.py` 中现有的验收检查。容器验收不能替代 Android 真机验收。本文档不构成任何构建通过的声明。
