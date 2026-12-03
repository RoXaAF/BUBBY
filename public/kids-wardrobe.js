const STORAGE_KEY = 'bubby.room.look.v1';
export const BUBBY_LOOKS = Object.freeze([
  Object.freeze({ id:'mint', name:'Classic mint', color:'#8bc9aa', filter:'none' }),
  Object.freeze({ id:'sky', name:'Cloud blue', color:'#8fc5e4', filter:'hue-rotate(55deg)' }),
  Object.freeze({ id:'lavender', name:'Moon lavender', color:'#baa9df', filter:'hue-rotate(113deg) saturate(.82)' }),
  Object.freeze({ id:'berry', name:'Berry pink', color:'#e29dbd', filter:'hue-rotate(174deg) saturate(.83)' }),
  Object.freeze({ id:'peach', name:'Peach glow', color:'#efb992', filter:'hue-rotate(232deg) saturate(.85)' })
]);
const OUTFIT_KEY = 'bubby.room.outfit.v1';
export const BUBBY_OUTFITS = Object.freeze([
  Object.freeze({id:'classic', name:'No costume', symbol:'○'}),
  Object.freeze({id:'stargazer', name:'Stargazer', symbol:'✦'}),
  Object.freeze({id:'explorer', name:'Trail scout', symbol:'⌂'}),
]);
let activeLook, activeOutfit;
export const resolveWardrobeOutfit = id => BUBBY_OUTFITS.find(outfit => outfit.id === id) || BUBBY_OUTFITS[0];
function savedOutfit() {
  if (activeOutfit) return activeOutfit;
  try { return resolveWardrobeOutfit(localStorage.getItem(OUTFIT_KEY)); }
  catch { return BUBBY_OUTFITS[0]; }
}
function setPreview(host, look, outfit) {
  host.dataset.look = look.id;
  host.dataset.outfit = outfit.id;
}

export function resolveWardrobeLook(id) {
  return BUBBY_LOOKS.find(look => look.id === id) || BUBBY_LOOKS[0];
}

function savedLook() {
  if (activeLook) return activeLook;
  try { return resolveWardrobeLook(localStorage.getItem(STORAGE_KEY)); }
  catch { return BUBBY_LOOKS[0]; }
}

export function applyWardrobe({ reload = false } = {}) {
  if (reload) { activeLook = undefined; activeOutfit = undefined; }
  const look = savedLook();
  document.body.dataset.bubbyLook = look.id;
  document.body.style.setProperty('--bubby-look-filter', look.filter);
  const outfit = savedOutfit();
  const roomModel = document.querySelector?.('.kr-room-model');
  if (roomModel) setPreview(roomModel, look, outfit);
  document.body.dataset.bubbyOutfit = outfit.id;
  return look;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function renderWardrobe(container, onApply, onOutfit, mountPreview) {
  const intro = el('p', 'kr-note', 'Try on a costume, then tap Wear outfit to bring it back to the room.');
  const preview = el('figure', 'kr-card kr-look-preview');
  const caption = el('figcaption', 'kr-look-caption');
  const stand = el('div', 'kr-dressing-stand');
  const model = el('div', 'kr-model kr-wardrobe-model');
  stand.append(model);
  preview.append(stand, caption);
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
    setPreview(model, look, draft);
    caption.textContent = look.name + ' · ' + draft.name;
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

  let draft = savedOutfit();
  const rack = el('div', 'kr-outfit-rack');
  const outfitOptions = el('fieldset', 'kr-look-options');
  outfitOptions.append(el('legend', '', 'Costume shelf'), rack);
  const wear = el('button', 'primary', 'Wear outfit');
  wear.type = 'button';
  actions.append(wear);
  const buttons = new Map();
  function previewOutfit(animate) {
    refresh(savedLook());
    wear.disabled = draft.id === savedOutfit().id;
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === draft.id));
    if (animate) {
      delete stand.dataset.tried;
      void stand.offsetWidth;
      stand.dataset.tried = '';
    }
  }
  for (const outfit of BUBBY_OUTFITS) {
    const button = el('button', 'kr-outfit-choice');
    button.type = 'button';
    const icon = el('span', 'kr-outfit-icon', outfit.symbol);
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, el('span', '', outfit.name));
    button.addEventListener('click', () => { draft = outfit; previewOutfit(true); });
    buttons.set(outfit.id, button);
    rack.append(button);
  }
  wear.addEventListener('click', () => {
    activeOutfit = draft;
    let persisted = true;
    try { localStorage.setItem(OUTFIT_KEY, draft.id); }
    catch { persisted = false; }
    applyWardrobe();
    previewOutfit(true);
    status.textContent = draft.name + ' is on BUBBY.' + (persisted ? '' : ' This browser could not save it.');
    onOutfit?.();
  });
  const scene = el('div', 'kr-closet-scene');
  const options = el('div', 'kr-closet-options');
  options.append(outfitOptions, choices, actions, status);
  scene.append(preview, options);
  container.replaceChildren(intro, scene);
  previewOutfit(false);
  return mountPreview?.(model);
}

// The family demo keeps both selections in preview until the child chooses to wear them.
export function currentWardrobe() {
  return {look:savedLook(),outfit:savedOutfit()};
}

export function wearWorkshopLook(look, outfit) {
  activeLook = resolveWardrobeLook(look.id);
  activeOutfit = resolveWardrobeOutfit(outfit.id);
  applyWardrobe();
  try {
    localStorage.setItem(STORAGE_KEY,activeLook.id);
    localStorage.setItem(OUTFIT_KEY,activeOutfit.id);
    return true;
  } catch { return false; }
}
