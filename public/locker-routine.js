// BUBBY lives in the locker: a gentle daily routine between the locker's stations.
// Stations, prop positions and effect points come from blender/build_locker.py
// (public/assets/locker/manifest.json), so every walk and hop lands on the 3D scene.
//
//   wardrobe  look through the clothes on the coat tree
//   desk      do homework at the little desk
//   board     hop down and solve the sum on the blackboard
//   tablet    pick up the tablet and scroll for a while
//   garden    water the sprouts with the watering can
//   home      hop back up and rest on the fluffy shelf
//
// The routine steps aside whenever the child interacts: picking BUBBY up, sending it to a
// spot, opening a panel. It resumes after a quiet moment. Reduced motion keeps BUBBY home.

const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const isStill = () => reducedQuery.matches || document.body.dataset.reduceMotion === 'true';
const STOP = Symbol('stop');
const CYCLE = ['wardrobe', 'desk', 'board', 'tablet', 'garden', 'home'];
const RESUME_AFTER_TOUCH = 18_000;

export function mountLockerRoutine(stage, mascot, manifestUrl = '/assets/locker/manifest.json') {
  const pet = stage.querySelector('#pet');
  const puppet = pet.querySelector('.kr-puppet');
  const says = pet.querySelector('.bubby-says');
  const child = stage.closest('.child');
  let manifest, run, restart, at = 'home', alive = true;
  const effects = new Set();

  // ---------------------------------------------------------------- run control
  function newRun() {
    const pending = new Set();
    return {
      cancelled: false, pending,
      sleep(ms) {
        return new Promise((resolve, reject) => {
          const job = {reject, id: setTimeout(() => { pending.delete(job); resolve(); }, ms)};
          pending.add(job);
        });
      },
      frames(duration, onFrame) {
        return new Promise((resolve, reject) => {
          const job = {reject};
          const start = performance.now();
          const tick = now => {
            const t = Math.min(1, (now - start) / duration);
            onFrame(t);
            if (t >= 1) { pending.delete(job); resolve(); } else job.frame = requestAnimationFrame(tick);
          };
          job.frame = requestAnimationFrame(tick);
          pending.add(job);
        });
      },
      cancel() {
        this.cancelled = true;
        for (const job of pending) {
          clearTimeout(job.id);
          cancelAnimationFrame(job.frame);
          job.reject(STOP);
        }
        pending.clear();
      },
    };
  }
  const ready = () => alive && !document.hidden && !isStill() && !child?.dataset.panel && !pet.hasAttribute('data-held');

  // ------------------------------------------------------------------ helpers
  const pose = name => { if (name) puppet.dataset.anchorMotion = name; else delete puppet.dataset.anchorMotion; };
  const face = side => { if (side && side !== 'front') puppet.dataset.facing = side; else delete puppet.dataset.facing; };
  function say(text) {
    says.textContent = text;
    says.hidden = !text;
    if (text) { says.style.animation = 'none'; void says.offsetWidth; says.style.animation = ''; }
  }
  const part = name => stage.querySelector(`.locker-sprite[data-part="${name}"]`);
  const stageRect = () => stage.getBoundingClientRect();
  function offsetOf(name) {
    const rect = stageRect(), home = manifest.stations.home, s = manifest.stations[name];
    return {x: (s.x - home.x) / 100 * rect.width, y: (s.y - home.y) / 100 * rect.height};
  }
  function effect(className, leftPct, topPct, style = {}, text = '', life = 0) {
    const node = document.createElement('span');
    node.className = className;
    node.setAttribute('aria-hidden', 'true');
    node.style.left = leftPct + '%';
    node.style.top = topPct + '%';
    for (const [key, value] of Object.entries(style)) {
      if (key.startsWith('--')) node.style.setProperty(key, value); else node.style[key] = value;
    }
    node.textContent = text;
    (stage.querySelector('.locker-life') ?? stage).append(node);
    effects.add(node);
    if (life) setTimeout(() => { node.remove(); effects.delete(node); }, life);
    return node;
  }
  // --------------------------------------------------------------- movement
  async function walk(r, name) {
    const from = mascot.offset(), to = offsetOf(name), rect = stageRect();
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    if (distance < 2) return;
    face(to.x < from.x ? 'left' : 'right');
    pose('walk');
    await r.frames(Math.max(500, distance / (rect.width * .085) * 1000), t => {
      mascot.position(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
    });
  }
  async function hop(r, name) {
    const from = mascot.offset(), to = offsetOf(name), rect = stageRect();
    face(Math.abs(to.x - from.x) < 4 ? undefined : to.x < from.x ? 'left' : 'right');
    pose('hop');
    await r.sleep(180);                                   // crouch
    const peak = Math.min(from.y, to.y) - rect.height * .08;
    await r.frames(820, t => {
      const e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * peak + t * t * to.y;
      mascot.position(from.x + (to.x - from.x) * e, y);
    });
    await r.sleep(260);                                   // land
  }
  async function go(r, name) {
    const current = manifest.stations[at], next = manifest.stations[name];
    if (!current || current.level !== next.level) await hop(r, name); else await walk(r, name);
    at = name;
    pose();
    face(next.facing);
  }

  // ------------------------------------------------------------------- props
  // Props are moved with one CSS transform about their Blender pivot. Positions on a held prop
  // are computed from that transform (not measured), so effects line up even mid-transition.
  const held = new Map();
  const spriteOf = name => manifest.sprites.find(sprite => sprite.name === name);
  function placeOn(name, fx, fy, move = held.get(name) ?? {dx: 0, dy: 0, scale: 1, rotate: 0}) {
    const sp = spriteOf(name), r = stageRect();
    const X = v => v / 100 * r.width, Y = v => v / 100 * r.height;
    const ox = X(sp.left + sp.width * sp.pivot[0] / 100), oy = Y(sp.top + sp.height * sp.pivot[1] / 100);
    const px = (X(sp.left + sp.width * fx) - ox) * move.scale, py = (Y(sp.top + sp.height * fy) - oy) * move.scale;
    const a = move.rotate * Math.PI / 180;
    const x = ox + px * Math.cos(a) - py * Math.sin(a) + move.dx;
    const y = oy + px * Math.sin(a) + py * Math.cos(a) + move.dy;
    return {x: x / r.width * 100, y: y / r.height * 100, px: x, py: y};   // % of stage, and px
  }
  function hold(name, {scale = 1, rotate = 0, hand = .62} = {}) {
    const prop = part(name);
    if (!prop || !spriteOf(name)) return Promise.resolve();
    const r = stageRect(), b = pet.getBoundingClientRect();
    const centre = placeOn(name, .5, .5, {dx: 0, dy: 0, scale, rotate});
    const move = {scale, rotate,
      dx: b.left - r.left + b.width * .5 - centre.px, dy: b.top - r.top + b.height * hand - centre.py};
    held.set(name, move);
    prop.classList.add('prop-moving', 'held');
    prop.style.transform = `translate(${move.dx}px, ${move.dy}px) scale(${scale}) rotate(${rotate}deg)`;
    return new Promise(resolve => setTimeout(() => resolve(prop), 600));
  }
  function putBack(name) {
    const prop = part(name);
    if (!prop) return;
    held.delete(name);
    prop.style.transform = '';
    setTimeout(() => prop.classList.remove('held'), 560);
  }
  function clearEffects() {
    for (const node of effects) node.remove();
    effects.clear();
    for (const name of ['hoodie', 'scarf']) part(name)?.classList.remove('rustle');
    part('sprouts')?.classList.remove('watered');
    putBack('tablet');
    putBack('can');
  }

  // -------------------------------------------------------------- activities
  const activities = {
    async wardrobe(r) {
      pose('look');
      say('Hmm… what should I wear today?');
      for (const name of ['hoodie', 'scarf']) part(name)?.classList.add('rustle');
      await r.sleep(3600);
      pose('tilt');
      say('The mint hoodie is so cosy!');
      await r.sleep(2600);
      for (const name of ['hoodie', 'scarf']) part(name)?.classList.remove('rustle');
    },
    async desk(r) {
      pose('think');
      say('Homework time! ✏️');
      const diary = manifest.points.diary;
      for (let i = 0; i < 8; i++) {
        effect('locker-spark', diary.x + (Math.random() - .5) * 3, diary.y, {'--dx': (Math.random() - .5) * 24 + 'px'}, '✦', 1300);
        await r.sleep(650);
      }
      pose('cheer');
      say('All done! ⭐');
      await r.sleep(2400);
    },
    async board(r) {
      pose('think');
      say('9 − 6 = …');
      await r.sleep(3200);
      const spot = manifest.points.boardAnswer;
      const answer = effect('chalk-answer', spot.x, spot.y, {fontSize: stageRect().width * .026 + 'px'}, '3');
      await r.sleep(700);
      pose('cheer');
      say('It’s 3! I got it!');
      await r.sleep(2600);
      answer.classList.add('fade');
    },
    async tablet(r) {
      pose('hold');
      const tablet = await hold('tablet', {scale: .62, hand: .74});
      say('Scrolling my apps 📱');
      if (tablet) {
        const screen = manifest.tabletScreen;
        const tl = placeOn('tablet', screen.left / 100, screen.top / 100);
        const br = placeOn('tablet', (screen.left + screen.width) / 100, (screen.top + screen.height) / 100);
        effect('tablet-scroll', tl.x, tl.y, {width: (br.x - tl.x) + '%', height: (br.y - tl.y) + '%'});
      }
      await r.sleep(5200);
      for (const node of [...effects]) if (node.classList.contains('tablet-scroll')) { node.remove(); effects.delete(node); }
      putBack('tablet');
      pose('wave');
      say('That was fun!');
      await r.sleep(1800);
    },
    async garden(r) {
      pose('water');
      const can = await hold('can', {scale: 1.1, rotate: -28, hand: .62});
      say('Drink up, little sprouts! 💧');
      part('sprouts')?.classList.add('watered');
      const soil = manifest.points.soil;
      for (let i = 0; i < 26 && can; i++) {
        const spout = placeOn('can', manifest.canSpout.left / 100, manifest.canSpout.top / 100);
        const s = stageRect();
        effect('water-drop', spout.x, spout.y, {
          '--dx': ((soil.x - spout.x) / 100 * s.width + (Math.random() - .5) * 26) + 'px',
          '--dy': ((soil.y - spout.y) / 100 * s.height) + 'px',
        }, '', 800);
        await r.sleep(170);
      }
      putBack('can');
      pose('cheer');
      say('Look how they grow! 🌱');
      await r.sleep(2600);
      part('sprouts')?.classList.remove('watered');
    },
    async home(r) {
      face();
      pose();
      say('Ahh… my cosy shelf.');
      await r.sleep(2400);
      say('');
      await r.sleep(6000);
    },
  };

  // --------------------------------------------------------------- the routine
  async function live(r) {
    // coming back after a pause: hop home from wherever BUBBY was left
    if (at !== 'home' || mascot.offset().x || mascot.offset().y) {
      at = 'unknown';
      await go(r, 'home');
    }
    await r.sleep(4000);
    for (;;) {
      for (const name of CYCLE) {
        while (!ready()) await r.sleep(1000);
        say('');
        await go(r, name);
        await activities[name](r);
        clearEffects();
        say('');
        await r.sleep(900);
      }
    }
  }
  function start() {
    clearTimeout(restart);
    if (!alive || !manifest) return;
    if (!ready()) { restart = setTimeout(start, 2000); return; }
    run?.cancel();
    run = newRun();
    live(run).catch(error => { if (error !== STOP) console.warn('BUBBY routine stopped:', error); });
  }
  function pause(resumeAfter = RESUME_AFTER_TOUCH) {
    run?.cancel();
    run = undefined;
    clearEffects();
    say('');
    pose();
    face();
    clearTimeout(restart);
    restart = setTimeout(start, resumeAfter);
  }

  // the child always wins: touching BUBBY or sending it somewhere pauses the routine
  const onTouch = () => { if (run) pause(); else { clearTimeout(restart); restart = setTimeout(start, RESUME_AFTER_TOUCH); } };
  pet.addEventListener('pointerdown', onTouch, true);
  const anchors = [...stage.querySelectorAll('.room-anchor')];
  for (const anchor of anchors) anchor.addEventListener('click', onTouch, true);
  const resized = new ResizeObserver(() => { if (run) { at = 'home'; pause(1500); } });
  resized.observe(stage);
  const onStill = () => { if (isStill()) { pause(3000); mascot.position(0, 0); at = 'home'; } };
  reducedQuery.addEventListener('change', onStill);

  fetch(manifestUrl)
    .then(response => response.ok ? response.json() : Promise.reject(new Error(response.statusText)))
    .then(data => {
      if (!alive || !data.stations) return;
      manifest = data;
      restart = setTimeout(start, 2500);
    })
    .catch(() => { /* without the manifest BUBBY simply stays on its shelf */ });

  return () => {
    alive = false;
    run?.cancel();
    clearTimeout(restart);
    clearEffects();
    say('');
    pose();
    face();
    pet.removeEventListener('pointerdown', onTouch, true);
    for (const anchor of anchors) anchor.removeEventListener('click', onTouch, true);
    resized.disconnect();
    reducedQuery.removeEventListener('change', onStill);
  };
}
