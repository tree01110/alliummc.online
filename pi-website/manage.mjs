import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadJson,writeJson} from './storage.mjs';
import {createClaimStore,claimRolePolicy} from './claims-api.mjs';
import {protectedConfigured,tileKey} from './rules.mjs';
const base=path.dirname(fileURLToPath(import.meta.url)),file=path.join(base,'config.json'),cfg=loadJson(file);
const [action,...args]=process.argv.slice(2);
try{
  const areas=loadJson(path.join(base,'public','claims','reservations.json')).protectedAreas;
  if(action==='open'){
    if(!protectedConfigured(areas))throw Error('Verified spawn and community areas are required.');
    const blocked=new Set(areas.flatMap(a=>a.tiles.map(tileKey)));
    if(createClaimStore(path.join(base,'data','claims.json')).all().some(c=>c.tiles.some(t=>blocked.has(tileKey(t)))))throw Error('An existing reservation overlaps a protected area. Resolve the overlap before opening.');
    if(!/^\d{17,20}$/.test(process.env.DISCORD_CLIENT_ID??'')||!process.env.DISCORD_CLIENT_SECRET)throw Error('Configure the Discord OAuth application first.');
    if(!claimRolePolicy(cfg,path.resolve(base,cfg.flowersDirectory)).approved.size)throw Error('No approved Discord roles configured.');
    if(new URL(cfg.publicOrigin).protocol!=='https:')throw Error('Public HTTPS is required.');
    cfg.claimsOpen=true;writeJson(file,cfg);console.log('Reservations enabled in config. Restart website after verifying the public HTTPS route.');
  }else if(action==='close'){
    cfg.claimsOpen=false;writeJson(file,cfg);console.log('Reservations closed in config. Restart website.');
  }else if(action==='status'){
    console.log(JSON.stringify({host:cfg.host,port:cfg.port,publicOrigin:cfg.publicOrigin,claimsOpen:cfg.claimsOpen,protectedAreas:areas.map(a=>({name:a.label,chunks:a.tiles.length})),eligibleRoleCount:claimRolePolicy(cfg,path.resolve(base,cfg.flowersDirectory)).approved.size,reservations:createClaimStore(path.join(base,'data','claims.json')).all().length},null,2));
  }else throw Error('Commands: status, open, close');
}catch(error){console.error(error.message);process.exitCode=1;}


