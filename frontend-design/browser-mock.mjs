// Browser-only mock for the family screens.
// Runs the real BUBBY server and family API without Electron, so the
// "My room" companion screen can be opened and edited in a normal browser.
//
//   node frontend-design/browser-mock.mjs
//   open http://127.0.0.1:4175/family.html?role=child#mock-device-a
//   open http://127.0.0.1:4175/family.html?role=parent#mock-parent
//
// Edit the UI in public/ (family.html, family.css, kids-room.css, family.js);
// reload the browser tab to see changes. Saved state goes to the OS temp folder.

import os from 'node:os';
import path from 'node:path';
import {createServer} from '../server.mjs';

const port = Number(process.env.PORT ?? 4175);
const tokens = new Map([
  ['mock-device-a', 'device-a'],
  ['mock-device-b', 'device-b'],
  ['mock-parent', 'parent']
]);
const file = path.join(os.tmpdir(), 'bubby-browser-mock.json');

const server = createServer({family: {file, tokens}});
server.listen(port, '127.0.0.1', () => {
  console.log(`BUBBY browser mock at http://127.0.0.1:${port}/family.html?role=child#mock-device-a`);
  console.log(`Parent dashboard: http://127.0.0.1:${port}/family.html?role=parent#mock-parent`);
});
