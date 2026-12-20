/**
 * =====================================================
 * Copyright © sumu. 2022-present. Tech. Co., Ltd. All rights reserved.
 * File name  : click-fireworks.ts
 * Author     : sumu
 * Date       : 2026/12/20
 * Version    : x.x.x
 * Description: 鼠标点击烟花特效
 *
 * 改写自 hexo-next-mouse-effect 的 click/fireWorks.js，火花数量、颜色、半径、
 * 初速、发射角与重力系数均与原脚本一致，效果相同：
 * https://github.com/sumumm/hexo-next-mouse-effect/blob/master/click/fireWorks.js
 *
 * 原脚本的 CursorSpecialEffects 对应 FireworksEffect，Circle 对应 Spark，
 * Boom 对应 Boom。原脚本用两块画布双缓冲，这里直接画在同一块画布上
 * （每帧先清空再重绘），像素结果相同。
 * ======================================================
 */

// ============================================================
// 可调参数（与原脚本一致）
// ============================================================

/** @brief 每次点击炸开的火花数 */
const SPARK_COUNT = 16;
/** @brief 火花圆点的半径（像素） */
const SPARK_RADIUS = 2;
/** @brief 火花初速的最小值（像素/帧） */
const MIN_SPEED = 1;
/** @brief 火花初速的最大值（像素/帧） */
const MAX_SPEED = 6;
/** @brief 发射角的中心（弧度），π 即竖直向上 */
const ANGLE_CENTER = Math.PI;
/** @brief 发射角相对中心的偏移范围（弧度） */
const ANGLE_SPREAD = 1;
/** @brief 重力系数：每帧的下落增量 = 已渲染帧数 × 该系数 */
const GRAVITY = 0.3;
/** @brief 火花颜色每个十六进制位的取值范围，只取 8~F 保证颜色明亮 */
const COLOR_DIGITS = ["8", "9", "A", "B", "C", "D", "E", "F"];

/**
 * @brief 平面上的一个点
 */
interface Point {
  x: number; // 横坐标（像素）
  y: number; // 纵坐标（像素）
}

/**
 * @brief 画布尺寸，同时是火花的越界判定范围
 */
interface Size {
  width: number; // 宽（像素）
  height: number; // 高（像素）
}

/**
 * @brief 在 [start, end) 内取随机数
 * @param start 下限
 * @param end 上限
 * @returns 随机数
 */
function randomRange(start: number, end: number): number {
  return (end - start) * Math.random() + start;
}

/**
 * @brief 生成随机颜色：六位十六进制各自从 8~F 中取
 * @returns 形如 #A8CFE9 的颜色值
 */
function randomColor(): string {
  let color = "#";
  for (let i = 0; i < 6; i++) {
    color += COLOR_DIGITS[Math.floor(COLOR_DIGITS.length * Math.random())];
  }
  return color;
}

/**
 * @brief 单个火花：沿固定方向匀速前进，同时随已渲染帧数加速下落
 */
class Spark {
  public position: Point; // 当前位置
  private renderCount: number = 0; // 已渲染的帧数
  private speed: number; // 初速（像素/帧）
  private color: string; // 颜色
  private angle: number; // 发射角（弧度）

  constructor(origin: Point, speed: number, color: string, angle: number) {
    this.position = { ...origin };
    this.speed = speed;
    this.color = color;
    this.angle = angle;
  }

  /**
   * @brief 推进一帧
   */
  public move(): void {
    this.position.x = Math.sin(this.angle) * this.speed + this.position.x;
    this.position.y = Math.cos(this.angle) * this.speed + this.position.y + this.renderCount * GRAVITY;
    this.renderCount++;
  }

  /**
   * @brief 绘制圆点
   * @param context 画布上下文
   */
  public draw(context: CanvasRenderingContext2D): void {
    context.fillStyle = this.color;
    context.beginPath();
    context.arc(this.position.x, this.position.y, SPARK_RADIUS, 0, Math.PI * 2);
    context.fill();
  }
}

/**
 * @brief 一次点击炸开的火花：飞出画布右边界或下边界的火花被移除，全部移除后结束
 */
class Boom {
  private origin: Point; // 炸开位置
  private area: Size; // 越界判定范围
  private sparks: Spark[] = []; // 尚未越界的火花

  constructor(origin: Point, area: Size) {
    this.origin = origin;
    this.area = area;
  }

  /**
   * @brief 生成火花：发射角以竖直向上为中心上下各偏 1 弧度，颜色与初速随机
   */
  public init(): void {
    for (let i = 0; i < SPARK_COUNT; i++) {
      // 颜色、角度、速度的取值顺序与原脚本一致
      const color = randomColor();
      const angle = randomRange(ANGLE_CENTER - ANGLE_SPREAD, ANGLE_CENTER + ANGLE_SPREAD);
      const speed = randomRange(MIN_SPEED, MAX_SPEED);
      this.sparks.push(new Spark(this.origin, speed, color, angle));
    }
  }

  /**
   * @brief 推进一帧：先移除已越界的火花，其余前进一步
   */
  public move(): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      if (spark.position.x > this.area.width || spark.position.y > this.area.height) {
        this.sparks.splice(i, 1);
        continue;
      }
      spark.move();
    }
  }

  /**
   * @brief 绘制全部火花
   * @param context 画布上下文
   */
  public draw(context: CanvasRenderingContext2D): void {
    this.sparks.forEach((spark) => spark.draw(context));
  }

  /**
   * @brief 是否已结束（火花全部移除）
   */
  public get isOver(): boolean {
    return this.sparks.length === 0;
  }
}

/**
 * @brief 鼠标点击烟花：按下鼠标时在指针处炸开一簇火花
 * @details 画布尺寸取视口尺寸，位图与 CSS 尺寸一致（1 位图像素 = 1 CSS 像素），
 *          与原脚本相同。由宿主组件在挂载时调用 start()、卸载时调用 dispose()。
 */
export class FireworksEffect {
  private canvas: HTMLCanvasElement; // 用于绘制火花的画布
  private context: CanvasRenderingContext2D; // 画布上下文
  private booms: Boom[] = []; // 尚未结束的火花簇
  private area: Size = { width: 0, height: 0 }; // 当前的画布尺寸
  private frame: number = 0; // 待执行的动画帧请求 id，0 表示循环未在运行

  constructor(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
    this.canvas = canvas;
    this.context = context;
  }

  /**
   * @brief 启用：铺满视口并开始监听
   */
  public start(): void {
    this.resize();
    window.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pagehide", this.handlePageHide);
  }

  /**
   * @brief 停用：移除监听、停止动画并清空画布
   */
  public dispose(): void {
    window.removeEventListener("mousedown", this.handleMouseDown);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pagehide", this.handlePageHide);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.booms = [];
    this.context.clearRect(0, 0, this.area.width, this.area.height);
  }

  /**
   * @brief 按视口尺寸铺满画布；尺寸变化后原有的火花会被清空
   */
  public resize(): void {
    this.area = { width: window.innerWidth, height: window.innerHeight };
    this.canvas.style.width = `${this.area.width}px`;
    this.canvas.style.height = `${this.area.height}px`;
    this.canvas.width = this.area.width;
    this.canvas.height = this.area.height;
  }

  /**
   * @brief 在指定位置炸开一簇火花；循环未在运行时立即开始
   * @param x 横坐标
   * @param y 纵坐标
   */
  public burst(x: number, y: number): void {
    const boom = new Boom({ x, y }, this.area);
    boom.init();
    this.booms.push(boom);
    if (this.frame === 0) {
      this.tick();
    }
  }

  /**
   * @brief 动画的单帧：清空画布后推进并绘制全部火花簇，没有火花簇时结束循环
   */
  private readonly tick = (): void => {
    if (this.booms.length === 0) {
      this.frame = 0;
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
    this.context.clearRect(0, 0, this.area.width, this.area.height);
    // 按炸开的先后顺序绘制：后炸开的火花簇盖在先炸开的上面
    for (const boom of this.booms) {
      boom.move();
      boom.draw(this.context);
    }
    this.booms = this.booms.filter((boom) => !boom.isOver);
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    this.burst(event.clientX, event.clientY);
  };

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly handlePageHide = (): void => {
    // 页面进入往返缓存时清空火花，恢复后由下一次点击重新开始
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.booms = [];
  };
}
