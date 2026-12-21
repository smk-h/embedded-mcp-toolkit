<script setup lang="ts">
import { computed } from 'vue'
import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import HeroTintPlate from './components/HeroTintPlate.vue'
import Breadcrumb from './components/Breadcrumb.vue'
import SidebarToggle from './components/SidebarToggle.vue'
import BackToTop from './components/BackToTop.vue'
import ClickFireworks from './components/ClickFireworks.vue'
import { useViewportWidth } from './composables/useViewportWidth'
import { useDocTransition } from './composables/useDocTransition'
import { useThemeOptions } from './config'

const VitePressLayout = DefaultTheme.Layout
const { frontmatter } = useData()
const isHome = computed(() => frontmatter.value.layout === 'home')
const options = useThemeOptions()

useViewportWidth()
useDocTransition()
</script>

<template>
  <div class="cnb-app" :class="{ 'cnb-home': isHome }">
    <VitePressLayout>
      <template #home-hero-before>
        <HeroTintPlate v-if="options.heroTintPlate" />
      </template>
      <template #doc-before>
        <Breadcrumb />
      </template>
      <template #layout-bottom>
        <SidebarToggle />
        <BackToTop />
      </template>
    </VitePressLayout>
    <ClickFireworks v-if="options.fireworks" />
  </div>
</template>
