import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const desktop = window.bubbyDesktop;
const mascot = document.getElementById('mascot');
const output = document.getElementById('reaction');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const send = (action, data) => desktop?.companionAction(action,data);
const clips = {idle:'Idle',walk:'Walk',wave:'Wave',pickup:'Surprised',drag:'Surprised',land:'Happy hop',tickle:'Celebrate'};
let motion = {name:'idle',facing:0};
const voiceLabels = {listening:'Listening…',speaking:'Speaking…',denied:'Microphone access declined',unavailable:'Windows microphone unavailable','no-speech':'BUBBY did not hear a question'};
let voiceState = 'idle';
desktop?.onVoiceState(state => {
  voiceState = state;
  output.textContent = voiceLabels[state] ?? '';
});

desktop?.onCompanionMotion(next => {
  if (!Object.hasOwn(clips,next.name)) return;
  motion = next;
  mascot.dataset.motion = next.name;
  output.textContent = voiceLabels[voiceState] ?? (next.name === 'tickle' ? 'Hee hee!' : '');
});
reduced.addEventListener('change', () => send('reduce',reduced.matches));
send('ready',reduced.matches);

let held, last, strokeDirection = 0, turns = 0, tickledAt = 0;
mascot.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || held) return;
  held = {id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
  mascot.setPointerCapture(event.pointerId);
  mascot.dataset.held = '';
  send('grab',{x:event.clientX,y:event.clientY});
});
mascot.addEventListener('pointermove', event => {
  if (held?.id === event.pointerId) {
    if (!held.moved && Math.hypot(event.clientX-held.x,event.clientY-held.y) >= 7) {
      held.moved = true;
      send('drag');
    }
    return;
  }
  if (event.pointerType !== 'mouse') return;
  const now = performance.now();
  if (last && now - last.at < 330) {
    const delta = event.clientX - last.x;
    if (Math.abs(delta) < 5) return;
    const direction = Math.sign(delta);
    if (strokeDirection && direction !== strokeDirection) turns++;
    strokeDirection = direction;
    if (turns >= 3 && now - tickledAt > 1600) {
      send('tickle');
      tickledAt = now;
      turns = 0;
    }
  } else {
    turns = strokeDirection = 0;
  }
  last = {x:event.clientX,at:now};
});
mascot.addEventListener('pointerleave', () => { last = undefined; turns = strokeDirection = 0; });
function release(event,action) {
  if (held?.id !== event.pointerId) return;
  const {moved} = held;
  held = undefined;
  delete mascot.dataset.held;
  if (mascot.hasPointerCapture(event.pointerId)) mascot.releasePointerCapture(event.pointerId);
  send(action,moved);
}
mascot.addEventListener('pointerup', event => release(event,'drop'));
mascot.addEventListener('pointercancel', event => release(event,'cancel'));
mascot.addEventListener('lostpointercapture', event => release(event,'cancel'));
mascot.addEventListener('click', event => { if (event.detail === 0) send('choices'); });
mascot.addEventListener('contextmenu', event => { event.preventDefault(); send('menu'); });

async function mount() {
  const {scene:model, animations} = await new GLTFLoader().loadAsync('/assets/BUBBY-Rigged.glb');
  const scene = new THREE.Scene();
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  model.position.sub(center);
  const pivot = new THREE.Group();
  pivot.add(model);
  const key = new THREE.DirectionalLight(0xfff6df,2.2);
  key.position.set(-2,4,4);
  scene.add(pivot,key,new THREE.HemisphereLight(0xfffdf5,0xaebfaf,2));
  const aspect = innerWidth / innerHeight;
  const halfHeight = Math.max(size.y * .62, size.x * .60 / aspect);
  const camera = new THREE.OrthographicCamera(-halfHeight*aspect,halfHeight*aspect,halfHeight,-halfHeight,.01,50);
  camera.position.set(0,0,Math.max(5,size.length()*2));
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.domElement.setAttribute('aria-hidden','true');
  document.getElementById('model').append(renderer.domElement);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map(animations.map(clip => [clip.name,mixer.clipAction(clip)]));
  let current, lastFrame, frozen = false;
  renderer.setAnimationLoop(now => {
    const delta = Math.min(.05,(now - (lastFrame ?? now))/1000);
    lastFrame = now;
    if (document.hidden) return;
    const still = reduced.matches;
    const clip = still ? 'Idle' : clips[motion.name];
    const next = actions.get(clip);
    if (next && (next !== current || still !== frozen)) {
      current?.fadeOut(.12);
      const loop = clip === 'Idle' || clip === 'Walk';
      next.reset().setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce,loop ? Infinity : 1);
      next.clampWhenFinished = !loop;
      next.fadeIn(.12).play();
      current = next;
      mascot.dataset.clip = clip;
      if (still) { mixer.stopAllAction(); next.reset().play(); mixer.update(0); }
    }
    if (still && frozen) return;
    frozen = still;
    const yaw = still ? 0 : motion.name === 'walk' ? motion.facing * .85 : 0;
    pivot.rotation.y += (yaw - pivot.rotation.y) * .14;
    if (!still) mixer.update(delta);
    renderer.render(scene,camera);
    mascot.dataset.modelReady = 'true';
  });
}
mount().catch(() => { output.textContent = '3D BUBBY unavailable'; });
