# 稳定版本准入与晋升

`Stable Release` 是发布准入闸门。仅靠单次构建成功并不能成为稳定版本。稳定版本使用尝试引用（attempt ref）作为锁，并使用最终标签作为发布凭据；这两种标签都不会直接触发工作流。Canary 构建拥有自己独立的定时工作流。

提交到仓库中的项目版本号始终为 `0.0.0`。发布任务会从已准入的引用中推导出载荷版本，并为隔离的构建目录树写入版本标记。切勿在 `main` 分支上直接递增版本文件。

## 流程顺序

1. 刷新 `origin/main` 以及远程尝试引用与标记引用（`rc.*` 和
   `abandoned-rc.*`）。仅基于以 `0.21.5`（最后一个旧版 CalVer 发布版本为 v2026.9.24）为起点的已发布版本系列来推导下一个 SemVer 版本号：取受保护的 R2 stable head 与带有 `vX.Y.Z` 标签的最新已发布非预发布 GitHub Release 二者中的较新者。不构建桌面端安装包的版本只会推进后者。尝试引用本身不会推进版本线。如果计算出的下一个版本号已经存在最终的 `vX.Y.Z` 标签，则在该发布完成前都会拒绝新的切分请求。
2. 原子性地推送附注型 `rc.<N>-vX.Y.Z` 尝试引用，基于它创建一个非预发布类型的 GitHub 草稿，并从默认分支派发 `Stable Release` 工作流，将该引用作为其 `tag` 输入参数。尝试编号根据该版本现有的尝试引用递增生成。声明消息会绑定其提交、尝试编号、自动发布策略、通道集合（见 [Lanes](#lanes)）以及一个单调分配的 epoch。该 epoch 将作为所有矩阵构建分支及重试的发布日期和原生打包时钟。只要存在任何版本尚未完成的尝试，就会阻塞新的 `release` 操作。
3. 准入校验会精确核对远程附注标签对象的 SHA、其解引用后指向的提交，以及该提交在 `origin/main` 上的祖先关系。本次运行本身必须是从默认分支派发的 `Stable Release`。工作流定义和发布脚本均来自 `main`，因此其 Actions 缓存在多次尝试之间共享同一作用域。`GITHUB_SHA` 始终指向 `main` 的最新提交，而绝非待测提交。所有负责测试或构建载荷的通道都会接收该已准入的提交，`tests/ci/test_stable_release_commit_threading.py` 中的提交传递静态检查（lint）会强制确保这一点。
4. 运行声明中记录的通道：默认包含完整的源码、Docker、Nix、PM bundle、安装/更新、Windows、签名包以及原生升级验收测试图，但不包含 Termux。
5. 基于已通过测试的产物字节推送不可变的带版本 Docker 镜像和 R2 构件。Docker 镜像会在其自身测试通过后立即推送，并使用尝试引用作为标签。此时暂不移动 `stable` 或 `latest` 别名，也不要为了正式发布而重新构建。
6. 在正式发布时（而非测试变绿时）创建附注型最终标签 `vMAJOR.MINOR.PATCH` 作为发布凭据。它会绑定胜出尝试的引用、对象、提交、归档前缀、候选清单 SHA256（若该声明跳过了 bundle 构建，则为 `null`）、Docker manifest 摘要以及自动发布策略。
7. 稳定版发布控制器会按从旧到新的顺序依次处理待发布版本。它会创建 `vX.Y.Z` 标签，将仍处于草稿状态的 Release 重新指向该标签，移除警告区块，在最后一步将该 Release 设为公开，随后校验并晋升凭据所绑定的 Docker 摘要，并推进 App Installer、macOS、APT、下载页面以及受保护的 R2 head。

除非其声明启用了自动发布（autopublish），否则单个测试通过的草稿会处于等待状态。后续测试通过的声明会按顺序一次性冲刷（flush）所有连续的早期已通过草稿。仍在运行中的较早声明会阻塞较新版本的发布。作废（burned）的尝试会被跳过，其对应版本会在执行 `abandon` 后重新切分。失败、已取消、缺失或意外跳过的必需检查项仍视为未通过（red）。

Docker Hub、R2、APT、GitHub 和商店渠道之间不支持统一的跨服务事务。因此，发布控制器被设计为幂等的：在发生部分失败后，只需重新运行控制器，让每个变更步骤在继续前先校验当前状态即可。最终标签即产物的托管凭据，切勿为了修复指针而重新构建或替换已验收的产物字节。

晋升操作会在 R2 公共源站上替换位于 `releases/stable/index.html` 的稳定版下载页面，以及位于
`releases/darwin/stable/HermesBundled-mac-arm64.dmg` 的无版本号稳定版 macOS Apple Silicon 安装包（通过服务端 R2 `CopyObject` 从已验收的尝试归档中复制，并以 `Cache-Control: no-store` 和 `Content-Disposition: attachment; filename="HermesBundled-mac-arm64.dmg"` 响应头提供服务），同时更新 `releases/darwin/stable/stable-mac.yml` 和 `releases/win32/stable/stable.appinstaller`。Canary 标签构建独占 `releases/canary/index.html`，而单次提交构建仅拥有其声明归档对应的页面 `releases/tag/commit.<stamp>-v<version>/index.html`。这些页面仅列出已暂存且有凭据背书的对象；旧的运行任务无法使受保护渠道发生版本回退。只有发布控制器可以晋升稳定版。独立运行的 `python -m scripts.bundles.release_artifacts promote` 会拒绝处理稳定版候选产物，因为它跳过了已发布版本校验；而 `python -m scripts.releases.channel_releases` 会拒绝 `stable` 角色，因为它跳过了候选摘要与最终发布凭据的比对校验。此外，这两者也都会在串行化的 `stable-release` 并发组之外运行。若出现部分成功的稳定版发布，可通过重新运行 Stable Release Publication 来修复。重跑时仅会补齐尚未完成的推进操作（如仍落后的 head、候选指针或 Docker 别名）；它绝不会重新晋升已经完成发布的版本，因此也绝不会用旧版本回填无版本号的 DMG 或下载页面。只有完整桌面端版本的晋升才会变更 DMG 文件。当 `complete` 渲染完整桌面端版本时，下载页面也会随之更新，这可能使其领先于某个仍在挂起中的较早推进任务；该较早任务的晋升随后会保留较新的页面不变。
## 执行、发布或放弃稳定版

从已存在于远程 `main` 分支上的精确提交开始：

```sh
python scripts/release.py release --commit "$(git rev-parse origin/main)" --bump patch --remote origin
```

`--bump` 默认为 `patch`；仅在有意进行相应级别的版本变更时才传入 `minor` 或 `major`。所选提交必须是最新已发布 `vX.Y.Z` 标签的后代。若尚无已发布标签，则远程 `main` 分支上的任意现有提交均可接受。已放弃的发布尝试不会对下一次切分施加限制，因为放弃通常就是由于其提交本身存在问题。只要仍有任何版本的发布尝试尚未结束，`release` 也会拒绝执行。在抛出异常前，拒绝信息会打印该次尝试的工作流运行 URL、`abandon` 命令以及重跑命令。在交互式终端中，它随后会询问 `Abandon <ref> and cut a new attempt? [y/N]`；输入 `y` 会放弃当前尝试并切分下一次尝试，默认值为否（N）。只要标准输入（stdin）或标准输出（stdout）不是终端，它就会直接抛出异常而不进行询问。

发布尝试引用（attempt ref）是一个公开锁，而非 SemVer 预发布版本。它的格式是 `rc.1-v0.21.5`，而不是 `v0.21.5-rc.1`。软件包版本号本身仍保持为纯粹的 `0.21.5`。`scripts/releases/versioning.py` 中的 `parse_attempt_ref` 是该格式的唯一语法定义。

草稿正文的顶部和底部各带有一个围栏警告块：切勿直接通过 GitHub UI 发布该版本。手动发布会跳过 `vX.Y.Z` 回执标签、更新源（update feeds）、Docker 别名以及 Store 检查。已发布的 Release 不可更改，因此手动发布后无法再行修复，还会阻塞整个流水线：此时该次尝试既没有标记引用（marker ref），也没有最终标签，导致 `release` 将其视为未完成尝试而拒绝新发布，同时 `abandon` 也会因其已发布而拒绝放弃。发布流程会在该版本仍处于草稿状态时自动移除这两个围栏警告块。

添加 `--autopublish` 可在该声明（claim）成为最早的通过状态（green）发布时立即发布。若不添加该参数，发布将保持草稿状态，直到显式执行发布操作，或由后续通过的声明触发按序结算。

### 通道（Lanes）

一次稳定版发布由一组通道组成。构建通道生成面向用户的交付产物；测试通道则是对发布进行卡控的测试套件。`release` 从默认通道集合出发，并按需对其进行增删调整：

```sh
# 默认配置：除 Termux 外的所有通道
python scripts/release.py release --commit "$(git rev-parse origin/main)" --remote origin
# 仅构建带签名的 Windows 安装包和 Docker 镜像，不运行测试
python scripts/release.py release --commit "$(git rev-parse origin/main)" --only windows,docker --remote origin
# 除带签名的 Windows 流水线外的所有通道（Store 安装包仍会构建并提交）
python scripts/release.py release --commit "$(git rev-parse origin/main)" --without windows --remote origin
# 仅构建 Store 安装包：全程不使用 Azure 签名
python scripts/release.py release --commit "$(git rev-parse origin/main)" --only windows-store --remote origin
# 在默认基础上启用 Termux，并排除 install/update 端到端测试
python scripts/release.py release --commit "$(git rev-parse origin/main)" --with termux --without install-e2e --remote origin
```

`--only` 会替换默认集合，`--with` 用于添加通道，`--without` 用于移除通道。每个参数都接受逗号分隔的名称列表，且可重复指定。运行 `release --help` 可查看所有通道列表。

| 通道                                                                                         | 默认状态 | 控制范围                                                                                                                  |
| -------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `docker`                                                                                     | 开启     | 构建并发布 Docker 镜像                                                                                                    |
| `windows`                                                                                    | 开启     | 带签名的 Windows x64 和 arm64 MSIX 以及通用安装包（供更新渠道使用）                                                       |
| `windows-store`                                                                              | 开启     | 未签名的 Microsoft Store 安装包，提交至 Partner Center（无需 Azure 签名）                                                 |
| `macos-arm64`                                                                                | 开启     | macOS Apple Silicon DMG 与 ZIP 安装包                                                                                     |
| `termux`                                                                                     | 关闭     | Termux（Android aarch64）APT 软件包                                                                                       |
| `linux`                                                                                      | 关闭     | 诊断用 Linux x64 + arm64 AppImage 构建、安装/对话冒烟测试及更新器源（非卡控项；canary 默认开启，稳定版需显式启用）        |
| `ci`, `nix`, `docker-tests`, `pm-bundle`, `windows-live`, `install-e2e`, `bootstrap-version` | 开启     | 独立测试套件                                                                                                              |
| `termux-checks`                                                                              | 开启     | Termux 验证；仅在启用 `termux` 时运行                                                                                     |
| `smoke`                                                                                      | 开启     | 对每个已构建桌面安装包执行原生安装与对话冒烟测试                                                                          |
| `upgrade`                                                                                    | 开启     | 对每个已构建桌面安装包执行签名包升级验收测试（OLD 到 NEW）                                                                |

各通道相互独立，互为开关。某个作业仅在其所需的全部通道均处于开启状态时才会运行（见 `scripts/releases/lanes.py` 中的 `JOB_LANES`），因此针对未构建产物的测试通道不会执行任何操作：例如当 `macos-arm64` 关闭时，即使开启 `upgrade` 也不会安排 macOS 升级测试分支。

通道集合会直接写入声明消息（`"lanes": [...]`），绝不作为工作流输入参数传递。`admit` 会从声明中读取该集合，并输出两项结果：`lanes`（每个通道对应一个标志位）和 `jobs`（每个受通道控制的作业对应一个运行标志位）。所有此类作业的 `if` 条件都会读取各自的 `jobs` 条目，因此通道表是决定具体运行哪些作业的唯一依据。恢复重跑无法更改通道配置。如需调整通道，请先 `abandon` 当前尝试，再重新切分。

门禁检查依然严格。`scripts.releases.stable gate` 会读取通道配置，要求被通道配置移除的每个作业均报告为 `skipped`，而其余所有受控门禁作业均报告为 `success`。如果某个已被通道移除的作业仍然运行了，同样会阻塞本次发布。在通道机制引入之前切分的声明（使用 `skipBundles`、`skipTests`、`includeMacosIntel`、`includeTermux` 字段）会被解析为对应控制相同作业的通道集合。由于不再构建 macOS Intel 版本，此类旧声明仅在 `includeMacosIntel` 缺失或为 `false` 时才可读取。不带 `lanesRevision` 的声明切分于 `windows` 同时涵盖 Store 安装包的时期，因此其中的 `windows` 会被解析为 `windows` 加上 `windows-store`。

一次发布所公开的内容取决于它实际构建的内容：

- **Docker。** 关闭 `docker` 时不会构建或晋升镜像，最终标签中会记录 `dockerManifestDigest: null`。
- **安装包（Bundles）。** 未启用任何桌面或 Termux 通道时，不会生成候选清单，最终标签中会记录 `candidateManifestSha256: null`。
- **仅当包含完整桌面集合（`windows` 和 `macos-arm64`）时，桌面通道才会推进。** 部分桌面集合仍会暂存其安装包、在候选清单中精确记录实际构建的目标平台，并在 `windows-store` 开启时提交 Store 安装包。仅包含 Store 的发布不会生成安装包条目，仅提供 Store 安装包文件，且不会推进任何通道。受保护的 R2 稳定版指针、App Installer 与 macOS 更新源、无版本号的稳定版 macOS DMG（`releases/darwin/stable/HermesBundled-mac-arm64.dmg`）、APT 通道、下载页面（`releases/stable/index.html`）、`releases/stable/release-candidates.json` 以及签名安装包基线均会停留在上一次完整发布。不过，官方仓库默认处于 `stable` 通道的源码检出不会停留：该通道直接对应 GitHub 上最新发布的 `vX.Y.Z` Release（见 `hermes_cli/source_releases.py` 中的 `_resolve_stable`），并不读取 R2 指针，因此无论启用了哪些通道，每次公开发布都会推动它们更新。
- **完成判定。** 推进桌面通道的发布，在受保护的 R2 指针指向该版本时即视为完成。仅推进 Docker 的发布，在 `stable` 别名指向其最终标签所绑定的摘要时即视为完成。不推进任何通道的发布，一旦公开即视为完成。排序器会依据这些标记来判断哪些发布仍需执行发布流程。
- **跳过测试。** 候选清单会将每项原生冒烟测试记录为 `skipped`，绝不会记录为通过；任何识别该声明的读取方（`complete` 以及受保护的 R2 推进流程）都会拒绝冒烟测试结果与声明中 `smoke` 通道配置不一致的清单。下一次完整发布仍会照常将该清单用作升级基线。在一次未经测试的发布之后，请切分一次常规发布。

任何发布都不再构建 macOS Intel 版本：候选清单、发布正文的下载表格以及下载页面均不再包含 Intel Mac 行。macOS 仅有一个稳定版更新源（`releases/darwin/stable/stable-mac.yml`），且 `promote` 仅根据 arm64 分支生成该文件，因此订阅该源的 Intel Mac 不会收到更新。如果排除了 Termux，APT 索引不会被重写，从而使 APT 通道停留在上一次发布。如果在一次排除某目标平台的发布之后，后续发布又重新加入该目标平台，则该平台没有对应的已发布基线，因此其升级测试分支会像首次发布一样被跳过。

声明推送（claim push）充当原子级版本锁。两个调用方可能会推导出相同的下一个版本号，但只有一方能推送成功；失败方会报告胜出者的标签创建人、时间和提交信息。被拒绝或已放弃的声明仍处于已消耗状态。执行发布或放弃操作的命令如下：

```sh
python scripts/release.py publish --version 0.21.5 --remote origin
python scripts/release.py abandon --version 0.21.5 --remote origin
```

`publish` 会先执行同步的替代预检（supersession preflight），随后派发与自动恢复相同的有序控制器。如果版本属于低于更新已发布版本的已知作废版本，`publish` 会拒绝执行。`abandon` 会强制取消该次尝试正在进行的 `Stable Release` 运行、删除已存在的草稿（若有）、写入 `abandoned-rc.<N>-vX.Y.Z` 标记引用，并保留原有的尝试引用。该标记用于记录放弃状态，而尝试引用本身绝不会被删除。版本号本身并未被消耗，因此下一次切分将使用 `rc.<N+1>-vX.Y.Z`。

切勿使用最终标签手动派发 `Stable Release`。恢复流程会保留原始的声明引用、对象 SHA、提交、草稿数据库 ID、自动发布策略以及跳过标志。
## 失败与恢复

当稳定版运行失败时，其完成事件会触发 `Stable Release Publication`。如果某次运行仅因测试分支（test leg）失败而标红，则不属于需要重试的失败：它会以“通过且含自动豁免测试”的状态结束（见下文），并等待人工处理。任何其他失败最多重试一次，且仅当其被判定为基础设施故障（`scripts/releases/failure_report.py` 中的 `infra`）时才会重试：即阻塞该次运行的每一个失败任务（不包括汇总关卡、自动豁免的测试分支或其聚合任务）要么没有任何步骤失败（runner 失联）、要么在准备步骤失败（`Set up job`、checkout、`setup-pm`），要么在日志中出现了网络错误（`Failed to connect`、`Operation timed out`、`content-length mismatch` 等）。该次重试即为同一次 GitHub Actions 运行中的第 2 次运行尝试（run attempt 2），通过 `rerun-failed-jobs` 立即触发，不设退避等待。真正的构建、签名、暂存（staging）或冒烟测试失败，或者第二次出现基础设施故障，都会立即作废该发布认领（claim）：一次整作业重跑会耗费 15–100 分钟，并且只会重复一个确定性失败。没有放弃标记的已作废认领仍可从其运行记录中推导恢复，因此如果修复了该认领不依赖的 CI 问题，手动执行 `gh run rerun <run> --failed` 即可使其恢复。丢失的重试请求，或发布变更过程中的崩溃，可通过下一次失败事件或手动派发 `Stable Release Publication` 来恢复。

每个源码安装/更新 E2E 测试分支在遇到网络或服务故障时，也会在各自作业内部自我重试一次（`tests/install/e2e-assets/leg_retry.py`）：失败阶段的最后几行必须匹配 `scripts/build/transient-failures.json`（桌面端构建自身的下载重试也使用这一定义）。此类测试分支会从干净的工作根目录重新运行所有阶段，若重试后通过，则在其日志和步骤摘要中标记为 `FLAKY`。任何其他失败都会立即终止，并在日志中说明未重试的原因：对确定性失败进行重试只会让耗时翻倍。已知失败（`tests/install/KNOWN_FAILURES.md`）永远不会重试。

如果仅修复了测试代码，想在发布重试之外针对同一候选版本重跑安装/更新测试分支，可以创建与 `release.py retry --test-ref` 相同的测试叠加层（test overlay），并将其作为 `tested-commit` 传入：

```bash
python scripts/release.py test-overlay --commit <candidate sha> --test-ref <branch with the fix> --remote origin
gh workflow run install-e2e.yml --ref main -f commit=<candidate sha> \
  -f tested-commit=<overlay sha it printed> -f route=<leg name fragment>
```

该叠加层以候选版本的代码树为基础，仅将 `tests/`（或各个 `--test-path`）替换为修复分支中的内容，并作为标签 `retest-<sha12>-<k>` 推送。如果 `tested-commit` 的唯一父提交不是 `commit`，或者修改了 `tests/` 之外的任何内容，`Pick release tags` 会拒绝该提交。各测试分支会检出叠加层中的测试代码；而产品代码和 `HERMES_TESTED_COMMIT` 仍保持为候选版本的内容。若修复涉及 `tests/` 之外的文件（例如 `scripts/sandbox/` 中的矩阵生成器），则会改变产品提交，必须使用新的候选版本。

### 自动豁免测试与失败报告

失败的测试分支绝不会阻塞或拖慢稳定版发布。验收关卡和最终关卡会列出该次运行的所有作业；当某测试调用方（`Full CI pipeline`、`nix`、`pm-bundle`、`termux-checks`、`windows-live`、`Install and update E2E`、`Bootstrap installer release identity`、`Windows signed-package acceptance`、`macOS arm64 signed-package acceptance`）下的每一个失败项都是已执行的测试分支或其聚合任务时，该调用方即视为通过（`waiver.auto_waive`）。随后暂存、发布和最终关卡将继续运行，本次运行的结果为**通过（含 N 项自动豁免）**。构建、签名、候选版本暂存、Docker 构建与测试、桌面端安装与对话冒烟测试以及汇总关卡仍为硬性关卡。若某测试分支所需的规划或前置作业失败（`Install and update E2E / Expand combinations`、`Full CI pipeline / Python tests / e2e-upgrade-plan`、`termux-checks / Detect R2 credentials`），其调用方仍会保持阻塞状态：因为测试根本没有运行。带有作业级 `continue-on-error: true` 的作业（即 install-e2e 的 `Prepare <os> leg inputs`，其每个步骤本身也都会保持通过状态）属于尽力而为任务：依赖它的作业仍会运行，因此它的失败既不会阻塞流程，也不需要豁免。自动豁免绝不会清空某一平台的更新测试覆盖率（`waiver.emptied`）：当某一平台更新路径上的所有测试分支都失败时（例如两个 `Windows signed-package acceptance` 分支全部失败，或 `Install and update E2E` 中的所有 Windows 分支全部失败），无论其余部分是否通过，该调用方都处于 BLOCKING 状态。人工执行 `release.py waive --job ... --reason ...` 可以放行签名包调用方；但它会拒绝 install-e2e，因为其源码关卡要求每个操作系统都至少有一个通过的测试分支，此时应改为重跑该平台失败的测试分支。只要该平台有一个测试分支通过，其余分支即可获得自动豁免。若某操作系统没有任何测试分支运行，报告则会改为显示 `COVERAGE LOST`。

`All release acceptance checks pass` 会将失败报告写入其作业摘要，并作为运行构件 `release-failure-report`（`failure-report.md`、`failure-report.json`）保存：其中包含每个失败作业的名称、URL、结论、首个失败步骤、判定结果（自动豁免测试分支、聚合任务、手动豁免，或带有原因的 BLOCKING）、是否判定为基础设施故障，以及从首个失败断言开始的日志节选。日志读取有重试上限（最多 3 次，每次 60 秒），绝不会导致该关卡失败。

发布由人工决策。`python scripts/release.py publish --version X.Y.Z --remote origin` 会实时读取该次尝试的运行状态，打印同一份报告，并在存在未被手动豁免覆盖的自动豁免分支时拒绝发布；请先阅读报告，再使用 `--accept-waived` 执行发布。该标志会作为 `Stable Release Publication` 的 `accept-waived` 输入传给序列器（sequencer）；序列器绝不会自动发布包含自动豁免分支的尝试，也绝不会将此类尝试排在后续完全通过的发布认领之前。发布说明（published notes）末尾会为每项被接受的测试追加一行：`Published with auto-waived test: <job> (failed in the release run; accepted at publish)`。该报告基于本次运行的最新尝试计算，因此在同一次运行中重跑已修复的测试（`gh run rerun --job <job id>` 或仅测试重试）会同时更新报告内容和 `--accept-waived` 所覆盖的范围。

### 在测试完成前发布

最慢的测试分支（在运行 48022218121 中，Windows arm64 签名包验收在所有待发布产物就绪后又运行了 38.6 分钟）不再卡住稳定版发布。只要所有产出会对外发布的作业都已通过——包括构建、签名与暂存、原生冒烟测试（`candidate-manifest`）、Docker 及其测试（`publish-docker`）以及带版本号的 bundle 发布——`Stable release is publishable`（`publishable`，仅限稳定版）就会通过。`publish-bundles` 现在等待 `candidate-manifest` 而非 `acceptance`；它会暂存带版本号的文件和一份未提交的 Store 草稿，在按序执行的发布通道（publication pass）提交该草稿之前，用户能够读取到的任何内容都不会发生变化。测试调用方会继续运行并上报结果，而 `complete` 仍会等待所有测试完成，因此自动发布只会发布完全通过（或已接受自动豁免）的运行。Canary 版和提交发布仍会等待 `acceptance`，因此它们的 `--require-green` 行为保持不变。

当运行仍在测试中时，执行 `python scripts/release.py publish --version X.Y.Z --remote origin` 会打印包含所有仍在运行的测试作业以及已经失败的测试作业的报告，并拒绝发布；使用 `--accept-pending` 即可执行发布（它同时涵盖 `--accept-waived`）。序列器会将一个正在进行中且 `publishable` 关卡已通过的运行视为“通过但存在待完成测试”，并仅针对该次请求保留它。发布说明末尾会附上 `Published before N test jobs finished in the release run: ...` 以及所有失败作业的自动豁免记录行。即使最后一个测试作业已经结束，只要整个运行尚未得出最终结论，它仍处于待完成状态：在 `acceptance` 和最终关卡判定某个失败的测试作业是否属于可豁免分支之前，报告仍会将其列为运行中，此时只有 `--accept-pending` 能执行发布；单独使用 `--accept-waived` 则要求运行已经结束。

`--accept-pending` 发布通道不能在 `stable-release` 并发组中等待，因为被发布的运行本身仍持有该并发组。所有此类通道改为共享 `stable-release-accept-pending`，而其协调作业（reconcile job）与其他所有发布通道以及该次运行的 `complete` 作业共享 `stable-heads`，从而确保不会有两个发布通道同时移动指针（heads）。当同一并发组中有新作业排队时，GitHub 会取消较旧的等待中作业；由于同一时间只有一个 `--accept-pending` 通道能进入 `stable-heads`，等待中的 `complete` 绝不会被取消。此外，当已有发布通道处于排队或运行状态时，`release.py publish --accept-pending` 也会拒绝执行。

由于 Store 草稿会在测试结束前上传，`stable-store` 会保留另一个未完成认领（既未发布也未放弃）所持有的待定草稿，并在检测到冲突时报错提示手动上传，而不会直接覆盖它。

### 手动豁免偶发故障测试

手动豁免是管理员用来确认某个失败属于偶发故障（flake）的正式记录；记录中列出的测试分支不需要再使用 `--accept-waived`。请在运行结束后记录豁免。首先列出该次运行最新尝试中失败作业的精确名称（豁免命令必须逐字节精确匹配作业名称；GitHub 会在矩阵名称中使用 `->`）：

```bash
gh run view <run-id> --repo NousResearch/hermes-agent --json jobs \
  --jq '.jobs[] | select(.conclusion == "failure" or .conclusion == "timed_out" or .conclusion == "cancelled") | .name'
```

然后按该名称逐一豁免每个失败的测试分支：

```bash
python scripts/release.py waive --version 0.23.6 --remote origin \
  --job 'Install and update E2E / windows: installer-script -> hermes-update (v0.23.5 -> HEAD) / e2e' \
  --reason 'runner disk blip during npm ci; passed on rc.2'
```

除非该版本的未完成尝试拥有一个已结束且失败的运行，且每一个 `--job` 都是该运行最新尝试中失败作业的精确名称，并属于上文所列测试调用方下的已执行测试分支，否则 `waive` 将拒绝执行。调用方下的哪些作业属于测试分支，是由当前检出代码的工作流图（`scripts/releases/workflow_jobs.py`）决定的，而不是根据名称判断：测试分支是指同一工作流文件中没有任何其他作业将其列入 `needs` 的真实作业（非 `uses:` 调用），但聚合任务（即 `if:` 条件中包含 `always()` 的作业）除外。任何被其他作业等待的作业都绝不可豁免；如果工作流图无法将某个作业名称唯一对应到一个工作流作业，同样会被阻止。聚合任务（`Install and update E2E / Source matrix gate`、`/ Result chart`、`Full CI pipeline / All required checks pass (v2)`）绝不能作为豁免对象，且只有当调用方下的其他所有失败项均为已豁免分支、至少有一个已豁免分支处于失败状态，并且对于 `Install and update E2E` 而言 Linux、macOS 和 Windows 各自仍至少有一个源码分支通过时，手动豁免才可豁免该聚合任务的失败。在豁免覆盖其所涉及调用方的所有失败测试分支之前，`waive` 也会拒绝执行。满足条件后，它会在该次尝试的提交上写入附注标签 `waived-rc.<N>-vX.Y.Z-<k>`——作为记录运行 ID、尝试次数、作业列表、原因以及执行豁免的 GitHub 登录名的永久公开记录——并执行 `gh run rerun <run> --failed`。

各关卡会读取与自身运行 ID 对应的尝试豁免记录。如果某次运行的唯一失败项都是已豁免或自动豁免的测试分支，其运行结论仍为 `failure`；序列器会读取其最新尝试的作业列表，当 `Stable release is green` 通过、作业列表显示至少有一项失败且所有失败项都属于通过手动豁免或自动豁免放行的测试调用方时，序列器会将其视为通过（绿灯）（任何其他失败，包括汇总关卡在内，都会使其保持失败状态）。发布说明末尾会为每个已豁免的作业追加一行：`Published with waived test: <job> (<reason>, waived by @<login>)`。无论手动豁免还是自动豁免，都无法解决构建、暂存或 Docker 的失败；而代码修复仍需要发起一次新的尝试，因为重跑执行的仍是该发布认领所对应的代码。

该记录本身存在两点局限。其一，`waivedBy` 记录的是执行 `waive` 时该机器上的 `gh` 登录名；关卡信任该标签，因此它并不能独立证明究竟是谁授权了该豁免。其二，任何拥有标签推送权限的人都可以推送 `waived-rc.*` 标签：在下文所述的标签规则集覆盖 `refs/tags/waived-rc.*` 之前，请勿仅依赖豁免记录进行发布审批。
### 从指定阶段按当前 CI 代码重试

单次运行尝试（`gh run rerun` 以及序列器的自动重试）会使用该次运行最初派发时的工作流代码来重跑整个作业。如果希望在不新建发布尝试的情况下将 CI 修复纳入本次发布，可将修复合并到 `main` 后执行重试：

```bash
# 仅重跑失败的作业（以及所有消费重建产物的内容）
python scripts/release.py retry --version 1.0.2 --from failed --remote origin

# 复用构建产物和 bundle，仅重新运行冒烟测试及其后的所有阶段
python scripts/release.py retry --version 1.0.2 --from smoke --remote origin

# main 上修复了一个偶发故障测试：即使 install-e2e 已通过也强制重跑
python scripts/release.py retry --version 1.0.2 --from failed --rerun install-e2e

# 针对同一发布提交修复测试代码（见下文）
python scripts/release.py retry --version 1.0.2 --from failed --test-ref main \
  --test-path tests/tools/test_flaky.py
```

`retry`（别名为 `resume`；针对 Canary 版使用 `--tag canary.<stamp>-vX.Y.Z`）会在 `main` 上为同一认领标签派发一次新的 `stable-release.yml` 运行。只要该认领仍有运行在进行中，该命令就会拒绝执行。各阶段按顺序依次为：`build`（各平台的候选构建调用与 `archive-inputs`）、`bundle`（Windows 通用 bundle）、`smoke`、`acceptance`（所有测试调用方以及签名包分支）、`gates`。`--from <stage>` 会复用此前的所有阶段（前提是这些阶段均已通过）；`--from failed` 会复用所有已通过的作业。`--reuse-run <id>` 用于指定以哪次早期运行作为读取的最新基准（默认为最新一次已完成的运行）。该命令会在派发前打印执行计划，相关实现位于 `scripts/releases/resume.py`。

准入检查（admission）的工作方式与首次运行相同：它先将认领标签解析为对应提交，校验认领对象，并要求草稿存在；随后按从新到旧的顺序读取该认领的早期运行记录（在某次重试中被复用的作业会追溯到实际执行它的那次运行结果，因此支持链式重试），并据此构建执行计划：

- 被复用的构建必须已拥有其暂存交接清单（`releases/tag/<claim>/handoff-<name>.json`），且每份清单都必须注明该认领及已准入的提交。其分组回执（`darwin-arm64-receipt.json`、`win32-bundle-receipt.json`）会经由 `stable.validate_receipt` 校验，并按摘要锁定供 `transitions` 作业使用。交接清单已暂存的构建无法再次运行：因为暂存区是不可变的，重新构建出的字节数据会被拒绝。如需重新构建，请发起一次新的发布尝试。交接回执在最后写入，因此仅凭它即可标志着暂存已完成。在暂存中途失败的构建没有回执，会被计划重新运行；但在暂存机制不再遗留不可变的残余分片文件之前，其此前上传的部分文件仍可能发生冲突。
- 一旦某个构建被重跑，所有消费该构建产物的内容（bundle、冒烟测试、签名包分支）也会一并重跑，从而确保没有任何冒烟测试会为其并未实际安装过的字节内容背书。
- `transitions`、`candidate-manifest`、Docker、各关卡以及发布作业始终都会运行。这些步骤开销很低，且针对不可变归档具有幂等性。

准入步骤会在其 `jobs` 输出中关闭被复用的作业，并将它们列在 `reused` 中。验收关卡、最终关卡以及 `candidate-manifest` 会将因复用而跳过的作业视为已通过。新的运行沿用相同的运行名称（`Stable release <claim>`）和归档路径，而序列器（sequencer）会依据认领的最新运行来判定状态，因此发布流程会等待本次重试完成。这一单一规则覆盖了所有判定逻辑：认领的状态、其仅有一次的基础设施重跑机会、自动豁免的测试分支以及 `publish` 打印的失败报告，全部取自最新运行的最新尝试（`sequencer.newest_run`），绝不会取自更早的运行。只有由默认分支控制器发起的运行才算数（`stable.is_claim_run`：即在 `main` 上对 `stable-release.yml` 执行的 `workflow_dispatch`，或在 2026-10-14 控制器迁移之前，在认领提交上针对认领标签触发的运行），从而保证只有经过审查的代码才能进入发布运行：从其他分支派发的仿冒运行绝不会决定认领状态，也绝不会被重试复用。手动豁免记录会绑定其所属的运行 ID，因此每次重试初始都不带任何手动豁免。被复用的作业在重试中会被跳过，因此在本次重试中绝不会标红，也不会被自动豁免；报告会将其列为“已复用（reused）”。在早期运行中被自动豁免的作业并不算“已通过（passed）”，因此 `--from failed` 会重新运行它。

**修复测试代码，保持同一发布提交。** `--test-ref REF` 会构造一个叠加层提交（overlay commit）：它基于发布提交的文件树，仅将 `tests/`（或其下的各个 `--test-path`）替换为来自 `REF` 的内容。该提交的唯一父提交就是发布提交，并会以 `retest-<claim>-<k>` 标签推送。`REF` 必须位于默认分支上（即已合并且经过审查的测试代码）；如果维护者已经审查了尚未合并的修复，则可传入 `--allow-unmerged-test-ref`（`retry` 和 `test-overlay` 均支持该参数）。在 `Pick release tags` 阶段，任何带有 `commit` 参数手动派发的 `install-e2e.yml` 都会在任何作业运行该检出代码或据此保存缓存之前遭到拒绝，除非该提交位于默认分支上，或者有发布标签或认领标签指向它：唯有经过审查的代码才能进入发布运行。
只有当该叠加层提交仅包含那一个父提交且未改动 `tests/` 之外的任何内容时，准入检查才会接受它。随后源码测试调用方（`ci`、`nix`、`pm-bundle`、`termux-checks`、`windows-live`）会检出该叠加层。`install-e2e` 和签名包分支则会将其作为独立的 `tested-commit` 输入接收：`install-e2e*.yml` 中的每次检出都会采用叠加层中的测试代码（因此修复后的 `tests/install/e2e-assets` 文件能够生效），而它们的 `commit` 以及打包测试分支用来与安装包提交比对的 `HERMES_TESTED_COMMIT` 仍保持为发布提交。构建和冒烟测试也继续使用发布提交。所有调用方的工作流 YAML 始终来自 `main`。控制器必须为 `main`（`stable.check_controller`），因为发布签名密钥仅信任默认分支上的工作流，所以 CI 修复必须先合并到默认分支，然后才能用于重试发布。

新推送的认领在未观测到工作流运行的情况下会保持一小时的未决状态。这一宽限窗口用于覆盖草稿创建与工作流派发这两个非原子操作之间的时间差。一小时过后，仍未启动的认领会被推导判定为已作废（burned）。在正常的创建窗口期内，不会有任何认领被作废。

桌面端和 Termux 的交接清单存放在不可变的 R2 标签归档中。归档键前缀为尝试引用：`releases/tag/rc.<N>-vX.Y.Z/`，而 `releases/tag/vX.Y.Z/` 永不写入。每个构建生产者都会写入一份 `handoff-<target>.json` 回执，其中包含标签、提交、路径、文件大小及 SHA256 摘要。按架构划分的回执与候选清单一起存放在同一前缀下。候选组装阶段会生成一份锁定的 `release-candidates.json`；下游消费者只需校验其摘要，无需重新上传安装包。该清单的摘要在发布前不会记录在任何地方：发布通道会在发布时对归档中的副本计算哈希，并将该哈希写入最终标签。Docker 发布步骤会推送一个以尝试引用打标的不可变版本化清单（manifest），并将其镜像仓库摘要记录在最终标签中。延迟发布直接在镜像仓库侧提升该摘要，因此不依赖于会过期的 Actions 构件。

Windows、macOS 和 Termux 的候选构建作业会在验收前将安装包和元数据暂存到 `releases/tag/<attempt ref>/` 下。此阶段不会写入任何稳定版源（feed）。稳定版 APT 软件池路径同样带有尝试引用：`releases/termux/stable/pool/<attempt ref>/<c>/<name>.deb`。软件池上传是不可变的，并附带一年期的缓存头，因此同一版本重新切包时会写入不同的软件池键路径。
不可变上传仅在目标对象已存在且字节内容完全一致时才会放行。如果归档对象、最终标签摘要、版本化 Docker 标签或回读校验结果存在差异，请立即中止恢复操作，切勿替换已被接受的候选版本。

候选组装阶段仅下载元数据，绝不下载动辄数 GB 的 bundle 文件。因此，Windows bundle 作业会检查其刚刚构建出的已签名分架构 `.msixbundle` 文件，将每个文件中内嵌的 `uap13:AutoUpdate` App Installer 描述符提取出来，以各自 bundle 的 SHA256 为键，暂存为 `windows-universal` 回执中的 `windows-autoupdate.json`。只有当这些摘要属于该回执自身，且两个架构均指向本次发布对应的渠道源和 bundle URL 时，组装阶段才会记录 `windowsAutoUpdate`；提交认领（commit claim）不指向任何发布渠道，因此不会记录该字段。

候选清单会绑定已准入的认领纪元号（claim epoch）。准入步骤会根据该纪元号重新计算稳定版 Windows 四段式版本号，并拒绝格式看似合法但实际数值不正确的 MSIX、可执行文件 `VERSIONINFO` 或 App Installer 版本。原生包准入检查还会从构建出的安装包中读取 Electron 产物文件名和 macOS plist。验收依赖图会为隔离的引导安装器（bootstrap-installer）目录树打上版本戳，调用 Cargo 读取生成的 Tauri 包版本，构建并检查 Python wheel/sdist 元数据及文件名，同时校验 Nix 和 Docker 运行时身份信息。任何面向用户的 `0.0.0` 或不匹配的版本都会导致该关卡失败。

在发布之前，草稿始终保留在尝试引用上。删除草稿即为 `abandon`（放弃）操作，且不会作废该版本号。附注最终标签会绑定随认领一同准入的 GitHub Release 数据库 ID。发布流程仅在 Release 仍处于草稿状态时对其进行编辑：创建 `vX.Y.Z` 标签、将 Release 的目标重新指向该标签、从正文中移除警告信息块，并回读验证标签和正文内容。最后一步才是将 Release 设为公开。已发布的 Release 是不可变的，此后任何操作都无法再修改其指向或重新打标。

在发布之前，没有任何入口会将客户端指向某个尝试版本。更新器比较的是版本号而非 URL，正是因为这一前提才得以保证安全。位于 `releases/tag/<attempt ref>/index.html` 的诊断页面并非更新源，从该页面安装的尝试版本也不具备安全升级保障：同一版本的每次尝试都拥有相同的安装包版本号，因此正式发布的构建版本永远不会覆盖它。Docker 镜像会提前按尝试引用推送；而 `stable` 和 `latest` 别名会在发布通道中随更新源一同切换。Store 构建产物也遵循同样规则：通过测试的运行会将其作为设置为自动发布的未提交草稿上传，仅在发布通道中才将其正式提交，从而在通过认证后自动上线。Partner Center 不允许修改已提交的审核单，因此不能先以暂挂状态提交草稿、后续再放行。如需将某个版本的 Store 构建产物保留以便人工发布，请在发布通道执行前将仓库变量 `MS_STORE_HOLD` 设为 `true`：此时草稿会以关闭自动发布的状态提交，待认证通过后由人工在 Partner Center 中选择 Publish now。在此变更之前以暂挂状态提交的审核单同样会收到该 Publish now 警告。如果某个审核单未携带本次发布的 Store bundle，发布通道会检查更早的已发布版本以追溯其归属认领，并保持该审核单不动。即使更新源和别名已经处于最新状态，Store 协调步骤仍会运行，因此中断的发布过程可以直接重试而无需回滚源和别名。被暂挂的审核单会在认证备注中记录其所属认领：只有当该认领拥有匹配的远端放弃标记时，后续版本才能将其替换。没有归属记录的遗留审核单需要在 Partner Center 中人工清理。失败的审核单会降级为一条警告，但本次发布仍会正常公开。稳定版渠道记录会携带一个可选的 `archiveRef` 字段来指明尝试引用；`releaseTag` 仍保持为 `vX.Y.Z`，当 `archiveRef` 缺失时，受保护前缀会回退使用 `releaseTag`。

桌面端工作流的可选输入 `termux_upgrade_from_tag` 用于指定一个精确的、带有 Termux R2 交接清单的已发布版本。显式指定为不发布的桌面端构建不会保留任何可下载的作业构件。

桌面端工作流接受一个 `jobs` 输入，包含以下分组：`darwin-arm64`、`win32-arm64`、`win32-x64`、`win32-bundle`、`linux-x64`、`linux-arm64` 和 `termux`。稳定版发布流程会针对认领所选通道对应的每个分组各调用一次该工作流（排除 `termux`、`linux` 以及其他任何已禁用的通道）。`linux` 通道完全独立于 `candidate-manifest` 和 `acceptance` 之外运行 `candidates-linux-x64` 和 `candidates-linux-arm64`：在 Canary 版中，当两个架构均完成暂存并通过冒烟测试后，`publish-linux-updater` 会在 `publish-canary` 之后单向发布 `releases/linux/canary/canary-linux{,-arm64}.yml`；在显式启用 `--with linux` 的稳定版认领中，`stage-linux-evidence` 会在相同条件下将记录写入 `releases/tag/<archive>/linux-evidence.json`，随后 `scripts/releases/sequencer.py` 仅在发布成功后才据此协调更新 `releases/linux/stable/`（没有证据回执的发布不会改动稳定版源）。Mac 架构和 Windows bundle 会各自暂存一份回执，而每个安装测试分支在自身对应的字节产物暂存完成后，便会立即依据各自的回执启动。`acceptance` 是唯一会阻塞发布的汇合点（join）。

每个关卡和每个候选构建都在 `admit` 之后直接启动。CI 是 `acceptance` 所要求的一项关卡，而非阻塞签名构建的锁，因此慢速关卡不会拖延 bundle 的产出；相应的代价是，如果 `main` 分支本身已损坏，签名候选构建仍会被执行并消耗资源，随后再由 `acceptance` 拒绝。
`smoke-win32-universal` 作业已被移除；如今各架构的 MSIX 冒烟测试分别覆盖对应架构，而 Windows 安装测试分支会在两个架构上安装 `.msixbundle`。稳定版发布将这两项 MSIX 冒烟测试放在 `win32-bundle` 调用中与组装步骤并行执行，而不是放在分架构调用中：这样只要两个架构都构建完成，组装便可立即开始，无需等待较慢架构的冒烟测试；而只要任一冒烟测试失败，bundle 调用（以及随后的 `candidate-manifest`）仍会判定失败。
## CDN 缓存清除

公共下载源是在 R2 存储桶前方挂载的 CDN77，因此一次发布所覆盖的对象（feed、通道头和别名、下载页面、APT 索引）在缓存被清除前都会在边缘节点保持旧版本。在稳定版和 Canary 版运行中，`stable-release.yml` 里的 `purge-cdn` 任务最后执行，位于 `complete`、发布任务以及 Linux feed 和证据任务之后。它会运行 `python -m scripts.releases.cdn77 purge --since <run created_at>`，列出 R2 中的 `releases/` 目录，并清除自该工作流运行创建以来所有被修改对象的 URL 路径（`r2.cache_control_for` 标记为 immutable 或 private 的对象除外）。具体哪些对象发生了变更由 R2 自身的 `LastModified` 时间戳决定，因此缓存清除无需按任务单独记账，能够覆盖复制操作和定序器写入；即使对失败的任务进行重跑，依然能清除早期尝试写入的内容（`created_at` 属于该次运行，而非单次尝试）。如果某次运行没有发布任何内容，则不会执行任何清除操作。协调器（`stable-release-publication.yml`）会在其自身的定序器处理完成后运行相同的缓存清除逻辑。

配置项：密钥 `CDN77_API_TOKEN`（位于 `release-signing` 环境中）和仓库变量 `CDN77_CDN_ID`（CDN 资源 ID）。如果其中任一项未设置，该命令会记录一条警告并以状态码 0 退出。该任务和协调器中的对应步骤均设置了 `continue-on-error`：定序器会读取 Stable Release 运行的结果，而此时 R2 中的字节数据已经正确无误，因此 CDN77 的故障绝不能让一次已完成的发布变成失败状态。清除步骤本身也设置了 `continue-on-error`，因为豁免发布检查（waived-release check）和 Canary 异常追踪器（canary red tracker）会读取每个任务的结论：这样一来，失败的缓存清除只会显示为绿色通过任务中的一个失败步骤。清除请求按 CDN77 的限制分批发送，每次请求最多包含 2000 个路径（每个账号每 5 分钟最多 20 次请求）。

## 标签命名空间与回执

在将尝试引用（attempt ref）作为锁机制依赖之前，应为 `refs/tags/v*`、`refs/tags/rc.*`、`refs/tags/abandoned-rc.*` 和 `refs/tags/waived-rc.*` 配置仓库规则集，将创建权限限制为组织管理员和发布集成，并禁止更新和删除。目前该规则集尚未启用；在管理员应用之前，这些锁仅靠自觉遵守——任何拥有推送权限的人都可以删除标记引用或移动回执标签。尝试引用、标记引用和最终标签都是不可变的。通道构建仅在发布成功后才会写入附注构建后回执，例如 `v0.0.7+channel.<YYYYMMDDTHHMMSSZ>.<run-id>`。回执标签不会创建 GitHub Release，也不会触发工作流。提交构建不写入回执：它在构建前创建的声明标签（claim tag）即为其唯一标识（见下文）。

Canary 标签的格式为 `canary.<YYYYMMDDTHHMMSSZ>-v<stable>`，采用与稳定版 `rc.N-v<stable>` 相同的声明格式，因此任何列出 `v*` 发布标签的工具都不会将其误认为正式发布版本。该标签在所有地方都是 Canary 版本的标识：包括其 GitHub 预发布版本、归档目录（`releases/tag/<tag>/`）、构建产物中打入的标签以及 Docker 镜像标签。它发布的版本号为 `<stable>+canary.<stamp>`。这里刻意通过构建元数据使其在 SemVer 语义上与对应的稳定版核心版本相等；版本推进顺序由受保护的通道记录和内嵌的 UTC 时间戳决定。桌面客户端将该经过验证的通道序列作为更新权威依据，而不是交由 SemVer 去比较构建元数据的大小。

Canary 版本直接运行 Stable Release 流水线本身。其标签附注即为其声明内容：包含它要运行的通道（`release.py --canary` 支持 `--only`、`--with` 和 `--without` 参数，默认包含除签名安装包升级分支之外的所有通道——Canary 永远不能运行该升级分支），以及当测试套件失败时是否阻止发布（默认为 `--require-green`，也可指定 `--no-require-green`）。`Canary Release` 每天 UTC 时间 06:41 从默认分支自动运行一次，并附带 `--no-require-green`。发布仍会等待所有选中的测试套件执行完毕。候选构建必须完成编译并通过冒烟测试，但无关套件的失败不会阻塞其发布。手动触发可随时启动一次构建，且除非关闭了 `require_green` 输入参数，否则要求所有选中的测试套件全部通过。运行队列配置为 `cancel-in-progress: false`。如果 `main` 分支仍指向上一次 Canary 提交，每夜构建会在稳定版出现更新的版本时重新构建该提交；否则，它会恢复尚未发布的声明，或跳过已经发布过的构建。

在定序器验证稳定版向前推进之后，任一发布工作流都会触发一次采用每夜构建和冒烟测试策略的 Canary 追赶（catch-up）检查。如果在通道更新后验证失败，即使后续已没有待发布的内容，恢复成功时仍会请求执行相同的检查。该检查会先等待所有正在运行的 Canary 构建完成，然后比较已发布的稳定版版本号与当前线上 Canary 版本的稳定核心版本号。如果稳定版领先，追赶运行会为两个已发布提交中包含另一个的那个提交打上标签——这可能意味着使用新版本号重新构建同一个 Canary 提交。它绝不会从 `main` 拉取额外的提交，并且会拒绝存在分叉历史的提交或位于 `main` 之外的目标。构建结果使用 Canary 的软件包标识和 feed，从而确保现有安装能继续接收每夜更新。稳定版发布流程不会等待该重建完成。如需在不创建标签的情况下预览决策结果，请在包含最新标签和 `origin/main` 的完整检出仓库中运行 `python scripts/release.py --canary --catch-up --remote origin`。

已废弃的 `v<stable>+canary.<stamp>` 和 `-canary.` 标识不再生成；旧标识会通过 `--prune-canaries` 逐步过期清理。如果流程在推送 Canary 标签后中断，重新运行该命令会校验远程标签对象的精确一致性、修复缺失的草稿，并重新派发工作流，直到受保护的 Canary 头指针为该标签签发回执。受保护的发布控制器在将 GitHub 预发布版本从草稿切换为公开之前，会校验该精确的附注标签对象，回读确认两种状态，随后才会推进 R2 头指针。只有 Stable Release 中的 `publish-canary` 任务能够发布 Canary 版本。直接触发 `desktop-bundled-release.yml` 会拒绝处理发布标签，控制器也会拒绝任何其他工作流作为 Canary 发布者。Canary 的 Docker 别名（`:canary`、`:canary-desktop`）仅在 `publish-canary` 成功后才会更新，因此它们与其他所有 Canary 通道一样，遵循该声明的通过策略和通道配置。Canary 的 Termux 软件包会发布到 `hermes-canary` 中以该标签命名的 pool 前缀下，正如稳定版尝试的软件包会发布到 `hermes-stable` 中以其尝试引用命名的前缀下一样。

Pull Request 和向 `main` 分支的推送不会运行 E2E 测试套件。每日定时执行的 `Canary Release` 会携带 Canary 声明标签派发 `Stable Release`，直接在 Canary 流水线内部运行带有 `release: true` 的完整 CI、安装/更新 E2E 测试以及 Windows 实时 E2E 测试，从而确保任何 E2E 回归问题都能在代码合入后一天内暴露出来，而不必等到下一次稳定版声明时才被发现。定时运行会传入 `--no-require-green`，因此只要候选构建编译通过且冒烟测试过关，测试套件失败只会进行上报而不会阻塞 Canary 发布；同时，只要最新一次 Canary 运行处于失败状态，`stable-release.yml` 中的 `track-canary-red` 任务就会保持一个 `install-e2e-red` Issue 处于开启状态（`install-e2e-red.yml` 仍保留用于手动 dry-run 预览或重放）。

## Canary 与一次性桌面端标识

`release.py --canary` 会构建独立的 Canary 应用程序。它的包标识和 CLI 命令（`hermes-canary`）均与稳定版不同；现有的 Canary 更新 feed 也仅更新该应用程序。一次性构建使用 `release.py --build-commit REV --remote REMOTE`（加上 `--publish` 可派发执行）。其应用程序标识和 CLI 命令（`hermes-<7-character-sha>`）包含所固定的提交哈希。两次不同提交的构建互不覆盖。提交构建会直接运行 Stable Release 流水线本身（参见[提交构建](#commit-builds)）。

品牌外观直接根据这些构建输入决定，而非运行时设置：Canary 版使用黄色/深黄色图标；一次性构建使用带有短 SHA 的红色图标。所有桌面图标格式均源自同一套原始图稿。

一次性构建的元数据标记使用 `source: commit-build`。系统不会为其发布应用更新 feed 或 App Installer 订阅，且 GUI 和内置 CLI 都会拒绝更新请求，提示接收者向开发者索取新的构建版本。源码检出则遵循独立逻辑：从官方仓库检出的代码默认跟随 `stable` 通道，而从 fork 或镜像检出的代码默认跟随 `main` 通道，直到通过 `hermes update --set-channel` 切换至其他通道为止。

### 提交构建 {#commit-builds}

`release.py --build-commit REV --remote REMOTE` 会使用附注标签 `commit.<YYYYMMDDTHHMMSSZ>-v<version>`（即 REV 处的 pyproject 版本号）声明一个精确的已推送提交，并从默认分支针对该标签派发 `stable-release.yml`，其声明与准入流水线与稳定版和 Canary 版发布完全一致。如果不带 `--publish` 参数，它仅会打印声明内容、通道列表和派发命令，不会创建任何内容。声明消息中记录了通道、通过策略以及打包默认配置；准入阶段仅读取该声明，且 `stable verify` 会拒绝任何打包环境与声明不一致的候选构建分支。Stable Release 仅从 `main` 分支运行，因此如果仓库的默认分支不是 `main`，则不会创建声明：`--build-commit` 会改在该分支上派发无标签的 `desktop-bundled-release.yml` 提交构建（其页面路径为 `releases/commit/<sha>/index.html`），并拒绝接受 `--only`、`--with` 和 `--without` 参数。

由于提交构建运行的是任意已推送的提交，而非经过审核的发布提交，因此它强制执行以下四条信任边界规则：

- **仅限打包与冒烟测试：** 默认从 `windows`、`macos-arm64` 和 `smoke` 起步；`--with termux` 可追加 Termux `.deb` 构建，`--only` / `--without` 则用于缩小该范围。所有共享缓存工作流和仅限正式发布的通道（`ci`、`docker`、`docker-tests`、`nix`、`pm-bundle`、`install-e2e`、`termux-checks`、`windows-live`、`upgrade`、`windows-store`、`linux`、`bootstrap-version`）均会被拒绝。
- **只读缓存且无 APT 签名密钥：** 每个原生构建分支（Windows、macOS 和 Termux）都会路由到其 `cache-mode: read` 分支，并跳过所有缓存保存步骤。提交构建的 Termux 分支无权访问 `TERMUX_APT_GPG_KEY` 或 `TERMUX_APT_GPG_PASSPHRASE`，并且仅暂存可供下载的 `.deb` 文件（绝不生成 APT 仓库）。
- **标识与 PR 合入前兼容性：** 其安装包采用类似 Canary 的版本号格式（`X.Y.Z+commit.<stamp>`、带时间戳的 Windows 四段式版本号、Debian 格式 `X.Y.Z~commit.<stamp>-1`），同时保留 `Commit<sha7>` 应用标识和 `source: commit-build`，因此所有更新器都会拒绝为其更新。如果某个提交的文件树未在 `scripts/releases/commit_claim_build.txt` 中声明为声明构建（即所有早于声明式提交打包机制的提交），仍可通过无标签的 `--commit` 路径顺利完成构建，同时由默认分支控制器负责记录、冒烟测试并将其暂存至声明归档下；若遇到控制器无法识别的已声明契约，则会直接拒绝。
- **不进行发布：** 不会发布到任何正式通道。其唯一的发布任务 `publish-commit` 会在 `releases/tag/commit.<stamp>-v<version>/index.html` 以及工作流运行摘要中渲染已验收候选版本的全部可下载资产（`.msixbundle`、分架构 `.msix`、macOS `.dmg` 和 `.zip` 以及 Termux `.deb`）（默认使用 `--require-green` 等待所有选定检查通过，若指定 `--no-require-green` 则仅等待候选构建本身完成）。通道与 feed 写入器、APT 暂存、Docker 推送以及商店提交均会拒绝提交声明。

该页面会链接到其源提交，并列出固化进桌面端安装包中（而非 CI 环境中）的显式非敏感 `--bundle-env` 默认值与 `--bundle-unset` 清除项——以 JSON 字符串形式展示，清除项标注为 **Unset**；若两者均无，则省略该部分。`--build-commit` 会在派发前打印该页面 URL（包括在 dry run 模式下）；可通过 `CLOUDFLARE_R2_PUBLIC_URL` 覆盖公共源地址。每次提交构建都在各自独立的并发组中运行，因此绝不会在正式发布之后排队等待，且稳定版发布协调器和沙盒镜像工作流都会将其忽略。

提交构建保留 90 天：每日 Canary 工作流的清理任务会删除超过该期限的声明归档和声明标签（并按相同时间窗口淘汰来自无标签构建的旧版 `releases/commit/<sha>/` 页面）。

即使在构建或 feed 生成失败后（包括未上传任何构建产物的情况），带标签的构建也会在 `releases/tag/<tag>/index.html` 发布按标签区分的诊断页面。未完整完成的构建不会推进通道页面，也不会通过发布成功检查门禁。

应用商店提交始终保留固定的官方稳定版标识。非稳定版安装包绝不允许使用该标识提交。
## R2 中的动态通道

通道名称对应的是 R2 对象，而不是仓库注册表。一个预览通道在多次精确提交构建之间拥有同一套原生应用身份标识。不可变的构建请求会分别记录其源提交、打包默认配置、通道序列号和包版本。只有当现有的原生构建和冒烟测试作业全部通过后，通道头指针（head）才会向前推进。

可以先预览自定义构建，再显式触发分派。仓库身份不会决定分支行为：相同的直接分派流程可在任意 GitHub 远程仓库上运行，但 `--channel` 在本地不执行任何 R2 访问——它会解析已推送的精确提交并分派默认分支工作流，随后由工作流中的特权分配步骤在 CI 中创建通道并生成不可变的构建请求。本地命令仅需要一个对所选仓库具有 write、maintain 或 admin 权限的 `gh` 令牌；无需 R2 凭证。

```sh
python scripts/release.py --channel pm-preview --build-commit my-branch --remote origin
python scripts/release.py --channel pm-preview --build-commit my-branch --remote origin --publish
python scripts/release.py --channels --remote origin
```

默认情况下，预览通道会作为独立并存的应用安装（`Hermes NAME`，拥有独立的包 ID）。如果希望将某个精确提交作为正式应用进行测试，请使用 `--branding stable` 创建通道：它会复制已发布稳定通道的名称、图标和包 ID，使该构建能够覆盖安装官方应用、共享其桌面设置，并在后续沿该通道接收更新。品牌标识在创建通道时即固定下来；每次分派该通道时都需重复传入此标志，如需更改则必须使用新的通道名称。`--branding` 必须与 `--channel` 配合使用，因为普通的一次性提交构建始终携带其 `Hermes Agent <sha>` 身份标识。

```sh
python scripts/release.py --channel my-commit --branding stable --build-commit SHA --remote origin --publish
```

一次性 R2 作用域为可选开启，仅用于测试运行。使用 `disposable_channel` 和 `build_commit` 分派桌面工作流，即可在 `ci-disposable/<repository-id>/<run-id>/` 下分配一个命名空间，然后使用其运行摘要中给出的精确作用域构建命令。若要在本地管理该次分配，请在命令环境变量中传入对应的 `R2_DISPOSABLE_RUN` 和 `GITHUB_REPOSITORY_ID`，同时已配置的公开 URL 仍保持在无作用域的根路径。这些都属于测试运行输入参数，而非持久化的应用配置；在读取凭证之前，系统会对照所选远程仓库校验仓库 ID，从而确保作用域命名空间仍然严格归属于唯一一个仓库。

首次发布调用会创建通道（在 CI 分配阶段完成），后续调用则沿用其身份标识。构建请求与产物存放在 `releases/channel-builds/BUILD_ID/` 下；可变指针位于 `releases/channels/NAME.json`。构建失败时，原有的通道头指针会保持不变。条件写入会拒绝过时的发布以及已永久退役的通道。重试操作只需重新分派 `--channel NAME --build-commit SHA --publish`，这会在 CI 中分配一个新的序列槽位；系统不提供单独的恢复命令。

退役操作会将当前的官方稳定版构建固定为首个接收方：

```text
python scripts/release.py --retire-channel pm-preview --to stable --minimum-version VERSION --remote origin
```

请在仔细核对试运行结果和完整的原生验收证据之后，再添加 `--publish`。该操作不会以预览版身份重新构建稳定版，也不会静默卸载客户端。支持该协议的客户端会提供经用户同意的跨应用交接流程；目标应用必须在移除预览版之前确认已准备就绪。请保持退役对象和已固定的产物持续可用，以便离线客户端完成迁移。现有的一次性构建没有退役读取器，必须直接替换。

目标清单必须声明从其打包戳记中读取到的接收方支持信息。验收由现有的受保护发布工作流负责；既没有单独的公开认证文档，也不依赖会过期的 Actions 产物。原生签名与身份检查、接收方同意确认、保留状态预检以及目标就绪检查均仍为强制要求。即使稳定版后续继续推进，离线预览版仍会先迁移到其固定的首个接收方，随后该应用再通过稳定通道进行更新。

在上线仅依赖 R2 的源读取器之前，请通过显式的受保护引导（bootstrap）操作，为现有的 `main` 源分支记录以及已发布的 stable/canary 记录写入初始种子数据。请核查实际已验收的清单，切勿为 `main` 凭空捏造原生清单。生产环境种子初始化、CDN 缓存/CAS 校验以及原生签名包资质认证均属于正式发布操作，本地辅助测试套件通过并不代表已完成这些环节。切勿将引导输出保存为仓库内的通道列表。

## 签名包基线

最近一次成功发布且包含打包产物的稳定版，会在已配置的 R2 公开源站上记录 `releases/stable/release-candidates.json`。跳过打包产物的发布不会覆盖该文件。当不存在基线时，发布流程仍会运行所有原生冒烟测试，但会跳过签名包升级测试分支。如果传入的 `baseline-manifest` 不存在，则构成发布阻塞项。该清单用于标识实际的 Windows 通用 MSIX 安装包、macOS ZIP 压缩包及其包溯源信息。下一次运行会将这些记录与其候选清单结合起来，并调用现有的原生捆绑更新驱动程序。

对于早于此元数据机制的既有稳定版发布，请通过 `baseline-manifest` 提供一个位于已配置 R2 公开源站上的 HTTPS URL，指向包含其实际已发布软件包及成功原生冒烟测试结果的当前 schema-2 清单。schema-1 候选清单会被直接拒绝；不存在旧版准入通道。清单重定向必须保持在同一源站内。基线标签必须是已发布的稳定版，包身份标识必须一致，且版本号必须递增。稳定版 Windows 软件包采用 electron-builder 的 `storePackageVersionAt` 策略，基于已准入声明标签对象的不可变打标时间戳（`year.hourOfYear.secondOfHour.0`）生成版本，独立于 SemVer 负载标签。缺失基线产物属于阻塞项，绝不意味着可以伪造清单或跳过验收。请参阅[捆绑更新契约](https://github.com/NousResearch/hermes-agent/blob/main/tests/install/BUNDLED_UPDATES.md)。

## 显式排除项与策略

- 发布运行中必须执行桌面端核心 E2E（`e2e-desktop-core.yml`）和桌面端更新 E2E（`e2e-desktop-update.yml`）。
- 安装/更新 E2E 以及原生签名包验收**不会**延后执行。仅当发布声明中不包含 `install-e2e`、`smoke` 或 `upgrade` 通道时才会将其移除，且门禁随后会强制要求将其标记为跳过。
- 仅针对 PR 的提交历史、标签及差异审查检查不适用于稳定版标签。无论变更路径为何，所有适用的源码 CI 作业仍会运行。
- OSV 漏洞扫描结果仍沿用现有的建议性策略。必需扫描器的执行失败将直接判定为失败，而非建议性提示。
- Linux 桌面端 AppImage（canary 构建以及通过 `--with linux` 可选启用的稳定版构建）在移出 `DIAGNOSTIC_LANES` 之前，仍属于诊断性、非门禁检查项。原生 Linux 包管理器构建包、Docker、Nix 以及安装/更新检查仍为必选项。
- 日常维护、自动修复、评论以及技能索引/部署工作流不属于发布验收套件。

## 实现归属

Actions 负责作业编排顺序、运行器选择、权限控制及运行环境管理。位于 `scripts/releases/` 和 `scripts/bundles/` 下的 Python 代码负责共享的发布准入、清单生成、产物哈希校验、发布执行以及通道晋升。Electron-builder 的配置/钩子以及原生 Windows/macOS 适配器仍保留在 JavaScript 或 PowerShell 中。这些适配器直接消费发布事实数据，而不重新实现发布门禁逻辑。门禁作业仅使用 Python 标准库；它们无需安装应用程序或 JS 工作区即可输出判定结果。

`scripts.bundles.release_artifacts` 负责 App Installer XML 及分发源的发布。其序列化器接收显式的包身份标识、发布者、版本号、订阅 URI 和产物 URI。稳定版晋升直接采用已验收的候选元数据；canary 发布则会先对照适配器预期的身份标识校验原生安装包清单，然后再上传安装包及描述文件。原生 SDK 的打包与签名保留在 `stage-msixbundle.mjs` 中。商店构建与提交构建会在交接至分发源之前停止；`stable-store` 会直接提交已验证的候选包而不再重新构建。原生验收使用同一个 Python 序列化器，包括其启动时 12 小时检查策略。

签名和发布凭证保留在各自受保护的作业环境中。源码 CI 调用不会继承部署密钥。在运行此流水线之前，请先配置好现有的 release-signing 和 container-publish 环境。