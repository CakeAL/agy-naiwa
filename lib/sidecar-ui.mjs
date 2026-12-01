import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function findPreloadJs(env = process.env) {
  const candidates = [
    env.ANTIGRAVITY_APP_DATA_DIR && join(env.ANTIGRAVITY_APP_DATA_DIR, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
    join(homedir(), '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js')
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) {
      try { return readFileSync(p, 'utf8'); } catch {}
    }
  }
  return '';
}

function readJsonBody(req, maxBytes = 3 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('请求体过大（上限 3 MB）'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) { resolve({}); return; }
      try { resolve(JSON.parse(text)); }
      catch { reject(new Error('JSON 格式无效')); }
    });
    req.on('error', reject);
  });
}

function renderPanelHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>奶蛙主题 · Agy Naiwa</title>
  <script src="/preload.js"></script>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #fafafa;
      --fg: #181a20;
      --muted: #666c7a;
      --card: rgba(127, 127, 127, 0.06);
      --border: rgba(127, 127, 127, 0.2);
      --accent: #f2b418;
      --accent-fg: #1f1907;
      --danger: #e5484d;
      --ok: #10b981;
      --warn: #f59e0b;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #171923;
        --fg: #eef1f8;
        --muted: #9aa3b5;
        --card: rgba(255, 255, 255, 0.045);
        --border: rgba(255, 255, 255, 0.12);
      }
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    body {
      margin: 0;
      padding: 14px 14px 96px;
      background: var(--background, var(--bg));
      color: var(--foreground, var(--fg));
      font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .corner-naiwa {
      position: fixed;
      right: 10px;
      bottom: 0;
      width: 132px;
      height: auto;
      pointer-events: none;
      user-select: none;
      -webkit-user-select: none;
      z-index: 0;
      opacity: 0;
      transform: translateY(14px);
      transition: opacity 420ms ease, transform 480ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .corner-naiwa.visible {
      opacity: 0.8;
      transform: translateY(0);
    }
    .wrap {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-width: 560px;
      margin: 0 auto;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand img {
      width: 32px;
      height: 32px;
      object-fit: contain;
    }
    .brand h1 {
      margin: 0;
      font-size: 15px;
      font-weight: 650;
    }
    .brand p {
      margin: 0;
      font-size: 11.5px;
      color: var(--muted);
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid var(--border);
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--warn);
    }
    .dot.ok { background: var(--ok); }
    .stage {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-top: 12px;
    }
    .stage-box {
      border: 1px dashed var(--border);
      border-radius: 10px;
      padding: 10px 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 98px;
      text-align: center;
      position: relative;
    }
    .stage-box span.lbl {
      font-size: 11px;
      color: var(--muted);
    }
    .logo-test-btn {
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
      display: inline-flex;
      transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .logo-test-btn:hover { transform: scale(1.08); }
    .logo-test-btn:active { transform: scale(0.92); }
    .logo-test-btn.laughing { animation: panel-laugh 620ms ease; }
    @keyframes panel-laugh {
      0%, 100% { transform: scale(1) rotate(0deg); }
      20% { transform: scale(1.16, 0.88) rotate(-6deg); }
      45% { transform: scale(0.92, 1.14) rotate(6deg); }
      70% { transform: scale(1.08, 0.94) rotate(-4deg); }
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 0;
      border-bottom: 1px solid var(--border);
    }
    .row:last-child { border-bottom: none; padding-bottom: 0; }
    .row:first-child { padding-top: 0; }
    .row-info { flex: 1; min-width: 0; }
    .row-title { font-weight: 600; font-size: 13px; }
    .row-desc { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
    .switch {
      position: relative;
      display: inline-block;
      width: 40px;
      height: 22px;
      flex-shrink: 0;
    }
    .switch input { opacity: 0; width: 0; height: 0; }
    .slider {
      position: absolute;
      inset: 0;
      cursor: pointer;
      background: rgba(127, 127, 127, 0.35);
      border-radius: 999px;
      transition: background 180ms ease;
    }
    .slider::before {
      content: "";
      position: absolute;
      width: 16px;
      height: 16px;
      left: 3px;
      top: 3px;
      border-radius: 50%;
      background: #fff;
      transition: transform 180ms ease;
    }
    .switch input:checked + .slider { background: var(--accent); }
    .switch input:checked + .slider::before { transform: translateX(18px); }
    .sub-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
    .btn {
      appearance: none;
      border: 1px solid var(--border);
      background: rgba(127, 127, 127, 0.1);
      color: inherit;
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 12px;
      cursor: pointer;
    }
    .btn:hover { background: rgba(127, 127, 127, 0.18); }
    .btn.primary {
      background: var(--accent);
      color: var(--accent-fg);
      border-color: transparent;
      font-weight: 600;
    }
    .btn.danger {
      color: var(--danger);
      border-color: rgba(229, 72, 77, 0.35);
    }
    input[type="range"] {
      accent-color: var(--accent);
      vertical-align: middle;
    }
    .notice {
      font-size: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.32);
    }
    .toast {
      font-size: 12px;
      color: var(--muted);
      min-height: 18px;
    }
    .footer-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <section class="card">
      <div class="header">
        <div class="brand">
          <img id="brand-logo" alt="Naiwa" />
          <div>
            <h1>奶蛙主题 · Agy Naiwa</h1>
            <p>Antigravity 奶娃视觉与音效定制</p>
          </div>
        </div>
        <div class="pill">
          <span class="dot" id="cdp-dot"></span>
          <span id="cdp-status-text">检查连接中…</span>
        </div>
      </div>

      <div id="cdp-warn" class="notice" style="margin-top:10px" hidden>
        当前未检测到 Antigravity 调试端口（<code>DevToolsActivePort</code>），新建会话页与侧边栏替换暂无法注入。请使用带 <code>--remote-debugging-port</code> 参数的方式启动 Antigravity（与 Powertools 共用端口即可）。
      </div>

      <div class="stage">
        <div class="stage-box">
          <button type="button" class="logo-test-btn" id="preview-logo-btn" title="点击试听奶娃大笑">
            <img id="preview-logo-img" width="52" height="52" style="object-fit:contain" alt="奶娃 Logo" />
          </button>
          <span class="lbl">新会话 Logo（点击试听）</span>
        </div>
        <div class="stage-box">
          <img id="preview-think-img" width="24" height="24" style="object-fit:contain" alt="奶蛙托腮" />
          <span class="lbl">侧边栏思考标志</span>
        </div>
        <div class="stage-box">
          <img id="preview-app-img" width="52" height="52" style="object-fit:contain" alt="应用图标" />
          <span class="lbl">macOS 应用图标</span>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="row">
        <div class="row-info">
          <div class="row-title">启用奶蛙主题（界面修改总开关）</div>
          <div class="row-desc">关闭后立即还原原生 Antigravity Logo 与四点思考标志</div>
        </div>
        <label class="switch"><input type="checkbox" id="sw-enabled" /><span class="slider"></span></label>
      </div>

      <div class="row">
        <div class="row-info">
          <div class="row-title">替换新建会话页 Logo</div>
          <div class="row-desc">将空白会话欢迎页的 A 形标志替换为奶娃</div>
        </div>
        <label class="switch"><input type="checkbox" id="sw-logo" /><span class="slider"></span></label>
      </div>

      <div class="row">
        <div class="row-info">
          <div class="row-title">点击 Logo 播放奶娃大笑</div>
          <div class="row-desc" id="audio-desc">当前音效：默认奶娃大笑原声</div>
          <div class="sub-controls">
            <label style="font-size:12px">音量 <input type="range" id="rng-volume" min="0" max="100" step="5" style="width:92px" /> <span id="val-volume">85%</span></label>
            <button type="button" class="btn" id="btn-test-laugh">试听</button>
            <label class="btn" style="display:inline-flex;align-items:center">
              上传自定义音频
              <input type="file" id="file-audio" accept="audio/*" hidden />
            </label>
            <button type="button" class="btn" id="btn-reset-audio" hidden>恢复默认</button>
          </div>
        </div>
        <label class="switch"><input type="checkbox" id="sw-laugh" /><span class="slider"></span></label>
      </div>

      <div class="row">
        <div class="row-info">
          <div class="row-title">替换侧边栏四点思考标志</div>
          <div class="row-desc">将运行中会话旁的四点动画替换为抠图奶蛙托腮</div>
          <div class="sub-controls">
            <label style="font-size:12px">大小 <input type="range" id="rng-think-size" min="16" max="28" step="1" style="width:92px" /> <span id="val-think-size">22px</span></label>
          </div>
        </div>
        <label class="switch"><input type="checkbox" id="sw-thinking" /><span class="slider"></span></label>
      </div>

      <div class="row" id="app-icon-row">
        <div class="row-info">
          <div class="row-title">修改 Antigravity 应用图标（macOS）</div>
          <div class="row-desc" id="app-icon-desc">关闭后会立刻恢复 Antigravity 原版应用图标</div>
          <div class="sub-controls">
            <button type="button" class="btn" id="btn-refresh-dock">刷新 Dock 图标缓存</button>
          </div>
        </div>
        <label class="switch"><input type="checkbox" id="sw-app-icon" /><span class="slider"></span></label>
      </div>
    </section>

    <section class="card">
      <div class="footer-actions">
        <span class="toast" id="toast">已就绪</span>
        <button type="button" class="btn danger" id="btn-reset-all">一键关闭并恢复全部默认</button>
      </div>
    </section>
  </div>
  <img id="corner-naiwa" class="corner-naiwa" alt="" aria-hidden="true" hidden />

  <script>
    (() => {
      const params = new URLSearchParams(location.search);
      const token = params.get('token') || '';
      const $ = id => document.getElementById(id);

      let audioState = { base64: '', mime: 'audio/mpeg', isCustom: false, fileName: '' };
      let currentVolume = 0.85;
      let audioCtx = null;
      let decodedBuf = null;
      let decodedKey = '';

      function authUrl(path) {
        return token ? path + (path.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token) : path;
      }

      function headers(json = false) {
        const h = {};
        if (token) h['x-sidecar-token'] = token;
        if (json) h['Content-Type'] = 'application/json';
        return h;
      }

      function setToast(msg) {
        $('toast').textContent = msg;
      }

      async function playPreviewAudio() {
        if (!audioState.base64) return;
        const btn = $('preview-logo-btn');
        btn.classList.remove('laughing');
        void btn.offsetWidth;
        btn.classList.add('laughing');
        setTimeout(() => btn.classList.remove('laughing'), 650);

        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (Ctx) {
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
            const key = audioState.mime + ':' + audioState.base64.length + ':' + audioState.base64.slice(0, 24);
            if (!decodedBuf || decodedKey !== key) {
              const bin = atob(audioState.base64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              decodedBuf = await audioCtx.decodeAudioData(bytes.buffer);
              decodedKey = key;
            }
            const src = audioCtx.createBufferSource();
            src.buffer = decodedBuf;
            const gain = audioCtx.createGain();
            gain.gain.value = currentVolume;
            src.connect(gain);
            gain.connect(audioCtx.destination);
            src.start(0);
            return;
          }
        } catch {}
        try {
          const a = new Audio('data:' + audioState.mime + ';base64,' + audioState.base64);
          a.volume = currentVolume;
          void a.play();
        } catch {}
      }

      function renderStatus(data) {
        const s = data.settings || {};
        $('sw-enabled').checked = s.enabled !== false;
        $('sw-logo').checked = s.replaceNewChatLogo !== false;
        $('sw-laugh').checked = s.enableClickLaugh !== false;
        $('sw-thinking').checked = s.replaceThinkingIndicator !== false;
        $('sw-app-icon').checked = s.replaceAppIcon !== false;

        currentVolume = typeof s.laughVolume === 'number' ? s.laughVolume : 0.85;
        $('rng-volume').value = String(Math.round(currentVolume * 100));
        $('val-volume').textContent = Math.round(currentVolume * 100) + '%';

        const thinkSize = s.thinkingIconSize || 22;
        $('rng-think-size').value = String(thinkSize);
        $('val-think-size').textContent = thinkSize + 'px';
        $('preview-think-img').width = thinkSize;
        $('preview-think-img').height = thinkSize;

        if (data.assets) {
          if (data.assets.logoDataUrl) {
            $('brand-logo').src = data.assets.logoDataUrl;
            $('preview-logo-img').src = data.assets.logoDataUrl;
          }
          if (data.assets.thinkingDataUrl) $('preview-think-img').src = data.assets.thinkingDataUrl;
          if (data.assets.appIconDataUrl) $('preview-app-img').src = data.assets.appIconDataUrl;
          if (data.assets.standDataUrl) {
            const cornerEl = $('corner-naiwa');
            if (cornerEl.getAttribute('src') !== data.assets.standDataUrl) {
              cornerEl.src = data.assets.standDataUrl;
            }
            if (cornerEl.hidden) {
              cornerEl.hidden = false;
              requestAnimationFrame(() => cornerEl.classList.add('visible'));
            }
          }
          audioState = {
            base64: data.assets.laughAudioBase64 || '',
            mime: data.assets.laughAudioMime || 'audio/mpeg',
            isCustom: Boolean(data.audio?.isCustom),
            fileName: data.audio?.fileName || ''
          };
          $('audio-desc').textContent = audioState.isCustom
            ? '当前音效：自定义 (' + audioState.fileName + ')'
            : '当前音效：默认奶娃大笑原声';
          $('btn-reset-audio').hidden = !audioState.isCustom;
        }

        const cdp = data.cdp || {};
        $('cdp-dot').classList.toggle('ok', Boolean(cdp.debugPortFound && cdp.connectedWindows > 0));
        if (cdp.debugPortFound && cdp.connectedWindows > 0) {
          $('cdp-status-text').textContent = '已连接 ' + cdp.connectedWindows + ' 个窗口';
          $('cdp-warn').hidden = true;
        } else if (cdp.debugPortFound) {
          $('cdp-status-text').textContent = '调试端口就绪，等待窗口';
          $('cdp-warn').hidden = true;
        } else {
          $('cdp-status-text').textContent = '未检测到调试端口';
          $('cdp-warn').hidden = false;
        }

        const icon = data.appIcon || {};
        if (icon.supported === false) {
          $('sw-app-icon').disabled = true;
          $('btn-refresh-dock').disabled = true;
          $('app-icon-desc').textContent = icon.message || '仅 macOS 支持自动替换应用图标';
        } else {
          $('sw-app-icon').disabled = false;
          $('btn-refresh-dock').disabled = false;
          $('app-icon-desc').textContent = icon.customIconApplied
            ? '当前状态：已替换为奶娃图标（若 Dock 未刷新可点击下方刷新）'
            : '当前状态：原版 Antigravity 图标';
        }
      }

      async function loadStatus() {
        try {
          const res = await fetch(authUrl('/api/status'), { headers: headers(false) });
          if (res.ok) renderStatus(await res.json());
        } catch {}
      }

      async function patchSettings(patch, message = '设置已保存并实时生效') {
        setToast('正在应用…');
        try {
          const res = await fetch(authUrl('/api/settings'), {
            method: 'POST',
            headers: headers(true),
            body: JSON.stringify(patch)
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || '保存失败');
          renderStatus(data);
          setToast(data.iconError ? ('警告：' + data.iconError) : message);
        } catch (err) {
          setToast('操作失败：' + (err.message || '未知错误'));
          await loadStatus();
        }
      }

      $('sw-enabled').addEventListener('change', e => patchSettings({ enabled: e.target.checked }));
      $('sw-logo').addEventListener('change', e => patchSettings({ replaceNewChatLogo: e.target.checked }));
      $('sw-laugh').addEventListener('change', e => patchSettings({ enableClickLaugh: e.target.checked }));
      $('sw-thinking').addEventListener('change', e => patchSettings({ replaceThinkingIndicator: e.target.checked }));
      $('sw-app-icon').addEventListener('change', e => patchSettings(
        { replaceAppIcon: e.target.checked },
        e.target.checked ? '已将 Antigravity 应用图标设为奶娃' : '已恢复 Antigravity 原版应用图标'
      ));

      $('rng-volume').addEventListener('input', e => {
        const pct = Number(e.target.value);
        currentVolume = pct / 100;
        $('val-volume').textContent = pct + '%';
      });
      $('rng-volume').addEventListener('change', e => {
        patchSettings({ laughVolume: Number(e.target.value) / 100 });
      });

      $('rng-think-size').addEventListener('input', e => {
        const px = Number(e.target.value);
        $('val-think-size').textContent = px + 'px';
        $('preview-think-img').width = px;
        $('preview-think-img').height = px;
      });
      $('rng-think-size').addEventListener('change', e => {
        patchSettings({ thinkingIconSize: Number(e.target.value) });
      });

      $('preview-logo-btn').addEventListener('click', playPreviewAudio);
      $('btn-test-laugh').addEventListener('click', playPreviewAudio);

      $('file-audio').addEventListener('change', async e => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
          setToast('音频文件不能超过 2 MB');
          e.target.value = '';
          return;
        }
        setToast('正在上传自定义音效…');
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const b64 = btoa(bin);
        try {
          const res = await fetch(authUrl('/api/audio'), {
            method: 'POST',
            headers: headers(true),
            body: JSON.stringify({ fileName: file.name, base64: b64 })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || '上传失败');
          renderStatus(data);
          setToast('已切换为自定义音效：' + file.name);
        } catch (err) {
          setToast('上传失败：' + (err.message || '未知错误'));
        }
        e.target.value = '';
      });

      $('btn-reset-audio').addEventListener('click', async () => {
        setToast('正在恢复默认音效…');
        const res = await fetch(authUrl('/api/audio'), { method: 'DELETE', headers: headers(false) });
        const data = await res.json();
        if (res.ok) {
          renderStatus(data);
          setToast('已恢复默认奶娃大笑音效');
        }
      });

      $('btn-refresh-dock').addEventListener('click', async () => {
        setToast('正在刷新 Dock…');
        const res = await fetch(authUrl('/api/app-icon/refresh-dock'), { method: 'POST', headers: headers(false) });
        const data = await res.json();
        setToast(data.ok ? '已通知 macOS Dock 刷新图标' : ('刷新失败：' + (data.error || '未知错误')));
      });

      $('btn-reset-all').addEventListener('click', async () => {
        setToast('正在关闭修改并恢复全部默认…');
        const res = await fetch(authUrl('/api/reset-all'), { method: 'POST', headers: headers(false) });
        const data = await res.json();
        if (res.ok) {
          renderStatus(data);
          setToast('已关闭所有界面修改并恢复原版应用图标');
        }
      });

      void loadStatus();
      setInterval(loadStatus, 4000);
    })();
  </script>
</body>
</html>`;
}

export function createSidecarRequestHandler({
  port = 0,
  token = '',
  getStatusPayload,
  onPatchSettings,
  onUploadAudio,
  onClearAudio,
  onRefreshDock,
  onResetAll,
  env = process.env
} = {}) {
  const preloadJs = findPreloadJs(env);
  const cleanToken = typeof token === 'string' ? token.trim() : '';

  const authorized = (req, url) => {
    if (url.pathname === '/preload.js') return true;
    if (!cleanToken) return false;
    const rawHeader = req.headers?.['x-sidecar-token'];
    const provided = String((Array.isArray(rawHeader) ? rawHeader[0] : rawHeader) || url.searchParams.get('token') || '');
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(cleanToken, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  };

  const sendJson = (res, statusCode, obj) => {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };

  return async (req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${port || 80}`);
    if (req.method === 'GET' && url.pathname === '/preload.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(preloadJs);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderPanelHtml());
      return;
    }
    if (!authorized(req, url)) {
      sendJson(res, 401, { error: 'unauthorized' });
      return;
    }

    try {
      if (req.method === 'GET' && url.pathname === '/api/status') {
        sendJson(res, 200, await getStatusPayload());
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/settings') {
        const body = await readJsonBody(req);
        sendJson(res, 200, await onPatchSettings(body));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/audio') {
        const body = await readJsonBody(req);
        sendJson(res, 200, await onUploadAudio(body));
        return;
      }
      if (req.method === 'DELETE' && url.pathname === '/api/audio') {
        sendJson(res, 200, await onClearAudio());
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/app-icon/refresh-dock') {
        sendJson(res, 200, await onRefreshDock());
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/reset-all') {
        sendJson(res, 200, await onResetAll());
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    } catch (err) {
      sendJson(res, 500, { error: err?.message || '服务器内部错误' });
    }
  };
}

export function startSidecarWebUi({
  port = Number(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || 0),
  token = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN || '',
  getStatusPayload,
  onPatchSettings,
  onUploadAudio,
  onClearAudio,
  onRefreshDock,
  onResetAll,
  env = process.env
} = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return Promise.resolve({ port: 0, close: async () => {} });
  }
  const handler = createSidecarRequestHandler({
    port,
    token,
    getStatusPayload,
    onPatchSettings,
    onUploadAudio,
    onClearAudio,
    onRefreshDock,
    onResetAll,
    env
  });
  const server = createServer(handler);

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        port: typeof addr === 'object' && addr ? addr.port : port,
        close: () => new Promise(done => server.close(() => done()))
      });
    });
  });
}
