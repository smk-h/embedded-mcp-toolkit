/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : io.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: SFTP 版落点文件 IO 适配（TargetFileIO 实现）
 *
 * 把 sftp.ts 的远端文件原语包装成与本地 local/io.ts 同形的 TargetFileIO，
 * 供共享 file-ops.ts 的现状判定与事务提交直接复用；SFTP 会话句柄贯穿整个
 * 菜单循环复用，避免反复开 channel 触发远端 sshd 的会话/通道限制。
 * ======================================================
 */

import { type SFTPWrapper } from "ssh2";

import type { TargetFileIO } from "../file-ops.js";
import { sftpBackup, sftpReadText, sftpWriteText } from "./sftp.js";

/**
 * @brief 基于已打开 SFTP 会话构造落点文件 IO 适配器
 * @param sftp 贯穿整个菜单循环复用的 SFTP 会话句柄
 * @returns TargetFileIO 实现（readText/writeText/backup 转调 sftp.ts）
 */
export function createSftpFileIO(sftp: SFTPWrapper): TargetFileIO {
  return {
    readText: (path) => sftpReadText(sftp, path),
    writeText: (path, content) => sftpWriteText(sftp, path, content),
    backup: async (path) => {
      await sftpBackup(sftp, path);
    },
  };
}
