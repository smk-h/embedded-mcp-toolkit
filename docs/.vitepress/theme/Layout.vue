<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import HeroTintPlate from './components/HeroTintPlate.vue'
import Breadcrumb from './components/Breadcrumb.vue'
import SidebarToggle from './components/SidebarToggle.vue'
import BackToTop from './components/BackToTop.vue'

const VitePressLayout = DefaultTheme.Layout
const { frontmatter } = useData()
const isHome = computed(() => frontmatter.value.layout === 'home')

let stopResize: (() => void) | undefined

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
})

onBeforeUnmount(() => {
  stopResize?.()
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
  </div>
</template>
