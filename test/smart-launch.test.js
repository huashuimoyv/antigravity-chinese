'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { runSmartLaunch, resolveProxyUrl } = require('../scripts/smart-launch');

test('smart-launch: launches directly without stopping or patching when already up to date', async () => {
  const calls = [];
  const fakeAsar = 'C:\\Mock\\Programs\\antigravity\\resources\\app.asar';
  const fakeExe = 'C:\\Mock\\Programs\\antigravity\\Antigravity.exe';
  const cfgPath = path.join('C:\\Mock\\AppData\\Roaming', 'Antigravity', 'proxy-config.json');

  const res = await runSmartLaunch({
    lockFile: '',
    env: { APPDATA: 'C:\\Mock\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Mock\\AppData\\Local' },
    locate: () => fakeAsar,
    exists: p => p === fakeExe || p === cfgPath,
    readFile: p => p === cfgPath ? JSON.stringify({ enabled: true, proxyUrl: 'http://127.0.0.1:7890' }) : '',
    status: () => ({ patched: true, supported: true, updateAvailable: false }),
    isRunning: () => { calls.push('isRunning'); return true; },
    stopProcess: force => calls.push(['stop', force]),
    install: () => calls.push('install'),
    spawnApp: (exe, proxy) => calls.push(['spawn', exe, proxy])
  });

  assert.equal(res.needsPatch, false);
  assert.equal(res.patched, false);
  assert.equal(res.restarted, false);
  assert.equal(res.launched, true);
  assert.deepEqual(calls, [['spawn', fakeExe, 'http://127.0.0.1:7890']]);
});

test('smart-launch: silently installs patch without killing anything when unpatched and stopped', async () => {
  const calls = [];
  const fakeAsar = 'C:\\Mock\\Programs\\antigravity\\resources\\app.asar';
  const fakeExe = 'C:\\Mock\\Programs\\antigravity\\Antigravity.exe';

  const res = await runSmartLaunch({
    lockFile: '',
    env: { APPDATA: '', LOCALAPPDATA: 'C:\\Mock\\AppData\\Local' },
    locate: () => fakeAsar,
    exists: p => p === fakeExe || p.endsWith('proxy-url.txt'),
    readFile: () => 'http://127.0.0.1:10809\r\n',
    status: () => ({ patched: false, supported: true, updateAvailable: false }),
    isRunning: () => false,
    stopProcess: force => calls.push(['stop', force]),
    install: t => calls.push(['install', t]),
    spawnApp: (exe, proxy) => calls.push(['spawn', exe, proxy])
  });

  assert.equal(res.needsPatch, true);
  assert.equal(res.restarted, false);
  assert.equal(res.patched, true);
  assert.equal(res.launched, true);
  assert.deepEqual(calls, [
    ['install', fakeAsar],
    ['spawn', fakeExe, 'http://127.0.0.1:10809']
  ]);
});

test('smart-launch: stops running client, installs update, and relaunches when updateAvailable is true', async () => {
  const calls = [];
  const fakeAsar = 'C:\\Mock\\Programs\\antigravity\\resources\\app.asar';
  const fakeExe = 'C:\\Mock\\Programs\\antigravity\\Antigravity.exe';
  let checks = 0;

  const res = await runSmartLaunch({
    lockFile: '',
    env: {},
    locate: () => fakeAsar,
    exists: p => p === fakeExe,
    status: () => ({ patched: true, supported: true, updateAvailable: true }),
    isRunning: () => {
      checks += 1;
      return checks < 3;
    },
    stopProcess: force => calls.push(['stop', force]),
    install: t => calls.push(['install', t]),
    spawnApp: (exe, proxy) => calls.push(['spawn', exe, proxy]),
    sleep: async () => {},
    pollMs: 1,
    gracefulWaitMs: 500
  });

  assert.equal(res.needsPatch, true);
  assert.equal(res.restarted, true);
  assert.equal(res.patched, true);
  assert.equal(res.launched, true);
  assert.deepEqual(calls, [
    ['stop', false],
    ['install', fakeAsar],
    ['spawn', fakeExe, '']
  ]);
});

test('smart-launch: respects disabled proxy-config.json over fallback proxy-url.txt', async () => {
  const cfgPath = path.join('C:\\Mock\\Roaming', 'Antigravity', 'proxy-config.json');
  const txtPath = path.join('C:\\Mock\\Local', 'AntigravityLauncher', 'proxy-url.txt');
  const proxy = resolveProxyUrl(
    { APPDATA: 'C:\\Mock\\Roaming', LOCALAPPDATA: 'C:\\Mock\\Local' },
    p => p === cfgPath ? JSON.stringify({ enabled: false, proxyUrl: 'http://127.0.0.1:7890' }) : 'http://127.0.0.1:7890',
    p => p === cfgPath || p === txtPath
  );
  assert.equal(proxy, '');
});
