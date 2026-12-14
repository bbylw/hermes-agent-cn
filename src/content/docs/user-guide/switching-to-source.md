---
title: "切换到源码安装"
description: "在不覆盖打包文件或丢失用户数据的情况下运行独立的源码检出版本"
---

# 切换到源码安装

源码检出版本（source checkout）与打包应用是相互独立的安装。打包应用会继续使用其自带的内容，不会接管附近的源码检出目录。如果你想通过 GUI 运行修改后的代码，请使用从源码构建的桌面端。

用户数据通常位于应用程序之外：

| 主机环境 | 默认数据位置 |
| ------------------------- | ------------------------------------ |
| Linux、macOS、WSL、Termux | `~/.hermes/` |
| 原生 Windows | `%LOCALAPPDATA%\hermes\` |
| 官方 Docker 容器 | `/opt/data/`，映射到宿主机存储 |

可以通过 `HERMES_HOME` 和所选 Agent 来覆盖这些默认位置。切换安装方式之前，请先记录实际的源数据目录和目标数据目录。

## 1. 备份并停止旧运行时

在现有安装中运行：

```bash
hermes backup
hermes gateway status
```

请将备份保存在你计划删除的任何目录之外。备份中可能包含凭据，请注意妥善保管。

交接切换前，请退出桌面应用并停止你名下的 Gateway 及相关服务。退出桌面应用与执行 `hermes gateway stop` 是不同的操作：退出应用并不一定会停止独立托管的消息 Gateway。

每个 Agent 的 Gateway 锁可以防止重复启动多个 Gateway。会话锁与 SQLite 并发属于不同层面的机制；启动第二个进程本身并不会切换 SQLite 的日志模式（journal mode）。在交接切换期间，请避免让不同版本的代码在任一版本执行数据迁移时同时写入同一个主目录。

## 2. 克隆独立的源码仓库

```bash
git clone https://github.com/NousResearch/hermes-agent.git
cd hermes-agent
```

进行开发时，请克隆你自己的 fork 仓库，并将官方主仓库添加为 `upstream`。在准备依赖项之前，请先选择目标分支或提交。切勿将代码克隆到已签名的应用包内，也不要覆盖打包好的运行时。

## 3. 准备源码运行时

请阅读 [开发者工作流](../reference/package-management.md#developer-workflow)，了解原生构建前置条件和当前的引导（bootstrap）限制。在准备环境之前，请先选择目标 `HERMES_HOME`，然后再激活环境。激活过程本身就会执行引导：

```bash
source ./activate
hermes --version
```

原生 Windows 请使用 PowerShell：

```powershell
. .\activate.ps1
hermes --version
```

引导脚本会从 `pm/lock.json` 读取工具版本锁定信息，并将安装过程委托给 PM。当前第一方代码运行在 Python 3.14 上。包元数据中较宽泛的 `>=3.11,<3.15` 范围仅用于在 PM 将旧安装切换到 3.14 之前让旧版本能够运行更新器，并不代表受支持的运行时版本范围。源码安装默认使用 `all` extra，而不是桌面端安装包所使用的 `--all-extras`。

激活环境会配置已安装的工具环境，并将 `hermes` 定义为当前工作树（worktree）的 CLI。该函数会遮蔽旧的 `hermes` 命令或 MSIX 别名，并且不允许在当前工作树之外调用。完成后，运行 `deactivate` 即可恢复 shell 环境并移除该函数。

如需测试依赖项或手动配置环境，请参阅 [开发环境配置](../developer-guide/contributing.md)。有关所选 Python 版本（generations）和可写工具存储的说明，请参阅 [包管理](../reference/package-management.md)。

要构建源码版桌面端，请在已准备好的源码目录中运行 `hermes desktop`。打开旧的打包应用仍会启动其自带的打包后端。

## 4. 慎重选择数据目录

在同一台主机上正常使用时，请选择与先前安装相同的 `HERMES_HOME` 和 Agent。进行开发时，使用独立的数据主目录会更安全，因为新代码可能会对已存储的数据执行迁移。

POSIX 示例：

```bash
export HERMES_HOME="$HOME/hermes-source-data"
hermes setup
hermes
```

PowerShell 示例：

```powershell
$env:HERMES_HOME = Join-Path $HOME 'hermes-source-data'
hermes setup
hermes
```

如果在准备好 PM 状态之后更改了主目录，请先为新的主目录重新运行引导脚本，然后再依赖其中选定的依赖项。切勿以为修改环境变量会自动移动数据或复制运行时状态。

要构建源码版桌面端，请在已准备好的源码目录中运行 `hermes desktop`。打开旧的打包应用仍会启动其自带的打包后端。

## Docker 用户

`/opt/data` 是容器内部路径，不一定能直接作为宿主机路径使用。对于绑定挂载（bind mount），请将宿主机侧的目录用作源码进程的 `HERMES_HOME`。对于命名卷（named volume）或 Docker Desktop VM 存储，请先停止旧的 Gateway，然后通过导入/导出备份或受控挂载来复制数据，并检查目标位置的所有权与权限。

在本地执行 `docker build -t hermes-agent .` 会生成另一个由镜像管理的安装，而不会把正在运行的容器变成可自行更新的源码检出环境。请使用该镜像重新创建容器。详见 [Docker](./docker.md)。

## Nix 与 Termux 用户

在本地运行 `nix run .` 仍会执行由 Nix 管理的 derivation。其软件包文件保持不可变，更新也仍由 Nix 负责。请使用 `nix develop` 进入开发 shell，或在宿主机支持的情况下按照上述源码步骤操作。

Termux 发行版是一个 bionic APT 软件包。桌面端/服务端的源码引导方式并不是其受支持的开发或修复途径。有关软件包和构建边界的说明，请参阅 [Termux 指南](../getting-started/termux.md)。

## 切勿在假设降级安全的情况下切回旧版

先停止源码运行时，退出其激活环境，然后再打开打包应用。使用 `hermes` 之前，请先检查实际解析到的是哪一个 CLI 命令：

```bash
command -v hermes
```

在 Windows 上请使用 `Get-Command hermes -All`。在未确认归属之前，不要随意替换无关的命令或执行别名。

较新的源码版本可能会修改数据格式。退回旧版安装包并不会逆向回滚数据库 schema 迁移。如果旧版安装包需要兼容的数据格式，请保留当前数据，并恢复切换前制作的兼容备份。

删除源码检出目录不会移除打包应用，也不会自动清理所有 PM 工具条目或 Python 版本。请使用 PM 提供的诊断和垃圾回收功能，而不要直接删除共享数据根目录。

## 故障排查

- **版本不对：** 检查命令解析路径，然后确保在已激活的源码检出目录中运行 `hermes --version`。
- **缺少依赖：** 在目标源码环境中运行 `python -m pm.cli install`，然后重启受影响的 Hermes 进程。
- **Gateway 已在运行：** 针对所选 Agent 检查 `hermes gateway status`。停止确认归属的进程；不要误杀无关进程。
- **首次运行后技能列表发生变化：** 较新的代码可能会将内置技能同步到数据主目录中。源码检出版本并不是该数据目录的只读视图。
