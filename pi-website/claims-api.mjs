import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {rectangleTiles,normalizeTiles,tileKey,playerName,MIN,MAX,protectedConfigured} from './rules.mjs';
import {loadJson,writeJson} from './storage.mjs';
const ROOT='/api/season14-claims';
export function clientIP(req){
  // Cloudflare Tunnel connects to this loopback-only origin. Never accept
  // arbitrary forwarding headers from a remote socket.
  const peer=req.socket.remoteAddress;
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer))return null;
  const raw=req.headers['cf-connecting-ip'];
  if(typeof raw!=='string'||raw.includes('%'))return null;
  const type=isIP(raw);if(type===4)return raw;if(type!==6)return null;
  const normalized=new URL('http://['+raw+']/').hostname.slice(1,-1);
  const mapped=/^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(normalized);
  if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);return [a>>8,a&255,b>>8,b&255].join('.');}
  return normalized;
}
export function loadIPSecret(file){
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  try{fs.writeFileSync(file,randomBytes(32),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
  const key=fs.readFileSync(file);if(key.length!==32)throw Error('Invalid IP privacy key.');return key;
}
const snowflake=id=>typeof id==='string'&&/^\d{17,20}$/.test(id);
const cleanLabel=v=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,64);
export function validSpawn(s){
  return s&&[s.x1,s.z1,s.x2,s.z2].every(v=>Number.isInteger(v)&&v>=MIN&&v<=MAX)&&s.x1<=s.x2&&s.z1<=s.z2;
}
export function spawnFromBlocks(x,z,radius){
  if(![x,z,radius].every(Number.isSafeInteger)||radius<0)throw Error('Use whole block coordinates and a nonnegative radius.');
  const s={x1:Math.floor((x-radius)/16),z1:Math.floor((z-radius)/16),x2:Math.floor((x+radius)/16),z2:Math.floor((z+radius)/16)};
  if(!validSpawn(s))throw Error('Spawn area must fit within the reservable world border.');
  return s;
}
export function createClaimStore(file){
  let rows=fs.existsSync(file)?loadJson(file):[];
  if(!Array.isArray(rows))throw Error('Invalid existing claim data. Refusing to overwrite it.');
  rows=rows.map(r=>({owner:r.owner,label:r.label,tiles:r.tiles===undefined?rectangleTiles(r):normalizeTiles(r.tiles,225),...(r.ipKey?{ipKey:r.ipKey}:{})}));
  if(rows.some(r=>!snowflake(r.owner)||!playerName(r.label)||!r.tiles)||new Set(rows.map(r=>r.owner)).size!==rows.length)throw Error('Invalid existing claim data. Refusing to overwrite it.');
  return {
    all:()=>structuredClone(rows),
    publicList:id=>rows.map(({owner,ipKey,...r})=>({...r,mine:owner===id})),
    save(id,selection,name,areas,ipKey){
      if(!/^[a-f0-9]{64}$/.test(ipKey??''))return {status:400,error:'Unable to verify your public IP address.'};
      if(rows.some(r=>r.owner!==id&&r.ipKey===ipKey))return {status:409,error:'A reservation already exists for this public IP address.'};
      const tiles=normalizeTiles(selection),label=playerName(name);
      if(!tiles||!label||!snowflake(id))return {status:400,error:'Select a valid Minecraft username and 1 to 150 distinct chunks.'};
      const picked=new Set(tiles.map(tileKey));
      const area=areas.find(a=>a.tiles.some(t=>picked.has(tileKey(t))));
      if(area)return {status:409,error:'Selection overlaps protected '+area.label+'.'};
      if(rows.some(r=>r.owner!==id&&r.tiles.some(t=>picked.has(tileKey(t)))))return {status:409,error:'Selection overlaps another reservation.'};
      const next=[...rows.filter(r=>r.owner!==id),{owner:id,label,tiles,ipKey}];
      writeJson(file,next);rows=next;return {status:200,ok:true};
    },
    remove(id){const next=rows.filter(r=>r.owner!==id);writeJson(file,next);rows=next;return {status:200,ok:true};}
  };
}
const cookie=(name,value,age)=>name+'='+value+'; Path='+ROOT+'; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';
const cookies=req=>Object.fromEntries((req.headers.cookie??'').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(([k,v])=>k&&v));
const token=()=>randomBytes(32).toString('base64url');
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end(JSON.stringify(data));};
const redirect=(res,location,...values)=>{res.writeHead(303,{'Location':location,'Set-Cookie':values,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end();};
const originOf=cfg=>new URL(cfg.publicOrigin);
async function boundedBody(req){
  if(Number(req.headers['content-length']??0)>6000)throw Error('Body too large');
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>6000)throw Error('Body too large');chunks.push(chunk);}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function claimRolePolicy(cfg,flowersDir){
  let bot={};
  try{bot=loadJson(path.join(flowersDir,'config.json'));}catch{}
  const approved=(cfg.claimRoleIds?.length?cfg.claimRoleIds:[bot.seasonRole,...(bot.approvedRoles??[])]).filter(snowflake);
  const blocked=[...(cfg.blockedRoleIds??[]),bot.applicantRole,bot.bans?.appealsRole].filter(snowflake);
  return {approved:new Set(approved),blocked:new Set(blocked)};
}
export function canClaim(member,policy){
  return Array.isArray(member?.roles)&&member.roles.some(v=>policy.approved.has(v))&&!member.roles.some(v=>policy.blocked.has(v));
}
export function createClaimsHandler({cfg,flowersDir,store,protectedAreas=[],env=process.env,fetcher=fetch,clock=Date.now,ipSecret}){
  const origin=originOf(cfg),states=new Map(),sessions=new Map();
  const configured=Boolean(snowflake(env.DISCORD_CLIENT_ID)&&env.DISCORD_CLIENT_SECRET&&snowflake(cfg.guildId)&&origin.protocol==='https:');
  function policy(){return claimRolePolicy(cfg,flowersDir);}
  const canOpen=()=>cfg.claimsOpen===true&&configured&&protectedConfigured(protectedAreas)&&policy().approved.size>0;
  const cleanup=()=>{for(const map of [states,sessions])for(const [key,value] of map)if(value.exp<=clock())map.delete(key);};
  let cleanupAt=0;
  const callback=origin.origin+ROOT+'/callback';
  async function member(access){
    const response=await fetcher('https://discord.com/api/v10/users/@me/guilds/'+cfg.guildId+'/member',{headers:{authorization:'Bearer '+access},signal:AbortSignal.timeout(8000)});
    return response.ok?response.json():null;
  }
  return async function handler(req,res,url){
    if(clock()>=cleanupAt){cleanup();cleanupAt=clock()+60000;}
    const localPath=url.pathname.slice(ROOT.length);
    const publicHost=req.headers.host===origin.host;
    const online=publicHost&&canOpen();
    const jar=cookies(req),sid=jar.allium_claim_session;
    const current=sessions.get(sid);
    const user=current&&current.exp>clock()?current:null;
    if(req.method==='GET'&&localPath===''){
      return json(res,200,{claims:store.publicList(user?.id),protectedAreas,user:user?{label:user.label}:null,open:online,preview:!publicHost});
    }
    if(req.method==='GET'&&localPath==='/login'){
      if(!online)return redirect(res,'/claims/?notice=closed');
      if(states.size>=1000)return json(res,429,{error:'Too many sign-in attempts. Try again later.'});
      const state=token();states.set(state,{exp:clock()+600000});
      const auth=new URL('https://discord.com/oauth2/authorize');
      auth.search=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'identify guilds.members.read',state});
      return redirect(res,auth.href,cookie('allium_claim_state',state,600));
    }
    if(req.method==='GET'&&localPath==='/callback'){
      const state=url.searchParams.get('state'),code=url.searchParams.get('code'),saved=states.get(state);
      const clear=cookie('allium_claim_state','',0);
      if(!online||!code||state!==jar.allium_claim_state||!saved||saved.exp<=clock())return redirect(res,'/claims/?notice=signin',clear);
      states.delete(state);
      try{
        const response=await fetcher('https://discord.com/api/v10/oauth2/token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code,client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,redirect_uri:callback}),signal:AbortSignal.timeout(8000)});
        if(!response.ok)return redirect(res,'/claims/?notice=signin',clear);
        const result=await response.json(),access=result.access_token;
        if(typeof access!=='string'||!access)return redirect(res,'/claims/?notice=signin',clear);
        const [u,m]=await Promise.all([fetcher('https://discord.com/api/v10/users/@me',{headers:{authorization:'Bearer '+access},signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null),member(access)]);
        if(!snowflake(u?.id)||!canClaim(m,policy()))return redirect(res,'/claims/?notice=role',clear);
        if(sessions.size>=2000)return redirect(res,'/claims/?notice=signin',clear);
        const maxAge=Math.min(14400,Number.isFinite(result.expires_in)?Math.max(60,Math.floor(result.expires_in)):14400);
        const key=token();sessions.delete(sid);sessions.set(key,{id:u.id,label:cleanLabel(m.nick||u.global_name||u.username),access,exp:clock()+maxAge*1000});
        return redirect(res,'/claims/',clear,cookie('allium_claim_session',key,maxAge));
      }catch{return redirect(res,'/claims/?notice=signin',clear);}
    }
    if(req.headers.origin!==origin.origin||!publicHost)return json(res,403,{error:'Invalid request origin.'});
    if(req.method==='POST'&&localPath==='/logout'){sessions.delete(sid);return redirect(res,'/claims/',cookie('allium_claim_session','',0));}
    if(localPath!=='/mine'||!['PUT','DELETE'].includes(req.method))return json(res,404,{error:'Not found.'});
    if(!online)return json(res,403,{error:'Reservations are closed.'});
    if(!user)return json(res,401,{error:'Sign in with Discord to save a reservation.'});
    try{
      if(!canClaim(await member(user.access),policy())){sessions.delete(sid);return json(res,403,{error:'Your Discord account no longer has an approved Allium role.'});}
    }catch{return json(res,503,{error:'Discord verification is temporarily unavailable. Try again.'});}
    if(req.method==='DELETE'){const {status,...body}=store.remove(user.id);return json(res,status,body);}
    let input;try{input=await boundedBody(req);}catch{return json(res,400,{error:'Invalid selection.'});}
    const ip=clientIP(req);
    if(!ip||!ipSecret)return json(res,400,{error:'Unable to verify your public IP address.'});
    const ipKey=createHmac('sha256',ipSecret).update(ip).digest('hex');
    const {status,...body}=store.save(user.id,input?.tiles,input?.playerName,protectedAreas,ipKey);return json(res,status,body);
  };
}

