import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readAccessories} from './bubby-accessory-settings.js';

let source;
const asset = () => source ??= new GLTFLoader().loadAsync('/assets/bubby-accessories.glb')
  .catch(error => { source = undefined; throw error; });

export async function smilingStar() {
  const {scene} = await asset();
  return scene.getObjectByName('Smiling_star').clone();
}

const fittings = {
  head: ['Head',0,.388,.112,.49],
  clothing: ['Chest',0,-.253,.175,.46],
  neck: ['Chest',0,-.108,.215,.30],
  bag: ['Chest',.235,-.251,.205,.24],
  hands: ['Chest',0,-.26,.165,.53],
  toy: ['HandL',.365,-.275,.157,.23],
  pendant: ['Pendant',.002,-.132,.236,.166]
};

function findPiece(scene,name) {
  return scene.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
}

export function mountAccessories(model, target) {
  const mounts = new Map();
  const stars = model.getObjectByName('Stars');
  const sparks = stars?.children.filter(part => part.isMesh) ?? [];
  const originals = new Map();
  // The original pendant is baked into the body mesh. A small backing covers it
  // under the new applique in both the static and skinned models.
  const backing = new T.Mesh(new T.CircleGeometry(.5,32),
    new T.MeshStandardMaterial({color:0xc19c57,roughness:.9}));
  backing.scale.set(.151,.105,1);
  backing.position.z = -.018;
  let revision = 0, disposed = false;
  target.updateWorldMatrix(true,true);
  for (const [slot,[bone,x,y,z]] of Object.entries(fittings)) {
    const anchor = new T.Group();
    anchor.position.set(x,y,z);
    target.add(anchor);
    model.getObjectByName(bone)?.attach(anchor);
    mounts.set(slot,anchor);
  }
  async function update(value,legacyOutfit) {
    const turn = ++revision;
    const {scene} = await asset();
    if (disposed || turn !== revision) return;
    const equipped = readAccessories(value);
    if (!equipped.head && legacyOutfit === 'stargazer') equipped.head = 'Sleep cap';
    if (!equipped.head && legacyOutfit === 'explorer') equipped.head = 'Explorer helmet';
    for (const [slot,anchor] of mounts) {
      anchor.clear();
      const name = slot === 'pendant' ? 'Smiling star' : equipped[slot];
      if (slot === 'pendant') anchor.add(backing);
      if (!name) continue;
      const piece = findPiece(scene,name).clone();
      piece.scale.setScalar(fittings[slot][4]);
      if (slot === 'head') {
        if (['Explorer helmet','Headphones'].includes(name)) piece.position.y = -.038;
        else if (['Party hat','Crown','Sleep cap'].includes(name)) piece.position.y = .025;
      }
      if (slot === 'clothing' && ['Overalls','Paw dress','Star cape'].includes(name)) piece.position.y = -.045;
      anchor.add(piece);
    }
    for (const spark of sparks) {
      if (originals.has(spark)) continue;
      const geometry = spark.geometry;
      geometry.computeBoundingBox();
      const size = geometry.boundingBox.getSize(new T.Vector3());
      const piece = findPiece(scene,'Smiling star');
      originals.set(spark,{geometry,material:spark.material});
      spark.geometry = piece.geometry.clone().scale(size.x,size.x,size.x);
      spark.material = piece.material;
    }
  }
  return {update,dispose() {
    disposed = true;
    for (const part of mounts.values()) part.removeFromParent();
    backing.geometry.dispose();
    backing.material.dispose();
    for (const [spark,original] of originals) {
      spark.geometry.dispose();
      Object.assign(spark,original);
    }
  }};
}

export function mountStar(host,onReady) {
  let disposed = false, renderer, resize;
  smilingStar().then(model => {
    if (disposed) return;
    const scene = new T.Scene();
    const lamp = new T.DirectionalLight(0xfff4de,2.4);
    lamp.position.set(-2,3,4);
    scene.add(model,lamp,new T.HemisphereLight(0xfffaf0,0xb1a191,1.8));
    const camera = new T.OrthographicCamera(-.64,.64,.64,-.64,.01,10);
    camera.position.z = 3;
    renderer = new T.WebGLRenderer({alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    renderer.domElement.setAttribute('aria-hidden','true');
    host.append(renderer.domElement);
    function draw() {
      const {clientWidth:width,clientHeight:height} = host;
      if (!width || !height) return;
      const aspect = width/height;
      camera.left = -.64 * Math.max(1,aspect);
      camera.right = -camera.left;
      camera.top = .64 * Math.max(1,1/aspect);
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      renderer.setSize(width,height,false);
      renderer.render(scene,camera);
    }
    resize = new ResizeObserver(draw);
    resize.observe(host);
    draw();
    onReady?.();
  }).catch(error => console.warn('BUBBY star asset could not load.',error));
  return () => {
    disposed = true;
    resize?.disconnect();
    if (!renderer) return;
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
