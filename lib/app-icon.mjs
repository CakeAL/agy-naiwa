import { execFileSync } from 'node:child_process';
import { accessSync, constants, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export function resolveAppPath(customPath = '') {
  return customPath || process.env.ANTIGRAVITY_APP_PATH || '/Applications/Antigravity.app';
}

function customIconMarkerPath(appPath) {
  return join(appPath, 'Icon\r');
}

function isWritable(targetPath) {
  try {
    accessSync(targetPath, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function getAppIconStatus(appPath = resolveAppPath()) {
  if (process.platform !== 'darwin') {
    return {
      supported: false,
      platform: process.platform,
      appPath,
      exists: false,
      writable: false,
      customIconApplied: false,
      message: '当前系统不是 macOS，不支持自动替换 .app 应用图标'
    };
  }
  const exists = existsSync(appPath);
  const writable = exists ? isWritable(appPath) : false;
  const customIconApplied = exists ? existsSync(customIconMarkerPath(appPath)) : false;
  return {
    supported: true,
    platform: process.platform,
    appPath,
    exists,
    writable,
    customIconApplied
  };
}

function runJxa(script, args = []) {
  return execFileSync('osascript', ['-l', 'JavaScript', '-e', script, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function touchPath(targetPath) {
  try {
    execFileSync('touch', [targetPath], { stdio: 'ignore' });
  } catch {}
}

export function applyAppIcon(iconImagePath, appPath = resolveAppPath()) {
  const status = getAppIconStatus(appPath);
  if (!status.supported) {
    return { ok: false, unsupported: true, ...status };
  }
  if (!status.exists) {
    return { ok: false, error: `未找到 Antigravity 应用: ${appPath}`, ...status };
  }
  if (!existsSync(iconImagePath)) {
    return { ok: false, error: `未找到图标文件: ${iconImagePath}`, ...status };
  }
  if (!status.writable) {
    return { ok: false, error: `没有权限修改应用目录: ${appPath}`, ...status };
  }

  const jxa = `
ObjC.import('AppKit');
function run(argv) {
  const iconPath = argv[0];
  const appPath = argv[1];
  const img = $.NSImage.alloc.initWithContentsOfFile($(iconPath));
  if (!img || img.isNil()) {
    throw new Error('无法读取图标文件: ' + iconPath);
  }
  const ok = $.NSWorkspace.sharedWorkspace.setIconForFileOptions(img, $(appPath), 0);
  if (!ok) {
    throw new Error('NSWorkspace.setIconForFileOptions 返回 false');
  }
  return 'ok';
}
`.trim();

  try {
    runJxa(jxa, [iconImagePath, appPath]);
    touchPath(appPath);
    return {
      ok: true,
      applied: true,
      ...getAppIconStatus(appPath)
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.stderr?.toString()?.trim() || err?.message || '应用图标设置失败',
      ...getAppIconStatus(appPath)
    };
  }
}

export function restoreAppIcon(appPath = resolveAppPath()) {
  const status = getAppIconStatus(appPath);
  if (!status.supported) {
    return { ok: false, unsupported: true, ...status };
  }
  if (!status.exists) {
    return { ok: false, error: `未找到 Antigravity 应用: ${appPath}`, ...status };
  }
  if (!status.writable) {
    return { ok: false, error: `没有权限修改应用目录: ${appPath}`, ...status };
  }

  const jxa = `
ObjC.import('AppKit');
function run(argv) {
  const appPath = argv[0];
  const ok = $.NSWorkspace.sharedWorkspace.setIconForFileOptions($(), $(appPath), 0);
  if (!ok) {
    throw new Error('NSWorkspace.setIconForFileOptions(nil) 返回 false');
  }
  return 'ok';
}
`.trim();

  try {
    runJxa(jxa, [appPath]);
    const marker = customIconMarkerPath(appPath);
    if (existsSync(marker)) {
      try { unlinkSync(marker); } catch {}
    }
    touchPath(appPath);
    return {
      ok: true,
      applied: false,
      ...getAppIconStatus(appPath)
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.stderr?.toString()?.trim() || err?.message || '恢复原版图标失败',
      ...getAppIconStatus(appPath)
    };
  }
}

export function refreshDock() {
  if (process.platform !== 'darwin') {
    return { ok: false, unsupported: true, message: '仅 macOS 支持刷新 Dock' };
  }
  try {
    execFileSync('killall', ['Dock'], { stdio: 'ignore' });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || '刷新 Dock 失败' };
  }
}
