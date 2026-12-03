const {BrowserWindow, Menu, ipcMain, screen} = require('electron');
const path = require('node:path');
const {createVoice} = require('./voice.cjs');

const width = 160;
const height = 180;
const choiceWidth = 104, choiceHeight = 48;
const choiceShape = [{x:0,y:0,width:48,height:48},{x:56,y:0,width:48,height:48}];
const settleMs = 2100;
const speed = 135;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function positionIn(point, area) {
  return {
    x:Math.round(clamp(point.x, area.x, area.x + Math.max(0, area.width - width))),
    y:Math.round(clamp(point.y, area.y, area.y + Math.max(0, area.height - height)))
  };
}

function onMascot(x, y) {
  return ((x - 80) / 57) ** 2 + ((y - 67) / 53) ** 2 <= 1 ||
    ((x - 80) / 49) ** 2 + ((y - 126) / 36) ** 2 <= 1;
}

function startCompanion(origin, openDestination, {verify,band,verifyDeny} = {}) {
  const window = new BrowserWindow({
    title:'BUBBY Desktop Companion', width, height, show:false, frame:false,
    transparent:true, alwaysOnTop:true, skipTaskbar:true, resizable:false,
    movable:false, minimizable:false, maximizable:false, fullscreenable:false, hasShadow:false,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'), sandbox:true, contextIsolation:true,
      backgroundThrottling:false, partition:'bubby-desktop-companion'}
  });
  window.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  window.webContents.on('will-navigate', event => event.preventDefault());
  // Let the window manager pass clicks through the rounded outer corners.
  window.setShape([
    {x:29,y:3,width:102,height:171},
    {x:10,y:22,width:140,height:139},
    {x:1,y:43,width:158,height:100}
  ]);
  window.setAlwaysOnTop(true, 'floating');
  const initialArea = screen.getPrimaryDisplay().workArea;
  const start = positionIn({x:initialArea.x + initialArea.width - width - 36,
    y:initialArea.y + initialArea.height - height - 34}, initialArea);
  window.setBounds({...start,width,height});

  let nextWalk = Infinity, destination, driftPosition;
  let paused = false, reduced = false, menu = false, grabbed, ready = false, choices;
  let current = '', direction = 0, previousTick = Date.now(), priorHover = false, nextHoverWave = 0;
  let reaction, reactionUntil = 0, targetIndex = 0;
  let voiceState = 'idle';
  const voice = createVoice({verify,band,verifyDeny,notify(state) {
    voiceState = state;
    choices?.webContents.send('bubby:voice-state',state);
    if (!window.isDestroyed()) window.webContents.send('bubby:voice-state',state);
  }});
  const spots = [[.78,.80],[.56,.88],[.31,.75],[.27,.93],[.54,.68],[.84,.89]];

  function motion(name, facing = 0) {
    if (!ready || (current === name && direction === facing)) return;
    current = name;
    direction = facing;
    window.webContents.send('bubby:desktop-motion', {name, facing});
  }

  function react(name, ms) {
    reaction = name;
    reactionUntil = Date.now() + ms;
    destination = driftPosition = undefined;
    nextWalk = reactionUntil + settleMs;
    motion(name);
  }

  function move(point, area) {
    const next = positionIn(point, area);
    const bounds = window.getBounds();
    if (next.x !== bounds.x || next.y !== bounds.y || bounds.width !== width || bounds.height !== height) {
      window.setBounds({...next,width,height});
    }
  }

  function tick() {
    const now = Date.now();
    const delta = Math.min(.06,(now - previousTick) / 1000);
    previousTick = now;
    if (!ready || !window.isVisible()) return;
    const cursor = screen.getCursorScreenPoint();
    const bounds = window.getBounds();
    const hovering = onMascot((cursor.x - bounds.x) * width / bounds.width,
      (cursor.y - bounds.y) * height / bounds.height);
    if (grabbed) {
      if (grabbed.dragging) move({x:cursor.x - grabbed.x, y:cursor.y - grabbed.y}, screen.getDisplayNearestPoint(cursor).workArea);
      return;
    }
    if (now < reactionUntil) return;
    if (hovering && !priorHover && now >= nextHoverWave && !menu) {
      nextHoverWave = now + 3600;
      react('wave', 1400);
      priorHover = true;
      return;
    }
    priorHover = hovering;
    if (hovering || paused || reduced || menu || choices) {
      nextWalk = now + settleMs;
      motion('idle');
      return;
    }
    if (now < nextWalk) { motion('idle'); return; }
    const area = screen.getDisplayMatching(bounds).workArea;
    if (!destination) {
      const [x,y] = spots[targetIndex++ % spots.length];
      destination = positionIn({x:area.x + (area.width - width) * x, y:area.y + (area.height - height) * y}, area);
      driftPosition = {x:bounds.x, y:bounds.y};
    }
    const dx = destination.x - driftPosition.x, dy = destination.y - driftPosition.y;
    const distance = Math.hypot(dx,dy);
    if (distance < 2) {
      move(destination,area);
      react('wave',1400);
      return;
    }
    const fraction = Math.min(1, speed * delta / distance);
    driftPosition.x += dx * fraction;
    driftPosition.y += dy * fraction;
    move(driftPosition,area);
    motion('walk', Math.sign(dx));
  }

  function contextMenu() {
    menu = true;
    Menu.buildFromTemplate([
      {label:'Open My Room', click:() => openDestination('room')},
      {label:'Talk to BUBBY', click:showChoices},
      {label:'Wave', click:() => react('wave',1400)},
      {label:'Tickle BUBBY', click:() => react('tickle',1600)},
      {label:paused ? 'Resume walking' : 'Pause walking', click:() => { paused = !paused; }},
      {label:'Hide BUBBY', click:() => window.hide()}
    ]).popup({window, callback:() => { menu = false; }});
  }

  function showChoices() {
    if (choices) { choices.focus(); return; }
    const bounds = window.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    const popupWidth = choiceWidth, popupHeight = choiceHeight;
    const x = clamp(bounds.x + (bounds.width - popupWidth) / 2, area.x, area.x + area.width - popupWidth);
    const above = bounds.y - popupHeight + 14;
    const y = above >= area.y ? above : Math.min(bounds.y + bounds.height + 4, area.y + area.height - popupHeight);
    const popup = new BrowserWindow({
      x:Math.round(x), y:Math.round(y), width:popupWidth, height:popupHeight,
      parent:window, frame:false, resizable:false, skipTaskbar:true, alwaysOnTop:true,
      show:false, transparent:true, hasShadow:false,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true}
    });
    // Leave the gap between the two hit targets outside the native window shape.
    popup.setShape(choiceShape);
    choices = popup;
    popup.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    popup.webContents.on('will-navigate', event => event.preventDefault());
    popup.once('ready-to-show', () => {
      popup.setAlwaysOnTop(true,'pop-up-menu');
      popup.show();
    });
    popup.on('blur', () => { if (!popup.isDestroyed() && voiceState !== 'permission') popup.close(); });
    popup.on('closed', () => {
      if (choices !== popup) return;
      choices = undefined;
      voice.stop();
    });
    void popup.loadURL(origin + '/desktop-choices.html').catch(error => {
      if (popup.isDestroyed()) return;
      popup.close();
      console.error(error.message);
    });
  }

  function input(event, action, point) {
    if (event.sender === choices?.webContents) {
      if (action === 'talk') void voice.toggle(choices);
      if (action === 'room' || action === 'dismiss') {
        choices.close();
        if (action !== 'dismiss') openDestination(action);
      }
      return;
    }
    if (event.sender !== window.webContents) return;
    switch (action) {
      case 'ready':
        ready = true;
        current = '';
        reduced = point === true;
        nextWalk = Date.now() + settleMs;
        motion('idle');
        break;
      case 'reduce':
        reduced = point === true;
        break;
      case 'grab': {
        if (!point || !onMascot(point.x,point.y)) return;
        grabbed = {x:point.x, y:point.y, dragging:false};
        destination = driftPosition = undefined;
        motion('pickup');
        break;
      }
      case 'drag':
        if (grabbed) {
          grabbed.dragging = true;
          motion('drag');
        }
        break;
      case 'drop':
      case 'cancel': {
        if (!grabbed) return;
        const dragged = grabbed.dragging || point === true;
        grabbed = undefined;
        if (dragged) react('land',650);
        else if (action === 'drop') showChoices();
        else motion('idle');
        break;
      }
      case 'choices': showChoices(); break;
      case 'tickle':
        if (!grabbed && (reaction !== 'tickle' || Date.now() >= reactionUntil)) react('tickle',1600);
        break;
      case 'menu': if (!menu) contextMenu(); break;
    }
  }

  const timer = setInterval(tick, 25);
  ipcMain.on('bubby:desktop-companion',input);
  window.on('closed', () => {
    clearInterval(timer);
    ipcMain.removeListener('bubby:desktop-companion',input);
  });
  window.on('close',voice.stop);
  window.once('ready-to-show', () => window.showInactive());
  const loaded = window.loadURL(origin + '/desktop-companion.html');
  const toggle = () => {
    if (window.isVisible()) { choices?.close(); window.hide(); }
    else window.showInactive();
  };
  return {window, loaded, toggle};
}

module.exports = {startCompanion, choiceShape};
