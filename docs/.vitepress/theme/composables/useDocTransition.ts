import { nextTick, onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vitepress'

const LEAVE_MS = 210
const ENTER_MS = 250
const TRANSITION_CLASSES = [
  'fade-slide-y-enter-from',
  'fade-slide-y-enter-active',
  'fade-slide-y-enter-to',
  'fade-slide-y-leave-from',
  'fade-slide-y-leave-active',
  'fade-slide-y-leave-to',
]

function getDocTransitionTargets(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      '.cnb-app .VPDoc .container > .content, .cnb-app .VPDoc .aside-container'
    )
  )
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function getPathname(href: string): string {
  try {
    return new URL(href, window.location.href).pathname
  } catch {
    return href
  }
}

/**
 * 文档页面切换过渡：路由切换时给正文与右侧目录加上 fade-slide-y 过渡类
 */
export function useDocTransition() {
  const router = useRouter()
  let cleanupRouter: (() => void) | undefined

  onMounted(() => {
    let currentPath = window.location.pathname
    let pendingAnimate = false
    let transitionToken = 0

    const clearTransitionClasses = (targets: HTMLElement[]) => {
      targets.forEach((el) => el.classList.remove(...TRANSITION_CLASSES))
    }

    const playLeave = async (): Promise<void> => {
      const targets = getDocTransitionTargets()
      if (!targets.length) return

      const token = ++transitionToken
      clearTransitionClasses(targets)
      targets.forEach((el) => {
        el.classList.add('fade-slide-y-leave-from', 'fade-slide-y-leave-active')
      })
      void targets[0].offsetWidth
      targets.forEach((el) => {
        el.classList.remove('fade-slide-y-leave-from')
        el.classList.add('fade-slide-y-leave-to')
      })

      await new Promise((resolve) => window.setTimeout(resolve, LEAVE_MS))
      if (token === transitionToken) {
        clearTransitionClasses(targets)
      }
    }

    const playEnter = (): void => {
      const targets = getDocTransitionTargets()
      if (!targets.length) return

      const token = ++transitionToken
      clearTransitionClasses(targets)
      targets.forEach((el) => {
        el.classList.add('fade-slide-y-enter-from', 'fade-slide-y-enter-active')
      })
      void targets[0].offsetWidth
      requestAnimationFrame(() => {
        if (token !== transitionToken) return
        targets.forEach((el) => {
          el.classList.remove('fade-slide-y-enter-from')
          el.classList.add('fade-slide-y-enter-to')
        })
        window.setTimeout(() => {
          if (token === transitionToken) {
            clearTransitionClasses(targets)
          }
        }, ENTER_MS)
      })
    }

    const prevAfterPageLoad = router.onAfterPageLoad
    const prevAfterRouteChange = router.onAfterRouteChange

    router.onAfterPageLoad = async (to) => {
      await prevAfterPageLoad?.(to)
      const nextPath = getPathname(to)
      pendingAnimate = nextPath !== currentPath && !prefersReducedMotion()
      if (pendingAnimate) {
        await playLeave()
      }
    }

    router.onAfterRouteChange = async (to) => {
      await prevAfterRouteChange?.(to)
      const nextPath = getPathname(to)
      const animate = pendingAnimate && nextPath !== currentPath
      pendingAnimate = false
      currentPath = nextPath
      await nextTick()
      if (animate && !prefersReducedMotion()) {
        playEnter()
      }
    }

    cleanupRouter = () => {
      if (router.onAfterPageLoad === prevAfterPageLoad) return
      router.onAfterPageLoad = prevAfterPageLoad
      router.onAfterRouteChange = prevAfterRouteChange
    }
  })

  onBeforeUnmount(() => {
    cleanupRouter?.()
  })
}
