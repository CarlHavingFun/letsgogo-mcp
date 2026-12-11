# Let's GoGo MCP · AI 同屏队友

把支持 **本机 stdio MCP** 的 AI 客户端接到《Let's GoGo / 海鲜兄弟》的二号位。你操控 P1，AI 操控同屏 P2：它可以走位、停止和选择姿态，攻击仍由游戏处理。没有模拟系统键盘，不需要桌面控制权限。

**兼容性：这是配套工具预览版，不是游戏或游戏补丁。** 开发候选的「玩家 + AI」模式已经提供连接接口；当前公开 Steam R22 **没有**这个入口。仅下载本仓库不会让 R22 支持 AI，也不要给 R22 的 EXE 强行加参数。没有兼容游戏的玩家可以先运行本仓库的离线测试；等游戏版本明确提供「玩家 + AI」和连接信息再实玩。

## 连接一局

1. 下载并解压此仓库（GitHub 的 **Code → Download ZIP**），安装 Node.js 22 或更新版本。不需要 `npm install`，也不需要模型 API key。
2. 打开**兼容版本**的游戏，选择「玩家 + AI」，进入战斗。游戏启动器会给出当前会话的 `mcpConfig` 文件位置。只把**文件路径**用于本机配置，不要把文件内容粘到聊天、直播或工单里。
3. 在信任的**本机 MCP 客户端**添加 stdio 服务。复制下面的结构，替换两个示例绝对路径；如果客户端找不到 `node`，把它换为本机 Node 可执行文件完整路径。不要输入文字占位符原样运行。也可在下列 [Codex 配置样例](#codex) 中直接按客户端格式填写。

```json
{
  "mcpServers": {
    "letsgogo": {
      "command": "node",
      "args": [
        "C:/Games/letsgogo-mcp/bin/letsgogo-mcp.mjs",
        "--session-file",
        "C:/path/from-the-launcher/mcp-config.json"
      ]
    }
  }
}
```

4. 重载该 MCP 客户端，启用 [letsgogo-player 技能](skills/letsgogo-player/SKILL.md)。支持 Agent Skills 的客户端可以将整个 `skills/letsgogo-player` 文件夹复制到自己的技能目录；其他客户端也可以直接读这份操作说明。不需要安装浏览器插件。
5. 对它说：「先读 game_status。只控制 P2，朝世界 +X 移动 250 毫秒，读回位置。P1 做选择时等我。」确认游戏里 P2 移动，再让它自由协助。

### Codex

将对应项合并到你已有的 MCP 本机配置，不要覆盖整个文件：

```toml
[mcp_servers.letsgogo]
command = "node"
args = ['C:/Games/letsgogo-mcp/bin/letsgogo-mcp.mjs', '--session-file', 'C:/path/from-the-launcher/mcp-config.json']
```

## 怎么判断真的连上了？

| 观察结果 | 意思 |
| --- | --- |
| 工具列表有 5 项 | MCP 通了，还不代表游戏在线 |
| `connected: false` | 桥能收到请求，但没有活跃的 P2 游戏状态；检查模式、战斗和游戏窗口可见性 |
| `connected: true`，`mode: ai`，`phase: play`，`p2` 有坐标 | 已读到当前战斗；用此刻的 `epoch` 发短动作 |
| `accepted: true` | 本地桥接收了请求，**不是**动作完成回执。再次读状态，核对坐标或姿态 |
| `stale` / 状态变化 | 暂停、失焦、切场和重新开始都可能使旧状态失效。重新读状态，不重放旧指令 |

控制是世界坐标：A / D 对应 x− / x+，W / S 对应 z− / z+；这只是 AI 指令的可视化约定，不是向系统发按键，旋转相机后也不一定等于屏幕方向。P1 做选择时双方都暂停，AI 不得替 P1 确认。结束时关闭 MCP 客户端或移除该服务；游戏重开后使用**新一局**配置并重连。不要猜端口、沿用旧会话或把它暴露到公网。

## 开发者

```sh
node --test
node bin/letsgogo-mcp.mjs --help
```

本项目为客户端提供 [MCP stdio](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) 服务，向游戏提供客户端请求：固定 HTTP 回环 / 固定游戏路由 / 游戏签发的会话凭据。适配器**不执行**游戏会话文件里的 command 或 args，不上传配置，不跟随重定向，不监听外部端口。测试只在随机本地端口运行，使用临时内存凭据，不启动游戏。协议与操作详见 [SKILL.md](skills/letsgogo-player/SKILL.md)。

## English quick start

This is a local P2 companion, not a game patch. The public Steam R22 build does **not** implement the bridge. Start a compatible build in Player + AI mode, enter a battle and copy the location of the game-issued session file. Download this repository, install Node.js 22+, and point your trusted local MCP client at the adapter and session path shown above. Reload the client, call `game_status`, and use the fresh epoch for a short move. An accepted command is queued, not proof it moved: read the position again. Never share the session file or expose the bridge on your network. See the [player skill](skills/letsgogo-player/SKILL.md) for all five tools.
