const { app, BrowserWindow, ipcMain, screen, powerMonitor, clipboard } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

const APP_ID = 'com.foxcabin.app';
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// 窗口
const BAR_W = 31;
const CABIN_W = 288 + 8;
const W = CABIN_W + BAR_W;
const H = 216 + 8;

let win = null;
let sidebarOpen = false;
let ignoreMouse = false;

// 存档
const prefsFile = () => path.join(app.getPath('userData'), 'window.json');
function loadPrefs() {
  try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch { return {}; }
}
function savePrefs(patch) {
  try { fs.writeFileSync(prefsFile(), JSON.stringify({ ...loadPrefs(), ...patch })); } catch {}
}

function corner() {
  const { workArea: a } = screen.getPrimaryDisplay();
  return { x: a.x + a.width - W - 24, y: a.y + a.height - H - 24 };
}
const onScreen = (x, y) => screen.getAllDisplays().some(({ workArea: b }) =>
  x + BAR_W + CABIN_W > b.x + 40 && x + BAR_W < b.x + b.width - 40 && y >= b.y && y < b.y + b.height - 20);

function startPos(prefs) {
  if (prefs.x == null || prefs.y == null) return corner();
  const x = prefs.layoutVer === 2 ? prefs.x : prefs.x - BAR_W;
  if (onScreen(x, prefs.y)) return { x: Math.round(x), y: Math.round(prefs.y) };
  return corner();
}

function keepOnScreen() {
  const [x, y] = win.getPosition();
  if (onScreen(x, y)) return;
  const c = corner();
  win.setBounds({ ...c, width: W, height: H });
  savePrefs({ ...c, layoutVer: 2 });
}

// 鼠标穿透
function setIgnoreMouse(on) {
  const next = !!on && !sidebarOpen;
  if (next === ignoreMouse) return;
  ignoreMouse = next;
  if (win && !win.isDestroyed()) {
    win.setIgnoreMouseEvents(next, next ? { forward: true } : undefined);
  }
}

function setSidebarOpen(open) {
  sidebarOpen = !!open;
  if (sidebarOpen) setIgnoreMouse(false);
  savePrefs({ sidebarOpen, layoutVer: 2 });
  return sidebarOpen;
}

// 置顶
let pinned = true;
function setPinned(on) {
  pinned = on;
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(on, 'screen-saver');
}

function reveal(focus) {
  if (!win || win.isDestroyed()) return;
  keepOnScreen();
  if (win.isMinimized()) win.restore();
  if (focus) win.show(); else win.showInactive();
  if (pinned) {
    win.setAlwaysOnTop(false);
    setPinned(true);
  }
  win.moveTop();
}

function createWindow() {
  const prefs = loadPrefs();
  sidebarOpen = !!prefs.sidebarOpen;
  const pos = startPos(prefs);
  if (prefs.layoutVer !== 2) savePrefs({ ...pos, layoutVer: 2 });
  const iconFile = path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  win = new BrowserWindow({
    ...pos,
    width: W,
    height: H,
    useContentSize: true,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: '#00000000',
    title: 'Fox Cabin',
    icon: iconFile,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
    },
  });
  if (process.platform === 'win32') {
    const relaunchCommand = app.isPackaged ? `"${process.execPath}"` : `"${process.execPath}" "${__dirname}"`;
    win.setAppDetails({
      appId: APP_ID,
      appIconPath: iconFile,
      appIconIndex: 0,
      relaunchCommand,
      relaunchDisplayName: 'Fox Cabin',
    });
  }
  setPinned(prefs.pinned ?? true);
  win.setMenu(null);
  win.loadFile('index.html');
  setTimeout(() => reveal(false), 4000);
}
ipcMain.on('app:ready', () => reveal(true));

function watchScreen() {
  const later = () => setTimeout(() => reveal(false), 1000);
  powerMonitor.on('resume', later);
  powerMonitor.on('unlock-screen', later);
  screen.on('display-added', later);
  screen.on('display-removed', later);
  screen.on('display-metrics-changed', later);
}

// 拖窗口
let grab = null;
ipcMain.on('win:grab', (_e, sx, sy) => {
  if (!win || win.isDestroyed()) return;
  setIgnoreMouse(false);
  const [x, y] = win.getPosition();
  grab = { sx, sy, x, y };
});
ipcMain.on('win:drag', (_e, sx, sy) => {
  if (!grab || !win || win.isDestroyed()) return;
  win.setBounds({
    x: Math.round(grab.x + sx - grab.sx),
    y: Math.round(grab.y + sy - grab.sy),
    width: W,
    height: H,
  });
});
ipcMain.on('win:release', () => {
  if (!grab) return;
  grab = null;
  if (!win || win.isDestroyed()) return;
  const [x, y] = win.getPosition();
  savePrefs({ x, y, layoutVer: 2 });
});

// 桌面接口
ipcMain.handle('win:getSidebar', () => sidebarOpen);
ipcMain.handle('win:setSidebar', (_e, open) => setSidebarOpen(open));
ipcMain.on('win:ignoreMouse', (_e, on) => setIgnoreMouse(on));
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('win:isPinned', () => pinned);
ipcMain.handle('win:togglePin', () => {
  setPinned(!pinned);
  savePrefs({ pinned });
  return pinned;
});
ipcMain.on('app:quit', () => app.quit());
ipcMain.handle('app:copy', (_e, text) => { clipboard.writeText(String(text)); return true; });

// 开机自启
const login = () => (app.isPackaged ? { path: process.execPath } : { path: process.execPath, args: [__dirname] });
function setAutoStart(on) {
  app.setLoginItemSettings({ ...login(), openAtLogin: on });
  savePrefs({ autoStart: on });
}
function syncAutoStart() {
  if (loadPrefs().autoStart ?? true) setAutoStart(true);
}
ipcMain.handle('app:isAutoStart', () => app.getLoginItemSettings(login()).openAtLogin);
ipcMain.handle('app:toggleAutoStart', () => {
  const on = !app.getLoginItemSettings(login()).openAtLogin;
  setAutoStart(on);
  return on;
});

// 更新
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

const UPDATE_INIT_MS = 25 * 1000;
const UPDATE_POLL_MS = 30 * 60 * 1000;
const UPDATE_RETRY_MS = 5 * 60 * 1000;
const UPDATE_WAKE_MS = 10 * 1000;
const UPDATE_WAKE_GAP_MS = 5 * 60 * 1000;
let quitting = false;
let updating = false;
let silentChecking = false;
let silentCheckPromise = null;
let pendingUpdate = null;
let lastUpdateCheckAt = 0;
let updateInitTimer = null;
let updatePollTimer = null;
let updateRetryTimer = null;
let updateWakeTimer = null;
let updateInstallTimer = null;

function compareVersion(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

function clearRetryTimer() {
  if (updateRetryTimer) { clearTimeout(updateRetryTimer); updateRetryTimer = null; }
}

function clearWakeTimer() {
  if (updateWakeTimer) { clearTimeout(updateWakeTimer); updateWakeTimer = null; }
}

function clearUpdateTimers() {
  if (updateInitTimer) { clearTimeout(updateInitTimer); updateInitTimer = null; }
  if (updatePollTimer) { clearInterval(updatePollTimer); updatePollTimer = null; }
  clearRetryTimer();
  clearWakeTimer();
  if (updateInstallTimer) { clearTimeout(updateInstallTimer); updateInstallTimer = null; }
}

function notifyUpdate(status) {
  if (win && !win.isDestroyed()) win.webContents.send('app:updateStatus', status);
}

function sendUpdateAvailable(info) {
  const version = String((info && info.version) || '').trim();
  if (!version) return;
  if (pendingUpdate && compareVersion(version, pendingUpdate.version) <= 0) return;
  pendingUpdate = { version };
  if (win && !win.isDestroyed()) win.webContents.send('app:updateAvailable', pendingUpdate);
}

function scheduleSilentRetry() {
  if (quitting || !app.isPackaged || updating || updateRetryTimer) return;
  updateRetryTimer = setTimeout(() => {
    updateRetryTimer = null;
    silentCheckUpdate();
  }, UPDATE_RETRY_MS);
}

function silentCheckUpdate() {
  if (quitting || !app.isPackaged || updating || silentChecking) return;
  clearRetryTimer();
  silentChecking = true;
  lastUpdateCheckAt = Date.now();
  let req;
  try {
    req = Promise.resolve(autoUpdater.checkForUpdates());
  } catch (e) {
    req = Promise.reject(e);
  }
  const p = req.catch(() => {
    if (!updating) scheduleSilentRetry();
  }).finally(() => {
    if (silentCheckPromise === p) {
      silentChecking = false;
      silentCheckPromise = null;
    }
  });
  silentCheckPromise = p;
}

function scheduleWakeCheck() {
  if (quitting || !app.isPackaged || updating) return;
  clearWakeTimer();
  updateWakeTimer = setTimeout(() => {
    updateWakeTimer = null;
    if (quitting || updating || silentChecking) return;
    if (lastUpdateCheckAt && Date.now() - lastUpdateCheckAt < UPDATE_WAKE_GAP_MS) return;
    silentCheckUpdate();
  }, UPDATE_WAKE_MS);
}

function startUpdateWatch() {
  if (!app.isPackaged) return;
  updateInitTimer = setTimeout(() => {
    updateInitTimer = null;
    silentCheckUpdate();
  }, UPDATE_INIT_MS);
  updatePollTimer = setInterval(silentCheckUpdate, UPDATE_POLL_MS);
  powerMonitor.on('resume', scheduleWakeCheck);
  powerMonitor.on('unlock-screen', scheduleWakeCheck);
}

function setupUpdater() {
  autoUpdater.on('error', () => {});
  autoUpdater.on('checking-for-update', () => {
    if (!silentChecking) notifyUpdate({ state: 'checking' });
  });
  autoUpdater.on('update-available', (info) => {
    if (!updating) sendUpdateAvailable(info);
  });
  autoUpdater.on('download-progress', (p) => notifyUpdate({ state: 'downloading', pct: Math.round(p.percent || 0) }));
  autoUpdater.on('update-downloaded', () => {
    notifyUpdate({ state: 'installing' });
    updateInstallTimer = setTimeout(() => {
      updateInstallTimer = null;
      autoUpdater.quitAndInstall(false, true);
    }, 600);
  });
}

ipcMain.handle('app:pendingUpdate', () => pendingUpdate);

ipcMain.handle('app:update', () => {
  if (!app.isPackaged) return Promise.resolve({ ok: false, msg: '安装版才能自动更新' });
  if (updating) return Promise.resolve({ ok: false, msg: '正在检查，请等一下' });
  updating = true;
  clearRetryTimer();
  clearWakeTimer();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      updating = false;
      autoUpdater.removeListener('update-available', onAvail);
      autoUpdater.removeListener('update-not-available', onLatest);
      autoUpdater.removeListener('update-downloaded', onDone);
      autoUpdater.removeListener('error', onErr);
      resolve(res);
    };
    const onAvail = () => {
      autoUpdater.downloadUpdate().catch(onErr);
    };
    const onLatest = () => {
      pendingUpdate = null;
      finish({ ok: true, latest: true });
    };
    const onDone = () => finish({ ok: true, latest: false });
    const onErr = (err) => {
      const raw = String((err && err.message) || err || '').trim();
      const netOrEn = !raw || /net::|ENOTFOUND|ETIMEDOUT|ECONNRESET|\b404\b|\b403\b/i.test(raw) || !/[\u4e00-\u9fff]/.test(raw);
      finish({ ok: false, msg: netOrEn ? '网络不太好，稍后再试' : raw });
    };
    const waitPrev = silentCheckPromise ? silentCheckPromise.catch(() => {}) : Promise.resolve();
    waitPrev.then(() => {
      silentChecking = false;
      lastUpdateCheckAt = Date.now();
      autoUpdater.once('update-available', onAvail);
      autoUpdater.once('update-not-available', onLatest);
      autoUpdater.once('update-downloaded', onDone);
      autoUpdater.once('error', onErr);
      return autoUpdater.checkForUpdates();
    }).catch(onErr);
  });
});

// 启动
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => { if (win) { reveal(true); win.focus(); } });
  app.on('before-quit', () => {
    quitting = true;
    clearUpdateTimers();
    powerMonitor.removeListener('resume', scheduleWakeCheck);
    powerMonitor.removeListener('unlock-screen', scheduleWakeCheck);
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    setupUpdater();
    syncAutoStart();
    createWindow();
    startUpdateWatch();
    watchScreen();
  });
} else {
  app.quit();
}
