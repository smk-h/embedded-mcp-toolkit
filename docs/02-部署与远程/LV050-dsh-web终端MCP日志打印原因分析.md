<!-- more -->

# dsh web 终端 MCP 日志打印原因分析

## 一、 问题现象

在 `dsh web` 启动的终端里，通过 `cordis.patch.yml` 的 `insert` 挂载 MCP 服务器（`embedded-mcp-toolkit`）后，终端持续输出 MCP 子进程日志，包括 `[mcp] MCP server starting...`、`[mcp] stdin closed (client disconnected)`、`[mcp] power_shell_* tools not registered` 以及工具调用的 `┌─ #N BEGIN` / `└─ #N END` 行。而通过 IDE 内置 MCP 客户端（CodeBuddy 等）使用同一台服务器时，终端看不到这些打印。

本文分析两者的差异根因。

## 二、 日志输出链路分析

### 1. 所有日志统一写入 stderr

MCP 服务器的日志工具类在写日志文件的同时，一律调用 `process.stderr.write` 输出，stdout 只保留给 MCP stdio 的 JSON-RPC 协议：

```ts
// src/sdk/shared/logger.ts
/** 普通信息日志（终端输出到 stderr，避免污染 MCP stdio 协议通道） */
info(...args: unknown[]): void {
  const msg = this.format(args);
  this.write("INFO", msg);
  this.safeStderr(`${msg}\n`);
}
```

`error`、`warn`、`block` 的写入方式一致，定义见 [`logger.ts`](../../src/sdk/shared/logger.ts#L146-L165)。因此这些内容不是协议数据，而是子进程诊断输出，是否出现在终端只取决于宿主如何接管子进程的 stderr。

### 2. 宿主继承子进程 stderr

在 dsh 体系中，`insert` 项挂载的是 dsh 插件（`@deepseek-ai/dsh-mcp-manager/server` 或 `@deepseek-ai/dsh-mcp-client`），配置形态如下：

```yaml
- insert:
    - id: mcp-server-embedded-board
      name: "@deepseek-ai/dsh-mcp-manager/server"
      config:
        serverName: embedded-board
        transport: stdio
        command: <command>
        args: [ ... ]
        env: {}
```

插件在 dsh host 进程内以 stdio 传输方式 spawn MCP 服务器子进程。`dsh web` 的 host 是在 PowerShell 中前台拉起的常驻进程，其子进程 stderr 未被宿主捕获，直接继承终端文件描述符（或由宿主原样转发到自身 stderr），日志即落到启动 `dsh web` 的终端窗口。

旁证：输出为裸格式日志（如 `[2026-05-27 18:55:39] [INFO] [mcp] MCP server starting...`），不含 dsh 插件前缀，符合直接继承终端的表现。

> 说明：本仓库不包含 dsh 本体源码，插件侧 stderr 是 `inherit` 还是 pipe 后转发无法逐行证实，结论基于输出特征推断。

### 3. 多轮启动与退出的来源

日志中 `MCP server starting...` 与 `stdin closed (client disconnected)` 成对出现多次，这是子进程的多轮生命周期：

- 每次 spawn 在入口打印一次启动信息，见 [`server.ts`](../../src/mcp/server.ts#L248)。
- 客户端关闭 stdio 管道时触发清理并退出，见 [`server.ts`](../../src/mcp/server.ts#L188-L200)：

```ts
// src/mcp/server.ts
async function doCleanupAndExit(reason: string) {
  if (cleanupRunning) return;
  cleanupRunning = true;
  logger.info(`[mcp] ${reason}, cleaning up...`);
  await cleanupAllSessions();
  process.exit(0);
}

function registerCleanupHooks() {
  // stdin 管道关闭：MCP 客户端断开连接 → 跨 Windows / Linux 统一触发清理
  process.stdin.on("end", () => {
    doCleanupAndExit("stdin closed (client disconnected)");
  });
```

dsh host 启动、插件热重载、连接重建都会 spawn 一次子进程，前几次随之关闭退出，最后留下一个实例处理工具调用，并非重复启动业务逻辑。

## 三、 本地启动的特定日志

### 1. power_shell 工具未注册提示

`power_shell_* tools not registered` 由启动注册判断打印：场景判定只检查 `SSH_CONNECTION` 环境变量，缺失即为本地场景，见 [`host-endpoint.ts`](../../src/sdk/host/host-endpoint.ts#L135-L149)：

```ts
// src/sdk/host/host-endpoint.ts
  const sshConn = process.env.SSH_CONNECTION;
  // 区分"未设置"与"设置为空"：非空字符串且非 "(unset)" 字面量才算 remote-ssh 启动
  const isRemote =
    typeof sshConn === "string" && sshConn.length > 0 && sshConn !== "(unset)";

  // 本地启动：不提供端点，保持原有行为不变
  if (!isRemote) {
```

注册策略见 [`pshell-policy.ts`](../../src/mcp/pshell-policy.ts#L36-L43)：未设置 `POWERSHELL_TOOLS` 时仅 `remote-ssh` 注册，因此本地启动必打该提示，属预期行为。

### 2. 工具调用日志

`┌─ #N BEGIN` / `└─ #N END` 由统一包装函数输出，每次工具调用经 `logger.info` 写 stderr，见 [`tool-registry.ts`](../../src/mcp/tool-registry.ts#L71-L93)：

```ts
// src/mcp/tool-registry.ts
    const seq = ++invocationSeq;
    logger.info(`┌─ #${seq} BEGIN [${name}] args=${raw}`);
    const started = Date.now();
    try {
      const result = await handler(args);
      const ms = Date.now() - started;
      logger.info(`└─ #${seq} END/SUCCESS [${name}] elapsed=${ms}ms`);
```

## 四、 与 IDE 插件端的差异原因

同一 MCP 服务器、同一套日志代码，可见性差异来自宿主进程与流拓扑：

| 维度 | dsh web | IDE 内置 MCP 客户端 |
| ---- | ------- | ------------------- |
| 宿主形态 | 终端前台拉起的 CLI host | GUI 进程，无前台终端 |
| 子进程 stderr | 继承终端（或转发到宿主 stderr） | pipe 后收入日志 / Output 面板 |
| 日志可见性 | 直接刷在启动终端 | 仅面板可见，终端无输出 |
| 子进程来源 | `cordis.patch.yml` 的 `insert` 挂载插件 spawn | IDE 自身 MCP 配置 spawn |

因此 `insert` 挂载在 dsh web 下必然暴露 stderr，而插件端不会。

## 五、 影响范围与静默方案

### 1. 影响范围

这些日志走 stderr，不污染 stdout 的 JSON-RPC 通道，不影响 MCP 功能与工具调用结果。`LOG_SAVE` 仅控制日志文件是否落盘，与 stderr 输出无关（见 [`logger.ts`](../../src/sdk/shared/logger.ts#L146-L151)）。

### 2. 静默方案

（1）在 `cordis.patch.yml` 的 `insert` 项 `config.env` 中设置 `LOG_SAVE=0`，仅关闭日志文件，终端仍会打印。

（2）为 toolkit 增加日志静默开关（如 `MCP_LOG_QUIET=1`），在 `logger.info` / `logger.warn` 写 stderr 前判断跳过，保留 `error`；该方案对 dsh 与 IDE 客户端同样可控，改动最小。

（3）在 dsh 侧将子进程 stderr 重定向到管道或日志文件，不再继承终端。

---

*本文档由 markdowncli 技能辅助生成*
