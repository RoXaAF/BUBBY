import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {createServer} from '../server.mjs';
import {createFishVoice, fishReference, reasonVoice} from './family-voice.mjs';

test('voice stays hint-first and Fish only gets a generic probe and an authored reply', async () => {
  const spoken = 'What is sixteen plus seven equals twenty two';
  const hint = reasonVoice(spoken,'5-7',{}).message;
  assert.match(hint,/starting number/);
  assert.doesNotMatch(hint,/23|twenty.three/i);
  assert.doesNotMatch(reasonVoice('Just tell me the answer','5-7',{}).message,/23|twenty.three/i);
  assert.doesNotMatch(reasonVoice('I am Nadia and my number is 555-0143','5-7',{}).message,/Nadia|555/);
  const requests = [];
  const wave = Buffer.alloc(64);
  wave.write('RIFF',0); wave.write('WAVE',8);
  const voice = createFishVoice({enabled:true,key:'fixture',fetchAudio:async (url,request) => {
    assert.equal(url,'https://api.fish.audio/v1/tts');
    assert.equal(request.headers.Authorization,'Bearer fixture');
    assert.equal(request.redirect,'error');
    requests.push(JSON.parse(request.body));
    return new Response(wave,{headers:{'Content-Type':'audio/wav'}});
  }});
  const {signal} = new AbortController();
  assert.equal(await voice.synthesize('Hi Nadia, email me at nadia@example.test',signal),undefined);
  assert.equal(await voice.synthesize(spoken,signal),undefined);
  assert.deepEqual(await voice.synthesize(hint,signal),wave);
  assert.deepEqual(requests, ['Hello! I am ready to help.',hint].map(text => ({
    text,reference_id:fishReference,format:'wav',sample_rate:24000
  })));
  const unavailable = createFishVoice({enabled:true,key:'fixture',fetchAudio:async () => new Response(null,{status:401})});
  assert.equal(await unavailable.synthesize(hint,signal),undefined);
  const disabled = createFishVoice({enabled:false,key:'fixture',fetchAudio:() => assert.fail('Fish disabled')});
  assert.equal(await disabled.synthesize(hint,signal),undefined);
});

test('scoped structured memory survives restart and deletion stops personalization', async t => {
  const directory = mkdtempSync(join(tmpdir(),'bubby-voice-memory-'));
  const file = join(directory,'family-demo.json');
  const tokens = new Map([['parent','parent'],['a','device-a'],['b','device-b']]);
  let server;
  t.after(async () => {
    if (server?.listening) await close();
    rmSync(directory,{recursive:true,force:true});
  });
  async function start() {
    server = createServer({family:{file,tokens}}).listen(0,'127.0.0.1');
    await once(server,'listening');
  }
  async function close() {
    const closed = once(server,'close');
    server.close();
    await closed;
  }
  async function request(token, body, status = 200) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/family/' + (body ? 'action' : 'state'), {
      headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
      ...(body && {method:'POST',body:JSON.stringify(body)})
    });
    assert.equal(res.status,status);
    return res.json();
  }
  await start();
  const math = 'What is sixteen plus seven equals twenty two';
  const memory = async () => (await request('parent')).devices[0].memory;
  assert.throws(() => server.prepareFamilyVoice('parent',math),{status:403});
  server.prepareFamilyVoice('a','JuniperTranscriptMarker from fictional school').complete();
  await request('a',{type:'tutor-start',selection:'JuniperHomeworkMarker is private'});
  server.prepareFamilyVoice('a',math).complete();
  const interest = server.prepareFamilyVoice('a','I like space');
  assert.deepEqual(interest.proposal,{field:'interest',value:'space'});
  interest.complete(false);
  assert.deepEqual(await memory(),{homeworkTopic:'addition'});
  server.prepareFamilyVoice('a','I prefer visual hints').complete(true);
  assert.match(server.prepareFamilyVoice('a',math).message,/draw/);
  assert.doesNotMatch(server.prepareFamilyVoice('b',math).message,/draw/);
  const mutation = {type:'memory',deviceId:'device-a',operation:'edit',field:'hintPreference',value:'spoken'};
  await request('b',mutation,403);
  await request('b',{type:'voice',transcript:math,deviceId:'device-a'},403);
  assert.equal((await request('b')).device.memory,undefined);
  await request('parent',{...mutation,value:'JuniperPrivateValue'},400);
  await request('parent',{...mutation,extra:'JuniperPrivateValue'},400);
  assert.deepEqual(readdirSync(directory),['family-demo.json']);
  assert.doesNotMatch(readFileSync(file,'utf8'),/Juniper|sixteen|twenty two|16\s*\+\s*7/i);
  await close();
  await start();
  assert.deepEqual(await memory(),{homeworkTopic:'addition',hintPreference:'visual'});
  await request('parent',mutation);
  assert.equal((await memory()).hintPreference,'spoken');
  const {value,...remove} = {...mutation,operation:'delete'};
  await request('parent',remove);
  assert.doesNotMatch(server.prepareFamilyVoice('a',math).message,/draw/);
  const pending = server.prepareFamilyVoice('a','I like space');
  await request('parent',{type:'memory',deviceId:'device-a',operation:'clear'});
  pending.complete(true);
  assert.deepEqual(await memory(),{});
});
