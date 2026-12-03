const lines = {
  hello: 'Hi! Pick a spot in the room and let’s explore.',
  tap: 'Boop! Hi, friend!',
  pickup: 'Whee! You picked me up!',
  drag: 'We’re on the move!',
  land: 'Ta-da! I landed!',
  wardrobe: 'A new look! Let me try it on.',
  thinking: 'Let me think about that.',
};

export function roomDragPosition(start, delta, bounds) {
  return Math.max(start + bounds.min, Math.min(start + bounds.max, start + delta));
}

export function mountRoomMascot(scene) {
  const button = scene.querySelector('.kr-mascot-button');
  const puppet = scene.querySelector('.kr-puppet');
  const bubble = scene.querySelector('.kr-mascot-bubble');
  let grab, tx = 0, ty = 0, timer, suppressClick = false;
  function react(motion) {
    clearTimeout(timer);
    delete puppet.dataset.motion;
    // Restart a reaction even when the child taps the same action twice.
    void puppet.offsetWidth;
    puppet.dataset.motion = motion;
    bubble.textContent = lines[motion];
    bubble.hidden = false;
    timer = setTimeout(() => { delete puppet.dataset.motion; bubble.hidden = true; }, 2500);
  }
  function position(x, y) {
    tx = x; ty = y;
    button.style.setProperty('--kr-x', x + 'px');
    button.style.setProperty('--kr-y', y + 'px');
  }
  function reset() {
    clearTimeout(timer);
    if (grab) end(grab.id, false);
    suppressClick = false;
    position(0, 0);
    delete puppet.dataset.motion;
    bubble.hidden = true;
  }
  function lift() {
    if (!grab || grab.lifted) return;
    clearTimeout(grab.hold);
    grab.lifted = true;
    button.dataset.held = '';
    react('pickup');
  }
  function end(id, cancelled) {
    if (grab?.id !== id) return;
    const finished = grab;
    grab = undefined;
    clearTimeout(finished.hold);
    delete button.dataset.held;
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    if (finished.lifted) {
      if (cancelled) position(finished.tx, finished.ty);
      else {
        suppressClick = true;
        react('land');
      }
    }
  }

  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || grab) return;
    const pet = button.getBoundingClientRect();
    const room = scene.getBoundingClientRect();
    grab = {
      id: event.pointerId, x: event.clientX, y: event.clientY, tx, ty,
      left: room.left - pet.left + 4, right: room.right - pet.right - 4,
      top: room.top - pet.top + 4, bottom: room.bottom - pet.bottom - 4,
      lifted: false, hold: setTimeout(lift, 280),
    };
    suppressClick = false;
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    if (grab?.id !== event.pointerId) return;
    const x = event.clientX - grab.x;
    const y = event.clientY - grab.y;
    if (!grab.lifted && Math.hypot(x, y) < 9) return;
    lift();
    position(
      roomDragPosition(grab.tx, x, {min: grab.left, max: grab.right}),
      roomDragPosition(grab.ty, y, {min: grab.top, max: grab.bottom})
    );
    if (puppet.dataset.motion !== 'drag' && Math.hypot(x, y) >= 9) react('drag');
  });
  button.addEventListener('pointerup', event => end(event.pointerId, false));
  for (const type of ['pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, event => end(event.pointerId, true));
  }
  button.addEventListener('click', event => {
    if (suppressClick && event.detail > 0) { suppressClick = false; event.preventDefault(); return; }
    react('tap');
  });
  new ResizeObserver(() => { if (tx || ty || grab) reset(); }).observe(scene);
  return {react, reset, position, offset:() => ({x:tx,y:ty})};
}
