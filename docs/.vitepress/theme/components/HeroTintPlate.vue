<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const { isDark } = useData()

let ctx: CanvasRenderingContext2D | null = null
let raf = 0
let phase = 0
let reducedMotion = false

function clamp(value: number) {
  return Math.max(0, Math.min(255, Math.floor(value)))
}

function palette() {
  return isDark.value
    ? { value: 32, offset: 36 }
    : { value: 210, offset: 46 }
}

function draw() {
  if (!ctx) return
  const { value, offset } = palette()
  for (let x = 0; x <= 35; x++) {
    for (let y = 0; y <= 35; y++) {
      const r = value + offset * Math.cos((x * x - y * y) / 300 + phase)
      const g = value + offset * Math.sin((x * x * Math.cos(phase / 4) + y * y * Math.sin(phase / 3)) / 300)
      const b = value + offset * Math.sin(5 * Math.sin(phase / 9) + ((x - 100) * (x - 100) + (y - 100) * (y - 100)) / 1100)
      ctx.fillStyle = `rgb(${clamp(r)},${clamp(g)},${clamp(b)})`
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

function loop() {
  phase += 0.02
  draw()
  raf = requestAnimationFrame(loop)
}

function start() {
  cancelAnimationFrame(raf)
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reducedMotion) {
    draw()
    return
  }
  loop()
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  ctx = canvas.getContext('2d')
  start()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
})

watch(isDark, () => {
  if (reducedMotion) draw()
})
</script>

<template>
  <div class="cnb-hero-bg" aria-hidden="true">
    <canvas ref="canvasRef" width="32" height="32" />
  </div>
</template>
