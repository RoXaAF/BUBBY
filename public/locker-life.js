// Brings BUBBY's locker to life on top of the Blender plate.
// Every layer comes from blender/build_locker.py (public/assets/locker/manifest.json):
//   - a softer-lit plate and a warm wash fade slowly in and out (kids-friendly "breathing" light)
//   - each fairy bulb shimmers gently on its own, the lamp, tablet and garden glow softly
//   - cut-out parts (hoodie, scarf, sprouts, medals, bunting, star trophy) sway
//   - dust drifts through the warm light inside the locker
// Reduced motion (system or app setting) leaves only the still plate.

const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const isStill = () => reducedQuery.matches || document.body.dataset.reduceMotion === 'true';
const between = (low, high) => low + Math.random() * (high - low);

function el(tag, className, style = {}) {
  const node = document.createElement(tag);
  node.className = className;
  for (const [key, value] of Object.entries(style)) {
    if (key.startsWith('--')) node.style.setProperty(key, value);
    else node.style[key] = value;
  }
  return node;
}

export function mountLockerLife(stage, manifestUrl = '/assets/locker/manifest.json') {
  const life = el('div', 'locker-life');
  life.setAttribute('aria-hidden', 'true');
  stage.prepend(life);
  const timers = new Set();
  let mounted = true;

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); if (mounted) fn(); }, ms);
    timers.add(id);
  };
  function build(manifest) {
    // the softer-lit plate fades in and out underneath: the locker slowly "breathes" warm light
    const plate = el('img', 'locker-plate dim-interior');
    plate.alt = '';
    plate.decoding = 'async';
    plate.src = manifest.plates.interiorDim;
    life.append(plate);
    const room = manifest.interior;
    life.append(el('span', 'locker-warm', {
      left: (room.left - room.width * .08) + '%', top: (room.top - room.height * .1) + '%',
      width: room.width * 1.16 + '%', height: room.height * 2.3 + '%',
    }));
    for (const glow of manifest.glows) {
      life.append(el('span', 'locker-glow glow-' + glow.name, {
        left: glow.x + '%', top: glow.y + '%', width: glow.size + '%',
        '--c': glow.color, '--d': between(6, 9).toFixed(2) + 's', '--delay': (-between(0, 6)).toFixed(2) + 's',
      }));
    }
    for (const sprite of manifest.sprites) {
      const part = el('img', `locker-sprite motion-${sprite.motion} zone-${sprite.zone}`, {
        left: sprite.left + '%', top: sprite.top + '%', width: sprite.width + '%', height: sprite.height + '%',
        transformOrigin: `${sprite.pivot[0]}% ${sprite.pivot[1]}%`,
        '--d': between(sprite.motion === 'swing' ? 2.4 : 3.6, sprite.motion === 'swing' ? 3.6 : 6).toFixed(2) + 's',
        '--delay': (-between(0, 6)).toFixed(2) + 's',
      });
      part.alt = '';
      part.dataset.part = sprite.name;
      part.decoding = 'async';
      part.src = sprite.src;
      life.append(part);
    }
    for (const bulb of manifest.bulbs) {
      life.append(el('span', 'locker-bulb', {
        left: bulb.x + '%', top: bulb.y + '%', width: bulb.size + '%', '--c': bulb.color,
        '--d': between(4, 8).toFixed(2) + 's', '--delay': (-between(0, 8)).toFixed(2) + 's',
      }));
    }
    for (let i = 0; i < 22; i++) {
      life.append(el('span', 'locker-dust', {
        left: (room.left + Math.random() * room.width) + '%',
        top: (room.top + room.height * between(.35, 1)) + '%',
        '--dx': between(-18, 18).toFixed(1) + 'px', '--rise': between(40, 110).toFixed(0) + 'px',
        '--d': between(7, 14).toFixed(2) + 's', '--delay': (-between(0, 14)).toFixed(2) + 's',
      }));
    }
  }

  fetch(manifestUrl)
    .then(response => response.ok ? response.json() : Promise.reject(new Error(response.statusText)))
    .then(manifest => { if (mounted) build(manifest); })
    .catch(() => { /* the still plate is already a complete scene */ });

  return () => {
    mounted = false;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    life.remove();
  };
}
