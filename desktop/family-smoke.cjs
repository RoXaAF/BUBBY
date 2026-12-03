const assert = require('node:assert/strict');
const {setTimeout: delay} = require('node:timers/promises');

async function waitFor(window, expression, label) {
  for (let attempt = 0; attempt < 70; attempt++) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await delay(150);
  }
  throw new Error('Timed out waiting for ' + label);
}

async function verifyFamilyWindows(parent, overlay, getChild) {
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
  const start = overlay.getBounds();
  await waitFor(overlay, 'document.querySelector("#mascot").dataset.clip === "Walk"', 'walking animation');
  await delay(200);
  assert.notDeepEqual(overlay.getBounds(), start, 'the actual Windows overlay must move');
  await waitFor(overlay, 'document.querySelector("#mascot").dataset.clip === "Wave"', 'automatic wave');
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
  await delay(120);
  assert.notDeepEqual(overlay.getBounds(),beforeDrag,'drag must move the native overlay');
  await run(overlay, `document.querySelector('#mascot').dispatchEvent(new PointerEvent('pointerup',{
    pointerId:window.testGrip,pointerType:'mouse',button:0,clientX:105,clientY:100
  })); true`);
  await waitFor(overlay, 'document.querySelector("#mascot").dataset.motion === "land"', 'drop');
  assert.equal(getChild(), undefined, 'dragging must not open My Room');
  await click(overlay, '#mascot');
  for (let attempt = 0; attempt < 20 && !getChild(); attempt++) await delay(50);
  const child = getChild();
  assert.ok(child, 'clicking the desktop companion opens My Room');
  await waitFor(child, 'document.querySelector(".kr-room-model")?.dataset.modelReady === "true"', 'the real Three.js GLB');
  await waitFor(child,'!document.querySelector("#room").hidden','My Room visible');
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
  await clickText(child, 'Wear outfit');
  assert.equal(await run(child, 'document.querySelector(".kr-room-model").dataset.outfit'), 'stargazer');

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
  console.log('BUBBY Windows smoke passed: desktop walking, wave, grab, drag, drop, tickle, My Room, live policy, hints, wardrobe, diary and garden.');
}

module.exports = {verifyFamilyWindows};
