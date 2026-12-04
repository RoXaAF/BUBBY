const { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, screen, session } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
let origin = 'http://127.0.0.1:4173';
const gameTarget = 'BUBBY Demo Game';
const browserSession = 'bubby-supervised-browser';
let apiProcess;
let overlay;
let dashboard;
let browser;
let game;
let tray;
let pointerTimer;
let enforcementTimer;
let gameSince;
let usageInFlight = false;
let browserUsageInFlight = false;
let browserActiveMs = 0;
let browserCheckAt = Date.now();
let browserRulePending = Promise.resolve();
let gameLaunchPending = false;
let smokeServer;
let bounds = [{ x: 270, y: 270, width: 150, height: 130 }];

function localApi(route, action) {
  return fetch(origin + route, {
    signal: AbortSignal.timeout(1600),
    ...(action && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action)
    })
  }).then(async response => {
    if (!response.ok) throw new Error(`BUBBY API returned ${response.status}.`);
    return response.json();
  });
}

async function ensureApi() {
  try {
    if ((await localApi('/api/state')).state) return;
  } catch {}
  apiProcess = spawn(process.execPath, [path.join(root, 'server.mjs')], {
    cwd: root,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    windowsHide: true,
    stdio: 'inherit'
  });
  apiProcess.on('error', error => console.error(error.message));
  for (let attempt = 0; attempt < 55; attempt += 1) {
    try {
      if ((await localApi('/api/state')).state) return;
    } catch {}
    if (apiProcess.exitCode !== null) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('BUBBY’s local server could not start on port 4173.');
}

function showDashboard() {
  if (!dashboard || dashboard.isDestroyed()) {
    dashboard = new BrowserWindow({
      width: 1240,
      height: 860,
      minWidth: 380,
      title: 'BUBBY',
      backgroundColor: '#f7edd9',
      webPreferences: { contextIsolation: true, sandbox: true }
    });
    dashboard.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    dashboard.webContents.on('will-navigate', (event, url) => {
      if (new URL(url).origin !== origin) event.preventDefault();
    });
    void dashboard.loadURL(origin);
  }
  dashboard.show();
  dashboard.focus();
}

function positionOverlay() {
  if (!overlay || overlay.isDestroyed()) return;
  const work = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(420, work.width);
  const height = Math.min(400, work.height);
  overlay.setBounds({ x: work.x + work.width - width, y: work.y + work.height - height, width, height });
}

function makeOverlay() {
  overlay = new BrowserWindow({
    width: 420,
    height: 400,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  positionOverlay();
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlay.webContents.on('will-navigate', event => event.preventDefault());
  overlay.once('ready-to-show', () => overlay.showInactive());
  void overlay.loadURL(origin + '/?overlay=1');
  let lastInteractive = false;
  let lastX;
  let lastY;
  pointerTimer = setInterval(() => {
    if (overlay.isDestroyed() || !overlay.isVisible()) return;
    const cursor = screen.getCursorScreenPoint();
    const windowBounds = overlay.getBounds();
    const x = cursor.x - windowBounds.x;
    const y = cursor.y - windowBounds.y;
    const interactive = bounds.some(hit => (
      x >= hit.x && y >= hit.y && x < hit.x + hit.width && y < hit.y + hit.height
    ));
    if (interactive !== lastInteractive) {
      overlay.setIgnoreMouseEvents(!interactive, { forward: true });
      lastInteractive = interactive;
    }
    if (x !== lastX || y !== lastY) {
      overlay.webContents.send('bubby:pointer', { x, y });
      lastX = x;
      lastY = y;
    }
  }, 34);
}

async function checkPolicy(target, kind) {
  const search = new URLSearchParams({ deviceId: 'windows', target, kind });
  const result = await localApi('/api/policy?' + search);
  if (typeof result.allowed !== 'boolean') throw new Error('BUBBY could not confirm the rule.');
  return result;
}

function explainBlock(reason) {
  if (isSmoke()) return;
  const detail = {
    budget: 'The entertainment limit for this device has been reached.',
    downtime: 'This activity is paused during downtime.'
  }[reason];
  void dialog.showMessageBox({
    type: 'info',
    title: 'BUBBY supervision',
    message: 'That activity is paused.',
    detail: detail || 'Check the parent dashboard or ask for a one-time extension.'
  });
}

function isSmoke() {
  return process.argv.includes('--smoke') || process.argv.includes('--verify-windows-rules');
}

async function verifyWindowsRules() {
  const assert = require('node:assert/strict');
  const { mkdtemp, rm } = require('node:fs/promises');
  const { tmpdir } = require('node:os');
  const { setTimeout: delay } = require('node:timers/promises');
  const { createServer } = await import('../server.mjs');
  const directory = await mkdtemp(path.join(tmpdir(), 'bubby-native-test-'));
  smokeServer = createServer({ file: path.join(directory, 'state.json') });
  try {
    await new Promise(resolve => smokeServer.listen(0, '127.0.0.1', resolve));
    origin = 'http://127.0.0.1:' + smokeServer.address().port;
    const rules = {
      type: 'rules', deviceId: 'windows', budget: 1, blockedApps: [gameTarget],
      blockedSites: ['example.com'], allowedSites: ['example.org'],
      downtimeStart: '00:00', downtimeEnd: '00:00'
    };
    await localApi('/api/action', rules);
    await launchGame();
    const child = game;
    assert.ok(child?.pid, 'The native demo game should launch before the limit.');
    await delay(900);
    assert.equal(child.exitCode, null, 'The native game process must stay running.');
    const exited = new Promise(resolve => child.once('exit', resolve));
    await localApi('/api/action', { type: 'use', deviceId: 'windows', minutes: 1 });
    await refreshGameRule();
    await Promise.race([exited, delay(3500).then(() => { throw new Error('The game stayed open after its limit.'); })]);
    await launchGame();
    assert.equal(game, null, 'Relaunch should be denied.');
    assert.equal((await checkPolicy('https://example.org', 'site')).reason, 'school');
    installBrowserRules();
    const checkedBrowser = new BrowserWindow({
      show: false, webPreferences: { partition: browserSession, sandbox: true }
    });
    try {
      await assert.rejects(checkedBrowser.loadURL('https://example.com/'), /ERR_BLOCKED_BY_CLIENT/);
    } finally {
      checkedBrowser.destroy();
    }
    await localApi('/api/action', { type: 'grant', deviceId: 'windows', minutes: 5 });
    assert.equal((await checkPolicy(gameTarget, 'app')).allowed, true);
    console.log('BUBBY Windows checks passed: real game process closed, relaunch and blocked navigation denied, school-site rule and extension verified.');
  } finally {
    game?.kill();
    smokeServer.close();
    await rm(directory, { recursive: true, force: true });
  }
}

async function launchGame() {
  if (game || gameLaunchPending) return;
  gameLaunchPending = true;
  try {
    const policy = await checkPolicy(gameTarget, 'app');
    if (!policy.allowed) return explainBlock(policy.reason);
    game = spawn('powershell.exe', ['-NoProfile', '-STA', '-File', path.join(__dirname, 'demo-game.ps1')], {
      windowsHide: true,
      stdio: 'ignore'
    });
    gameSince = Date.now();
    game.once('exit', () => { game = null; gameSince = null; });
    game.once('error', error => {
      game = null;
      gameSince = null;
      dialog.showErrorBox('BUBBY demo game', error.message);
    });
  } catch (error) {
    dialog.showErrorBox('BUBBY supervision', error.message);
  } finally {
    gameLaunchPending = false;
  }
}

async function refreshGameRule() {
  if (!game || usageInFlight) return;
  const running = game;
  usageInFlight = true;
  try {
    const minutes = Math.floor((Date.now() - gameSince) / 60000);
    if (minutes > 0) {
      await localApi('/api/action', { type: 'use', deviceId: 'windows', minutes });
      if (game === running) gameSince += minutes * 60000;
    }
    const policy = await checkPolicy(gameTarget, 'app');
    if (!policy.allowed && game === running) {
      running.kill();
      explainBlock(policy.reason);
    }
  } catch {
    // Keep the running activity available during brief local API interruptions.
  } finally {
    usageInFlight = false;
  }
}

async function refreshBrowserRule() {
  const now = Date.now();
  const elapsed = Math.min(2000, now - browserCheckAt);
  browserCheckAt = now;
  if (!browser || browser.isDestroyed() || browserUsageInFlight) return;
  const target = browser.webContents.getURL();
  if (!/^https?:\/\//.test(target)) return;
  browserUsageInFlight = true;
  try {
    let policy = await checkPolicy(target, 'site');
    if (policy.reason === 'available' && browser.isFocused() && !game) browserActiveMs += elapsed;
    if (browserActiveMs >= 60000) {
      const minutes = Math.floor(browserActiveMs / 60000);
      await localApi('/api/action', { type: 'use', deviceId: 'windows', minutes });
      browserActiveMs -= minutes * 60000;
      policy = await checkPolicy(target, 'site');
    }
    if (!policy.allowed && !browser.isDestroyed() && browser.webContents.getURL() === target) {
      await browser.loadFile(path.join(__dirname, 'browser.html'));
      explainBlock(policy.reason);
    }
  } catch {
    // A failed check leaves any already open page intact until the next check.
  } finally {
    browserUsageInFlight = false;
  }
}

function openBrowser() {
  if (browser && !browser.isDestroyed()) return browser.focus();
  browser = new BrowserWindow({
    title: 'BUBBY supervised browser',
    width: 950,
    height: 700,
    webPreferences: { partition: browserSession, contextIsolation: true, sandbox: true }
  });
  browser.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  browser.webContents.on('will-navigate', (event, url) => {
    if (!['http:', 'https:'].includes(new URL(url).protocol)) event.preventDefault();
  });
  browser.setMenu(Menu.buildFromTemplate([
    { label: 'Website', submenu: [
      { label: 'Enter website address', accelerator: 'Ctrl+L', click: () => browser.loadFile(path.join(__dirname, 'browser.html')) },
      { label: 'Back', accelerator: 'Alt+Left', click: () => {
        if (browser.webContents.navigationHistory.canGoBack()) browser.webContents.navigationHistory.goBack();
      } }
    ] }
  ]));
  void browser.loadFile(path.join(__dirname, 'browser.html'));
}

function installBrowserRules() {
  const supervised = session.fromPartition(browserSession);
  supervised.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  supervised.on('will-download', event => event.preventDefault());
  supervised.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
    const hostname = new URL(details.url).hostname;
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.startsWith('127.') || hostname === '[::1]' || hostname === '0.0.0.0') {
      callback({ cancel: true });
      return;
    }
    if (details.resourceType !== 'mainFrame' && details.resourceType !== 'subFrame') {
      callback({ cancel: false });
      return;
    }
    browserRulePending = browserRulePending.then(async () => {
      try {
        const policy = await checkPolicy(details.url, 'site');
        callback({ cancel: !policy.allowed });
        if (!policy.allowed && details.resourceType === 'mainFrame') explainBlock(policy.reason);
      } catch {
        callback({ cancel: true });
      }
    });
  });
}

function toggleOverlay() {
  if (overlay.isVisible()) overlay.hide();
  else {
    positionOverlay();
    overlay.showInactive();
  }
}

const familyMode = process.argv.includes('--family-demo') || process.argv.includes('--verify-family-demo');
if (familyMode) {
  app.setName('BUBBY Family Demo');
  const verify = process.argv.includes('--verify-family-demo');
  app.setPath('userData', path.join(app.getPath('appData'), verify ? 'BUBBY Family Smoke' : 'BUBBY Family Demo'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  if (!familyMode) app.on('second-instance', showDashboard);
  app.whenReady().then(async () => {
    if (familyMode) {
      await require('./family-demo.cjs').startFamilyWindows();
      return;
    }
    if (process.argv.includes('--verify-windows-rules')) {
      await verifyWindowsRules();
      app.quit();
      return;
    }
    await ensureApi();
    if (process.argv.includes('--smoke')) {
      overlay = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
      await overlay.loadURL(origin + '/?overlay=1');
      if (!overlay.webContents.getURL().includes('overlay=1')) throw new Error('Overlay URL failed.');
      console.log('BUBBY desktop smoke passed: browser shell and local API started.');
      app.quit();
      return;
    }
    installBrowserRules();
    ipcMain.on('bubby:bounds', (event, next) => {
      if (event.sender !== overlay?.webContents || !Array.isArray(next)) return;
      bounds = next.slice(0, 16).filter(rect => rect && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key])));
    });
    ipcMain.on('bubby:dashboard', event => {
      if (event.sender === overlay?.webContents) showDashboard();
    });
    showDashboard();
    makeOverlay();
    enforcementTimer = setInterval(() => {
      void refreshGameRule();
      void refreshBrowserRule();
    }, 1000);
    tray = new Tray(nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAQAAAC1+jfqAAAAEklEQVR42mNk+M+ABzDhkAEA46wBEEu1nVwAAAAASUVORK5CYII='));
    tray.setToolTip('BUBBY');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open BUBBY', click: showDashboard },
      { label: 'Show or hide companion', click: toggleOverlay },
      { label: 'Open supervised browser', click: openBrowser },
      { label: 'Launch BUBBY Demo Game', click: launchGame },
      { type: 'separator' },
      { label: 'Quit BUBBY', click: () => app.quit() }
    ]));
    tray.on('double-click', showDashboard);
    globalShortcut.register('CommandOrControl+Shift+B', toggleOverlay);
    screen.on('display-metrics-changed', positionOverlay);
  }).catch(error => {
    console.error(process.argv.includes('--verify-family-demo') ? error.stack : error.message);
    if (!isSmoke() && !process.argv.includes('--verify-family-demo')) dialog.showErrorBox('BUBBY could not start', error.message);
    app.exit(1);
  });
  app.on('window-all-closed', () => { if (familyMode) app.quit(); });
  app.on('before-quit', () => {
    clearInterval(pointerTimer);
    clearInterval(enforcementTimer);
    globalShortcut.unregisterAll();
    game?.kill();
    apiProcess?.kill();
  });
}
