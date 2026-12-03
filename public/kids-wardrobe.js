const STORAGE_KEY = 'bubby.room.look.v1';
export const BUBBY_LOOKS = Object.freeze([
  Object.freeze({ id:'mint', name:'Classic mint', color:'#8bc9aa', filter:'none' }),
  Object.freeze({ id:'sky', name:'Cloud blue', color:'#8fc5e4', filter:'hue-rotate(55deg)' }),
  Object.freeze({ id:'lavender', name:'Moon lavender', color:'#baa9df', filter:'hue-rotate(113deg) saturate(.82)' }),
  Object.freeze({ id:'berry', name:'Berry pink', color:'#e29dbd', filter:'hue-rotate(174deg) saturate(.83)' }),
  Object.freeze({ id:'peach', name:'Peach glow', color:'#efb992', filter:'hue-rotate(232deg) saturate(.85)' })
]);
let activeLook;

export function resolveWardrobeLook(id) {
  return BUBBY_LOOKS.find(look => look.id === id) || BUBBY_LOOKS[0];
}

function savedLook() {
  if (activeLook) return activeLook;
  try { return resolveWardrobeLook(localStorage.getItem(STORAGE_KEY)); }
  catch { return BUBBY_LOOKS[0]; }
}

export function applyWardrobe({ reload = false } = {}) {
  if (reload) activeLook = undefined;
  const look = savedLook();
  document.body.dataset.bubbyLook = look.id;
  document.body.style.setProperty('--bubby-look-filter', look.filter);
  return look;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function renderWardrobe(container, onApply) {
  const intro = el('p', 'kr-note', 'Pick a color for BUBBY. Try any look and switch back whenever you like.');
  const preview = el('figure', 'kr-card kr-look-preview');
  const portrait = el('img', 'kr-look-portrait');
  portrait.src = '/assets/bubby-pose-idle.webp';
  portrait.width = 124;
  portrait.height = 151;
  portrait.alt = 'BUBBY wearing your chosen color';
  const caption = el('figcaption', 'kr-look-caption');
  preview.append(portrait, caption);
  const choices = el('fieldset', 'kr-look-options');
  choices.append(el('legend', '', 'BUBBY’s colors'));
  const swatches = el('div', 'kr-look-swatches');
  const status = el('p', 'kr-note');
  status.setAttribute('role', 'status');
  const reset = el('button', 'chip kr-reset-look', 'Restore classic mint');
  reset.type = 'button';
  const actions = el('div', 'kr-actions');
  actions.append(reset);
  const controls = new Map();

  function refresh(look) {
    portrait.style.filter = look.filter;
    caption.textContent = look.name;
    for (const [id, control] of controls) control.checked = id === look.id;
    reset.disabled = look.id === BUBBY_LOOKS[0].id;
  }

  function choose(id) {
    activeLook = resolveWardrobeLook(id);
    let persisted = true;
    try { localStorage.setItem(STORAGE_KEY, activeLook.id); }
    catch { persisted = false; }
    const look = applyWardrobe();
    refresh(look);
    status.textContent = persisted
      ? 'BUBBY is now wearing ' + look.name + '.'
      : 'BUBBY is wearing ' + look.name + ' for now. This browser could not save the choice.';
    onApply?.(look);
  }

  for (const look of BUBBY_LOOKS) {
    const label = el('label', 'kr-look-swatch');
    const control = el('input');
    control.type = 'radio';
    control.name = 'bubby-room-look';
    control.value = look.id;
    control.addEventListener('change', () => { if (control.checked) choose(look.id); });
    const color = el('span', 'kr-look-dot');
    color.style.setProperty('--kr-swatch', look.color);
    color.setAttribute('aria-hidden', 'true');
    const name = el('span', 'kr-look-name', look.name);
    label.append(control, color, name);
    controls.set(look.id, control);
    swatches.append(label);
  }

  reset.addEventListener('click', () => {
    choose(BUBBY_LOOKS[0].id);
    controls.get(BUBBY_LOOKS[0].id).focus();
  });
  choices.append(swatches);
  container.replaceChildren(intro, preview, choices, actions, status);
  refresh(savedLook());
}
