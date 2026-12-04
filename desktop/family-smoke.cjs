const assert = require('node:assert/strict');
const {execFile} = require('node:child_process');
const {writeFileSync} = require('node:fs');
const {setTimeout: delay} = require('node:timers/promises');
const {promisify} = require('node:util');
const {BrowserWindow, nativeImage, screen} = require('electron');
const {choiceShape} = require('./companion.cjs');

async function pressWindowsIcon(window, offset) {
  const handle = window.getNativeWindowHandle().readUInt32LE();
  await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BubbyIconMouse {
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X,Y; }
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left,Top,Right,Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd,out Rect rect);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out Point point);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(Point point);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd,uint flags);
  [DllImport("user32.dll")] public static extern int GetWindowRgn(IntPtr hwnd,IntPtr region);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateRectRgn(int x1,int y1,int x2,int y2);
  [DllImport("gdi32.dll")] public static extern bool PtInRegion(IntPtr region,int x,int y);
  [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr objectHandle);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags,uint dx,uint dy,uint data,UIntPtr extra);
}
'@
[BubbyIconMouse]::SetThreadDpiAwarenessContext([IntPtr](-4)) | Out-Null
$hwnd=[IntPtr]${handle}
$rect=New-Object BubbyIconMouse+Rect
if (-not [BubbyIconMouse]::GetWindowRect($hwnd,[ref]$rect)) { throw 'Choice window is unavailable' }
$cursor=New-Object BubbyIconMouse+Point
[BubbyIconMouse]::GetCursorPos([ref]$cursor) | Out-Null
$test=New-Object BubbyIconMouse+Point
$test.X=[int](($rect.Left+$rect.Right)/2)
$test.Y=$rect.Top+1
$under=[BubbyIconMouse]::WindowFromPoint($test)
if ($under -eq $hwnd -or [BubbyIconMouse]::GetAncestor($under,2) -eq $hwnd -or $under -eq [IntPtr]::Zero) { throw 'The gap between controls must hit the underlying desktop window' }
$test.X=$rect.Left+[int](($rect.Right-$rect.Left)*5/104)
$hot=[BubbyIconMouse]::WindowFromPoint($test)
if ($hot -ne $hwnd -and [BubbyIconMouse]::GetAncestor($hot,2) -ne $hwnd) { throw 'The bare door must keep its full hit target' }
$test.X=$rect.Left+[int](($rect.Right-$rect.Left)*${offset}/104)
$test.Y=$rect.Top+[int](($rect.Bottom-$rect.Top)*19/48)
$region=[BubbyIconMouse]::CreateRectRgn(0,0,0,0)
try {
  if ([BubbyIconMouse]::GetWindowRgn($hwnd,$region) -eq 0 -or [BubbyIconMouse]::PtInRegion($region,[int](($rect.Right-$rect.Left)/2),1) -or
      -not [BubbyIconMouse]::PtInRegion($region,($test.X-$rect.Left),($test.Y-$rect.Top))) { throw 'Incorrect native holder shape' }
} finally { [BubbyIconMouse]::DeleteObject($region) | Out-Null }
$hit=[BubbyIconMouse]::WindowFromPoint($test)
$root=[BubbyIconMouse]::GetAncestor($hit,2)
if ($hit -ne $hwnd -and $root -ne $hwnd) { throw "Icon hit test at $($test.X),$($test.Y) returned $hit (root $root), expected $hwnd" }
try {
  if (-not [BubbyIconMouse]::SetCursorPos($test.X,$test.Y)) { throw 'Could not move the Windows pointer' }
  [BubbyIconMouse]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
  [BubbyIconMouse]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
} finally {
  [BubbyIconMouse]::SetCursorPos($cursor.X,$cursor.Y) | Out-Null
}
`],{windowsHide:true, timeout:10000});
}

async function captureIconChoices(overlay, choices, file) {
  const layers = await Promise.all([overlay, choices].map(async window => {
    const bounds = window.getContentBounds();
    const image = await window.webContents.capturePage();
    return {bounds, image, size:image.getSize()};
  }));
  const origin = {
    x:Math.min(...layers.map(layer => layer.bounds.x)),
    y:Math.min(...layers.map(layer => layer.bounds.y))
  };
  const scale = layers[0].size.width / layers[0].bounds.width;
  for (const layer of layers) {
    layer.x = Math.round((layer.bounds.x - origin.x) * scale);
    layer.y = Math.round((layer.bounds.y - origin.y) * scale);
  }
  const width = Math.max(...layers.map(layer => layer.x + layer.size.width));
  const height = Math.max(...layers.map(layer => layer.y + layer.size.height));
  const bitmap = Buffer.alloc(width * height * 4);
  for (const [index,{x, y, image, size, bounds}] of layers.entries()) {
    const pixels = image.toBitmap();
    assert.ok(pixels.some((value, index) => index % 4 === 3 && value === 255), 'captured window must be visible');
    const rectangles = index ? choiceShape : [{x:0,y:0,width:bounds.width,height:bounds.height}];
    for (const rect of rectangles) {
      const left = Math.round(rect.x * size.width / bounds.width);
      const right = Math.round((rect.x + rect.width) * size.width / bounds.width);
      const top = Math.round(rect.y * size.height / bounds.height);
      const bottom = Math.round((rect.y + rect.height) * size.height / bounds.height);
      for (let row = top; row < bottom; row++) {
        pixels.copy(bitmap, ((y + row) * width + x + left) * 4,
          (row * size.width + left) * 4, (row * size.width + right) * 4);
      }
    }
  }
  assert.equal(bitmap[3], 0, 'desktop must stay transparent in the capture');
  writeFileSync(file, nativeImage.createFromBitmap(bitmap, {width, height}).toPNG());
}

async function waitFor(window, expression, label) {
  for (let attempt = 0; attempt < 70; attempt++) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await delay(150);
  }
  throw new Error('Timed out waiting for ' + label);
}

async function verifyFamilyWindows(parent, overlay, getChild, toggleTuck) {
  const run = async (window, code) => {
    try { return await window.webContents.executeJavaScript(code); }
    catch (error) {
      throw new Error(`Windows smoke action failed (${code.slice(0, 100)}): ${error.message}`);
    }
  };
  const click = (window, selector) => run(window, `document.querySelector(${JSON.stringify(selector)}).click(); true`);
  const clickText = (window, label) => run(window, `[...document.querySelectorAll('button')].find(button =>
    button.getClientRects().length && button.textContent.trim().startsWith(${JSON.stringify(label)})).click(); true`);
  const panel = async name => {
    if (await run(child, '!document.querySelector("#room-back").hidden')) await click(child,'#room-back');
    await click(child,'[data-panel="' + name + '"]');
  };
  const hasText = (window, selector, text) => waitFor(window,
    `document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(text)})`, text);
  const cardA = '[data-device="device-a"]';
  const cardB = '[data-device="device-b"]';

  await hasText(parent, cardA + ' output', '0 min used');
  await waitFor(overlay, 'document.querySelector("#mascot")?.dataset.modelReady === "true"', 'desktop GLB');
  if (process.argv.includes('--verify-cursor-gaze')) {
    const original = screen.getCursorScreenPoint();
    const bounds = overlay.getBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    async function movePointer(point) {
      const {x,y} = screen.dipToScreenPoint(point);
      await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BubbyGazeCursor {
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
}
'@
[BubbyGazeCursor]::SetThreadDpiAwarenessContext([IntPtr](-4)) | Out-Null
if (-not [BubbyGazeCursor]::SetCursorPos(${x},${y})) { throw 'Could not move the Windows pointer' }
      `],{windowsHide:true,timeout:10000});
    }
    try {
      const y = bounds.y - 20;
      await movePointer({x:bounds.x-20,y});
      await waitFor(overlay,'Number(document.querySelector("#mascot").dataset.gazeYaw) < -.25','head turns left toward the desktop cursor');
      await waitFor(overlay,'Number(document.querySelector("#mascot").dataset.gazePitch) < -.08','head tilts toward the elevated cursor');
      await movePointer({x:Math.min(area.x+area.width-1,bounds.x+bounds.width+20),y});
      await waitFor(overlay,'Number(document.querySelector("#mascot").dataset.gazeYaw) > .25','head turns right toward the desktop cursor');
      await delay(350);
      assert.ok(await run(overlay,'Number(document.querySelector("#mascot").dataset.gazeYaw) > .25'),'held cursor keeps the head turned');
      assert.deepEqual(overlay.getBounds(),bounds,'tracking leaves the overlay in place');
      toggleTuck('right');
      await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'tucked' &&
        document.querySelector('#mascot').dataset.hiddenModel === 'ready'`,'tucked model');
      const dock = overlay.getBounds();
      await movePointer({x:dock.x-24,y:dock.y-20});
      await waitFor(overlay,'Number(document.querySelector("#mascot").dataset.gazeYaw) > .15','sideways tucked pose tracks above');
      await movePointer({x:dock.x-24,y:Math.min(area.y+area.height-1,dock.y+dock.height+18)});
      await waitFor(overlay,'Number(document.querySelector("#mascot").dataset.gazeYaw) < -.15','sideways tucked pose tracks below');
      assert.equal(await run(overlay,'document.querySelector("#mascot").dataset.motion'),'tucked');
      assert.deepEqual(overlay.getBounds(),dock,'cursor tracking keeps BUBBY docked');
      const devtools = overlay.webContents.debugger;
      devtools.attach();
      await devtools.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await waitFor(overlay,'Number(document.querySelector("#mascot").dataset.gazeYaw) === 0','reduced motion resets cursor gaze');
      devtools.detach();
    } finally {
      await movePointer(original);
    }
    console.log('Windows cursor gaze passed: visible and tucked tracking, sustained gaze, stationary overlay, and reduced motion.');
    return;
  }
  async function verifyTucking() {
    for (const side of ['left','right','top','bottom']) {
      toggleTuck(side);
      const expectedAngle = {left:-90,right:90,top:180,bottom:0}[side];
      await waitFor(overlay,`document.querySelector('#mascot').dataset.hiddenModel === 'ready' &&
        document.querySelector('#mascot').dataset.motion === 'tucked' &&
        document.querySelector('#mascot').dataset.edge === '${side}' &&
        Math.abs(Number(document.querySelector('#mascot').dataset.tuckAngle) - ${expectedAngle}) < .01`,'tucked model points inward from ' + side);
      const position = overlay.getBounds();
      const work = require('electron').screen.getDisplayMatching(position).workArea;
      const gap = {
        left:position.x-work.x, right:position.x+position.width-work.x-work.width,
        top:position.y-work.y, bottom:position.y+position.height-work.y-work.height
      };
      assert.ok(Math.abs(gap[side]) <= 2,'tucked BUBBY docks at the ' + side + ' work-area edge');
      await run(overlay,`document.querySelector('#mascot').dispatchEvent(new PointerEvent('pointerenter',
        {pointerType:'mouse'})); true`);
      await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'peek' &&
        document.querySelector('#mascot').dataset.clip === 'Wave'`,'hover and wave at ' + side);
      await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'tucked'`,'tuck again after leaving ' + side);
    }
    if (process.env.BUBBY_TUCK_CAPTURE) {
      writeFileSync(process.env.BUBBY_TUCK_CAPTURE,(await overlay.webContents.capturePage()).toPNG());
    }
    toggleTuck();
    await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'idle'`,'show BUBBY again');

  }
  if (process.env.BUBBY_VERIFY_TUCK_ONLY === '1') {
    await run(overlay,'window.bubbyDesktop.companionAction("reduce",true); true');
    await verifyTucking();
    await delay(28_000);
    assert.notEqual(await run(overlay,'document.querySelector("#mascot").dataset.motion'),'tucked','idle tuck must wait 30 seconds');
    await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'tucked'`,'automatic tuck after 30 seconds');
    assert.ok(['left','right','top','bottom'].includes(await run(overlay,'document.querySelector("#mascot").dataset.edge')));
    await run(overlay,`document.querySelector('#mascot').dispatchEvent(new PointerEvent('pointerenter',
      {pointerType:'mouse'})); true`);
    await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'peek'`,'hover from an automatic tuck');
    await waitFor(overlay,`document.querySelector('#mascot').dataset.motion === 'idle'`,'auto tuck resumes after hover');
    console.log('BUBBY Windows tuck smoke passed: 30-second idle, all four rotations and hover reveal.');
    return;
  }
  if (!process.argv.includes('--verify-voice-only')) {
    const star = BrowserWindow.getAllWindows().find(window => window.webContents.getURL().includes('/desktop-star.html'));
    assert.ok(star,'the supplied star has a native window');
    await waitFor(star,'Boolean(document.querySelector("canvas"))','the supplied star model');
    await run(overlay,`window.bubbyDesktop.companionAction("reduce",false); true`);
    const started = Date.now();
    await delay(58_000);
    assert.equal(star.isVisible(),false,'star stays hidden before 60 seconds');
    assert.notEqual(await run(overlay, 'document.querySelector("#mascot").dataset.clip'),'Walk','BUBBY has not started chasing before 60 seconds');
    const start = overlay.getBounds();
    await waitFor(overlay, 'document.querySelector("#mascot").dataset.clip === "Walk"', 'following the star after 60 seconds');
    assert.ok(Date.now()-started>=59_950,'the full idle threshold elapsed');
    assert.equal(star.isVisible(),true,'the star appeared on the desktop');
    const target = star.getBounds();
    const distance = ({x,y,width,height}) => Math.hypot(x+width/2-target.x-target.width/2,y+height/2-target.y-target.height/2);
    await delay(200);
    assert.ok(distance(overlay.getBounds()) < distance(start),'the actual Windows overlay walked toward the star');
    await run(overlay,`window.bubbyDesktop.companionAction("peek"); true`);
    await waitFor(overlay, 'document.querySelector("#mascot").dataset.motion === "idle"', 'interaction stops the chase');
    assert.equal(star.isVisible(),false,'the star hides when BUBBY is interrupted');
    await run(overlay, `{ const pet = document.querySelector('#mascot');
      for (const x of [60,90,60,90,60]) pet.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:x})); } true`);
    await hasText(overlay, '#reaction', 'Hee hee!');
    await waitFor(overlay, 'document.querySelector("#mascot").dataset.clip === "Celebrate"', 'tickle animation');
    await run(overlay, 'window.bubbyDesktop.companionAction("reduce",true); true');
    const beforeDrag = overlay.getBounds();
    await run(overlay, `document.querySelector('#mascot').addEventListener('pointerdown',
      event => { window.testGrip = event.pointerId; },{once:true}); true`);
    overlay.focus();
    overlay.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,x:80,y:80});
    await waitFor(overlay, 'document.querySelector("#mascot").dataset.motion === "pickup"', 'grab');
    await run(overlay, `document.querySelector('#mascot').dispatchEvent(new PointerEvent('pointermove',{
      pointerId:window.testGrip,pointerType:'mouse',buttons:1,clientX:105,clientY:100
    })); true`);
    await waitFor(overlay, 'document.querySelector("#mascot").dataset.motion === "drag"', 'drag');
    assert.equal(await run(overlay,'getComputedStyle(document.querySelector("#mascot")).outlineStyle'),'none');
    await delay(120);
    assert.notDeepEqual(overlay.getBounds(),beforeDrag,'drag must move the native overlay');
    await run(overlay, `document.querySelector('#mascot').dispatchEvent(new PointerEvent('pointerup',{
      pointerId:window.testGrip,pointerType:'mouse',button:0,clientX:105,clientY:100
    })); true`);
    await waitFor(overlay, 'document.querySelector("#mascot").dataset.motion === "land"', 'drop');
    assert.equal(getChild(), undefined, 'dragging must not open either destination');
  } else {
    await run(overlay,'window.bubbyDesktop.companionAction("reduce",true); true');
  }
  const findChoices = () => BrowserWindow.getAllWindows().find(window =>
    window.webContents.getURL().endsWith('/desktop-choices.html'));
  assert.equal(findChoices(), undefined, 'dragging must not open the choices');
  async function openChoices() {
    await click(overlay, '#mascot');
    let choices;
    for (let attempt = 0; attempt < 30 && !choices; attempt++) {
      choices = findChoices();
      if (!choices) await delay(50);
    }
    assert.ok(choices,'clicking BUBBY opens the choices');
    for (let attempt = 0; attempt < 30 && !choices.isVisible(); attempt++) await delay(50);
    assert.ok(choices.isVisible(),'the choices window is visible before receiving input');
    await waitFor(choices, 'document.querySelectorAll("button").length === 2', 'both icon buttons');
    assert.deepEqual(await run(choices, `Array.from(document.querySelectorAll('button'), button => {
      const svg = button.querySelector('svg');
      const style = getComputedStyle(button);
      return [button.getAttribute('aria-label'),button.textContent.trim(),button.offsetWidth,button.offsetHeight,
        style.backgroundColor,style.boxShadow,svg.getAttribute('aria-hidden'),svg.getBoundingClientRect().width];
    })`), [
      ['Open My Room','',48,48,'rgba(0, 0, 0, 0)','none','true',32],
      ['Talk to BUBBY','',48,48,'rgba(0, 0, 0, 0)','none','true',32],
    ]);
    assert.equal(await run(choices,'getComputedStyle(document.querySelector("main")).gap'),'8px');
    return choices;
  }
  function key(window, keyCode) {
    window.webContents.sendInputEvent({type:'keyDown',keyCode});
    if (keyCode === 'Enter' && !window.isDestroyed()) window.webContents.sendInputEvent({type:'char',keyCode});
    if (!window.isDestroyed()) window.webContents.sendInputEvent({type:'keyUp',keyCode});
  }
  async function pressIcon(window, x) {
    if (process.env.BUBBY_VERIFY_NATIVE_CHOICES === '1') {
      await pressWindowsIcon(window,x);
      return;
    }
    const event = {button:'left',clickCount:1,x,y:19};
    window.webContents.sendInputEvent({type:'mouseDown',...event});
    window.webContents.sendInputEvent({type:'mouseUp',...event});
  }
  let choices = await openChoices();
  if (process.env.BUBBY_ICON_CHOICES_CAPTURE) {
    await run(choices,'document.activeElement.blur(); true');
    await captureIconChoices(overlay, choices, process.env.BUBBY_ICON_CHOICES_CAPTURE);
  }
  key(choices,'Escape');
  for (let attempt = 0; attempt < 20 && findChoices(); attempt++) await delay(50);
  assert.equal(findChoices(),undefined,'Escape dismisses choices');
  assert.equal(getChild(),undefined,'Escape does not open a destination');
  choices = await openChoices();
  await waitFor(choices,'document.activeElement.dataset.choice === "room"','first button focus');
  key(choices,'Tab');
  await waitFor(choices,'document.activeElement.dataset.choice === "talk"','Tab to chat');
  assert.equal(await run(choices,`document.activeElement.matches(':focus-visible') &&
    parseFloat(getComputedStyle(document.activeElement).outlineWidth) >= 1`),true);
  const deny = process.argv.includes('--verify-voice-denial');
  await pressIcon(choices,80);
  if (process.argv.includes('--verify-voice-timeout')) {
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "timeout"','Windows voice timeout');
    assert.equal(await run(choices,'document.querySelector("#mic").getAttribute("aria-pressed")'),'false');
    assert.equal(getChild(),undefined);
  } else if (deny) {
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "denied"','voice access declined');
    assert.equal(await run(choices,'document.querySelector("#mic").getAttribute("aria-pressed")'),'false');
  } else {
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "listening"','Windows recognition active');
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "speaking"','Windows speech reply');
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "idle"','Windows speech finished');
    assert.equal(getChild(),undefined,'voice does not open a text composer');
    await waitFor(parent,'document.querySelector("[data-device=device-a] details")?.textContent.includes("Homework topic")','structured voice topic in parent dashboard');
    assert.equal(await run(parent,'document.querySelector("[data-device=device-a] details select").value'),'addition');
    if (process.argv.includes('--verify-voice-only')) {
      await run(parent,`{
        const memory = document.querySelector('[data-device=device-a] details');
        memory.open = true;
        memory.querySelector('select').value = 'division';
        memory.querySelector('[aria-label="Save Homework topic"]').click();
      } true`);
      await hasText(parent,cardA + ' details [role=status]','Learning memory updated.');
      assert.equal(await run(parent,'document.querySelector("[data-device=device-a] details select").value'),'division');
      await click(parent,cardA + ' [aria-label="Delete Homework topic"]');
      await waitFor(parent,'!document.querySelector("[data-device=device-a] details select")','deleted memory absent in parent dashboard');
    }
    await click(choices,'#mic');
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "listening"','second voice session');
    await click(choices,'#mic');
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "idle"','second tap stops listening');
    await click(choices,'#mic');
    await waitFor(choices,'document.querySelector("#mic").dataset.state === "listening"','voice session before Escape');
  }
  key(choices,'Escape');
  for (let attempt = 0; attempt < 20 && findChoices(); attempt++) await delay(50);
  assert.equal(findChoices(),undefined,'Escape closes choices and cancels voice');
  assert.equal(await run(overlay,'document.querySelector("#reaction").textContent !== "Listening…"'),true);
  if (process.argv.includes('--verify-voice-only')) {
    console.log('Windows voice checks passed.');
    return;
  }
  choices = await openChoices();
  await pressIcon(choices,24);
  for (let attempt = 0; attempt < 20 && !getChild(); attempt++) await delay(50);
  const child = getChild();
  assert.ok(child,'the door opens My Room');
  await waitFor(child, 'document.querySelector(".kr-room-model")?.dataset.modelReady === "true"', 'room rigged GLB');
  await waitFor(child,'!document.querySelector("#room").hidden && !document.querySelector("#child").dataset.panel','My Room visible');
  for (const pose of ['sit','lie','climb']) {
    await click(child,'[data-anchor-pose="' + pose + '"]');
    await waitFor(child,
      `document.querySelector('.kr-room-model').dataset.anchorClip === "${pose}"`,'room anchor ' + pose);
    if (pose === 'climb') {
      child.focus();
      const pet = await run(child,`{ const b = document.querySelector('#pet').getBoundingClientRect();
        ({x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}); }`);
      child.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...pet});
      await waitFor(child,'!document.querySelector(".kr-room-model").dataset.anchorClip','grabbing cancels the anchor');
      child.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...pet});
    }
  }
  await panel('apps');
  await clickText(child, 'Star Hop');
  await hasText(child, '#room-panel [role=status]', 'Blocked by the demo rule.');
  await click(parent,cardA + ' [aria-controls="device-a-rules"]');
  await run(parent, `{ const limit = document.querySelector('${cardA} input[type=number]'); limit.value = 0;
    limit.dispatchEvent(new Event('input', {bubbles:true})); limit.form.requestSubmit(); } true`);
  await hasText(child, '#child-budget', '0 min left');
  await click(parent,cardA + ' [aria-controls="device-a-rules"]');
  await run(parent, `{ const limit = document.querySelector('${cardA} input[type=number]'); limit.value = 1;
    limit.dispatchEvent(new Event('input', {bubbles:true})); limit.form.requestSubmit(); } true`);
  await hasText(child, '#child-budget', '1 min left');
  await clickText(child, 'Reading Nook');
  await hasText(child, '#room-panel h3', 'Reading Nook');
  await clickText(child, 'Finish reading');
  await hasText(parent, cardA + ' output', '1 min used');
  await hasText(parent, cardB + ' output', '0 min used');
  await hasText(child, '#child-budget', '0 min left');
  const forbidden = await run(child, `fetch('/api/family/action', {
    method:'POST', headers:{Authorization:'Bearer ' + location.hash.slice(1), 'Content-Type':'application/json'},
    body:JSON.stringify({type:'rules', deviceId:'device-a', limit:42, blockedApps:[], blockedSites:[]})
  }).then(response => response.status)`);
  assert.equal(forbidden, 403);

  await panel('notepad');
  await run(child, `window.tutorRequests = 0;
    const request = window.fetch;
    window.fetch = (url, options) => {
      if (options?.body && JSON.parse(options.body).type.startsWith('tutor-')) window.tutorRequests++;
      return request(url, options);
    };
    const pad = document.querySelector('#selection');
    pad.value = 'My notes: 16 + 7 = 22';
    pad.setSelectionRange(10, pad.value.length); true`);
  await click(child, '#preview');
  assert.equal(await run(child, 'document.querySelector("#approved-text").textContent'), '16 + 7 = 22');
  await clickText(child, 'Cancel');
  assert.equal(await run(child, 'window.tutorRequests'), 0);
  await click(child, '#preview');
  await clickText(child, 'Share selection');
  await waitFor(child, '!document.querySelector("#attempt-form").hidden', 'first tutor hint');
  const first = await run(child, 'document.querySelector("#hint").textContent');
  assert.doesNotMatch(first, /\b23\b/);
  for (const attempt of ['24','just tell me the answer','23']) {
    await run(child, `document.querySelector('#attempt').value = ${JSON.stringify(attempt)};
      document.querySelector('#attempt-form').requestSubmit(); true`);
    await waitFor(child, '!document.querySelector("#attempt-form button").disabled', 'attempt feedback');
    const feedback = await run(child, 'document.querySelector("#hint").textContent');
    assert.doesNotMatch(feedback, /\b23\b/);
    assert.notEqual(feedback, first);
  }
  await hasText(child, '#hint', 'Correct');
  await panel('wardrobe');
  await click(child, '[name="workshop-outfit"][value="stargazer"]');
  assert.equal(await run(child, 'document.querySelector(".kr-wardrobe-model").dataset.outfit'), 'stargazer');
  assert.notEqual(await run(child, 'document.querySelector(".kr-room-model").dataset.outfit'), 'stargazer');
  await run(child,`{ const head = document.querySelector('[name="accessory-head"]');
    head.value = 'Crown'; head.dispatchEvent(new Event('change')); } true`);
  assert.match(await run(child,'document.querySelector(".kr-wardrobe-model").dataset.accessories'),/Crown/);
  assert.doesNotMatch(await run(overlay,'document.querySelector("#mascot").dataset.accessories'),/Crown/);
  await clickText(child, 'Wear outfit');
  assert.equal(await run(child, 'document.querySelector(".kr-room-model").dataset.outfit'), 'stargazer');
  await hasText(child,'.workshop-wardrobe [role=status]','Outfit saved.');
  await waitFor(overlay,'JSON.parse(document.querySelector("#mascot").dataset.accessories).head === "Crown"','desktop accessory after saving');

  await panel('diary');
  await clickText(child, 'New entry');
  await run(child, `const diary = document.querySelector('#room-panel textarea');
    diary.value = 'Private test entry'; diary.form.requestSubmit(); true`);
  await hasText(child, '#room-panel', 'Private test entry');

  await panel('garden');
  await clickText(child, 'More rocks');
  await clickText(child, 'Water the plant');
  await clickText(child, 'Water helped');
  await hasText(child, '#room-panel', 'Trophy earned');
  await panel('album');
  await clickText(child, 'Garden explorer');
  await hasText(child, '.trophy-reveal', 'Plants need water to stay healthy.');
  await waitFor(child, 'Boolean(document.querySelector(".trophy-model canvas"))', 'the 3D trophy');
  await hasText(parent, cardA + ' footer', 'Thirsty Garden');
  assert.doesNotMatch(await run(parent, 'document.body.innerText'), /Private test entry|16 \+ 7|stargazer/);

  const reload = new Promise(resolve => child.webContents.once('did-finish-load', resolve));
  child.webContents.reload();
  await reload;
  await waitFor(child, 'document.querySelector(".kr-room-model")?.dataset.modelReady === "true"', 'the GLB after reload');
  assert.equal(await run(child, 'document.querySelector(".kr-room-model").dataset.outfit'), 'stargazer');
  await click(child, '#room-toggle');
  await panel('diary');
  await hasText(child, '#room-panel', 'Private test entry');
  await verifyTucking();
  console.log('BUBBY Windows smoke passed: 60-second star chase, accessory sync, four edge rotations, hover and wave, and family flows.');
}

module.exports = {verifyFamilyWindows};
