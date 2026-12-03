import * as T from 'three';

const wood = 0x7868a3;
const darkWood = 0x413c68;
const lily = 0xc9b8f2;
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
const box = (parent, color, x,y,z,w,h,d) => mesh(parent,new T.BoxGeometry(w,h,d),color,x,y,z);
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

function wardrobe(parent) {
  box(parent,darkWood,0,.85,0,1.56,1.72,.72);
  box(parent,wood,0,1.69,.035,1.72,.13,.79);
  box(parent,wood,0,.12,.045,1.64,.18,.78);
  for(const side of [-1,1]) {
    box(parent,0x8c80b5,.39*side,.90,.385,.72,1.30,.07);
    box(parent,wood,.39*side,.90,.433,.56,1.09,.025);
    ball(parent,lily,.13*side,.86,.478,.049);
  }
}

function desk(parent) {
  box(parent,wood,0,.72,.02,1.58,.12,.82);
  for(const x of [-.62,.62]) {
    for(const z of [-.26,.28])box(parent,darkWood,x,.32,z,.13,.64,.13);
  }
  box(parent,0xc9b89f,.14,.81,.10,.48,.055,.34).rotation.y=-.23;
  box(parent,0xf2e1c1,.14,.847,.10,.45,.023,.32).rotation.y=-.23;
  disk(parent,darkWood,-.52,.81,.06,.12,.06);
  disk(parent,lily,-.52,1,.06,.023,.32);
  mesh(parent,new T.ConeGeometry(.19,.25,24),0xa69ac7,-.52,1.24,.06);
}
function shelf(parent) {
  box(parent,darkWood,0,.68,0,1.38,1.36,.58);
  for(const y of [.08,.54,1,1.37])box(parent,wood,0,y,.065,1.5,.095,.64);
  for(const [x,color,angle] of [[-.36,lily,.1],[-.17,0x889dc7,0],[.035,0x9ab7ab,-.17]]) {
    box(parent,color,x,.75,.26,.15,.34,.17).rotation.z=angle;
  }
  const top=group(parent,.37,1.42,.09);
  disk(top,lily,0,.05,0,.18,.10);
  const ornament=mesh(top,new T.OctahedronGeometry(.18),lily,0,.27,0);
  ornament.rotation.y=.4;
}
function doorway(parent) {
  const arch = new T.Shape();
  arch.moveTo(-.54,0); arch.lineTo(.54,0); arch.lineTo(.54,.97);
  arch.absarc(0,.97,.54,0,Math.PI,false); arch.lineTo(-.54,0);
  const outline = new T.ShapeGeometry(arch,32);
  mesh(parent,outline,darkWood,0,0,0);
  const inset=mesh(parent,outline.clone(),0x56638d,0,.03,.022);
  inset.scale.set(.8,.88,1);
  ball(parent,lily,.25,.64,.04,.035);
  const pot=plant(group(parent,.62,0,.29));
  pot.scale.setScalar(.59);
}

function room(scene) {
  const floor=group(scene);
  box(floor,0x27375f,0,-.13,-.1,10.6,.24,4.15);
  box(floor,slate,0,-.042,-.03,10.5,.09,4.09);
  for(const z of [-1.5,-.78,-.05,.67,1.40])box(floor,0x283958,0,.008,z,10.4,.006,.024);
  const cabinets = [
    [wardrobe,-3.72,.21,.27],
    [desk,-2.03,-.42,.15],
    [shelf,2.06,-.67,-.15],
    [doorway,3.72,.21,-.18]
  ];
  for(const [build,x,z,angle] of cabinets) {
    const prop=group(scene,x,0,z);
    prop.rotation.y=angle;
    build(prop);
  }
  disk(scene,0x56618d,0,.027,1.02,1.07,.055).scale.z=.78;
  disk(scene,0x67739b,0,.061,1.02,.81,.02).scale.z=.79;
  const moon = new T.Shape();
  moon.moveTo(.08,.41);
  moon.bezierCurveTo(-.22,.51,-.48,.31,-.48,.04);
  moon.bezierCurveTo(-.48,-.30,-.08,-.50,.22,-.30);
  moon.bezierCurveTo(.38,-.20,.44,-.10,.47,.01);
  moon.bezierCurveTo(.19,-.24,-.17,-.04,-.14,.20);
  moon.bezierCurveTo(-.13,.31,-.04,.39,.08,.41);
  mesh(scene,new T.ShapeGeometry(moon,28),0xe7e0f3,0,2.32,-1.35,true);
  for(const [x,y,size] of [[-3,2.20,.040],[-2.68,2.44,.033],[-2.38,2.16,.019],[1.25,2.28,.041],[1.58,2.09,.026],[2.03,2.38,.035],[3.22,2.05,.026]]) {
    ball(scene,0xd2c9ef,x,y,-1.36,size,true);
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
  if (kind === 'room') {
    room(scene);
    camera.position.set(0,4.4,10);
    camera.lookAt(0,1.15,0);
  } else {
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
  }
  function draw() {
    const {clientWidth:w,clientHeight:h} = host;
    if (!w || !h) return;
    const aspect=w/h;
    const halfHeight = kind === 'room' ? Math.max(1.96,5.48/aspect) : Math.max(.95,.85/aspect);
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
