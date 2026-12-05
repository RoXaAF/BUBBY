import * as T from 'three';

const mint = 0xaee8ce;
const honey = 0xffd17a;
const slate = 0x33456e;

function mesh(parent, geometry, color, x, y, z, flat = false) {
  const material = flat ? new T.MeshBasicMaterial({color}) : new T.MeshStandardMaterial({color, roughness:.86});
  const part = new T.Mesh(geometry, material);
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
const disk = (parent, color,x,y,z,r,h) => mesh(parent,new T.CylinderGeometry(r,r,h,32),color,x,y,z);
const ball = (parent,color,x,y,z,r,flat) => mesh(parent,new T.SphereGeometry(r,16,12),color,x,y,z,flat);
function group(parent,x=0,y=0,z=0) {
  const assembly = new T.Group();
  assembly.position.set(x,y,z);
  parent.add(assembly);
  return assembly;
}

function plant(parent) {
  disk(parent,0xb97776,0,.18,0,.31,.36);
  disk(parent,0x67555d,0,.37,0,.28,.03);
  mesh(parent,new T.CylinderGeometry(.021,.033,.65,9),0x67a887,0,.65,0);
  const leaf = (x,y,z,angle) => {
    const part=ball(parent,mint,x,y,z,.2);
    part.scale.set(1.35,.48,.62);
    part.rotation.z=angle;
  };
  leaf(-.17,.63,0,-.38);
  leaf(.17,.77,.015,.42);
  leaf(-.12,.92,0,-.54);
  return parent;
}

function cup(parent) {
  const profile = [[0,0],[.40,0],[.40,.13],[.27,.22],[.12,.24],[.075,.33],[.075,.60],[.18,.62],[.29,.75],[.39,1.04],[.39,1.10],[.32,1.10],[.31,.99],[.23,.77],[.13,.66],[0,.63]];
  mesh(parent,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),40),honey,0,0,0);
  for(const side of [-1,1]) {
    mesh(parent,new T.TorusGeometry(.18,.039,12,28),honey,.38*side,.90,0);
  }
}

export function mountWorkshopProp(host, kind) {
  let renderer;
  try { renderer = new T.WebGLRenderer({alpha:true, antialias:true}); }
  catch { return () => {}; }
  renderer.setClearColor(0,0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.domElement.setAttribute('aria-hidden','true');
  host.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera();
  const lamp = new T.DirectionalLight(0xffeddb, 2.55);
  lamp.position.set(-3,6,7);
  scene.add(lamp,new T.HemisphereLight(0xbac8ff,0x62608d,2.1));
  const prop = group(scene);
  if (kind === 'plant') plant(prop);
  else cup(prop);
  if (kind === 'garden-trophy') {
    const sprout = plant(group(scene,0,1.07,.02));
    sprout.scale.setScalar(.32);
  }
  const base = disk(scene,slate,0,-.08,0,.67,.13);
  base.scale.z = .84;
  camera.position.set(2,2.7,6);
  camera.lookAt(0,.63,0);
  function draw() {
    const {clientWidth:w,clientHeight:h} = host;
    if (!w || !h) return;
    const aspect=w/h;
    const halfHeight = Math.max(.95,.85/aspect);
    camera.left = -halfHeight * aspect;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.near = .01;
    camera.far = 35;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    renderer.render(scene,camera);
  }
  const observer = new ResizeObserver(draw);
  observer.observe(host);
  draw();
  return () => {
    observer.disconnect();
    scene.traverse(part => {
      if (!part.isMesh) return;
      part.geometry.dispose();
      part.material.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
