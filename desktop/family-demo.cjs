const {app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, Tray} = require('electron');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {startCompanion} = require('./companion.cjs');

async function startFamilyWindows() {
  const verify = process.argv.includes('--verify-family-demo');
  const {createServer} = await import('../server.mjs');
  const temporary = verify && fs.mkdtempSync(path.join(os.tmpdir(), 'bubby-family-check-'));
  const file = path.join(temporary || app.getPath('userData'), 'family-demo.json');
  const keys = Object.fromEntries(['parent', 'device-a', 'device-b'].map(role => [role, randomUUID()]));
  const tokens = new Map(Object.entries(keys).map(([role, token]) => [token, role]));
  const server = createServer({family:{file, tokens}});
  const closeServer = () => {
    server.close();
    if (temporary) fs.rmSync(temporary, {recursive:true, force:true});
  };
  app.once('before-quit', closeServer);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(verify ? 0 : 4174, '127.0.0.1', resolve);
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const viewport = screen.getPrimaryDisplay().workArea;
  let parent, child, childId = 'device-a', childLoad, tray;

  function open(key, options) {
    const role = key === 'parent' ? 'parent' : 'child';
    const window = new BrowserWindow({
      title:role === 'parent' ? 'BUBBY Parent Dashboard' : 'BUBBY Companion',
      backgroundColor:'#0b1734', autoHideMenuBar:true,
      show:false, ...options,
      webPreferences:{
        sandbox:true, contextIsolation:true, backgroundThrottling:false,
        partition:(verify ? 'family-test-' : 'persist:bubby-family-') + key,
        preload:path.join(__dirname, 'preload.cjs')
      }
    });
    window.webContents.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
    window.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.once('ready-to-show', () => window.show());
    const loaded = window.loadURL(origin + '/family.html?role=' + role + '#' + keys[key]);
    window.setTitle(role === 'parent' ? 'BUBBY Parent Dashboard' : 'BUBBY Companion');
    return {window, loaded};
  }

  async function showChild(id, destination = 'room') {
    if (id === childId && child && !child.isDestroyed()) {
      const existing = child;
      await childLoad;
      if (existing.isDestroyed()) return;
      child.show();
      child.focus();
      child.webContents.send('bubby:open-room', destination);
      return child;
    }
    const previous = child;
    const width = Math.min(800, viewport.width), height = Math.min(760, viewport.height);
    const result = open(id, {x:viewport.x + viewport.width - width, y:viewport.y + viewport.height - height,
      width, height, minWidth:Math.min(310, width), minHeight:Math.min(370, height)});
    child = result.window;
    childLoad = result.loaded;
    childId = id;
    if (previous && !previous.isDestroyed()) previous.destroy();
    try { await result.loaded; }
    catch (error) { if (!result.window.isDestroyed()) throw error; }
    if (result.window.isDestroyed()) return;
    result.window.webContents.send('bubby:open-room', destination);
    return result.window;
  }

  ipcMain.on('bubby:demo-device', (event, id) => {
    if (event.sender !== parent?.webContents || !['device-a','device-b'].includes(id)) return;
    void showChild(id).catch(error => console.error(error.message));
  });
  ipcMain.on('bubby:demo-room', (event, expanded) => {
    if (event.sender !== child?.webContents || typeof expanded !== 'boolean') return;
    if (!expanded) child.hide();
  });
  function showParent() {
    if (parent && !parent.isDestroyed()) {
      parent.show();
      parent.focus();
      return Promise.resolve();
    }
    const dashboard = open('parent', {
      x:viewport.x, y:viewport.y, width:Math.min(930, viewport.width), height:Math.min(800, viewport.height),
      minWidth:Math.min(350, viewport.width)
    });
    parent = dashboard.window;
    return dashboard.loaded;
  }
  const openDestination = destination => { void showChild(childId,destination).catch(error => console.error(error.message)); };
  const openRoom = () => openDestination('room');
  const companion = startCompanion(origin,openDestination,{
    verify, band:() => childId === 'device-b' ? '8-12' : '5-7',
    verifyDeny:process.argv.includes('--verify-voice-denial')
  });
  if (!verify) {
    const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAQAAAC1+jfqAAAAEklEQVR42mNk+M+ABzDhkAEA46wBEEu1nVwAAAAASUVORK5CYII=');
    tray = new Tray(icon);
    tray.setToolTip('BUBBY');
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Open My Room',click:openRoom},
      {label:'Parent dashboard',click:() => { void showParent().catch(error => console.error(error.message)); }},
      {label:'Show or hide BUBBY',click:companion.toggle},
      {label:'Quit BUBBY',click:() => app.quit()}
    ]));
    tray.on('double-click',openRoom);
    globalShortcut.register('CommandOrControl+Shift+B',companion.toggle);
    app.once('before-quit',() => { tray.destroy(); tray = undefined; });
  }
  await Promise.all([showParent(), companion.loaded]);
  console.log('BUBBY Family Demo is listening on ' + origin + ' (loopback only).');
  if (verify) {
    try {
      await require('./family-smoke.cjs').verifyFamilyWindows(parent, companion.window, () => child);
      app.quit();
    } catch (error) {
      closeServer();
      throw error;
    }
  }
}

module.exports = {startFamilyWindows};
