import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {mountAccessories} from './bubby-accessories-3d.js';

let source;
let riggedSource;
const modelSource = () => source ??= new GLTFLoader().loadAsync('/assets/BUBBY%20MODEL.glb')
  .catch(error => { source = undefined; throw error; });

const lookHues = {mint: null, sky: .57, lavender: .72, berry: .91, peach: .075};
const reactionYaw = {hello: .24, tap: -.18, pickup: -.28, drag: .26, land: -.12, wardrobe: .25, thinking: -.32};

function tintedMaterial(original, lookRef) {
  const material = original.clone();
  material.onBeforeCompile = shader => {
    shader.uniforms.bubbyHue = lookRef;
    shader.fragmentShader = 'uniform float bubbyHue;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (bubbyHue >= 0.0) {
        vec3 c = diffuseColor.rgb;
        float gain = smoothstep(0.012, 0.075, c.g - max(c.r, c.b));
        vec3 tint = clamp(abs(mod(bubbyHue * 6.0 + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.);
        diffuseColor.rgb = mix(c, c.g * (0.50 + tint * 0.50), gain * .93);
      }`);
  };
  return material;
}

export function mountKidsModel(host) {
  const rigged = host.hasAttribute('data-room-rig');
  let disposed = false, renderer, observer, attributes, wardrobe, model, podium;
  const fallback = host.ownerDocument.createElement('span');
  fallback.className = 'kr-model-status';
  fallback.textContent = 'Loading 3D BUBBY…';
  host.replaceChildren(fallback);
  const reduce = () => host.ownerDocument.body.dataset.reduceMotion === 'true'
    || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const asset = rigged
    ? riggedSource ??= new GLTFLoader().loadAsync('/assets/BUBBY-Rigged.glb').catch(error => { riggedSource = undefined; throw error; })
    : modelSource();
  asset.then(({scene: original, animations}) => {
    if (disposed) return;
    renderer = new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    renderer.setClearColor(0,0);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(29,1,.05,30);
    const pivot = new T.Group();
    scene.add(pivot, new T.HemisphereLight(0xfffaf0,0xc3bbad,2.1));
    const key = new T.DirectionalLight(0xfff0d7,2.05);
    key.position.set(-2,3,4);
    scene.add(key);
    if (host.dataset.workshop === 'stage') {
      podium = new T.Mesh(new T.CylinderGeometry(.42,.48,.11,48),
        new T.MeshStandardMaterial({color:0x7970aa,roughness:.91}));
      podium.position.y = -.60;
      scene.add(podium);
    }

    model = rigged ? clone(original) : original.clone(true);
    const body = rigged ? model.getObjectByName("BUBBY_|_original_textured_mesh") : model;
    const bounds = new T.Box3().setFromObject(body ?? model);
    const center = bounds.getCenter(new T.Vector3());
    const height = bounds.getSize(new T.Vector3()).y;
    const normalize = new T.Group();
    normalize.scale.setScalar(1 / height);
    normalize.position.copy(center).multiplyScalar(-1 / height);
    normalize.add(model);
    pivot.add(normalize);
    const mixer = rigged ? new T.AnimationMixer(model) : undefined;
    const motions = {walk:'Walk',sit:'Sit',lie:'Sleep',climb:'Run',hop:'Happy hop',
      think:'Thinking',look:'Look around',tilt:'Head tilt',cheer:'Celebrate',wave:'Wave',hold:'Idle',water:'Idle'};
    const looping = new Set(['walk','climb','think','look','tilt','hold','water']);
    const actions = new Map(rigged ? animations.map(clip => {
      if (clip.name !== 'Walk' && clip.name !== 'Run') return [clip.name,mixer.clipAction(clip)];
      const inPlace = new T.AnimationClip(clip.name,clip.duration,clip.tracks.filter(track => track.name !== 'Root.position'));
      return [clip.name,mixer.clipAction(inPlace)];
    }) : []);
    const arms = rigged ? ['Arm.L','Arm.R'].map(name =>
      model.getObjectByName(T.PropertyBinding.sanitizeNodeName(name))) : [];
    let lastTime, lastPose, playing;
    const hue = {value:-1};
    const materials = new Map();
    model.traverse(part => {
      if (!part.isMesh) return;
      const convert = original => {
        if (!materials.has(original)) materials.set(original,tintedMaterial(original,hue));
        return materials.get(original);
      };
      part.material = Array.isArray(part.material) ? part.material.map(convert) : convert(part.material);
    });

    wardrobe = mountAccessories(model,pivot);
    if (rigged) {
      for (const name of ['Stars','Thought_bubble','Eyelids']) {
        const effect = model.getObjectByName(name);
        if (effect) effect.visible = false;
      }
    }
    let appearance, dirty = true;
    const update = () => {
      dirty = true;
      hue.value = lookHues[host.dataset.look] ?? -1;
      const next = JSON.stringify([host.dataset.accessories,host.dataset.outfit]);
      if (next === appearance) return;
      appearance = next;
      wardrobe.update(host.dataset.accessories,host.dataset.outfit).then(() => {
        if (disposed || appearance !== next) return;
        host.dataset.accessoriesReady = 'true';
        dirty = true;
      }).catch(() => { if (!disposed) host.dataset.accessoriesReady = 'false'; });
    };
    update();
    attributes = new MutationObserver(update);
    attributes.observe(host, {attributes:true,attributeFilter:['data-look','data-outfit','data-accessories']});

    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w,h,false);
      camera.aspect = w/h;
      camera.position.set(0,.15,Math.max(podium ? 3.12 : 2.83,2.13/camera.aspect));
      camera.lookAt(0,podium ? -.07 : .09,0);
      camera.updateProjectionMatrix();
      dirty = true;
    }
    observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    renderer.render(scene,camera);
    host.dataset.modelReady = 'true';
    host.replaceChildren(renderer.domElement);
    renderer.setAnimationLoop(time => {
      if (host.ownerDocument.hidden || !host.isConnected || !host.clientWidth) return;
      const still = reduce();
      const delta = Math.min(.05,(time - (lastTime ?? time))/1000);
      lastTime = time;
      const pose = host.parentElement?.dataset.anchorMotion;
      if (pose !== lastPose) {
        playing?.stop();
        playing = actions.get(motions[pose]);
        if (playing) {
          const loop = looping.has(pose);
          playing.reset().setLoop(loop ? T.LoopRepeat : T.LoopOnce,loop ? Infinity : 1);
          playing.clampWhenFinished = !loop;
          playing.play();
          if (still && !loop) playing.time = playing.getClip().duration * .87;
          mixer.update(0);
        }
        host.dataset.anchorClip = pose || '';
        lastPose = pose;
        dirty = true;
      }
      if (still && !dirty && pivot.rotation.y === 0) return;
      const motion = host.parentElement?.dataset.motion;
      // BUBBY turns towards whatever it walks to or works on in the locker
      const facing = host.parentElement?.dataset.facing;
      const current = facing ? (facing === 'left' ? -.95 : .95)
        : reactionYaw[motion] || (host.dataset.workshop ? -.12 : Math.sin(time / 1550) * .11);
      if (host.dataset.workshop && !playing && !still && !dirty && Math.abs(current - pivot.rotation.y) < .002) return;
      if (playing && !still) mixer.update(delta);
      if ((pose === 'hold' || pose === 'water') && !still) {
        // arms forward to carry the tablet or the watering can
        for (const [index,arm] of arms.entries()) if (arm) {
          arm.rotateZ((index ? -1 : 1) * (.62 + (pose === 'water' ? Math.sin(time / 260) * .12 : Math.sin(time / 420) * .05)));
        }
      }
      if (pose === 'climb' && !still) {
        for (const [index,arm] of arms.entries()) if (arm) {
          arm.rotateZ((index ? -1 : 1) * (.8 + Math.sin(time / 110 + index * Math.PI) * .3));
        }
      }
      pivot.rotation.y = still ? 0 : pivot.rotation.y + (current - pivot.rotation.y) * .12;
      renderer.render(scene,camera);
      dirty = false;
    });
  }).catch(() => {
    if (!disposed) fallback.textContent = '3D BUBBY is unavailable on this device.';
  });
  return () => {
    disposed = true;
    observer?.disconnect();
    attributes?.disconnect();
    if (renderer) {
      renderer.setAnimationLoop(null);
      wardrobe?.dispose();
      const materials = new Set();
      model?.traverse(part => {
        if (part.isMesh) for (const mat of [part.material].flat()) materials.add(mat);
      });
      for (const material of materials) material.dispose();
      if (podium) {
        podium.geometry.dispose();
        podium.material.dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
    }
    delete host.dataset.modelReady;
    host.replaceChildren();
  };
}
