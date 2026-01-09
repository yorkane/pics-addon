# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

## 1. 项目概述
这是一个基于 Chrome Extension 的浏览器插件，旨在打通用户的私有图床系统 (PICS) 与 AI 内容生成平台(AIGC)之间的工作流。
核心目标：实现图片/提示词的双向流转（PICS <-> AIGC），并支持自动化批量执行。
AIGC 平台包括：
### flow https://labs.google/fx/tools/flow
### chatgpt https://chatgpt.com

## 3. 核心功能模块

### A. 浮动面板 (float Panel) 可独立窗口，可固定
- **展示**: PICS 图片墙（分页），每张图包含缩略图、Prompt 文本。
- **操作**:
  - "Apply": 将 Prompt 填入 Davinci 输入框，并将图片作为参考图上传。
  - "Queue": 加入批量执行队列。
  - ""
  - "Save Current": 主动抓取当前 Davinci 生成结果保存回 PICS。

### B. 核心难点：远程图片模拟上传 (File Injection)
**Constraint**: 浏览器不允许直接设置 file input 的 value。
**Solution**:
1. **Background Fetch**: Service Worker 负责绕过 CORS 请求 PICS 图片 URL，获取 ArrayBuffer/Base64。
2. **Data Transfer**: Content Script 接收数据，转换成 Blob -> File 对象。
3. **Event Dispatch**: 使用 `DataTransfer` 对象赋值给 `<input type="file" />` 并手动触发 `change` 和 `input` 事件（适配 React/Vue 框架）。

### C. 自动化结果抓取 (Auto-Save)
- 使用 `MutationObserver` 监听 Davinci 的生成区域。
- 当检测到新图片生成（通常是 DOM 变化或 Loading 消失）时，提取图片 URL。
- 发送给 PICS API 进行保存（包含图片与生成的元数据）。

### D. 批量执行器 (Batch Runner)
- 维护一个 Task Queue。
- 逻辑：Pop Task -> 填入 Prompt -> 注入参考图 -> 点击 Generate -> 等待生成结束信号 -> 保存结果 -> Loop。

### E. PICS API 接口使用nocobase的标准
测试用的API key: 'Authorization: Bearer sk-token'
请参考API描述:
https://noco.ai-t.wtvdev.com/api/swagger:get?ns=collections%2Fc_s3_images



图片对应的数据:
https://noco.ai-t.wtvdev.com/api/c_s3_images:list?filter=%7B%7D'

修改单个图片数据：
POST https://noco.ai-t.wtvdev.com/api/c_s3_images:update
单出单个图片数据
POST https://noco.ai-t.wtvdev.com/api/c_s3_images:destroy



### 上传接口示例：
上传本地文件:
```
curl -X POST -F "files=@d:\1.jpg" https://s30.ai-r.wtvdev.com/webhook/noco-s30file -H "x-notrans: 0"

服务端响应:
Response:
{"url":"/image/86/b6/12/990b61eee4f9d722025a7f8447.webp","thumb":"/image/thumb/86b612990b61eee4f9d722025a7f8447.webp","host":"https://s30.ai-r.wtvdev.com"}

根据配置为Host 加上suffix 默认为`noco`
缩略图： https://s30.ai-r.wtvdev.com/noco/image/thumb/86b612990b61eee4f9d722025a7f8447.webp

未压缩图：https://s30.ai-r.wtvdev.com/noco/image/86/b6/12/990b61eee4f9d722025a7f8447.webp
```


## Development Commands

```bash
# Install dependencies (from project root)
pnpm install

# Build all workspace packages first (required)
pnpm run build

# Development mode (builds and runs extension with auto-reload)
pnpm run dev

# Build production extension
pnpm run build

# Package extension as ZIP for Chrome Web Store
pnpm run pack-extension
```
