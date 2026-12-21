import DefaultTheme from 'vitepress/theme'
import Layout from './Layout.vue'
import './styles/base.css'
import './styles/footer.css'
import './styles/nav.css'
import './styles/home.css'
import './styles/doc-layout.css'
import './styles/doc-content.css'
import './styles/transition.css'
import './styles/components/breadcrumb.css'
import './styles/components/sidebar-toggle.css'
import './styles/components/backtop.css'
import './styles/components/fireworks.css'

export { default as BackToTop } from './components/BackToTop.vue'
export { default as Breadcrumb } from './components/Breadcrumb.vue'
export { default as ClickFireworks } from './components/ClickFireworks.vue'
export { default as HeroTintPlate } from './components/HeroTintPlate.vue'
export { default as SidebarToggle } from './components/SidebarToggle.vue'
export { defaultThemeOptions, useThemeOptions } from './config'
export type {
  BackToTopOptions,
  BreadcrumbCategory,
  BreadcrumbOptions,
  SidebarToggleOptions,
  ThemeConfigInput,
  ThemeOptions,
} from './config'
export { useDocTransition } from './composables/useDocTransition'
export { useViewportWidth } from './composables/useViewportWidth'

export default {
  ...DefaultTheme,
  Layout,
}
