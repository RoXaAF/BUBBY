import {renderDiary} from './kids-diary.js';
import {mountRoomMascot} from './kids-mascot.js';
import {renderAchievements, renderLearningJournal} from './kids-achievements.js';
import {applyWardrobe, renderWardrobe} from './kids-wardrobe.js';
import {practice, practiceCards} from './practice.js';
import {startGarden} from './garden.js';
import {setCottageForBand, showCottageRooms} from './cottage.js';
import {setupCottagePreview} from './cottage-variants.js';
import {revealThroughTrees, setupHouseArrival} from './arrival.js';
import {startLoadingScreen} from './loading.js';
import {trackOverlayBounds} from './overlay.js';
import {parents} from './parents.js';
const $=id=>document.getElementById(id), panel=$('panel'),modal=$('modal'),overlay=new URLSearchParams(location.search).get('overlay')==='1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,view='studio',toastTimer,speechId=0,recognizer,parentView=false,gardenAmount=5,lastCottageRoom;
const roomMascot=mountRoomMascot(document.querySelector('.kr-scene'));
let outfitChanged=false, unmountRoomModel, unmountRoomPanel;
function mountKidsModel(host){
 let disposed=false, cleanup;
 import('./kids-mascot-3d.js').then(module=>{
  if(!disposed)cleanup=module.mountKidsModel(host);
 }).catch(()=>{
  if(!disposed){
   const status=document.createElement('span');
   status.className='kr-model-status';
   status.textContent='3D BUBBY is unavailable on this device.';
   host.replaceChildren(status);
  }
 });
 return ()=>{disposed=true;cleanup?.();host.replaceChildren()};
}
const settings={mode:localStorage.getItem('bubby-mode')||'visible',reduce:localStorage.getItem('bubby-reduce')==='true',thinking:false};
const layoutPreviewRooms=overlay?null:setupCottagePreview(document.querySelector('.cottage'));
const arriveAtHouse=overlay||layoutPreviewRooms?null:setupHouseArrival(document.querySelector('.cottage-stage'));
function notify(msg){$('notice').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').textContent='',4500)}
async function api(type,data={}){const r=await fetch(type?'/api/action':'/api/state',type?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,...data})}:{cache:'no-store'});const result=await r.json();if(!r.ok)throw Error(result.error||'Please try again.');state=result.state;return result}
const open=(title,html)=>{unmountRoomPanel?.();unmountRoomPanel=undefined;modal.classList.remove('kr-dialog');delete modal.dataset.krScene;stopSpeech();recognizer?.abort();$('modalTitle').textContent=title;panel.innerHTML=html;if(!modal.open)modal.showModal()};
$('close').onclick=()=>modal.close();modal.onclose=()=>{if(!modal.open){recognizer?.abort();stopSpeech();unmountRoomPanel?.();unmountRoomPanel=undefined;panel.replaceChildren();if(outfitChanged&&view==='room')roomMascot.react('wardrobe');outfitChanged=false}};
window.addEventListener('unhandledrejection',e=>{notify(e.reason?.message||'Could not connect to the studio.');e.preventDefault()});
let cloudTimer;
function stopSpeech(){
 ++speechId;
 clearTimeout(cloudTimer);
 window.speechSynthesis?.cancel();
 $('cloud').hidden=true;
 $('cloud').textContent='';
 settings.thinking=false;
}
function speak(text,{bubble=true}={}){
 stopSpeech();
 const id=speechId;
 if(bubble){
  $('cloud').textContent=text;
  $('cloud').hidden=false;
 }
 settings.thinking=true;
 function finish(delay){
  if(id!==speechId)return;
  clearTimeout(cloudTimer);
  cloudTimer=setTimeout(()=>{if(id===speechId)stopSpeech()},delay);
 }
 finish(settings.mode==='quiet'||!window.speechSynthesis?4500:60000);
 if(settings.mode==='quiet'||!window.speechSynthesis)return;
 const utterance=new SpeechSynthesisUtterance(text);
 utterance.lang='en-US';
 utterance.onend=utterance.onerror=()=>finish(2500);
 window.speechSynthesis.speak(utterance);
}
const games=[
 ['count','Count the garden','Tap and count garden friends.','🐝🌼','#fae8aa'],
 ['sort','Color baskets','Sort berries by color.','🫐🍓','#e5d9f3'],
 ['game','Star trail','Follow a three-step counting game.','🌟✨','#cfe6f2'],
 ['add','Grow a garden','Plant a few more flowers.','🌷🌱','#f5dbca'],
 ['remove','Berry picnic','Take berries from the basket.','🍓🧺','#ebdbdf'],
 ['match','Find a pair','Match the garden friends.','🐌🐌','#dbeac7']];
function cards(){
 const practiceMode=state.profile.band==='8-12';
 const activities=practiceMode?practiceCards:games;
 $('cards').innerHTML=activities.map(([id,title,desc,art,color])=>`
  <button class="card" data-game="${id}">
    <div class="art${practiceMode?'':' storybook-card-art'}" style="--tint:${color}" aria-hidden="true">${practiceMode?`<strong>${art}</strong>`:`<img src="/assets/activity-${id}.webp" alt="">`}</div>
    <div class="cardtext"><h3>${title}</h3><p>${desc}</p><span aria-hidden="true">Play →</span></div>
  </button>`).join('');
}
function openActivity(id){
 if(state.profile.band==='8-12')practice(id,open,api);
 else if(id==='count')game(id,5);
 else game(id);
}
$('cards').onclick=e=>{const id=e.target.closest('[data-game]')?.dataset.game;if(id)openActivity(id)};
function game(type,count=3,amount=1){
 if(type==='count'&&!overlay){
  gardenAmount=count;
  if(modal.open)modal.close();
  if(location.hash==='#garden')showGarden();
  else location.hash='garden';
  return;
 }
 const title=games.find(entry=>entry[0]===type)?.[1] || 'Garden practice';
 const emblem=games.some(entry=>entry[0]===type)?'<img class="activity-crest" src="/assets/activity-'+type+'.webp" alt="">':'';
 open(title,emblem+'<iframe id="gameBoard"></iframe><output id="gameSave" role="status"></output>');
 const frame=$('gameBoard');
 frame.title=title;
 frame.src='/bubby-games.html?'+new URLSearchParams({studio:'1',type,count,amount});
}
window.addEventListener('message',async event=>{
 const frame=$('gameBoard');
 if(!frame || !modal.open || event.origin!==location.origin || event.source!==frame.contentWindow)return;
 const data=event.data;
 if(Number.isFinite(data?.bubbyHeight))frame.style.height=Math.min(900,Math.max(80,data.bubbyHeight))+'px';
 if(data?.bubbyClose)modal.close();
 if(games.some(entry=>entry[0]===data?.bubbyPractice)){
  try{await api('practice',{topic:data.bubbyPractice,outcome:'correct',minutes:0})}
  catch{if(frame.isConnected)$('gameSave').textContent='Progress could not be saved.'}
 }
});
function mountTutor(root, inline = false) {
  root.replaceChildren($('tutor-template').content.cloneNode(true));
  const form = root.querySelector('[data-question]');
  const message = form.elements.message;
  const submit = form.querySelector('[type="submit"]');
  const mic = root.querySelector('[data-mic]');
  const voice = root.querySelector('[data-voice-state]');
  const replyCard = root.querySelector('[data-reply-card]');
  const text = root.querySelector('[data-reply]');
  const pose = root.querySelector('[data-pose]');
  const next = root.querySelector('[data-next]');
  const prompts = root.querySelector('[data-prompts]');
  const active = () => form.isConnected && (inline ? view === 'studio' && !$('welcome-panel').hidden && !modal.open : modal.open);
  if (!inline) prompts.hidden = true;

  function nextActivity(label, run) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice';
    button.textContent = label;
    button.onclick = run;
    next.append(button);
  }

  prompts.onclick = event => {
    const prompt = event.target.closest('[data-prompt]');
    if (prompt && !submit.disabled) {
      message.value = prompt.textContent;
      message.focus();
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const question = message.value.trim();
    if (!question || submit.disabled || !state) return;
    recognizer?.abort();
    stopSpeech();
    settings.thinking = true;
    const band = state.profile.band;
    submit.disabled = true;
    voice.textContent = '';
    replyCard.hidden = false;
    pose.src = '/assets/bubby-pose-think.webp';
    text.textContent = 'Bubby is thinking…';
    next.replaceChildren();

    try {
      const {reply} = await api('tutor', {text: question, band});
      if (!form.isConnected) return;
      text.textContent = reply.text;
      if (message.value.trim() === question) message.value = '';
      if (active()) speak(reply.text, {bubble: !inline});
      if (band === '8-12') {
        const topic = /subtract|count back/i.test(reply.text) ? 'subtraction' :
          /equal groups|multiply/i.test(reply.text) ? 'multiplication' :
          /share equally/i.test(reply.text) ? 'division' : 'addition';
        nextActivity('Try a practice problem', () => practice(topic, open, api));
      }
      const activity = reply.activity;
      if (activity) {
        nextActivity(activity.type === 'count' ? 'Count the garden' : 'Try it together →',
          () => game(activity.type, activity.count, activity.amount ?? 1));
      }
    } catch (error) {
      if (form.isConnected) text.textContent = error.message;
    } finally {
      if (form.isConnected) {
        submit.disabled = false;
        pose.src = '/assets/bubby-pose-idle.webp';
        if (active() && $('cloud').hidden) settings.thinking = false;
      }
    }
  };

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let capture;
  function startSpeech() {
    if (recognizer || !active()) return;
    if (!Recognition || !('processLocally' in Recognition.prototype)) {
      voice.textContent = 'On-device voice input is unavailable. You can type your question.';
      return;
    }
    const rec = new Recognition();
    recognizer = capture = rec;
    rec.processLocally = true;
    rec.lang = 'en-US';
    rec.onresult = event => {
      if (active()) message.value = event.results[0][0].transcript;
    };
    rec.onerror = () => {
      if (active()) voice.textContent = 'Could not hear you. Try again or type your question.';
    };
    rec.onend = () => {
      if (recognizer === rec) recognizer = null;
      if (capture === rec) capture = null;
      if (active() && voice.textContent.startsWith('Listening')) {
        voice.textContent = 'Review your words, then choose Ask Bubby.';
      }
    };
    try {
      rec.start();
      voice.textContent = 'Listening on this device. Release to finish.';
    } catch {
      recognizer = capture = null;
      voice.textContent = 'Microphone unavailable. You can type your question.';
    }
  }
  mic.onpointerdown = event => {
    mic.setPointerCapture(event.pointerId);
    startSpeech();
  };
  mic.onpointerup = () => capture?.stop();
  mic.onpointercancel = () => capture?.abort();
  mic.onkeydown = event => {
    if ([' ', 'Enter'].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) startSpeech();
    }
  };
  mic.onkeyup = event => {
    if ([' ', 'Enter'].includes(event.key)) capture?.stop();
  };
  return message;
}

function tutor() {
  if (view === 'studio' && !overlay) {
    $('welcome-panel').hidden = false;
    $('cottage-door').setAttribute('aria-expanded', 'true');
    $('meadow-tutor').querySelector('textarea').focus();
    return;
  }
  open('Ask Bubby', '');
  mountTutor(panel).focus();
}
function closeCottageTutor(restoreFocus=false){
 if($('welcome-panel').hidden)return;
 $('welcome-panel').hidden=true;
 $('cottage-door').setAttribute('aria-expanded','false');
 recognizer?.abort();
 stopSpeech();
 if(restoreFocus)$('cottage-door').focus();
}
function setCottageMenu(expanded,restoreFocus=false){
 document.body.classList.toggle('cottage-menu-open',expanded);
 $('cottage-menu').setAttribute('aria-expanded',String(expanded));
 if(expanded)$('app-menu').querySelector('nav button').focus();
 if(restoreFocus)$('cottage-menu').focus();
}
function apply(){document.body.dataset.mode=settings.mode;document.body.dataset.reduceMotion=String(settings.reduce);document.body.classList.toggle('tucked',settings.mode==='tucked');document.body.classList.toggle('hiddenpet',settings.mode==='hidden');$('restore').parentElement.hidden=settings.mode!=='hidden';localStorage.setItem('bubby-mode',settings.mode);localStorage.setItem('bubby-reduce',settings.reduce)}
function preferences(){open('Companion settings','<label>Bubby mode<select id="mode">'+['visible','tucked','quiet','hidden'].map(m=>'<option>'+m+'</option>').join('')+'</select></label><label><span><input type="checkbox" id="reduce"> Reduce motion</span></label><button class="primary" id="save">Save settings</button>');$('mode').value=settings.mode;$('reduce').checked=settings.reduce;$('save').onclick=()=>{settings.mode=$('mode').value;settings.reduce=$('reduce').checked;if(settings.mode==='quiet'||settings.mode==='hidden')stopSpeech();apply();modal.close()}}
function profile(){open('Learner profile','<form id="pf"><p class="muted">Use a nickname on this shared device. Practice history stores daily totals. Questions and recordings are never saved.</p><label>Nickname<input id="name" maxlength="40" required></label><label>Age band<select id="band"><option value="5-7">5 to 7 years</option><option value="8-12">8 to 12 years</option></select></label><button class="primary">Save profile</button></form>');$('name').value=state.profile.name;$('band').value=state.profile.band;$('pf').onsubmit=async e=>{e.preventDefault();await api('profile',{name:$('name').value,band:$('band').value});modal.close();render()}}
function render(){
 if(!state)return;
 const label={studio:'Learning studio',activities:'Activities',progress:'My progress',parents:'Parent dashboard',garden:'Count the garden',room:'My room'}[view];
 const houseHome=view==='studio'&&!overlay;
 $('crumb').innerHTML='My space　/　<b>'+label+'</b>';
 $('profile').textContent='✿　'+state.profile.name;
 $('studio').querySelector('.welcome h2').textContent=state.profile.name==='Learner'?'Hello, friend!':'Hello, '+state.profile.name+'!';
 document.body.classList.toggle('house-home',houseHome);
 document.body.classList.toggle('floatpet',!['studio','garden','room'].includes(view)&&!overlay);
 $('studio').hidden=['garden','room'].includes(view);
 $('kids-room').hidden=view!=='room';
 $('garden').hidden=view!=='garden';
 $('activitySection').hidden=view!=='activities';
 $('all').hidden=true;
 $('other').hidden=['studio','activities','garden','room'].includes(view);
 document.querySelectorAll('[data-view]').forEach(button=>{
  const active=button.dataset.view===(view==='garden'?'studio':view);
  button.classList.toggle('active',active);
  if(active)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 });
 if(houseHome){
  if(!layoutPreviewRooms)setCottageForBand($('cottage-rooms').closest('.cottage'),state.profile.band);
  $('studio').querySelector('h1').textContent=!layoutPreviewRooms&&state.profile.band==='8-12'
   ?'Bubby’s math workshop':'Bubby’s activity house';
  showCottageRooms($('cottage-rooms'),state.profile.band==='8-12'?practiceCards:games,id=>{
   lastCottageRoom=id;
   openActivity(id);
  });
  layoutPreviewRooms?.();
 }
 if(view==='activities')cards();
 if(view!=='parents'){parentView=false;$('other').onclick=null;$('other').replaceChildren()}
 if(view==='parents'&&!parentView){
  $('other').innerHTML='<h1>Parent dashboard</h1><section class="box"><h2>Family controls</h2><p>Switch to the parent view to manage device rules and time requests on this local demo.</p><button class="choice" id="enterParent">Enter parent demo</button></section>';
  $('enterParent').onclick=()=>{parentView=true;render()};
 }
 if(view==='parents'&&parentView)parents($('other'),state,api,render,open,esc,notify);
 if(view==='progress'){$('other').innerHTML='<h1>My progress</h1><div class="box"><h2>Practice journal</h2><p class="muted">Daily practice totals. Your questions and recordings are never stored.</p>'+ (state.learning.length?state.learning.map(l=>'<p>'+esc(l.topic)+' · '+esc(l.outcome)+' · '+Number(l.count||1)+' × · '+esc(l.at.slice(0,10))+'</p>').join(''):'<p>Finish a garden activity to start your journal.</p>')+'</div><button class="choice" id="extraTime">Request more time</button>';$('extraTime').onclick=requestTime}}
function requestTime(){
 open('Request more time','<form id="requestTime"><label>Device<select name="deviceId"></select></label><label>Extra minutes<input type="number" name="minutes" min="1" max="1440" value="10" required></label><button class="primary">Send request</button><output aria-live="polite"></output></form>');
 const form=$('requestTime');
 for(const device of state.devices)form.deviceId.add(new Option(device.name,device.id));
 form.onsubmit=async event=>{
  event.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{await api('request',{deviceId:form.deviceId.value,minutes:Number(form.minutes.value)});if(form.isConnected){modal.close();notify('Request sent to the parent dashboard.')}}
  catch(error){form.querySelector('output').textContent=error.message;button.disabled=false}
 };
}
function showGarden(){
 startGarden($('garden'),{
  amount:gardenAmount,
  save:()=>api('practice',{topic:'count',outcome:'correct',minutes:0}),
  back:()=>location.hash='studio'
 });
 $('garden-title').focus();
}
function navigate(){
 const previous=view;
 const route=location.hash.slice(1);
 const routes=overlay?['activities','parents','progress']:['activities','parents','progress','garden','room'];
 view=routes.includes(route)?route:'studio';
 if(view!==previous){if(modal.open)modal.close();stopSpeech();recognizer?.abort();setCottageMenu(false);closeCottageTutor()}
 render();
 if(view==='garden'&&previous!=='garden')showGarden();
 if(view==='room'&&previous!=='room'){unmountRoomModel=mountKidsModel(document.querySelector('.kr-room-model'));roomMascot.reset();$('kr-room-title').focus();roomMascot.react('hello')}
 if(previous==='room'&&view!=='room'){unmountRoomModel?.();unmountRoomModel=undefined}
 if(previous==='room'&&view==='studio')$('kr-room-link').focus();
 if(previous==='garden'&&view!=='garden'){
  $('garden').replaceChildren();
  if(view==='studio')($('cottage-rooms').querySelector('[data-room="'+lastCottageRoom+'"]')||$('cottage-door')).focus();
 }
}
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{
 if(button.dataset.view==='studio'&&view==='studio'){
  setCottageMenu(false);
  $('studio').querySelector('h1').focus();
 }
 location.hash=button.dataset.view;
});
onhashchange=navigate;
$('profile').onclick=profile;
const roomPanels={
 diary:['My diary',renderDiary],
 achievements:['Achievement wall',target=>renderAchievements(target,state.learning)],
 wardrobe:['Wardrobe',target=>renderWardrobe(target,undefined,()=>{outfitChanged=true},mountKidsModel)],
 journal:['Learning journal',target=>renderLearningJournal(target,state.learning)]
};
for(const trigger of document.querySelectorAll('[data-kr-open]')){
 trigger.addEventListener('click',()=>{
  if(!state||overlay||view!=='room')return;
  const [title,renderPanel]=roomPanels[trigger.dataset.krOpen];
  open(title,'');
  modal.classList.add('kr-dialog');
  modal.dataset.krScene=trigger.dataset.krOpen;
  unmountRoomPanel=renderPanel(panel);
  $('close').focus();
 });
}
$('mascot').onclick=tutor;
$('cottage-door').onclick=()=>{
 lastCottageRoom=undefined;
 if($('welcome-panel').hidden)tutor();
 else closeCottageTutor(true);
};
$('cottage-tutor-close').onclick=()=>closeCottageTutor(true);
$('cottage-menu').onclick=()=>setCottageMenu($('cottage-menu').getAttribute('aria-expanded')!=='true');
$('settings').onclick=()=>{setCottageMenu(false);preferences()};
$('petmenu').onclick=preferences;
$('restore').onclick=()=>{settings.mode='visible';apply()};
$('app-menu').querySelector('.brand').onclick=()=>setCottageMenu(false);
document.addEventListener('click',event=>{
 if(document.body.classList.contains('cottage-menu-open')&&!event.target.closest('#cottage-menu,#app-menu'))setCottageMenu(false);
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&document.body.classList.contains('cottage-menu-open')){
  event.preventDefault();
  setCottageMenu(false,true);
 }
});
window.addEventListener('storage',e=>{
 if(e.key==='bubby.room.look.v1'||e.key==='bubby.room.outfit.v1'||e.key===null)applyWardrobe({reload:true});
 if(e.key==='bubby-mode'||e.key==='bubby-reduce'){
  settings.mode=localStorage.getItem('bubby-mode')||'visible';settings.reduce=localStorage.getItem('bubby-reduce')==='true';
  if(settings.mode==='quiet'||settings.mode==='hidden')stopSpeech();
  apply();
 }
});
if(overlay)trackOverlayBounds(modal,[$('mascot'),$('petmenu'),$('restore')]);
document.documentElement.classList.toggle('overlay',overlay);mountTutor($('meadow-tutor'),true);apply();applyWardrobe();setInterval(()=>{if(settings.mode==='tucked'&&!settings.reduce&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.body.classList.add('peek');setTimeout(()=>document.body.classList.remove('peek'),2000)}},25000);
import('./companion.js').then(m=>m.companion($('mascot'),settings)).catch(()=>{$('mascot').title='Sprite mode: 3D rendering is unavailable.'});
const openingHouse=Boolean(arriveAtHouse)&&['','#studio'].includes(location.hash);
const finishLoading=overlay?null:startLoadingScreen(settings.reduce);
try{
 await api();navigate();
 const transition=openingHouse&&view==='studio'&&settings.mode!=='hidden'
  ? hide=>revealThroughTrees(()=>{
     hide();
     if(view==='studio')return arriveAtHouse();
   })
  : undefined;
 await finishLoading?.({transition});
 document.body.classList.add('studio-ready');
}catch(error){
 await finishLoading?.({completeWalk:false});
 notify(error.message);
}
