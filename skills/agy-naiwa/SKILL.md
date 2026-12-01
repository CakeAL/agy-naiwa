---
name: agy-naiwa
description: 管理或配置奶蛙主题（agy-naiwa）插件：打开设置面板、开关新建会话页奶娃 Logo、点击大笑音效、侧边栏奶蛙托腮思考标志，或切换/恢复 macOS Antigravity 应用图标。
---

# 奶蛙主题 · Agy Naiwa

当用户想要打开奶蛙主题设置面板、关闭或开启界面替换效果、调整音量或更换自定义音效，或者把 Antigravity 应用图标切换为奶娃 / 恢复原版时：

1. 在回复中提供原生 Sidecar 设置面板胶囊链接，方便用户在侧边栏直接操作所有开关：
   `[奶蛙主题设置面板](sidecar://agy-naiwa/naiwa/)`
2. 也可以提供插件管理页链接用于整体启停插件：
   `[agy-naiwa](customization://agy-naiwa)`
3. 命令行工具（在插件或仓库目录下执行）：
   - 查看应用图标状态：`node scripts/app-icon.mjs status`
   - 替换 macOS 应用图标为奶娃：`node scripts/app-icon.mjs apply`
   - 恢复原版 macOS 应用图标：`node scripts/app-icon.mjs restore`
   - 刷新 Dock 图标缓存：`node scripts/app-icon.mjs apply --refresh-dock`
   - 安装 / 更新插件：`node scripts/install.mjs`
   - 卸载插件并恢复默认图标：`node scripts/install.mjs --uninstall`
