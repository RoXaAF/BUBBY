import slots from './assets/bubby-accessory-catalog.json' with {type:'json'};

const key = 'bubby.room.accessories.v1';
export const accessorySlots = slots;

export function readAccessories(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); }
    catch { return {}; }
  }
  return Object.fromEntries(Object.entries(slots)
    .flatMap(([slot, names]) => names.includes(value?.[slot]) ? [[slot,value[slot]]] : []));
}

export function currentAccessories() {
  try { return readAccessories(localStorage.getItem(key)); }
  catch { return {}; }
}

export function wearAccessories(next) {
  const choices = readAccessories(next);
  const room = document.querySelector('.kr-room-model');
  if (room) room.dataset.accessories = JSON.stringify(choices);
  try {
    localStorage.setItem(key,JSON.stringify(choices));
    return true;
  } catch { return false; }
}
