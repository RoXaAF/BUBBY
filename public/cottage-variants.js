const houses = [
  {id:'acorn', name:'Acorn Lodge', scale:820, shape:'round', door:[347,412,106,83],
    rooms:[[282,151,105,72],[413,151,105,72],[199,284,91,75],[303,284,91,75],[406,284,91,75],[510,284,91,75]]},
  {id:'blossom', name:'Blossom Bungalow', scale:1010, shape:'shutter', door:[347,400,106,94],
    rooms:[[120,317,116,66],[269,317,116,66],[415,317,116,66],[564,317,116,66],[204,404,115,69],[481,404,115,69]]},
  {id:'tower', name:'Star Observatory', scale:710, shape:'arched', door:[354,412,92,86],
    rooms:[[271,226,82,68],[448,226,82,68],[271,311,82,68],[448,311,82,68],[271,397,82,67],[448,397,82,67]]},
  {id:'tree', name:'Fern Treehouse', scale:925, shape:'round', door:[369,419,79,74],
    rooms:[[349,100,102,66],[228,244,91,70],[355,244,91,70],[482,244,91,70],[245,338,101,61],[455,338,101,61]]},
  {id:'mushroom', name:'Mushroom Nook', scale:900, shape:'round', door:[347,413,106,82],
    rooms:[[343,112,114,75],[191,209,102,68],[507,209,102,68],[208,328,111,65],[345,328,111,65],[482,328,111,65]]},
  {id:'mill', name:'Brookside Mill', scale:980, shape:'square', door:[237,402,98,83],
    rooms:[[142,257,114,62],[317,257,114,62],[142,332,114,62],[317,332,114,62],[484,338,86,60],[484,408,86,60]]},
];

function position(element, [x,y,width,height]) {
  element.style.setProperty('--spot-x', `${x / 8}%`);
  element.style.setProperty('--spot-y', `${y / 5.4}%`);
  element.style.setProperty('--spot-width', `${width / 8}%`);
  element.style.setProperty('--spot-height', `${height / 5.4}%`);
}

export function setupCottagePreview(cottage) {
  const url = new URL(location.href);
  if (url.searchParams.get('houses') !== '1') return null;
  delete cottage.dataset.illustrated;
  const picker = document.getElementById('house-options');
  const select = picker.querySelector('select');
  const art = cottage.querySelector('.cottage-art');
  const door = cottage.querySelector('.cottage-door');
  const roomGrid = cottage.querySelector('.cottage-rooms');
  const tally = picker.querySelector('output');
  let selected = 0;

  for (const {id,name} of houses) select.add(new Option(name,id));

  function arrangeRooms() {
    const house = houses[selected];
    const rooms = [...roomGrid.children];
    const positions = rooms.length === 4 ? [0,1,4,5] : [0,1,2,3,4,5];
    rooms.forEach((room,index)=>position(room,house.rooms[positions[index]]));
  }

  function choose(index) {
    selected = (index + houses.length) % houses.length;
    const house = houses[selected];
    cottage.dataset.variant = house.id;
    cottage.dataset.windowShape = house.shape;
    cottage.style.setProperty('--house-limit', `${house.scale}px`);
    art.src = `/assets/cottage-${house.id}.svg`;
    position(door,house.door);
    arrangeRooms();
    select.value = house.id;
    tally.textContent = `${selected + 1} of ${houses.length}`;
    const currentUrl = new URL(location.href);
    currentUrl.searchParams.set('house',house.id);
    history.replaceState(null,'',currentUrl);
  }

  picker.querySelector('[data-previous]').onclick = ()=>choose(selected-1);
  picker.querySelector('[data-next-house]').onclick = ()=>choose(selected+1);
  select.onchange = ()=>choose(select.selectedIndex);
  const initial = houses.findIndex(house=>house.id===url.searchParams.get('house'));
  choose(Math.max(0,initial));
  picker.hidden = false;
  return arrangeRooms;
}
