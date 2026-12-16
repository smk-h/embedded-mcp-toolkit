/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : dsh-manager.ts
 * Author     : sumu
 * Date       : 2026/12/15
 * Version    : x.x.x
 * Description: DSH 全局 MCP 配置（dsh-smkit 插件管理的 ~/.dsh/mcp-manager.json）读写纯函数
 *
 * DSH 全局 MCP 由 dsh-smkit 插件统一管理（与设置页「全局」作用域同一份状态，
 * 不走 cordis.patch.yml 的插件行）。状态文件 ~/.dsh/mcp-manager.json 形态：
 *
 *   {
 *     "servers": [
 *       {
 *         "id": "0KRWlfnymFA",
 *         "name": "embedded-mcp-toolkit",
 *         "type": "stdio",
 *         "command": "...",
 *         "args": [ ... ],
 *         "env": {}
 *       }
 *     ],
 *     "workspaceTokens": {},
 *     "onDemandToolInjection": false,
 *     "debugPageEnabled": false
 *   }
 *
 * 本文件只做纯逻辑（解析/判定/应用），不碰 IO：
 *   - createDshManagerState   插件默认状态（新文件时初始化）
 *   - parseDshManagerDoc      JSON → 状态对象（顶层非对象 / servers 非数组抛错）
 *   - readDshManagerStatus    现状判定（与 JSON 版同一套五态语义）
 *   - applyDshManagerDesired  在状态对象上应用期望状态（写入/覆盖/移除）
 *   - dshManagerSlot          落点形态工厂（render / matches）
 * 其余顶层字段（workspaceTokens / autoReconnect 等）与其它 server 条目原样保留；
 * 覆盖已有条目时保留其 id（插件运行时按 id 定位连接）。
 * ======================================================
 */

import { randomBytes } from "node:crypto";

import {
  type BridgeServer,
  type DesiredState,
  type DshManagerSlot,
  type DshManagerTargetFile,
  type StatusResult,
} from "./types.js";

/** @brief 全局条目 name（同时是模型可见工具前缀 mcp__<name>__*） */
export const DSH_MANAGER_SERVER_NAME = "embedded-mcp-toolkit";

/** @brief 判断值是否为普通对象（非 null、非数组） */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @brief 生成新条目 id（与 dsh-smkit newServerId 一致：8 字节随机 base64url，11 字符） */
function newServerId(): string {
  return randomBytes(8).toString("base64url");
}

// ============================================================
// 形态工厂（落点自带 render / matches）
// ============================================================

/**
 * @brief 构造 DSH 全局管理（mcp-manager.json）的写入槽
 * @details 写入的 server 条目形如：
 *          { id, name: 'embedded-mcp-toolkit', type: 'stdio', command, args, env: {} }。
 *          render 直接采用 bridge 的 command/args（本地命令直启 bat、远端命令为 ssh），
 *          id 传入已有条目的值时复用之，缺省生成新 id。
 * @returns DSH 全局写入槽
 */
export function dshManagerSlot(): DshManagerSlot {
  return {
    serverName: DSH_MANAGER_SERVER_NAME,
    render: (bridge, id) => ({
      id: id ?? newServerId(),
      name: DSH_MANAGER_SERVER_NAME,
      type: "stdio",
      command: bridge.command,
      args: [...bridge.args],
      env: {},
    }),
    matches: (existing, bridge) => {
      if (existing.type !== "stdio") return false;
      if (existing.command !== bridge.command) return false;
      const args = existing.args;
      if (!Array.isArray(args) || args.length !== bridge.args.length) {
        return false;
      }
      return bridge.args.every((value, index) => args[index] === value);
    },
  };
}

// ============================================================
// 状态文档解析 / 条目查找 / 状态判定 / 期望应用
// ============================================================

/**
 * @brief 构造新的 DSH 全局状态对象（与 dsh-smkit loadState 默认值一致）
 * @returns 默认状态对象（servers 为空，其余插件字段取默认值）
 */
export function createDshManagerState(): Record<string, unknown> {
  return {
    servers: [],
    workspaceTokens: {},
    onDemandToolInjection: false,
    debugPageEnabled: false,
  };
}

/**
 * @brief 解析 mcp-manager.json 为状态对象
 * @details 顶层必须是 JSON 对象；`servers` 缺省视为空（由应用阶段补齐），
 *          存在时必须为数组。其余字段原样保留。
 * @param raw 文件原文
 * @returns 状态对象（原地可修改）
 * @throws JSON 解析失败、顶层不是对象或 servers 不是数组时抛出
 */
export function parseDshManagerDoc(raw: string): Record<string, unknown> {
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `JSON 解析失败: ${err instanceof Error ? err.message : err}`,
      { cause: err }
    );
  }
  if (!isRecord(doc)) {
    throw new Error("顶层不是 JSON 对象");
  }
  if (doc.servers !== undefined && !Array.isArray(doc.servers)) {
    throw new Error("servers 不是数组");
  }
  return doc;
}

/**
 * @brief 在状态对象中按 name 查找全局 server 条目（返回条目引用）
 * @param doc        状态对象
 * @param serverName 条目 name（嵌入 embedded-mcp-toolkit）
 * @returns 找到的条目对象；未找到或 servers 缺失返回 null
 */
export function findDshManagerEntry(
  doc: Record<string, unknown>,
  serverName: string
): Record<string, unknown> | null {
  if (!Array.isArray(doc.servers)) return null;
  for (const entry of doc.servers) {
    if (isRecord(entry) && entry.name === serverName) return entry;
  }
  return null;
}

/**
 * @brief 读取 DSH 全局落点的当前状态（与 JSON 版同一套五态语义）
 * @param doc    已解析的状态对象
 * @param file   落点描述符
 * @param bridge 本次启动定义；null 表示只做存在性判定、不比对（删除场景）
 * @returns 状态读取结果
 */
export function readDshManagerStatus(
  doc: Record<string, unknown>,
  file: DshManagerTargetFile,
  bridge: BridgeServer | null
): StatusResult {
  const entry = findDshManagerEntry(doc, file.slot.serverName);
  if (!entry) {
    return { status: "absent", detail: `未配置 ${file.slot.serverName}` };
  }
  if (!bridge) {
    return { status: "present", detail: "已配置", existing: entry };
  }
  if (file.slot.matches(entry, bridge)) {
    return { status: "consistent", detail: "已配置且一致", existing: entry };
  }
  return {
    status: "inconsistent",
    detail: "已配置但 command/args 与当前启动定义不一致（将覆盖更新）",
    existing: entry,
  };
}

/**
 * @brief 在状态对象上应用期望状态（写入/覆盖/移除）
 * @details 定位键为条目 name：
 *          - 写入：已存在同 name 条目 → 原位覆盖并保留原 id（非空字符串），
 *            否则视为新条目生成新 id；servers 缺失时自动补空数组
 *          - 删除：从 servers 数组移除同名条目；未命中返回 false
 *          顶层其它字段与其它 server 条目原样保留。
 * @param doc     已解析的状态对象（原地修改）
 * @param file    落点描述符
 * @param desired 期望状态
 * @returns 是否产生了实际改动（写入存在则总是 true；删除未命中返回 false）
 */
export function applyDshManagerDesired(
  doc: Record<string, unknown>,
  file: DshManagerTargetFile,
  desired: DesiredState
): boolean {
  if (desired.present) {
    let servers: unknown[];
    if (Array.isArray(doc.servers)) {
      servers = doc.servers;
    } else {
      servers = [];
      doc.servers = servers;
    }
    for (let i = 0; i < servers.length; i++) {
      const current = servers[i];
      if (isRecord(current) && current.name === file.slot.serverName) {
        // 原位覆盖并保留原 id（插件运行时按 id 定位连接）
        const id =
          typeof current.id === "string" && current.id ? current.id : undefined;
        servers[i] = file.slot.render(desired.bridge, id);
        return true;
      }
    }
    servers.push(file.slot.render(desired.bridge));
    return true;
  }

  const servers = doc.servers;
  if (!Array.isArray(servers)) return false;
  const remaining = servers.filter(
    (entry: unknown) =>
      !(isRecord(entry) && entry.name === file.slot.serverName)
  );
  if (remaining.length === servers.length) return false;
  doc.servers = remaining;
  return true;
}
