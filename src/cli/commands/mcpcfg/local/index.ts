/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : index.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: mcpcfg local 子命令入口 —— 本机各客户端 MCP 配置（fs 直写）
 *
 * 流程：探测 remote-start-mcp.bat → 组装本地会话（本地 fs IO、os.homedir
 * 落点上下文、cmd /c 或 DSH 直启 bat 的启动定义）→ 共享菜单循环（配置 /
 * 查看 / 删除）。与 remote/index.ts（SSH + SFTP）对偶：本子命令全程本机
 * 文件操作，无网络环节。
 * ======================================================
 */

import { existsSync } from "fs";
import { homedir } from "os";
import { resolve } from "path";
import { isCancel, select, text } from "@clack/prompts";

import type { McpcfgOptions, ResolveCtx, Target } from "../types.js";
import {
  buildLocalBridge,
  buildLocalDshBridge,
  detectBatCandidates,
} from "./bridge.js";
import { localFileIO } from "./io.js";
import { runMcpcfgMenu } from "../menu.js";
import {
  runCheckStatus,
  runConfigure,
  runRemove,
  type McpcfgSession,
} from "../operations.js";
import { logDetail } from "../../../shared/cli-helpers.js";

// ============================================================
// bat 探测
// ============================================================

/**
 * @brief 探测并确定 remote-start-mcp.bat 的绝对路径
 * @details 多个候选时让用户选择；无候选时允许手输路径（校验存在），并提示
 *          先在工具包项目运行 init 生成。
 * @returns bat 绝对路径；用户取消或始终未确定返回 null
 */
async function detectBatPath(): Promise<string | null> {
  const candidates = detectBatCandidates(process.argv[1], process.cwd());

  if (candidates.length === 1) {
    logDetail(`    已定位 remote-start-mcp.bat: ${candidates[0]}`);
    return candidates[0];
  }

  if (candidates.length > 1) {
    const picked = await select<string>({
      message: "发现多个 remote-start-mcp.bat，选择要使用的脚本",
      options: candidates.map((p) => ({ value: p, label: p })),
    });
    if (isCancel(picked)) {
      logDetail("    已取消");
      return null;
    }
    return picked;
  }

  // 无候选：允许手输（校验存在），或放弃
  logDetail("    未自动找到 remote-start-mcp.bat");
  const manual = await text({
    message: "手动输入 remote-start-mcp.bat 绝对路径（留空放弃）",
    placeholder: "如 E:\\AI\\embedded-mcp-toolkit\\remote-start-mcp.bat",
  });
  if (isCancel(manual)) {
    logDetail("    已取消");
    return null;
  }
  const input = (manual ?? "").trim();
  if (!input) {
    logDetail("    未提供 bat 路径，放弃");
    return null;
  }
  const abs = resolve(input);
  if (!existsSync(abs)) {
    logDetail(`    文件不存在: ${abs}`);
    logDetail(
      "    提示: 请先在工具包项目运行 init（或 npm run cmd:init）生成 remote-start-mcp.bat"
    );
    return null;
  }
  return abs;
}

// ============================================================
// 本机落点解析上下文
// ============================================================

/**
 * @brief 交互式输入本机项目目录
 * @details 要求目录已存在（AI 客户端将在该项目内运行）；不存在时提示后返回 null。
 * @returns 项目绝对路径；用户取消、为空或目录不存在返回 null
 */
async function askProjectPath(): Promise<string | null> {
  const projRaw = await text({
    message: "项目目录（本机 Windows，绝对路径）",
    placeholder: "如 E:\\works\\my-project",
  });
  if (isCancel(projRaw)) {
    logDetail("    已取消");
    return null;
  }
  const projectPath = resolve((projRaw ?? "").trim());
  if (!projectPath || projectPath === resolve(projectPath, "..")) {
    logDetail("    项目路径为空");
    return null;
  }
  if (!existsSync(projectPath)) {
    logDetail(`    目录不存在: ${projectPath}`);
    logDetail("    请先创建项目目录后重试");
    return null;
  }
  return projectPath;
}

// ============================================================
// 启动定义选择
// ============================================================

/** @brief 目标落点是否含 DSH 全局管理落点（需用直启 bat 的本地启动定义） */
function isDshManagerTarget(target: Target): boolean {
  return target.files.some((file) => file.kind === "dsh-manager");
}

// ============================================================
// 子命令入口
// ============================================================

/**
 * @brief mcpcfg local 子命令入口
 * @details 执行流程：探测 remote-start-mcp.bat 绝对路径（找不到且用户未手输
 *          有效路径则中止）→ 组装本地会话 → 交互式菜单循环。本子命令全程
 *          本机文件操作，无网络环节；server 统一为 `cmd /c <bat 绝对路径>`
 *          （DSH 全局直写 bat 路径），cwd 与环境变量由 bat 持有（env 单一事实来源）。
 * @param opts 子命令选项（本期为空，预留扩展）
 */
export async function runLocalMcpConfig(opts: McpcfgOptions): Promise<void> {
  void opts;

  // 1. 探测 bat（找不到且用户未手输有效路径则中止）
  const batPath = await detectBatPath();
  if (!batPath) {
    return;
  }

  // 2. 本地会话（共享菜单动作经由 McpcfgSession 注入本机差异）
  const resolveCtx: ResolveCtx = {
    getHome: async () => homedir(),
    askProjectPath,
  };
  const session: McpcfgSession = {
    io: localFileIO,
    resolveCtx,
    definitionLabel: "本地启动定义",
    buildBridge: (target) =>
      isDshManagerTarget(target)
        ? buildLocalDshBridge(batPath)
        : buildLocalBridge(batPath),
    announceConfigure: (target) => {
      logDetail(`    bat 路径: ${batPath}`);
      logDetail(
        isDshManagerTarget(target)
          ? "    启动方式: 直接执行 <bat>（DSH 全局 mcp-manager.json 的 command）"
          : "    启动方式: cmd /c <bat>（cwd 与环境变量由 bat 统一持有）"
      );
    },
    texts: {
      configure: "配置本地 MCP ...",
      check: "查看本地 MCP 配置状态（只读诊断）",
      remove: "删除本地 MCP 配置 ...",
      written: "写入的本地启动定义",
    },
  };

  // 3. 共享菜单循环（配置 / 查看 / 删除 / 退出）
  await runMcpcfgMenu(
    {
      bannerTitle: "embedded-mcp-toolkit mcpcfg local",
      bannerDetail: `    bat: ${resolve(batPath)}`,
      menuMessage: "本地 MCP 配置",
      configureLabel: "配置本地 MCP",
      checkLabel: "查看本地当前 MCP 配置状态（只读）",
      removeLabel: "删除已配置的 MCP",
    },
    {
      onConfigure: () => runConfigure(session),
      onCheck: () => runCheckStatus(session),
      onRemove: () => runRemove(session),
    }
  );
}
