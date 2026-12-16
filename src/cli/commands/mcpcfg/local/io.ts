/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : io.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: 本地 fs 版落点文件 IO 适配（TargetFileIO 实现）
 *
 * 与远端 SFTP 版（remote/io.ts）对偶：
 *   - readText   不存在返回 {exists:false}；存在读全文
 *   - writeText  写前按需 mkdir 落点父目录（.claude/.zcode/.dsh 等在目标项目
 *                可能尚不存在，本地 fs 不会像 SFTP 那样自动递归建目录）
 *   - backup     同盘 copyFileSync 备份为 .bak（已存在 .bak 或原文件不存在时跳过）
 * ======================================================
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "fs";
import { dirname } from "path";

import type { TargetFileIO } from "../file-ops.js";

/** @brief 本地 fs 版落点文件 IO（无连接状态，全局单例） */
export const localFileIO: TargetFileIO = {
  async readText(path) {
    if (!existsSync(path)) {
      return { exists: false };
    }
    return { exists: true, content: readFileSync(path, "utf-8") };
  },

  async writeText(path, content) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, "utf-8");
  },

  async backup(path) {
    if (existsSync(path) && !existsSync(path + ".bak")) {
      copyFileSync(path, path + ".bak");
    }
  },
};
