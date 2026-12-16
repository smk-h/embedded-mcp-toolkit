/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : index.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: mcpcfg remote 子命令入口 —— 远程 Linux 各客户端 MCP 桥接配置（SSH + SFTP）
 *
 * 流程：交互收集地址+密码 → SSH 连接 → 打开 SFTP 会话 → 组装远端会话（SFTP IO、
 * 远端 $HOME 落点上下文、ssh 桥接启动定义、Windows 端点采集）→ 共享菜单循环
 * （配置 / 查看 / 删除）。与 local/index.ts（本机 fs）对偶：本子命令是 SSH 客户端
 * 角色，无 Windows 管理操作，不做管理员权限检查。
 * ======================================================
 */

import { type Client, type SFTPWrapper } from "ssh2";
import { isCancel, password, text } from "@clack/prompts";

import type { McpcfgOptions, ResolveCtx } from "../types.js";
import {
  buildBridgeServer,
  collectWindowsEndpoint,
  type WindowsEndpoint,
} from "./bridge.js";
import { closeSftpSession, openSftpSession } from "./sftp.js";
import { createSftpFileIO } from "./io.js";
import { runMcpcfgMenu } from "../menu.js";
import {
  runCheckStatus,
  runConfigure,
  runRemove,
  type McpcfgSession,
} from "../operations.js";
import {
  parseServerAddress,
  sshConnect,
  sshDisconnect,
  sshExec,
  type LinuxServerInfo,
} from "../../../shared/ssh.js";
import { logDetail } from "../../../shared/cli-helpers.js";

// ============================================================
// 远端落点解析上下文
// ============================================================

/**
 * @brief 获取远端家目录绝对路径（展开 ~）
 * @details SFTP 不识别 ~，需先通过 ssh exec 取远端 $HOME。结果去空白。
 * @param client 已连接的 ssh2 Client
 * @throws 获取失败时抛出
 */
async function getRemoteHome(client: Client): Promise<string> {
  const home = await sshExec(client, "echo $HOME");
  return home.replace(/\s+/g, "");
}

/**
 * @brief 交互式输入远端项目绝对路径
 * @returns 项目绝对路径；用户取消或为空返回 null
 */
async function askProjectPath(): Promise<string | null> {
  const projRaw = await text({
    message: "项目绝对路径（远端 Linux）",
    placeholder: "如 /home/sumu/my-project",
  });
  if (isCancel(projRaw)) {
    logDetail("    已取消");
    return null;
  }
  const projectPath = projRaw.trim();
  if (!projectPath) {
    logDetail("    项目路径为空");
    return null;
  }
  return projectPath;
}

// ============================================================
// 子命令入口
// ============================================================

/**
 * @brief mcpcfg remote 子命令入口
 * @details 执行流程：交互收集地址+密码 → SSH 连接（失败报错中止）→ 打开
 *          SFTP 会话 → 交互式菜单循环（配置 / 查看 / 删除 / 退出）；菜单动作
 *          经 McpcfgSession 注入远端差异（SFTP IO、ssh 桥接、Windows 端点）。
 * @param opts 子命令选项（本期为空，预留扩展）
 */
export async function runRemoteMcpConfig(opts: McpcfgOptions): Promise<void> {
  void opts;

  // 1. 交互收集连接信息
  const addressRaw = await text({
    message: "远程 Linux 服务器地址",
    placeholder: "user@host[:port]，如 sumu@1.2.3.4 或 root@1.2.3.4:2222",
  });
  if (isCancel(addressRaw)) {
    console.log("[info] 已取消");
    return;
  }
  const addressInput = (addressRaw ?? "").trim();
  if (!addressInput) {
    console.log("[info] 已取消");
    return;
  }

  const parsed = parseServerAddress(addressInput);
  if (!parsed) {
    console.error(
      "[err] 地址格式错误，应为 user@host[:port]（如 root@1.2.3.4 或 root@1.2.3.4:2222）"
    );
    return;
  }

  const pwdRaw = await password({ message: "登录密码" });
  if (isCancel(pwdRaw)) {
    console.log("[info] 已取消");
    return;
  }

  const info: LinuxServerInfo = { ...parsed, password: pwdRaw };

  // 2. SSH 连接（失败报错中止，不进入菜单，F1）
  let client: Client;
  try {
    console.log(`[run] 连接 ${info.username}@${info.host}:${info.port} ...`);
    client = await sshConnect(info);
    console.log("[info] SSH 连接成功");
  } catch (err) {
    console.error(
      `[err] 无法连接远程服务器: ${err instanceof Error ? err.message : err}`
    );
    console.error("     请检查地址/端口/凭据，以及远端 sshd 是否可达");
    return;
  }

  // 2.5 打开 SFTP 会话（贯穿整个菜单循环复用，避免反复开 channel 触发远端限制）
  let sftp: SFTPWrapper;
  try {
    sftp = await openSftpSession(client);
  } catch (err) {
    console.error(
      `[err] 打开 SFTP 会话失败: ${err instanceof Error ? err.message : err}`
    );
    sshDisconnect(client);
    return;
  }

  // 3. 远端会话（共享菜单动作经由 McpcfgSession 注入远端差异）
  let endpoint: WindowsEndpoint | null = null;
  const resolveCtx: ResolveCtx = {
    getHome: () => getRemoteHome(client),
    askProjectPath,
  };
  const session: McpcfgSession = {
    io: createSftpFileIO(sftp),
    resolveCtx,
    definitionLabel: "桥接定义",
    async beforeConfigure() {
      endpoint = await collectWindowsEndpoint();
      if (!endpoint) {
        logDetail("    未检测到本机可用 IPv4 地址，无法生成桥接配置");
        logDetail("    请确认网络连接正常后重试");
        return false;
      }
      logDetail(`    Windows 用户名: ${endpoint.sshUser}`);
      logDetail(`    Windows 主 IP: ${endpoint.primaryIp}`);
      logDetail(`    bat 路径:      ${endpoint.batPath}`);
      return true;
    },
    async beforeCheck() {
      // 诊断允许无可用 IP（仅展示不写入），用占位端点构造桥接定义
      endpoint = await collectWindowsEndpoint();
    },
    buildBridge() {
      return buildBridgeServer(
        endpoint?.sshUser ?? "(unknown)",
        endpoint?.primaryIp ?? "(unknown)",
        endpoint?.batPath ?? "(unknown)"
      );
    },
    texts: {
      configure: "配置 MCP 桥接 ...",
      check: "查看远端 MCP 配置状态（只读诊断）",
      remove: "删除 MCP 桥接配置 ...",
      written: "写入的桥接定义",
    },
  };

  // 4. 共享菜单循环（配置 / 查看 / 删除 / 退出）
  // 锁定 stdin raw 与退出清理由 runMcpcfgMenu 负责；退出后关闭 SFTP、断开 SSH
  try {
    await runMcpcfgMenu(
      {
        bannerTitle: "embedded-mcp-toolkit mcpcfg remote",
        menuMessage: "远程 MCP 配置",
        configureLabel: "配置 MCP 桥接",
        checkLabel: "查看远端当前 MCP 配置状态（只读）",
        removeLabel: "删除已配置的 MCP",
      },
      {
        onConfigure: () => runConfigure(session),
        onCheck: () => runCheckStatus(session),
        onRemove: () => runRemove(session),
      }
    );
  } finally {
    // runMcpcfgMenu 内部已恢复终端 cooked 模式；再关 SFTP 会话、断开 SSH 连接
    closeSftpSession(sftp);
    sshDisconnect(client);
  }
}
