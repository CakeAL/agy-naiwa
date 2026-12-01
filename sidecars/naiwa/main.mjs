import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clearCustomLaughAudio,
  createSettingsStore,
  resolveLaughAudio,
  saveCustomLaughAudio
} from '../../lib/settings.mjs';
import { applyAppIcon, getAppIconStatus, refreshDock, restoreAppIcon } from '../../lib/app-icon.mjs';
import { startCdpHost } from '../../lib/cdp-host.mjs';
import { startSidecarWebUi } from '../../lib/sidecar-ui.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pluginDir = resolve(__dirname, '..', '..');

function readPngDataUrl(filePath) {
  if (!existsSync(filePath)) return '';
  return `data:image/png;base64,${readFileSync(filePath).toString('base64')}`;
}

const store = createSettingsStore();
const logoPngPath = join(pluginDir, 'assets', 'naiwa-logo.png');
const thinkingPngPath = join(pluginDir, 'assets', 'naiwa-thinking.png');
const appIconPngPath = join(pluginDir, 'assets', 'app-icon.png');
const standPngPath = join(pluginDir, 'assets', 'naiwa-stand.png');
const standBgPngPath = join(pluginDir, 'assets', 'naiwa-stand-80.png');

const buildAssetsPayload = settings => {
  const audio = resolveLaughAudio(pluginDir, store.dataDir, settings);
  return {
    assets: {
      logoDataUrl: readPngDataUrl(logoPngPath),
      thinkingDataUrl: readPngDataUrl(thinkingPngPath),
      appIconDataUrl: readPngDataUrl(appIconPngPath),
      standDataUrl: readPngDataUrl(standPngPath),
      standBgDataUrl: readPngDataUrl(standBgPngPath),
      laughAudioBase64: audio.base64,
      laughAudioMime: audio.mime
    },
    audioMeta: {
      isCustom: audio.isCustom,
      fileName: audio.fileName
    }
  };
};

const getInjectedPayload = () => {
  const settings = store.get();
  const { assets } = buildAssetsPayload(settings);
  return {
    settings,
    assets,
    platform: process.platform
  };
};

let cdpHost = null;

async function applySettingsAndSync(patch, { forceIconAction = false } = {}) {
  const prev = store.get();
  const next = store.update(patch);
  let iconError = '';

  if (forceIconAction || (typeof patch?.replaceAppIcon === 'boolean' && patch.replaceAppIcon !== prev.replaceAppIcon)) {
    const res = next.replaceAppIcon ? applyAppIcon(appIconPngPath) : restoreAppIcon();
    if (!res.ok && !res.unsupported) {
      iconError = res.error || '修改应用图标失败';
    }
  }

  await cdpHost?.pushConfig();
  return { ...(await buildFullStatus()), ...(iconError ? { iconError } : {}) };
}

async function buildFullStatus() {
  const settings = store.get();
  const { assets, audioMeta } = buildAssetsPayload(settings);
  return {
    settings,
    assets,
    audio: audioMeta,
    cdp: cdpHost ? cdpHost.getStatus() : { debugPortFound: false, connectedWindows: 0 },
    appIcon: getAppIconStatus()
  };
}

cdpHost = startCdpHost({
  getPayload: getInjectedPayload,
  onSettingsPatch: patch => applySettingsAndSync(patch)
});

const webUi = await startSidecarWebUi({
  getStatusPayload: buildFullStatus,
  onPatchSettings: patch => applySettingsAndSync(patch),
  onUploadAudio: async body => {
    const raw = typeof body?.base64 === 'string' ? body.base64 : '';
    const buf = Buffer.from(raw, 'base64');
    const saved = saveCustomLaughAudio(store.dataDir, {
      fileName: body?.fileName || 'custom-laugh.mp3',
      buffer: buf
    });
    store.update({ customLaughFile: saved.fileName });
    await cdpHost.pushConfig();
    return buildFullStatus();
  },
  onClearAudio: async () => {
    const cur = store.get();
    clearCustomLaughAudio(store.dataDir, cur.customLaughFile);
    store.update({ customLaughFile: '' });
    await cdpHost.pushConfig();
    return buildFullStatus();
  },
  onRefreshDock: async () => refreshDock(),
  onResetAll: async () => applySettingsAndSync(
    {
      enabled: false,
      replaceNewChatLogo: true,
      enableClickLaugh: true,
      replaceThinkingIndicator: true,
      replaceAppIcon: false
    },
    { forceIconAction: true }
  )
});

async function shutdown() {
  await cdpHost?.stop().catch(() => {});
  await webUi?.close().catch(() => {});
  process.exit(0);
}

process.on('SIGINT', () => { void shutdown(); });
process.on('SIGTERM', () => { void shutdown(); });
