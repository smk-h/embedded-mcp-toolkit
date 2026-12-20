import DefaultTheme from 'vitepress/theme'
import Layout from './Layout.vue'
import './styles/base.css'
import './styles/nav.css'
import './styles/home.css'
import './styles/doc-layout.css'
import './styles/doc-content.css'
import './styles/transition.css'
import './styles/widgets.css'

export default {
  ...DefaultTheme,
  Layout,
}
