import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLevels} from './levels-api.mjs';
import {createClaimStore,createClaimsHandler,loadIPSecret} from './claims-api.mjs';
import {protectedConfigured} from './rules.mjs';
import {loadJson} from './storage.mjs';
import {injectNavigation} from './navigation.mjs';
import {archivePhotos,filterArchive,createHistoryStore,createHistoryHandler,isHistoryCallback} from './history-api.mjs';
export {injectNavigation} from './navigation.mjs';
const BASE=path.dirname(fileURLToPath(import.meta.url));
const ALLOWED_DIRS=new Set(['assets','archive','claims','download','events','history','map','mods','players','plugins','shops','levels']);
const ROOT_FILES=new Set(['index.html','404.html','site.js','style.css','homepage.css','homepage.js','season14.css','mods-data.js','players.json','robots.txt','favicon.ico','sitemap.xml']);
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm','.zip':'application/zip','.mrpack':'application/zip','.txt':'text/plain; charset=utf-8','.xml':'application/xml','.pdf':'application/pdf','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
export function staticPath(raw){
  let pathname;
  try{pathname=decodeURIComponent(raw);}catch{return null;}
  if(pathname.includes('\\')||pathname.includes('\0'))return null;
  const parts=pathname.split('/').filter(Boolean);
  if(parts.some(p=>p.startsWith('.')||p==='..'||p==='node_modules'))return null;
  if(parts.length===0)return 'index.html';
  if(!ALLOWED_DIRS.has(parts[0]))return parts.length===1&&ROOT_FILES.has(parts[0])?parts[0]:null;
  return parts.join('/')+(pathname.endsWith('/')?'/index.html':'');
}
function confinedFile(root,relative){
  try{
    const realRoot=fs.realpathSync(root),file=fs.realpathSync(path.join(realRoot,relative));
    if(!file.startsWith(realRoot+path.sep))return null;
    const stat=fs.statSync(file);return {file,stat};
  }catch{return null;}
}
function reply(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data));}
function serveFile(req,res,entry,pathname,historyStore){
  const {file,stat}=entry,ext=path.extname(file).toLowerCase(),type=MIME[ext];
  if(!type)return reply(res,404,{error:'Not found.'});
  const headers={'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':ext==='.html'?'no-cache':ext==='.json'?'no-cache':'public, max-age=3600'};
  if(ext==='.html'){
    let html=fs.readFileSync(file,'utf8');
    if(staticPath(pathname)==='history/index.html')html=filterArchive(html,historyStore.hidden());
    const body=Buffer.from(injectNavigation(html,pathname));
    res.writeHead(200,{...headers,'Content-Length':body.length});
    return res.end(req.method==='HEAD'?undefined:body);
  }
  let start=0,end=stat.size-1,status=200;
  const range=req.headers.range;
  if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!m||(!m[1]&&!m[2])||stat.size===0){res.writeHead(416,{'Content-Range':'bytes */'+stat.size});return res.end();}
    if(!m[1])start=Math.max(0,stat.size-Number(m[2]));
    else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=stat.size){res.writeHead(416,{'Content-Range':'bytes */'+stat.size});return res.end();}
    status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+stat.size;
  }
  res.writeHead(status,{...headers,'Content-Length':Math.max(0,end-start+1),'Accept-Ranges':'bytes'});
  if(req.method==='HEAD'||stat.size===0)return res.end();
  const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
}
export function createWebsite({base=BASE,config=null,env=process.env,fetcher=fetch}={}){
  const cfg=config??loadJson(path.join(base,'config.json'));
  if(!['127.0.0.1','0.0.0.0','::1'].includes(cfg.host)||!Number.isInteger(cfg.port)||cfg.port<1024||cfg.port>65535)throw Error('Invalid listen address or port.');
  const flowersDir=path.resolve(base,cfg.flowersDirectory),publicRoot=path.join(base,'public'),source=path.join(base,'source');
  const levels=createLevels(path.join(flowersDir,'levels-export.json'));
  const mapFile=path.join(base,'public','claims','reservations.json');
  const protectedAreas=fs.existsSync(mapFile)?JSON.parse(fs.readFileSync(mapFile,'utf8')).protectedAreas:[];
  const claims=createClaimsHandler({cfg,flowersDir,protectedAreas,store:createClaimStore(path.join(base,'data','claims.json')),env,fetcher,ipSecret:loadIPSecret(path.join(base,'data','claim-ip.key'))});
  const historyPage=path.join(source,'history','index.html');
  const archive=archivePhotos(fs.existsSync(historyPage)?fs.readFileSync(historyPage,'utf8'):'');
  const historyStore=createHistoryStore(path.join(base,'data','history'),archive,path.join(source,'assets','history'));
  const history=createHistoryHandler({cfg,flowersDir,store:historyStore,env,fetcher});
  // Check the separate HTTPS map origin at most once every 30 seconds.
  // The browser fetches tiles directly from that origin, never from the website API.
  let mapProbe={available:false,expires:0},mapPending=null;
  async function mapStatus(){
    if(Date.now()<mapProbe.expires)return mapProbe.available;
    if(mapPending)return mapPending;
    mapPending=(async()=>{
      let available=false;
      try{
        const response=await fetcher('https://map.alliummc.online/',{method:'GET',redirect:'error',signal:AbortSignal.timeout(4000)});
        if(response.ok&&(response.headers.get('content-type')||'').includes('text/html')&&response.body){
          const reader=response.body.getReader();let html='',read=0;
          try{while(read<32768){const {value,done}=await reader.read();if(done)break;read+=value.byteLength;html+=new TextDecoder().decode(value);if(/bluemap/i.test(html)){available=true;break;}}}finally{await reader.cancel().catch(()=>{});}
        }else await response.body?.cancel();
      }catch{}
      mapProbe={available,expires:Date.now()+30000};return available;
    })().finally(()=>{mapPending=null;});
    return mapPending;
  }
  const server=http.createServer({requestTimeout:20000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    try{
      const url=new URL(req.url,'http://localhost');
      if(url.pathname==='/healthz')return reply(res,200,{ok:true,leaderboard:Boolean(levels(new URL('http://localhost/'))),reservationsConfigured:protectedConfigured(protectedAreas)});
      if(url.pathname==='/api/map-status'&&req.method==='GET')return reply(res,200,{available:await mapStatus()});
      if(url.pathname==='/api/levels'&&req.method==='GET'){
        const data=levels(url);return reply(res,data?200:503,data??{error:'Waiting for Flowers to export the leaderboard.'});
      }
      if(url.pathname==='/api/history'||url.pathname.startsWith('/api/history/')||isHistoryCallback(url))return await history(req,res,url);
      if(url.pathname==='/api/season14-claims'||url.pathname.startsWith('/api/season14-claims/'))return await claims(req,res,url);
      if(!['GET','HEAD'].includes(req.method))return reply(res,405,{error:'Method not allowed.'});
      const relative=staticPath(url.pathname);
      if(!relative)return reply(res,404,{error:'Not found.'});
      let entry=confinedFile(publicRoot,relative)??confinedFile(source,relative);
      if(entry?.stat.isDirectory()&&!url.pathname.endsWith('/')){
        res.writeHead(308,{Location:url.pathname+'/'+url.search});return res.end();
      }
      if(entry?.stat.isFile())return serveFile(req,res,entry,url.pathname,historyStore);
      const notFound=confinedFile(source,'404.html');
      if(notFound){const data=Buffer.from(injectNavigation(fs.readFileSync(notFound.file,'utf8'),url.pathname));res.writeHead(404,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(req.method==='HEAD'?undefined:data);}
      return reply(res,404,{error:'Not found.'});
    }catch(e){console.warn('Website request error:',e.code??e.name);if(!res.headersSent)reply(res,500,{error:'Temporary website error.'});else res.destroy();}
  });
  return {server,cfg};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {server,cfg}=createWebsite();
  server.listen(cfg.port,cfg.host,()=>console.log('Allium website listening on '+cfg.host+':'+cfg.port));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
}

