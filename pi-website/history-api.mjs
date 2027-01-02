import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {loadJson, writeJson} from './storage.mjs';

const ROOT='/api/history', CLAIM_CALLBACK='/api/season14-claims/callback';
const SEASONS=new Set(['origins','s1','s2','s3','s35','s4','s5','s6','s7','s8','s9','s10','s11','s12','s13','s13-5','s14']);
const MAX_IMAGE=4*1024*1024, MAX_BODY=MAX_IMAGE+16384, MAX_TOTAL=1024*1024*1024;
const snowflake=v=>typeof v==='string'&&/^\d{17,20}$/.test(v);
const hash=b=>createHash('sha256').update(b).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const clean=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
const cookie=(name,value,age,scope=ROOT)=>name+'='+value+'; Path='+scope+'; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';
const cookies=req=>Object.fromEntries((req.headers.cookie??'').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(([k,v])=>k&&v));
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end(JSON.stringify(data));}
function redirect(res,location,...values){res.writeHead(303,{'Location':location,'Set-Cookie':values,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end();}
const fail=(res,status,error)=>json(res,status,{error});
const archiveId=/^[\w .-]+\.webp$/i, uploadId=/^[a-f0-9]{64}$/;
// Use explicitly identified staff role IDs, not a client assertion or a generic
// Discord permission. Older Flowers configurations may have these named fields.
export function historyStaffRoles(cfg,flowersDir){
  let bot={};try{bot=loadJson(path.join(flowersDir,'config.json'));}catch{}
  const roles=cfg.historyStaffRoleIds??{};
  const result=[];
  for(const name of ['watcher','admin','subadmin']){
    const explicit=roles[name];
    const candidates=explicit!==undefined?(Array.isArray(explicit)?explicit:[explicit]):[bot[name+'Role'],bot[name+'RoleId'],bot.roles?.[name]];
    const ids=[...new Set(candidates.filter(snowflake))];
    if(ids.length!==1)return new Set(); // Fail closed if a named role is missing or ambiguous.
    result.push(ids[0]);
  }
  return new Set(result).size===3?new Set(result):new Set();
}
export function archivePhotos(html){
  const rows=new Map();
  for(const match of html.matchAll(/<figure class="history-shot" data-archive-id="([^"]+)">[\s\S]*?<\/figure>/g)){
    const id=match[1];
    if(archiveId.test(id))rows.set(id,{id,url:'/assets/history/'+encodeURIComponent(id),thumb:'/assets/history/thumbs/'+encodeURIComponent(id)});
  }
  return rows;
}
export function filterArchive(html,hidden){
  return html.replace(/<figure class="history-shot" data-archive-id="([^"]+)">[\s\S]*?<\/figure>/g,(figure,id)=>hidden.has(id)?'':figure);
}
// The client encodes an opaque, still WebP in canvas. Accept only a simple
// VP8/VP8L image, never metadata, animation, extra payload, SVG, or arbitrary
// file paths. Bounds are checked before any file is written.
export function imageDimensions(b){
  if(!Buffer.isBuffer(b)||b.length<26||b.length>MAX_IMAGE||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP'||b.readUInt32LE(4)!==b.length-8)return null;
  const kind=b.toString('ascii',12,16),len=b.readUInt32LE(16);
  if(20+len+(len%2)!==b.length)return null;
  let w,h;
  if(kind==='VP8 '&&len>=10&&!(b[20]&1)&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a){
    w=b.readUInt16LE(26)&0x3fff;h=b.readUInt16LE(28)&0x3fff;
  }else if(kind==='VP8L'&&len>=5&&b[20]===0x2f){
    const bits=b.readUInt32LE(21);if(bits>>>29)return null;w=(bits&0x3fff)+1;h=((bits>>>14)&0x3fff)+1;
  }else return null;
  return w>=64&&h>=64&&w<=2560&&h<=2560&&w*h<=5000000?{width:w,height:h}:null;
}
function validDate(value){
  if(value===''||value===undefined)return '';
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2019-06-06'||value>new Date().toISOString().slice(0,10))return null;
  const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?value:null;
}
const statusSet=new Set(['pending','approved','rejected','removed']);
export function createHistoryStore(dir,archive,assetRoot){
  const file=path.join(dir,'history.json'),images=path.join(dir,'photos');
  const duplicate='2023-10-27_17.31.24.webp';
  let state=fs.existsSync(file)?loadJson(file):{version:1,photos:[],hidden:archive.has(duplicate)?{[duplicate]:{actor:'duplicate-audit',at:'2027-01-02'}}:{}};
  if(state.version!==1||!Array.isArray(state.photos)||!state.hidden||typeof state.hidden!=='object'||Array.isArray(state.hidden)
    ||state.photos.some(r=>!uploadId.test(r.id)||!statusSet.has(r.status)||!SEASONS.has(r.season)||!snowflake(r.owner)||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>MAX_IMAGE)
    ||new Set(state.photos.map(r=>r.id)).size!==state.photos.length||Object.keys(state.hidden).some(id=>!archiveId.test(id)))
    throw Error('Invalid History state; refusing to overwrite it.');
  const archivedHashes=new Set();
  for(const id of archive.keys()){
    for(const rel of [id,path.join('thumbs',id)]){
      try{archivedHashes.add(hash(fs.readFileSync(path.join(assetRoot,rel))));}catch(e){if(e.code!=='ENOENT')throw e;}
    }
  }
  const save=next=>{writeJson(file,next);state=next;};
  const publicRow=r=>({id:r.id,description:r.description??r.title??'',season:r.season,date:r.date,credit:r.credit,width:r.width,height:r.height,url:ROOT+'/photo/'+r.id});
  const staffRow=r=>({...publicRow(r),status:r.status,submittedAt:r.submittedAt,moderatedAt:r.moderatedAt??null});
  return {
    hidden:()=>new Set(Object.keys(state.hidden)),
    publicPhotos:()=>state.photos.filter(r=>r.status==='approved').map(publicRow),
    mine:id=>state.photos.filter(r=>r.owner===id).map(staffRow),
    moderation:()=>({photos:state.photos.map(staffRow),hidden:Object.keys(state.hidden).filter(id=>archive.has(id)).map(id=>archive.get(id))}),
    image(id){const row=state.photos.find(r=>r.id===id);return row?{row,file:path.join(images,id+'.webp')}:null;},
    submit({owner,credit,season,description,date,bytes,sourceHash}){
      const dimensions=imageDimensions(bytes),taken=validDate(date),caption=clean(description,300);
      if(!snowflake(owner)||!SEASONS.has(season)||taken===null||!dimensions)return {status:400,error:'Choose a season, optional valid date and a supported screenshot.'};
      const id=hash(bytes);
      if(archivedHashes.has(id)||(typeof sourceHash==='string'&&archivedHashes.has(sourceHash))||state.photos.some(r=>r.id===id))return {status:409,error:'This exact photo is already archived or submitted.'};
      if(state.photos.filter(r=>r.owner===owner&&r.status==='pending').length>=5)return {status:429,error:'You have five pending submissions. Wait for staff review.'};
      if(state.photos.length>=2000||state.photos.reduce((n,r)=>n+r.bytes,0)+bytes.length>MAX_TOTAL)return {status:507,error:'The archive is full. Contact staff.'};
      const row={id,owner,credit:clean(credit,64)||'Allium player',season,description:caption,date:taken,...dimensions,bytes:bytes.length,status:'pending',submittedAt:new Date().toISOString()};
      fs.mkdirSync(images,{recursive:true,mode:0o700});
      const dest=path.join(images,id+'.webp');
      // No overwrite, including a recovered image left behind by a failed write.
      try{fs.writeFileSync(dest,bytes,{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST'||hash(fs.readFileSync(dest))!==id)throw e;}
      save({...state,photos:[...state.photos,row]});
      return {status:201,photo:staffRow(row)};
    },
    moderate(id,action,actor){
      const row=state.photos.find(r=>r.id===id);
      if(!row)return {status:404,error:'Photo not found.'};
      const allowed={pending:{approve:'approved',reject:'rejected'},approved:{remove:'removed'},rejected:{restore:'pending'},removed:{restore:'approved'}};
      const status=Object.hasOwn(allowed[row.status],action)?allowed[row.status][action]:null;if(!status)return {status:409,error:'This photo has already changed status.'};
      const next={...row,status,moderatedBy:actor,moderatedAt:new Date().toISOString()};
      save({...state,photos:state.photos.map(r=>r.id===id?next:r)});
      return {status:200,photo:staffRow(next)};
    },
    moderateArchive(id,action,actor){
      if(!archive.has(id))return {status:404,error:'Archive photo not found.'};
      const hidden={...state.hidden};
      if(action==='remove')hidden[id]={actor,at:new Date().toISOString()};
      else if(action==='restore')delete hidden[id];
      else return {status:400,error:'Invalid archive action.'};
      save({...state,hidden});return {status:200,ok:true};
    }
  };
}
async function boundedBody(req,max){
  const length=Number(req.headers['content-length']??0);
  if(!Number.isSafeInteger(length)||length<0||length>max){req.resume();throw Object.assign(Error('Too large'),{status:413});}
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>max)throw Object.assign(Error('Too large'),{status:413});chunks.push(chunk);}
  return Buffer.concat(chunks);
}
export function isHistoryCallback(url){return url.pathname===CLAIM_CALLBACK&&url.searchParams.get('state')?.startsWith('history.');}
export function createHistoryHandler({cfg,flowersDir,store,env=process.env,fetcher=fetch,clock=Date.now}){
  const origin=new URL(cfg.publicOrigin),configured=origin.protocol==='https:'&&snowflake(env.DISCORD_CLIENT_ID)&&Boolean(env.DISCORD_CLIENT_SECRET)&&snowflake(cfg.guildId);
  const callback=origin.origin+CLAIM_CALLBACK,states=new Map(),sessions=new Map();
  const staffRoles=()=>historyStaffRoles(cfg,flowersDir);
  const canSubmit=()=>configured&&staffRoles().size>0;
  const isStaff=m=>{const allowed=staffRoles();return Array.isArray(m?.roles)&&m.roles.some(id=>allowed.has(id));};
  let lastCleanup=0;
  async function member(access){
    const r=await fetcher('https://discord.com/api/v10/users/@me/guilds/'+cfg.guildId+'/member',{headers:{authorization:'Bearer '+access},signal:AbortSignal.timeout(8000)});
    if(r.status===401||r.status===403||r.status===404)return null;
    if(!r.ok)throw Error('Discord unavailable');
    const m=await r.json();return Array.isArray(m?.roles)?m:null;
  }
  return async function handler(req,res,url){
    const now=clock();
    if(now>=lastCleanup){for(const map of [states,sessions])for(const [k,v] of map)if(v.exp<=now)map.delete(k);lastCleanup=now+60000;}
    const local=url.pathname.slice(ROOT.length),host=req.headers.host===origin.host,jar=cookies(req),sid=jar.allium_history_session;
    const session=sessions.get(sid),user=session&&session.exp>now?session:null;
    if(req.method==='GET'&&local==='/login'){
      if(!configured||!host)return redirect(res,'/history/?notice=unavailable');
      if(states.size>=1000)return fail(res,429,'Too many login attempts.');
      const state='history.'+token();states.set(state,{exp:now+600000});
      const auth=new URL('https://discord.com/oauth2/authorize');
      auth.search=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'identify guilds.members.read',state});
      return redirect(res,auth.href,cookie('allium_history_state',state,600,CLAIM_CALLBACK));
    }
    if(req.method==='GET'&&isHistoryCallback(url)){
      const state=url.searchParams.get('state'),code=url.searchParams.get('code'),saved=states.get(state);
      const clear=cookie('allium_history_state','',0,CLAIM_CALLBACK);
      if(!configured||!host||!code||state!==jar.allium_history_state||!saved||saved.exp<=now)return redirect(res,'/history/?notice=signin',clear);
      states.delete(state);
      try{
        const response=await fetcher('https://discord.com/api/v10/oauth2/token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code,client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,redirect_uri:callback}),signal:AbortSignal.timeout(8000)});
        if(!response.ok)return redirect(res,'/history/?notice=signin',clear);
        const result=await response.json(),access=result.access_token;
        if(typeof access!=='string'||!access)return redirect(res,'/history/?notice=signin',clear);
        const [u,m]=await Promise.all([fetcher('https://discord.com/api/v10/users/@me',{headers:{authorization:'Bearer '+access},signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null),member(access)]);
        if(!snowflake(u?.id)||!m)return redirect(res,'/history/?notice=member',clear);
        if(sessions.size>=2000)return redirect(res,'/history/?notice=signin',clear);
        const maxAge=Math.min(14400,Number.isFinite(result.expires_in)?Math.max(1,Math.floor(result.expires_in)):14400);
        const key=token();sessions.delete(sid);sessions.set(key,{id:u.id,label:clean(m.nick||u.global_name||u.username,64)||'Allium player',access,member:m,memberAt:clock(),exp:now+maxAge*1000});
        return redirect(res,'/history/',clear,cookie('allium_history_session',key,maxAge));
      }catch{return redirect(res,'/history/?notice=signin',clear);}
    }
    const refresh=async(fresh=false)=>{
      if(!user||!host)return null;
      if(!fresh&&user.member&&clock()-user.memberAt<15000)return user.member;
      const m=await member(user.access);
      if(!m)sessions.delete(sid);else{user.member=m;user.memberAt=clock();}
      return m;
    };
    if(req.method==='GET'&&local===''){
      let identity=null,staff=false;
      try{const m=await refresh();if(m){identity={label:user.label};staff=isStaff(m);}}catch{}
      return json(res,200,{photos:store.publicPhotos(),user:identity,staff,loginAvailable:configured&&host,submissionsOpen:canSubmit()&&host,mine:identity?store.mine(user.id):[]});
    }
    if(req.method==='GET'&&local.startsWith('/photo/')){
      const id=local.slice(7);if(!uploadId.test(id))return fail(res,404,'Not found.');
      const item=store.image(id);if(!item)return fail(res,404,'Not found.');
      if(item.row.status!=='approved'){
        try{const m=await refresh();if(!m||(item.row.owner!==user.id&&!isStaff(m)))return fail(res,404,'Not found.');}catch{return fail(res,503,'Discord verification temporarily unavailable.');}
      }
      try{const stat=fs.statSync(item.file);res.writeHead(200,{'Content-Type':'image/webp','Content-Length':stat.size,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});fs.createReadStream(item.file).on('error',()=>res.destroy()).pipe(res);return;}
      catch{return fail(res,404,'Not found.');}
    }
    if(req.method==='GET'&&local==='/moderation'){
      try{if(!isStaff(await refresh()))return fail(res,403,'Staff only.');return json(res,200,store.moderation());}catch{return fail(res,503,'Discord verification temporarily unavailable.');}
    }
    if(req.method!=='POST')return fail(res,404,'Not found.');
    if(!host||req.headers.origin!==origin.origin)return fail(res,403,'Invalid request origin.');
    if(local==='/logout'){sessions.delete(sid);return redirect(res,'/history/',cookie('allium_history_session','',0));}
    if(!user)return fail(res,401,'Sign in with Discord first.');
    let m;try{m=await refresh(true);}catch{return fail(res,503,'Discord verification temporarily unavailable.');}
    if(!m)return fail(res,403,'You must be a member of Allium’s Discord.');
    if(local==='/submit'){
      if(!canSubmit())return fail(res,503,'Submissions are not configured yet.');
      if(!String(req.headers['content-type']).startsWith('multipart/form-data;'))return fail(res,415,'Expected a screenshot form.');
      let form,bytes;
      try{
        const body=await boundedBody(req,MAX_BODY);
        form=await new Response(body,{headers:{'Content-Type':req.headers['content-type']}}).formData();
        const photo=form.get('photo');if(!photo||typeof photo.arrayBuffer!=='function'||photo.type!=='image/webp'||photo.size>MAX_IMAGE)return fail(res,400,'Invalid screenshot.');
        bytes=Buffer.from(await photo.arrayBuffer());
      }catch(e){return fail(res,e.status??400,'Invalid or oversized upload.');}
      const {status,...body}=store.submit({owner:user.id,credit:user.label,season:form.get('season'),description:form.get('description'),date:form.get('date')??'',bytes,sourceHash:form.get('sourceHash')});return json(res,status,body);
    }
    if(local==='/moderate'){
      if(!isStaff(m))return fail(res,403,'Staff only.');
      let input;try{input=JSON.parse((await boundedBody(req,4096)).toString('utf8'));}catch{return fail(res,400,'Invalid moderation request.');}
      const {id,action,archive}=input??{};
      if(typeof id!=='string'||!['approve','reject','remove','restore'].includes(action))return fail(res,400,'Invalid moderation request.');
      const {status,...body}=archive===true?store.moderateArchive(id,action,user.id):store.moderate(id,action,user.id);
      return json(res,status,body);
    }
    return fail(res,404,'Not found.');
  };
}
