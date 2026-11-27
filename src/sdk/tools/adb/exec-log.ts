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
 *     - 目录与会话日志（FileLogger）同构：{SAVE2FILE_PATH}/{device}/{YYYY-MM-DD}/
 *       SAVE2FILE_PATH 未启用（空 / "none"）时回落到
 *       {LOG_DIR ?? "./log"}/local/{device}/{YYYY-MM-DD}/
 *     - 文件名：{YYYY-MM-DD_HHMMSS}-{channel}.log，与会话日志
 *       {YYYY-MM-DD_HHMMSSsss}-{session}.log 同目录并存，靠后缀区分来源，
 *       按文件名时间戳自然混排成同一条设备时间线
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
import { join, resolve } from "path";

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
  /** 目标设备名（决定日志子目录，如 `board-lubancat`） */
  device: string;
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

/** 单个通道的落盘状态（文件路径 + 分段记账 + 块序号 + 创建日期） */
interface ChannelState {
  file: string;
  rotator: LogRotator;
  seq: number;
  /** 创建时的日期目录名（YYYY-MM-DD）；与当天不符即触发跨天重建 */
  day: string;
}

// ── 通道注册表与路径规则 ────────────────────────────────────

/** `通道@设备目录` → 落盘状态；每设备每通道进程内一个文件 */
const channels = new Map<string, ChannelState>();

/** SAVE2FILE_PATH 未启用时，回落目录在 LOG_DIR 下的子目录（与 power_shell_exec 对齐） */
const CHANNEL_SUB_DIR = "local";

/** 设备目录名最大长度（防异常长串撑爆路径） */
const DEVICE_DIR_MAX_LEN = 64;

/**
 * @brief 设备名转安全目录名
 *
 * resolveAdbDeviceName() 在「调用方传了未登记标识」和「serialNo 未绑定 config」
 * 两条分支上会原样返回输入串，其中可能含 Windows 非法文件名字符：
 *   - 网络 adb 的 serialNo 形如 "192.168.1.1:5555"（含冒号，mkdir 必失败）
 *   - AI 传入的任意串（可能含 / \ .. 造成路径穿越）
 * 这里统一替换为下划线并兜底，保证按设备落盘不会因此静默失败。
 *
 * @param device 原始设备名
 * @returns 可安全用作单层目录名的字符串
 */
function sanitizeDeviceDirName(device: string): string {
  const cleaned = device
    // Windows 非法字符 + 控制字符（\u0000-\u001f）
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .trim()
    // "." / ".." 兜底，避免路径穿越
    .replace(/^\.+$/, "_");
  if (cleaned.length === 0) return "adb-unknown";
  return cleaned.slice(0, DEVICE_DIR_MAX_LEN);
}

/**
 * @brief 解析一次性命令日志的根目录（绝对路径）
 *
 * 与会话日志（FileLogger）同源：优先 SAVE2FILE_PATH，让同一设备的会话原始
 * 日志与一次性命令块落在同一目录、共用一条时间线；未启用时回落到
 * {LOG_DIR}/local，避免「只开 LOG_SAVE」的部署丢掉一次性日志。
 *
 * @returns 日志根目录绝对路径
 */
function resolveLogRoot(): string {
  const rawDataRoot = process.env.SAVE2FILE_PATH;
  if (rawDataRoot && rawDataRoot !== "none") {
    return resolve(rawDataRoot);
  }
  return resolve(process.env.LOG_DIR ?? "./log", CHANNEL_SUB_DIR);
}

// ── 内部实现 ────────────────────────────────────────────────

/**
 * @brief 懒初始化「设备 + 通道」的日志文件
 *
 * 对齐 logger.ts ensureInit 的模式：
 *   - 未启用（LOG_SAVE 未置位）时不定格，每次调用重查环境变量，
 *     保证进程内动态启用也能生效
 *   - 初始化成功（文件定格）后短路返回
 *   - 初始化失败（目录不可写等）仅告警，下次重试
 *
 * 目录与会话日志同构：{SAVE2FILE_PATH}/{device}/{date}/。
 * key 用「通道@设备目录」区分，保证同一进程操作多台设备时各自持有独立
 * 文件与分段记账（否则一个 rotator 记着多个文件的字节数会错乱）。
 *
 * 跨天切换：一次性命令是无会话边界的持续事件流，{YYYY-MM-DD} 目录名承诺
 * 了日期，长期运行的进程跨天后必须重建到新目录，否则目录名与内容日期不符。
 * 与之相对，交互式会话（FileLogger）以 open/close 为边界、一次连接一个
 * 文件，不做日期切分。切点落在两个事务块之间，不会劈开单个调用块。
 *
 * @param channel 通道名（同时作为文件名后缀与块头标题）
 * @param device  目标设备名（原始值，内部清洗成目录名）
 * @returns 通道状态；未启用或初始化失败时返回 null
 */
function ensureChannel(channel: string, device: string): ChannelState | null {
  const deviceDir = sanitizeDeviceDirName(device);
  const key = `${channel}@${deviceDir}`;
  const today = dateDirName();

  const cached = channels.get(key);
  // 同一天命中缓存直接复用；跨天则丢弃旧状态，按新日期目录重建
  if (cached && cached.day === today) return cached;
  if (cached) channels.delete(key);

  const save = process.env.LOG_SAVE;
  if (save !== "1" && save !== "true") return null;

  try {
    const dir = join(resolveLogRoot(), deviceDir, today);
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

    const state: ChannelState = { file, rotator, seq: 0, day: today };
    channels.set(key, state);
    logger.info(
      `[exec-log] ${channel} (${deviceDir}) file logging enabled: ${file}`
    );
    return state;
  } catch (err) {
    logger.warn(
      `[exec-log] failed to init ${channel} (${deviceDir}) log file: ${err instanceof Error ? err.message : String(err)}`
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
  const state = ensureChannel(channel, entry.device);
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
