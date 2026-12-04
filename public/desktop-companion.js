import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mountAccessories} from './bubby-accessories-3d.js';

const desktop = window.bubbyDesktop;
const mascot = document.getElementById('mascot');
const output = document.getElementById('reaction');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const send = (action, data) => desktop?.companionAction(action,data);
const clips = {idle:'Idle',walk:'Walk',wave:'Wave',peek:'Wave',tucked:'Idle',pickup:'Surprised',drag:'Surprised',land:'Happy hop',tickle:'Celebrate'};
let motion = {name:'idle',facing:0};
const voiceLabels = {thinking:'Thinking...',timeout:'Voice session timed out',listening:'Listening…',speaking:'Speaking…',denied:'Microphone access declined',unavailable:'Windows microphone unavailable','no-speech':'BUBBY did not hear a question'};
let voiceState = 'idle';
let accessories = {};
let equip, pointer;
desktop?.onPointer(point => { pointer = point; });
desktop?.onCompanionAccessories(choices => {
  accessories = choices;
  equip?.();
});
desktop?.onVoiceState(state => {
  voiceState = state;
  output.textContent = voiceLabels[state] ?? '';
});

desktop?.onCompanionMotion(next => {
  if (!Object.hasOwn(clips,next.name)) return;
  motion = next;
  mascot.dataset.motion = next.name;
  mascot.dataset.edge = next.edge;
  output.textContent = voiceLabels[voiceState] ?? (next.name === 'tickle' ? 'Hee hee!' : '');
});
reduced.addEventListener('change', () => send('reduce',reduced.matches));
send('ready',reduced.matches);

let held, last, strokeDirection = 0, turns = 0, tickledAt = 0;
mascot.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || held) return;
  mascot.dataset.pointerFocus = '';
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
mascot.addEventListener('pointerenter', () => send('peek'));
mascot.addEventListener('focus', () => send('peek'));
mascot.addEventListener('blur', () => { delete mascot.dataset.pointerFocus; });
mascot.addEventListener('keydown', () => { delete mascot.dataset.pointerFocus; });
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
  const body = model.getObjectByName("BUBBY_|_original_textured_mesh");
  const bounds = new THREE.Box3().setFromObject(body ?? model);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  model.position.sub(center);
  const pivot = new THREE.Group();
  pivot.add(model);
  const key = new THREE.DirectionalLight(0xfff6df,2.2);
  key.position.set(-2,4,4);
  scene.add(pivot,key,new THREE.HemisphereLight(0xfffdf5,0xaebfaf,2));
  const dressing = new THREE.Group();
  dressing.scale.setScalar(size.y);
  pivot.add(dressing);
  const wardrobe = mountAccessories(model,dressing);
  let appearanceChanged = true;
  equip = () => {
    const next = accessories;
    wardrobe.update(next).then(() => {
      if (next !== accessories) return;
      mascot.dataset.accessories = JSON.stringify(next);
      mascot.dataset.accessoriesReady = 'true';
      appearanceChanged = true;
    }).catch(() => { mascot.dataset.accessoriesReady = 'false'; });
  };
  equip();
  const aspect = innerWidth / innerHeight;
  const halfHeight = Math.max(size.y * .62, size.x * .60 / aspect);
  const camera = new THREE.OrthographicCamera(-halfHeight*aspect,halfHeight*aspect,halfHeight,-halfHeight,.01,50);
  camera.position.set(0,0,Math.max(5,size.length()*2));
  const hidden = new THREE.Group();
  const tuckedLook = new THREE.Group();
  hidden.add(tuckedLook);
  hidden.visible = false;
  scene.add(hidden);
  const pixel = 2 * halfHeight / innerHeight;
  let hiddenLoad, tuckedModel;
  function loadTuckedModel() {
    hiddenLoad ??= new GLTFLoader().loadAsync('/assets/BUBBY-Hidden.glb').then(({scene:pose}) => {
      const box = new THREE.Box3().setFromObject(pose);
      const poseSize = box.getSize(new THREE.Vector3());
      const scale = Math.min(88*pixel/poseSize.x,72*pixel/poseSize.y);
      pose.position.sub(box.getCenter(new THREE.Vector3()));
      tuckedLook.add(pose);
      hidden.scale.setScalar(scale);
      tuckedModel = pose;
      mascot.dataset.hiddenModel = 'ready';
    }).catch(() => { mascot.dataset.hiddenModel = 'unavailable'; });
  }
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.setSize(innerWidth,innerHeight,false);
  renderer.domElement.setAttribute('aria-hidden','true');
  document.getElementById('model').append(renderer.domElement);
  const mixer = new THREE.AnimationMixer(model);
  const head = model.getObjectByName('Head');
  const headPosition = new THREE.Vector3();
  const animatedHead = new THREE.Quaternion();
  let hasHeadOffset = false;
  let lookYaw = 0, lookPitch = 0;
  const actions = new Map(animations.map(clip => [clip.name,mixer.clipAction(clip)]));
  let current, lastFrame, frozen = false, wasTucked = false, wasStatic = false, reveal = 0;
  let lastEdge;
  renderer.setAnimationLoop(now => {
    const delta = Math.min(.05,(now - (lastFrame ?? now))/1000);
    lastFrame = now;
    if (document.hidden) return;
    const still = reduced.matches;
    const tucked = motion.name === 'tucked';
    if (tucked) loadTuckedModel();
    const showStatic = tucked && !!tuckedModel;
    if (tucked !== wasTucked) reveal = !tucked && !still ? .85 : 0;
    // Restore the previous unmodified pose before the mixer writes this frame.
    if (hasHeadOffset) {
      head.quaternion.copy(animatedHead);
      hasHeadOffset = false;
    }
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
    if (still && frozen && tucked === wasTucked && showStatic === wasStatic && lastEdge === motion.edge && !appearanceChanged) return;
    appearanceChanged = false;
    frozen = still;
    wasTucked = tucked;
    wasStatic = showStatic;
    lastEdge = motion.edge;
    hidden.visible = showStatic;
    pivot.visible = !showStatic;
    pivot.scale.setScalar(tucked ? .5 : 1);
    if (!still) reveal *= Math.exp(-16 * delta);
    const anchor = motion.anchor;
    if (anchor) {
      const x = camera.left + (anchor.x + anchor.width / 2) * pixel;
      const y = camera.top - (anchor.y + anchor.height / 2) * pixel;
      hidden.position.set(x,y,0);
      const offset = tucked ? 1 : still ? 0 : reveal;
      pivot.position.set(x*offset,y*offset,0);
      const angle = THREE.MathUtils.degToRad(motion.angle ?? 0);
      hidden.rotation.z = angle;
      pivot.rotation.z = angle * offset;
      mascot.dataset.tuckAngle = String(tucked ? THREE.MathUtils.radToDeg(hidden.rotation.z) : 0);
    }
    const yaw = still ? 0 : motion.name === 'walk' ? motion.facing * .85 : 0;
    pivot.rotation.y += (yaw - pivot.rotation.y) * .14;
    if (!still) mixer.update(delta);
    if (head) {
      const tracking = pointer && motion.name !== 'pickup' && motion.name !== 'drag';
      let pitch = 0, turn = 0;
      if (tracking && !still) {
        (showStatic ? hidden : head).getWorldPosition(headPosition).project(camera);
        const x = (headPosition.x + 1) * innerWidth / 2;
        const y = (1 - headPosition.y) * innerHeight / 2;
        const dx = pointer.x - x, dy = pointer.y - y;
        // Convert the screen direction to the pose's axes at each dock edge.
        const roll = showStatic ? hidden.rotation.z : pivot.rotation.z;
        const localX = dx * Math.cos(roll) - dy * Math.sin(roll);
        const localY = dx * Math.sin(roll) + dy * Math.cos(roll);
        const yawLimit = tucked ? .3 : .55;
        const pitchLimit = tucked ? .18 : .3;
        turn = THREE.MathUtils.clamp(Math.atan2(localX,120) - pivot.rotation.y,-yawLimit,yawLimit);
        pitch = THREE.MathUtils.clamp(Math.atan2(localY,150),-pitchLimit,pitchLimit);
      }
      lookYaw = still ? 0 : THREE.MathUtils.damp(lookYaw,turn,15,delta);
      lookPitch = still ? 0 : THREE.MathUtils.damp(lookPitch,pitch,15,delta);
      if (showStatic) tuckedLook.rotation.set(lookPitch,lookYaw,0,'YXZ');
      else if (lookYaw || lookPitch) {
        animatedHead.copy(head.quaternion);
        head.rotateY(lookYaw);
        head.rotateX(lookPitch);
        hasHeadOffset = true;
      }
      mascot.dataset.gazeYaw = lookYaw.toFixed(3);
      mascot.dataset.gazePitch = lookPitch.toFixed(3);
    }
    renderer.render(scene,camera);
    mascot.dataset.modelReady = 'true';
  });
}
mount().catch(() => { output.textContent = '3D BUBBY unavailable'; });
