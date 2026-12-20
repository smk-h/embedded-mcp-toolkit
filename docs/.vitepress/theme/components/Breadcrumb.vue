<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'

const { page, frontmatter } = useData()

const categoryMap: Record<string, { label: string; link: string }> = {
  '01-MCP设计': { label: 'MCP 设计', link: '/01-MCP设计/LV005-项目简介.html' },
  '02-部署与远程': { label: '部署与远程', link: '/02-部署与远程/LV010-sshd-config手动配置.html' },
  '03-使用指南': { label: '使用指南', link: '/03-使用指南/LV005-配置指南.html' },
}

const crumb = computed(() => {
  if (frontmatter.value.layout === 'home') return null
  const path = page.value.relativePath.replace(/\\/g, '/')
  const [category] = path.split('/')
  const current = page.value.title || path.replace(/\.md$/, '').split('/').pop() || ''
  return {
    category: categoryMap[category] ?? null,
    current,
  }
})
</script>

<template>
  <nav v-if="crumb && crumb.category" class="cnb-breadcrumb" aria-label="面包屑导航">
    <ol>
      <li>
        <a class="cnb-breadcrumb-link" :href="withBase('/')">首页</a>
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
