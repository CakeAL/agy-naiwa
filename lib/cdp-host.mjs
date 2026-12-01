import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { buildInjectedScript } from './injected-ui.js';

const HUB_TITLE_RE = /(?:(?:^| - |\(\d+\) )Antigravity(?:\s*(?:\([^)]+\)|\[[^\]]+\]))?|(?:\s|^)(?:\((?:SSH|WSL):\s*[^)]+\)|\[(?:SSH|WSL):\s*[^\]]+\]))$/;
const HUB_PATH_RE = /^\/(?:c\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}|powertools|customizations|automations)(?:\/|$)/;

export function devToolsPortFile({ platform = process.platform, env = process.env, home = homedir() } = {}) {
  if (env.ANTIGRAVITY_CDP_PORT_FILE) return env.ANTIGRAVITY_CDP_PORT_FILE;
  if (env.AGY_BROWSER_ACTIVE_PORT_FILE) return env.AGY_BROWSER_ACTIVE_PORT_FILE;
  if (platform === 'win32') {
    return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Antigravity', 'DevToolsActivePort');
  }
  if (platform === 'darwin') {
    return join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort');
  }
  return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Antigravity', 'DevToolsActivePort');
}

export function isHubTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  try {
    const url = new URL(target.url);
    if (url.protocol !== 'https:') return false;
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return false;
    return HUB_TITLE_RE.test(target.title || '') || HUB_PATH_RE.test(url.pathname);
  } catch {
    return false;
  }
}

function connectCdp(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const pending = new Map();
    const listeners = new Set();
    let seq = 0;
    const timeout = setTimeout(() => {
      try { socket.close(); } catch {}
      reject(new Error('CDP 连接超时'));
    }, 4000);

    const cleanupPending = reason => {
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error(reason));
      }
      pending.clear();
    };

    socket.addEventListener('error', () => {
      clearTimeout(timeout);
      reject(new Error('CDP 连接失败'));
    });
    socket.addEventListener('close', () => cleanupPending('CDP 连接已关闭'));
    socket.addEventListener('message', event => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      const entry = pending.get(msg.id);
      if (entry) {
        clearTimeout(entry.timer);
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message));
        else entry.resolve(msg.result);
      } else {
        for (const fn of listeners) fn(msg);
      }
    });
    socket.addEventListener('open', () => {
      clearTimeout(timeout);
      resolve({
        socket,
        onEvent(fn) { listeners.add(fn); },
        send(method, params = {}) {
          if (socket.readyState !== WebSocket.OPEN) {
            return Promise.reject(new Error('CDP 连接已关闭'));
          }
          return new Promise((res, rej) => {
            const id = ++seq;
            const timer = setTimeout(() => {
              pending.delete(id);
              rej(new Error(`${method} 超时`));
            }, 8000);
            pending.set(id, { resolve: res, reject: rej, timer });
            socket.send(JSON.stringify({ id, method, params }));
          });
        }
      });
    });
  });
}

export function startCdpHost({ getPayload, onSettingsPatch }) {
  const portFile = devToolsPortFile();
  const clients = new Map();
  let stopped = false;
  let polling = false;
  let pollTimer = null;
  let lastError = '';
  let debugPortFound = false;

  const attachTarget = async target => {
    const client = await connectCdp(target.webSocketDebuggerUrl);
    clients.set(target.id, client);
    client.socket.addEventListener('close', () => {
      if (clients.get(target.id) === client) clients.delete(target.id);
    });

    client.onEvent(async event => {
      if (event.method !== 'Runtime.bindingCalled') return;
      if (event.params?.name !== '__agyNaiwaHost') return;
      try {
        const msg = JSON.parse(event.params.payload || '{}');
        if (msg?.type === 'updateSettings' && msg.patch && typeof onSettingsPatch === 'function') {
          await onSettingsPatch(msg.patch);
        }
      } catch {}
    });

    await client.send('Runtime.enable');
    await client.send('Runtime.addBinding', { name: '__agyNaiwaHost' });
    await client.send('Page.enable');

    const probe = await client.send('Runtime.evaluate', {
      expression: `Boolean(/Antigravity\\//.test(navigator.userAgent||'')||globalThis.electronNative||globalThis.createFileRoute)`,
      returnByValue: true
    }).catch(() => null);
    if (probe?.result?.value === false) {
      try { client.socket.close(); } catch {}
      clients.delete(target.id);
      return;
    }

    const script = buildInjectedScript(getPayload());
    try {
      const added = await client.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
      client.scriptId = added?.identifier || '';
    } catch {}
    await client.send('Runtime.evaluate', { expression: script });
  };

  const poll = async () => {
    if (stopped || polling) return;
    polling = true;
    try {
      if (!existsSync(portFile)) {
        debugPortFound = false;
        lastError = '未检测到 DevToolsActivePort（需要带 --remote-debugging-port 启动 Antigravity）';
        return;
      }
      const rawPort = readFileSync(portFile, 'utf8').split('\n')[0]?.trim();
      const port = Number(rawPort);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        debugPortFound = false;
        lastError = 'DevToolsActivePort 内容无效';
        return;
      }
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(4000)
      });
      if (!res.ok) throw new Error(`调试端口响应异常 (${res.status})`);
      const targets = await res.json();
      debugPortFound = true;
      lastError = '';

      const activeIds = new Set();
      for (const t of Array.isArray(targets) ? targets : []) {
        if (!isHubTarget(t)) continue;
        activeIds.add(t.id);
        if (!clients.has(t.id)) {
          await attachTarget(t).catch(err => {
            lastError = err?.message || '接入窗口失败';
          });
        }
      }
      for (const [id, client] of clients.entries()) {
        if (!activeIds.has(id)) {
          try { client.socket.close(); } catch {}
          clients.delete(id);
        }
      }
    } catch (err) {
      lastError = err?.message || 'CDP 轮询失败';
    } finally {
      polling = false;
    }
  };

  void poll();
  pollTimer = setInterval(() => { void poll(); }, 3000);
  pollTimer.unref?.();

  return {
    async pushConfig() {
      const payload = getPayload();
      const script = buildInjectedScript(payload);
      const expr = `globalThis.__agyNaiwa ? globalThis.__agyNaiwa.applyConfig(${JSON.stringify(payload)}) : ${script}`;
      for (const client of clients.values()) {
        try {
          if (client.scriptId) {
            await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: client.scriptId }).catch(() => {});
          }
          const added = await client.send('Page.addScriptToEvaluateOnNewDocument', { source: script }).catch(() => null);
          if (added?.identifier) client.scriptId = added.identifier;
          await client.send('Runtime.evaluate', { expression: expr });
        } catch {}
      }
    },
    getStatus() {
      return {
        debugPortFound,
        connectedWindows: clients.size,
        portFile,
        lastError
      };
    },
    async stop() {
      stopped = true;
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      for (const client of clients.values()) {
        try {
          if (client.scriptId) {
            await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: client.scriptId }).catch(() => {});
          }
          await client.send('Runtime.evaluate', { expression: 'try { globalThis.__agyNaiwa?.dispose(); } catch {}' }).catch(() => {});
          client.socket.close();
        } catch {}
      }
      clients.clear();
    }
  };
}
