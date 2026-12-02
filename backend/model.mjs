import {randomUUID, randomInt} from 'node:crypto';

export function check(condition, message) {
  if (!condition) throw Object.assign(new Error(message), {status:400});
}
const day = date => date.toLocaleDateString('en-CA');
const clock = date => date.toTimeString().slice(0,5);
function minutes(n, min=1) {
  check(Number.isInteger(n) && n>=min && n<=1440,'Expected whole minutes up to 1440');
  return n;
}
function band(value) {
  const b = String(value).replace(/[–?]/g,'-');
  check(['5-7','8-12'].includes(b),'Unknown age band');
  return b;
}
function list(v) {
  check(Array.isArray(v) && v.length<=100 && v.every(x=>typeof x==='string' && x.trim() && x.length<=255),'Invalid rule list');
  return [...new Set(v.map(x=>x.trim().toLowerCase()))];
}
function hostname(s) {
  try {return new URL(s.includes('://')?s:'https://'+s).hostname.toLowerCase().replace(/\.$/,'')} catch {return ''}
}
export function initial(now=new Date()) {
  return {simulation:true,profile:{name:'Learner',band:'5-7'},devices:['windows','android'].map((id,i)=>({
    id,name:i?'Android tablet':'Windows PC',platform:i?'Android':'Windows',browser:i?'BUBBY companion WebView':'BUBBY supervised browser',
    budget:i?30:45,used:0,online:true,paired:true,pending:false,lastSeen:now.toISOString(),
    blockedApps:i?[]:['bubby demo game'],blockedSites:[],allowedSites:[],downtimeStart:'20:00',downtimeEnd:'07:00',usageDay:day(now)
  })),requests:[],extensions:[],learning:[]};
}
export function roll(state,now) {
  for(const d of state.devices) if(d.usageDay!==day(now)){d.used=0;d.usageDay=day(now)}
}
export function policy(state,id,target,kind,now=new Date()) {
  const device=state.devices.find(d=>d.id===id);
  check(device,'Unknown device');
  const extra=state.extensions.filter(e=>e.deviceId===id && day(new Date(e.at))===day(now)).reduce((sum,e)=>sum+e.minutes,0);
  const remaining=Math.max(0,(device.appliedRules?.budget??device.budget)+extra-(device.usageDay===day(now)?device.used:0));
  if(!target)return {device,remaining,simulation:true};
  const rules=device.appliedRules??device;
  const host=hostname(target);
  const matches=entries=>entries.some(entry=>{const h=hostname(entry);return h && (host===h||host.endsWith('.'+h))});
  const school=kind!=='app' && matches(rules.allowedSites);
  const selected=kind==='app'?rules.blockedApps.includes(target.toLowerCase()):matches(rules.blockedSites);
  const t=clock(now), start=rules.downtimeStart,end=rules.downtimeEnd;
  const downtime=start>end?t>=start||t<end:t>=start&&t<end;
  const reason=!device.paired?'unpaired':school?'school':!selected?'unrestricted':Date.parse(device.overrideUntil)>now.getTime()?'recovery':downtime?'downtime':remaining===0?'budget':'available';
  return {allowed:!['downtime','budget'].includes(reason),reason,remaining,simulation:true};
}
function reply(text,b) {
  check(typeof text==='string' && text.trim() && text.length<=2000,'Enter a short question');
  const m=text.match(/(\d{1,3})\s*(plus|minus|times|divided by|[+*/×÷x-])\s*(\d{1,3})/i);
  if(b==='8-12' && m){
    const op=m[2].toLowerCase();
    const hint=['plus','+'].includes(op)?'Split the second number into easy parts. For example, 16 + 7 = 16 + 4 + 3 = 23.':['minus','-'].includes(op)?'Count back in steps. For example, 32 - 5 = 32 - 2 - 3 = 27.':['times','*','×','x'].includes(op)?'Make equal groups. For example, 3 times 4 is 4 + 4 + 4 = 12.':'Share equally. For example, 18 shared among 3 groups gives 6 per group.';
    return {text:hint+' How would you start your problem?'};
  }
  if(b==='5-7' && (m||/count|add|remove|subtract|sort|match|game/i.test(text))){
    const type=/sort/i.test(text)?'sort':/match/i.test(text)?'match':/game/i.test(text)?'game':/remove|subtract|minus|-/i.test(text)?'remove':/add|plus|\+/i.test(text)?'add':'count';
    const count=Math.min(10,Number(m?.[1]??text.match(/\d+/)?.[0]??3));
    return {text:({sort:'Group the objects by color.',match:'Find two objects that look alike.',game:'Count the stars, then add one more.',count:'Tap each object once and count aloud.',add:'Start with your objects, then add more and count again.',remove:'Take objects away, then count what is left.'})[type],activity:{type,count,amount:Math.min(10,Number(m?.[3]??1))}};
  }
  if(/triangle/i.test(text))return {text:'A triangle has three straight sides and three corners.'};
  if(/rain/i.test(text))return {text:'Rain falls when water droplets in clouds grow heavy enough to fall.'};
  if(/sky.*blue/i.test(text))return {text:'Air scatters blue light from the Sun across the sky.'};
  return {text:'My local lessons cover counting, shapes, and arithmetic. Try a question like “What is a triangle?”'};
}
export function action(state,a,codes,now=new Date()) {
  const at=now.toISOString();
  check(a && typeof a==='object','Expected an action');
  if(a.type==='tutor')return {reply:reply(a.text,band(a.band??state.profile.band))};
  if(a.type==='profile'){
    check(typeof a.name==='string' && a.name.trim() && a.name.length<=50,'Invalid name');
    state.profile={name:a.name.trim(),band:band(a.band)};return {};
  }
  if(a.type==='reset'){Object.assign(state,initial(now));codes.clear();return {}}
  if(a.type==='clearHistory'){state.learning=[];return {}}
  if(a.type==='practice'){
    const topic=['counting','addition','subtraction','sorting','matching','multiplication','division','fractions','shapes','math','count','add','remove','sort','match','game'].find(t=>t===String(a.topic).toLowerCase())??'math';
    const outcome=['correct','completed','practiced','assisted','retry','incorrect'].includes(a.outcome)?a.outcome:'practiced';
    const n=minutes(a.minutes,0);
    let row=state.learning.find(r=>r.topic===topic&&r.outcome===outcome&&day(new Date(r.at))===day(now));
    if(!row){row={topic,outcome,at,minutes:0,count:0};state.learning.push(row)}
    row.minutes+=n;row.count++;return {};
  }
  const d=state.devices.find(x=>x.id===a.deviceId);
  check(d,'Unknown device');
  switch(a.type){
    case 'rules': {
      const fields={budget:minutes(a.budget,0)};
      for(const k of ['blockedSites','allowedSites','blockedApps'])fields[k]=list(a[k]);
      for(const k of ['downtimeStart','downtimeEnd']){
        check(typeof a[k]==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(a[k]),'Invalid time');fields[k]=a[k];
      }
      if(!d.online||!d.paired)d.appliedRules??=Object.fromEntries(Object.keys(fields).map(k=>[k,d[k]]));
      Object.assign(d,fields);d.pending=!d.online||!d.paired;break;
    }
    case 'use':d.used+=minutes(a.minutes);break;
    case 'online':check(typeof a.online==='boolean','Expected online flag');d.online=a.online;break;
    case 'request':state.requests.push({id:randomUUID(),deviceId:d.id,minutes:minutes(a.minutes),at,status:'pending'});break;
    case 'grant':{
      const n=minutes(a.minutes);
      if(a.requestId!==undefined){
        const r=state.requests.find(r=>r.id===a.requestId&&r.deviceId===d.id);
        check(r?.status==='pending','Request unavailable');r.status='granted';
      }
      state.extensions.push({deviceId:d.id,minutes:n,at});break;
    }
    case 'override':d.overrideUntil=new Date(+now+15*60000).toISOString();break;
    case 'pairingCode':{
      const code=String(randomInt(100000,1000000));codes.set(d.id,{code,expires:+now+300000});return {code};
    }
    case 'pair':{
      const issued=codes.get(d.id);check(issued && issued.expires>+now && issued.code===String(a.code),'Invalid or expired code');
      codes.delete(d.id);d.paired=true;d.online=true;break;
    }
    case 'unpair':codes.delete(d.id);d.paired=false;d.online=false;break;
    default:check(false,'Unknown action');
  }
  if(d.online && d.paired){d.pending=false;delete d.appliedRules;d.lastSeen=at}
  return {};
}
