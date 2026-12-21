import { computed, onBeforeUnmount, onMounted } from 'vue'

/**
 * 把 documentElement 的 clientWidth 同步到 CSS 变量，供布局计算使用
 * @param property 写入的 CSS 变量名
 */
export function useViewportWidth(property = '--cnb-vw') {
  let dispose: (() => void) | undefined

  onMounted(() => {
    const root = document.documentElement
    const update = () => {
      root.style.setProperty(property, `${root.clientWidth}px`)
    }
    update()
    window.addEventListener('resize', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(root)
    dispose = () => {
      window.removeEventListener('resize', update)
      observer.disconnect()
    }
  })

  onBeforeUnmount(() => {
    dispose?.()
  })
}
