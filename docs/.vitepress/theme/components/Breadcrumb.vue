<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { useThemeOptions } from '../config'

const { page, frontmatter } = useData()
const options = useThemeOptions()

const crumb = computed(() => {
  if (frontmatter.value.layout === 'home') return null
  const path = page.value.relativePath.replace(/\\/g, '/')
  const [category] = path.split('/')
  const current = page.value.title || path.replace(/\.md$/, '').split('/').pop() || ''
  return {
    category: options.value.breadcrumb.categories[category] ?? null,
    current,
  }
})
</script>

<template>
  <nav v-if="crumb && crumb.category" class="cnb-breadcrumb" aria-label="面包屑导航">
    <ol>
      <li>
        <a class="cnb-breadcrumb-link" :href="withBase('/')">{{ options.breadcrumb.homeLabel }}</a>
        <span class="cnb-breadcrumb-sep" aria-hidden="true">›</span>
      </li>
      <li>
        <a class="cnb-breadcrumb-link" :href="withBase(crumb.category.link)">{{ crumb.category.label }}</a>
        <span class="cnb-breadcrumb-sep" aria-hidden="true">›</span>
      </li>
      <li>
        <span class="cnb-breadcrumb-current" aria-current="page">{{ crumb.current }}</span>
      </li>
    </ol>
  </nav>
</template>
