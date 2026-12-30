import {playerName,rectangle} from './rules.mjs';

const root='/api/season14-claims';
const page='/claims/';
const ttl=60*60*4;
const json=(payload,status=200)=>Response.json(payload,{status,headers:{'cache-control':'no-store'}});
const cookie=(name,value,age)=>name+'='+value+'; Path='+root+'; Max-Age='+age+
  '; Secure; HttpOnly; SameSite=Lax';
const getCookie=(request,name)=>request.headers.get('cookie')?.split(';').map(part=>part.trim())
  .find(part=>part.startsWith(name+'='))?.slice(name.length+1);
function redirect(location,...cookies) {
  const headers=new Headers({location,'cache-control':'no-store'});
  for(const value of cookies) headers.append('set-cookie',value);
  return new Response(null,{status:303,headers});
}
function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function decode(value) {
  return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0));
}
async function signKey(secret) {
  return crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function seal(secret,data) {
  const body=encode(new TextEncoder().encode(JSON.stringify(data)));
  const signed=await crypto.subtle.sign('HMAC',await signKey(secret),new TextEncoder().encode(body));
  return body+'.'+encode(new Uint8Array(signed));
}
async function session(request,secret) {
  try {
    const parts=getCookie(request,'allium_claim_session')?.split('.');
    if(parts?.length!==2) return null;
    const [body,sig]=parts;
    if(!await crypto.subtle.verify('HMAC',await signKey(secret),decode(sig),new TextEncoder().encode(body))) return null;
    const info=JSON.parse(new TextDecoder().decode(decode(body)));
    return info.exp>Date.now() && /^\d{17,20}$/.test(info.id) ? info : null;
  } catch {return null;}
}

async function discordMember(token,guild) {
  const auth={authorization:'Bearer '+token};
  const timeout=()=>AbortSignal.timeout(8000);
  const [user,member]=await Promise.all([
    fetch('https://discord.com/api/v10/users/@me',{headers:auth,signal:timeout()}),
    fetch('https://discord.com/api/v10/users/@me/guilds/'+guild+'/member',{headers:auth,signal:timeout()})
  ]);
  if(!user.ok || !member.ok) return null;
  return {user:await user.json(),member:await member.json()};
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.origin!==env.SITE_ORIGIN || !url.pathname.startsWith(root)) return json({error:'Not found.'},404);
    const path=url.pathname.slice(root.length);
    const storage=env.CLAIMS.get(env.CLAIMS.idFromName('season-14'));
    const online=env.CLAIMS_OPEN==='true';
    if(request.method==='GET' && path==='') {
      const response=await storage.fetch('https://internal/list');
      const user=env.SESSION_SECRET ? await session(request,env.SESSION_SECRET) : null;
      const claims=(await response.json()).map(({owner,...claim})=>({...claim,mine:owner===user?.id}));
      return json({claims,user:user?{label:user.label}:null,open:online});
    }
    if(!env.SESSION_SECRET || env.SESSION_SECRET.length<32 || !env.DISCORD_CLIENT_ID ||
       !env.DISCORD_CLIENT_SECRET || !env.DISCORD_GUILD_ID || !env.CLAIMER_ROLE_IDS?.trim()) {
      return json({error:'Discord sign-in is not configured yet.'},503);
    }
    const callback=env.SITE_ORIGIN+root+'/callback';
    if(request.method==='GET' && path==='/login') {
      if(!online) return redirect(page+'?notice=closed');
      const state=encode(crypto.getRandomValues(new Uint8Array(24)));
      const auth=new URL('https://discord.com/oauth2/authorize');
      auth.search=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,redirect_uri:callback,
        response_type:'code',scope:'identify guilds.members.read',state});
      return redirect(auth.href,cookie('allium_claim_state',state,600));
    }
    if(request.method==='GET' && path==='/callback') {
      const clear=cookie('allium_claim_state','',0);
      const code=url.searchParams.get('code');
      if(!online || !code || !url.searchParams.get('state') ||
         url.searchParams.get('state')!==getCookie(request,'allium_claim_state')) {
        return redirect(page+'?notice=signin',clear);
      }
      try {
        const response=await fetch('https://discord.com/api/v10/oauth2/token',{
          method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code,
            client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,redirect_uri:callback}),
          signal:AbortSignal.timeout(8000)
        });
        if(!response.ok) return redirect(page+'?notice=signin',clear);
        const token=(await response.json()).access_token;
        const status=await discordMember(token,env.DISCORD_GUILD_ID);
        const accepted=env.CLAIMER_ROLE_IDS.split(',').map(role=>role.trim()).filter(Boolean);
        if(!status || !/^\d{17,20}$/.test(status.user.id) ||
           !status.member.roles.some(role=>accepted.includes(role))) return redirect(page+'?notice=role',clear);
        const info={id:status.user.id,label:String(status.member.nick || status.user.global_name ||
          status.user.username).replace(/[\u0000-\u001f\u007f]/g,'').slice(0,64),exp:Date.now()+ttl*1000};
        return redirect(page,clear,cookie('allium_claim_session',await seal(env.SESSION_SECRET,info),ttl));
      } catch {return redirect(page+'?notice=signin',clear);}
    }
    if(request.headers.get('origin')!==env.SITE_ORIGIN) return json({error:'Invalid request origin.'},403);
    if(request.method==='POST' && path==='/logout') return redirect(page,cookie('allium_claim_session','',0));
    if(path!=='/mine' || !['PUT','DELETE'].includes(request.method)) return json({error:'Not found.'},404);
    if(!online) return json({error:'Reservations are closed.'},403);
    const user=await session(request,env.SESSION_SECRET);
    if(!user) return json({error:'Sign in with Discord to save a reservation.'},401);
    let claim=null;
    let name=null;
    if(request.method==='PUT') {
      const body=await request.text();
      if(body.length>1024) return json({error:'Invalid selection.'},400);
      try {
        const input=JSON.parse(body);
        claim=rectangle(input);
        name=playerName(input?.playerName);
      } catch {}
      if(!claim) return json({error:'Select an area inside the map up to 15 × 15 chunks.'},400);
      if(!name) return json({error:'Enter a Minecraft Java username with 3–16 letters, digits, or underscores.'},400);
    }
    return storage.fetch('https://internal/mine',{method:request.method,
      body:JSON.stringify({user,claim,name})});
  }
};

export class Season14Claims {
  constructor(ctx) {
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS claims (owner TEXT PRIMARY KEY,label TEXT NOT NULL,x1 INTEGER NOT NULL,z1 INTEGER NOT NULL,x2 INTEGER NOT NULL,z2 INTEGER NOT NULL)');
  }
  async fetch(request) {
    const path=new URL(request.url).pathname;
    if(path==='/list' && request.method==='GET') {
      return json(this.sql.exec('SELECT owner,label,x1,z1,x2,z2 FROM claims ORDER BY label').toArray());
    }
    if(path!=='/mine' || !['PUT','DELETE'].includes(request.method)) return json({error:'Not found.'},404);
    const {user,claim,name}=await request.json();
    if(request.method==='DELETE') {
      this.sql.exec('DELETE FROM claims WHERE owner=?',user.id);
      return json({ok:true});
    }
    const {x1,z1,x2,z2}=claim;
    // These synchronous statements run together, so two requests cannot both reserve an overlap.
    const collision=this.sql.exec('SELECT 1 FROM claims WHERE owner<>? AND x1<=? AND x2>=? AND z1<=? AND z2>=? LIMIT 1',
      user.id,x2,x1,z2,z1).toArray().length;
    if(collision) return json({error:'That selection overlaps another reservation.'},409);
    this.sql.exec('INSERT INTO claims VALUES (?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET label=excluded.label,x1=excluded.x1,z1=excluded.z1,x2=excluded.x2,z2=excluded.z2',
      user.id,name,x1,z1,x2,z2);
    return json({ok:true});
  }
}
