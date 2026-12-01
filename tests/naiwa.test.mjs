import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  clearCustomLaughAudio,
  createSettingsStore,
  DEFAULT_SETTINGS,
  resolveLaughAudio,
  sanitizeSettings,
  saveCustomLaughAudio
} from '../lib/settings.mjs';
import { buildInjectedScript } from '../lib/injected-ui.js';
import { createSidecarRequestHandler } from '../lib/sidecar-ui.mjs';
import { EventEmitter } from 'node:events';

test('settings store persists, sanitizes, and resets', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-naiwa-test-'));
  try {
    const store = createSettingsStore(dir);
    assert.deepEqual(store.get(), DEFAULT_SETTINGS);

    const updated = store.update({
      laughVolume: 1.7,
      thinkingIconSize: 40,
      replaceAppIcon: false
    });
    assert.equal(updated.laughVolume, 1);
    assert.equal(updated.thinkingIconSize, 28);
    assert.equal(updated.replaceAppIcon, false);

    const storeReloaded = createSettingsStore(dir);
    assert.equal(storeReloaded.get().replaceAppIcon, false);

    const reset = store.reset();
    assert.deepEqual(reset, DEFAULT_SETTINGS);

    const sanitized = sanitizeSettings({ laughVolume: -2, thinkingIconSize: 5, customLaughFile: '../evil.mp3' });
    assert.equal(sanitized.laughVolume, 0);
    assert.equal(sanitized.thinkingIconSize, 16);
    assert.equal(sanitized.customLaughFile, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('custom laugh audio save, resolve, and clear work cleanly', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'agy-naiwa-audio-data-'));
  const pluginDir = mkdtempSync(join(tmpdir(), 'agy-naiwa-audio-plugin-'));
  try {
    const defaultAssetsDir = join(pluginDir, 'assets');
    mkdirSync(defaultAssetsDir, { recursive: true });
    writeFileSync(join(defaultAssetsDir, 'naiwa-laugh.mp3'), Buffer.from('DEFAULT_MP3'));

    const defAudio = resolveLaughAudio(pluginDir, dataDir, DEFAULT_SETTINGS);
    assert.equal(defAudio.isCustom, false);
    assert.equal(defAudio.fileName, 'naiwa-laugh.mp3');
    assert.equal(Buffer.from(defAudio.base64, 'base64').toString(), 'DEFAULT_MP3');

    const saved = saveCustomLaughAudio(dataDir, {
      fileName: 'my-laugh.wav',
      buffer: Buffer.from('CUSTOM_WAV')
    });
    assert.equal(saved.fileName, 'custom-laugh.wav');
    assert.equal(saved.mime, 'audio/wav');

    const customAudio = resolveLaughAudio(pluginDir, dataDir, { ...DEFAULT_SETTINGS, customLaughFile: saved.fileName });
    assert.equal(customAudio.isCustom, true);
    assert.equal(customAudio.mime, 'audio/wav');
    assert.equal(Buffer.from(customAudio.base64, 'base64').toString(), 'CUSTOM_WAV');

    clearCustomLaughAudio(dataDir, saved.fileName);
    assert.equal(existsSync(join(dataDir, saved.fileName)), false);
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(pluginDir, { recursive: true, force: true });
  }
});

test('injected UI script compiles cleanly and handles mock DOM lifecycle', () => {
  const payload = {
    settings: { ...DEFAULT_SETTINGS },
    assets: {
      logoDataUrl: 'data:image/png;base64,AAAA',
      thinkingDataUrl: 'data:image/png;base64,BBBB',
      standDataUrl: 'data:image/png;base64,CCCC',
      standBgDataUrl: 'data:image/png;base64,DDDD',
      laughAudioBase64: '',
      laughAudioMime: 'audio/mpeg'
    },
    platform: 'darwin'
  };
  const code = buildInjectedScript(payload);
  assert.ok(code.includes('__agyNaiwa'));
  // Syntax validation
  assert.doesNotThrow(() => new Function(code));

  // Minimal mock DOM check
  const createdNodes = [];
  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const el = {
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      className: opts.className || '',
      style: { setProperty() {}, removeProperty() {} },
      textContent: opts.textContent || '',
      children: opts.children || [],
      isConnected: true,
      parentElement: opts.parentElement || null,
      classList: { add() {}, remove() {} },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      hasAttribute(k) { return attrs.has(k); },
      appendChild(c) { el.children.push(c); c.parentElement = el; return c; },
      remove() { el.isConnected = false; },
      closest(sel) {
        if (sel.includes('button') && el.tagName === 'BUTTON') return el;
        return null;
      },
      matches(sel) { return sel.includes(el.className) && el.className !== ''; },
      querySelectorAll(sel) {
        if (sel === 'path') return opts.paths || [];
        if (sel === 'circle,rect,ellipse') return opts.dots || [];
        return [];
      },
      querySelector() { return null; },
      getBoundingClientRect() { return opts.rect || { width: 64, height: 64 }; },
      addEventListener() {},
      insertAdjacentElement(pos, node) {
        if (pos === 'afterend') {
          node.isConnected = true;
          createdNodes.push(node);
        }
      }
    };
    return el;
  };

  const officialSvg = makeEl('svg', {
    attrs: { viewBox: '0 0 180 180' },
    paths: [makeEl('path', { attrs: { d: 'M144.248 149.062C151.748 154.688...' } })],
    rect: { width: 64, height: 64 }
  });
  const dotSvg = makeEl('svg', {
    dots: [makeEl('circle'), makeEl('circle'), makeEl('circle'), makeEl('circle')],
    rect: { width: 16, height: 16 }
  });
  const sidebarRow = makeEl('div', {
    className: 'agy-sidebar-row',
    children: [dotSvg]
  });
  dotSvg.parentElement = sidebarRow;
  dotSvg.querySelectorAll = sel => (sel === 'circle,rect,ellipse' ? [1, 2, 3, 4] : []);
  sidebarRow.querySelectorAll = sel => (sel === '*' ? [dotSvg] : []);

  // Plain <div> settings modal WITHOUT role="dialog": compact 180px <nav> nested 4 levels inside left column + oklch() opaque inner right pane
  const opaqueInnerPane = makeEl('div', {
    rect: { left: 260, right: 900, bottom: 700, width: 640, height: 600 }
  });
  const settingsRightPane = makeEl('div', {
    rect: { left: 260, right: 900, bottom: 700, width: 640, height: 600 },
    children: [opaqueInnerPane]
  });
  opaqueInnerPane.parentElement = settingsRightPane;
  const settingsLeftNav = makeEl('nav', {
    textContent: '设置 通用 应用 外观 快捷键 通知 模型 浏览器 提供反馈',
    rect: { left: 100, right: 260, bottom: 320, width: 160, height: 180 }
  });
  const navWrap3 = makeEl('div', { rect: { left: 100, right: 260, bottom: 500, width: 160, height: 400 }, children: [settingsLeftNav] });
  const navWrap2 = makeEl('div', { rect: { left: 100, right: 260, bottom: 600, width: 160, height: 500 }, children: [navWrap3] });
  const navWrap1 = makeEl('div', { rect: { left: 100, right: 260, bottom: 700, width: 160, height: 600 }, children: [navWrap2] });
  settingsLeftNav.parentElement = navWrap3;
  navWrap3.parentElement = navWrap2;
  navWrap2.parentElement = navWrap1;
  const settingsDialog = makeEl('div', {
    rect: { left: 100, right: 900, bottom: 700, width: 800, height: 600 },
    children: [navWrap1, settingsRightPane]
  });
  navWrap1.parentElement = settingsDialog;
  settingsRightPane.parentElement = settingsDialog;

  const head = makeEl('head');
  const body = makeEl('body');
  settingsDialog.parentElement = body;
  const docEl = makeEl('html');
  const savedDoc = globalThis.document;
  const savedGetComputedStyle = globalThis.getComputedStyle;
  globalThis.getComputedStyle = el => (el === opaqueInnerPane ? { backgroundColor: 'oklch(0.21 0.02 265)' } : { backgroundColor: 'rgba(0, 0, 0, 0)' });
  globalThis.document = {
    head,
    body,
    documentElement: docEl,
    getElementById(id) { return createdNodes.find(n => n.id === id) || null; },
    createElement(tag) {
      const n = makeEl(tag);
      createdNodes.push(n);
      return n;
    },
    querySelector() { return null; },
    querySelectorAll(sel) {
      if (sel === 'svg') return [officialSvg];
      if (sel.includes('.agy-sidebar-row')) return [sidebarRow];
      if (sel === 'nav,aside,div') return [settingsDialog, navWrap1, navWrap2, navWrap3, settingsLeftNav, settingsRightPane, opaqueInnerPane];
      return [];
    },
    addEventListener() {},
    removeEventListener() {}
  };

  try {
    new Function(code)();
    const styleEl = createdNodes.find(n => n.id === 'agy-naiwa-style');
    assert.ok(styleEl?.textContent?.includes('url("data:image/png;base64,DDDD")'));
    assert.ok(!styleEl?.textContent?.includes('var(--agy-naiwa-settings-bg-img)'));
    assert.equal(officialSvg.getAttribute('data-agy-naiwa-hidden-logo'), 'true');
    assert.equal(dotSvg.getAttribute('data-agy-naiwa-hidden-spinner'), 'true');
    assert.equal(opaqueInnerPane.getAttribute('data-agy-naiwa-settings-host'), 'true');
    assert.deepEqual(globalThis.__agyNaiwa.getStats(), { logos: 1, spinners: 1, settingsBgs: 1, enabled: true });

    globalThis.__agyNaiwa.applyConfig({ ...payload, settings: { ...DEFAULT_SETTINGS, enabled: false } });
    assert.equal(officialSvg.getAttribute('data-agy-naiwa-hidden-logo'), null);
    assert.equal(dotSvg.getAttribute('data-agy-naiwa-hidden-spinner'), null);
    assert.equal(opaqueInnerPane.getAttribute('data-agy-naiwa-settings-host'), null);
    assert.deepEqual(globalThis.__agyNaiwa.getStats(), { logos: 0, spinners: 0, settingsBgs: 0, enabled: false });

    globalThis.__agyNaiwa.dispose();
    assert.equal(globalThis.__agyNaiwa, undefined);
  } finally {
    globalThis.document = savedDoc;
    globalThis.getComputedStyle = savedGetComputedStyle;
  }
});

test('sidecar web UI enforces token auth and serves settings routes', async () => {
  let currentSettings = { ...DEFAULT_SETTINGS };
  const handler = createSidecarRequestHandler({
    token: 'secret-token',
    getStatusPayload: async () => ({ settings: currentSettings, cdp: { debugPortFound: true, connectedWindows: 1 } }),
    onPatchSettings: async patch => {
      currentSettings = { ...currentSettings, ...patch };
      return { settings: currentSettings };
    },
    onUploadAudio: async () => ({ settings: currentSettings }),
    onClearAudio: async () => ({ settings: currentSettings }),
    onRefreshDock: async () => ({ ok: true }),
    onResetAll: async () => {
      currentSettings = { ...currentSettings, enabled: false, replaceAppIcon: false };
      return { settings: currentSettings };
    }
  });

  const invoke = (method, url, { headers = {}, body = null } = {}) => new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = headers;
    req.destroy = () => {};
    let statusCode = 200;
    let bodyOut = '';
    const res = {
      writeHead(code) { statusCode = code; },
      end(chunk = '') {
        bodyOut += String(chunk);
        resolve({ status: statusCode, text: bodyOut, json: () => JSON.parse(bodyOut) });
      }
    };
    Promise.resolve(handler(req, res)).catch(reject);
    queueMicrotask(() => {
      if (body !== null) req.emit('data', Buffer.from(JSON.stringify(body)));
      req.emit('end');
    });
  });

  const htmlRes = await invoke('GET', '/');
  assert.equal(htmlRes.status, 200);
  assert.ok(htmlRes.text.includes('奶蛙主题'));

  const unauth = await invoke('GET', '/api/status');
  assert.equal(unauth.status, 401);

  const auth = await invoke('GET', '/api/status', { headers: { 'x-sidecar-token': 'secret-token' } });
  assert.equal(auth.status, 200);
  assert.equal(auth.json().settings.enabled, true);

  const patched = await invoke('POST', '/api/settings?token=secret-token', {
    headers: { 'Content-Type': 'application/json' },
    body: { replaceNewChatLogo: false }
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.json().settings.replaceNewChatLogo, false);

  const reset = await invoke('POST', '/api/reset-all?token=secret-token');
  assert.equal(reset.status, 200);
  assert.equal(reset.json().settings.enabled, false);
  assert.equal(reset.json().settings.replaceAppIcon, false);
});
