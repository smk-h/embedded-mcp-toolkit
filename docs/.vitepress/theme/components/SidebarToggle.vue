<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useData } from 'vitepress'
import { useThemeOptions } from '../config'

const { frontmatter } = useData()
const options = useThemeOptions()
const isHome = computed(() => frontmatter.value.layout === 'home')
const collapsed = ref(false)
const storageKey = options.value.sidebarToggle.storageKey

function apply(value: boolean) {
  collapsed.value = value
  document.documentElement.classList.toggle('sidebar-collapsed', value)
}

function toggle() {
  const next = !collapsed.value
  apply(next)
  try {
    localStorage.setItem(storageKey, next ? '1' : '0')
  } catch {
    // ignore storage access errors
  }
}

onMounted(() => {
  let saved = false
  try {
    saved = localStorage.getItem(storageKey) === '1'
  } catch {
    saved = false
  }
  apply(saved)
})
</script>

<template>
  <div v-if="!isHome" class="cnb-sidebar-control" :class="{ 'is-collapsed': collapsed }">
    <button
      class="cnb-sidebar-toggle"
      :class="{ 'is-collapsed': collapsed }"
      type="button"
      :aria-label="collapsed ? '展开侧边栏' : '收起侧边栏'"
      :title="collapsed ? '展开侧边栏' : '收起侧边栏'"
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M9 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        <path
          class="cnb-sidebar-toggle-arrow"
          d="M16 9l-3 3 3 3"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
  </div>
</template>
