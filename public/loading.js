import {meadow, trailHeight} from './meadow.js';

const walkDuration = 2500;
const skipStartsAt = .68;
const waveStartsAt = .9;
const waveFrame = 8;
const idleFrame = 9;

function motionFrame(progress, elapsed) {
  if (progress >= waveStartsAt) return waveFrame;
  if (progress < skipStartsAt) return Math.floor(elapsed / 128) % 4;
  return 4 + Math.floor(4 * (progress - skipStartsAt) / (waveStartsAt - skipStartsAt));
}

export function startLoadingScreen(reducedMotion) {
  const screen = document.getElementById('studio-loader');
  const walker = screen.querySelector('.loading-walker');
  const sprite = walker.querySelector('.loading-sprite');
  const atlas = sprite.querySelector('img');
  const fallback = walker.querySelector('.loading-fallback');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reducedMotion || motion.matches;
  const disconnect = meadow(screen.querySelector('canvas'), {trail: true});
  let frame;
  let started;
  let pathFinished;

  function pose(progress, index, lift = 0) {
    walker.style.left = `${progress * 100}%`;
    walker.style.top = `${trailHeight(progress) / 3.4}%`;
    sprite.style.setProperty('--frame', index);
    walker.style.setProperty('--step-lift', `${lift}px`);
  }

  function step(now) {
    if (still()) {
      pose(.5, idleFrame);
      pathFinished?.();
      return;
    }
    started ??= now;
    const elapsed = now - started;
    const progress = Math.min(elapsed / walkDuration, 1);
    const distance = Math.min(progress / waveStartsAt, 1);
    const walking = progress < skipStartsAt;
    const lift = walking ? 3 * Math.abs(Math.sin(elapsed / 128 * Math.PI / 2)) : 0;
    pose(.085 + .83 * distance, motionFrame(progress, elapsed), lift);
    if (progress < 1) frame = requestAnimationFrame(step);
    else pathFinished?.();
  }

  atlas.decode().then(() => {
    sprite.hidden = false;
    fallback.hidden = true;
  }).catch(() => {});
  pose(still() ? .5 : .085, still() ? idleFrame : 0);
  screen.hidden = false;
  let cutoff;
  const crossing = still() ? Promise.resolve() : new Promise(resolve => {
    pathFinished = resolve;
    cutoff = setTimeout(resolve, walkDuration + 250);
    frame = requestAnimationFrame(step);
  });

  return async function finish({completeWalk = true, transition} = {}) {
    if (screen.hidden) return;
    if (completeWalk && !still() && document.visibilityState === 'visible') await crossing;
    clearTimeout(cutoff);
    cancelAnimationFrame(frame);
    disconnect();
    const hide = () => { screen.hidden = true; };
    if (transition && !still() && document.visibilityState === 'visible') {
      try { await transition(hide); }
      finally { hide(); }
    } else hide();
  };
}
