<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted } from 'vue'
import DefaultTheme from 'vitepress/theme'
import { useData, useRouter } from 'vitepress'
import HeroTintPlate from './components/HeroTintPlate.vue'
import Breadcrumb from './components/Breadcrumb.vue'
import SidebarToggle from './components/SidebarToggle.vue'
import BackToTop from './components/BackToTop.vue'
import ClickFireworks from './components/ClickFireworks.vue'

const VitePressLayout = DefaultTheme.Layout
const { frontmatter } = useData()
const router = useRouter()
const isHome = computed(() => frontmatter.value.layout === 'home')

let stopResize: (() => void) | undefined
let cleanupRouter: (() => void) | undefined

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

onMounted(() => {
  const root = document.documentElement
  const updateViewportWidth = () => {
    root.style.setProperty('--cnb-vw', `${root.clientWidth}px`)
  }
  updateViewportWidth()
  window.addEventListener('resize', updateViewportWidth, { passive: true })
  const observer = new ResizeObserver(updateViewportWidth)
  observer.observe(root)
  stopResize = () => {
    window.removeEventListener('resize', updateViewportWidth)
    observer.disconnect()
  }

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
  stopResize?.()
  cleanupRouter?.()
})
</script>

<template>
  <div class="cnb-app" :class="{ 'cnb-home': isHome }">
    <VitePressLayout>
      <template #home-hero-before>
        <HeroTintPlate />
      </template>
      <template #doc-before>
        <Breadcrumb />
      </template>
      <template #layout-bottom>
        <SidebarToggle />
        <BackToTop />
      </template>
    </VitePressLayout>
    <ClickFireworks />
  </div>
</template>
