import {currentAccessories} from './bubby-accessory-settings.js';
import {mountRoomMascot} from './kids-mascot.js';
import {mountRoomAnchors} from './room-anchors.js';
import {mountLockerLife} from './locker-life.js';
import {mountLockerRoutine} from './locker-routine.js';
import {mountKidsModel} from './kids-mascot-3d.js';
import {applyWardrobe} from './kids-wardrobe.js';
import {renderWorkshopWardrobe} from './workshop-wardrobe.js';
import {renderDiary} from './kids-diary.js';
import {mountConversation, mountHomework, renderWorkshopAlbum} from './workshop-panels.js';

const $ = id => document.getElementById(id);
const role = new URLSearchParams(location.search).get('role');
const token = location.hash.slice(1);
const desktop = window.bubbyDesktop;
const isUnlimited = d => d.limit == null || d.limit === Infinity;
const summary = d => isUnlimited(d) ? d.used + ' min used · Unlimited' : `${d.used} min used · ${d.remaining} min left`;
const make = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
let latest;

async function api(action) {
  const response = await fetch('/api/family/' + (action ? 'action' : 'state'), {
    cache:'no-store',
    headers:{Authorization:'Bearer ' + token, ...(action && {'Content-Type':'application/json'})},
    ...(action && {method:'POST', body:JSON.stringify(action)})
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error);
  return value;
}

const memoryLabels = {
  homeworkTopic:'Homework topic', skillPracticed:'Skill practiced',
  hintPreference:'Hint preference', interest:'Interest'
};

function parentMemory(deviceId, choices) {
  const section = make('details','');
  section.className = 'learning-memory';
  const title = make('summary','What BUBBY remembers');
  const empty = make('p','No learning memory saved.');
  const rows = make('ul','');
  const clear = make('button','Clear all');
  clear.type = 'button';
  const status = make('p','');
  status.setAttribute('role','status');
  section.append(title,empty,rows,clear,status);
  let signature, saving = false;

  async function change(action) {
    if (saving) return;
    saving = true;
    const controls = [...section.querySelectorAll('button,select')];
    controls.forEach(button => {button.disabled = true;});
    try {
      const state = await api({type:'memory',deviceId,...action});
      repaint(state.devices.find(device => device.id === deviceId).memory);
      status.textContent = 'Learning memory updated.';
    } catch {
      status.textContent = 'Could not update learning memory. Try again.';
    } finally {
      saving = false;
      controls.forEach(button => {button.disabled = false;});
    }
  }
  clear.onclick = () => {
    if (window.confirm('Clear all remembered items for this child?')) void change({operation:'clear'});
  };
  function repaint(memory) {
    const next = JSON.stringify(memory);
    if (signature === next) return;
    const restoreFocus = rows.contains(document.activeElement) || document.activeElement === clear;
    signature = next;
    rows.replaceChildren();
    for (const [field, value] of Object.entries(memory)) {
      const row = make('li','');
      const label = make('label',memoryLabels[field] + ' ');
      const select = make('select','');
      for (const choice of choices[field]) select.add(new Option(choice,choice));
      select.value = value;
      label.append(select);
      const save = make('button','Save');
      const remove = make('button','Delete');
      save.type = remove.type = 'button';
      save.setAttribute('aria-label','Save ' + memoryLabels[field]);
      remove.setAttribute('aria-label','Delete ' + memoryLabels[field]);
      save.onclick = () => void change({operation:'edit',field,value:select.value});
      remove.onclick = () => void change({operation:'delete',field});
      row.append(label,save,remove);
      rows.append(row);
    }
    const hasItems = rows.childElementCount > 0;
    empty.hidden = hasItems;
    clear.hidden = !hasItems;
    if (restoreFocus) title.focus();
  }
  return {section,repaint};
}

function parentDashboard() {
  document.title = 'BUBBY Parent Dashboard';
  $('parent').hidden = false;
  const cards = new Map();
  function makeCard(d, apps, sites, memoryChoices) {
    const card = make('article', '');
    card.className = 'device-card';
    card.dataset.device = d.id;
    const heading = make('h2', d.name);
    const usage = make('output', '');
    const usageBlock = make('div','');
    usageBlock.className = 'meter-block';
    const meter = make('progress','');
    meter.className = 'device-meter';
    meter.setAttribute('aria-label', d.name + ' daily time used');
    const daily = make('p','');
    daily.className = 'daily-limit';
    usageBlock.append(usage,meter,daily);
    const controls = make('div','');
    controls.className = 'card-actions';
    const edit = make('button','Edit limit');
    edit.type = 'button';
    edit.setAttribute('aria-label','Edit limit for ' + d.name);
    const block = make('button','');
    block.type = 'button';
    block.className = 'game-state';
    block.setAttribute('aria-label','Block games for ' + d.name);
    block.setAttribute('role','switch');
    const gameState = make('strong','');
    block.append('Block games',gameState);
    controls.append(edit,block);
    const form = make('form','');
    form.className = 'rules-form';
    form.id = d.id + '-rules';
    form.hidden = true;
    edit.setAttribute('aria-controls',form.id);
    edit.setAttribute('aria-expanded','false');
    const label = make('label', 'Daily limit (minutes) ');
    const limit = Object.assign(make('input',''), {type:'number', min:'0', max:'1440', step:'1', required:true});
    label.append(limit);
    const checks = (name, choices) => {
      const fields = make('fieldset','');
      fields.append(make('legend', name));
      const options = new Map();
      for (const choice of choices) {
        const label = make('label', '');
        const box = Object.assign(make('input',''), {type:'checkbox'});
        label.append(box, ' ' + choice);
        fields.append(label);
        options.set(choice, box);
      }
      form.append(fields);
      return options;
    };
    form.append(label);
    const blockedApps = checks('Block demo apps', apps);
    const blockedSites = checks('Block demo sites', sites);
    const save = make('button', 'Save rules');
    save.className = 'primary';
    const status = make('p', '');
    status.setAttribute('role', 'status');
    status.className = 'rules-status';
    const cancel = make('button','Cancel');
    cancel.type = 'button';
    const formActions = make('div','');
    formActions.className = 'card-actions';
    formActions.append(save,cancel);
    form.append(formActions);
    const open = make('button', 'Open ' + d.name + ' companion');
    open.type = 'button';
    open.hidden = !desktop;
    open.onclick = () => desktop.showDemoDevice(d.id);
    const footer = make('footer','');
    const learning = make('ul','');
    const empty = make('p','No completed learning yet.');
    footer.append(make('h3','Learning summary'), empty, learning);
    const memory = parentMemory(d.id,memoryChoices);
    card.append(heading,usageBlock,controls,form,status,open,footer,memory.section);
    $('devices').append(card);
    let dirty = false, saving = false;
    form.addEventListener('input', () => { dirty = true; status.textContent = 'Unsaved rules'; });
    const set = (options, values) => {
      for (const [choice, box] of options) box.checked = values.includes(choice);
    };
    const checked = options => [...options].filter(([, box]) => box.checked).map(([choice]) => choice);
    let current = d;
    const fill = next => {
      limit.value = isUnlimited(next) ? '' : next.limit;
      set(blockedApps,next.blockedApps);
      set(blockedSites,next.blockedSites);
    };
    function editRules(open) {
      form.hidden = !open;
      block.disabled = open || saving || isUnlimited(current);
      edit.setAttribute('aria-expanded',String(open));
      if (open) limit.focus();
      else edit.focus();
    }
    edit.onclick = () => {
      if (saving) return;
      if (!form.hidden) {
        dirty = false;
        fill(current);
        status.textContent = '';
      }
      editRules(form.hidden);
    };
    cancel.onclick = () => edit.click();
    async function saveRules(values, fromEditor) {
      if (saving) return;
      saving = true;
      save.disabled = block.disabled = true;
      try {
        const state = await api({type:'rules',deviceId:d.id,...values});
        dirty = false;
        status.textContent = 'Rules saved.';
        if (fromEditor) editRules(false);
        repaint(state.devices.find(row => row.id === d.id));
      } catch (error) { status.textContent = error.message; }
      finally {
        saving = false;
        save.disabled = false;
        block.disabled = !form.hidden || isUnlimited(current);
      }
    }
    form.onsubmit = event => {
      event.preventDefault();
      void saveRules({limit:limit.valueAsNumber,blockedApps:checked(blockedApps),blockedSites:checked(blockedSites)},true);
    };
    block.onclick = () => {
      const games = current.blockedApps.filter(name => name !== 'Star Hop');
      if (!current.blockedApps.includes('Star Hop')) games.push('Star Hop');
      void saveRules({limit:current.limit,blockedApps:games,blockedSites:current.blockedSites},false);
    };
    function repaint(next) {
      current = next;
      memory.repaint(next.memory);
      const unlimited = isUnlimited(next);
      usage.textContent = summary(next);
      daily.textContent = unlimited ? 'Daily limit: Unlimited' : 'Daily limit: ' + next.limit + ' min';
      meter.hidden = unlimited || next.limit === 0;
      if (!meter.hidden) {
        meter.max = next.limit;
        meter.value = Math.min(next.limit,next.used);
        meter.setAttribute('aria-valuetext', summary(next));
      }
      const blocked = next.blockedApps.includes('Star Hop');
      block.setAttribute('aria-checked',String(blocked));
      gameState.textContent = blocked ? 'On' : 'Off';
      block.disabled = saving || !form.hidden || unlimited;
      if (!dirty && !saving) fill(next);
      const lines = next.learning.map(({topic, activity, count}) => topic + ' · ' + activity + ' · ' + count);
      empty.hidden = lines.length > 0;
      learning.hidden = !lines.length;
      const signature = JSON.stringify(lines);
      if (learning.dataset.summary !== signature) {
        learning.dataset.summary = signature;
        learning.replaceChildren(...lines.map(line => make('li', line)));
      }
    }
    return repaint;
  }
  return state => {
    $('parent-status').textContent = '';
    for (const d of state.devices) {
      if (!cards.has(d.id)) cards.set(d.id, makeCard(d, state.apps, state.sites, state.memoryChoices));
      cards.get(d.id)(d);
    }
  };
}

function childCompanion() {
  document.title = 'BUBBY Companion';
  const child = $('child');
  child.hidden = false;
  const panel = $('room-panel');
  const mascot = mountRoomMascot(document.querySelector('.pet-area'));
  applyWardrobe();
  const equipped = currentAccessories();
  document.querySelector('.kr-room-model').dataset.accessories = JSON.stringify(equipped);
  desktop?.setCompanionAccessories(equipped);
  mountKidsModel(document.querySelector('.kr-room-model'));
  const names = {talk:'Talk to BUBBY',notepad:'Homework help',wardrobe:'Wardrobe',album:'Achievement album',diary:'My diary',garden:'The Thirsty Garden',apps:'Demo apps and sites'};
  let cleanup, cleanupAnchors, cleanupLife, cleanupRoutine, active, revision = 0, appFeedback;
  let tutorQueue = Promise.resolve();
  const tutorApi = action => {
    const response = tutorQueue.then(() => api(action));
    tutorQueue = response.catch(() => {});
    return response;
  };
  const renderers = {
    talk() { return mountConversation(panel,() => show('notepad')); },
    notepad() {
      return mountHomework(panel,{api:tutorApi,poll});
    },
    wardrobe() {
      return renderWorkshopWardrobe(panel,mountKidsModel,accessories => {
        desktop?.setCompanionAccessories(accessories);
        mascot.react('wardrobe');
      });
    },
    diary() { return renderDiary(panel); },
    album() { return renderWorkshopAlbum(panel,latest?.device); },
    garden() {
      if (latest?.device.learning.some(row => row.activity === 'Thirsty Garden')) {
        panel.append(make('p','🏆 Trophy earned. Plants need water to stay healthy.'));
        return;
      }
      const version = revision;
      let prediction, change;
      const step = (title, options, select) => {
        const actions = make('div','');
        actions.className = 'activity-actions';
        for (const [answer, label] of options) {
          const button = make('button',label);
          button.onclick = () => select(answer);
          actions.append(button);
        }
        panel.append(make('p',title), actions);
      };
      step('What does the dry plant need?', [['water','Water'], ['rocks','More rocks']], answer => {
        prediction = answer;
        panel.replaceChildren();
        step('Try a change and see what happens.', [['water','Water the plant'], ['rocks','Add rocks']], value => {
          change = value;
          panel.replaceChildren(make('p', change === 'water' ? 'The plant perks up after you water it.' : 'The plant is still drooping.'));
          step('What helped the plant?', [['water','Water helped it stay healthy'], ['rocks','Rocks gave it what it needed']], async explanation => {
            if (change !== 'water' || explanation !== 'water') {
              panel.replaceChildren(make('p','Try again using what you observed.'));
              renderers.garden();
              return;
            }
            for (const button of panel.querySelectorAll('button')) button.disabled = true;
            try {
              latest = await api({type:'garden-finish', prediction, change, explanation});
              if (version === revision) panel.replaceChildren(make('p','🏆 Trophy earned. Plants need water to stay healthy.'));
            } catch (error) {
              if (version !== revision) return;
              panel.append(make('p', error.message));
              for (const button of panel.querySelectorAll('button')) button.disabled = false;
            }
          });
        });
      });
    },
    apps() {
      const version = revision;
      panel.append(make('p','Finishing a demo app round uses one simulated minute.'));
      const actions = make('div','');
      actions.className = 'activity-actions';
      const result = make('p','');
      result.setAttribute('role','status');
      const activity = make('section','');
      const controls = [];
      let opened;
      const content = {
        'Star Hop':'A star is waiting to be collected.',
        'Reading Nook':'A bean seed can sprout after it gets water.',
        'Garden Guide':'Check whether the soil is dry before watering a plant.',
        'Arcade Page':'Practice your next Star Hop round inside BUBBY.'
      };
      async function play(type, target, phase) {
        for (const button of [...controls.map(control => control.button), ...activity.querySelectorAll('button')]) button.disabled = true;
        try {
          const state = await api({type, target, phase});
          if (version !== revision) return;
          opened = undefined;
          update(state);
          activity.replaceChildren();
          result.textContent = state.result.reason ?? '';
          if (!state.result.allowed) return;
          if (phase === 'finish') {
            result.textContent = 'Round complete. One demo minute used.';
            return;
          }
          opened = {type, target};
          activity.append(make('h3',target), make('p',content[target]));
          if (type === 'demo-app') {
            const finish = make('button', target === 'Star Hop' ? 'Collect the star' : 'Finish reading');
            finish.onclick = () => void play(type, target, 'finish');
            activity.append(finish);
            finish.focus();
          }
        } catch (error) {
          if (version === revision) result.textContent = error.message;
        } finally {
          for (const button of [...controls.map(control => control.button), ...activity.querySelectorAll('button')]) button.disabled = false;
        }
      }
      for (const [type, targets] of [['demo-app',['Star Hop','Reading Nook']], ['demo-site',['Garden Guide','Arcade Page']]]) {
        for (const target of targets) {
          const button = make('button', target);
          const title = make('span','');
          button.append(title);
          controls.push({type, target, title, button});
          button.onclick = () => void play(type, target, 'open');
          actions.append(button);
        }
      }
      appFeedback = device => {
        const ruleFor = (type, target) => (type === 'demo-app' ? device.apps : device.sites).find(rule => rule.name === target);
        for (const {type, target, title} of controls) {
          const rule = ruleFor(type, target);
          title.textContent = rule.allowed ? ' · Allowed' : ' · Blocked';
        }
        if (opened) {
          const rule = ruleFor(opened.type, opened.target);
          if (!rule.allowed) {
            opened = undefined;
            activity.replaceChildren();
            result.textContent = rule.reason;
          }
        }
      };
      panel.append(actions, result, activity);
      if (latest) appFeedback(latest.device);
    }
  };

  function show(name,{focus=true}={}) {
    revision++;
    cleanup?.();
    cleanup = appFeedback = undefined;
    active = name;
    panel.replaceChildren();
    $('room-content').hidden = !name;
    $('room-back').hidden = !name;
    $('help-start').hidden = Boolean(name);
    if (!name) {
      delete child.dataset.panel;
      if (focus) $('child-title').focus();
      return;
    }
    child.dataset.panel = name;
    $('panel-title').textContent = names[name];
    cleanup = renderers[name]();
    if (focus) $('panel-title').focus();
  }
  function room(open,name) {
    const isOpen = !$('room').hidden;
    $('room').hidden = !open;
    child.toggleAttribute('data-room-open',open);
    $('room-toggle').textContent = open ? 'Close room' : 'My room';
    $('room-toggle').setAttribute('aria-expanded',String(open));
    $('child-title').textContent = open ? 'My room' : 'Hi, I’m BUBBY';
    if (open !== isOpen) desktop?.setDemoRoomOpen(open);
    if (open) {
      if (!isOpen) {
        document.querySelector('.room-anchors').hidden = false;
        cleanupAnchors = mountRoomAnchors(document.querySelector('.pet-area'),mascot,{wander:false});
        cleanupLife = mountLockerLife(document.querySelector('.pet-area'));
        cleanupRoutine = mountLockerRoutine(document.querySelector('.pet-area'),mascot);
      }
      show(name);
    } else {
      show(undefined,{focus:false});
      cleanupAnchors?.();
      cleanupAnchors = undefined;
      cleanupRoutine?.();
      cleanupRoutine = undefined;
      cleanupLife?.();
      cleanupLife = undefined;
      document.querySelector('.room-anchors').hidden = true;
      $('room-toggle').focus();
    }
  }
  $('room-toggle').onclick = () => room($('room').hidden);
  desktop?.onDemoRoomOpen(destination => {
    const name = destination === 'talk' ? 'talk' : undefined;
    if ($('room').hidden || active !== name) room(true,name);
  });
  room(true); // the locker is the whole app: start inside it
  $('room-back').onclick = () => {
    const previous = active;
    show(undefined,{focus:false});
    document.querySelector('[data-panel="' + previous + '"]')?.focus();
  };
  $('help-start').onclick = () => room(true,'notepad');
  for (const button of document.querySelectorAll('[data-panel]')) button.onclick = () => show(button.dataset.panel);
  function update(state) {
    const learningChanged = JSON.stringify(latest?.device.learning) !== JSON.stringify(state.device.learning);
    latest = state;
    const label = state.device.name + ' · ' + summary(state.device);
    if ($('child-budget').textContent !== label) $('child-budget').textContent = label;
    appFeedback?.(state.device);
    if (active === 'album' && learningChanged && !panel.querySelector('dialog[open]')) {
      cleanup?.();
      panel.replaceChildren();
      cleanup = renderers.album();
    }
  }
  return update;
}

const render = token && (role === 'parent' ? parentDashboard() : role === 'child' ? childCompanion() : null);
let polling = false;
async function poll() {
  if (!render || polling) return;
  polling = true;
  try { render(await api()); }
  catch {
    if (role === 'parent') $('parent-status').textContent = 'Connection lost. Reconnecting…';
    else $('child-budget').textContent = 'Connection lost. Reconnecting…';
  } finally { polling = false; }
}
if (render) {
  void poll();
  setInterval(poll, 750);
} else {
  $('unavailable').hidden = false;
}
