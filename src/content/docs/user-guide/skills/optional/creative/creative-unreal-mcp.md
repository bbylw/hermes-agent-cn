---
title: "Unreal MCP"
description: "Control Unreal Engine 5 editor via Model Context Protocol"
---

<!-- This page is auto-generated from the skill's SKILL.md by apps/docs/scripts/generate-skill-docs.py. Edit the source SKILL.md, not this page. -->

# Unreal MCP

Control Unreal Engine 5 editor via Model Context Protocol。

## Skill metadata

|           |                                                                              |
| --------- | ---------------------------------------------------------------------------- |
| Source    | Optional — install with `hermes skills install official/creative/unreal-mcp` |
| Path      | `optional-skills/creative/unreal-mcp`                                        |
| Version   | `1.0.0`                                                                      |
| Author    | Hermes Agent                                                                 |
| License   | MIT                                                                          |
| Platforms | windows                                                                      |
| Tags      | `unreal-engine`, `gamedev`, `mcp`, `3d`, `automation`                        |

## Reference: full SKILL.md

:::info
以下是 Hermes 在触发此技能时加载的完整技能定义。技能激活时，智能体看到的就是这些指令。
:::

# Unreal Engine MCP Integration

Control Unreal Engine 5 editor through Model Context Protocol (MCP) for automated scene building, actor management, material creation, and more。

## Prerequisites

- **Unreal Engine 5.5+** installed
- **Python 3.10+** with uv package manager
- **UnrealMCP plugin** compiled and enabled in your UE project
- Windows OS (plugin currently Windows-only)

## Setup

### 1. Install UnrealMCP Plugin

1. Copy `UnrealMCP` folder to your project's `Plugins/` directory
2. Rebuild project (Visual Studio or Rider)
3. Enable plugin in Edit → Plugins → "UnrealMCP"

### 2. Verify Plugin Connection

Plugin starts TCP server on port 55557 by default。Check Output Log for:

```
UnrealMCP: Server started on port 55557
```

### 3. Configure Hermes

Add to `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  unreal:
    command: "uv"
    args: ["--directory", "path/to/unreal-mcp/Python", "run", "unreal_mcp_server.py"]
    env:
      UE_HOST: "127.0.0.1"
      UE_PORT: "55557"
```

### 4. Start Connection

```bash
# Test manually
cd path/to/unreal-mcp/Python
uv run unreal_mcp_server.py
```

## Available Tools

### Actor Management

| Tool                   | Description                      |
| ---------------------- | -------------------------------- |
| `create_actor`         | Spawn new actor in level         |
| `delete_actor`         | Remove actor from level          |
| `get_actor_properties` | Read actor transform, components |
| `set_actor_transform`  | Move/rotate/scale actor          |
| `find_actors_by_name`  | Search actors by name pattern    |

### Asset Management

| Tool              | Description              |
| ----------------- | ------------------------ |
| `list_assets`     | Browse content browser   |
| `import_asset`    | Import external files    |
| `create_material` | Generate material assets |
| `apply_material`  | Assign material to actor |

### Level Operations

| Tool             | Description                      |
| ---------------- | -------------------------------- |
| `get_level_info` | Current level name, actors count |
| `save_level`     | Persist level changes            |
| `new_level`      | Create fresh level               |

### Lighting

| Tool                   | Description                        |
| ---------------------- | ---------------------------------- |
| `create_light`         | Spawn point/spot/directional light |
| `set_light_properties` | Intensity, color, shadows          |

### Camera

| Tool                 | Description              |
| -------------------- | ------------------------ |
| `set_camera_view`    | Position viewport camera |
| `capture_screenshot` | Render viewport to image |

## Usage Examples

### Create a Scene

```
User: Create a simple scene with a cube and red material

Agent uses:
1. create_actor (StaticMeshActor, cube mesh)
2. create_material (red color)
3. apply_material (to cube)
4. set_actor_transform (position at origin)
```

### Batch Operations

```
User: Create 10 random spheres scattered in a 1000x1000 area

Agent creates loop:
- For i in 1..10:
  - random position
  - create_actor (Sphere)
  - set_actor_transform
```

### Lighting Setup

```
User: Set up dramatic lighting for product shot

Agent:
1. create_light (Directional, warm color)
2. set_light_properties (intensity 5, shadows on)
3. create_light (Point, fill light)
4. set_camera_view (optimal angle)
```

## Troubleshooting

### Connection Failed

- Verify plugin is enabled and server started
- Check port 55557 is not blocked
- Ensure UE editor is running

### Commands Timeout

- Complex operations may take time
- Increase timeout in MCP config
- Check UE Output Log for errors

### Plugin Not Found

- Rebuild project after adding plugin
- Verify plugin in Edit → Plugins
- Check for compilation errors

## Architecture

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

## Notes

- Windows-only currently
- Requires UE editor to be running
- Changes are live in editor (not saved automatically)
- Use `save_level` to persist
- Some operations require editor not in Play mode
