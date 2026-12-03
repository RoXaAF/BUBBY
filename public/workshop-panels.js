import {renderAchievements,summarizeLearning,renderLearningJournal} from './kids-achievements.js';
import {currentWardrobe} from './kids-wardrobe.js';
import {mountKidsModel} from './kids-mascot-3d.js';
import {mountWorkshopProp} from './workshop-props.js';

const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});

export function mountHomework(panel,{api,note,updateNote,poll}) {
  const $ = id => panel.querySelector('#'+id);
  panel.append(document.getElementById('notepad-template').content.cloneNode(true));
  const source=$('selection'), approval=$('approval'), hint=$('hint');
  const form=$('attempt-form'), attempt=$('attempt'), preview=$('preview');
  const selected=$('selected-problem'), feedback=$('attempt-status'), previewText=$('approved-text');
  let approved, pending, cleanup, session=false, active=true;
  let revision = 0;
  source.value=note;
  source.oninput=()=>updateNote(source.value);
  preview.onclick=()=>{
    if (pending) return;
    approved=(source.value.slice(source.selectionStart,source.selectionEnd)||source.value).trim();
    if (!approved || approved.length>500) {
      $('selection-status').textContent='Select one short problem first.';
      source.focus();
      return;
    }
    $('selection-status').textContent='';
    previewText.textContent=approved;
    approval.returnValue='cancel';
    approval.showModal();
  };
  function end() {
    if (!session) return;
    session=false;
    void api({type:'tutor-end'}).catch(()=>{});
  }
  function reset() {
    revision++;
    end();
    cleanup?.();
    cleanup=undefined;
    pending=false;
    preview.disabled=false;
    $('hint-wrap').hidden=true;
    $('problem-view').hidden=true;
    $('problem-input').hidden=false;
    $('selection-status').textContent='';
    selected.textContent='';
    source.focus();
  }
  async function ask(action) {
    if (pending) return;
    const turn=++revision;
    pending=true;
    preview.disabled=true;
    feedback.textContent='';
    if (action.type==='tutor-start') {
      session=true;
      selected.textContent=action.selection;
      $('problem-view').hidden=false;
      $('problem-input').hidden=true;
      $('hint-wrap').hidden=false;
      form.hidden=true;
      $('edit-problem').hidden=true;
      const host=$('hint-mascot');
      const {look,outfit}=currentWardrobe();
      host.dataset.look=look.id;
      host.dataset.outfit=outfit.id;
      cleanup=mountKidsModel(host);
    }
    for (const control of form.elements) control.disabled=true;
    hint.textContent='BUBBY is thinking…';
    try {
      const {reply}=await api(action);
      if (!active || turn!==revision) return;
      hint.textContent=reply.message;
      form.hidden=reply.nextAction!=='try';
      $('edit-problem').hidden=reply.nextAction==='try';
      if (!form.hidden) {
        attempt.value='';
        attempt.disabled=false;
        attempt.focus();
      } else $('edit-problem').focus();
      if (reply.status==='correct') {
        session=false;
        void poll();
      }
    } catch(error) {
      if (!active || turn!==revision) return;
      hint.textContent=error.message;
      $('edit-problem').hidden=false;
      $('edit-problem').focus();
    } finally {
      if (active && turn===revision) {
        pending=false;
        preview.disabled=false;
        for (const control of form.elements) control.disabled=false;
      }
    }
  }
  approval.addEventListener('close',()=>{
    if (approval.returnValue==='share' && active) void ask({type:'tutor-start',selection:approved});
    approved=undefined;
    previewText.textContent='';
  });
  form.onsubmit=event=>{
    event.preventDefault();
    if (attempt.value.trim()) void ask({type:'tutor-try',attempt:attempt.value});
  };
  $('another-hint').onclick=()=>{
    if (attempt.value.trim()) form.requestSubmit();
    else {
      feedback.textContent='Enter a try to get another hint.';
      attempt.focus();
    }
  };
  $('cancel-hint').onclick=reset;
  $('edit-problem').onclick=reset;
  return ()=>{
    active=false;
    end();
    cleanup?.();
  };
}

export function renderWorkshopAlbum(panel,device) {
  const learning = device?.learning ?? [];
  const garden = learning.find(row => row.activity === 'Thirsty Garden');
  const {badges,skills} = summarizeLearning(learning);
  const practiced = skills.filter(skill => skill.correct+skill.assisted+skill.completed+skill.practiced>0);
  const items = [
    {title:'Garden explorer',earned:Boolean(garden),detail:device?.trophy,goal:'Finish The Thirsty Garden.',kind:'garden-trophy'},
    ...badges.map((badge,index)=>({
      title:badge.name,earned:badge.earned,goal:badge.description,kind:'trophy',
      detail:index===0 && practiced.length ? practiced[0].tip :
        index===1 ? 'You practiced coming back to a skill again.' :
          'You explored different ways to learn.'
    }))
  ];
  const grid=el('ul','');
  grid.className='trophy-grid';
  const reveal=el('dialog','');
  reveal.className='trophy-reveal';
  reveal.setAttribute('aria-labelledby','trophy-title');
  const stage=el('div','');
  stage.className='trophy-model';
  stage.setAttribute('aria-hidden','true');
  const earned=el('p','Trophy earned');
  earned.className='earned';
  const title=el('h3','');
  title.id='trophy-title';
  const lesson=el('p','');
  const close=el('button','Close trophy');
  close.type='button';
  close.onclick=()=>reveal.close();
  reveal.append(earned,stage,title,lesson,close);
  let unmount;
  reveal.addEventListener('close',()=>{
    unmount?.();
    unmount=undefined;
  });
  for (const item of items) {
    const li=el('li','');
    const tile=el(item.earned?'button':'article','');
    tile.className='trophy-tile';
    tile.dataset.earned=String(item.earned);
    tile.append(el('strong',item.title),el('span',item.earned?'Earned · View trophy':item.goal));
    if (item.earned) {
      tile.type='button';
      tile.onclick=()=>{
        title.textContent=item.title;
        lesson.textContent=item.detail ?? 'Plants need water to stay healthy.';
        reveal.showModal();
        unmount=mountWorkshopProp(stage,item.kind);
        close.focus();
      };
    }
    li.append(tile);
    grid.append(li);
  }
  panel.append(grid,reveal);
  renderAchievements(panel.appendChild(el('div','')),learning,{showBadges:false});
  renderLearningJournal(panel.appendChild(el('div','')),learning);
  return ()=>unmount?.();
}
