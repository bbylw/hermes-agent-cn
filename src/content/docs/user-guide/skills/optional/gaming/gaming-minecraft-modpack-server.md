---
title: "Minecraft Modpack Server — 托管 modded Minecraft 服务器（CurseForge、Modrinth）"
sidebar_label: "Minecraft Modpack Server"
description: "Host modded Minecraft servers (CurseForge, Modrinth)"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Minecraft Modpack Server

托管 modded Minecraft 服务器（CurseForge、Modrinth）。

## 技能元数据

|        |                                                                                    |
| ------ | ---------------------------------------------------------------------------------- |
| 来源   | 可选 —— 通过 `hermes skills install official/gaming/minecraft-modpack-server` 安装 |
| 路径   | `optional-skills/gaming/minecraft-modpack-server`                                  |
| 版本   | `1.0.0`                                                                            |
| 作者   | Teknium (teknium1), Hermes Agent                                                   |
| 许可证 | MIT                                                                                |
| 平台   | linux, macos                                                                       |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Minecraft Modpack 服务器设置

## 何时使用

- 用户想从 server pack zip 设置 modded Minecraft 服务器
- 用户需要 NeoForge/Forge 服务器配置帮助
- 用户询问 Minecraft 服务器性能调优或备份

## 先收集用户偏好

开始设置前，询问用户：

- **服务器名 / MOTD** —— 在服务器列表里显示什么？
- **Seed** —— 特定 seed 还是随机？
- **难度** —— peaceful / easy / normal / hard？
- **游戏模式** —— survival / creative / adventure？
- **在线模式** —— true（Mojang 认证，正版账号）还是 false（LAN/cracked 友好）？
- **玩家数** —— 预计多少玩家？（影响 RAM 与 view distance 调优）
- **RAM 分配** —— 或让 agent 根据 mod 数量与可用 RAM 决定？
- **View distance / simulation distance** —— 或让 agent 根据玩家数与硬件挑？
- **PvP** —— 开或关？
- **白名单** —— 开放服务器还是仅白名单？
- **备份** —— 要自动备份吗？多久一次？

用户不在意时用合理默认，但生成配置前始终询问。

## 步骤

### 1. 下载并检查包

```bash
mkdir -p ~/minecraft-server
cd ~/minecraft-server
wget -O serverpack.zip "<URL>"
unzip -o serverpack.zip -d server
ls server/
```

查找：`startserver.sh`、安装器 jar（neoforge/forge）、`user_jvm_args.txt`、`mods/` 文件夹。检查脚本确定：mod loader 类型、版本、所需 Java 版本。

### 2. 安装 Java

- Minecraft 1.21+ → Java 21：`sudo apt install openjdk-21-jre-headless`
- Minecraft 1.18-1.20 → Java 17：`sudo apt install openjdk-17-jre-headless`
- Minecraft 1.16 及以下 → Java 8：`sudo apt install openjdk-8-jre-headless`
- 验证：`java -version`

### 3. 安装 Mod Loader

大多数 server packs 包含安装脚本。用 INSTALL_ONLY env var 安装而不启动：

```bash
cd ~/minecraft-server/server
ATM10_INSTALL_ONLY=true bash startserver.sh
# 或通用 Forge packs：
# java -jar forge-*-installer.jar --installServer
```

这下载库、patch 服务器 jar 等。

### 4. 接受 EULA

用 `write_file` 写 `~/minecraft-server/server/eula.txt`，单行 `eula=true`。

### 5. 配置 server.properties

modded/LAN 的关键设置：

```properties
motd=\u00a7b\u00a7lServer Name \u00a7r\u00a78| \u00a7aModpack Name
server-port=25565
online-mode=true          # false 用于无 Mojang 认证的 LAN
enforce-secure-profile=true  # 与 online-mode 匹配
difficulty=hard            # 大多数 modpacks 围绕 hard 平衡
allow-flight=true          # modded 必需（飞行坐骑/物品）
spawn-protection=0         # 让每个人在出生点建造
max-tick-time=180000       # modded 需要更长 tick 超时
enable-command-block=true
```

性能设置（按硬件缩放）：

```properties
# 2 玩家，强劲机器：
view-distance=16
simulation-distance=10

# 4-6 玩家，中等机器：
view-distance=10
simulation-distance=6

# 8+ 玩家或较弱硬件：
view-distance=8
simulation-distance=4
```

### 6. 调优 JVM Args（user_jvm_args.txt）

RAM 按玩家数与 mod 数缩放。modded 的经验法则：

- 100-200 mods：6-12GB
- 200-350+ mods：12-24GB
- 至少留 8GB 给 OS/其他任务

```
-Xms12G
-Xmx24G
-XX:+UseG1GC
-XX:+ParallelRefProcEnabled
-XX:MaxGCPauseMillis=200
-XX:+UnlockExperimentalVMOptions
-XX:+DisableExplicitGC
-XX:+AlwaysPreTouch
-XX:G1NewSizePercent=30
-XX:G1MaxNewSizePercent=40
-XX:G1HeapRegionSize=8M
-XX:G1ReservePercent=20
-XX:G1HeapWastePercent=5
-XX:G1MixedGCCountTarget=4
-XX:InitiatingHeapOccupancyPercent=15
-XX:G1MixedGCLiveThresholdPercent=90
-XX:G1RSetUpdatingPauseTimePercent=5
-XX:SurvivorRatio=32
-XX:+PerfDisableSharedMem
-XX:MaxTenuringThreshold=1
```

### 7. 打开防火墙

```bash
sudo ufw allow 25565/tcp comment "Minecraft Server"
```

检查：`sudo ufw status | grep 25565`

### 8. 创建启动脚本

用 `write_file` 写 `~/start-minecraft.sh`：

```bash
#!/usr/bin/env bash
cd ~/minecraft-server/server
java @user_jvm_args.txt @libraries/net/neoforged/neoforge/<VERSION>/unix_args.txt nogui
```

然后 `chmod +x ~/start-minecraft.sh`。注意：Forge（非 NeoForge）的 args 文件路径不同。检查 `startserver.sh` 获取确切路径。

### 9. 设置自动备份

用 `write_file` 创建备份脚本 `~/minecraft-server/backup.sh`：

```bash
#!/usr/bin/env bash
SERVER_DIR="$HOME/minecraft-server/server"
BACKUP_DIR="$HOME/minecraft-server/backups"
WORLD_DIR="$SERVER_DIR/world"
MAX_BACKUPS=24
mkdir -p "$BACKUP_DIR"
[ ! -d "$WORLD_DIR" ] && echo "[BACKUP] No world folder" && exit 0
TIMESTAMP=$(date +%Y-%m-%d_%H-%M-%S)
BACKUP_FILE="$BACKUP_DIR/world_${TIMESTAMP}.tar.gz"
echo "[BACKUP] Starting at $(date)"
tar -czf "$BACKUP_FILE" -C "$SERVER_DIR" world
SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
echo "[BACKUP] Saved: $BACKUP_FILE ($SIZE)"
BACKUP_COUNT=$(ls -1t "$BACKUP_DIR"/world_*.tar.gz 2>/dev/null | wc -l)
if [ "$BACKUP_COUNT" -gt "$MAX_BACKUPS" ]; then
    REMOVE=$((BACKUP_COUNT - MAX_BACKUPS))
    ls -1t "$BACKUP_DIR"/world_*.tar.gz | tail -n "$REMOVE" | xargs rm -f
    echo "[BACKUP] Pruned $REMOVE old backup(s)"
fi
echo "[BACKUP] Done at $(date)"
```

然后 `chmod +x ~/minecraft-server/backup.sh`。

添加每小时 cron：

```bash
(crontab -l 2>/dev/null | grep -v "minecraft/backup.sh"; echo "0 * * * * $HOME/minecraft-server/backup.sh >> $HOME/minecraft-server/backups/backup.log 2>&1") | crontab -
```

## 陷阱

- ALWAYS set `allow-flight=true` for modded — mods with jetpacks/flight will kick players otherwise
- `max-tick-time=180000` or higher — modded servers often have long ticks during worldgen
- First startup is SLOW (several minutes for big packs) — don't panic
- "Can't keep up!" warnings on first launch are normal, settles after initial chunk gen
- If online-mode=false, set enforce-secure-profile=false too or clients get rejected
- The pack's startserver.sh often has an auto-restart loop — make a clean launch script without it
- Delete the world/ folder to regenerate with a new seed
- Some packs have env vars to control behavior (e.g., ATM10 uses ATM10_JAVA, ATM10_RESTART, ATM10_INSTALL_ONLY)

## 验证

- `pgrep -fa neoforge` 或 `pgrep -fa minecraft` 检查是否运行
- 检查日志：`tail -f ~/minecraft-server/server/logs/latest.log`
- 日志中出现 "Done (Xs)!" = 服务器就绪
- 测试连接：玩家在 Multiplayer 添加服务器 IP
