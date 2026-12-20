import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'

const repoUrl = 'https://github.com/smk-h/embedded-mcp-toolkit'
const base = (process.env.DOCS_BASE || '/embedded-mcp-toolkit/').replace(/\/?$/, '/')

export default defineConfig({
  title: 'Embedded MCP Toolkit',
  description: '基于 MCP 协议的嵌入式 Linux / Android 设备远程管理工具（SSH、串口、ADB）',
  lang: 'zh-CN',
  srcDir: 'sdoc',
  base,
  ignoreDeadLinks: true,

  vite: {
    publicDir: fileURLToPath(new URL('../public', import.meta.url)),
  },

  head: [
    ['link', { rel: 'icon', href: `${base}logo.svg` }],
    ['meta', { name: 'theme-color', content: '#5086a1' }],
  ],

  themeConfig: {
    logo: '/logo.svg',

    nav: [
      {
        text: '指南',
        items: [
          { text: '配置指南', link: '/03-使用指南/LV005-配置指南' },
          { text: '工具参考', link: '/03-使用指南/LV010-工具参考' },
          { text: '常见问题', link: '/03-使用指南/LV020-常见问题' },
        ],
      },
      {
        text: '设计',
        items: [
          { text: '项目简介', link: '/01-MCP设计/LV005-项目简介' },
          { text: '无状态架构演进', link: '/01-MCP设计/LV010-无状态架构演进' },
          { text: '交互式会话命令分析', link: '/01-MCP设计/LV015-交互式会话命令分析' },
          { text: '会话管理', link: '/01-MCP设计/LV020-会话管理' },
          { text: '一键登录命令分析', link: '/01-MCP设计/LV050-一键登录命令分析' },
          { text: '串口 MCU 模式设计', link: '/01-MCP设计/LV080-串口MCU模式设计' },
        ],
      },
      {
        text: '部署',
        items: [
          { text: 'Linux 远程连接 Windows MCP', link: '/02-部署与远程/LV005-Linux远程连接Windows MCP配置指南' },
          { text: '公网反向隧道跨机部署方案', link: '/02-部署与远程/LV015-公网反向隧道跨机部署方案' },
          { text: 'Cloudflare 命名隧道固定域名方案', link: '/02-部署与远程/LV025-Cloudflare命名隧道固定域名方案' },
          { text: '本地 MCP 配置', link: '/02-部署与远程/LV045-本地MCP配置' },
          { text: 'exe 打包指南', link: '/02-部署与远程/LV040-exe打包指南' },
        ],
      },
      { text: 'GitHub', link: repoUrl },
    ],

    sidebar: {
      '/01-MCP设计/': [
        {
          text: '概览与架构',
          collapsed: false,
          items: [
            { text: '项目简介', link: '/01-MCP设计/LV005-项目简介' },
            { text: '无状态架构演进', link: '/01-MCP设计/LV010-无状态架构演进' },
            { text: '交互式会话命令分析', link: '/01-MCP设计/LV015-交互式会话命令分析' },
            { text: '会话管理', link: '/01-MCP设计/LV020-会话管理' },
            { text: '工具超时机制', link: '/01-MCP设计/LV025-工具超时机制' },
            { text: '清理机制与强杀行为', link: '/01-MCP设计/LV030-清理机制与强杀行为' },
            { text: '子 shell 命令分析', link: '/01-MCP设计/LV035-子shell命令分析' },
            { text: 'exec 超时机制', link: '/01-MCP设计/LV095-exec超时机制' },
          ],
        },
        {
          text: '通道与设备',
          collapsed: false,
          items: [
            { text: 'SSH 一次性命令与交互会话通道分析', link: '/01-MCP设计/LV040-SSH一次性命令与交互会话通道分析' },
            { text: 'ADB Shell 传输组件', link: '/01-MCP设计/LV045-ADB-Shell传输组件' },
            { text: '一键登录命令分析', link: '/01-MCP设计/LV050-一键登录命令分析' },
            { text: '串口数据流与命令会话分析', link: '/01-MCP设计/LV055-串口数据流与命令会话分析' },
            { text: 'U-Boot 标记机制分析', link: '/01-MCP设计/LV060-U-Boot标记机制分析' },
            { text: '串口 ZMODEM 文件传输', link: '/01-MCP设计/LV065-串口ZMODEM文件传输' },
            { text: 'U-Boot 正则配置指南', link: '/01-MCP设计/LV070-U-Boot正则配置指南' },
            { text: 'DTR/RTS 线序与 STM32 ISP 模式', link: '/01-MCP设计/LV075-DTR-RTS线序与STM32-ISP模式' },
            { text: '串口 MCU 模式设计', link: '/01-MCP设计/LV080-串口MCU模式设计' },
          ],
        },
        {
          text: '工具与规范',
          collapsed: false,
          items: [
            { text: '远程编译工具', link: '/01-MCP设计/LV085-远程编译工具' },
            { text: 'CLI 命令日志打印规范', link: '/01-MCP设计/LV090-CLI命令日志打印规范' },
          ],
        },
      ],

      '/02-部署与远程/': [
        {
          text: '远程接入',
          collapsed: false,
          items: [
            { text: 'Linux 远程连接 Windows MCP 配置指南', link: '/02-部署与远程/LV005-Linux远程连接Windows MCP配置指南' },
            { text: 'sshd-config 手动配置', link: '/02-部署与远程/LV010-sshd-config手动配置' },
            { text: '公网反向隧道跨机部署方案', link: '/02-部署与远程/LV015-公网反向隧道跨机部署方案' },
            { text: 'CNB 云环境访问 Windows 本地 MCP 方案', link: '/02-部署与远程/LV020-CNB云环境访问Windows本地MCP方案' },
            { text: 'Cloudflare 命名隧道固定域名方案', link: '/02-部署与远程/LV025-Cloudflare命名隧道固定域名方案' },
            { text: 'SSH 免密登录故障排查', link: '/02-部署与远程/LV030-SSH免密登录故障排查' },
          ],
        },
        {
          text: '客户端与分发',
          collapsed: false,
          items: [
            { text: 'dsh 客户端接入', link: '/02-部署与远程/LV035-dsh客户端接入' },
            { text: 'exe 打包指南', link: '/02-部署与远程/LV040-exe打包指南' },
            { text: '本地 MCP 配置', link: '/02-部署与远程/LV045-本地MCP配置' },
            { text: 'dsh web 终端 MCP 日志打印原因分析', link: '/02-部署与远程/LV050-dsh-web终端MCP日志打印原因分析' },
          ],
        },
      ],

      '/03-使用指南/': [
        {
          text: '使用指南',
          collapsed: false,
          items: [
            { text: '配置指南', link: '/03-使用指南/LV005-配置指南' },
            { text: '工具参考', link: '/03-使用指南/LV010-工具参考' },
            { text: '常见问题', link: '/03-使用指南/LV020-常见问题' },
          ],
        },
      ],
    },

    socialLinks: [{ icon: 'github', link: repoUrl }],

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档',
          },
          modal: {
            noResultsText: '没有找到相关结果',
            resetButtonTitle: '清除查询条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭',
            },
          },
        },
      },
    },

    outline: {
      level: [2, 3],
      label: '此页内容',
    },

    docFooter: {
      prev: '上一篇',
      next: '下一篇',
    },

    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2025-present smk-h',
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    notFound: {
      title: '页面不存在',
      quote: '你访问的页面不存在或已被移动。',
      linkLabel: '回到首页',
      linkText: '回到首页',
    },
  },
})
