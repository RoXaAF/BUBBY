import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../public/kids-diary.js', import.meta.url), 'utf8');
const { createDiaryStore } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

function fixture() {
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
  let id = 0;
  let clock = 0;
  return { data, storage, store: createDiaryStore(storage, () => new Date(++clock), () => String(++id)) };
}

test('diary creates, persists, edits, orders and removes local notes', () => {
  const { storage, store } = fixture();
  const a = store.save(null, { kind: 'note', title: '  Math  ', body: '  Seven minus three is four. ' });
  const b = store.save(null, { kind: 'diary', title: '', body: '<b>My day</b>' });
  assert.deepEqual(createDiaryStore(storage).list().map(row => row.id), [b.id, a.id]);
  assert.equal(a.title, 'Math');
  assert.equal(a.body, 'Seven minus three is four.');
  assert.equal(b.body, '<b>My day</b>');
  store.save(a.id, { kind: 'diary', title: 'Better math note', body: 'I can check by adding back.' });
  assert.equal(store.list()[0].title, 'Better math note');
  assert.equal(store.list().length, 2);
  assert.equal(store.remove(b.id), true);
  assert.equal(store.remove(b.id), false);
  assert.deepEqual(store.list().map(row => row.id), [a.id]);
});

test('diary refuses invalid or oversized entries and does not overwrite unreadable storage', () => {
  const { data, store } = fixture();
  for (const input of [
    { kind: 'note', title: '', body: '   ' },
    { kind: 'note', title: '', body: 'a'.repeat(2001) },
    { kind: 'invalid', title: '', body: 'Hello' }
  ]) assert.throws(() => store.save(null, input));
  assert.deepEqual(store.list(), []);
  data.set('bubby.room.diary.v1', '{');
  assert.throws(() => store.save(null, { kind: 'note', title: '', body: 'Do not replace' }), /could not be opened/);
  assert.equal(data.get('bubby.room.diary.v1'), '{');
});
