---
title: "Unreal MCP"
description: "通过 Model Context Protocol 控制 Unreal Engine 5 编辑器"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Unreal MCP

通过 Model Context Protocol 控制 Unreal Engine 5 编辑器。

## 技能元数据

|      |                                                                              |
| ---- | ---------------------------------------------------------------------------- |
| 来源 | 可选 — 使用 `hermes skills install official/creative/unreal-mcp` 安装        |
| 路径 | `optional-skills/creative/unreal-mcp`                                        |
| 版本 | `1.0.0`                                                                      |
| 作者 | Hermes Agent                                                                 |
| 许可证 | MIT                                                                        |
| 平台 | windows                                                                      |
| 标签 | `unreal-engine`, `gamedev`, `mcp`, `3d`, `automation`                        |

## 参考：完整 SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Unreal Engine MCP 集成

通过 Model Context Protocol (MCP) 控制 Unreal Engine 5 编辑器，实现自动化场景构建、Actor 管理、材质创建等操作。

## 前置条件

- 已安装 **Unreal Engine 5.5+**
- 已安装 **Python 3.10+** 及 uv 包管理器
- 已在你的 UE 项目中编译并启用 **UnrealMCP 插件**
- Windows 操作系统（该插件目前仅支持 Windows）

## 安装与配置

### 1. 安装 UnrealMCP 插件

1. 将 `UnrealMCP` 文件夹复制到项目的 `Plugins/` 目录中
2. 重新构建项目（Visual Studio 或 Rider）
3. 在 Edit → Plugins → "UnrealMCP" 中启用该插件

### 2. 验证插件连接

该插件默认在端口 55557 上启动 TCP 服务器。检查 Output Log 中是否出现：

```
UnrealMCP: Server started on port 55557
```

### 3. 配置 Hermes

添加到 `~/.hermes/config.yaml`：

```yaml
mcp_servers:
  unreal:
    command: "uv"
    args: ["--directory", "path/to/unreal-mcp/Python", "run", "unreal_mcp_server.py"]
    env:
      UE_HOST: "127.0.0.1"
      UE_PORT: "55557"
```

### 4. 启动连接

```bash
# Test manually
cd path/to/unreal-mcp/Python
uv run unreal_mcp_server.py
```

## 可用工具

### Actor 管理

| 工具                   | 说明                           |
| ---------------------- | ------------------------------ |
| `create_actor`         | 在关卡中生成新的 Actor         |
| `delete_actor`         | 从关卡中移除 Actor             |
| `get_actor_properties` | 读取 Actor 的变换和组件属性    |
| `set_actor_transform`  | 移动/旋转/缩放 Actor           |
| `find_actors_by_name`  | 按名称模式搜索 Actor           |

### 资产管理

| 工具              | 说明                                 |
| ----------------- | ------------------------------------ |
| `list_assets`     | 浏览内容浏览器（Content Browser）    |
| `import_asset`    | 导入外部文件                         |
| `create_material` | 生成材质资产                         |
| `apply_material`  | 为 Actor 指定材质                    |

### 关卡操作

| 工具             | 说明                         |
| ---------------- | ---------------------------- |
| `get_level_info` | 获取当前关卡名称和 Actor 数量 |
| `save_level`     | 持久化保存关卡更改           |
| `new_level`      | 创建新关卡                   |

### 灯光

| 工具                   | 说明                         |
| ---------------------- | ---------------------------- |
| `create_light`         | 生成点光源/聚光源/定向光源   |
| `set_light_properties` | 设置光照强度、颜色和阴影     |

### 摄像机

| 工具                 | 说明                     |
| -------------------- | ------------------------ |
| `set_camera_view`    | 设置视口摄像机位置       |
| `capture_screenshot` | 将视口画面渲染导出为图像 |

## 使用示例

### 创建场景

```
User: Create a simple scene with a cube and red material

Agent uses:
1. create_actor (StaticMeshActor, cube mesh)
2. create_material (red color)
3. apply_material (to cube)
4. set_actor_transform (position at origin)
```

### 批量操作

```
User: Create 10 random spheres scattered in a 1000x1000 area

Agent creates loop:
- For i in 1..10:
  - random position
  - create_actor (Sphere)
  - set_actor_transform
```

### 灯光设置

```
User: Set up dramatic lighting for product shot

Agent:
1. create_light (Directional, warm color)
2. set_light_properties (intensity 5, shadows on)
3. create_light (Point, fill light)
4. set_camera_view (optimal angle)
```

## 故障排查

### 连接失败

- 确认插件已启用且服务器已启动
- 检查 55557 端口未被拦截
- 确保 UE 编辑器正在运行

### 命令超时

- 复杂操作可能需要较长时间
- 在 MCP 配置中增大超时时间
- 检查 UE Output Log 中的错误信息

### 未找到插件

- 添加插件后重新构建项目
- 在 Edit → Plugins 中确认插件状态
- 检查是否存在编译错误

## 架构

```
Hermes Agent
     │
     │ MCP Protocol (stdio)
     ▼
Python MCP Server (unreal_mcp_server.py)
     │
     │ TCP Socket (port 55557)
     ▼
UnrealMCP Plugin (C++)
     │
     │ UE API
     ▼
Unreal Engine 5 Editor
```

## 注意事项

- 目前仅支持 Windows
- 需要保持 UE 编辑器处于运行状态
- 更改会在编辑器中实时生效（不会自动保存）
- 使用 `save_level` 持久化保存更改
- 部分操作要求编辑器处于非运行（非 Play）模式
