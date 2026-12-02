const roomArt = {
  count: ['Garden', '#f9df9c', '<path d="M28 24v17m0-6q-9-9-15-7 4 8 15 9m0-3q7-10 14-7-4 9-14 9" fill="#8aac6a" stroke="#507948" stroke-width="2.5"/><path d="M24 10c-3-8 9-8 9 0 8-5 14 5 7 9 7 6-2 13-8 7-3 8-14 4-12-3-8 0-9-10-2-11Z" fill="#ffd372" stroke="#a36937" stroke-width="1.8"/><circle cx="28" cy="17" r="5" fill="#cc8240"/>'],
  sort: ['Berries', '#efdcfa', '<circle cx="20" cy="28" r="10" fill="#956bb3" stroke="#573d83" stroke-width="2"/><circle cx="15" cy="25" r="2.5" fill="#e2c9ec"/><path d="M34 13q15-5 14 9-1 12-12 15-11-7-11-16 0-8 9-8Z" fill="#f08b84" stroke="#a14b61" stroke-width="2"/><path d="m31 14 5-6 3 3 6-1-3 7-9-1" fill="#7ba755"/><path d="m33 22 1 2m7-1-1 2m-3 3v2" stroke="#ffd8a1" stroke-width="2" stroke-linecap="round"/>'],
  game: ['Star Trail', '#d3ecf1', '<path d="m28 6 5.8 10.5L46 19l-8.2 8.7 1.5 12.2L28 34l-11.3 5.9 1.5-12.2L10 19l12.2-2.5Z" fill="#ffd26b" stroke="#a5753a" stroke-width="2" stroke-linejoin="round"/><path d="m11 9-4-3m39 4 5-5m-2 31 4 2M26 12l-3 8-7 1" fill="none" stroke="#fff4b8" stroke-width="3" stroke-linecap="round"/>'],
  add: ['Planting', '#f5d8be', '<path d="M17 22h22l-3 17H20Z" fill="#c88662" stroke="#855745" stroke-width="2"/><path d="M15 20h26v5H15Z" fill="#e4a777" stroke="#855745" stroke-width="2"/><path d="M28 20q-1-7 1-13m-1 10Q17 15 16 7q11 0 12 10m0-3Q29 5 41 3q0 9-13 11" fill="#8fa65c" stroke="#537649" stroke-width="2" stroke-linejoin="round"/>'],
  remove: ['Picnic', '#f4d9d8', '<path d="M17 22Q17 6 28 6t11 16" fill="none" stroke="#995d44" stroke-width="3"/><path d="M10 21h36l-5 17H15Z" fill="#e5b275" stroke="#8f5d42" stroke-width="2.2"/><path d="M12 25h32M20 29l1 6m7-6v6m8-6-1 6" stroke="#fff0bb" stroke-width="2.1" stroke-linecap="round"/><circle cx="24" cy="19" r="4" fill="#d7776c"/><circle cx="32" cy="17" r="4" fill="#d7776c"/>'],
  match: ['Pairs', '#dce8be', '<rect x="7" y="11" width="22" height="28" rx="5" transform="rotate(-9 7 11)" fill="#fff0c6" stroke="#68864a" stroke-width="2"/><rect x="27" y="6" width="22" height="28" rx="5" transform="rotate(8 27 6)" fill="#fff0c6" stroke="#68864a" stroke-width="2"/><path d="M16 29Q4 20 13 18q3 0 4 4 4-5 7-1 3 4-8 8Zm21-3Q25 17 34 15q3 0 4 4 4-5 7-1 3 4-8 8Z" fill="#ca7778"/>'],
  addition: ['Addition', '#f9df9c', '<path d="M28 11v24M16 23h24" stroke="#986426" stroke-width="7" stroke-linecap="round"/>'],
  subtraction: ['Subtraction', '#efdcfa', '<path d="M16 23h24" stroke="#704590" stroke-width="7" stroke-linecap="round"/>'],
  multiplication: ['Multiply', '#d3ecf1', '<path d="m19 14 18 18m0-18L19 32" stroke="#3a7890" stroke-width="7" stroke-linecap="round"/>'],
  division: ['Division', '#f5d8be', '<path d="M16 23h24" stroke="#995947" stroke-width="7" stroke-linecap="round"/><circle cx="28" cy="12" r="3.4" fill="#995947"/><circle cx="28" cy="34" r="3.4" fill="#995947"/>'],
};

const illustratedWindows = [
  [18.6,26.2,11.2,18.8], [69.4,34.3,9.75,15.1], [40.6,31.2,16.4,19.5],
  [12.45,62.1,13.4,22.05], [60.2,60.9,12.8,19.6], [80.5,61.8,12.7,22.4]
];
const workshopWindows = [
  [20.58,33.17,16.6,21.5], [65.13,33.17,16.47,21.5],
  [18.48,60.2,17.83,21.68], [66.43,60.2,17.55,21.68]
];

export function setCottageForBand(cottage, band) {
  const workshop = band === '8-12';
  const design = workshop ? 'workshop' : 'storybook';
  if (cottage.dataset.illustrated === design) return;
  cottage.dataset.illustrated = design;
  cottage.querySelector('.cottage-art').src = workshop
    ? '/assets/bubby-math-workshop.webp'
    : '/assets/bubby-storybook-house.webp';
}

export function showCottageRooms(grid, activities, openRoom) {
  if (grid.dataset.roomCount === String(activities.length)) return;
  grid.dataset.roomCount = activities.length;
  grid.replaceChildren(...activities.map(([id, title], index) => {
    const [label, color, art] = roomArt[id];
    const room = document.createElement('button');
    room.type = 'button';
    room.className = 'cottage-window';
    room.dataset.room = id;
    room.style.setProperty('--room-color', color);
    const windows = activities.length === 4 ? workshopWindows : illustratedWindows;
    windows[index].forEach((value, i) => {
      room.style.setProperty(['--picture-x','--picture-y','--picture-width','--picture-height'][i], `${value}%`);
    });
    room.setAttribute('aria-label', title);
    room.innerHTML = '<svg viewBox="0 0 56 46" focusable="false" aria-hidden="true">' + art +
      '</svg><span aria-hidden="true">' + label + '</span>';
    room.onclick = () => openRoom(id);
    return room;
  }));
}
