import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {check} from './model.mjs';
import {readProblem, tutorReply} from './family-tutor.mjs';

const apps = ['Star Hop', 'Reading Nook'];
const sites = ['Garden Guide', 'Arcade Page'];
const devices = [
  {id:'device-a', childId:'child-a', name:'Device A', band:'5-7'},
  {id:'device-b', childId:'child-b', name:'Device B', band:'8-12'}
];
const demoDay = date => date.toLocaleDateString('en-CA');
const trophy = 'Plants need water to stay healthy.';
const forbidden = () => { throw Object.assign(new Error('This role cannot use that action'), {status:403}); };

export function createFamilyDemo({file, tokens, now = () => new Date()}) {
  let saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {
    devices: devices.map(device => ({...device, limit:device.id === 'device-a' ? 1 : 10,
      used:0, day:demoDay(now()), blockedApps:['Star Hop'], blockedSites:['Arcade Page'], learning:[]})),
  };
  const sessions = new Map();
  const rounds = new Map();

  function persist(next) {
    fs.mkdirSync(path.dirname(file), {recursive:true});
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(temp, JSON.stringify(next), {mode:0o600});
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, {force:true});
    }
    saved = next;
  }

  function record(device, topic, activity, date, once = false) {
    if (once && device.learning.some(row => row.activity === activity)) return;
    const day = demoDay(date);
    const row = device.learning.find(row => row.topic === topic && row.activity === activity && row.day === day);
    if (row) row.count++;
    else device.learning.push({topic, activity, day, at:date.toISOString(), count:1, outcome:'completed'});
  }

  function canOpen(device, target, kind) {
    const blockList = kind === 'app' ? device.blockedApps : device.blockedSites;
    if (blockList.includes(target)) return {allowed:false, reason:'Blocked by the demo rule.'};
    if (kind === 'app' && device.used >= device.limit) return {allowed:false, reason:'Today’s demo budget is used.'};
    return {allowed:true};
  }

  function view(device, child) {
    const {learning, ...rules} = device;
    const result = {...rules, remaining:Math.max(0, device.limit - device.used)};
    if (child) return {...result,
      learning,
      trophy:learning.some(row => row.activity === 'Thirsty Garden') ? trophy : null,
      apps:apps.map(name => ({name, ...canOpen(device, name, 'app')})),
      sites:sites.map(name => ({name, ...canOpen(device, name, 'site')}))};
    const counts = new Map();
    for (const {topic, activity, count} of learning) {
      const key = topic + '/' + activity;
      counts.set(key, {topic, activity, count:(counts.get(key)?.count ?? 0) + count});
    }
    return {...result, learning:[...counts.values()]};
  }

  return function dispatch(method, endpoint, authorization, input) {
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const role = token && tokens.get(token);
    if (!role) forbidden();
    const date = now();
    const next = structuredClone(saved);
    const day = demoDay(date);
    for (const device of next.devices) {
      if (device.day !== day) Object.assign(device, {used:0, day});
    }
    const parent = role === 'parent';
    const isState = method === 'GET' && endpoint === '/api/family/state';
    if (!isState && (method !== 'POST' || endpoint !== '/api/family/action')) {
      throw Object.assign(new Error('Unknown route'), {status:404});
    }
    if (!isState) check(input && typeof input === 'object' && !Array.isArray(input), 'Expected an action');
    const device = next.devices.find(row => row.id === (parent ? input?.deviceId : role));
    const state = () => parent
      ? {devices:next.devices.map(row => view(row, false)), apps, sites}
      : {device:view(device, true)};
    if (isState) return state();

    if (parent) {
      if (input.type !== 'rules') forbidden();
      check(device, 'Unknown device');
      check(Number.isInteger(input.limit) && input.limit >= 0 && input.limit <= 1440, 'Enter a limit from 0 to 1440 minutes');
      const rules = (values, choices) => {
        check(Array.isArray(values) && values.length <= choices.length && values.every(value => choices.includes(value)), 'Unknown demo rule');
        return [...new Set(values)];
      };
      Object.assign(device, {limit:input.limit, blockedApps:rules(input.blockedApps, apps), blockedSites:rules(input.blockedSites, sites)});
      persist(next);
      return state();
    }

    if (input.deviceId !== undefined && input.deviceId !== role) forbidden();
    const validSession = () => {
      const session = sessions.get(token);
      if (session && date.getTime() - session.started < 30 * 60_000) return session;
      sessions.delete(token);
    };
    switch (input.type) {
      case 'demo-app':
      case 'demo-site': {
        const kind = input.type === 'demo-app' ? 'app' : 'site';
        check((kind === 'app' ? apps : sites).includes(input.target), 'Unknown demo activity');
        const result = canOpen(device, input.target, kind);
        if (kind === 'app') {
          check(['open','finish'].includes(input.phase), 'Unknown round action');
          if (input.phase === 'open') {
            rounds.delete(token);
            if (result.allowed) rounds.set(token, {target:input.target, day});
          } else {
            const round = rounds.get(token);
            check(round?.target === input.target && round.day === day, 'Open a fresh round first');
            if (result.allowed) {
              device.used++;
              persist(next);
            }
            rounds.delete(token);
          }
        }
        return {...state(), result};
      }
      case 'tutor-start': {
        sessions.delete(token);
        const problem = readProblem(input.selection);
        if (problem) sessions.set(token, {problem, attempts:[], started:date.getTime()});
        return {reply:tutorReply(problem, device.band)};
      }
      case 'tutor-try': {
        check(typeof input.attempt === 'string' && input.attempt.trim() && input.attempt.length <= 120, 'Enter a short attempt');
        const session = validSession();
        if (!session) return {reply:tutorReply()};
        const attempts = [...session.attempts.slice(-4), input.attempt];
        const reply = tutorReply(session.problem, device.band, attempts);
        if (reply.status === 'correct') {
          record(device, session.problem.skill, 'Homework practice', date);
          persist(next);
          sessions.delete(token);
        } else {
          session.attempts = attempts;
        }
        return {reply};
      }
      case 'tutor-end':
        sessions.delete(token);
        return {};
      case 'garden-finish':
        check(['water','rocks'].includes(input.prediction) && input.change === 'water' && input.explanation === 'water', 'Finish all three garden steps first');
        record(device, 'plant needs', 'Thirsty Garden', date, true);
        persist(next);
        return state();
      default:
        return forbidden();
    }
  };
}
