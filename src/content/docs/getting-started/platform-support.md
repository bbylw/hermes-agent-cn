---
sidebar_position: 2.5
title: "平台支持"
description: "Hermes Agent 支持的操作系统、分发方式与功能特性。"
---

# 平台支持

Hermes Agent 维护对多种平台和分发方式的支持，但无法覆盖每一种可能的安装途径。

---

## 第一梯队

我们力求绝不破坏这些平台的安装与更新。第一梯队的问题和回归缺陷是我们的首要任务，处理优先级高于其他平台。

| 操作系统 / 架构 | 安装方式 | 备注 |
| --- | --- | --- |
| **macOS**（Apple Silicon） | [Hermes Desktop](https://hermesagent.com/)、[`install.sh`](./installation.md) | macOS 桌面端安装包（`Hermes Agent.app`）需要搭载 Apple Silicon（`arm64`）芯片的 **macOS 13 Ventura 或更高版本**。Intel Mac 以及 macOS 12 或更早版本请使用 [`install.sh`](./installation.md#linux--macos--wsl2)。 |
| [**Windows 10 / 11**](../user-guide/windows-native.md)（x86_64, aarch64） | [Microsoft Store / MSIX 桌面端](../user-guide/windows-native.md)、[`install.ps1`](./installation.md) | 桌面端安装包（Microsoft Store 与 `.appinstaller` MSIX，支持 x64 或 ARM64）需要 **Windows 11 22H2 或更高版本（`10.0.22621.0`）**。Windows 10 以及低于 22H2 的 Windows 11 请使用 [`install.ps1`](./installation.md#windows-native) 或 [WSL2](../user-guide/windows-wsl-quickstart.md)。可选依赖项存在[架构限制](../user-guide/windows-native.md)。 |
| **Linux / [WSL2](../user-guide/windows-wsl-quickstart.md)**（x86_64, aarch64） | [`install.sh`](./installation.md) | 我们在最新的 Ubuntu 和 WSL2 上进行了测试。只要你的发行版具备 glibc、systemd 并遵循文件系统层次结构标准（Filesystem Hierarchy Standard），`install.sh` 通常均可正常使用。Linux 桌面端 AppImage 在 `x86_64` 上需要 **Ubuntu 22.04 / Debian 12（`glibc 2.35`）**（CUDA/ROCm 本地引擎需要 `glibc 2.38`），在 `arm64` 上需要 **Ubuntu 24.04 / Debian 13（`glibc 2.39`）**；目前下载页面尚未列出这些安装包（[详情](./installation.md#desktop-packages-on-macos-windows-and-linux)）。 |
| [**Docker 容器**](../user-guide/docker.md)（x86_64, aarch64） | [`docker pull`](../user-guide/docker.md) | Docker 安装方式不支持 `hermes update`，请通过拉取并运行新镜像来更新。 |

---

## 第二梯队

这些平台仅在代码库中以“尽最大努力（best effort）”的方式维护。新版本发布时可能会破坏对它们的支持，且我们无法承诺在出现问题时及时修复。

我们欢迎提交修复这些平台问题的 PR，但其处理优先级低于第一梯队平台的问题修复。

| 操作系统 / 架构 | 安装方式 | 备注 |
| --- | --- | --- |
| **Nix**（macOS、Linux、NixOS） | [Nix flake 与模块](./nix-setup.md) | 运行时的安装与更新均由 Nix 负责管理。 |
| **Android / [Termux](./termux.md)**（aarch64） | [已签名的 APT 软件源](./termux.md)，随后执行 `pkg install hermes-agent` | 包含 Python、Node 与 TUI 的预发布软件包。默认不构建：仅当使用 `--with termux`（以及 `windows` 和 `macos-arm64`）发布版本时才会更新 APT 通道。请在 Termux 会话中运行 Gateway；注意 Android 系统可能会终止后台进程。 |

### 构建目标与支持优先级

正式发布版本会为 **macOS 13 Ventura 或更高版本的 Apple Silicon（`arm64`）** 构建 macOS 桌面端安装包（`Hermes Agent.app`）（`LSMinimumSystemVersion` 为 `13.0`，与 Electron 44 的最低系统版本要求一致）；没有任何发布流程或 CI 工作流会构建或测试 Intel macOS（`x64`）安装包。macOS 的更新源仅支持 arm64，因此从旧版桌面端安装包安装的 Intel Mac 无法收到更新。Intel Mac 以及 macOS 12 Monterey 或更早版本应使用 [CLI / 源码安装脚本（`install.sh`）](./installation.md#linux--macos--wsl2)。

Windows 桌面端安装包（包括 Microsoft Store 商店包和已签名的 `.appinstaller` MSIX 安装包，涵盖 x64 与 ARM64 架构）需要 **Windows 11 22H2 或更高版本（`10.0.22621.0`）**。Windows 10 以及低于 22H2 的 Windows 11 通过 [Windows 源码安装脚本（`install.ps1`）](./installation.md#windows-native) 或 [WSL2](../user-guide/windows-wsl-quickstart.md) 提供支持。

Termux APT 软件包**默认不构建**：仅当使用 `release.py release --with termux` 切出发布版本时才会包含它。不包含 Termux 的发布版本会让 Termux APT 通道停留在上一个版本。旧版 `Hermes-Setup.dmg` 引导安装程序仅针对 Apple Silicon 构建，因此在 Intel Mac 上会提示“not supported on this Mac”。

Linux 桌面端 AppImage（`x86_64` 架构需运行在 Ubuntu 22.04 / Debian 12 `glibc 2.35+` 上，可选的 CUDA/ROCm 引擎需要 `glibc 2.38+`；`arm64` 架构需运行在 Ubuntu 24.04 / Debian 13 `glibc 2.39+` 上）会在 canary 标签上构建并执行安装冒烟测试。仅当两个架构都构建成功并通过该冒烟测试时，canary 发布才会更新应用内更新源（`releases/linux/canary/canary-linux{,-arm64}.yml`）；否则更新源将保留上一个 canary 版本。通过 `release.py release --with linux` 切出的稳定版仅在版本发布之后，且稳定版协调器（stable sequencer）的对账检查发现记录表明两个架构均已通过测试时，才会更新 `releases/linux/stable/stable-linux{,-arm64}.yml`；否则稳定版更新源保持不变。在 Linux 正式纳入默认发布门禁之前，默认的稳定版发布不会修改 Linux 更新源。由于目前尚无发布下载页面列出 Linux AppImage，因此 [`install.sh`](./installation.md#linux--macos--wsl2) 仍然是 Linux 上的主力安装方式。

## 不受支持

以下平台与分发方式**不受**支持。我们建议迁移到受支持的分发方式或平台。它们目前可能已经无法正常工作，未来也可能进一步失效。我们**不会**接受用于修复这些平台或安装方式的 PR，且任何为维持对其兼容性的代码都可能随时被移除。

- 非 aarch64 设备上的 Android / Termux（aarch64 架构通过我们的 APT 软件包提供[支持](./termux.md)）
- 通过 AUR 安装（如果能帮到大家，我们可能会向上游提交补丁 &lt;3）
- 32 位 x86 macOS、Intel x86_64 macOS 桌面端安装包（均未构建）以及 macOS 12 Monterey 或更早版本上的桌面端安装包（请改用 [`install.sh`](./installation.md#linux--macos--wsl2)）
- Windows 10 或低于 22H2 的 Windows 11 上的 Windows 桌面端安装包（Microsoft Store 或 `.appinstaller` MSIX）（请改用 [`install.ps1`](./installation.md#windows-native) 或 [WSL2](../user-guide/windows-wsl-quickstart.md)）
- 通过 `pypi` 安装（例如 `uv tool install hermes-agent`、`pip install hermes-agent` 等）
- 通过 `brew` 安装（`brew install hermes-agent`）

如果你正在使用不受支持的分发方式，请阅读[安装指南](./installation.md)，了解如何切换到受支持的方式。