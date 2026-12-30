import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{Season14Claims} from './worker.mjs';
import {rectangle,overlaps,playerName,MIN,MAX} from './rules.mjs';

test('reverse corners normalize and inclusive 15 × 15 is the maximum',()=>{
  assert.deepEqual(rectangle({x1:14,z1:14,x2:0,z2:0}),{x1:0,z1:0,x2:14,z2:14});
  assert.equal(rectangle({x1:0,z1:0,x2:15,z2:14}),null);
  assert.equal(rectangle({x1:MIN-1,z1:0,x2:MAX,z2:0}),null);
  assert.equal(rectangle({x1:'0',z1:0,x2:0,z2:0}),null);
  assert.equal(overlaps({x1:0,z1:0,x2:2,z2:2},{x1:2,z1:2,x2:3,z2:3}),true);
});

test('only complete chunks within the block border are claimable',()=>{
  assert.equal(MIN,-156);
  assert.equal(MAX,155);
  assert.ok(rectangle({x1:MIN,z1:MAX,x2:MIN,z2:MAX}));
  assert.equal(rectangle({x1:MAX+1,z1:MAX,x2:MAX+1,z2:MAX}),null);
  assert.equal(playerName(' Allium_123 '),'Allium_123');
  assert.equal(playerName('Allium player'),null);
});

function fixture(){
  const db=new DatabaseSync(':memory:');
  const target=new Season14Claims({storage:{sql:{exec:(sql,...params)=>{
    const stmt=db.prepare(sql);
    if(sql.startsWith('SELECT')) return {toArray:()=>stmt.all(...params)};
    stmt.run(...params);
  }}}});
  const request=(method,id,claim)=>target.fetch(new Request('https://local/mine',{
    method,body:JSON.stringify({user:{id,label:'Discord name'},name:'Minecraft_'+id,claim})}));
  const list=()=>target.fetch(new Request('https://local/list')).then(response=>response.json());
  return {target,request,list};
}

test('concurrent overlapping reservations cannot both win; failed move preserves original',async()=>{
  const {request,list}=fixture();
  const first={x1:0,z1:0,x2:3,z2:3},second={x1:4,z1:0,x2:6,z2:3};
  const attempt=await Promise.all([request('PUT','a',first),request('PUT','b',first)]);
  assert.deepEqual(attempt.map(r=>r.status).sort(),[200,409]);
  const winner=(await list())[0].owner;
  const other=winner==='a'?'b':'a';
  assert.equal((await request('PUT',other,second)).status,200);
  assert.equal((await request('PUT',winner,second)).status,409);
  assert.equal((await list()).find(claim=>claim.owner===winner).x1,0);
  await request('DELETE',other);
  assert.equal((await request('PUT',winner,second)).status,200);
  assert.equal((await list()).length,1);
});

test('public reads omit user IDs; closure refuses edits',async()=>{
  const {target,request}=fixture();
  await request('PUT','private-id',{x1:0,z1:0,x2:3,z2:3});
  const env={SITE_ORIGIN:'https://alliummc.online',CLAIMS_OPEN:'false',SESSION_SECRET:'q'.repeat(32),
    DISCORD_CLIENT_ID:'id',DISCORD_CLIENT_SECRET:'secret',DISCORD_GUILD_ID:'guild',CLAIMER_ROLE_IDS:'role',
    CLAIMS:{idFromName:()=>null,get:()=>({fetch:url=>target.fetch(new Request(url))})}};
  const base=env.SITE_ORIGIN+'/api/season14-claims';
  const response=await worker.fetch(new Request(base),env);
  const publicData=await response.json();
  assert.equal(publicData.open,false);
  assert.equal(publicData.claims[0].owner,undefined);
  assert.equal((await worker.fetch(new Request(base+'/mine',{method:'DELETE',
    headers:{origin:env.SITE_ORIGIN}}),env)).status,403);
});
