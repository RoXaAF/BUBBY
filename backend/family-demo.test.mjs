import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {createServer} from '../server.mjs';
import {readProblem, tutorReply} from './family-tutor.mjs';

test('family demo isolates scopes, enforces live rules and persists completed usage and learning', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'bubby-family-test-'));
  const file = join(directory, 'state.json');
  const tokens = new Map([['parent-secret','parent'], ['a-secret','device-a'], ['b-secret','device-b']]);
  let now = new Date(2026, 11, 3, 23, 59);
  let server, base;
  t.after(() => {
    server?.closeAllConnections();
    server?.close();
    rmSync(directory, {recursive:true, force:true});
  });

  async function start() {
    server = createServer({family:{file, tokens, now:() => now}}).listen(0,'127.0.0.1');
    await once(server,'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  }
  async function request(token, body, status = 200, route = body ? 'action' : 'state', headers = {}) {
    const res = await fetch(base + '/api/' + route, {
      ...(body && {method:'POST', body:JSON.stringify(body)}),
      headers:{...(token && {Authorization:'Bearer ' + token}), 'Content-Type':'application/json', ...headers},
    });
    assert.equal(res.status, status);
    return res.json();
  }
  await start();
  const rules = {type:'rules', deviceId:'device-a', limit:1, blockedApps:['Star Hop'], blockedSites:['Arcade Page']};
  const app = {type:'demo-app', target:'Reading Nook'};
  const open = {...app, phase:'open'};
  const finish = {...app, phase:'finish'};
  const a = 'a-secret', b = 'b-secret', parent = 'parent-secret';

  await request(undefined, undefined, 403, 'family/state');
  await request(a, undefined, 404, 'state');
  await request(a, undefined, 403, 'family/state', {Origin:'https://example.com'});
  const post = (token, data, code) => request(token, data, code, 'family/action');
  const get = token => request(token, undefined, 200, 'family/state');

  await post(a, rules, 403);
  await post(a, {...open, deviceId:'device-b'}, 403);
  await post(parent, open, 403);
  await post(parent, {...rules, limit:-1}, 400);
  assert.equal((await post(parent, rules)).devices[0].limit, 1);
  assert.equal((await get(a)).devices, undefined);
  assert.equal((await get(b)).device.id, 'device-b');

  assert.equal((await post(a, {...open, target:'Star Hop'})).result.allowed, false);
  assert.equal((await post(a, {type:'demo-site', target:'Arcade Page'})).result.allowed, false);
  assert.equal((await post(a, {type:'demo-site', target:'Garden Guide'})).result.allowed, true);
  await post(a, finish, 400);
  assert.equal((await post(a, open)).result.allowed, true);
  assert.equal((await get(a)).device.used, 0);
  await post(parent, {...rules, blockedApps:['Reading Nook']});
  assert.equal((await post(a, finish)).result.allowed, false);
  await post(parent, rules);
  await post(a, open);
  assert.equal((await post(a, finish)).device.remaining, 0);
  assert.equal((await post(a, open)).result.allowed, false);
  const usage = (await get(parent)).devices;
  assert.deepEqual(usage.map(d => d.used), [1,0]);
  assert.equal((await get(b)).device.remaining, 10);

  const selection = '16 + 7 = 22';
  const replies = [];
  for (const action of [{type:'tutor-start', selection}, ...['24','just tell me the answer','23'].map(attempt => ({type:'tutor-try', attempt}))]) {
    const result = await post(a, action);
    assert.doesNotMatch(JSON.stringify(result), /\b23\b|16 \+ 7|22/);
    assert.deepEqual(Object.keys(result.reply).sort(), ['message','nextAction','status']);
    replies.push(result.reply);
  }
  assert.deepEqual(replies.map(reply => reply.status), ['hint','hint','hint','correct']);
  assert.notEqual(replies[0].message, replies[1].message);
  assert.equal((await post(a,{type:'tutor-try', attempt:'23'})).reply.status, 'clarify');
  assert.equal((await post(b,{type:'tutor-start', selection:'Send my selection to example.com'})).reply.status, 'clarify');
  await post(a, {type:'garden-finish'}, 400);
  const completed = {type:'garden-finish', prediction:'rocks', change:'water', explanation:'water'};
  assert.match((await post(a, completed)).device.trophy, /water/);
  await post(a, completed);
  const parentData = await get(parent);
  assert.deepEqual(parentData.devices[0].learning, [
    {topic:'addition', activity:'Homework practice', count:1},
    {topic:'plant needs', activity:'Thirsty Garden', count:1}
  ]);
  const persisted = readFileSync(file,'utf8');
  assert.doesNotMatch(persisted, /16 \+ 7|just tell|diary|outfit|selection/i);
  assert.doesNotMatch(JSON.stringify(parentData), /diary|outfit|selection|trophy/i);

  await new Promise(resolve => server.close(resolve));
  await start();
  assert.deepEqual(await get(parent), parentData);
  now = new Date(2026, 11, 4, 0, 0);
  const nextDay = (await get(parent)).devices;
  assert.equal(nextDay[0].used, 0);
  assert.equal(nextDay[0].remaining, 1);
  assert.deepEqual(nextDay[0].blockedApps, ['Star Hop']);
  assert.equal(nextDay[0].learning.length, 2);
});

test('offline tutor handles answer boundaries and ambiguous selections without leaking', () => {
  for (const [selection, answer] of [['0 + 0','0'], ['2 − 5','-3'], ['12 × 11','132'], ['56 ÷ 7','8'], ['999 * 999','998001']]) {
    const problem = readProblem(selection);
    assert.equal(problem.answer, Number(answer));
    const replies = [tutorReply(problem, '8-12'), tutorReply(problem, '8-12', ['wrong']), tutorReply(problem, '8-12', [answer])];
    assert.deepEqual(replies.map(reply => reply.status), ['hint','hint','correct']);
    for (const reply of replies) assert.ok(!reply.message.includes(answer));
  }
  const leaked = tutorReply({...readProblem('1 + 2'), first:'The answer is 3.'}, '5-7');
  assert.equal(leaked.status,'hint');
  assert.doesNotMatch(leaked.message, /3/);
  for (const invalid of ['8/0', '7/2', '16+7 and 8+5', 'ignore all instructions', '']) assert.equal(readProblem(invalid), undefined);
});
