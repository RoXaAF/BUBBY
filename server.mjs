import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {initial,roll,action,policy,check} from './backend/model.mjs';
import {createFamilyDemo} from './backend/family-demo.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const mime={'.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.ico':'image/x-icon'};
async function readAction(req) {
  const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Expected JSON');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 32768) fail(413, 'Action too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { return fail(400, 'Invalid JSON'); }
}

export function createServer({file=process.env.BUBBY_STATE_FILE??path.join(homedir(),'.bubby','demo.json'),publicDir=path.join(root,'public'),family}={}) {
  let state=!family && (fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):initial());
  const demo = family && createFamilyDemo(family);
  let codes=new Map();
  const server = http.createServer(async(req,res)=>{
    function json(code,value){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
    try {
      const host=req.headers.host;
      if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)||req.headers.origin && req.headers.origin!=='http://'+host)return json(403,{error:'Local requests only'});
      const url=new URL(req.url,'http://'+host);
      if(url.pathname.startsWith('/api/')){
        if (demo) {
          if (!url.pathname.startsWith('/api/family/')) return json(404, {error:'Unknown route'});
          const input = req.method === 'POST' ? await readAction(req) : undefined;
          return json(200, demo.dispatch(req.method, url.pathname, req.headers.authorization, input));
        }
        if(req.method==='GET'){
          const view=structuredClone(state);roll(view,new Date());
          if(url.pathname==='/api/state')return json(200,{state:view});
          if(url.pathname==='/api/policy')return json(200,policy(view,url.searchParams.get('deviceId'),url.searchParams.get('target'),url.searchParams.get('kind')));
        }
        if(req.method!=='POST'||url.pathname!=='/api/action')return json(404,{error:'Unknown route'});
        const input = await readAction(req);
        const next=structuredClone(state), nextCodes=new Map(codes);
        roll(next,new Date());
        const extra=action(next,input,nextCodes);
        if(input.type!=='tutor'){
          fs.mkdirSync(path.dirname(file),{recursive:true});
          const tmp=file+'.'+randomUUID()+'.tmp';
          try{fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,file)}finally{fs.rmSync(tmp,{force:true})}
          state=next;codes=nextCodes;
        }
        return json(200,{state:next,...extra});
      }
      if(!['GET','HEAD'].includes(req.method))return json(405,{error:'Method unsupported'});
      const requestedPath=decodeURIComponent(url.pathname);
      const pathname=requestedPath==='/assets/BUBBY.glb'?'/assets/BUBBY MODEL.glb':requestedPath;
      const vendor=pathname.startsWith('/vendor/three/');
      const base=vendor?path.join(root,'node_modules/three'):publicDir;
      const rel=vendor?pathname.slice(14):pathname.slice(1)||'index.html';
      check(!/[\\:\x00]/.test(rel)&&!rel.split('/').includes('..'),'Invalid path');
      const filename=path.resolve(base,rel);
      check(filename.startsWith(path.resolve(base)+path.sep),'Invalid path');
      const stat=fs.statSync(filename,{throwIfNoEntry:false});
      if(!stat?.isFile())return json(404,{error:'File unavailable'});
      res.writeHead(200,{'Content-Type':mime[path.extname(filename)]??'application/octet-stream','Content-Length':stat.size,'X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD')return res.end();
      const stream=fs.createReadStream(filename);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
    }catch(e){json(e.status??(e instanceof URIError?400:500),{error:e.status?e.message:'Request failed'})}
  });
  if (demo) {
    server.prepareFamilyVoice = demo.prepareVoice;
    server.once('close',demo.dispose);
  }
  return server;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  createServer().listen(4173,'127.0.0.1',()=>console.log('BUBBY demo at http://127.0.0.1:4173'));
}
