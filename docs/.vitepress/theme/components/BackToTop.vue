<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData } from 'vitepress'
import { useThemeOptions } from '../config'

const { frontmatter } = useData()
const options = useThemeOptions()
const isHome = computed(() => frontmatter.value.layout === 'home')
const visible = ref(false)
const progress = ref(0)
const isScrolling = ref(false)
const circumference = 2 * Math.PI * 22
const dash = computed(() => `${circumference * progress.value} ${circumference}`)

let ticking = false
let idleTimer = 0

function update() {
  ticking = false
  const scrollTop = window.scrollY || document.documentElement.scrollTop
  const max = document.documentElement.scrollHeight - window.innerHeight
  progress.value = max > 0 ? Math.min(1, Math.max(0, scrollTop / max)) : 0
  visible.value = scrollTop > options.value.backToTop.visibleOffset
}

function requestUpdate() {
  if (ticking) return
  ticking = true
  requestAnimationFrame(update)
}

function onScroll() {
  // 滚动期间显示百分比；每次滚动重新计时，计时结束回到箭头
  isScrolling.value = true
  window.clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    isScrolling.value = false
  }, options.value.backToTop.idleMs)
  requestUpdate()
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', requestUpdate)
  update()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', requestUpdate)
  window.clearTimeout(idleTimer)
})
</script>

<template>
  <Transition name="cnb-backtop">
    <button
      v-if="!isHome && visible"
      class="cnb-backtop"
      :class="{ 'is-idle': !isScrolling }"
      type="button"
      aria-label="回到顶部"
      title="回到顶部"
      @click="scrollToTop"
    >
      <svg class="cnb-backtop-ring" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" :stroke-dasharray="dash" />
      </svg>
      <svg class="cnb-backtop-icon" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 14.1V42M12 26l12-12l12 12M12 6h24" />
      </svg>
      <span class="cnb-backtop-percent">{{ Math.round(progress * 100) }}%</span>
    </button>
  </Transition>
</template>
