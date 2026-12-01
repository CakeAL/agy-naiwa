#!/usr/bin/env node
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAppIcon, getAppIconStatus, refreshDock, resolveAppPath, restoreAppIcon } from '../lib/app-icon.mjs';
import { createSettingsStore } from '../lib/settings.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pluginDir = resolve(__dirname, '..');
const args = process.argv.slice(2);
const cmd = args.find(a => !a.startsWith('--')) || 'status';
const shouldRefreshDock = args.includes('--refresh-dock');
const appArgIdx = args.indexOf('--app');
const appPath = resolveAppPath(appArgIdx >= 0 ? args[appArgIdx + 1] : '');
const iconPngPath = join(pluginDir, 'assets', 'app-icon.png');

const store = createSettingsStore();

if (cmd === 'apply') {
  const res = applyAppIcon(iconPngPath, appPath);
  if (res.ok) {
    store.update({ replaceAppIcon: true });
    if (shouldRefreshDock) refreshDock();
  }
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (cmd === 'restore') {
  const res = restoreAppIcon(appPath);
  if (res.ok) {
    store.update({ replaceAppIcon: false });
    if (shouldRefreshDock) refreshDock();
  }
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (cmd === 'status') {
  const status = getAppIconStatus(appPath);
  console.log(JSON.stringify({ ...status, settingReplaceAppIcon: store.get().replaceAppIcon }, null, 2));
  process.exit(0);
}

console.error('用法: node scripts/app-icon.mjs <status|apply|restore> [--refresh-dock] [--app /Applications/Antigravity.app]');
process.exit(2);
