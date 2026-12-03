const KEY = 'bubby.room.diary.v1';
const MAX_ENTRIES = 100;
const TITLE_MAX = 60;
const TEXT_MAX = 2000;
const TYPES = { note: 'Quick note', diary: 'Diary entry' };

function parseEntries(raw) {
  if (raw === null) return [];
  let entries;
  try { entries = JSON.parse(raw); } catch { throw new Error('Your saved entries could not be opened.'); }
  if (!Array.isArray(entries) || !entries.every(item => item && typeof item.id === 'string'
    && Object.hasOwn(TYPES, item.kind) && typeof item.title === 'string'
    && typeof item.body === 'string' && Number.isFinite(Date.parse(item.updated)))) {
    throw new Error('Your saved entries could not be opened.');
  }
  return entries;
}

export function createDiaryStore(storage, now = () => new Date(), newId = () => crypto.randomUUID()) {
  const list = () => parseEntries(storage.getItem(KEY)).sort((a, b) => b.updated.localeCompare(a.updated));
  const write = rows => storage.setItem(KEY, JSON.stringify(rows));
  return {
    list,
    save(id, input) {
      const title = input.title.trim();
      const body = input.body.trim();
      if (!body) throw new Error('Write something before saving.');
      if (title.length > TITLE_MAX || body.length > TEXT_MAX) throw new Error('This entry is a little too long.');
      if (!Object.hasOwn(TYPES, input.kind)) throw new Error('Choose an entry type.');
      const rows = list();
      const index = id === null ? -1 : rows.findIndex(row => row.id === id);
      if (id !== null && index < 0) throw new Error('This entry is no longer available.');
      if (id === null && rows.length >= MAX_ENTRIES) throw new Error('Your notebook is full. Delete an entry to make room.');
      const entry = { id: id ?? newId(), kind: input.kind, title, body, updated: now().toISOString() };
      if (index < 0) rows.push(entry);
      else rows[index] = entry;
      write(rows);
      return entry;
    },
    remove(id) {
      const rows = list();
      if (!rows.some(row => row.id === id)) return false;
      write(rows.filter(row => row.id !== id));
      return true;
    }
  };
}

function el(tag, name = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = name;
  if (className) node.className = className;
  return node;
}

function button(name, handler, className = '') {
  const node = el('button', name, className);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

function field(name, control) {
  const label = el('label', name);
  label.append(control);
  return label;
}

export function renderDiary(container) {
  const notice = el('p', 'Your notebook stays in this browser. BUBBY does not send it to the tutor or parent dashboard. It is not password-protected.', 'kr-note');
  const status = el('p', '', 'kr-note');
  status.setAttribute('role', 'status');
  const region = el('div', '', 'kr-stack kr-notebook');
  container.replaceChildren(notice, region, status);

  let store;
  try { store = createDiaryStore(globalThis.localStorage); }
  catch {
    status.textContent = 'This browser does not allow saving notes here.';
    return;
  }

  const announce = message => { status.textContent = message; };
  const errorMessage = error => error instanceof Error && error.name === 'Error'
    ? error.message : 'Your notebook could not be saved or opened. Check your browser storage.';
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

  function showList({ focus = false } = {}) {
    let entries;
    try { entries = store.list(); }
    catch (error) {
      region.replaceChildren();
      announce(errorMessage(error));
      return;
    }
    const add = button('New entry', () => showEditor(null), 'primary');
    const actions = el('div', '', 'kr-actions');
    actions.append(add);
    region.replaceChildren(el('p', date.format(new Date()), 'kr-notebook-date'), actions);
    if (!entries.length) region.append(el('p', 'No entries yet. What would you like to remember?'));
    for (const entry of entries) {
      const card = el('article', '', 'kr-card');
      const name = entry.title || TYPES[entry.kind];
      const preview = entry.body.replace(/\s+/gu, ' ');
      const controls = el('div', '', 'kr-actions');
      const open = button('Read or edit', () => showEditor(entry));
      open.setAttribute('aria-label', 'Read or edit: ' + name);
      const remove = button('Delete', () => {
        const question = el('p', 'Delete this entry? You can’t undo this.');
        const keep = button('Keep entry', () => {
          controls.replaceChildren(open, remove);
          remove.focus();
        });
        const confirm = button('Yes, delete', () => {
          try {
            const removed = store.remove(entry.id);
            showList({ focus: true });
            announce(removed ? 'Entry deleted.' : 'This entry was already deleted.');
          } catch (error) { announce(errorMessage(error)); }
        });
        controls.replaceChildren(question, keep, confirm);
        keep.focus();
      });
      remove.setAttribute('aria-label', 'Delete: ' + name);
      controls.append(open, remove);
      card.append(el('h3', name), el('p', TYPES[entry.kind] + ' · ' + date.format(new Date(entry.updated)), 'kr-note'),
        el('p', preview.length > 110 ? preview.slice(0, 110) + '…' : preview), controls);
      region.append(card);
    }
    if (focus) add.focus();
  }

  function showEditor(entry) {
    announce('');
    const form = el('form', '', 'kr-card kr-stack');
    const kind = el('select');
    for (const [value, label] of Object.entries(TYPES)) {
      const option = el('option', label);
      option.value = value;
      kind.append(option);
    }
    kind.value = entry?.kind ?? 'note';
    const title = el('input');
    title.type = 'text';
    title.maxLength = TITLE_MAX;
    title.value = entry?.title ?? '';
    title.autocomplete = 'off';
    const body = el('textarea');
    body.maxLength = TEXT_MAX;
    body.rows = 6;
    body.required = true;
    body.value = entry?.body ?? '';
    body.placeholder = 'What would you like to remember?';
    const actions = el('div', '', 'kr-actions');
    const save = el('button', 'Save entry', 'primary');
    save.type = 'submit';
    const cancel = button('Cancel', () => {
      announce('');
      showList({ focus: true });
    });
    actions.append(save, cancel);
    form.append(el('h3', entry ? 'Read or edit entry' : 'New entry'), field('Entry type', kind),
      field('Title (optional)', title), field('Your words', body), actions);
    form.addEventListener('submit', event => {
      event.preventDefault();
      try {
        store.save(entry?.id ?? null, { kind: kind.value, title: title.value, body: body.value });
        showList({ focus: true });
        announce('Entry saved.');
      } catch (error) { announce(errorMessage(error)); }
    });
    region.replaceChildren(form);
    title.focus();
  }

  showList();
}
