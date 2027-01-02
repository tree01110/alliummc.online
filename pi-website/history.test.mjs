import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createWebsite} from './server.mjs';
import {resolveModerators} from './configure-history.mjs';
import {archivePhotos,filterArchive,createHistoryStore,imageDimensions,historyStaffRoles} from './history-api.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'allium-history-test-'));
const img=Buffer.from('UklGRkoAAABXRUJQVlA4ID4AAACwAwCdASpAAEAAPjEYi0QiIaERBAAgAwS0gDsAABA3U1AFeIW5AAD+2O7//8bx4FeS7K///4DdfFsvgAAAAA==','base64');
const img2=Buffer.from(img);img2[img2.length-8]^=1;
const duplicate='2023-10-27_17.31.24.webp',keep='2023-10-27_17.31.15.webp';
const html='<html><head></head><body><main>'+[keep,duplicate].map(id=>'<figure class="history-shot" data-archive-id="'+id+'"><a href="/assets/history/'+id+'">Photo</a></figure>').join('')+'</main></body></html>';
const archive=archivePhotos(html);
assert.equal(archive.size,2);assert.equal(imageDimensions(img).width,64);assert.equal(imageDimensions(Buffer.concat([img,Buffer.from('bad')])),null);assert.equal(imageDimensions(Buffer.from('<svg>')),null);
const ids={watcher:'11111111111111111',admin:'22222222222222222',subadmin:'33333333333333333',member:'44444444444444444'};
let memberRole=[ids.member],staffRole=[ids.watcher];
const config={host:'127.0.0.1',port:8787,publicOrigin:'https://alliummc.online',guildId:'55555555555555555',flowersDirectory:'flowers',claimsOpen:false,historyStaffRoleIds:{watcher:ids.watcher,admin:ids.admin,subadmin:ids.subadmin}};
const env={DISCORD_CLIENT_ID:'66666666666666666',DISCORD_CLIENT_SECRET:'test-secret'};
const fetcher=async(url,opts)=>{
  if(url.endsWith('/oauth2/token'))return Response.json({access_token:opts.body.get('code'),expires_in:600});
  const access=opts.headers.authorization.slice(7);
  if(url.endsWith('/users/@me'))return Response.json({id:access==='staff'?'77777777777777777':'88888888888888888',username:access});
  if(url.endsWith('/member'))return access==='outsider'?Response.json({}, {status:404}):Response.json({roles:access==='staff'?staffRole:memberRole});
  throw Error('Unexpected fetch');
};
const historyDir=path.join(dir,'data','history');
let server;
try{
  fs.mkdirSync(path.join(dir,'source','history'),{recursive:true});
  fs.mkdirSync(path.join(dir,'source','assets','history'),{recursive:true});
  fs.mkdirSync(path.join(dir,'flowers'),{recursive:true});
  fs.writeFileSync(path.join(dir,'source','history','index.html'),html);
  assert.equal(historyStaffRoles(config,path.join(dir,'flowers')).size,3);
  assert.equal(historyStaffRoles({...config,historyStaffRoleIds:{}},path.join(dir,'flowers')).size,0);
  assert.equal(historyStaffRoles({...config,historyStaffRoleIds:{watcher:ids.watcher}},path.join(dir,'flowers')).size,0);
  assert.equal(historyStaffRoles({...config,historyStaffRoleIds:{watcher:ids.watcher,admin:ids.watcher,subadmin:ids.subadmin}},path.join(dir,'flowers')).size,0);
  const discordRoles=[{name:'Watcher',id:ids.watcher},{name:'Admin',id:ids.admin},{name:'Subadmin',id:ids.subadmin},{name:'Owner',id:'99999999999999999'},{name:'staff',id:'66666666666666667'}];
  assert.deepEqual(resolveModerators(discordRoles,discordRoles.map(r=>r.id)),{watcher:ids.watcher,admin:ids.admin,subadmin:ids.subadmin});
  assert.throws(()=>resolveModerators(discordRoles,[ids.watcher,ids.admin]),/not in the Flowers staffRoles/);
  assert.throws(()=>resolveModerators([...discordRoles,{name:'admin',id:'44444444444444444'}],discordRoles.map(r=>r.id)),/exactly one/);

  const initial=createHistoryStore(historyDir,archive,path.join(dir,'source','assets','history'));
  assert(initial.hidden().has(duplicate));assert(!filterArchive(html,initial.hidden()).includes(duplicate));assert(filterArchive(html,initial.hidden()).includes(keep));
  ({server}=createWebsite({base:dir,config,env,fetcher}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const host='http://127.0.0.1:'+server.address().port,origin=config.publicOrigin;
  const req=async(url,{cookie='',method='GET',body,headers={},validOrigin=true}={})=>{
    const raw=new Request(host+url,{method,body,headers});
    const payload=body?Buffer.from(await raw.arrayBuffer()):null;
    return new Promise((resolve,reject)=>{
      const request=http.request(host+url,{method,headers:{...Object.fromEntries(raw.headers),Host:'alliummc.online',...(cookie?{Cookie:cookie}:{}),...(method==='POST'?{Origin:validOrigin?origin:'https://invalid.example'}:{}),...(payload?{'Content-Length':payload.length}:{})}},response=>{
        const chunks=[];response.on('data',chunk=>chunks.push(chunk));response.on('end',()=>{const h=new Headers();for(const [key,value] of Object.entries(response.headers)){for(const v of Array.isArray(value)?value:[value])h.append(key,v);}resolve(new Response(Buffer.concat(chunks),{status:response.statusCode,headers:h}));});response.on('error',reject);
      });request.on('error',reject);request.end(payload??undefined);
    });
  };
  const get=async(url,cookie)=>{const r=await req(url,{cookie});return [r.status,await r.json()];};
  const login=async code=>{
    const r=await req('/api/history/login');assert.equal(r.status,303);
    const auth=new URL(r.headers.get('location')),state=auth.searchParams.get('state'),cookie=r.headers.getSetCookie()[0].split(';')[0];
    assert.equal(auth.searchParams.get('redirect_uri'),origin+'/api/season14-claims/callback');
    assert.equal(auth.searchParams.get('scope'),'identify guilds.members.read');
    assert(state.startsWith('history.'));assert(r.headers.getSetCookie()[0].includes('HttpOnly'));
    const bad=await req('/api/season14-claims/callback?state='+state+'&code='+code);assert.equal(bad.headers.get('location'),'/history/?notice=signin');
    const result=await req('/api/season14-claims/callback?state='+state+'&code='+code,{cookie});
    if(code==='outsider'){assert.equal(result.headers.get('location'),'/history/?notice=member');return null;}
    assert.equal(result.headers.get('location'),'/history/');
    const session=result.headers.getSetCookie().find(x=>x.startsWith('allium_history_session='));
    assert(session.includes('Secure')&&session.includes('SameSite=Lax')&&session.includes('HttpOnly'));
    // A replayed OAuth state must be rejected.
    assert.equal((await req('/api/season14-claims/callback?state='+state+'&code='+code,{cookie})).headers.get('location'),'/history/?notice=signin');
    return session.split(';')[0];
  };
  const form=(bytes=img,description='')=>{const f=new FormData();f.append('photo',new Blob([bytes],{type:'image/webp'}),'test.webp');f.append('season','s14');f.append('description',description);return f;};
  const submit=(cookie,bytes,description,validOrigin=true)=>req('/api/history/submit',{cookie,method:'POST',body:form(bytes,description),validOrigin});
  const mod=(cookie,id,action,archive=false,validOrigin=true)=>req('/api/history/moderate',{cookie,method:'POST',validOrigin,headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action,archive})});
  assert.equal((await get('/api/history'))[1].photos.length,0);
  assert.equal((await req('/api/season14-claims/login')).headers.get('location'),'/claims/?notice=closed');
  assert.equal((await submit('',img)).status,401);assert.equal(await login('outsider'),null);
  const player=await login('player'),staff=await login('staff');
  assert.equal((await get('/api/history',player))[1].staff,false);assert.equal((await get('/api/history',staff))[1].staff,true);
  assert.equal((await submit(player,img,'',false)).status,403);
  assert.equal((await submit(player,Buffer.from('bad'))).status,400);
  const submitted=await submit(player,img);assert.equal(submitted.status,201);
  const {photo}=await submitted.json(),id=photo.id;assert.equal(photo.description,'');assert.equal(photo.status,'pending');
  assert.equal((await get('/api/history'))[1].photos.length,0);
  assert.equal((await req(photo.url)).status,404);assert.equal((await req(photo.url,{cookie:staff})).status,200);
  assert.equal((await req('/api/history/moderation',{cookie:player})).status,403);
  assert.equal((await mod(player,id,'approve')).status,403);
  assert.equal((await mod(staff,id,'approve',false,false)).status,403);
  staffRole=[ids.member];assert.equal((await mod(staff,id,'approve')).status,403);
  staffRole=[ids.subadmin];assert.equal((await mod(staff,id,'approve')).status,200);
  const pub=(await get('/api/history'))[1];assert.equal(pub.photos.length,1);assert(!JSON.stringify(pub).includes('88888888888888888'));assert.equal((await req(photo.url)).status,200);
  assert.equal((await submit(player,img)).status,409);
  assert.equal((await mod(staff,id,'remove')).status,200);assert.equal((await req(photo.url)).status,404);
  staffRole=[ids.admin];assert.equal((await mod(staff,id,'restore')).status,200);
  const sub2=await submit(player,img2,'A screenshot with <markup>');assert.equal(sub2.status,201);const p2=(await sub2.json()).photo;
  assert.equal((await mod(staff,p2.id,'reject')).status,200);assert.equal((await mod(staff,p2.id,'restore')).status,200);
  assert.equal((await mod(staff,duplicate,'restore',true)).status,200);
  assert((await (await req('/history/')).text()).includes(duplicate));
  assert.equal((await mod(staff,duplicate,'remove',true)).status,200);
  assert(!(await (await req('/history/')).text()).includes(duplicate));
  const persisted=createHistoryStore(historyDir,archive,path.join(dir,'source','assets','history'));
  assert.equal(persisted.publicPhotos().length,1);assert(persisted.hidden().has(duplicate));
  assert(fs.existsSync(persisted.image(id).file));
  assert.equal((await req('/api/history/logout',{cookie:player,method:'POST'})).status,303);
  assert.equal((await get('/api/history',player))[1].user,null);
  console.log('PASS: History OAuth callback isolation, membership, Watcher/Admin/Subadmin authorization, optional description, private queue, public approval, role revocation, CSRF, duplicate rejection, reversible archive/photo moderation, persistence and session logout');
}finally{if(server)await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});}
