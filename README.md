# 奶蛙主题 · Agy Naiwa

把 Google Antigravity 客户端的新建会话页 Logo、侧边栏四点思考标志以及 macOS 应用图标统统变成可爱的奶蛙 / 奶娃，支持点击 Logo 播放奶娃大笑原声，并提供完整可随时关闭与恢复原版的设置面板。

![](./naiwa.jpeg)

## 💡 灵感来源与素材致谢

- 灵感来自：[X 上的 Found Jiang：“I’ve always felt that the Antigravity icon looks very familiar🤔…Now I no longer have any reason to refuse it🤣🤣(no offense js for fun😝@eliza_huang #Antigravity #naiwa https://t.co/k5TaogW0fW” / X](https://x.com/FoundJ48340/status/2127319762246197701)
- 奶蛙参考图与原生大笑音频素材来源：[奶蛙图片与表情包图库 | Naiwa Hub](https://naiwahub.com/zh/memes)

## ✨ 主要功能

1. **新建会话页奶娃 Logo**：
   - 非破坏性隐藏空白新建会话页面的官方 A 形 Logo，替换为贴合 Antigravity A 形轮廓的立体奶娃 Logo。
2. **点击 Logo 播放奶娃大笑**：
   - 左键点击新建会话页的奶娃 Logo，会触发 Q 弹大笑动画与「哈哈哈哈」气泡，并播放剪辑自 Naiwa Hub 奶蛙大笑原片的原声音效（支持调节音量、试听及上传自定义音频）。
   - 右键点击奶娃 Logo，可直接在页面内打开快捷开关浮窗。
3. **侧边栏四点思考标志 → 奶蛙托腮**：
   - 自动识别左侧会话列表与子代理行中的 2×2 四点加载/思考指示器，将其替换为**已去除白色背景的透明抠图「奶蛙托腮望向侧面」**图标（支持 `16px–28px` 大小调节）。
4. **macOS 应用图标切换与无损恢复**：
   - 通过 macOS 原生 `NSWorkspace.setIcon` 为 `/Applications/Antigravity.app` 设置定制奶蛙应用图标，不修改 `app.asar` 或破坏应用签名，随时一键恢复原版图标。
5. **独立全量开关与一键恢复默认**：
   - 提供原生 Sidecar 设置面板（`sidecar://agy-naiwa/naiwa/`），每一项修改均可单独关闭；点击「一键关闭并恢复全部默认」可瞬间还原原生页面元素与原版应用图标。

## 📦 安装与使用

### 1. 安装插件

```bash
node scripts/install.mjs --apply-icon
```

（若暂不修改 macOS 应用图标，运行 `node scripts/install.mjs` 即可。）

### 2. 开启桌面端界面注入

本插件通过 Antigravity 本地调试端口（`DevToolsActivePort`）无损注入渲染层修改，与 `agy-powertools` 共用同一端口机制。请使用带 `--remote-debugging-port` 参数的方式启动 Antigravity（若已使用 Powertools 自动带参启动则无需额外配置）。

### 3. 管理设置与图标

- 在 Antigravity 右侧边栏打开 **「奶蛙主题」** Sidecar 设置面板，或右键点击新会话页的奶娃 Logo 进行快捷开关。
- 命令行切换 / 恢复 macOS 应用图标：

```bash
# 查看应用图标状态
node scripts/app-icon.mjs status

# 替换为奶娃图标（可选 --refresh-dock 刷新 Dock 缓存）
node scripts/app-icon.mjs apply --refresh-dock

# 恢复原版 Antigravity 图标
node scripts/app-icon.mjs restore --refresh-dock
```

### 4. 安全卸载

```bash
node scripts/install.mjs --uninstall
```

卸载脚本会自动恢复 `/Applications/Antigravity.app` 的原版图标并清理 `~/.gemini/config/plugins/agy-naiwa/`。
