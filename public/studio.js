import {meadow} from './meadow.js';
import {practice, practiceCards} from './practice.js';
import {trackOverlayBounds} from './overlay.js';
import {parents} from './parents.js';
const $=id=>document.getElementById(id), panel=$('panel'),modal=$('modal'),overlay=new URLSearchParams(location.search).get('overlay')==='1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,view='studio',toastTimer,speechId=0,recognizer,turn=0,parentView=false;
const settings={mode:localStorage.getItem('bubby-mode')||'visible',reduce:localStorage.getItem('bubby-reduce')==='true',thinking:false};
function notify(msg){$('notice').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').textContent='',4500)}
async function api(type,data={}){const r=await fetch(type?'/api/action':'/api/state',type?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,...data})}:{cache:'no-store'});const result=await r.json();if(!r.ok)throw Error(result.error||'Please try again.');state=result.state;return result}
const open=(title,html)=>{turn++;stopSpeech();recognizer?.abort();$('modalTitle').textContent=title;panel.innerHTML=html;if(!modal.open)modal.showModal()};
$('close').onclick=()=>modal.close();modal.onclose=()=>{turn++;recognizer?.abort();stopSpeech();panel.replaceChildren()};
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
function speak(text){
 stopSpeech();
 const id=speechId;
 $('cloud').textContent=text;
 $('cloud').hidden=false;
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
function cards(){const activities=state.profile.band==='8-12'?practiceCards:games;const list=view==='studio'?activities.slice(0,3):activities;$('cards').innerHTML=list.map(([id,title,desc,art,color],i)=>'<button class="card" data-game="'+id+'"><div class="art" style="--tint:'+color+'"><em>0'+(i+1)+'</em><strong aria-hidden="true">'+art+'</strong></div><div class="cardtext"><h3>'+title+' <span>↗</span></h3><p>'+desc+'</p></div></button>').join('')}
$('cards').onclick=e=>{const id=e.target.closest('[data-game]')?.dataset.game;if(id){if(state.profile.band==='8-12')practice(id,open,api);else game(id)}};
function game(type,count=3,amount=1){
 const title=games.find(entry=>entry[0]===type)?.[1] || 'Garden practice';
 open(title,'<iframe id="gameBoard"></iframe><output id="gameSave" role="status"></output>');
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
function tutor(){open('Ask Bubby','<div class="reply" id="reply" aria-live="polite">What are you curious about?</div><form id="question"><label>Your question<textarea autofocus required maxlength="500" id="message" placeholder="What is a triangle?"></textarea></label><div class="row"><button class="primary">Ask Bubby</button><button type="button" class="choice" id="mic">Hold to talk</button></div></form><p class="muted" id="voiceState">English · Local lessons · Chat and audio are never saved.</p>');
 const token=turn;$('question').onsubmit=async e=>{e.preventDefault();const text=$('message').value.trim();if(!text)return;const btn=e.submitter||e.target.querySelector('button');btn.disabled=true;stopSpeech();settings.thinking=true;$('reply').textContent='Bubby is thinking…';try{const {reply}=await api('tutor',{text,band:state.profile.band});if(token!==turn)return;$('reply').textContent=reply.text;speak(reply.text);$('message').value='';if(state.profile.band==='8-12'){
 const topic=/subtract|count back/i.test(reply.text)?'subtraction':/equal groups|multiply/i.test(reply.text)?'multiplication':/share equally/i.test(reply.text)?'division':'addition';
 const button=document.createElement('button');button.textContent='Try a practice problem';button.className='choice';button.onclick=()=>practice(topic,open,api);$('reply').append(document.createElement('br'),button);
 }const a=reply.activity;if(a){const b=document.createElement('button');b.textContent='Try it together →';b.className='choice';b.onclick=()=>game(a.type,a.count,a.amount??1);$('reply').append(document.createElement('br'),b)}}catch(err){if(token===turn)$('reply').textContent=err.message}finally{btn.disabled=false;if(token===turn&&$('cloud').hidden)settings.thinking=false}};
 const mic=$('mic'),R=window.SpeechRecognition||window.webkitSpeechRecognition;
 function start(){if(recognizer)return;if(!R||!('processLocally' in R.prototype)){ $('voiceState').textContent='Private on-device speech is unavailable here. Type your question above.';return}const rec=new R();recognizer=rec;rec.processLocally=true;rec.lang='en-US';rec.onresult=e=>{if(turn===token)$('message').value=e.results[0][0].transcript};rec.onerror=()=>{if(turn===token)$('voiceState').textContent='Local voice input is unavailable. You can type instead.'};rec.onend=()=>{recognizer=null;if(turn===token&&$('voiceState').textContent.startsWith('Listening'))$('voiceState').textContent='Review your words, then choose Ask Bubby.'};try{rec.start();$('voiceState').textContent='Listening on this device. Release to finish.'}catch{recognizer=null;notify('Microphone unavailable.')}}
 mic.onpointerdown=e=>{mic.setPointerCapture(e.pointerId);start()};mic.onpointerup=()=>recognizer?.stop();mic.onpointercancel=()=>recognizer?.abort();mic.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)start()}};mic.onkeyup=()=>recognizer?.stop()
}
function apply(){document.body.dataset.mode=settings.mode;document.body.classList.toggle('tucked',settings.mode==='tucked');document.body.classList.toggle('hiddenpet',settings.mode==='hidden');$('restore').parentElement.hidden=settings.mode!=='hidden';localStorage.setItem('bubby-mode',settings.mode);localStorage.setItem('bubby-reduce',settings.reduce)}
function preferences(){open('Companion settings','<label>Bubby mode<select id="mode">'+['visible','tucked','quiet','hidden'].map(m=>'<option>'+m+'</option>').join('')+'</select></label><label><span><input type="checkbox" id="reduce"> Reduce motion</span></label><button class="primary" id="save">Save settings</button>');$('mode').value=settings.mode;$('reduce').checked=settings.reduce;$('save').onclick=()=>{settings.mode=$('mode').value;settings.reduce=$('reduce').checked;if(settings.mode==='quiet'||settings.mode==='hidden')stopSpeech();apply();modal.close()}}
function profile(){open('Learner profile','<form id="pf"><p class="muted">Use a nickname on this shared device. Practice history stores daily totals. Questions and recordings are never saved.</p><label>Nickname<input id="name" maxlength="40" required></label><label>Age band<select id="band"><option value="5-7">5 to 7 years</option><option value="8-12">8 to 12 years</option></select></label><button class="primary">Save profile</button></form>');$('name').value=state.profile.name;$('band').value=state.profile.band;$('pf').onsubmit=async e=>{e.preventDefault();await api('profile',{name:$('name').value,band:$('band').value});modal.close();render()}}
function render(){if(!state)return;const label={studio:'Learning studio',activities:'Activities',progress:'My progress',parents:'Parent dashboard'}[view];$('crumb').innerHTML='My space　/　<b>'+label+'</b>';$('profile').textContent='✿　'+state.profile.name;$('studio').querySelector('.welcome h2').textContent=state.profile.name==='Learner'?'Hello, friend!':'Hello, '+state.profile.name+'!';document.body.classList.toggle('floatpet',view!=='studio'&&!overlay);$('activitySection').hidden=!['studio','activities'].includes(view);$('all').hidden=view!=='studio';$('other').hidden=['studio','activities'].includes(view);document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-current',b.dataset.view===view?'page':'false')});cards();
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
function navigate(){view=['activities','parents','progress'].includes(location.hash.slice(1))?location.hash.slice(1):'studio';render()}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>location.hash=b.dataset.view);onhashchange=navigate;$('all').onclick=()=>location.hash='activities';$('profile').onclick=profile;$('ask').onclick=tutor;$('mascot').onclick=tutor;$('settings').onclick=$('petmenu').onclick=preferences;$('restore').onclick=()=>{settings.mode='visible';apply()};
window.addEventListener('storage',e=>{
 if(e.key==='bubby-mode'||e.key==='bubby-reduce'){
  settings.mode=localStorage.getItem('bubby-mode')||'visible';settings.reduce=localStorage.getItem('bubby-reduce')==='true';
  if(settings.mode==='quiet'||settings.mode==='hidden')stopSpeech();
  apply();
 }
});
if(overlay)trackOverlayBounds(modal,[$('mascot'),$('petmenu'),$('restore')]);
document.documentElement.classList.toggle('overlay',overlay);meadow($('land'));apply();setInterval(()=>{if(settings.mode==='tucked'&&!settings.reduce&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.body.classList.add('peek');setTimeout(()=>document.body.classList.remove('peek'),2000)}},25000);
import('./companion.js').then(m=>m.companion($('mascot'),settings)).catch(()=>{$('mascot').title='Sprite mode: 3D rendering is unavailable.'});
await api();navigate();
