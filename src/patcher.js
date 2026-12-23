'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { Script } = require('node:vm');
const asar = require('./asar');
const runtime = require('./runtime');
const dashboard = require('./dashboard');
const menuRuntime = require('./menu');
const dictionary = require('../dict/zh-CN.json');
const MARKER = 'ANTIGRAVITY_LOCAL_ZH_V1';
const PRELOAD = 'dist/preload.js';
const MENU = 'dist/menu.js';
const MENU_HASH = '0bb689f3f77f5f30d9345302ff94ebabbe461c4b94de9ffdb711a19eeca0f04f';
const SUPPORTED = {
  '2.12.2': 'f42381a56cc73aee978a1ea966e8b597959af80c98aba32d296740616810cce9',
  '2.15.0': 'f42381a56cc73aee978a1ea966e8b597959af80c98aba32d296740616810cce9',
  '2.15.1': 'f42381a56cc73aee978a1ea966e8b597959af80c98aba32d296740616810cce9',
  '2.16.0': '3c26b88a493f2bc0f6a83379f0b02024ffdadc2b31424d56d2b7325732e59700',
  '2.17.0': '3c26b88a493f2bc0f6a83379f0b02024ffdadc2b31424d56d2b7325732e59700',
  '2.18.1': '3c26b88a493f2bc0f6a83379f0b02024ffdadc2b31424d56d2b7325732e59700',
  '2.19.1': 'ed1c35b78075de3fe76e6a504e90c5ba6380a7b6491dc2e819f729911e4b38d2',
  '2.22.0': '81d220de63447d27db95adf67d9711b59ee317b2338ba538f419b354a54b1f60',
  '2.23.0': '81d220de63447d27db95adf67d9711b59ee317b2338ba538f419b354a54b1f60',
  '2.23.1': '81d220de63447d27db95adf67d9711b59ee317b2338ba538f419b354a54b1f60',
  '2.27.0': 'b8b61e3b2237c6f5fb4798b3c116a94dd0530500b304729fc1d1b192b567d46b',
  '2.29.0': '2f4348c24fa6feeba6fef81644603304667b43a446b3887370781e90ec37ca2c',
  '2.31.0': '8457dc1fe5fa34ff138e041923a66b852e0a6fb1623b9aedcfb80f15dd98e9d7',
  '2.31.2': '8457dc1fe5fa34ff138e041923a66b852e0a6fb1623b9aedcfb80f15dd98e9d7',
  '2.32.1': '43592a8470cb6c0aa92e5c9879d6093d9e7f50be7d4106c3d4e97bf3c780aaba',
  '2.32.2': '43592a8470cb6c0aa92e5c9879d6093d9e7f50be7d4106c3d4e97bf3c780aaba',
  '2.33.0': '2f1e963bbcbcb47426597c89667f85c415f1a09e8fc8b0e903a4e1f8baeb41dc',
  '2.34.0': 'd9641f990029ef095b6e93e76579b59de67c1ba56ba4ce84cb0429ecc9b6556a',
  '2.35.1': '2973a6bfd3154fd20c58cbb6643dbf0a5e0cc4fd8a5894c4496f3db5c6231475',
  '2.35.2': '2973a6bfd3154fd20c58cbb6643dbf0a5e0cc4fd8a5894c4496f3db5c6231475',
  '2.36.0': '2973a6bfd3154fd20c58cbb6643dbf0a5e0cc4fd8a5894c4496f3db5c6231475',
  '2.37.0': '7162972979b009b187bc5a818c81f1318702172fee1cf763fa50c80f5637cafd',
  '2.38.0': 'abd8d90687c5a680a4e7955b766720be6413ca9847d8aee7dbb8ba83fbcb83d9',
  '2.39.0': '6edfb708539bc6fcf06ac5547b4639fde69a34cd4685bb84e1ff754b7e307774',
  '2.40.0': '9ebaff9404e0fb0f701f168997636849d473692326c1ba31e893a661e8566c77',
  '2.41.3': '9ebaff9404e0fb0f701f168997636849d473692326c1ba31e893a661e8566c77',
  '2.42.0': 'dd9d29caf3b5d9c31bb5bb31101cf0909a71681519069862f82c0ae963d71cd8',
  '2.43.0': 'edeae07dc42cabebfa3490673bf15c91ae2dfc2d77700895847b03595dda02de'
};
const VERIFIED_PRELOAD_HASHES = new Set(Object.values(SUPPORTED));

function locate(custom) {
  if (process.platform !== 'win32') throw new Error('首版只支持 Windows');
  const candidates = custom ? [path.resolve(custom)] : [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'antigravity')
  ];
  for (let candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    if (fs.statSync(candidate).isDirectory()) candidate = path.join(candidate, 'resources', 'app.asar');
    if (!fs.existsSync(candidate)) continue;
    if (fs.lstatSync(candidate).isSymbolicLink() || !fs.statSync(candidate).isFile()) {
      throw new Error('拒绝链接或非普通文件');
    }
    return fs.realpathSync(candidate);
  }
  throw new Error('未找到 Antigravity；可使用 --path 指定安装目录或 app.asar 文件');
}

function assertStopped() {
  // execFileSync uses argument arrays, never shell-built commands. Detection errors fail closed.
  const output = execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tasklist.exe'),
    ['/FI', 'IMAGENAME eq Antigravity.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
  if (/"Antigravity\.exe"/i.test(output)) throw new Error('请保存工作并手动退出 Antigravity 后重试');
}

function inspect(buffer) {
  const archive = asar.parse(buffer);
  const pkg = JSON.parse(asar.read(archive, 'package.json').toString('utf8'));
  if (pkg.name !== 'antigravity' || pkg.productName !== 'Antigravity' || pkg.main !== 'dist/main.js') {
    throw new Error('目标不是支持的 Antigravity 桌面客户端');
  }
  const preload = asar.read(archive, PRELOAD);
  const source = preload.toString('utf8');
  const preloadHash = asar.sha256(preload);
  const isKnownPreload = SUPPORTED[pkg.version] === preloadHash || VERIFIED_PRELOAD_HASHES.has(preloadHash);
  const isAdaptivePreload = source.includes('contextBridge') && source.includes('ipcRenderer');
  const supported = isKnownPreload || isAdaptivePreload;
  return { version: pkg.version, hash: asar.sha256(buffer),
    patched: source.includes(MARKER),
    supported,
    adaptive: !isKnownPreload && isAdaptivePreload };
}

function build(buffer) {
  const info = inspect(buffer);
  if (info.patched) throw new Error('目标已包含本工具补丁');
  if (!info.supported) throw new Error(`未审核的客户端版本或 preload 已修改 (${info.version})，拒绝写入`);
  for (const [key, value] of Object.entries(dictionary)) {
    if (!key.trim() || key !== key.trim() || typeof value !== 'string' || !value.trim()) {
      throw new Error('词库包含无效条目');
    }
  }
  const before = asar.read(asar.parse(buffer), PRELOAD);
  const addition = `\n;/* ${MARKER} */\ntry { (${runtime.toString()})(window, ${dashboard.toString()}); } catch (error) { console.error('[local-zh]', error); }\n`;
  const after = Buffer.concat([before, Buffer.from(addition)]);
  new Script(after.toString('utf8'), { filename: PRELOAD });
  let output = asar.replace(buffer, PRELOAD, after);
  const menu = asar.read(asar.parse(buffer), MENU);
  const menuSource = menu.toString('utf8');
  const knownMenuHashes = new Set([
    MENU_HASH,
    '908318fecf7b99c1ae26dbf25ef9cbf05221ebec04f20bca81d059baa337e186',
    '5f09ce9cec448c6ffeb30d2c58daf2d671a09ee03c7ebdaf784f1b61754225e8',
    '34ce3fabe919e74eae9034fa1ee32c3202f3c40b2f5ffa642bee23a0958a5820',
    'a6cde959efd16f0c99bdcb66d2228445bb7b2f00d0cb5a51aa1df6a8d933db13',
    '724dc8d6363560785a779a32d1347422fb141b1c06f9af9ed7cbe5e97370af4d',
    'f3fd85a0a37228287e5e73d353b6b1c70762b86a6bcefac170c03e0a290144b9'
  ]);
  const isKnownMenu = knownMenuHashes.has(asar.sha256(menu));
  const isAdaptiveMenu = menuSource.includes('setupApplicationMenu') || (menuSource.includes('Menu') && menuSource.includes('exports'));
  if (!isKnownMenu && !isAdaptiveMenu) throw new Error('未审核的原生菜单入口，拒绝写入');
  const menuAfter = Buffer.concat([menu, Buffer.from(`\n;/* ${MARKER}_MENU */\n(${menuRuntime.toString()})(exports, require('electron'), ${JSON.stringify(dictionary)});\n`)]);
  new Script(menuAfter.toString('utf8'), { filename: MENU });
  output = asar.replace(output, MENU, menuAfter);
  if (!asar.read(asar.parse(output), PRELOAD).equals(after)) throw new Error('输出校验失败');
  return output;
}

function regular(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`拒绝非普通文件: ${file}`);
  return stat;
}

function backupDir(target, create = false) {
  const dir = path.join(path.dirname(target), '.antigravity-local-zh');
  if (create && !fs.existsSync(dir)) fs.mkdirSync(dir);
  if (fs.existsSync(dir)) {
    const stat = fs.lstatSync(dir);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('备份目录不能是链接或普通文件');
  }
  return dir;
}

function readBackup(dir, info) {
  const recordPath = path.join(dir, `${info.hash}.json`);
  regular(recordPath);
  const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
  if (record.schema !== 1 || record.patched !== info.hash || !/^[a-f0-9]{64}$/.test(record.original)) {
    throw new Error('备份记录不匹配');
  }
  const backup = path.join(dir, `${record.original}.asar`);
  regular(backup);
  const bytes = fs.readFileSync(backup);
  if (asar.sha256(bytes) !== record.original) throw new Error('备份 SHA-256 校验失败');
  const original = inspect(bytes);
  if (original.patched || !original.supported || original.version !== info.version) throw new Error('备份版本不匹配');
  return bytes;
}

function writeExclusive(file, data, mode) {
  const fd = fs.openSync(file, 'wx', mode);
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function keepBackup(file, data) {
  if (fs.existsSync(file)) {
    regular(file);
    if (!fs.readFileSync(file).equals(data)) throw new Error(`现有备份内容冲突: ${file}`);
  } else writeExclusive(file, data);
}

function swap(target, before, after, guard) {
  const mode = regular(target).mode;
  const temporary = path.join(path.dirname(target), `.local-zh-${randomUUID()}.tmp`);
  try {
    writeExclusive(temporary, after, mode);
    if (!fs.readFileSync(temporary).equals(after)) throw new Error('临时文件写入校验失败');
    guard();
    regular(target);
    if (!fs.readFileSync(target).equals(before)) throw new Error('目标在操作期间发生变化，拒绝覆盖');
    // Rename over the destination; never delete the live archive first.
    fs.renameSync(temporary, target);
    if (!fs.readFileSync(target).equals(after)) throw new Error('替换后校验失败；请保留备份目录进行恢复');
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

function status(target) {
  regular(target);
  const info = inspect(fs.readFileSync(target));
  let updateAvailable = false;
  let backupValid = false;
  if (info.patched) {
    try {
      const original = readBackup(backupDir(target), info);
      updateAvailable = asar.sha256(build(original)) !== info.hash;
      backupValid = true;
    } catch {
      updateAvailable = false;
      backupValid = false;
    }
  }
  let state;
  if (info.patched) {
    if (!backupValid) state = '已包含汉化补丁，但备份目录不完整';
    else if (updateAvailable) state = '已汉化，有本地新版可更新';
    else state = '已汉化，恢复备份有效';
  } else if (info.supported) {
    state = '未汉化，可安装';
  } else {
    state = '未知版本或已修改，拒绝安装';
  }
  return { ...info, updateAvailable, backupValid, state };
}

function change(target, action, guard = assertStopped) {
  if (!['install', 'restore'].includes(action)) throw new Error('未知操作');
  guard();
  regular(target);
  const before = fs.readFileSync(target);
  const info = inspect(before);
  // Prepare and validate before creating any files beside the application.
  if (action === 'restore' && !info.patched) return { changed: false, state: '没有本工具补丁，无需恢复' };
  const original = info.patched ? readBackup(backupDir(target), info) : before;
  const after = action === 'install' ? build(original) : original;
  if (after.equals(before)) return { changed: false, state: '已安装当前版本，无需重复安装' };
  const dir = backupDir(target, true);
  const lock = path.join(dir, 'operation.lock');
  try { fs.mkdirSync(lock); } catch (error) {
    if (error.code === 'EEXIST') throw new Error('存在操作锁；请确认没有另一安装进程，异常退出后参阅 README 恢复');
    throw error;
  }
  try {
    if (action === 'install') {
      const originalHash = asar.sha256(original);
      keepBackup(path.join(dir, `${originalHash}.asar`), original);
      const hash = asar.sha256(after);
      const pkg = require('../package.json');
      const record = Buffer.from(JSON.stringify({ schema: 1, original: originalHash, patched: hash,
        version: info.version, toolVersion: pkg.version }, null, 2) + '\n');
      keepBackup(path.join(dir, `${hash}.json`), record);
      readBackup(dir, { ...info, hash });
    }
    swap(target, before, after, guard);
    if (action === 'install') {
      deployIcon(target);
    }
    return { changed: true, state: action === 'install' ? '已安装本地汉化补丁' : '已逐字节恢复安装前资源包',
      sha256: asar.sha256(after) };
  } finally { fs.rmdirSync(lock); }
}

function deployIcon(target) {
  try {
    const iconSrc = path.join(__dirname, '..', 'assets', 'icon.ico');
    if (!fs.existsSync(iconSrc)) return;
    const targets = [
      path.join(path.dirname(target), 'app-icon.ico'),
      path.join(process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming'), 'Antigravity', 'app-icon.ico'),
      path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local'), 'AntigravityLauncher', 'antigravity_avatar_v2.ico')
    ];
    for (const dest of targets) {
      try {
        const destDir = path.dirname(dest);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
        fs.copyFileSync(iconSrc, dest);
      } catch {}
    }
  } catch {}
}

const SUPPORTED_VERSIONS = Object.freeze(Object.keys(SUPPORTED));
module.exports = { locate, assertStopped, inspect, build, status, change, MARKER, SUPPORTED_VERSIONS };
