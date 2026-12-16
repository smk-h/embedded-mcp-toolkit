/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : operations.ts
 * Author     : sumu
 * Date       : 2026/12/16
 * Version    : x.x.x
 * Description: 业务流程 —— 落点路由交互与配置 / 删除 / 只读诊断三个菜单动作
 *
 * 两个子命令（local / remote）共用同一套骨架，差异由 McpcfgSession 注入：
 *   - io           落点文件读写适配（本地 fs / 远端 SFTP）
 *   - resolveCtx   落点解析上下文（家目录 / 项目路径交互）
 *   - buildBridge  按落点构造本次启动定义（本地 cmd / bat 直启、远端 ssh 桥接）
 *   - 文案与前置钩子（远端采集 Windows 端点、本地展示 bat 路径/启动方式）
 * 三个动作的期望状态差异：
 *   - 配置：{ present: true, bridge }，写入前做一致性比对，读取异常即中止
 *   - 删除：{ present: false }，不做一致性比对（只按 key 名移除）
 *   - 诊断：只展示现状，不应用任何改动
 * ======================================================
 */

import { confirm, isCancel, log, select } from "@clack/prompts";

import {
  type BridgeServer,
  type DesiredState,
  type McpClient,
  type ResolveCtx,
  type Scope,
  type Target,
  type TargetFile,
} from "./types.js";
import {
  type TargetFileIO,
  commitTargetFile,
  readTargetStatus,
} from "./file-ops.js";
import {
  CLIENTS,
  CLIENT_ENTRIES,
  resolveTargets,
  supportedScopes,
  type ClientSpec,
} from "./targets.js";
import { logDetail } from "../../shared/cli-helpers.js";

// ============================================================
// 落点路由交互
// ============================================================

/** @brief 项目范围在范围菜单中的固定文案 */
const PROJECT_SCOPE_LABEL = "项目（指定项目路径）";

/**
 * @brief 交互式选择客户端类型
 * @returns 客户端 id 与其落点数据；用户取消返回 null
 */
async function selectClient(): Promise<[McpClient, ClientSpec] | null> {
  const clientId = await select<McpClient>({
    message: "选择客户端类型",
    options: CLIENT_ENTRIES.map(([id, spec]) => ({
      value: id,
      label: spec.label,
    })),
  });
  if (isCancel(clientId)) {
    logDetail("    已取消");
    return null;
  }
  return [clientId, CLIENTS[clientId]];
}

/**
 * @brief 交互式解析配置范围
 * @details 单范围客户端（如 zcode）不询问，直接采用该范围。
 * @returns 选中的范围；用户取消返回 null
 */
async function selectScope(spec: ClientSpec): Promise<Scope | null> {
  const scopes = supportedScopes(spec);
  if (scopes.length === 1) {
    return scopes[0];
  }
  const scope = await select<Scope>({
    message: "选择配置范围",
    options: scopes.map((value) => ({
      value,
      label:
        value === "global"
          ? (spec.globalScopeLabel ?? "全局")
          : PROJECT_SCOPE_LABEL,
    })),
  });
  if (isCancel(scope)) {
    logDetail("    已取消");
    return null;
  }
  return scope;
}

/**
 * @brief 交互式选择客户端类型与配置范围，解析出本次要写的落点
 * @details 流程：选客户端 → 解析范围 → 展开落点模板（~ 取 resolveCtx.getHome）。
 *          各客户端的落点与 server 形态见 targets.ts 的 CLIENTS 数据表。
 * @param resolveCtx 落点解析上下文（家目录 / 项目路径来源）
 * @returns 配置目标；用户取消返回 null
 */
export async function askTarget(
  resolveCtx: ResolveCtx
): Promise<Target | null> {
  const picked = await selectClient();
  if (!picked) return null;
  const [clientId, spec] = picked;

  const scope = await selectScope(spec);
  if (!scope) return null;

  const files = await resolveTargets(resolveCtx, clientId, scope);
  if (!files) return null;

  return { client: clientId, files };
}

// ============================================================
// 共用展示与应用骨架
// ============================================================

/** @brief 统一的错误消息文本 */
function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** @brief 压缩展示现有 server 对象的关键字段（command + args） */
function compactServer(existing: Record<string, unknown>): string {
  return JSON.stringify({ command: existing.command, args: existing.args });
}

/**
 * @brief 逐落点展示当前状态
 * @param io              落点文件 IO 适配器
 * @param files           落点列表
 * @param bridge          本次启动定义；null 表示只展示存在性、不比对（删除场景）
 * @param definitionLabel 不一致说明中的「定义」称谓
 * @returns 是否存在状态读取错误（配置流程据此中止）
 */
async function reportCurrentStatus(
  io: TargetFileIO,
  files: TargetFile[],
  bridge: BridgeServer | null,
  definitionLabel: string
): Promise<boolean> {
  log.info("当前状态");
  let hasError = false;
  for (const file of files) {
    logDetail(`    [${file.label}]`);
    logDetail(`        路径: ${file.remotePath}`);
    try {
      const state = await readTargetStatus(io, file, bridge, definitionLabel);
      logDetail(`        状态: ${state.detail}`);
      if (state.existing) {
        logDetail(`        现有: ${compactServer(state.existing)}`);
      }
    } catch (err) {
      logDetail(`        状态读取失败: ${errText(err)}`);
      hasError = true;
    }
  }
  return hasError;
}

/** @brief 提交阶段的三段文案（写入/删除共用，仅措辞不同） */
interface CommitVerbs {
  ok: string;
  skip: string;
  fail: string;
}

/**
 * @brief 逐落点提交期望状态并回显结果
 * @details 单落点失败不中断其余落点（多个落点部分成功时保留成功部分）。
 */
async function commitAndReport(
  io: TargetFileIO,
  files: TargetFile[],
  desired: DesiredState,
  verbs: CommitVerbs
): Promise<void> {
  for (const file of files) {
    try {
      const written = await commitTargetFile(io, file, desired);
      logDetail(
        `    [${file.label}] ${written ? verbs.ok : verbs.skip}: ${file.remotePath}`
      );
    } catch (err) {
      logDetail(`    [${file.label}] ${verbs.fail}: ${errText(err)}`);
    }
  }
}

// ============================================================
// 子命令会话与三个菜单动作
// ============================================================

/**
 * @brief mcpcfg 子命令运行期会话
 * @details 把两个子命令的差异（IO、落点解析上下文、启动定义构造、文案）收敛到
 *          本接口，配置/查看/删除三个菜单动作与落点路由由本文件统一实现。
 */
export interface McpcfgSession {
  /** 落点文件读写适配（本地 fs / 远端 SFTP） */
  io: TargetFileIO;
  /** 落点解析上下文（家目录 / 项目路径） */
  resolveCtx: ResolveCtx;
  /** 状态不一致说明中的「定义」称谓（本地启动定义 / 桥接定义） */
  definitionLabel: string;
  /** 配置动作前置准备（选落点前；返回 false 表示中止，如远端无可用 IP） */
  beforeConfigure?(): Promise<boolean>;
  /** 只读诊断前置准备（选落点前；远端采集端点，失败允许占位兜底） */
  beforeCheck?(): Promise<void>;
  /** 按已选落点构造本次启动定义 */
  buildBridge(target: Target): BridgeServer;
  /** 配置动作中、构造 bridge 后展示本次启动信息（本地 bat 路径 / 启动方式） */
  announceConfigure?(target: Target, bridge: BridgeServer): void;
  /** 动作日志文案 */
  texts: {
    configure: string;
    check: string;
    remove: string;
    written: string;
  };
}

/**
 * @brief 配置 MCP（主菜单 1）
 * @details 前置准备 → 路由落点 → 构造启动定义 → 展示状态 → 确认 → 写入 → 回显。
 */
export async function runConfigure(session: McpcfgSession): Promise<void> {
  log.info(session.texts.configure);
  if (session.beforeConfigure && !(await session.beforeConfigure())) {
    return;
  }

  // 路由落点
  const target = await askTarget(session.resolveCtx);
  if (!target) return;

  // 本次启动定义（与落点相关：本地 DSH 全局直启 bat，其余 cmd /c；远端 ssh 桥接）
  const bridge = session.buildBridge(target);
  session.announceConfigure?.(target, bridge);

  // 展示各落点当前状态；任一落点读取异常则中止（避免对未知现状盲目覆盖）
  if (
    await reportCurrentStatus(
      session.io,
      target.files,
      bridge,
      session.definitionLabel
    )
  ) {
    logDetail("    存在状态读取异常，已中止");
    return;
  }

  // 确认
  const ok = await confirm({
    message: "确认写入以上配置?",
    active: "确认写入",
    inactive: "取消",
    initialValue: true,
  });
  if (isCancel(ok) || !ok) {
    logDetail("    已取消");
    return;
  }

  // 写入各落点
  log.info("写入配置 ...");
  await commitAndReport(
    session.io,
    target.files,
    { present: true, bridge },
    { ok: "已写入", skip: "无需改动", fail: "写入失败" }
  );

  // 回显最终关键字段
  log.info(session.texts.written);
  const firstServer = target.files.find(
    (file) => file.kind === "server" || file.kind === "dsh-manager"
  );
  if (firstServer) {
    logDetail(`    ${JSON.stringify(firstServer.slot.render(bridge))}`);
  }
  log.success("配置完成");
  logDetail(
    "    需重启对应 client（claude/zcode/opencode/dsh/codebuddy）使配置生效"
  );
}

/**
 * @brief 删除已配置的 MCP（主菜单 3）
 * @details 路由落点 → 展示存在性 → 确认 → 从落点移除 embedded-board → 回显。
 *          删除只关心"是否已配置"（不传 bridge、不做一致性比对）；文件不存在或
 *          无该项时提示"无需删除"而非报错。
 */
export async function runRemove(session: McpcfgSession): Promise<void> {
  log.info(session.texts.remove);

  const target = await askTarget(session.resolveCtx);
  if (!target) return;

  // 展示现状（bridge 传 null：仅存在性，不做一致性比对）
  await reportCurrentStatus(
    session.io,
    target.files,
    null,
    session.definitionLabel
  );

  // 确认（默认不删，防误触）
  const ok = await confirm({
    message: "确认删除 embedded-board 配置?",
    active: "确认删除",
    inactive: "取消",
    initialValue: false,
  });
  if (isCancel(ok) || !ok) {
    logDetail("    已取消");
    return;
  }

  log.info("移除配置 ...");
  await commitAndReport(
    session.io,
    target.files,
    { present: false },
    { ok: "已移除", skip: "无需删除（未配置）", fail: "删除失败" }
  );
  log.success("删除完成");
}

/**
 * @brief 只读诊断：查看目标落点状态（主菜单 2）
 * @details 路由落点后只读取并展示状态，不修改任何文件。
 */
export async function runCheckStatus(session: McpcfgSession): Promise<void> {
  log.info(session.texts.check);
  if (session.beforeCheck) {
    await session.beforeCheck();
  }

  const target = await askTarget(session.resolveCtx);
  if (!target) return;

  const bridge = session.buildBridge(target);
  await reportCurrentStatus(
    session.io,
    target.files,
    bridge,
    session.definitionLabel
  );
  logDetail("    提示: 仅展示状态，未修改任何文件");
}
