import {mountStar} from './bubby-accessories-3d.js';

export function mountRoomAnchors(scene, mascot, {wander = true} = {}) {
  const pet = scene.querySelector('#pet');
  const puppet = pet.querySelector('.kr-puppet');
  const controls = [...scene.querySelectorAll('[data-anchor-pose]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const star = scene.querySelector('.icon-anchor');
  const unmountStar = mountStar(star.querySelector('.room-star'));
  let current, frame, timer;

  function pose(name) {
    if (name) puppet.dataset.anchorMotion = name;
    else delete puppet.dataset.anchorMotion;
  }
  function stop(land = true) {
    cancelAnimationFrame(frame);
    if (current) {
      const safe = land ? current.landing : {x:0,y:0};
      mascot.position(safe.x,safe.y);
    }
    current = undefined;
    pose();
  }
  function wanderLater() {
    clearTimeout(timer);
    if (!wander) return;
    timer = setTimeout(() => {
      if (!current && !pet.hasAttribute('data-held') && !document.hidden && !reduced.matches && document.body.dataset.reduceMotion !== 'true') {
        const journey = plan(star);
        if (journey) begin(journey);
      }
      wanderLater();
    },60_000);
  }
  function plan(anchor) {
    const sceneRect = scene.getBoundingClientRect(), box = pet.getBoundingClientRect();
    const bounds = anchor.getBoundingClientRect(), offset = mascot.offset();
    if (!anchor.isConnected || !bounds.width || !bounds.height || !box.width) return;
    const origin = {x:box.left-offset.x,y:box.top-offset.y};
    const inside = (x,y) => ({
      x:Math.max(sceneRect.left + 3,Math.min(x,sceneRect.right-box.width-3))-origin.x,
      y:Math.max(sceneRect.top + 3,Math.min(y,sceneRect.bottom-box.height-3))-origin.y
    });
    const x = bounds.left + bounds.width / 2 - box.width / 2;
    const action = anchor.dataset.anchorPose;
    const [landingX,landingY] = anchor.dataset.anchorLanding.split(' ').map(Number);
    const landing = inside(bounds.left + bounds.width*landingX - box.width/2,
      sceneRect.top + sceneRect.height*landingY - box.height);
    const perchY = bounds.top - box.height + (action === 'lie' ? box.height * .44 : box.height * .12);
    if (bounds.bottom > sceneRect.bottom + 2 || bounds.top < sceneRect.top || perchY < sceneRect.top - 12) return;
    return {anchor,bounds,action,landing,perch:inside(x,perchY),from:offset};
  }
  function begin(journey) {
    current = journey;
    const still = reduced.matches || document.body.dataset.reduceMotion === 'true';
    const walk = still ? 0 : 540, climb = still ? 0 : journey.action === 'climb' ? 660 : 420;
    const step = (now) => {
      if (current !== journey) return;
      const {anchor,bounds,action,landing,perch,from} = journey;
      const latest = anchor.getBoundingClientRect();
      if (!anchor.isConnected || !latest.width || ['x','y','width','height'].some(key => Math.abs(latest[key]-bounds[key]) > 2)) {
        stop();
        return;
      }
      journey.start ??= now;
      const elapsed = now - journey.start;
      const travel = (a,b,portion) => mascot.position(a.x+(b.x-a.x)*portion,a.y+(b.y-a.y)*portion);
      if (elapsed < walk) {
        pose('walk');
        travel(from,landing,elapsed/walk);
      } else if (elapsed < walk + climb) {
        pose(action === 'climb' ? 'climb' : 'hop');
        travel(landing,perch,(elapsed-walk)/climb);
      } else if (elapsed < walk + climb + 2300) {
        mascot.position(perch.x,perch.y);
        pose(action === 'climb' ? 'sit' : action);
      } else {
        stop();
        return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  function select(event) {
    stop();
    const journey = plan(event.currentTarget);
    if (journey) begin(journey);
    wanderLater();
  }
  for (const control of controls) control.addEventListener('click',select);
  const interrupt = () => { stop(); wanderLater(); };
  const resized = new ResizeObserver(() => { if (current) stop(false); });
  resized.observe(scene);
  const interactions = ['pointerdown','pointerenter','keydown'];
  for (const type of interactions) pet.addEventListener(type,interrupt,true);
  const visibility = () => { stop(); wanderLater(); };
  document.addEventListener('visibilitychange',visibility);
  reduced.addEventListener('change',visibility);
  wanderLater();
  return () => {
    clearTimeout(timer);
    stop();
    resized.disconnect();
    for (const control of controls) control.removeEventListener('click',select);
    for (const type of interactions) pet.removeEventListener(type,interrupt,true);
    document.removeEventListener('visibilitychange',visibility);
    reduced.removeEventListener('change',visibility);
    unmountStar();
  };
}
