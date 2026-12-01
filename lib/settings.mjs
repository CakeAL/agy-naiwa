import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  replaceNewChatLogo: true,
  enableClickLaugh: true,
  laughVolume: 0.85,
  replaceThinkingIndicator: true,
  thinkingIconSize: 22,
  replaceAppIcon: true,
  customLaughFile: ''
});

const MIME_BY_EXT = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm'
};

export function defaultDataDir(home = homedir()) {
  return process.env.AGY_NAIWA_DATA_DIR || join(home, '.gemini', 'antigravity', 'plugin_data', 'agy-naiwa');
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeCustomFileName(name) {
  if (typeof name !== 'string') return '';
  const trimmed = name.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) return '';
  return /^[a-zA-Z0-9._-]+$/.test(trimmed) ? trimmed : '';
}

export function sanitizeSettings(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
    replaceNewChatLogo: typeof src.replaceNewChatLogo === 'boolean' ? src.replaceNewChatLogo : DEFAULT_SETTINGS.replaceNewChatLogo,
    enableClickLaugh: typeof src.enableClickLaugh === 'boolean' ? src.enableClickLaugh : DEFAULT_SETTINGS.enableClickLaugh,
    laughVolume: Math.round(clampNumber(src.laughVolume, 0, 1, DEFAULT_SETTINGS.laughVolume) * 100) / 100,
    replaceThinkingIndicator: typeof src.replaceThinkingIndicator === 'boolean' ? src.replaceThinkingIndicator : DEFAULT_SETTINGS.replaceThinkingIndicator,
    thinkingIconSize: Math.round(clampNumber(src.thinkingIconSize, 16, 28, DEFAULT_SETTINGS.thinkingIconSize)),
    replaceAppIcon: typeof src.replaceAppIcon === 'boolean' ? src.replaceAppIcon : DEFAULT_SETTINGS.replaceAppIcon,
    customLaughFile: sanitizeCustomFileName(src.customLaughFile)
  };
}

function atomicWriteJson(filePath, data) {
  mkdirSync(join(filePath, '..'), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  renameSync(tmpPath, filePath);
}

export function createSettingsStore(dataDir = defaultDataDir()) {
  mkdirSync(dataDir, { recursive: true });
  const filePath = join(dataDir, 'settings.json');

  const readFromDisk = () => {
    try {
      if (!existsSync(filePath)) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      return sanitizeSettings(parsed);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  };

  let current = readFromDisk();
  if (!existsSync(filePath)) {
    atomicWriteJson(filePath, current);
  }

  return {
    dataDir,
    filePath,
    get() {
      current = readFromDisk();
      return { ...current };
    },
    update(patch = {}) {
      const merged = sanitizeSettings({ ...readFromDisk(), ...(patch && typeof patch === 'object' ? patch : {}) });
      atomicWriteJson(filePath, merged);
      current = merged;
      return { ...current };
    },
    reset() {
      const defaults = { ...DEFAULT_SETTINGS };
      atomicWriteJson(filePath, defaults);
      current = defaults;
      return { ...current };
    }
  };
}

export function saveCustomLaughAudio(dataDir, { fileName = 'custom-laugh.mp3', buffer }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('音频文件内容为空');
  }
  if (buffer.length > 2 * 1024 * 1024) {
    throw new Error('音频文件不能超过 2 MB');
  }
  const ext = extname(String(fileName || '')).toLowerCase();
  const safeExt = MIME_BY_EXT[ext] ? ext : '.mp3';
  const storedName = `custom-laugh${safeExt}`;
  mkdirSync(dataDir, { recursive: true });
  // Remove older custom-laugh.* variants so disk stays tidy
  for (const candidateExt of Object.keys(MIME_BY_EXT)) {
    const oldPath = join(dataDir, `custom-laugh${candidateExt}`);
    if (candidateExt !== safeExt && existsSync(oldPath)) {
      try { unlinkSync(oldPath); } catch {}
    }
  }
  const targetPath = join(dataDir, storedName);
  const tmpPath = `${targetPath}.${process.pid}.tmp`;
  writeFileSync(tmpPath, buffer);
  renameSync(tmpPath, targetPath);
  return { fileName: storedName, size: buffer.length, mime: MIME_BY_EXT[safeExt] };
}

export function clearCustomLaughAudio(dataDir, customLaughFile = '') {
  const candidates = new Set(Object.keys(MIME_BY_EXT).map(ext => `custom-laugh${ext}`));
  const clean = sanitizeCustomFileName(customLaughFile);
  if (clean) candidates.add(clean);
  for (const name of candidates) {
    const p = join(dataDir, name);
    if (existsSync(p)) {
      try { unlinkSync(p); } catch {}
    }
  }
}

export function resolveLaughAudio(pluginDir, dataDir, settings = DEFAULT_SETTINGS) {
  const customName = sanitizeCustomFileName(settings?.customLaughFile);
  if (customName) {
    const customPath = join(dataDir, customName);
    if (existsSync(customPath)) {
      const ext = extname(customName).toLowerCase();
      return {
        mime: MIME_BY_EXT[ext] || 'audio/mpeg',
        base64: readFileSync(customPath).toString('base64'),
        isCustom: true,
        fileName: customName
      };
    }
  }
  const mp3Path = join(pluginDir, 'assets', 'naiwa-laugh.mp3');
  if (existsSync(mp3Path)) {
    return {
      mime: 'audio/mpeg',
      base64: readFileSync(mp3Path).toString('base64'),
      isCustom: false,
      fileName: 'naiwa-laugh.mp3'
    };
  }
  const wavPath = join(pluginDir, 'assets', 'naiwa-laugh.wav');
  if (existsSync(wavPath)) {
    return {
      mime: 'audio/wav',
      base64: readFileSync(wavPath).toString('base64'),
      isCustom: false,
      fileName: 'naiwa-laugh.wav'
    };
  }
  return { mime: 'audio/mpeg', base64: '', isCustom: false, fileName: '' };
}
