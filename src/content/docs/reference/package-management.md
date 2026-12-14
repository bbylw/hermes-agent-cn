---
title: "包管理"
description: "PM 工具版本锁定、Python 环境、可选依赖与安装归属权"
---

# 包管理

`hermes pm` 用于管理 Hermes 工具二进制文件和 Python 依赖环境。它并非应用程序更新器。要更新 Hermes 本体，请使用该安装方式对应的[更新方法](../getting-started/updating.md)。

## 版本锁定、已安装状态与运行时选择

每个文件各自承担不同的职责：

| 文件                                 | 作用                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------- |
| `pm/lock.json`                       | 精确的托管工具版本、特定于目标平台的 URL 以及 SHA-256 哈希值。         |
| `pm/pyproject.toml` 和 `pm/uv.lock`  | 依赖管理器独立的 Python 需求与锁定的解析结果。                         |
| `pyproject.toml` 和 `uv.lock`        | Python 需求、extras、平台标记以及已提交的 Python 解析结果。            |
| 工具存储 `facts.json`                | 已安装的工具条目、其身份标识、环境导出信息以及实化文件摘要。           |
| 单次安装 `facts.json`                | 选定的 Python 环境、其输入戳记以及已启用的 extras。                    |
| 载荷 `manifest.json`                 | 相对载荷布局以及打包构建器生成的完整启动契约。                         |
| `install-stamp.json`                 | 构建溯源信息以及声明的分发/更新归属方。                                |

锁文件条目并不证明某个包已安装。`hermes pm doctor` 会将已安装状态与锁文件进行比对，并检查实际落盘的文件字节。启动时则采用开销更低的检查方式，不会在每次启动时都向上游查询版本。对于自管理的源码安装，预导入启动器会将 PM 记录的成功依赖戳记与当前输入进行比较。如果完成状态缺失或已过期，则会触发同步，随后同一命令会在加载应用依赖之前通过受管的 Python 重新启动。同步失败会保留先前的选择并在下次启动时重试；不需要待更新标记。开发者检出目录和打包安装仍保留其现有的归属方。

旧版更新器在替换源码树后仍可能执行旧的 Python 代码。兼容性入口点会启动一个全新的子进程，等待其完成，并返回其退出状态。子进程引导阶段会先请求 PM 准备所需工具并选定 Python 代际，然后再导入应用程序。后续完成流程会在该解释器中携带更新上下文和回执运行。父进程不会清理 `sys.modules`、导入新的应用模块依赖图，或恢复 pip 回退路径。

当前的源码更新会将选定的检出目录移交给全新的完成流程归属方。其引导 Python 会先禁用 site-package 初始化，再请求 PM 同步已记录的 extras 和已启用的插件。随后，选定的 Python 将负责前端构建、Agent/配置维护、Gateway 重启以及运行时验证。Git 更新、已是最新状态时的重试以及 ZIP 回退均采用此同一路径。原命令在等待期间持有更新锁；如果完成结果缺失或失败，则绝不会报告成功。关联的 PM 失败信息会保留在更新回执中，中断的重启过程也会保留其集群重启义务。依赖或构建失败绝不会通过 pip 或重新下载源码进行重试。若依赖文件损坏，请使用 `hermes pm repair`。请参阅开发者文档中的[源码更新完成归属说明](../developer-guide/source-update-completion.md)。

## 源码安装与打包构建

源码安装程序会配置所需工具及 Python，并选择 `all` Python extra。指定名称的可选工具会在请求时安装。

对于标准源码安装，Desktop 会检查并运行已发布的安装启动器。PM 负责其解释器和依赖选择。Desktop 不会用猜测的 `venv` 路径去替换该命令。开发者自定义覆盖配置会保留其选定的解释器。

原生桌面构建包在打包前会暂存受支持的工具集以及所有与目标平台兼容的 Python extras。`--extra all` 与 `--all-extras` 并非同义。平台标记仍会排除无法在目标平台上运行的依赖。

完整的桌面端构建器将 PM 与 Node/原生打包提供程序组合在一起。在发布标签对应的干净检出目录中，运行 `python scripts/bundles/desktop.py --tag vX.Y.Z` 即可准备依赖并构建安装程序。添加 `--prepare-only` 可在准备阶段结束后停止；随后可通过 `python scripts/bundles/desktop.py --prepared .build/desktop-job/prepared.json` 使用其任务本地产物。`--work` 和 `--cache` 用于指定独立的构建专用根目录。工作目录由准备阶段创建，而非由调用方创建。可以通过 `--commit` 用完整的提交 SHA 替代标签；检出目录必须与之匹配。

准备阶段使用隔离的 PM 状态、锁定版本的工具、全新且绑定路径的 Python 环境、完整的 JS 工作区并集、原生绑定以及打包实用工具。可复用的依赖缓存并非现成的安装实例，也不是可移植的虚拟环境。准备产物与源码、目标平台和路径绑定；若输入缺失或发生变更，后续使用阶段将直接失败，而不会触发下载。移动目录或修改输入后请重新执行准备步骤。签名和公证仍可使用网络。有关原生编译器要求和发布验证限制，请参阅[桌面端构建指南](https://github.com/NousResearch/hermes-agent/blob/main/apps/desktop/BUILDING.md)。

打包应用程序的基础载荷是不可变的。Hermes 直接从该载荷运行后端，而非在首次启动时复制一份源码检出。打包构建器会校验其文件并将启动路径写入桌面端构建戳记。Electron 直接使用这些路径，不会探测或修复载荷内容。额外的锁定版本工具可以使用可写工具存储。新增的 Python 依赖会使用位于已签名安装包外部的完整可写环境。其首个代际会保留随包附带的 extras 以及新需求，后续代际则以已记录的 extra 选择作为基线。

Termux 使用独立的 bionic 构建和封装的 APT 包。Docker 将运行时固化到镜像中，并禁用按需依赖安装。Nix 通过派生（derivation）提供运行时。关于各自的使用限制，请参阅 [Termux](../getting-started/termux.md)、[Docker](../user-guide/docker.md) 和 [Nix](../getting-started/nix-setup.md) 指南。

## 可写状态

在 POSIX 系统上平台默认数据根目录为 `~/.hermes`，在 Windows 上为 `%LOCALAPPDATA%\hermes`。`HERMES_HOME` 和 Agent 配置可以更改进程使用的数据根目录。

| 状态                      | 默认位置                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| 共享可写工具条目          | 解析后的默认 Hermes 根目录下的 `tools/`。                                                    |
| 可断点续传的下载          | 该根目录下的 `cache/partials/`，而非已签名载荷内部。                                         |
| 单次安装的选择记录与日志  | 依赖状态根目录下的 `installs/INSTALL_KEY/`。                                                 |
| Python 代际目录           | `installs/INSTALL_KEY/environments/`。                                                       |
| PM 运行时代际目录         | `installs/INSTALL_KEY/pm-runtime/generations/`。                                             |
| 代际租约                  | `installs/INSTALL_KEY/leases/environments/GENERATION/` 和 `leases/pm-runtime/GENERATION/`。 |
| 安装与运行时准备锁        | `installs/INSTALL_KEY/locks/`。                                                              |
| 同步与更新回执            | 当前活动主目录下的 `logs/update_receipts/`。                                                 |

安装键由规范化的源码路径或载荷仓库路径派生而来。因此，不同的检出目录拥有各自独立的 Python 选择。共享同一安装实例的 Agent 可以向同一环境贡献依赖，而它们的配置和凭据仍保持 Agent 作用域隔离。

请勿手动编辑 facts 文件或代际路径。启动器会在导入第三方模块之前解析所选环境。进程在重启前会一直保留现有的导入状态。垃圾回收会保留当前选定的代际以及仍有活跃读取方的租约托管代际。

启动过程会将租约和锁文件写入代际目录的同级位置，而绝不会写入代际目录内部。因此，沙箱（如 Landlock、无根容器挂载、systemd `ReadOnlyPaths=`）可以将 `environments/` 和 `pm-runtime/generations/` 保持为只读，仅对 `installs/INSTALL_KEY/leases/` 和 `installs/INSTALL_KEY/locks/` 授予写入权限。这两个路径在各次构建之间不会变化，因此策略在更新后无需添加新的例外规则。在可写安装上首次启动后，这两个目录便会存在。在较早版本上启动的进程在退出前仍会继续在各自代际目录内持有租约（`.leases/`），并锁定 `installs/INSTALL_KEY/.install.lock` 和 `pm-runtime/.prepare.lock`。垃圾回收会尊重这两处位置中的任意租约，安装程序在能够打开旧锁文件时也会同时对其加锁。

每个分片 URL 对应一个共享下载锁。失败或暂停的传输无法发布不完整的目标文件，垃圾回收也不会删除正在进行中的传输文件。仅当记录的长度、校验器和可选哈希值仍然匹配时，断点续传才会复用已下载区间。如果没有强 ETag 或固定哈希，中断的传输会从头重新开始，以避免混用不同版本。较小的 `.locks/` 文件会在完成后保留，以便等待中的进程使用同一个锁。
## 可选 Python 依赖与插件

内置功能通过 `pm.ensure_import` 请求项目的可选特性组（extra）。目录形式插件在 `pyproject.toml` 中声明 Python 依赖需求；如果没有手写的项目文件，PM 会合并 `plugin.yaml` 或 `plugin.yml` 中原有的 `pip_dependencies` 和 `python_dependencies` 列表。旧版由 PM 生成的项目文件不会覆盖这些列表。授权确认、依赖成员检查以及时效性检查都使用同一个声明读取器。

PM 会将核心依赖、已启用的可选特性组以及已启用插件的依赖需求一并准备。它会以现有的锁文件（lock）作为解析种子。兼容的传递依赖版本可以变动，但显式声明的约束条件和精确版本锁定（pin）仍然具有约束力。核心锁文件的优先级仍然高于该种子：当核心的 `uv.lock` 将某个包升级到同时高于先前环境的锁定版本以及构建该环境时所依据的核心锁版本时（例如某个传递依赖的安全更新版本），该包会切换到当前安装所用解释器分支对应的核心版本（`uv lock -P name==version`），而无法接受该版本的插件在更新时会被禁用，就像其他无法继续构建的插件一样。对于核心未调整的锁定版本、核心锁未锁定的包，以及插件之间存在冲突的包，则会保留现有环境中的版本。
每个候选方案都会获得一个全新的工作区，其中包含显式依赖源、锁种子以及准备好的环境输入。插件快照会保留插件的运行时依赖以及本次安装所选中的可选特性组（或插件自身的依赖需求名称）；其 `dependency-groups`、旧版 uv 开发依赖以及未选中的可选特性组（`dev`、`test`）会被排除在外，作用域限定于这些部分的 `tool.uv.sources` 条目也会一并排除——因为 PM 从不安装它们，但 uv 仍会对照核心的锁定版本去解析它们。原始插件元数据和核心开发依赖锁定保持不变；真正的运行时冲突仍会被拒绝准入。没有构建后端的插件会在其快照中获得一个唯一的 `hermes-plugin-…` 名称，其对自身可选特性组的引用（`myplugin[runtime]`）也会随之重命名。Hermes 本身始终来自当前代码检出目录：无论版本说明符如何规定，插件中指定 `hermes-agent` 的依赖需求（`pyproject.toml` 或 `plugin.yaml` 中的运行时依赖，或本次安装所选中的可选特性组，例如 `hermes-agent[web]>=0.20`）都会由当前检出的 Hermes 满足。因此，PM 会自行使用标准 PEP 440 比较规则和该依赖的环境标记，将该版本说明符与正在运行的 Hermes 版本（即 `requires_hermes` 读取的版本）进行比对；未选中可选特性组中的依赖，或者其环境标记在当前机器上求值为 false 的依赖不会被检查，而当版本未知（`unknown`）时也不会执行检查。排除了当前运行版本的插件，其处理方式与 `requires_hermes` 排除当前版本时一致：启用或安装它会被拒绝；若此前已启用，则会将其移出环境并在加载时跳过，同时保持其配置原封不动，直到 Hermes 升级到它可接受的版本为止。这两项检查的比较方式有所不同：`requires_hermes` 仅比较 `major.minor.patch`（会丢弃预发布和后发布后缀，且无法解析的子句会直接放行），而 `hermes-agent` 依赖需求则按照常规 Python 依赖需求的规则进行比较（`>=0.27.0.post1` 会排除 0.27.0）。任意一项不通过都会将插件挡在门外。
生成的工作区和扩展锁文件位于随附发布的源码之外。该工作区仅针对目标安装解释器所在的平台和架构进行解析，因此某个在其他平台上没有 wheel 包的插件依赖（例如 Android 上的 onnxruntime 或 torch）不会阻塞解析；而随附发布的锁文件则保持其全平台覆盖。修复操作会直接复制已记录的工作区和锁文件（包括插件构建输入），而不是针对当前已修改的清单文件重新解析。

插件启用和暂存的代码更新会作为数据提交到隔离的 PM 工作进程中。在安装锁的保护下，该工作进程会发现拟议的依赖并集，验证候选环境，并将配置或插件文件及元数据连同所选环境一并发布。如果在准备过程中输入发生了变化，它会拒绝本次操作。持久化日志支持在应用执行导入之前进行恢复，包括那些不需要新建环境的纯代码更新。
将插件安装到每个智能体中的默认插件流程，会把所有请求逐一发送到同一个 PM 工作进程；每个请求仍携带各自智能体的环境，并独立完成验证与发布。

包括插件包（pack）启用在内的插件选择变更都使用同一套准入事务。PM 会在应用每项变更前，在共享锁下读取最新的选择状态。失败的候选环境不会替换当前选中的环境，也不会静默禁用其他插件。如果准备阶段成功，正在运行的 Hermes 进程仍可能需要重启才能激活新环境。

常规的 Hermes 应用更新会保留用户插件目录。显式插件更新则会修改所选插件的文件。没有声明 Python 依赖的封装器（wrapper）不会加入共享环境，其外部边车（sidecar）仍保持独立管理。请参阅[插件指南](../developer-guide/plugins/index.md)。

首个取代前 PM 时代 `venv/` 或 `.venv` 的 PM 代次环境，还会继承该虚拟环境中原有的可选特性组（如 Matrix、FAL 等），从而保证原先可用的功能继续正常工作。这些特性组属于“自动继承”而非“显式请求”：如果其中某个特性组无法继续构建（例如 Matrix 的原生包 `python-olm` 缺少编译器或 CMake），更新流程会安装其余所有依赖，打印被跳过的特性组名称，并将其记录在安装目录的依赖状态旁，以便后续扫描旧虚拟环境时不会再次继承它。在构建问题修复后，可以通过 `hermes pm install --extra NAME` 将其重新加回。仅因临时性原因（例如下载失败或缺少工具）而失败的继承特性组绝不会被丢弃：更新会在发布任何内容之前失败中止，因此下一次更新会重新扫描旧虚拟环境并重试该特性组。如果是用户自行显式请求的特性组，在无法构建时仍会导致安装失败。
只有包含 Hermes 且并非由 PM 构建的虚拟环境，才会被视为旧版安装。PM 构建的每一个环境（包括通过 `pm.build_env --python` 构建的任意解释器环境）都会在其 `pyvenv.cfg` 中带有 `hermes-pm-built = true`；而在该键引入之前构建的环境运行的则是 PM 自身的 Python（其 `pyvenv.cfg` 中的 `home` 位于 PM 的工具存储目录内）。这两类环境以及空的 `uv venv` 都绝不会被继承。除此之外，代码树内其他任何已安装 Hermes 的 `venv/` 或 `.venv/`（包括开发者手动用 `uv` 构建的虚拟环境）都会被读取。

### 延迟安装策略

`security.allow_lazy_installs` 用于控制按需安装。当此设置为 false 时，已安装的依赖仍然可以正常使用。

```bash
hermes config set security.allow_lazy_installs false
```

显式安装命令与按需安装是相互独立的。不过，当禁用延迟安装时，bundle 的冻结功能列表仍会限制可请求的 Python 可选特性组名称。显式插件准入是一项单独的操作，而非按需功能请求。请勿将此设置视为沙盒，也不要将其理解为对手动安装包的全面禁止。
此外，Docker 会在镜像中额外设置内部的延迟安装禁用标志。

PM 是依赖管理器，而非插件代码的沙盒。安装插件需要您信任该插件及其依赖项。

## 可选安全工具

PM 在 `pm/security_packages.py` 中管理版本锁定的 `bws` 和 `iron-proxy` 工具包。它们的版本、产物 URL 以及 SHA-256 哈希值均来自 `pm/lock.json`。下载与发布使用共享工具存储目录，而不是 `$HERMES_HOME/bin` 下的私有安装器。

对于 iron-proxy，PM 还会获取版本锁定的签名文件，并检查发行版校验和是否覆盖所锁定的归档包。包暂存阶段会调用该集成自带的签名检查器。GPG 校验取决于系统中是否有可用的 GPG 可执行程序，但锁定的溯源（provenance）文件仍必须可获取且与哈希值匹配。一旦签名校验明确拒绝，安装将立即中止。外部可执行文件不在 PM 的哈希与签名保障范围之内。

`bws` 和 iron-proxy 在检查 PM 选择状态之前，会优先使用 `PATH` 上的可执行文件。延迟安装遵循 PM 策略。显式安装命令会检查并修复受管条目，包括带有 `--force` 参数的请求。
## 开发者工作流 [#developer-workflow]

激活操作会要求 PM 为源码检出目录准备或同步工具链，随后使其在当前 shell 中可用。它不会更改编辑器所选的 Python 解释器，也不会将已安装的桌面应用重定向到此检出目录。

### 准备检出目录

请在已打包的 Hermes 应用之外使用普通终端，并先退出所有现有的 Python 虚拟环境。在 Windows 上，请使用原生 PowerShell 与 Git。在 ARM64 架构上，从检出目录执行任何依赖构建（无论是 setup、`activate.ps1`、`install.ps1`、`hermes update` 还是修复操作）之前，PM 都会准备 Visual Studio C++ 工具、Clang、原生 Rust 以及静态 OpenSSL 开发库。它会复用现有安装并安装缺失的前置依赖。缺失的 Visual Studio 组件需要管理员权限：交互式安装会通过 UAC 弹窗请求权限，而 CI、ssh 和定时任务则需要以管理员身份运行的 PowerShell。OpenSSL 使用 vcpkg 的 `arm64-windows-static-md` triplet。损坏的共享安装会报修复错误，而不会自动删除。编译器和 OpenSSL 环境变量仅作用于 PM 的依赖构建过程，绝不会影响你的 shell 环境。

其他平台仍需自行具备原生编译器工具和库，以编译没有兼容 wheel 包的依赖项。

对于锁定的 macOS Python，PM 会将 `AR` 默认设为 `/usr/bin/ar`：因为分发版解释器的 sysconfig 仍指向提供方构建时的临时 LLVM 目录。该规则同时适用于源码构建和打包构建。显式设置的 `AR` 和 `CC` 值仍然具有最高优先级；PM 不会更改调用方提供的解释器（例如 Nix Python）的工具链。当前锁定版本不需要为 `CC` 设置默认值。

锁定的 Linux Python 会将 `clang`/`clang++` 记录为 `CC`/`CXX`，并将同样的临时 `llvm-ar` 记录为 `AR`。当记录的编译器不在 `PATH` 中，但其对应的 GCC 等效工具存在时（例如标准 Debian、Ubuntu 和 WSL 上的 `gcc`/`g++`），PM 会将 `CC`/`CXX` 及对应的 `LDSHARED`/`LDCXXSHARED` 指向 GCC 工具链（同时保留 `-pthread` 等编译标志），并将 `AR` 默认设为宿主机的 `ar`。你自己设置的 `CC`、`CXX`、`LDSHARED`、`LDCXXSHARED` 或 `AR` 始终优先。如果完全没有编译器，源码构建会失败并提示安装编译器（`sudo apt install build-essential`）。

在准备依赖之前，先克隆仓库并切换至所需分支：

```bash
git clone https://github.com/NousResearch/hermes-agent.git
cd hermes-agent
```

若需隔离开发环境，请在运行第一个 PM 命令之前指定独立的数据主目录。之后重新回到该检出目录时，请保持相同的环境变量值。

Bash（在仓库根目录运行）：

```bash
export HERMES_HOME="$HOME/hermes-dev-data"
export HERMES_RUNTIME_DIR="$HERMES_HOME/tools"
source ./activate
```

PowerShell（在仓库根目录运行）：

```powershell
$env:HERMES_HOME = Join-Path $HOME 'hermes-dev-data'
$env:HERMES_RUNTIME_DIR = Join-Path $env:HERMES_HOME 'tools'
. .\activate.ps1
```

这些示例中的 `HERMES_RUNTIME_DIR` 是仅限当前进程生效的开发覆盖配置。它使引导程序和 PM 使用同一个可写存储目录。请勿将路径持久化写入已安装的 MSIX 或 macOS 应用包中。激活脚本会运行安装脚本的仅运行时（runtime-only）路径，用于配置工具并同步 `all` Python extra 依赖组。它不会选择 `dev` 组，也不会安装 JS 工作区。它会维护安装本地的命令并修复现有的自有 PATH 包装器，但不会创建新的 PATH 快捷方式或加载应用配置。它还会跳过安装流程中面向用户的配置工作：如 shell 配置、`.env` 文件以及内置技能。如果你需要完整的安装流程，请单独运行安装脚本。

在 Python 尚未就绪之前，shell 引导程序会先获取锁定的解释器。一旦 Python 可以运行，它便将依赖管理工作交由 PM 处理。PM 的私有引擎在解析应用依赖之前，会先准备一个精简且版本锁定的自身运行时。它的项目独立于应用工作区：应用依赖损坏绝不能导致依赖管理器无法启动。

uv 是 PM 的私有实现细节。应用代码、安装流程和构建调用方请求的都是 Python 操作，而非直接调用 uv 可执行文件或传递 uv 命令参数。请勿使用原生 pip 或 uv 命令直接修改 Hermes 环境。

PM 的运行时包含 `ruamel.yaml`、`packaging`、`tomli-w` 和 `truststore`，而不包含应用依赖树。CLI 命令以及由应用发起的安装和修复操作都在该运行时中执行。只读路径和已安装工具的查询保留在本地进程中执行。环境时效性检查使用已就绪的 PM worker 进程。PM 绝不会把自身的依赖注入到正在运行的 agent 的导入环境中。第一方 YAML 读写器使用 ruamel；第三方包在应用环境中仍可能需要 PyYAML。失败回执的生成仅依赖 Python 标准库。

PM 的 CLI 和 worker 在导入各自的 HTTPS 客户端之前会先激活 `truststore`。这样即使引导 Python 编译内置的 OpenSSL 路径未能定位到证书，也能直接使用操作系统的证书存储，无需额外的应用依赖或覆盖证书路径。在首次安装之后，PM 会在下一次调用时基于受管的 Python 重建其精简环境；后续调用则会直接复用该环境。

`pm.venv_is_current()` 会通过现有的 PM worker 进行检查，即使禁用了延迟安装也是如此。它绝不会为了探测状态而引导安装 PM。如果管理器运行时不可用，它会直接返回 false，而不会下载工具或依赖。请先显式运行 `hermes pm install` 来准备 PM。

原生安装包和 Docker 镜像都会通过共享的运行时构建器来暂存同一份 PM 锁文件。Termux 会向该构建器提供其经过验证的离线 wheelhouse。Nix 则将 PM 锁文件作为独立的 derivation 进行构建。打包后的 worker 仅使用其记录的 PM 依赖目录，绝不使用应用的库。

### 激活现有安装

在每个新的 shell 会话中，先恢复开发主目录的环境变量并进入检出目录，然后执行激活操作即可，无需额外记忆单独的 setup 命令：

| Shell      | 进入                     | 退出         |
| ---------- | ------------------------ | ------------ |
| Bash       | `source ./activate`      | `deactivate` |
| fish       | `source ./activate.fish` | `deactivate` |
| PowerShell | `. .\activate.ps1`       | `deactivate` |

PowerShell 中开头的点号和空格是必需的。直接执行 `.\activate.ps1` 而不使用点源加载（dot-sourcing），无法在当前会话作用域生效。`activate` 使用 Bash 语法，因此请使用 Bash 执行此方式，不要使用 `sh`，也不要假定 Zsh 启动脚本完全兼容 Bash 语义；fish 则有专门的 `activate.fish`，行为完全一致。

每次激活都会调用 PM 的安装/同步路径，并直接信任记录的工具摘要，而不会重新对每个条目计算哈希。PM 仍会安装缺失的工具并重建过期的依赖代次；显式的安装操作则会保留字节级校验。运行 `python -m pm.cli install` 或 `hermes update` 可重新校验实际落盘的字节。如果在设置过程中发生失败，会在修改已激活的 shell 环境之前返回错误（即使在已激活的环境中重新加载激活脚本也是如此）。

同步完成后，激活脚本会将已安装的 PM 工具前置添加到 `PATH`，并将 `PYTHONPATH` 设置为当前检出目录及其选定的依赖树。它还会为当前工作树定义一个 `hermes` shell 函数。该函数会运行当前检出目录的 CLI，并屏蔽系统已安装的同名命令（包括 MSIX 别名）。此函数仅当 shell 位于当前工作树内时才可运行，在工作树外部执行会被拒绝，从而避免相邻的工作树误继承该命令。命令行提示符会新增一个显示当前分支名称的前缀，并在离开工作树后自动移除该前缀。它不会修改操作系统全局 PATH，也不会启用常规的 venv 提示符。请在干净的 shell 中启动，不要嵌套在另一个虚拟环境内部。`deactivate` 会恢复激活脚本捕获的原环境变量值，并移除 `hermes` 函数和提示符前缀，但不会卸载软件包或停止你已启动的进程。

若想在不激活整个 shell 的情况下在该环境中运行单条命令或脚本，请在命令前加上 `scripts/run-in-hermes-env`。它仅对该命令应用相同的环境（如果当前没有可继承的环境或继承的环境已过期，会先执行同步），并保持你的 shell 原封不动。`scripts/run_tests.sh` 就是通过这种方式重新运行自身的，仓库中的 Python 脚本也通过其 shebang 将自身交由它执行。

```bash
scripts/run-in-hermes-env python scripts/release.py --help
```

在开始开发之前，请先验证解释器和源码路径：

```bash
python -c "import sys, pm; print(sys.executable); print(pm.__file__)"
python -c "import httpx; print(httpx.__file__)"
node --version
pnpm --version
hermes --version
```

`python` 必须解析为 PM 存储中的解释器。`pm.__file__` 必须指向当前检出目录内部。依赖包来自所选定的环境，该环境可以位于仓库之外。如果出现导入缺失，说明环境配置或选择存在问题，即便 `source ./activate` 本身返回了成功状态也是如此。

### 在当前源码树中开发

当 shell 位于当前工作树内时，`hermes` 即为该工作树的 CLI。在工作树外部，该函数会拒绝执行，因此它不会误运行其他检出目录的代码，也不会回退到系统已安装的命令：

```bash
hermes setup
hermes
hermes --tui
python -m pm.cli status
```

这些命令会使用所选定的开发主目录。对源码文件的修改会在下一次启动进程时生效。编辑代码后，请重启受影响的 CLI、Gateway 或后端进程。如果只是修改了 Python 源码，则无需重新安装所有依赖。

对于 JavaScript 工作区，请在仓库根目录运行一次 `pnpm install --frozen-lockfile`，然后再运行相应的工作区命令。例如：

```bash
pnpm --dir ui-tui run build
pnpm --dir apps/desktop run dev
```

`just` 将这些开发者命令收录为配方（`just js-install`、`just desktop`、`just tui`、`just check`、`just test <paths>`）；每个配方都会调用此处展示的对应命令。参见[开发者命令](../developer-guide/contributing.md#developer-commands)。

激活脚本会提供 `pm/lock.json` 所锁定的 pnpm 版本。任何会执行生命周期脚本的安装操作（包括直接执行或带过滤器的 `pnpm install`）都会拒绝使用其他版本的 pnpm：根 `preinstall` 脚本要求必须使用 `pm/lock.json` 指定的 pnpm 并拒绝 `npm install`，同时 pnpm 10 和 11 也会拒绝根目录的 `engines.pnpm` 版本范围（`^12`；pnpm 12 不会将 `engines.pnpm` 与自身版本进行比较）。在 `--ignore-scripts`、`--lockfile-only`（针对 install、add、remove 和 update）或 `pnpm fetch` 模式下，pnpm 12 不会运行根 `preinstall` 脚本，因此其他 pnpm 12 小版本可以通过这些命令。通过这种方式写入的锁文件会由 CI 兜底校验：每次修改 `pnpm-lock.yaml` 都会触发 JS 检查，在 CI 中使用锁定的 pnpm 版本配合 `--frozen-lockfile` 进行安装（当已安装依赖树命中缓存时则配合 `--lockfile-only`）。这能够验证锁文件符合清单及发布时间策略，而非限定是由哪个 pnpm 生成的。`preinstall` 脚本会读取 pnpm 上报的 User-Agent，因此除非其中明确包含锁定版本号，否则覆盖 `pnpm_config_user_agent` 的行为也会被拒绝。

在仓库根目录以及各 JS 工作区目录中，npm 会拒绝所有用于安装或解析依赖的命令（无论是否带有 `--ignore-scripts`、`--package-lock-only` 或 `--force` 的 `npm install`，以及 `npm ci`、`update`、`dedupe`、`uninstall`、`link`）：这些目录均包含配置了 `engine-strict=true` 的 `.npmrc`，且其 `package.json` 中声明了一个任何 npm 版本都无法满足的 `engines.npm`。`npm rebuild` 和 `npm pkg set` 不会被拒绝。显式传入 `--engine-strict=false` 可覆盖该限制。

`npx`、`npm exec` 和 `npm run` 仍可正常工作，因此 MCP 服务器和工具依然能够正常启动。但 `engine-strict` 会在整个检出目录中生效：既作用于上述目录，也通过根目录的 `.npmrc` 作用于所有自身没有 `package.json` 的目录（如 `agent/`、`tools/` 以及 Docker 镜像中的 `/opt/hermes`）。在这些目录中，如果某个包或其引入的任何非可选依赖声明了当前 Node 或 npm 无法满足的 `engines` 条件，`npx` 将直接拒绝安装该包，而在检出目录之外它只会发出警告。

文档网站是一个独立的 npm 项目：先执行 `npm ci --prefix website`，再执行 `npm run build:fast --prefix website`（对应 `just docs-install`、`just docs-build`）。PM 激活仅提供基础工具，不负责准备这些 `node_modules` 目录或构建产物。原生桌面端构建另有额外要求，请参阅[桌面端构建指南](https://github.com/NousResearch/hermes-agent/blob/main/apps/desktop/BUILDING.md)。

### 在不切换分支的情况下刷新依赖

在分支或锁文件发生变更后，重新加载激活脚本即可同步并选用新的依赖（Bash 下运行 `source ./activate`，PowerShell 下运行 `. .\activate.ps1`）。若要在不激活 shell 的情况下进行同步，请运行：

```bash
python -m pm.cli install
```

独立执行同步后，请重新激活环境并重启受影响的进程。可使用 `python -m pm.cli doctor` 进行工具诊断，使用 `python -m pm.cli status` 查看最新的同步回执。切勿仅为了刷新功能分支而运行 `hermes update`：它是应用更新命令，可能会更改当前的源码分支。

受管工具名称与 Python extra 依赖组名称属于不同的接口：

```bash
python -m pm.cli install chromium
python -c "from pm import sync_venv; sync_venv(['anthropic'], explicit=True)"
```

第一条命令用于安装工具。第二条命令则向当前安装已选的 Python 环境中添加已声明的运行时 extra 依赖组。extra 依赖组会通过 PM 同步不断累积。`dev` 和 `test` 依赖组仅属于独立的测试环境，不属于所选的应用虚拟环境。更改 extra 依赖组后，请先重新激活环境，再启动新的 Python 进程。
### 编辑 pyproject.toml 后进行同步

1. 编辑 `pyproject.toml`。按照 [依赖固定策略（Dependency Pinning Policy）](https://github.com/NousResearch/hermes-agent/blob/main/pm/AGENTS.md#dependency-pinning-policy) 的要求固定每一项依赖。使用 PEP 508 标记表达平台限制，或在 `[tool.hermes.extras-platforms]` 中对整个 extra 进行门控。
2. 重新生成锁文件：

   ```bash
   hermes pm lock
   ```

   该命令会使用与 CI 检查相同的设置（包括 3 天的 `exclude-newer` 发布时间检查），根据 `pyproject.toml` 重新解析 `uv.lock`。它不会更改任何环境。如果锁文件已是最新状态，它会给出提示且不写入任何内容。（`hermes pm lock --bump NAME VERSION` 是另一项操作：它会在 `pm/lock.json` 中固定受管工具的版本，而不会修改 `uv.lock`。）

3. 重新加载激活脚本（`source ./activate`，或在 PowerShell 中运行 `. .\activate.ps1`），将应用虚拟环境（venv）和测试解释器同步至新的锁文件。激活操作默认包含 `[all]`。如果你在 `[all]` 之外添加了可选的 extra，`hermes pm lock` 会输出同时将其安装到测试解释器中的命令，例如 `source ./activate --test-extras all,NAME`。
4. 将 `pyproject.toml` 和 `uv.lock` 一并提交。

对于 JS 依赖，请更新所属包的清单（manifest）和锁文件。请勿手动编辑 PM 事实文件或生成的工作区，也不要直接向已选定的 generation 中安装包。

### 测试与编辑器环境

`source ./activate`（或在 PowerShell 中运行 `. .\activate.ps1`）以及两个直接运行的 `setup-hermes` 脚本，都会基于已锁定的 `dev` 和 `test` 依赖组准备一个隔离的测试解释器。`scripts/run_tests.sh` 会使用该解释器，并在检出内容或其依赖输入发生变化时重新激活。应用虚拟环境（venv）、安装程序和打包产物均不会包含这两个依赖组。开发者默认环境包含 `[all]`；如需更改测试覆盖范围，可在 POSIX 激活时传入 `--test-extras=anthropic`，或在 PowerShell 中传入 `-TestExtras anthropic`；这些参数*仅在测试解释器中*选择运行时 extras。

在无法使用激活脚本的隔离环境中（例如 Nix 开发 shell），调用方可以在运行 pytest 时显式指定 `HERMES_PYTHON`，或构建一个独立的一次性环境：

```bash
python -m pm.build_env --source . --out .venv --group dev --group test
```

输出目录必须尚不存在。如需重新生成，请先停止其中的进程并仅刻意移除该一次性环境。随后运行 `scripts/run_tests.sh`（在 Windows 上通过 Bash 运行）。`test` 依赖组包含原生启动器（native launcher）测试，永远不会进入打包后的运行时。

进行编辑器调试时，请选择该独立解释器，将工作目录设置为当前代码检出目录，并以脚本方式启动 `hermes`。请确保其 `HERMES_HOME` 与生产环境隔离。终端激活操作不会配置已经在运行的编辑器。请勿将编辑器指向临时的 PM generation 或已签名应用程序的 Python 可执行文件。

### Python 操作接口

请使用公开的 `pm` 模块处理 Python 依赖相关操作：

| 操作 | 职责 |
| --- | --- |
| `pm.sync_venv(extras, explicit=True)` | 准备并选定完整的应用依赖并集（包含已启用的插件）。 |
| `pm.sync_venv(repair=True, explicit=True)` | 在新的应用 generation 中重放已记录的依赖集合。 |
| `pm.build_environment(source=..., out=..., explicit=True)` | 构建并验证由调用方持有的全新输出环境。不执行插件发现或应用环境选定。 |
| `pm.lock_project(source, explicit=True)` | 刷新显式指定项目的锁文件，但不选定环境。 |
| `pm.ensure_environment(name, requirements, explicit=True)` | 准备并选定一个隔离的依赖 generation，返回其 Python 路径。 |
| `pm.ensure_project_environment(name, project, extras=..., explicit=True)` | 准备并选定某项目已锁定依赖的隔离 generation，而不安装该项目本身。返回其 Python 路径。 |
| `pm.ensure_python_tool(name, requirements, executable, explicit=True)` | 准备一个隔离的工具并返回其可执行文件路径。 |
| `pm.environment_python(name)` / `pm.python_tool(name, executable)` | 读取已选定的路径，不安装任何内容。 |
| `pm.venv_is_current()` | 询问就绪的 PM worker 应用依赖是否为最新状态。如果管理器运行时不可用，则返回 false。 |

`pm.stage_manager_runtime(...)` 是引导阶段的例外情况。它会直接通过私有引擎暂存（stage）PM 自身已锁定的运行时，因为该运行时无法通过自身的 worker 来构建自己。它不会向调用方暴露 uv。

`pm.build_env` 是用于显式构建和锁文件操作的命令行接口。运行 `python -m pm.build_env --help` 可查看其支持的选项。默认情况下，项目构建会使用已提交的锁文件。`--resolve` 会在构建前先执行解析。`--python` 用于显式指定构建解释器。`--sealed` 会移除构建时的 `.pth` 引用。`--offline` 和 `--cache` 用于控制依赖获取方式。

对于应用环境构建，PM 必须已经能够在调用方的 Python 中启动。这些构建并非解释器引导过程，也不会修改正在运行的应用的导入路径或替换其已选定的环境。Nix 的声明式 uv2nix 构建仍由 Nix 管理：`nix develop` 依然使用 uv2nix 构建其依赖，随后将该虚拟环境（venv）重新关联到 `pm/lock.json` 固定的解释器上（uv2nix 无法针对压缩包分发的解释器进行构建）。shell 中的 uv、node、npm、ripgrep 和 ffmpeg 同样使用锁文件中指定的构建版本。
针对无关项目或智能体（agent）沙盒的包管理器命令不会管理 Hermes 本身。
## 命令

```bash
hermes pm --help
hermes pm doctor
hermes pm status
hermes pm install
hermes pm install chromium
```

| 命令 | 作用 |
| --- | --- |
| `pm install [names...]` | 安装指定名称的包。未指定名称时，将配置所需的工具和 Python，将这些工具加入 PATH，然后同步 `all` extra。无参安装还会安装默认的可选工具（`chromium`——即 Hermes 启动的浏览器，以及 `cua-driver`）；如果这些工具下载失败，只会打印警告，不会导致安装失败。显式指定你此前拒绝过的包名会撤销该选择。 |
| `pm install --without NAME` | 执行不包含默认可选包 `NAME`（`chromium` 或 `cua-driver`）的无参安装，并记录该选择。后续的无参安装和 `hermes update` 也会跳过它。安装器的 `--skip-browser` / `-SkipBrowser` 和 `--skip-computer-use` / `-SkipComputerUse`（`--without cua-driver`）均使用此选项。浏览器跳过选项会传入旧名称 `--without agent-browser`，所有 PM 版本均接受该名称，当前版本会将其解析为 `chromium`；以该旧名称记录的选择仍会跳过 `chromium`。 |
| `pm install --without EXTRA` | 移除 `[all]` 未包含的已记录 Python extra（例如 `matrix`——当从前 PM 时代的虚拟环境迁移时，如果该虚拟环境中装有其包，就会将它保留下来）。无参安装的同步过程会构建不包含该 extra 的 generation，并将此选择记录在安装的依赖状态旁：`hermes update`、前 PM 虚拟环境扫描、更新时对已配置平台 extras 的安装，以及首次使用时的延迟安装，都不会再将其重新装回。若其他已记录的 extra 也会拉取某些包（例如已记录的 `messaging` 包含 Slack、Telegram 和 Discord），这些包会一直保留，直到那个 extra 也被移除为止。使用 `pm install --extra EXTRA` 可重新启用。属于 `[all]` 内部的 extras（`web`、`mcp` 等）会被拒绝，因为每次同步都会选中它们。 |
| `pm install --tools-only` | 安装该工具闭包并将其加入 PATH，然后停止。不会运行虚拟环境同步。 |
| `pm env [names...]` | 以 JSON 格式输出已安装包由 PM 提供的环境变量值。它不会安装缺失的包，但冷启动 Hermes 时可能会先准备好其自身的 Python 运行时。 |
| `pm doctor` | 对照 lock 校验已安装工具的标识、文件和摘要，并检查 PM 的 uv 缓存中是否存在损坏的条目。`--repair` 会移除这些损坏条目以便重新拉取。 |
| `pm repair` | 在新的 generation 中重建已记录的 Python 依赖集，验证后再切换选用它。不会更新版本锁定（pins）、功能特性或插件配置。 |
| `pm environment NAME --extra EXTRA` / `--requirement REQ` | 使隔离的辅助环境 `HERMES_HOME/environments/NAME` 保持最新，并仅在 stdout 上打印其 Python 路径（进度信息输出到 stderr），供诸如 skills 之类的 shell 调用方使用：`PY="$(hermes pm environment documents --extra documents --extra documents-pdf)"`。`--extra` 会安装 `pyproject.toml` 中声明的 extras 的锁定依赖；`--requirement` 接受有界的临时依赖需求。该环境会记录自身的 lock，仅当依赖集或 Python 锁定版本发生变化时才会构建新的 generation。并发调用会在该环境的 lock 上串行化，且重建会落入新的 generation，因此已经在使用前一版本的调用方仍会保留其文件。这属于显式安装：即使关闭了延迟安装也会运行。切勿对输出结果运行 `pip install`。 |
| `pm status` | 以 JSON 格式输出最新的同步/更新回执，或报告不存在回执。 |
| `pm gc` | 清理未被引用的工具存储条目、符合条件的下载残余文件、未使用的租约管理 Python generations，以及已删除检出目录的 `installs/INSTALL_KEY/` 状态（即从仍存在的 `.worktrees/` 目录中移除的 worktree，或位于数据根目录下的克隆；位于其他位置的缺失检出目录——例如从共享数据根目录的容器中查看宿主机安装——则会予以保留，直到其状态连续 `worktrees.install_state_retention_days` 天（默认 14 天，0 表示永久保留）既无同步也无启动为止；安装锁或 generation 租约仍被持有的状态将始终保留）。启动时运行的 worktree 清理器也会回收这些孤立的状态目录。 |

`pm env` 会排除继承自进程的环境变量（包括凭据）。不过其输出仍可能暴露本地安装路径；分享前请先检查。
### 维护者命令

这些命令用于更改依赖输入或暂存构建产物，不能替代已安装应用程序自身的更新机制。

| 命令                                  | 作用                                                                                                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pm lock`                            | 根据 `pyproject.toml` 重新生成 `uv.lock` 锁定文件。不会更改任何环境；当锁定文件已是最新状态时不写入任何内容。                                                                                            |
| `pm lock --bump NAME VERSION`        | 解析支持的目标平台产物并计算哈希值，将工具固定版本写入 `pm/lock.json`，并重新生成 `scripts/install.sh` 和 `scripts/install.ps1` 中的引导固定版本。                                                        |
| `pm update [names...]`               | 查询上游版本，更新工具固定版本，重新生成安装程序的引导固定版本，并安装发生变更的工具。                                                                                                                 |
| `pm update --check`                  | 仅查询而不写入。退出码 1 可能表示存在可用更新；请检查输出以区分是否为错误。                                                                                                                            |
| `pm update --target TARGET`          | 为指定的目标平台解析版本。                                                                                                                                                                           |
| `pm update --skip-target TARGET`     | 保持 TARGET 的固定版本不变（可重复指定），例如在 termux 软件池滞后于上游时跳过 `linux-arm64-bionic`。后续运行仍会将该包报告为已是最新。`pm lock --bump NAME VERSION` 会将所有目标重新固定到某一版本，而 `pm update --termux` 会重新固定已下线的 `linux-arm64-bionic` 条目。 |
| `pm update --uv` / `--pnpm`          | 同时刷新 Python 依赖解析（`uv.lock`）或 JavaScript 依赖解析（`pnpm-lock.yaml`）。                                                                                                                      |
| `pm update --termux [--check]`       | 重新固定滚动软件池中已下线的 termux 软件池归档（包括运行时库固定表和 bionic 锁定条目）。`--check` 仅报告而不写入，并在存在已下线固定版本时以退出码 1 退出。                                               |
| `pm install --target TARGET NAME...` | 暂存显式指定的跨目标平台软件包，而不将其记录为主机的已安装运行时。win32 的 `git` 目标固定了一个自解压 PortableGit 归档文件：暂存该目标时会运行厂商提取器，因此需要 Windows 主机环境。                        |
| `pm bundle --out DIR [--ref REF]`    | 暂存源码快照、原生工具、环境信息（facts）以及 Python 依赖。该命令不会生成带签名的桌面端安装程序。                                                                                                       |

Nix flake 使用单个固定输出哈希 `nix/pnpm-deps-hash` 来固定 `pnpm-lock.yaml` 所解析到的 pnpm store。`pm update --pnpm` 不会刷新该哈希值：每次更改 `pnpm-lock.yaml` 后，请运行 `nix run .#update-pnpm-lockfile`（参见 [Nix 配置](../getting-started/nix-setup.md#updating-the-pnpm-lockfile)），或复制 `nix` 工作流中 `pnpm-deps-hash` 任务报告的哈希值。

完整的桌面端构建器还会构建 JavaScript 界面、生成启动器并调用原生打包流程。维护者可参阅[构建桌面安装程序](https://github.com/NousResearch/hermes-agent/blob/main/apps/desktop/BUILDING.md)。

## 网络重试

在工具下载、产物哈希计算和版本查询期间，PM 会对瞬态 HTTP 故障进行重试。探测请求和不可断点续传的传输最多尝试四次，退避等待时间分别为 1 秒、2 秒和 4 秒。`Retry-After` 响应头可将这些等待时间延长至最多 30 秒。支持断点续传的传输在保存新进度时会重置其重试额度；若连续四次失败且无新进度，则停止重试。当存在可用的固定镜像时，超过 30 秒的等待会切换至该镜像。最后一个源最多遵循五分钟的 `Retry-After` 等待时间，超过该时限则停止。每次重试都会记录其原因、延迟时间以及无新进度的连续失败次数。

可重试的 HTTP 状态码包括 408、429、500、502、503 和 504。连接重置、超时、临时 DNS 故障以及响应体中断同样会触发重试。分段下载每五秒以及在每次尝试后记录一次检查点。定期检查点保存失败时会记录警告并在稍后重试；最终检查点则必须成功保存。不支持范围请求的服务器需要重新建立传输流。暂停操作会中断退避等待并保留已下载的部分内容。

PM 不会重试哈希校验错误、证书错误、本地文件系统错误或其他永久性故障。如果探测成功但随后的分段 GET 请求返回 403 或 404，则会保留 CDN 回退机制：对缺失的分段进行一次串行尝试。解压、校验和发布步骤不会重复执行。Python 和 JavaScript 软件包请求仍受 uv 和 pnpm 各自重试策略的控制。

## 发布时间阈值与软件包镜像

Hermes 自身所依赖的每一个 Python 软件包在被 Hermes 锁定时都必须已发布至少三天（通过 uv 的 `exclude-newer` 实现，并由 CI 的锁定检查强制执行），从而防止刚刚发布、可能已被篡改的版本进入 `uv.lock`。用户直接依据该锁定文件进行安装，且安装或启用插件时不会重新检查发布日期，因此不提供上传时间的软件包镜像也能正常工作。唯一的例外是 CA 信任库（`certifi`）：用于吊销受损 CA 信任的版本会在发布当天即被锁定，因为延迟等待会让恶意根证书继续保持受信任状态。您可以通过 `pip.conf` 中的 `index-url`（Hermes 会将其传递给 uv）或通过 `UV_INDEX_URL` 设置镜像源。

外部环境中的 `UV_*` 设置无法重定向 Hermes 安装的目标项目、解释器或缓存目录。常规构建会保留 uv 的索引设置（包括 `UV_EXTRA_INDEX_URL` 和命名索引凭证）以及以下传输设置：`UV_NATIVE_TLS`、`UV_INSECURE_HOST`、`UV_HTTP_TIMEOUT`、`UV_HTTP_RETRIES` 和 `UV_CONCURRENT_DOWNLOADS`。固定运行时构建仅保留传输设置。在网速较慢、`hermes update` 同时下载多个大型 wheel 包发生超时的情况下，请先设置 `UV_CONCURRENT_DOWNLOADS=1`，然后再提高 `UV_HTTP_TIMEOUT`。从旧版本 Hermes 发起的更新在移交过程中可能会丢弃这两个设置；如果该更新超时，请再次运行 `hermes update`。

`hermes pm lock` 是唯一执行此时间检查的步骤。若对着不提供上传时间的镜像源运行该命令，它会以 `has no publish time` 报错并停止；执行该步骤时请使用 `https://pypi.org/simple`。

JavaScript 工作区依赖通过 `pnpm-workspace.yaml` 中的 `minimumReleaseAge` 遵循相同规则（单位为分钟：`20160` 即为 14 天）。当某个版本范围仅匹配到发布时间短于该阈值的版本时，`hermes pm update --pnpm` 会停止并打印可放行的条目，例如 `- pele@1.13.0  # <why it cannot wait>`（它通过在清单和锁定文件的临时副本上重复执行更新来列出这些条目）。如需豁免某个版本，请将其以精确的 `name@version` 形式添加到 `minimumReleaseAgeExclude` 中（切勿使用纯包名或通配符，否则会豁免未来的所有版本），并在同一行末尾以行内注释说明原因，然后重新运行更新。一旦锁定文件中不再包含该版本，更新流程会在同一变更中移除对应的豁免条目。pnpm 自带的 `minimumReleaseAgeExcludePrune` 保持关闭，因为它会在每次安装（包括用户的构建）时重写 `pnpm-workspace.yaml`。CI 会在安装 `pnpm-lock.yaml` 时强制执行该策略；源码安装、捆绑包安装和 Docker 安装则直接信任已提交的锁定文件。

PM 自身托管在 npm 上的工具（pnpm 和 npm）在 `pm/lock.json` 中固定为 `registry.npmjs.org` 的 URL，但 PM 会从您配置的 npm registry 下载它们，查找优先级依次为：`npm_config_registry`、`npm_config_userconfig` 所指定 npmrc 文件中的 `registry=`、存在时的 `$HERMES_HOME/npmrc`，以及 `~/.npmrc`。该 registry 可以是明文 `http://` 地址（例如局域网内的 Verdaccio 或 Nexus）。PM 在使用下载的文件前必须校验其字节内容与锁定文件中的 SHA256 一致；超过 256 MiB 的明文 HTTP 下载会被放弃；且明文 HTTP 重定向必须停留在同一 registry 主机上。当该 registry 不可达、缺少对应文件、传输体积超限或重定向至其他主机时，PM 会回退至其自身固定的 HTTPS 归档文件。其他所有下载均严格保持仅限 HTTPS。如需同时拒绝明文 HTTP 的 registry，请在 `config.yaml` 中设置 `security.require_https_downloads: true`（`hermes config set security.require_https_downloads true`）：此后 PM 会以 `refusing non-https url` 终止下载而不使用该源，因此请将 `registry=` 指向 `https://` 镜像地址。

## 诊断与排查

- **Python 依赖构建缓慢：** PM 的流式 uv 命令启用了详细输出。捆绑与构建日志会在构建运行期间实时显示软件包活动以及构建后端的标准输出/标准错误，而不仅是在失败后才输出。
- **工具缺失或版本过旧：** 查看 `hermes pm doctor` 的输出，然后在可写的安装环境中执行显式的 PM 安装。
- **新环境需要重启：** 重启受影响的 Hermes 进程。切勿向正在运行的导入路径中添加第二个 site-packages 目录树。
- **依赖冲突：** 查看 `hermes pm status`。修正插件的依赖要求后再重试准入检查。
- **Python 依赖损坏：** 运行 `hermes pm repair`，然后重启 Hermes。修复流程会在不解析插件配置的情况下重放所选代次（generation）已保存的工作区和锁定文件。若记录不可读或已保存的锁定文件缺失，修复将直接失败，而不会回退选择精简依赖集。在尚未生成任何代次之前，修复会使用随附或已提交的锁定文件以及已记录的功能集。
- **缓存软件包损坏**（`The wheel is invalid`、`RECORD file is invalid`）：安装过程中机器意外停机可能会留下文件内容为空或填充了 NUL 字节的 uv 缓存条目。安装程序会自动从 PM 的 uv 缓存中移除损坏的软件包并重试；`hermes pm doctor` 会报告此类条目，而 `hermes pm doctor --repair` 可将其移除。如果重新下载后同一软件包仍然无效，则说明软件包源正在提供损坏的 wheel 包。
- **依赖安装中断：** 启动过程会在激活依赖之前请求执行相同的 PM 修复。自动修复的尝试次数有上限；可通过 `pm repair` 显式重试。修复失败时会保留先前的选择状态及其重试标记。
- **Python 可执行文件或应用程序源码损坏：** 请通过软件包维护方进行修复或重装。缺少这些文件时 PM 无法运行。依赖修复绝不会修改已签名的负载文件。
- **未知软件包或 extra：** 请使用声明的名称。`pm install` 接受软件包名称，而不接受 Python extra 名称或 pip 依赖规范。