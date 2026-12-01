#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAppIcon, restoreAppIcon } from '../lib/app-icon.mjs';
import { createSettingsStore } from '../lib/settings.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoDir = resolve(__dirname, '..');
const args = process.argv.slice(2);

const targetDir = process.env.AGY_NAIWA_PLUGIN_DIR || join(homedir(), '.gemini', 'config', 'plugins', 'agy-naiwa');

if (args.includes('--uninstall')) {
  const iconRes = restoreAppIcon();
  try {
    const store = createSettingsStore();
    store.update({ enabled: false, replaceAppIcon: false });
  } catch {}
  if (existsSync(targetDir)) {
    rmSync(targetDir, { recursive: true, force: true });
  }
  console.log(JSON.stringify({
    uninstalled: true,
    removedDir: targetDir,
    appIconRestored: iconRes
  }, null, 2));
  process.exit(0);
}

const ITEMS_TO_SYNC = [
  'plugin.json',
  'package.json',
  'README.md',
  'assets',
  'lib',
  'scripts',
  'sidecars',
  'skills'
];

mkdirSync(targetDir, { recursive: true });

for (const item of ITEMS_TO_SYNC) {
  const src = join(repoDir, item);
  const dst = join(targetDir, item);
  if (!existsSync(src)) continue;
  if (existsSync(dst)) {
    rmSync(dst, { recursive: true, force: true });
  }
  cpSync(src, dst, {
    recursive: true,
    filter: sourcePath => {
      const normalized = sourcePath.replaceAll('\\', '/');
      if (normalized.includes('/assets/raw')) return false;
      if (normalized.endsWith('.DS_Store')) return false;
      return true;
    }
  });
}

// Pin absolute Node binary path in deployed sidecar.json when running from nvm/custom PATH
const deployedSidecarJson = join(targetDir, 'sidecars', 'naiwa', 'sidecar.json');
if (existsSync(deployedSidecarJson)) {
  const manifest = JSON.parse(readFileSync(deployedSidecarJson, 'utf8'));
  manifest.command = process.execPath;
  writeFileSync(deployedSidecarJson, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

const store = createSettingsStore();
let appIconResult = null;
if (args.includes('--apply-icon')) {
  appIconResult = applyAppIcon(join(targetDir, 'assets', 'app-icon.png'));
  if (appIconResult.ok) store.update({ replaceAppIcon: true });
} else if (args.includes('--restore-icon')) {
  appIconResult = restoreAppIcon();
  if (appIconResult.ok) store.update({ replaceAppIcon: false });
}

console.log(JSON.stringify({
  installed: true,
  targetDir,
  nodeCommand: process.execPath,
  ...(appIconResult ? { appIconResult } : {})
}, null, 2));
