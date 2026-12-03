import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../public/kids-wardrobe.js', import.meta.url), 'utf8');
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const key = 'bubby.room.look.v1';

function fixture(seed) {
  class Node {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.attributes = {};
      this.events = {};
      this.dataset = {};
      this.style = { setProperty(name, value) { this[name] = value; } };
    }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(name, callback) { this.events[name] = callback; }
    focus() { this.focused = true; }
  }
  const memory = new Map(seed ? [[key, seed]] : []);
  globalThis.document = { body: new Node('body'), createElement: tag => new Node(tag) };
  globalThis.localStorage = { getItem: name => memory.get(name), setItem: (name, value) => memory.set(name, value) };
  return { container: new Node('section'), memory };
}

const descend = node => [node, ...node.children.flatMap(descend)];

test('restores a saved wardrobe look; a swatch updates the preview and mascot; reset persists mint', async () => {
  const { container, memory } = fixture('sky');
  const { applyWardrobe, renderWardrobe } = await import(moduleUrl);
  const applied = [];
  assert.equal(applyWardrobe().id, 'sky');
  assert.equal(document.body.dataset.bubbyLook, 'sky');
  renderWardrobe(container, look => applied.push(look.id));
  const controls = descend(container);
  const radio = id => controls.find(node => node.tag === 'input' && node.value === id);
  const portrait = controls.find(node => node.tag === 'img');
  const reset = controls.find(node => node.textContent === 'Restore classic mint');
  assert.equal(radio('sky').checked, true);
  assert.notEqual(portrait.style.filter, 'none');

  radio('berry').checked = true;
  radio('berry').events.change();
  assert.equal(memory.get(key), 'berry');
  assert.equal(document.body.dataset.bubbyLook, 'berry');
  assert.equal(document.body.style['--bubby-look-filter'], portrait.style.filter);
  assert.equal(radio('sky').checked, false);

  reset.events.click();
  assert.equal(memory.get(key), 'mint');
  assert.equal(radio('mint').checked, true);
  assert.equal(radio('mint').focused, true);
  assert.equal(reset.disabled, true);
  assert.equal(document.body.style['--bubby-look-filter'], 'none');
  assert.deepEqual(applied, ['berry', 'mint']);
});

test('unknown choices fall back to mint, and blocked storage does not prevent trying colors', async () => {
  const { container } = fixture('unknown');
  const { applyWardrobe, renderWardrobe } = await import(moduleUrl + '#blocked');
  assert.equal(applyWardrobe().id, 'mint');
  globalThis.localStorage.setItem = () => { throw new Error('denied'); };
  renderWardrobe(container);
  const controls = descend(container);
  const lavender = controls.find(node => node.tag === 'input' && node.value === 'lavender');
  lavender.checked = true;
  lavender.events.change();
  assert.equal(document.body.dataset.bubbyLook, 'lavender');
  assert.match(controls.find(node => node.attributes.role === 'status').textContent, /could not save/);
});

test('outfits preview without saving; wear persists across a wardrobe reload', async () => {
  const {container, memory} = fixture();
  const key = 'bubby.room.outfit.v1';
  const {applyWardrobe, renderWardrobe} = await import(moduleUrl + '#outfits');
  const costume = new document.body.constructor('img');
  document.querySelector = () => costume;
  applyWardrobe();
  assert.equal(document.body.dataset.bubbyOutfit, 'classic');
  let equipped = 0;
  renderWardrobe(container, undefined, () => equipped++);
  const controls = descend(container);
  const stargazer = controls.find(node => node.tag === 'button' && node.children.some(child => child.textContent === 'Stargazer'));
  const wear = controls.find(node => node.textContent === 'Wear outfit');
  assert.equal(wear.disabled, true);
  stargazer.events.click();
  assert.equal(stargazer.attributes['aria-pressed'], 'true');
  assert.equal(wear.disabled, false);
  assert.equal(memory.has(key), false);
  assert.equal(costume.hidden, true);
  wear.events.click();
  assert.equal(memory.get(key), 'stargazer');
  assert.match(costume.src, /stargazer/);
  assert.equal(costume.hidden, false);
  assert.equal(equipped, 1);
  applyWardrobe({reload: true});
  assert.equal(document.body.dataset.bubbyOutfit, 'stargazer');
});
