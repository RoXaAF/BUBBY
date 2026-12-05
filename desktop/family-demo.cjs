const {app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, Tray} = require('electron');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {startCompanion} = require('./companion.cjs');
const accessorySlots = require('../public/assets/bubby-accessory-catalog.json');

function cleanAccessories(value) {
  return Object.fromEntries(Object.entries(accessorySlots)
    .flatMap(([slot,names]) => names.includes(value?.[slot]) ? [[slot,value[slot]]] : []));
}

async function startFamilyWindows() {
  const verify = process.argv.includes('--verify-family-demo');
  const {createFishVoice} = await import('../backend/family-voice.mjs');
  const {createServer} = await import('../server.mjs');
  const temporary = verify && fs.mkdtempSync(path.join(os.tmpdir(), 'bubby-family-check-'));
  const file = path.join(temporary || app.getPath('userData'), 'family-demo.json');
  const accessoriesPath = path.join(path.dirname(file),'family-accessories.json');
  let accessories = {};
  try { accessories = JSON.parse(fs.readFileSync(accessoriesPath,'utf8')) ?? {}; }
  catch (error) { if (error.code !== 'ENOENT') console.warn('BUBBY could not read saved accessories.'); }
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
      backgroundColor:'#163e32', autoHideMenuBar:true,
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
    companion.stopVoice();
    childId = id;
    companion.setAccessories(cleanAccessories(accessories[id]));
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
    verify,
    fish:createFishVoice({enabled:!verify && process.env.BUBBY_FISH_VOICE_DEMO === '1'}),
    prepare:transcript => server.prepareFamilyVoice(keys[childId],transcript),
    verifyTimeout:process.argv.includes('--verify-voice-timeout'),
    verifyDeny:process.argv.includes('--verify-voice-denial')
  });
  app.once('before-quit',() => companion.stopVoice());
  companion.setAccessories(cleanAccessories(accessories[childId]));
  const wearAccessories = (event,value) => {
    if (event.sender !== child?.webContents) return;
    const choices = cleanAccessories(value);
    if (JSON.stringify(choices) === JSON.stringify(cleanAccessories(accessories[childId]))) return;
    accessories = {...accessories,[childId]:choices};
    companion.setAccessories(choices);
    const scratch = accessoriesPath+'.'+randomUUID()+'.tmp';
    try {
      fs.mkdirSync(path.dirname(accessoriesPath),{recursive:true});
      fs.writeFileSync(scratch,JSON.stringify(accessories),{mode:0o600});
      fs.renameSync(scratch,accessoriesPath);
    } catch { console.warn('BUBBY could not save desktop accessories.'); }
    finally { fs.rmSync(scratch,{force:true}); }
  };
  ipcMain.on('bubby:wear-accessories',wearAccessories);
  app.once('before-quit',() => ipcMain.removeListener('bubby:wear-accessories',wearAccessories));
  if (!verify) {
    const icon = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAQAAAC1+jfqAAAAEklEQVR42mNk+M+ABzDhkAEA46wBEEu1nVwAAAAASUVORK5CYII=');
    tray = new Tray(icon);
    tray.setToolTip('BUBBY');
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Open My Room',click:openRoom},
      {label:'Parent dashboard',click:() => { void showParent().catch(error => console.error(error.message)); }},
      {label:'Show or tuck BUBBY',click:companion.toggle},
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
      await require('./family-smoke.cjs').verifyFamilyWindows(parent, companion.window, () => child, companion.toggle);
      app.quit();
    } catch (error) {
      closeServer();
      throw error;
    }
  }
}

module.exports = {startFamilyWindows};
