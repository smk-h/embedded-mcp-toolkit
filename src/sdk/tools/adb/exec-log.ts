/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : exec-log.ts
 * Author     : sumu
 * Date       : 2026/11/27
 * Version    : x.x.x
 * Description: ADB 一次性命令事务块落盘日志
 *
 *   交互式会话的原始输出靠 FileLogger（挂在 shell 实例、open 时启用），
 *   一次性命令（adb_exec 等）没有会话挂靠点，输出过了终端就丢了。
 *   本模块为 adb 的一次性命令提供自带的落盘能力：
 *     - 每次调用写一个完整事务块（命令行 + 完整结果 + 耗时/退出码摘要），
 *       结构对齐业务日志的 ┌─/└─ 调用边界风格
 *     - 目录：{LOG_DIR ?? "./log"}/local/{YYYY-MM-DD}/
 *       文件名：{YYYY-MM-DD_HHMMSS}-{channel}.log
 *       （秒级时间戳不足以区分同目录的不同通道，故文件名带通道名）
 *     - 启用条件与业务日志同口径：LOG_SAVE 为 "1"/"true"
 *     - 单文件写满 LOG_MAX_SIZE_MB（默认 10MB）后整块滚动到 _001/_002…，
 *       不把一个调用块拆到两个文件里
 *     - 每行带 [YYYY-MM-DD HH:mm:ss] 前缀，逐行 sanitize 清洗 ANSI 转义
 *
 *   落盘失败不阻断工具返回（日志是辅助能力），仅记录业务日志告警。
 *   channel 为独立命名空间：同一通道进程内共用一个文件，不同通道互不干扰。
 *
 *   位置说明：先与 adb 工具同目录维护，不放进 shared —— 各通道的日志格式
 *   会随通道需求分化（power_shell_exec 仍用自带的同类实现），等真正需要
 *   统一时再上提为公共模块，避免过早抽象。
 * ======================================================
 */

import { appendFileSync, existsSync, mkdirSync, statSync } from "fs";
import { join } from "path";

import { logger } from "../../shared/logger.js";
import { formatPartSuffix, LogRotator } from "../../shared/log-rotation.js";
import {
  beijingFields,
  dateDirName,
  fileTimestamp,
  logTimestamp,
} from "../../utils/timestamp.js";
import { sanitizeLine } from "../../utils/terminal-sanitizer.js";

// ── 类型 ────────────────────────────────────────────────────

/**
 * @brief 一次性命令日志的块内容
 */
export interface OneShotLogEntry {
  /** 完整命令行（含可执行文件名，如 `adb -s xxx shell ls`） */
  command: string;
  /** 返回给调用方的完整结果文本（空串落盘为 `(no output)`） */
  result: string;
  /** 实际耗时（毫秒） */
  elapsedMs: number;
  /** 块头附加信息（设备、来源等），单行，如 `device=board serialNo=xxx` */
  meta?: string;
  /** 块尾摘要（退出码、输出长度等），单行，如 `exit=0 outLen=42` */
  summary?: string;
}

/** 单个通道的落盘状态（文件路径 + 分段记账 + 块序号） */
interface ChannelState {
  file: string;
  rotator: LogRotator;
  seq: number;
}

// ── 通道注册表 ──────────────────────────────────────────────

/** 通道名 → 落盘状态；进程生命周期内每通道一个文件 */
const channels = new Map<string, ChannelState>();

/** 一次性命令日志在 LOG_DIR 下的子目录（与 power_shell_exec 对齐） */
const CHANNEL_SUB_DIR = "local";

// ── 内部实现 ────────────────────────────────────────────────

/**
 * @brief 懒初始化通道日志文件
 *
 * 对齐 logger.ts ensureInit 的模式：
 *   - 未启用（LOG_SAVE 未置位）时不定格，每次调用重查环境变量，
 *     保证进程内动态启用也能生效
 *   - 初始化成功（文件定格）后短路返回
 *   - 初始化失败（目录不可写等）仅告警，下次重试
 *
 * @param channel 通道名（同时作为文件名后缀与块头标题）
 * @returns 通道状态；未启用或初始化失败时返回 null
 */
function ensureChannel(channel: string): ChannelState | null {
  const cached = channels.get(channel);
  if (cached) return cached;

  const save = process.env.LOG_SAVE;
  if (save !== "1" && save !== "true") return null;

  try {
    const dir = join(
      process.env.LOG_DIR ?? "./log",
      CHANNEL_SUB_DIR,
      dateDirName()
    );
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    const file = join(dir, `${fileTimestamp()}-${channel}.log`);

    // 续写既有同名文件时对齐已写字节数，滚动阈值按真实文件大小判断
    const existing = existsSync(file) ? statSync(file).size : 0;
    const rotator = new LogRotator(file);
    rotator.resetTo(existing);

    if (existing === 0) {
      const f = beijingFields();
      const ts = `${f.y}.${f.m}.${f.d} ${f.hh}:${f.mm}:${f.ss}`;
      const header = `=~=~=~=~=~=~=~=~=~=~=~= ${channel} log ${ts} =~=~=~=~=~=~=~=~=~=~=~=\n`;
      appendFileSync(file, header, "utf8");
      rotator.account(Buffer.byteLength(header, "utf8"));
    }

    const state: ChannelState = { file, rotator, seq: 0 };
    channels.set(channel, state);
    logger.info(`[exec-log] ${channel} file logging enabled: ${file}`);
    return state;
  } catch (err) {
    logger.warn(
      `[exec-log] failed to init ${channel} log file: ${err instanceof Error ? err.message : String(err)}`
    );
    return null;
  }
}

/**
 * @brief 滚动通道日志到下一分段（_001、_002…）
 *
 * 与业务日志/会话日志同一套分段规则（见 log-rotation.ts），
 * 新分段写入续接头部标注分段序号，便于跨文件按时间线翻查。
 * 落盘失败仅告警，不影响主流程。
 *
 * @param channel 通道名
 * @param state   通道状态（file 会被就地更新为新分段路径）
 */
function rotateChannel(channel: string, state: ChannelState): void {
  state.file = state.rotator.rotate();
  const f = beijingFields();
  const ts = `${f.y}.${f.m}.${f.d} ${f.hh}:${f.mm}:${f.ss}`;
  const header = `=~=~=~=~=~=~=~=~=~=~=~= ${channel} log (part ${formatPartSuffix(
    state.rotator.part
  )}, continued) ${ts} =~=~=~=~=~=~=~=~=~=~=~=\n`;
  appendFileSync(state.file, header, "utf8");
  state.rotator.account(Buffer.byteLength(header, "utf8"));
  logger.info(`[exec-log] ${channel} log rotated: ${state.file}`);
}

// ── 对外接口 ────────────────────────────────────────────────

/**
 * @brief 将一次一次性命令调用（命令行 + 完整结果）追加落盘
 *
 * 块格式（每行统一带时间戳，便于跨文件按时间对齐）:
 *   [ts] ┌─ adb_exec #1 device=board serialNo=xxx ────────────
 *   [ts] $ adb -s xxx shell getprop ro.product.model
 *   [ts] [ro.product.model]: [XXX]
 *   [ts] (35ms) exit=0 outLen=32
 *   [ts] └─ end #1 ───────────────────────────────────────────
 *
 * appendFileSync 即时落盘（一次性命令调用频率低，无性能顾虑），
 * 无需管理流生命周期。落盘失败不阻断调用方。
 *
 * @param channel 通道名（如 "adb_exec"），同时作为文件名后缀与块头标题
 * @param entry   本次调用的命令、结果、耗时与摘要
 */
export function appendOneShotLog(
  channel: string,
  entry: OneShotLogEntry
): void {
  const state = ensureChannel(channel);
  if (!state) return;

  const seq = ++state.seq;

  try {
    const ts = logTimestamp();
    const meta = entry.meta ? ` ${entry.meta}` : "";
    const head =
      `${ts} ┌─ ${channel} #${seq}${meta} ────────────────\n` +
      `${ts} $ ${entry.command}\n`;

    // 逐行清洗 ANSI 转义，防污染日志文件；空行保留原样（不补时间戳）
    const body = (entry.result.length > 0 ? entry.result : "(no output)")
      .split("\n")
      .map((line) => sanitizeLine(line))
      .map((line) => (line ? `${ts} ${line}` : ""))
      .join("\n");

    const summary = entry.summary ? ` ${entry.summary}` : "";
    const tail =
      `\n${ts} (${entry.elapsedMs}ms)${summary}\n` +
      `${ts} └─ end #${seq} ────────────────────────────────\n`;

    const text = head + body + tail;
    const bytes = Buffer.byteLength(text, "utf8");

    // 单次调用块不拆到两个文件：整块超限时先切到下一分段再整体写入
    if (state.rotator.shouldRotate(bytes)) {
      rotateChannel(channel, state);
    }
    appendFileSync(state.file, text, "utf8");
    state.rotator.account(bytes);
  } catch (err) {
    logger.warn(
      `[exec-log] failed to append ${channel} log: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
