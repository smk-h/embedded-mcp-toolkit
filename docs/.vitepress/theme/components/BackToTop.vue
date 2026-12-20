<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useData } from 'vitepress'

const { frontmatter } = useData()
const isHome = computed(() => frontmatter.value.layout === 'home')
const visible = ref(false)
const progress = ref(0)
const circumference = 2 * Math.PI * 20
const dash = computed(() => `${circumference * progress.value} ${circumference}`)

let ticking = false

function update() {
  ticking = false
  const scrollTop = window.scrollY || document.documentElement.scrollTop
  const max = document.documentElement.scrollHeight - window.innerHeight
  progress.value = max > 0 ? Math.min(1, Math.max(0, scrollTop / max)) : 0
  visible.value = scrollTop > 200
}

function onScroll() {
  if (ticking) return
  ticking = true
  requestAnimationFrame(update)
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  update()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})
</script>

<template>
  <Transition name="cnb-backtop">
    <button
      v-if="!isHome && visible"
      class="cnb-backtop"
      type="button"
      aria-label="回到顶部"
      title="回到顶部"
      @click="scrollToTop"
    >
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="20" :stroke-dasharray="dash" />
      </svg>
      <span>{{ Math.round(progress * 100) }}%</span>
    </button>
  </Transition>
</template>
