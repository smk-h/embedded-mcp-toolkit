<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { FireworksEffect } from '../effects/click-fireworks'

const canvasRef = ref<HTMLCanvasElement | null>(null)

let fireworks: FireworksEffect | null = null

onMounted(() => {
  const canvas = canvasRef.value
  const context = canvas?.getContext('2d')
  // 取不到 2D 上下文，或系统开启了"减少动态效果"时不启用
  if (!canvas || !context || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  fireworks = new FireworksEffect(canvas, context)
  fireworks.start()
})

onBeforeUnmount(() => {
  fireworks?.dispose()
})
</script>

<template>
  <canvas ref="canvasRef" class="cnb-fireworks" aria-hidden="true" />
</template>
