const {BrowserWindow, Menu, ipcMain, screen} = require('electron');
const path = require('node:path');
const {createVoice} = require('./voice.cjs');

const width = 160;
const height = 180;
const tuckedBounds = {
  bottom:{x:31,y:96,width:98,height:84},
  top:{x:31,y:0,width:98,height:84},
  left:{x:0,y:41,width:84,height:98},
  right:{x:76,y:41,width:84,height:98},
};
const tuckAngles = {bottom:0, top:180, left:-90, right:90};
const visibleShape = [
  {x:29,y:3,width:102,height:171},
  {x:10,y:22,width:140,height:139},
  {x:1,y:43,width:158,height:100}
];
const choiceWidth = 104, choiceHeight = 48;
const choiceShape = [{x:0,y:0,width:48,height:48},{x:56,y:0,width:48,height:48}];
const idleBeforeChase = 60_000;
const idleTuckMs = 30_000;
const starSize = 64;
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
function onTuckedMascot(edge, x, y) {
  const bounds = tuckedBounds[edge];
  return x >= bounds.x && x < bounds.x + bounds.width && y >= bounds.y && y < bounds.y + bounds.height;
}

function startCompanion(origin, openDestination, {verify,fish,prepare,verifyDeny,verifyTimeout} = {}) {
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
  window.setShape(visibleShape);
  window.setAlwaysOnTop(true, 'floating');
  const initialArea = screen.getPrimaryDisplay().workArea;
  const start = positionIn({x:initialArea.x + initialArea.width - width - 36,
    y:initialArea.y + initialArea.height - height - 34}, initialArea);
  window.setBounds({...start,width,height});

  let lastInteraction = Date.now(), destination, driftPosition, starReady = false, nextTargetAt = 0;
  let accessories = {};
  let paused = false, reduced = false, menu = false, grabbed, ready = false, choices;
  let tucked = false, peeking = false, retreatAt, peekStarted;
  let autoTucked = false, autoTuckDone = false;
  let tuckEdge = 'bottom', sentEdge;
  let current = '', direction = 0, previousTick = Date.now(), priorHover = false, nextHoverWave = 0;
  let reaction, reactionUntil = 0, targetIndex = 0;
  let voiceState = 'idle';
  let gazePoint;
  const voice = createVoice({verify,fish,prepare,verifyDeny,verifyTimeout,notify(state) {
    voiceState = state;
    if (choices && !choices.isDestroyed()) choices.webContents.send('bubby:voice-state',state);
    if (!window.isDestroyed()) window.webContents.send('bubby:voice-state',state);
  }});
  const spots = [[.78,.80],[.56,.88],[.31,.75],[.27,.93],[.54,.68],[.84,.89]];

  const star = new BrowserWindow({
    title:"BUBBY's star", width:starSize, height:starSize, frame:false,
    show:false, transparent:true, hasShadow:false, alwaysOnTop:true, focusable:false,
    skipTaskbar:true, resizable:false,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
      partition:'bubby-desktop-companion'}
  });
  star.setIgnoreMouseEvents(true);
  star.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  star.webContents.on('will-navigate',event => event.preventDefault());
  void star.loadURL(origin+'/desktop-star.html').catch(error => console.error(error.message));

  function stopChase() {
    destination = driftPosition = undefined;
    nextTargetAt = 0;
    if (!star.isDestroyed() && star.isVisible()) star.hide();
  }

  function interacted(now = Date.now()) {
    lastInteraction = now;
    autoTuckDone = false;
    stopChase();
    if (current === 'walk') motion('idle');
  }

  function setAccessories(value) {
    accessories = value;
    if (ready && !window.isDestroyed()) window.webContents.send('bubby:companion-accessories',accessories);
  }

  function motion(name, facing = 0) {
    if (!ready || (current === name && direction === facing && sentEdge === tuckEdge)) return;
    current = name;
    direction = facing;
    sentEdge = tuckEdge;
    window.webContents.send('bubby:desktop-motion', {name, facing, edge:tuckEdge,
      anchor:tuckedBounds[tuckEdge], angle:tuckAngles[tuckEdge]});
  }

  function react(name, ms) {
    reaction = name;
    reactionUntil = Date.now() + ms;
    interacted();
    motion(name);
  }

  function move(point, area) {
    const next = positionIn(point, area);
    const bounds = window.getBounds();
    if (next.x !== bounds.x || next.y !== bounds.y || bounds.width !== width || bounds.height !== height) {
      window.setBounds({...next,width,height});
    }
  }

  function dock() {
    const bounds = window.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    const right = area.x + area.width - width;
    const bottom = area.y + area.height - height;
    move({
      x:tuckEdge === 'left' ? area.x : tuckEdge === 'right' ? right : bounds.x,
      y:tuckEdge === 'top' ? area.y : tuckEdge === 'bottom' ? bottom : bounds.y
    },area);
  }

  function nearestEdge() {
    const bounds = window.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    const gaps = {
      bottom:Math.abs(area.y + area.height - bounds.y - bounds.height),
      top:Math.abs(bounds.y - area.y),
      left:Math.abs(bounds.x - area.x),
      right:Math.abs(area.x + area.width - bounds.x - bounds.width)
    };
    return Object.keys(gaps).reduce((closest, edge) => gaps[edge] < gaps[closest] ? edge : closest);
  }

  function peek(now = Date.now()) {
    if (!tucked || peeking) return;
    peeking = true;
    peekStarted = now;
    retreatAt = now + 1450;
    window.setShape([...visibleShape,tuckedBounds[tuckEdge]]);
    motion('peek');
  }

  function retreat() {
    peeking = false;
    retreatAt = undefined;
    dock();
    window.setShape([tuckedBounds[tuckEdge]]);
    motion('tucked');
  }

  function setTucked(value, edge, automatic = false) {
    if (!window.isVisible()) window.showInactive();
    tucked = value;
    autoTucked = value && automatic;
    peeking = false;
    retreatAt = undefined;
    if (automatic) {
      autoTuckDone = true;
      stopChase();
    } else interacted();
    reactionUntil = 0;
    if (tucked) {
      tuckEdge = edge ?? nearestEdge();
      choices?.close();
      retreat();
    } else {
      window.setShape(visibleShape);
      motion('idle');
    }
  }

  function tick() {
    const now = Date.now();
    const delta = Math.min(.06,(now - previousTick) / 1000);
    previousTick = now;
    if (!ready || !window.isVisible()) return;
    const cursor = screen.getCursorScreenPoint();
    const bounds = window.getBounds();
    const x = (cursor.x - bounds.x) * width / bounds.width;
    const y = (cursor.y - bounds.y) * height / bounds.height;
    // Reuse the desktop hover sample. Coordinates are local to this window.
    const gaze = !reduced && !grabbed ? {x,y} : null;
    if (gazePoint?.x !== gaze?.x || gazePoint?.y !== gaze?.y) {
      gazePoint = gaze;
      window.webContents.send('bubby:pointer',gaze);
    }
    const hovering = onMascot(x,y);
    if (hovering && !tucked) interacted(now);
    if (hovering || grabbed || choices || menu) lastInteraction = now;
    if (grabbed) {
      if (grabbed.dragging) move({x:cursor.x - grabbed.x, y:cursor.y - grabbed.y}, screen.getDisplayNearestPoint(cursor).workArea);
      return;
    }
    if (tucked) {
      if (!peeking) {
        if (onTuckedMascot(tuckEdge,x,y)) peek(now);
        else if (autoTucked && !paused && !reduced && !menu && starReady &&
          now - lastInteraction >= idleBeforeChase) setTucked(false,undefined,true);
        return;
      }
      if (hovering || onTuckedMascot(tuckEdge,x,y) || choices || menu) retreatAt = Math.max(retreatAt,now + 950);
      if (now >= retreatAt) {
        if (autoTucked) setTucked(false);
        else retreat();
        return;
      }
      if (current === 'peek' && now - peekStarted > 1400) motion('idle');
      return;
    }
    if (!autoTuckDone && !paused && now - lastInteraction >= idleTuckMs) {
      const edges = Object.keys(tuckedBounds);
      setTucked(true,edges[Math.floor(Math.random()*edges.length)],true);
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
    if (hovering || paused || reduced || menu || choices || !starReady || now - lastInteraction < idleBeforeChase) {
      motion('idle');
      return;
    }
    const area = screen.getDisplayMatching(bounds).workArea;
    if (!destination) {
      if (now < nextTargetAt) return;
      let candidate;
      for (let attempts = 0; attempts < spots.length; attempts++) {
        const [x,y] = spots[targetIndex++ % spots.length];
        candidate = positionIn({x:area.x + (area.width - width) * x, y:area.y + (area.height - height) * y}, area);
        if (Math.hypot(candidate.x - bounds.x,candidate.y - bounds.y) >= 115) break;
        candidate = undefined;
      }
      if (!candidate) return;
      destination = candidate;
      driftPosition = {x:bounds.x, y:bounds.y};
      star.setBounds({x:destination.x + (width - starSize)/2,y:destination.y + (height - starSize)/2,width:starSize,height:starSize});
      star.showInactive();
    }
    const dx = destination.x - driftPosition.x, dy = destination.y - driftPosition.y;
    const distance = Math.hypot(dx,dy);
    // Keep the star a little ahead of BUBBY before it guides him to the next spot.
    if (distance < 100) {
      destination = driftPosition = undefined;
      nextTargetAt = now + 850;
      motion('idle');
      return;
    }
    const fraction = Math.min(1, speed * delta / distance);
    driftPosition.x += dx * fraction;
    driftPosition.y += dy * fraction;
    move(driftPosition,area);
    motion('walk', Math.sign(dx));
  }

  function contextMenu() {
    interacted();
    menu = true;
    Menu.buildFromTemplate([
      {label:'Open My Room', click:() => openDestination('room')},
      {label:'Talk to BUBBY', click:showChoices},
      {label:'Wave', click:() => react('wave',1400)},
      {label:'Tickle BUBBY', click:() => react('tickle',1600)},
      {label:paused ? 'Resume walking' : 'Pause walking', click:() => { paused = !paused; }},
      {label:tucked ? 'Show BUBBY' : 'Tuck BUBBY at the screen edge',click:() => setTucked(!tucked)},
      {label:'Tuck at edge',submenu:[
        {label:'Tuck at top',click:() => setTucked(true,'top')},
        {label:'Tuck at left',click:() => setTucked(true,'left')},
        {label:'Tuck at right',click:() => setTucked(true,'right')},
        {label:'Tuck at bottom',click:() => setTucked(true,'bottom')}
      ]},
      {label:'Hide BUBBY completely',click:() => { choices?.close(); window.hide(); }}
    ]).popup({window, callback:() => { menu = false; interacted(); }});
  }

  function showChoices() {
    interacted();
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
      interacted();
      voice.stop();
    });
    void popup.loadURL(origin + '/desktop-choices.html').catch(error => {
      if (popup.isDestroyed()) return;
      popup.close();
      console.error(error.message);
    });
  }

  function input(event, action, point) {
    if (!star.isDestroyed() && event.sender === star.webContents) {
      if (action === 'star-ready') starReady = true;
      return;
    }
    if (event.sender === choices?.webContents) {
      if (action === 'talk') void voice.toggle(choices);
      if (action === 'room' || action === 'dismiss') {
        choices.close();
        if (action !== 'dismiss') openDestination(action);
      }
      return;
    }
    if (event.sender !== window.webContents) return;
    if (['peek','grab','drag','drop','cancel','choices','tickle','menu','ready'].includes(action)) {
      lastInteraction = Date.now();
      autoTuckDone = false;
    }
    switch (action) {
      case 'ready':
        ready = true;
        current = '';
        reduced = point === true;
        interacted();
        setAccessories(accessories);
        motion(tucked ? 'tucked' : 'idle');
        break;
      case 'reduce':
        reduced = point === true;
        interacted();
        break;
      case 'peek':
        interacted();
        peek();
        break;
      case 'grab': {
        if (!point || (!onMascot(point.x,point.y) && !(tucked && onTuckedMascot(tuckEdge,point.x,point.y)))) return;
        peek();
        grabbed = {x:point.x, y:point.y, dragging:false};
        interacted();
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
        interacted();
        if (dragged) {
          if (tucked) {
            tuckEdge = nearestEdge();
            retreatAt = Date.now() + 950;
            window.setShape([...visibleShape,tuckedBounds[tuckEdge]]);
          }
          react('land',650);
        }
        else if (action === 'drop') showChoices();
        else motion('idle');
        break;
      }
      case 'choices': peek(); showChoices(); break;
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
    if (!star.isDestroyed()) star.destroy();
    ipcMain.removeListener('bubby:desktop-companion',input);
  });
  window.on('close',() => voice.stop());
  window.on('hide',() => interacted());
  window.on('show',() => interacted());
  window.once('ready-to-show', () => window.showInactive());
  const loaded = window.loadURL(origin + '/desktop-companion.html');
  const toggle = edge => {
    if (typeof edge === 'string' && Object.hasOwn(tuckedBounds,edge)) { setTucked(true,edge); return; }
    if (window.isVisible()) setTucked(!tucked);
    else { lastInteraction = Date.now(); window.showInactive(); }
  };
  return {window, loaded, toggle, setAccessories, stopVoice:voice.stop};
}

module.exports = {startCompanion, choiceShape};
