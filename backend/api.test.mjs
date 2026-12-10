import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createServer} from '../server.mjs';
import {initial,policy} from './model.mjs';

test('HTTP contract, isolation, offline acknowledgement, grants and private aggregates',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bubby-api-'));
  const file=path.join(dir,'demo.json');
  const s=createServer({file});
  await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(r=>s.close(r));fs.rmSync(file,{force:true});fs.rmdirSync(dir)});
  const base='http://127.0.0.1:'+s.address().port;
  const get=async route=>(await fetch(base+route)).json();
  async function post(type,data={},status=200){
    const res=await fetch(base+'/api/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type,...data})});
    assert.equal(res.status,status);return res.json();
  }
  const windows={deviceId:'windows'};
  const rule={...windows,budget:2,blockedApps:['game'],blockedSites:['play.test'],allowedSites:['school.play.test'],downtimeStart:'00:00',downtimeEnd:'00:00'};
  assert.equal((await get('/api/state')).state.devices.length,2);
  const readerPolicy=host=>get('/api/policy?deviceId=android&kind=site&target='+encodeURIComponent(host));
  await post('rules',{...rule,deviceId:'android',budget:0});
  assert.equal((await readerPolicy('play.test')).allowed,false);
  assert.equal((await readerPolicy('class.school.play.test')).reason,'school');
  assert.equal((await readerPolicy('other.test')).reason,'unrestricted');
  await post('unpair',{deviceId:'android'});
  assert.equal((await readerPolicy('play.test')).reason,'unpaired');
  await post('rules',rule);
  await Promise.all([post('use',{...windows,minutes:1}),post('use',{...windows,minutes:1})]);
  const decide=target=>get('/api/policy?deviceId=windows&target='+target);
  assert.equal((await decide('play.test')).allowed,false);
  assert.equal((await decide('class.school.play.test')).allowed,true);
  assert.equal((await decide('evilplay.test')).allowed,true);
  await post('online',{...windows,online:false});
  assert.equal((await post('rules',{...rule,budget:3})).state.devices[0].pending,true);
  assert.equal((await decide('play.test')).allowed,false);
  await post('online',{...windows,online:true});
  assert.equal((await decide('play.test')).allowed,true);
  const requestId=(await post('request',{...windows,minutes:5})).state.requests[0].id;
  await post('grant',{...windows,minutes:4,requestId});
  await post('grant',{...windows,minutes:4,requestId},400);
  assert.equal((await decide('play.test')).remaining,5);
  await post('override',windows);
  assert.equal((await decide('play.test')).reason,'recovery');
  await post('unpair',windows);
  const {code}=await post('pairingCode',windows);
  await post('pair',{...windows,code});await post('pair',{...windows,code},400);
  await post('profile',{band:'8-12',name:'River'});
  assert.match((await post('tutor',{text:'private phrase 12 plus 5'})).reply.text,/example/);
  assert.equal((await post('tutor',{text:'sort',band:'5-7'})).reply.activity.type,'sort');
  for(let i=0;i<2;i++)await post('practice',{topic:'private phrase',outcome:'private phrase',minutes:2});
  const persisted=JSON.parse(fs.readFileSync(file));
  assert.equal(persisted.learning.length,1);assert.equal(persisted.learning[0].minutes,4);
  assert.equal(persisted.devices[1].used,0);
  assert.ok(!JSON.stringify(persisted).includes('private phrase'));
  assert.deepEqual((await post('clearHistory')).state.learning,[]);
  await post('rules',{...rule,downtimeEnd:'27:00'},400);
  await post('use',{...windows,minutes:-1},400);
  assert.equal((await post('reset')).state.extensions.length,0);
  for(const route of ['/assets/BUBBY%20MODEL.glb','/assets/BUBBY.glb','/vendor/three/build/three.module.js']){
    assert.equal((await fetch(base+route,{method:'HEAD'})).status,200);
  }
  assert.equal((await fetch(base+'/backend/model.mjs')).status,404);
  const page=await fetch(base+'/website/');
  assert.equal(page.status,200);
  assert.match(await page.text(),/quiet companion/);
  assert.equal((await fetch(base+'/website/bubby.webp')).status,200);
  assert.equal((await fetch(base+'/website/%2e%2e%2fserver.mjs')).status,400);
});

test('overnight downtime boundaries and next-day budget',()=>{
  const now=new Date(2026,1,4,20,0);
  const state=initial(now), d=state.devices[0];
  d.used=d.budget;d.blockedSites=['play.test'];
  const at=(date,hour)=>policy(state,'windows','play.test','site',new Date(2026,1,date,hour)).reason;
  assert.equal(at(4,20),'downtime');assert.equal(at(5,6),'downtime');assert.equal(at(5,7),'available');
});
