import { computed } from 'vue'
import { useData } from 'vitepress'

export interface BreadcrumbCategory {
  label: string
  link: string
}

export interface BreadcrumbOptions {
  /** 面包屑首项文案 */
  homeLabel: string
  /** 按文档路径首级目录映射到分类 */
  categories: Record<string, BreadcrumbCategory>
}

export interface SidebarToggleOptions {
  /** 侧边栏折叠状态在 localStorage 中的键名 */
  storageKey: string
}

export interface BackToTopOptions {
  /** 滚动超过该距离后显示回到顶部按钮 */
  visibleOffset: number
  /** 停止滚动多久后把百分比切换成箭头（毫秒） */
  idleMs: number
}

export interface ThemeOptions {
  breadcrumb: BreadcrumbOptions
  sidebarToggle: SidebarToggleOptions
  backToTop: BackToTopOptions
  /** 是否启用鼠标点击烟花特效 */
  fireworks: boolean
  /** 是否启用首页 Hero 动态渐变背景 */
  heroTintPlate: boolean
}

export interface ThemeConfigInput {
  breadcrumb?: Partial<BreadcrumbOptions>
  sidebarToggle?: Partial<SidebarToggleOptions>
  backToTop?: Partial<BackToTopOptions>
  fireworks?: boolean
  heroTintPlate?: boolean
}

export const defaultThemeOptions: ThemeOptions = {
  breadcrumb: {
    homeLabel: '首页',
    categories: {},
  },
  sidebarToggle: {
    storageKey: 'vitepress-theme-cnb-sidebar-collapsed',
  },
  backToTop: {
    visibleOffset: 200,
    idleMs: 1000,
  },
  fireworks: true,
  heroTintPlate: true,
}

/**
 * 读取 VitePress themeConfig.cnb 中的主题配置，缺省项回退到默认值
 */
export function useThemeOptions() {
  const { theme } = useData()

  return computed<ThemeOptions>(() => {
    const input = ((theme.value as { cnb?: ThemeConfigInput }).cnb ?? {}) as ThemeConfigInput
    return {
      breadcrumb: {
        ...defaultThemeOptions.breadcrumb,
        ...input.breadcrumb,
      },
      sidebarToggle: {
        ...defaultThemeOptions.sidebarToggle,
        ...input.sidebarToggle,
      },
      backToTop: {
        ...defaultThemeOptions.backToTop,
        ...input.backToTop,
      },
      fireworks: input.fireworks ?? defaultThemeOptions.fireworks,
      heroTintPlate: input.heroTintPlate ?? defaultThemeOptions.heroTintPlate,
    }
  })
}
