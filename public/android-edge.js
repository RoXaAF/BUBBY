import { companion } from './companion.js';

try {
  await companion(document.querySelector('#edge'), { mode: 'visible', reduce: false, thinking: false });
  window.bubbyEdgeReady = true;
} catch {
  // The Android overlay retains the bundled mascot when the 3D renderer is unavailable.
}
