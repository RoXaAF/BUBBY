import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
export async function companion(el,settings){
 const r=new T.WebGLRenderer({alpha:true,antialias:true});const {scene:model,animations}=await new GLTFLoader().loadAsync('/assets/BUBBY%20MODEL.glb');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.01,100);scene.add(model,new T.HemisphereLight(0xfff9e3,0xb4c6bc,2.2));const sun=new T.DirectionalLight(0xfff1d1,2);sun.position.set(-3,5,4);scene.add(sun);
 const body=model.getObjectByName('Body')||model,box=new T.Box3().setFromObject(body),center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());camera.position.set(center.x,center.y+.05,center.z+size.y*2.25);camera.lookAt(center);
 const mixer=new T.AnimationMixer(model),clips=new Map(animations.map(c=>[c.name,mixer.clipAction(c)]));let action;
 function play(name){const next=clips.get(name);if(!next)return;action?.fadeOut(.22);next.reset().fadeIn(.22).play();action=next}
 play('Idle');el.firstElementChild.hidden=true;el.append(r.domElement);r.setPixelRatio(Math.min(2,devicePixelRatio));
 const repertoire=['Idle','Blink','Head tilt','Wave','Happy hop','Sit','Look around','Thinking','Click reaction','Star catch','Peekaboo','Wake up'];
 let t=0,swap=4,last=0,index=0,x=0,y=0;
 function point(px,py){const b=el.getBoundingClientRect();x=T.MathUtils.clamp((px-b.left-b.width/2)/Math.max(1,b.width),-1,1);y=T.MathUtils.clamp((py-b.top-b.height/2)/Math.max(1,b.height),-1,1)}
 window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')point(e.clientX,e.clientY)});el.addEventListener('pointerdown',e=>point(e.clientX,e.clientY));window.bubbyDesktop?.onPointer?.(p=>point(p.x,p.y));
 new ResizeObserver(()=>{const w=el.clientWidth,h=el.clientHeight;if(w&&h){r.setSize(w,h,false);camera.aspect=w/h;camera.position.z=center.z+Math.max(size.y*2.25,size.x*2.1/camera.aspect);camera.updateProjectionMatrix()}}).observe(el);
 r.setAnimationLoop(now=>{const dt=Math.min(.05,(now-last)/1000);last=now;if(document.hidden||settings.mode==='hidden')return;const still=settings.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;if(!still){t+=dt;if(settings.thinking){if(action!==clips.get('Thinking'))play('Thinking');swap=t}else if(t>=swap){index=(index+1)%repertoire.length;play(repertoire[index]);swap=t+(index%2?2:5)}mixer.update(dt*(settings.mode==='quiet'?.45:.8));model.rotation.y+=((x*.22)-model.rotation.y)*.07;model.rotation.x+=((y*.09)-model.rotation.x)*.07}r.render(scene,camera)})
}
