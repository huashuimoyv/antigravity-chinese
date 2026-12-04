#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const patcher = require('../src/patcher');

const PROXY_URL_RE = /^http:\/\/127\.0\.0\.1:([0-9]{1,5})$/;
const NO_PROXY_DEFAULT = 'localhost,127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,*.local';

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function defaultIsRunning() {
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';
  const tasklist = path.join(sysRoot, 'System32', 'tasklist.exe');
  const output = execFileSync(tasklist, ['/FI', 'IMAGENAME eq Antigravity.exe', '/FO', 'CSV', '/NH'], {
    encoding: 'utf8',
    windowsHide: true
  });
  return /"Antigravity\.exe"/i.test(output);
}

function defaultStopProcess(force) {
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';
  const taskkill = path.join(sysRoot, 'System32', 'taskkill.exe');
  const args = force ? ['/F', '/T', '/IM', 'Antigravity.exe'] : ['/IM', 'Antigravity.exe'];
  try {
    execFileSync(taskkill, args, { encoding: 'utf8', windowsHide: true, stdio: 'ignore' });
  } catch {}
}

function resolveProxyUrl(env = process.env, readFile = p => fs.readFileSync(p, 'utf8'), exists = p => fs.existsSync(p)) {
  const appData = env.APPDATA || (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Roaming') : '');
  if (appData) {
    const cfgPath = path.join(appData, 'Antigravity', 'proxy-config.json');
    if (exists(cfgPath)) {
      try {
        const cfg = JSON.parse(readFile(cfgPath).replace(/^\uFEFF/, ''));
        if (cfg && cfg.enabled === false) return '';
        if (cfg && typeof cfg.proxyUrl === 'string' && cfg.proxyUrl.trim()) {
          return cfg.proxyUrl.trim();
        }
      } catch {}
    }
  }
  const localAppData = env.LOCALAPPDATA || (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Local') : '');
  if (localAppData) {
    const txtPath = path.join(localAppData, 'AntigravityLauncher', 'proxy-url.txt');
    if (exists(txtPath)) {
      try {
        const firstLine = readFile(txtPath).replace(/^\uFEFF/, '').split(/\r?\n/)[0].trim();
        const match = firstLine.match(PROXY_URL_RE);
        if (match) {
          const port = Number(match[1]);
          if (port >= 1 && port <= 65535) return firstLine;
        }
      } catch {}
    }
  }
  return '';
}

function acquireLock(lockFile, staleMs = 15000) {
  const dir = path.dirname(lockFile);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockFile, 'wx');
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      return true;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      try {
        const st = fs.statSync(lockFile);
        if (Date.now() - st.mtimeMs > staleMs) {
          fs.unlinkSync(lockFile);
          continue;
        }
      } catch {}
      return false;
    }
  }
  return false;
}

function appendLog(logFile, message) {
  try {
    const dir = path.dirname(logFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {}
}

function defaultSpawnApp(appExe, proxyUrl, baseEnv) {
  const env = { ...baseEnv };
  const args = [];
  if (proxyUrl) {
    args.push(`--proxy-server=${proxyUrl}`);
    env.HTTP_PROXY = proxyUrl;
    env.HTTPS_PROXY = proxyUrl;
    env.ALL_PROXY = proxyUrl;
    env.http_proxy = proxyUrl;
    env.https_proxy = proxyUrl;
    env.all_proxy = proxyUrl;
    if (!env.NO_PROXY) env.NO_PROXY = NO_PROXY_DEFAULT;
  }
  const child = spawn(appExe, args, {
    cwd: path.dirname(appExe),
    env,
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  });
  if (typeof child.unref === 'function') child.unref();
}

async function waitForExit(isRunning, timeoutMs, pollMs, sleep) {
  const deadline = Date.now() + timeoutMs;
  while (isRunning()) {
    if (Date.now() >= deadline) return false;
    await sleep(pollMs);
  }
  return true;
}

/**
 * Smart launcher combining windowless auto-patch on startup and automatic restart-patch-relaunch.
 */
async function runSmartLaunch(deps = {}) {
  const env = deps.env || process.env;
  const locateFn = deps.locate || (p => patcher.locate(p));
  const statusFn = deps.status || (t => patcher.status(t));
  const installFn = deps.install || (t => patcher.change(t, 'install'));
  const isRunningFn = deps.isRunning || defaultIsRunning;
  const stopProcessFn = deps.stopProcess || defaultStopProcess;
  const spawnAppFn = deps.spawnApp || defaultSpawnApp;
  const readFileFn = deps.readFile || (p => fs.readFileSync(p, 'utf8'));
  const existsFn = deps.exists || (p => fs.existsSync(p));
  const sleepFn = deps.sleep || delay;
  const pollMs = deps.pollMs ?? 150;
  const gracefulWaitMs = deps.gracefulWaitMs ?? 4000;
  const forceWaitMs = deps.forceWaitMs ?? 3000;
  const logFn = deps.log || (msg => {
    const localAppData = env.LOCALAPPDATA || (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Local') : '');
    if (localAppData) appendLog(path.join(localAppData, 'AntigravityLauncher', 'smart-launch.log'), msg);
  });

  let lockFile = deps.lockFile;
  if (lockFile === undefined) {
    const localAppData = env.LOCALAPPDATA || (env.USERPROFILE ? path.join(env.USERPROFILE, 'AppData', 'Local') : '');
    lockFile = localAppData ? path.join(localAppData, 'AntigravityLauncher', 'smart-launch.lock') : '';
  }

  let acquiredLock = false;
  if (lockFile) {
    acquiredLock = acquireLock(lockFile);
    if (!acquiredLock) return { skipped: true, reason: 'locked', patched: false, launched: false };
  }

  try {
    const target = locateFn(deps.customPath);
    const appExe = deps.appExe || path.join(path.dirname(path.dirname(target)), 'Antigravity.exe');
    if (!existsFn(appExe)) {
      throw new Error(`Antigravity.exe not found at ${appExe}`);
    }

    const proxyUrl = resolveProxyUrl(env, readFileFn, existsFn);
    const st = statusFn(target);
    const needsPatch = (!st.patched && st.supported) || Boolean(st.updateAvailable);

    let patched = false;
    let restarted = false;
    let patchError = null;

    if (needsPatch) {
      if (isRunningFn()) {
        restarted = true;
        stopProcessFn(false);
        const stoppedGracefully = await waitForExit(isRunningFn, gracefulWaitMs, pollMs, sleepFn);
        if (!stoppedGracefully && isRunningFn()) {
          stopProcessFn(true);
          await waitForExit(isRunningFn, forceWaitMs, pollMs, sleepFn);
        }
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          installFn(target);
          patched = true;
          patchError = null;
          break;
        } catch (err) {
          patchError = err;
          if (attempt < 2) await sleepFn(300);
        }
      }
      if (patchError) {
        logFn(`auto-patch failed: ${patchError.message || patchError}`);
      }
    }

    spawnAppFn(appExe, proxyUrl, env);
    return {
      skipped: false,
      target,
      appExe,
      proxyUrl,
      needsPatch,
      restarted,
      patched,
      error: patchError ? (patchError.message || String(patchError)) : null,
      launched: true
    };
  } finally {
    if (acquiredLock && lockFile) {
      try { if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile); } catch {}
    }
  }
}

if (require.main === module) {
  runSmartLaunch().catch(err => {
    const localAppData = process.env.LOCALAPPDATA || '';
    if (localAppData) {
      appendLog(path.join(localAppData, 'AntigravityLauncher', 'smart-launch.log'), `fatal: ${err.message || err}`);
    }
    process.exitCode = 1;
  });
}

module.exports = { runSmartLaunch, resolveProxyUrl };
