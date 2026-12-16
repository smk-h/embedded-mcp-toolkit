/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : index.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: mcpcfg 命令聚合 —— 本地 / 远程 MCP 配置子命令树注册
 *
 * mcpcfg 命名空间下全部子命令的 commander 接线点：父命令定义与 local / remote
 * 的注册集中于此，子命令入口模块（local/、remote/）保持不依赖 commander。
 * 共享领域模型见 types.ts，落点数据表见 targets.ts，菜单与动作见 menu.ts /
 * operations.ts，落点文件操作见 file-ops.ts（本地 / 远端 IO 适配见 local/io.ts、
 * remote/io.ts）。
 * ======================================================
 */

import { Command } from "commander";

import { runLocalMcpConfig } from "./local/index.js";
import { runRemoteMcpConfig } from "./remote/index.js";

/**
 * @brief 注册 mcpcfg MCP 配置命令树
 *
 * 聚合「配置各 AI 客户端（claude/zcode/opencode/dsh/codebuddy）的 MCP 接入」
 * 两个子命令：
 *   - local  ：为本机（Windows）其它项目目录生成本地 MCP 配置（fs 直写）
 *   - remote ：登录远程 Linux，通过 SFTP 在远端写 MCP 桥接配置
 * 父命令本身无 .action()，仅作为命名空间（mcpcfg --help 查看子命令）。
 *
 * @par 子命令类型 父命令（无 .action()）—— 仅聚合子命令，直接运行显示帮助。
 *
 * @param program 根 commander 程序实例
 */
export function registerMcpcfgCommand(program: Command): void {
  const mcpcfgCommand = program
    .command("mcpcfg")
    .description("配置各 AI 客户端的 MCP 接入（本地 / 远程子命令）");

  /**
   * @brief 本地 MCP 配置子命令
   * @details 探测 remote-start-mcp.bat 绝对路径（包根 / exe 目录 / cwd 三候选，
   *          未命中可手输），为九类客户端落点生成 `cmd /c <bat>` 启动定义
   *          （DSH 全局直写 bat 路径），支持配置 / 查看 / 删除；本机 fs 直写，
   *          带 .bak 备份与回滚。
   *
   * @par 子命令类型 mcpcfg 下的二级内联命令 —— 通过 .action() 在同一进程内执行回调。
   *
   * @example
   * embedded-mcp-toolkit mcpcfg local
   */
  mcpcfgCommand
    .command("local")
    .description(
      "为本机其它项目目录生成 claude/zcode/opencode/dsh/codebuddy 的本地 MCP 配置（交互式菜单）"
    )
    .action(() => {
      runLocalMcpConfig({});
    });

  /**
   * @brief 远程 MCP 桥接配置子命令
   * @details 从本机 SSH 登录远程 Linux 服务器（交互输入地址+密码），通过 SFTP
   *          在远端配置各客户端九类落点（ssh 转发到本机的 remote-start-mcp.bat），
   *          支持配置 / 查看 / 删除；远端无需预装 node。
   *
   * @par 子命令类型 mcpcfg 下的二级内联命令 —— 通过 .action() 在同一进程内执行回调。
   *
   * @example
   * embedded-mcp-toolkit mcpcfg remote
   */
  mcpcfgCommand
    .command("remote")
    .description(
      "登录远程 Linux 配置 claude/zcode/opencode/dsh/codebuddy 的 MCP 桥接（交互式菜单）"
    )
    .action(() => {
      runRemoteMcpConfig({});
    });
}
