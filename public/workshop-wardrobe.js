import {accessorySlots,currentAccessories,wearAccessories} from './bubby-accessory-settings.js';
import {BUBBY_LOOKS, BUBBY_OUTFITS, currentWardrobe, wearWorkshopLook} from './kids-wardrobe.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function renderWorkshopWardrobe(container, mountPreview, onWear) {
  const saved = currentWardrobe();
  let {look, outfit} = saved;
  const accessories = currentAccessories();
  const frame = el('div','workshop-wardrobe');
  const scene = el('div','kr-closet-scene');
  const stage = el('figure','kr-look-preview');
  const stand = el('div','kr-dressing-stand');
  const model = el('div','kr-model kr-wardrobe-model');
  model.dataset.workshop = 'stage';
  stand.append(model);
  const caption = el('figcaption','kr-look-caption');
  stage.append(stand,caption);
  const options = el('div','kr-closet-options');
  const actions = el('div','kr-actions');
  const wear = el('button','primary','Wear outfit');
  wear.type = 'button';
  const status = el('p','kr-note');
  status.setAttribute('role','status');
  actions.append(wear,status);
  const outfitName = item => item.id === 'classic' ? 'No outfit' : item.name;

  function refresh() {
    model.dataset.look = look.id;
    model.dataset.outfit = outfit.id;
    model.dataset.accessories = JSON.stringify(accessories);
    caption.textContent = look.name + ' · ' + outfitName(outfit);
  }
  function changed() {
    status.textContent = 'Preview only.';
    refresh();
    delete stand.dataset.tried;
    void stand.offsetWidth;
    stand.dataset.tried = '';
  }
  function group(title, name, choices, selected, update, isLook) {
    const field = el('fieldset','kr-look-options');
    const swatches = el('div',isLook ? 'kr-look-swatches' : 'kr-outfit-rack');
    for (const item of choices) {
      const label = el('label','swatch');
      const radio = el('input');
      Object.assign(radio,{type:'radio',name,value:item.id,checked:item.id === selected.id});
      radio.addEventListener('change',() => {
        if (!radio.checked) return;
        update(item);
        changed();
      });
      const check = el('span','check','✓');
      check.setAttribute('aria-hidden','true');
      const sample = el('span',isLook ? 'kr-look-dot' : 'kr-outfit-icon',item.symbol);
      if (isLook) sample.style.setProperty('--kr-swatch',item.color);
      sample.setAttribute('aria-hidden','true');
      label.append(radio,check,sample,el('span','',isLook ? item.name : outfitName(item)));
      swatches.append(label);
    }
    field.append(el('legend','',title),swatches);
    return field;
  }
  const accessoryFields = el('fieldset','workshop-accessories');
  accessoryFields.append(el('legend','','Accessories'));
  const fields = el('div','accessory-options');
  const labels = {head:'Headwear',clothing:'Clothing',neck:'Scarf',bag:'Bag',hands:'Mittens',toy:'Toy'};
  for (const [slot,choices] of Object.entries(accessorySlots)) {
    const label = el('label','',labels[slot]);
    const select = el('select');
    select.name = 'accessory-' + slot;
    select.append(new Option('None',''), ...choices.map(name => new Option(name,name)));
    select.value = accessories[slot] ?? '';
    select.onchange = () => {
      if (select.value) accessories[slot] = select.value;
      else delete accessories[slot];
      changed();
    };
    label.append(select);
    fields.append(label);
  }
  accessoryFields.append(fields);
  options.append(
    group('Outfit','workshop-outfit',BUBBY_OUTFITS,outfit,item => {outfit = item;},false),
    group('Skin','workshop-skin',BUBBY_LOOKS,look,item => {look = item;},true),
    accessoryFields,actions
  );
  wear.onclick = () => {
    const savedLook = wearWorkshopLook(look,outfit);
    const savedAccessories = wearAccessories(accessories);
    const saved = savedLook && savedAccessories;
    status.textContent = saved ? 'Outfit saved.' :
      'BUBBY is wearing this look for now. This browser could not save it.';
    onWear?.(accessories);
  };
  scene.append(stage,options);
  frame.append(scene);
  container.append(frame);
  refresh();
  return mountPreview(model);
}
