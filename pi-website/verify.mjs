import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createClaimStore,clientIP,loadIPSecret} from './claims-api.mjs';
import {injectNavigation} from './navigation.mjs';
import {tileKey} from './rules.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'allium-claims-test-'));
const file=path.join(dir,'claims.json'),keyFile=path.join(dir,'claim-ip.key');
const id1='11111111111111111',id2='22222222222222222',id3='33333333333333333';
const k1='a'.repeat(64),k2='b'.repeat(64);
const data=JSON.parse(fs.readFileSync(new URL('./public/claims/reservations.json',import.meta.url)));
const areas=data.protectedAreas,witch=areas.find(a=>a.id==='witch-perimeter');
assert.equal(witch.tiles.length,400);assert.equal(new Set(witch.tiles.map(tileKey)).size,400);
for(const [x,z] of data.pointsOfInterest.find(p=>p.id==='witch').members)assert(witch.tiles.some(t=>t[0]===Math.floor(x/16)&&t[1]===Math.floor(z/16)));
assert.equal(areas.filter(a=>a.id!=='witch-perimeter').flatMap(a=>a.tiles).filter(t=>witch.tiles.some(w=>tileKey(w)===tileKey(t))).length,0);
const store=createClaimStore(file);const available=[];const blocked=new Set(areas.flatMap(a=>a.tiles.map(tileKey)));
for(let z=-156;z<156&&available.length<3;z++)for(let x=-156;x<156&&available.length<3;x++)if(!blocked.has(tileKey([x,z])))available.push([x,z]);
assert.equal(store.save(id1,[available[0]],'PlayerOne',areas,k1).status,200);
assert.equal(store.save(id2,[available[1]],'PlayerTwo',areas,k1).status,409);
assert.equal(store.save(id2,[available[0]],'PlayerTwo',areas,k2).status,409);
assert.equal(store.save(id2,[witch.tiles[0]],'PlayerTwo',areas,k2).status,409);
assert.equal(store.save(id2,[available[1]],'PlayerTwo',areas,k2).status,200);
assert.equal(store.save(id1,[available[2]],'PlayerOne',areas,k1).status,200);
assert.equal(createClaimStore(file).save(id3,[available[0]],'PlayerThree',areas,k1).status,409);
assert(!JSON.stringify(store.publicList(id1)).includes(k1));assert(!JSON.stringify(store.publicList(id1)).includes(id1));
assert.equal(store.remove(id1).status,200);assert.equal(store.save(id3,[available[0]],'PlayerThree',areas,k1).status,200);
assert.deepEqual(loadIPSecret(keyFile),loadIPSecret(keyFile));
const req=(addr,ip)=>({socket:{remoteAddress:addr},headers:{'cf-connecting-ip':ip}});
assert.equal(clientIP(req('127.0.0.1','192.0.2.1')),'192.0.2.1');
assert.equal(clientIP(req('::1','::ffff:192.0.2.1')),'192.0.2.1');
assert.equal(clientIP(req('127.0.0.1','2001:0db8::1')),'2001:db8::1');
assert.equal(clientIP(req('192.0.2.1','192.0.2.2')),null);
assert.equal(clientIP(req('127.0.0.1','invalid')),null);
for(const page of ['claims','levels']){const html=fs.readFileSync(new URL('./public/'+page+'/index.html',import.meta.url),'utf8');const nav=injectNavigation(html,'/'+page+'/');assert.equal((nav.match(/class="site-nav allium-unified-nav"/g)||[]).length,1);assert(nav.includes('DONATE'));assert(!(nav.match(/<nav\b[\s\S]*?<\/nav>/i)?.[0] || '').includes('href="/claims/"'));if(page==='levels')assert(nav.includes('href="/'+page+'/" aria-current="page"'));else assert(!nav.includes('href="/claims/" aria-current="page"'));assert.equal(injectNavigation(nav,'/'+page+'/'),nav);}
console.log('PASS: claim persistence, IP privacy, overlap rules, witch reservation, unified nav');

// The theme is presentation-only and must not leak into archived or preview routes.
for (const page of ['/', '/plugins/', '/map/', '/players/', '/levels/', '/shops/', '/claims/', '/history/']) {
  const html = '<html><head></head><body class="example"><main>unchanged</main></body></html>';
  const themed = injectNavigation(html, page);
  assert.match(themed, /<body class="example minecraft-theme">/);
  assert.equal((themed.match(/id="allium-minecraft-theme"/g) || []).length, 1);
  assert(themed.includes('<main>unchanged</main>'));
  assert.equal(injectNavigation(themed, page), themed);
}
for (const page of ['/archive/', '/assets/minecraft-preview/', '/404.html']) {
  const html = injectNavigation('<html><head></head><body><main>unchanged</main></body></html>', page);
  assert(!html.includes('id="allium-minecraft-theme"'));
  assert(!html.includes('class="minecraft-theme"'));
}
console.log('PASS: Minecraft theme scope, body-class preservation, idempotent navigation');
