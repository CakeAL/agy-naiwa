// Browser-side UI script injected into Antigravity Hub renderer windows via CDP.
// Never removes React-owned DOM nodes; hides matched targets non-destructively and pairs siblings.
export function buildInjectedScript(initialPayload) {
  const fnSource = function initAgyNaiwa(payload) {
    const NS = '__agyNaiwa';
    if (globalThis[NS] && typeof globalThis[NS].dispose === 'function') {
      try { globalThis[NS].dispose(); } catch {}
    }

    const STYLE_ID = 'agy-naiwa-style';
    const POPOVER_ID = 'agy-naiwa-popover';
    const LOGO_HIDDEN_ATTR = 'data-agy-naiwa-hidden-logo';
    const SPINNER_HIDDEN_ATTR = 'data-agy-naiwa-hidden-spinner';
    const LOGO_BTN_ATTR = 'data-agy-naiwa-logo';
    const THINKING_IMG_ATTR = 'data-agy-naiwa-thinking-icon';
    const SETTINGS_HOST_ATTR = 'data-agy-naiwa-settings-host';

    let config = normalizePayload(payload);
    let disposed = false;
    let observer = null;
    let syncTimer = null;
    let settleTimer = null;
    let audioCtx = null;
    let decodedAudioBuffer = null;
    let decodedAudioKey = '';
    let decodingPromise = null;

    // Map<OriginalElement, CompanionElement>
    const logoPairs = new Map();
    const spinnerPairs = new Map();
    const settingsHosts = new Set();

    function normalizePayload(raw) {
      const p = raw && typeof raw === 'object' ? raw : {};
      const s = p.settings && typeof p.settings === 'object' ? p.settings : {};
      const a = p.assets && typeof p.assets === 'object' ? p.assets : {};
      return {
        settings: {
          enabled: s.enabled !== false,
          replaceNewChatLogo: s.replaceNewChatLogo !== false,
          enableClickLaugh: s.enableClickLaugh !== false,
          laughVolume: typeof s.laughVolume === 'number' && Number.isFinite(s.laughVolume)
            ? Math.min(1, Math.max(0, s.laughVolume)) : 0.85,
          replaceThinkingIndicator: s.replaceThinkingIndicator !== false,
          thinkingIconSize: typeof s.thinkingIconSize === 'number' && Number.isFinite(s.thinkingIconSize)
            ? Math.min(28, Math.max(16, Math.round(s.thinkingIconSize))) : 22,
          replaceAppIcon: s.replaceAppIcon !== false
        },
        assets: {
          logoDataUrl: typeof a.logoDataUrl === 'string' ? a.logoDataUrl : '',
          thinkingDataUrl: typeof a.thinkingDataUrl === 'string' ? a.thinkingDataUrl : '',
          standDataUrl: typeof a.standDataUrl === 'string' ? a.standDataUrl : '',
          standBgDataUrl: typeof a.standBgDataUrl === 'string'
            ? a.standBgDataUrl
            : (typeof a.standDataUrl === 'string' ? a.standDataUrl : ''),
          laughAudioBase64: typeof a.laughAudioBase64 === 'string' ? a.laughAudioBase64 : '',
          laughAudioMime: typeof a.laughAudioMime === 'string' ? a.laughAudioMime : 'audio/mpeg'
        },
        platform: typeof p.platform === 'string' ? p.platform : ''
      };
    }

    function ensureStyle() {
      if (typeof document === 'undefined') return;
      let style = document.getElementById(STYLE_ID);
      const bgCss = config.assets.standBgDataUrl
        ? `background-image: url("${config.assets.standBgDataUrl}") !important;`
        : '';
      const css = `
        [${LOGO_HIDDEN_ATTR}="true"] { display: none !important; }
        [${SPINNER_HIDDEN_ATTR}="true"] { display: none !important; }
        .agy-naiwa-logo-btn {
          background: transparent;
          border: none;
          padding: 0;
          margin: 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          position: relative;
          outline: none;
          user-select: none;
          -webkit-user-select: none;
          transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1), filter 200ms ease;
        }
        .agy-naiwa-logo-btn:hover {
          transform: scale(1.07) translateY(-2px);
          filter: drop-shadow(0 6px 16px rgba(255, 204, 51, 0.28));
        }
        .agy-naiwa-logo-btn:active {
          transform: scale(0.93);
        }
        .agy-naiwa-logo-btn img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: contain;
          pointer-events: none;
        }
        @keyframes agy-naiwa-laugh-bounce {
          0% { transform: scale(1) rotate(0deg); }
          15% { transform: scale(1.16, 0.88) rotate(-6deg); }
          32% { transform: scale(0.92, 1.14) rotate(7deg) translateY(-5px); }
          48% { transform: scale(1.12, 0.92) rotate(-5deg) translateY(-2px); }
          66% { transform: scale(0.96, 1.08) rotate(4deg) translateY(-4px); }
          84% { transform: scale(1.04, 0.98) rotate(-2deg); }
          100% { transform: scale(1) rotate(0deg); }
        }
        .agy-naiwa-logo-btn.is-laughing {
          animation: agy-naiwa-laugh-bounce 680ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        @keyframes agy-naiwa-pop-float {
          0% { opacity: 0; transform: translate(-50%, 6px) scale(0.75); }
          18% { opacity: 1; transform: translate(-50%, -6px) scale(1.05); }
          80% { opacity: 1; transform: translate(-50%, -22px) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -32px) scale(0.92); }
        }
        .agy-naiwa-laugh-pop {
          position: absolute;
          left: 50%;
          top: -8px;
          transform: translateX(-50%);
          pointer-events: none;
          white-space: nowrap;
          font-size: 12px;
          font-weight: 600;
          padding: 3px 9px;
          border-radius: 999px;
          background: rgba(255, 212, 59, 0.96);
          color: #1f1b0d;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
          animation: agy-naiwa-pop-float 1100ms ease-out forwards;
          z-index: 5;
        }
        @keyframes agy-naiwa-think-bob {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-1.5px) rotate(-3deg); }
        }
        .agy-naiwa-thinking-img {
          width: var(--agy-naiwa-think-size, 22px);
          height: var(--agy-naiwa-think-size, 22px);
          object-fit: contain;
          display: inline-block;
          vertical-align: middle;
          flex-shrink: 0;
          pointer-events: none;
          user-select: none;
          -webkit-user-select: none;
          animation: agy-naiwa-think-bob 2.2s ease-in-out infinite;
        }
        [${SETTINGS_HOST_ATTR}="true"] {
          ${bgCss}
          background-repeat: no-repeat !important;
          background-position: right 14px bottom 0px !important;
          background-size: 160px auto !important;
          background-attachment: scroll !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .agy-naiwa-logo-btn.is-laughing,
          .agy-naiwa-thinking-img {
            animation: none !important;
          }
        }
        #${POPOVER_ID} {
          position: fixed;
          z-index: 2147483000;
          width: 248px;
          padding: 10px 12px;
          border-radius: 12px;
          background: var(--popover, #1e2230);
          color: var(--popover-foreground, #eef1f8);
          border: 1px solid var(--border, rgba(255, 255, 255, 0.14));
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
          font: 12px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          backdrop-filter: blur(12px);
        }
        #${POPOVER_ID} .agy-nw-pop-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-weight: 600;
          font-size: 12.5px;
          margin-bottom: 8px;
          padding-bottom: 6px;
          border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.1));
        }
        #${POPOVER_ID} .agy-nw-pop-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 5px 0;
          gap: 8px;
          cursor: pointer;
        }
        #${POPOVER_ID} .agy-nw-pop-row input[type="checkbox"] {
          accent-color: #f5b915;
          cursor: pointer;
          width: 15px;
          height: 15px;
        }
        #${POPOVER_ID} .agy-nw-pop-hint {
          margin-top: 6px;
          padding-top: 6px;
          border-top: 1px solid var(--border, rgba(255, 255, 255, 0.1));
          font-size: 11px;
          opacity: 0.72;
        }
      `;
      if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        (document.head || document.documentElement).appendChild(style);
      }
      if (style.textContent !== css) {
        style.textContent = css;
      }
      document.documentElement?.style?.setProperty?.(
        '--agy-naiwa-think-size',
        `${config.settings.thinkingIconSize}px`
      );
    }

    function base64ToArrayBuffer(b64) {
      const binary = atob(b64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes.buffer;
    }

    async function ensureDecodedAudio() {
      const b64 = config.assets.laughAudioBase64;
      if (!b64) return null;
      const key = `${config.assets.laughAudioMime}:${b64.length}:${b64.slice(0, 32)}`;
      if (decodedAudioBuffer && decodedAudioKey === key) return decodedAudioBuffer;
      if (decodingPromise && decodedAudioKey === key) return decodingPromise;
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtx) audioCtx = new AudioCtx();
      decodedAudioKey = key;
      decodingPromise = audioCtx.decodeAudioData(base64ToArrayBuffer(b64))
        .then(buf => {
          decodedAudioBuffer = buf;
          decodingPromise = null;
          return buf;
        })
        .catch(() => {
          decodingPromise = null;
          return null;
        });
      return decodingPromise;
    }

    async function playLaughAudio() {
      if (!config.settings.enableClickLaugh || !config.assets.laughAudioBase64) return;
      const volume = config.settings.laughVolume;
      if (volume <= 0) return;

      try {
        const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (AudioCtx) {
          if (!audioCtx) audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => {});
          }
          const buf = await ensureDecodedAudio();
          if (buf && audioCtx) {
            const source = audioCtx.createBufferSource();
            source.buffer = buf;
            const gain = audioCtx.createGain();
            gain.gain.value = volume;
            source.connect(gain);
            gain.connect(audioCtx.destination);
            source.start(0);
            return;
          }
        }
      } catch {}

      try {
        const audio = new Audio(`data:${config.assets.laughAudioMime};base64,${config.assets.laughAudioBase64}`);
        audio.volume = volume;
        void audio.play().catch(() => {});
      } catch {}
    }

    function sendHostPatch(patch) {
      try {
        if (typeof globalThis.__agyNaiwaHost === 'function') {
          globalThis.__agyNaiwaHost(JSON.stringify({ type: 'updateSettings', patch }));
        }
      } catch {}
    }

    function closePopover() {
      const existing = document.getElementById(POPOVER_ID);
      if (existing) existing.remove();
    }

    function openPopover(anchorEl, event) {
      closePopover();
      const pop = document.createElement('div');
      pop.id = POPOVER_ID;
      pop.setAttribute('data-agy-naiwa-popover', 'true');

      const header = document.createElement('div');
      header.className = 'agy-nw-pop-head';
      header.textContent = '奶蛙主题快捷开关';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '×';
      closeBtn.style.cssText = 'background:none;border:none;color:inherit;cursor:pointer;font-size:15px;line-height:1;padding:0 2px;';
      closeBtn.addEventListener('click', closePopover);
      header.appendChild(closeBtn);
      pop.appendChild(header);

      const items = [
        ['enabled', '启用奶蛙主题（总开关）'],
        ['replaceNewChatLogo', '替换新建会话页 Logo'],
        ['enableClickLaugh', '点击播放奶娃大笑'],
        ['replaceThinkingIndicator', '替换侧边栏四点思考']
      ];
      if (config.platform === 'darwin' || (typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || ''))) {
        items.push(['replaceAppIcon', '修改 macOS 应用图标']);
      }

      for (const [key, label] of items) {
        const row = document.createElement('label');
        row.className = 'agy-nw-pop-row';
        const span = document.createElement('span');
        span.textContent = label;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(config.settings[key]);
        cb.addEventListener('change', () => {
          const patch = { [key]: cb.checked };
          config.settings = { ...config.settings, ...patch };
          syncAll();
          sendHostPatch(patch);
        });
        row.appendChild(span);
        row.appendChild(cb);
        pop.appendChild(row);
      }

      const hint = document.createElement('div');
      hint.className = 'agy-nw-pop-hint';
      hint.textContent = '左键点击奶娃可听大笑，更多设置在右侧「奶蛙主题」面板';
      pop.appendChild(hint);

      document.body.appendChild(pop);
      const rect = anchorEl.getBoundingClientRect();
      const x = Math.min(window.innerWidth - 260, Math.max(12, event?.clientX || rect.right + 8));
      const y = Math.min(window.innerHeight - 230, Math.max(12, event?.clientY || rect.top));
      pop.style.left = `${x}px`;
      pop.style.top = `${y}px`;

      const onOutsideClick = e => {
        if (!pop.contains(e.target)) {
          closePopover();
          document.removeEventListener('mousedown', onOutsideClick, true);
        }
      };
      setTimeout(() => document.addEventListener('mousedown', onOutsideClick, true), 0);
    }

    function isExcludedLogoContext(el) {
      if (!el || typeof el.closest !== 'function') return true;
      if (el.closest(`[${LOGO_BTN_ATTR}],[${THINKING_IMG_ATTR}],#${POPOVER_ID}`)) return true;
      if (el.closest('.agy-sidebar-row,[data-testid="subagent-node"],.pt-run-item,nav,aside,header,footer')) return true;
      if (el.closest('[data-testid="user-input-step"],[data-testid="agent-response"],[data-testid="planner-response-text"],.surface-composer-card,[data-agy-powertools-root],[data-agy-management-page]')) return true;
      if (el.closest('button,a,[role="button"],[role="menuitem"]')) return true;
      return false;
    }

    function isOfficialLogoSvg(svg, hasMessages) {
      if (!svg || isExcludedLogoContext(svg)) return false;
      const viewBox = String(svg.getAttribute('viewBox') || '').trim();
      const paths = [...(svg.querySelectorAll('path') || [])];
      const hasAntigravityPath = paths.some(p => {
        const d = String(p.getAttribute('d') || '');
        return d.includes('144.248') || d.includes('151.748') || d.includes('128.31 28.125') || d.includes('89.8727');
      });

      const rect = svg.getBoundingClientRect?.();
      const w = rect && rect.width ? rect.width : Number(svg.getAttribute('width')) || 0;
      const h = rect && rect.height ? rect.height : Number(svg.getAttribute('height')) || 0;

      if ((hasAntigravityPath || viewBox === '0 0 180 180') && w >= 28 && h >= 28) {
        return true;
      }

      if (!hasMessages && w >= 40 && w <= 180 && h >= 40 && h <= 180 && paths.length >= 1 && paths.length <= 4) {
        // Check proximity to empty-state greeting or composer card in main view
        let cur = svg.parentElement;
        for (let depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
          const text = String(cur.textContent || '');
          if (/(?:build today|what should we|what can we|what are we|hey\b|今天|你好)/i.test(text) || cur.querySelector('.surface-composer-card,[data-testid="agent-input-box"]')) {
            return true;
          }
          cur = cur.parentElement;
        }
      }
      return false;
    }

    function clearLogoPairs() {
      for (const [orig, btn] of logoPairs.entries()) {
        try { orig.removeAttribute(LOGO_HIDDEN_ATTR); } catch {}
        try { btn.remove(); } catch {}
      }
      logoPairs.clear();
    }

    function syncLogos() {
      if (!config.settings.enabled || !config.settings.replaceNewChatLogo || !config.assets.logoDataUrl) {
        clearLogoPairs();
        return;
      }
      // Prune disconnected pairs first
      for (const [orig, btn] of logoPairs.entries()) {
        if (!orig.isConnected || !btn.isConnected) {
          try { orig.removeAttribute(LOGO_HIDDEN_ATTR); } catch {}
          try { btn.remove(); } catch {}
          logoPairs.delete(orig);
        }
      }

      const hasMessages = Boolean(document.querySelector('[data-testid="user-input-step"],[data-testid="agent-response"]'));
      const svgs = [...document.querySelectorAll('svg')];
      for (const svg of svgs) {
        if (logoPairs.has(svg)) continue;
        if (!isOfficialLogoSvg(svg, hasMessages)) continue;

        const rect = svg.getBoundingClientRect?.();
        const rawSize = rect ? Math.max(rect.width, rect.height) : 64;
        const size = Math.max(64, Math.min(128, Math.round(rawSize > 0 ? Math.max(rawSize * 1.15, 76) : 80)));

        svg.setAttribute(LOGO_HIDDEN_ATTR, 'true');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agy-naiwa-logo-btn';
        btn.setAttribute(LOGO_BTN_ATTR, 'true');
        btn.setAttribute('aria-label', '奶娃 Logo（点击听大笑，右键快捷设置）');
        btn.title = '点击听奶娃大笑 · 右键打开快捷设置';
        btn.style.width = `${size}px`;
        btn.style.height = `${size}px`;

        const img = document.createElement('img');
        img.src = config.assets.logoDataUrl;
        img.alt = 'Naiwa Antigravity Logo';
        btn.appendChild(img);

        btn.addEventListener('click', ev => {
          ev.stopPropagation();
          btn.classList.remove('is-laughing');
          void btn.offsetWidth;
          btn.classList.add('is-laughing');
          setTimeout(() => btn.classList.remove('is-laughing'), 700);

          if (config.settings.enableClickLaugh) {
            void playLaughAudio();
            const pop = document.createElement('span');
            pop.className = 'agy-naiwa-laugh-pop';
            const lines = ['哈哈哈哈 🤣', '嘎哈哈哈！', '哇哈哈哈哈 😆'];
            pop.textContent = lines[Math.floor(Math.random() * lines.length)];
            btn.appendChild(pop);
            setTimeout(() => pop.remove(), 1120);
          }
        });

        btn.addEventListener('contextmenu', ev => {
          ev.preventDefault();
          ev.stopPropagation();
          openPopover(btn, ev);
        });

        svg.insertAdjacentElement('afterend', btn);
        logoPairs.set(svg, btn);
      }
    }

    function isInteractiveEl(el, root) {
      if (!el) return false;
      if (el.matches?.('button,[role="button"],a[href]')) return true;
      if (root) {
        for (let cur = el.parentElement; cur && cur !== root; cur = cur.parentElement) {
          if (cur.matches?.('button,[role="button"],a[href]')) return true;
        }
        return false;
      }
      return Boolean(el.closest?.('button,[role="button"],a[href]'));
    }

    function findRowSpinners(row) {
      if (!row || typeof row.querySelectorAll !== 'function') return [];
      const matches = [];
      const hasRelated = el => matches.some(m => m === el || m.contains?.(el) || el.contains?.(m));
      const candidates = [...row.querySelectorAll('*')];

      for (let i = candidates.length - 1; i >= 0; i--) {
        const el = candidates[i];
        if (!el || el === row) continue;
        if (el.closest?.(`[${THINKING_IMG_ATTR}],[${LOGO_BTN_ATTR}],#${POPOVER_ID}`)) continue;
        if (el.matches?.('.pt-run-spinner')) {
          if (!hasRelated(el)) matches.push(el);
          continue;
        }
        if (el.closest?.('[data-agy-powertools-root]')) continue;
        const nearestRow = el.closest?.('.agy-sidebar-row,[data-testid="subagent-node"],.pt-run-item');
        if (nearestRow && nearestRow !== row) continue;
        if (isInteractiveEl(el, row)) continue;
        if (hasRelated(el)) continue;

        const tag = String(el.tagName || '').toUpperCase();
        if (tag === 'A' || tag === 'PATH' || tag === 'CIRCLE' || tag === 'RECT' || tag === 'ELLIPSE' || tag === 'G' || tag === 'DEFS' || tag === 'IMG') continue;
        if (el.querySelector?.('button,[role="button"],a[href]')) continue;
        if (String(el.textContent || '').trim()) continue;

        if (tag === 'SVG') {
          const dots = el.querySelectorAll?.('circle,rect,ellipse') || [];
          if (dots.length >= 4) {
            const rect = el.getBoundingClientRect?.();
            if (!rect || (rect.width <= 32 && rect.height <= 32)) {
              matches.push(el);
              continue;
            }
          }
        } else {
          const kids = el.children ? [...el.children] : [];
          if (kids.length === 4 && kids.every(k => !String(k.textContent || '').trim() && !isInteractiveEl(k, row))) {
            const rect = el.getBoundingClientRect?.();
            if (!rect || (rect.width <= 32 && rect.height <= 32)) {
              matches.push(el);
              continue;
            }
          }
        }

        const cls = typeof el.className === 'string'
          ? el.className
          : String(el.className?.baseVal || el.getAttribute?.('class') || '');
        const marker = `${el.getAttribute?.('data-testid') || ''} ${el.getAttribute?.('aria-label') || ''} ${cls}`;
        if (/(?:dot[-_ ]?spinner|loading[-_ ]?dots|running[-_ ]?indicator|status[-_ ]?spinner|four[-_ ]?dots)/i.test(marker)) {
          const rect = el.getBoundingClientRect?.();
          if (!rect || (rect.width <= 32 && rect.height <= 32)) {
            matches.push(el);
          }
        }
      }
      return matches;
    }

    function clearSpinnerPairs() {
      for (const [orig, img] of spinnerPairs.entries()) {
        try { orig.removeAttribute(SPINNER_HIDDEN_ATTR); } catch {}
        try { img.remove(); } catch {}
      }
      spinnerPairs.clear();
    }

    function syncThinkingIndicators() {
      if (!config.settings.enabled || !config.settings.replaceThinkingIndicator || !config.assets.thinkingDataUrl) {
        clearSpinnerPairs();
        return;
      }
      for (const [orig, img] of spinnerPairs.entries()) {
        if (!orig.isConnected || !img.isConnected) {
          try { orig.removeAttribute(SPINNER_HIDDEN_ATTR); } catch {}
          try { img.remove(); } catch {}
          spinnerPairs.delete(orig);
        }
      }

      const rows = [...document.querySelectorAll('.agy-sidebar-row,[data-testid="subagent-node"],.pt-run-item')];
      for (const row of rows) {
        const spinners = findRowSpinners(row);
        for (const spinner of spinners) {
          if (spinnerPairs.has(spinner)) continue;
          spinner.setAttribute(SPINNER_HIDDEN_ATTR, 'true');
          const img = document.createElement('img');
          img.className = 'agy-naiwa-thinking-img';
          img.setAttribute(THINKING_IMG_ATTR, 'true');
          img.alt = '奶蛙思考中';
          img.src = config.assets.thinkingDataUrl;
          spinner.insertAdjacentElement('afterend', img);
          spinnerPairs.set(spinner, img);
        }
      }
    }

    const SETTINGS_NAV_PATTERNS = [
      /通用|\bgeneral\b/i,
      /应用|\bapplication\b|\bapp\b/i,
      /外观|\bappearance\b/i,
      /快捷键|\bkeyboard shortcuts\b|\bkeybindings\b/i,
      /通知|\bnotifications\b/i,
      /模型|\bmodels\b/i,
      /浏览器|\bbrowser\b/i,
      /提供反馈|\bprovide feedback\b/i
    ];

    function isOpaqueBg(el) {
      if (!el || typeof globalThis.getComputedStyle !== 'function') return false;
      try {
        const bg = String(globalThis.getComputedStyle(el)?.backgroundColor || '').trim();
        if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') return false;
        const slashAlpha = bg.match(/\/\s*([\d.]+)(%?)\s*\)$/);
        if (slashAlpha) {
          const val = Number(slashAlpha[1]);
          const alpha = slashAlpha[2] === '%' ? val / 100 : val;
          return Number.isFinite(alpha) && alpha > 0.35;
        }
        const legacyRgba = bg.match(/^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/i);
        if (legacyRgba) {
          const alpha = Number(legacyRgba[1]);
          return Number.isFinite(alpha) && alpha > 0.35;
        }
        return true;
      } catch {
        return false;
      }
    }

    function countSettingsKeywords(text) {
      let count = 0;
      for (const re of SETTINGS_NAV_PATTERNS) {
        if (re.test(text)) count++;
      }
      return count;
    }

    function isSettingsNavSidebar(el) {
      if (!el || typeof el.closest !== 'function') return false;
      if (el.id === POPOVER_ID || el.closest(`#${POPOVER_ID}`)) return false;
      if (el.closest('[data-agy-powertools-root],[data-agy-management-page],.agy-sidebar-row')) return false;
      const testId = String(el.getAttribute?.('data-testid') || '');
      if (/^agy-/i.test(testId)) return false;

      const rect = el.getBoundingClientRect?.();
      if (rect && (rect.width <= 0 || rect.height <= 0 || rect.width < 80 || rect.width > 360 || rect.height < 120)) {
        return false;
      }
      return countSettingsKeywords(String(el.textContent || '')) >= 4;
    }

    function descendOpaqueHost(pane) {
      let host = pane;
      for (let depth = 0; depth < 6 && host; depth++) {
        const hr = host.getBoundingClientRect?.();
        const kids = host.children ? [...host.children] : [];
        const opaqueCover = kids.find(child => {
          if (!isOpaqueBg(child)) return false;
          const r = child.getBoundingClientRect?.();
          if (!r || !hr || hr.width <= 0 || hr.height <= 0) return true;
          return r.right >= hr.right - 28 && r.bottom >= hr.bottom - 28 && r.width >= hr.width * 0.65 && r.height >= hr.height * 0.65;
        });
        if (!opaqueCover) break;
        host = opaqueCover;
      }
      return host;
    }

    function findRightSiblingPane(sidebarEl) {
      let cur = sidebarEl;
      for (let up = 0; up < 8 && cur && cur.parentElement && cur.parentElement !== document.body; up++) {
        const parent = cur.parentElement;
        const curRect = cur.getBoundingClientRect?.();
        const pRect = parent.getBoundingClientRect?.();
        const kids = parent.children ? [...parent.children] : [];
        const rightPane = kids.find(sib => {
          if (sib === cur) return false;
          if (!curRect || !pRect || pRect.width <= 0) return true;
          const r = sib.getBoundingClientRect?.();
          if (!r) return false;
          return r.left >= curRect.right - 24 && r.width >= 280 && r.height >= 240;
        });
        if (rightPane) {
          if (!pRect || pRect.width <= 0 || (pRect.width >= 520 && pRect.height >= 320)) {
            return descendOpaqueHost(rightPane);
          }
        }
        cur = parent;
      }
      return null;
    }

    function findNativeSettingsRightPanes() {
      const candidates = [...document.querySelectorAll('nav,aside,div')];
      const matchedSidebars = candidates.filter(isSettingsNavSidebar);
      // Keep innermost nav sidebars only (skip ancestors wrapping an inner matched sidebar)
      const innermostSidebars = matchedSidebars.filter(
        el => !matchedSidebars.some(other => other !== el && el.contains?.(other))
      );

      const hosts = new Set();
      for (const sidebar of innermostSidebars) {
        const rightPane = findRightSiblingPane(sidebar);
        if (rightPane) hosts.add(rightPane);
      }

      // Fallback for dialog-based modals without a separate sidebar node
      if (hosts.size === 0) {
        const dialogs = [...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')];
        for (const dialog of dialogs) {
          if (dialog.id === POPOVER_ID || dialog.closest?.('[data-agy-powertools-root],[data-agy-management-page]')) continue;
          const rect = dialog.getBoundingClientRect?.();
          if (rect && rect.width > 0 && (rect.width < 480 || rect.height < 320)) continue;
          if (countSettingsKeywords(String(dialog.textContent || '')) >= 4) {
            hosts.add(descendOpaqueHost(dialog));
          }
        }
      }
      return [...hosts];
    }

    function clearSettingsHosts() {
      for (const host of settingsHosts) {
        try { host.removeAttribute(SETTINGS_HOST_ATTR); } catch {}
      }
      settingsHosts.clear();
    }

    function syncSettingsCorner() {
      if (!config.settings.enabled || !config.assets.standBgDataUrl) {
        clearSettingsHosts();
        return;
      }
      const nextHosts = new Set(findNativeSettingsRightPanes());
      for (const host of [...settingsHosts]) {
        if (!host.isConnected || !nextHosts.has(host)) {
          try { host.removeAttribute(SETTINGS_HOST_ATTR); } catch {}
          settingsHosts.delete(host);
        }
      }
      for (const host of nextHosts) {
        if (host.getAttribute(SETTINGS_HOST_ATTR) !== 'true') {
          host.setAttribute(SETTINGS_HOST_ATTR, 'true');
        }
        settingsHosts.add(host);
      }
    }

    function syncAll() {
      if (disposed) return;
      ensureStyle();
      syncLogos();
      syncThinkingIndicators();
      syncSettingsCorner();
    }

    function scheduleSync() {
      if (disposed) return;
      if (!syncTimer) {
        syncTimer = setTimeout(() => {
          syncTimer = null;
          syncAll();
        }, 75);
      }
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = null;
        syncAll();
      }, 320);
    }

    function startObserver() {
      if (observer || typeof MutationObserver !== 'function' || !document.documentElement) return;
      observer = new MutationObserver(() => scheduleSync());
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-agy-sb-running', 'data-status', 'class']
      });
    }

    syncAll();
    startObserver();

    globalThis[NS] = {
      applyConfig(nextPayload) {
        config = normalizePayload(nextPayload);
        decodedAudioBuffer = null;
        decodedAudioKey = '';
        syncAll();
      },
      syncNow() {
        syncAll();
      },
      getStats() {
        return {
          logos: logoPairs.size,
          spinners: spinnerPairs.size,
          settingsBgs: settingsHosts.size,
          enabled: config.settings.enabled
        };
      },
      dispose() {
        disposed = true;
        if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
        if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
        if (observer) { try { observer.disconnect(); } catch {} observer = null; }
        closePopover();
        clearLogoPairs();
        clearSpinnerPairs();
        clearSettingsHosts();
        try { document.getElementById(STYLE_ID)?.remove(); } catch {}
        try { document.documentElement?.style?.removeProperty?.('--agy-naiwa-think-size'); } catch {}
        try { if (audioCtx && audioCtx.state !== 'closed') void audioCtx.close().catch(() => {}); } catch {}
        delete globalThis[NS];
      }
    };
  };

  return `(${fnSource.toString()})(${JSON.stringify(initialPayload)});`;
}
