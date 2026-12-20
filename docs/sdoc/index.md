---
layout: home

hero:
  name: Embedded MCP Toolkit
  text: 嵌入式设备远程管理
  tagline: 通过 MCP 协议统一管理串口、SSH、ADB 设备，让 AI 编程助手直接操作真实硬件。
  actions:
    - theme: brand
      text: 快速开始 →
      link: /03-使用指南/LV005-配置指南
    - theme: alt
      text: 项目简介
      link: /01-MCP设计/LV005-项目简介
    - theme: alt
      text: GitHub
      link: https://github.com/smk-h/embedded-mcp-toolkit

features:
  - icon:
      src: /icons/serial.svg
      alt: 串口管理
      width: 36
      height: 36
      wrap: true
    title: 串口管理
    details: 一键登录、U-Boot 与 ZMODEM<br>支持 MCU 裸固件交互
    link: /01-MCP设计/LV080-串口MCU模式设计
  - icon:
      src: /icons/ssh.svg
      alt: SSH 管理
      width: 36
      height: 36
      wrap: true
    title: SSH 管理
    details: 交互会话、远程编译与 SFTP<br>结构化错误与警告反馈
    link: /01-MCP设计/LV085-远程编译工具
  - icon:
      src: /icons/adb.svg
      alt: ADB 管理
      width: 36
      height: 36
      wrap: true
    title: ADB 管理
    details: 一次性命令与交互 Shell<br>设备列表扫描与文件传输
    link: /01-MCP设计/LV045-ADB-Shell传输组件
  - icon:
      src: /icons/session.svg
      alt: 会话管理
      width: 36
      height: 36
      wrap: true
    title: 会话管理
    details: 多通道独立会话与并发控制<br>统一会话注册与状态查询
    link: /01-MCP设计/LV020-会话管理
  - icon:
      src: /icons/login.svg
      alt: 一键登录
      width: 36
      height: 36
      wrap: true
    title: 一键登录
    details: 自动识别提示符与 PSH 状态<br>自动解锁并进入可交互 Shell
    link: /01-MCP设计/LV050-一键登录命令分析
  - icon:
      src: /icons/architecture.svg
      alt: 无状态架构
      width: 36
      height: 36
      wrap: true
    title: 无状态架构
    details: 请求自包含与 Header 路由<br>无握手、透明重试与容错
    link: /01-MCP设计/LV010-无状态架构演进
  - icon:
      src: /icons/deploy.svg
      alt: 部署与远程
      width: 36
      height: 36
      wrap: true
    title: 部署与远程
    details: 反向隧道、Cloudflare 隧道<br>CNB 云环境与 exe 打包方案
    link: /02-部署与远程/LV015-公网反向隧道跨机部署方案
  - icon:
      src: /icons/guide.svg
      alt: 使用指南
      width: 36
      height: 36
      wrap: true
    title: 使用指南
    details: 配置指南、工具参考与排错<br>快速接入 Claude Code 等客户端
    link: /03-使用指南/LV005-配置指南
---
