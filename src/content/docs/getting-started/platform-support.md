---
sidebar_position: 2.5
title: "Platform Support"
description: "Which operating systems, distribution methods, and features Hermes Agent supports."
---

# Platform Support

Hermes Agent 维护对 many platforms 与 distribution methods 的支持，但 we can't support every possible install method。

---

## Tier 1

我们 strive to never break installations and updates for these。Tier 1 的 Issues & regressions 是 our first priority 且 take precedence over other platforms。

| OS / Architecture                                                             | Installation methods                                                                                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **macOS** (Apple Silicon)                                                     | [Hermes Desktop](https://hermesagent.com/), [`install.sh`](./installation.md)                         | macOS desktop bundle (`Hermes Agent.app`) 需要 **macOS 13 Ventura or later** on Apple Silicon (`arm64`)。Intel Macs 与 macOS 12 or earlier 用 [`install.sh`](./installation.md#linux--macos--wsl2)。                                                                                                                                                                                                                                            |
| [**Windows 10 / 11**](../user-guide/windows-native.md) (x86_64, aarch64)      | [Microsoft Store / MSIX desktop](../user-guide/windows-native.md), [`install.ps1`](./installation.md) | Desktop bundles（Microsoft Store 与 `.appinstaller` MSIX，x64 或 ARM64）需要 **Windows 11 22H2 or later (`10.0.22621.0`)**。Windows 10 与 Windows 11 earlier than 22H2 用 [`install.ps1`](./installation.md#windows-native) 或 [WSL2](../user-guide/windows-wsl-quickstart.md)。Optional dependencies 有 [architecture limits](../user-guide/windows-native.md)。                                                                               |
| **Linux / [WSL2](../user-guide/windows-wsl-quickstart.md)** (x86_64, aarch64) | [`install.sh`](./installation.md)                                                                     | 我们 test on latest Ubuntu 与 WSL2。如果你的 distro 有 glibc、systemd、并 follow Filesystem Hierarchy Standard，`install.sh` broadly works。Desktop AppImages 需要 **Ubuntu 22.04 / Debian 12 (`glibc 2.35`)** on `x86_64`（CUDA/ROCm local engines 需要 `glibc 2.38`）或 **Ubuntu 24.04 / Debian 13 (`glibc 2.39`)** on `arm64`；no download page lists them yet（[details](./installation.md#desktop-packages-on-macos-windows-and-linux)）。 |
| [**Docker Container**](../user-guide/docker.md) (x86_64, aarch64)             | [`docker pull`](../user-guide/docker.md)                                                              | Docker installs 不支持 `hermes update`。Updating 通过 running a new image。                                                                                                                                                                                                                                                                                                                                                                     |

---

## Tier 2

这些 platforms 仅 maintained in-tree as best effort。Releases may break them，且 we can't promise promptly fix when they break。

PRs accepted to fix issues with them，但 they take precedence below fixing issues with Tier 1 platforms。

| OS / Architecture                             | Installation methods                                                  | Notes                                                                                                                                                                                                                                       |
| --------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nix** (macOS, Linux, NixOS)                 | [Nix flake and modules](./nix-setup.md)                               | Nix owns runtime installation 与 updates。                                                                                                                                                                                                  |
| **Android / [Termux](./termux.md)** (aarch64) | [Signed APT repository](./termux.md), then `pkg install hermes-agent` | Prerelease package with Python、Node 与 TUI。Not built by default：only releases cut with `--with termux`（and `windows` and `macos-arm64`）update APT channel。Run gateway in Termux session；Android can terminate background processes。 |

### Build targets and support priority

Releases build macOS desktop bundle (`Hermes Agent.app`) for **Apple Silicon (`arm64`) on macOS 13 Ventura or later**（`LSMinimumSystemVersion` `13.0`，matching Electron 44's OS floor）；no release 或 CI workflow builds 或 tests Intel macOS (`x64`) bundle。macOS update feed 是 arm64-only，所以 Intel Macs installed from older desktop bundle get no update。Intel Macs 与 macOS 12 Monterey or earlier 应用 [CLI / source installer (`install.sh`)](./installation.md#linux--macos--wsl2)。

Windows desktop bundles（both Microsoft Store package 与 signed `.appinstaller` MSIX bundle，x64 与 ARM64）需要 **Windows 11 22H2 or later (`10.0.22621.0`)**。Windows 10 与 Windows 11 earlier than 22H2 通过 [Windows source installer (`install.ps1`)](./installation.md#windows-native) 或 [WSL2](../user-guide/windows-wsl-quickstart.md) supported。

Termux APT package **not built by default**：release includes it only when cut with `release.py release --with termux`。release without Termux leaves Termux APT channel on previous release。legacy `Hermes-Setup.dmg` bootstrap installer built for Apple Silicon only，所以 on Intel Mac 它 reports "not supported on this Mac"。

Linux desktop AppImages（`x86_64` on Ubuntu 22.04 / Debian 12 `glibc 2.35+` with optional CUDA/ROCm engines on `glibc 2.38+`；`arm64` on Ubuntu 24.04 / Debian 13 `glibc 2.39+`）built and install-smoked on canary tags。canary updates in-app updater feeds（`releases/linux/canary/canary-linux{,-arm64}.yml`）only when both architectures build and pass that smoke；otherwise feeds keep previous canary。stable release cut with `release.py release --with linux` updates `releases/linux/stable/stable-linux{,-arm64}.yml` only after release publishes，且 only when stable sequencer's reconcile finds receipt recording both architectures passed；otherwise stable feeds stay where they were。Until Linux joins default release gating，default stable cuts leave Linux feeds unchanged。No release download page lists Linux AppImages yet，所以 [`install.sh`](./installation.md#linux--macos--wsl2) remains Linux installer。

## Unsupported

这些 platforms 与 distribution methods **not** supported。我们 suggest 迁移到 supported distribution method 或 platform。They may be broken right now，may break more in future。PRs to fix them will _not_ be accepted，且 any code that keeps compatibility with them may be removed at any point。

- Android / Termux on non-aarch64 devices（aarch64 是 [supported](./termux.md) via our APT package）
- installs via AUR（we might upstream patches if it helps out &lt;3）
- 32-bit x86 macOS、Intel x86_64 macOS desktop bundles（none are built）与 desktop bundles on macOS 12 Monterey or earlier（use [`install.sh`](./installation.md#linux--macos--wsl2) instead）
- Windows desktop bundles（Microsoft Store 或 `.appinstaller` MSIX）on Windows 10 或 Windows 11 earlier than 22H2（use [`install.ps1`](./installation.md#windows-native) 或 [WSL2](../user-guide/windows-wsl-quickstart.md) instead）
- installs via `pypi`（e.g. `uv tool install hermes-agent`、`pip install hermes-agent` 等）
- installs via `brew`（`brew install hermes-agent`）

If you are using unsupported distribution method，please read [the installation guide](./installation.md) to learn how to switch to supported one。
