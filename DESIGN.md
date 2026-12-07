# DESIGN.md

## 品牌与视觉方向
- 气质：专业、克制、高效的企业级 SaaS 平台
- 意象锚点：清晨的金融交易大厅——深蓝屏幕、冷白灯光、信息密度高但层次分明

## Design Tokens

### 色彩
- 主色（品牌蓝）：#1e3a5f — 深海蓝，体现专业与信赖
- 辅助色（交互蓝）：#2563eb — 按钮、链接、活跃状态
- 侧边栏背景：#0f172a — 深蓝近黑，沉稳
- 侧边栏文字：#94a3b8 — 柔和灰蓝
- 侧边栏激活态：#1e293b 背景 + #ffffff 文字
- 主内容区背景：#f8fafc — 极浅灰白
- 卡片背景：#ffffff
- 边框色：#e2e8f0
- 文字主色：#1e293b
- 文字次色：#64748b
- 成功色：#10b981
- 警告色：#f59e0b
- 危险色：#ef4444

### 字体
- 字体族：Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
- 中文回退："PingFang SC", "Microsoft YaHei", sans-serif
- 标题：font-weight 600-700
- 正文：font-weight 400
- 辅助文字：font-weight 500, text-transform uppercase, letter-spacing

### 间距
- 基础单位：4px
- 卡片内边距：24px
- 页面内边距：24px-32px
- 侧边栏宽度：展开 260px，折叠 64px
- 顶栏高度：64px

### 圆角
- 卡片：8px
- 按钮：6px
- 输入框：6px
- 头像：50%

### 阴影
- 卡片：0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)
- 下拉菜单：0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)

## 布局与响应式
- 左侧固定侧边栏 + 顶栏 + 主内容区
- 侧边栏可折叠为图标模式
- PC 端优先，最小宽度 1024px

## 交互与状态
- 过渡动画：150ms ease-in-out
- 悬停效果：背景色微变 + 轻微阴影
- 按钮点击：scale(0.98) 微缩

## 设计禁忌
- 不使用渐变背景
- 不使用圆角超过 12px
- 不使用过于鲜艳的色彩（如荧光色）
- 不使用大面积纯黑背景
- 避免过多装饰性元素
