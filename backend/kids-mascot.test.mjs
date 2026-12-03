import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const file = await readFile(new URL('../public/kids-mascot.js', import.meta.url));
const {roomDragPosition} = await import('data:text/javascript;base64,' + file.toString('base64'));

test('room drag clamps to the available space rather than letting BUBBY leave the room', () => {
  const bounds = {min:-20,max:40};
  assert.equal(roomDragPosition(10,-100,bounds), -10);
  assert.equal(roomDragPosition(10,15,bounds), 25);
  assert.equal(roomDragPosition(10,100,bounds), 50);
});
