---
layout: home

hero:
  name: Embedded MCP Toolkit
  text: 嵌入式设备远程管理 MCP 服务
  tagline: 通过 MCP 协议统一管理串口、SSH、ADB 设备，让 AI 编程助手直接操作真实硬件。
  image:
    src: /logo.svg
    alt: Embedded MCP Toolkit
  actions:
    - theme: brand
      text: 开始使用
      link: /03-使用指南/LV005-配置指南
    - theme: alt
      text: 项目简介
      link: /01-MCP设计/LV005-项目简介
    - theme: alt
      text: GitHub
      link: https://github.com/smk-h/embedded-mcp-toolkit

features:
  - icon: 🔌
    title: 多通道设备管理
    details: 支持串口、SSH、ADB 与本地 PowerShell，统一工具接口，同时保持多个独立会话。
  - icon: 🔐
    title: 一键登录与自动解锁
    details: 自动识别串口 / SSH 提示符、检测 PSH 状态并完成解锁，减少手工交互成本。
  - icon: 📡
    title: U-Boot 与 ZMODEM
    details: 支持串口进入 U-Boot 命令行、标记机制管理，以及经 ZMODEM / SFTP 传输文件。
  - icon: 🛠️
    title: 远程编译与 MCU 模式
    details: ssh_build 返回结构化编译错误与警告，串口支持 MCU 裸固件交互。
  - icon: 🧭
    title: 无状态架构演进
    details: 从有状态会话到无状态 MCP 的完整设计分析，覆盖路由、重试与容错。
  - icon: 🖥️
    title: 跨平台部署方案
    details: 提供反向隧道、Cloudflare 命名隧道、CNB 云环境、exe 打包等多种远程接入方案。
---

## 文档导航

### 01 · MCP 设计

- [项目简介](/01-MCP设计/LV005-项目简介)
- [无状态架构演进](/01-MCP设计/LV010-无状态架构演进)
- [交互式会话命令分析](/01-MCP设计/LV015-交互式会话命令分析)
- [会话管理](/01-MCP设计/LV020-会话管理)
- [工具超时机制](/01-MCP设计/LV025-工具超时机制)
- [exec 超时机制](/01-MCP设计/LV095-exec超时机制)

### 02 · 部署与远程

- [Linux 远程连接 Windows MCP 配置指南](/02-部署与远程/LV005-Linux远程连接Windows%20MCP配置指南)
- [sshd-config 手动配置](/02-部署与远程/LV010-sshd-config手动配置)
- [公网反向隧道跨机部署方案](/02-部署与远程/LV015-公网反向隧道跨机部署方案)
- [本地 MCP 配置](/02-部署与远程/LV045-本地MCP配置)
- [exe 打包指南](/02-部署与远程/LV040-exe打包指南)

### 03 · 使用指南

- [配置指南](/03-使用指南/LV005-配置指南)
- [工具参考](/03-使用指南/LV010-工具参考)
- [常见问题](/03-使用指南/LV020-常见问题)

## 本地开发

```bash
cd docs
npm install
npm run docs:dev
```

构建静态站点：

```bash
npm run docs:build
```

构建产物输出到 `docs/.vitepress/dist`，推送到 GitHub 后由 GitHub Actions 自动发布到 GitHub Pages。
