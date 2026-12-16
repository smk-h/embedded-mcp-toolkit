/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : menu.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: 共享主菜单循环 —— banner、主菜单、动作分发与终端 raw 管理
 *
 * local / remote 两个子命令共用同一套菜单循环骨架（banner + select 菜单 +
 * Enter 回菜单 / q 退出 + lockStdinRaw 保护），差异只在标题与选项文案，由
 * 子命令入口通过 McpcfgMenuOptions 传入；动作实现见 operations.ts。
 * ======================================================
 */

import { isCancel, select } from "@clack/prompts";

import {
  MENU_CHECK,
  MENU_CONFIGURE,
  MENU_EXIT,
  MENU_REMOVE,
  type MenuChoice,
} from "./types.js";
import {
  clearScreen,
  lockStdinRaw,
  logDetail,
  pauseForMenu,
  unlockStdinRaw,
} from "../../shared/cli-helpers.js";

/** @brief 菜单标题与选项文案（两端差异由子命令入口传入） */
export interface McpcfgMenuOptions {
  /** banner 标题（如 "embedded-mcp-toolkit mcpcfg local"） */
  bannerTitle: string;
  /** banner 下方附加行（如本地 bat 路径） */
  bannerDetail?: string;
  /** 主菜单提示语 */
  menuMessage: string;
  /** 配置项文案（不含序号） */
  configureLabel: string;
  /** 查看项文案（不含序号） */
  checkLabel: string;
  /** 删除项文案（不含序号） */
  removeLabel: string;
}

/** @brief 三个菜单动作回调 */
export interface McpcfgMenuActions {
  onConfigure(): Promise<void>;
  onCheck(): Promise<void>;
  onRemove(): Promise<void>;
}

/** @brief 打印命令 banner */
function printBanner(options: McpcfgMenuOptions): void {
  console.log("==================================");
  console.log(`  ${options.bannerTitle}`);
  console.log("==================================");
}

/**
 * @brief 显示主菜单并等待用户选择
 * @returns 选中的菜单 value；用户取消（Ctrl+C）返回 null
 */
async function mainMenu(
  options: McpcfgMenuOptions
): Promise<MenuChoice | null> {
  const choice = await select<MenuChoice>({
    message: options.menuMessage,
    options: [
      {
        value: MENU_CONFIGURE,
        label: `[${MENU_CONFIGURE}] ${options.configureLabel}`,
      },
      {
        value: MENU_CHECK,
        label: `[${MENU_CHECK}] ${options.checkLabel}`,
      },
      {
        value: MENU_REMOVE,
        label: `[${MENU_REMOVE}] ${options.removeLabel}`,
      },
      { value: MENU_EXIT, label: `[${MENU_EXIT}] 退出` },
    ],
  });
  if (isCancel(choice)) {
    return null;
  }
  return choice;
}

/**
 * @brief 运行 mcpcfg 交互式菜单循环
 * @details 锁定 stdin raw（规避 Windows ConPTY 下 clack 取消/提交后
 *          setRawMode(false) 破坏后续 raw 读取、导致下一轮菜单吞键卡死的
 *          bug，详见 lockStdinRaw JSDoc），循环展示菜单并分发配置/查看/删除
 *          动作；动作执行完毕按 Enter 回菜单、按 q 退出。
 * @param options 菜单标题与选项文案
 * @param actions 三个菜单动作
 */
export async function runMcpcfgMenu(
  options: McpcfgMenuOptions,
  actions: McpcfgMenuActions
): Promise<void> {
  lockStdinRaw();
  try {
    while (true) {
      clearScreen();
      printBanner(options);
      if (options.bannerDetail) {
        logDetail(options.bannerDetail);
      }
      const choice = await mainMenu(options);

      if (choice === null || choice === MENU_EXIT) {
        logDetail("    再见");
        return;
      }

      switch (choice) {
        case MENU_CONFIGURE:
          await actions.onConfigure();
          break;
        case MENU_CHECK:
          await actions.onCheck();
          break;
        case MENU_REMOVE:
          await actions.onRemove();
          break;
        default:
          // clack select 只会返回已定义的 value，保留兜底分支防扩展遗漏
          break;
      }

      // step 执行完毕：按 Enter 回菜单，按 q 退出
      if (await pauseForMenu()) {
        logDetail("    再见");
        return;
      }
    }
  } finally {
    // 恢复终端 cooked 模式
    unlockStdinRaw();
  }
}
