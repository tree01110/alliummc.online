#!/usr/bin/env node
// Run on the Pi, where the existing Flowers configuration and token reside.
// Default is read-only. --apply changes only the website config, after backup.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as util from 'node:util';

const names=['watcher','admin','subadmin'];
const snowflake=v=>typeof v==='string'&&/^\d{17,20}$/.test(v);
const load=file=>JSON.parse(fs.readFileSync(file,'utf8'));
export function resolveModerators(roles,staffRoles){
  if(!Array.isArray(roles)||!Array.isArray(staffRoles))throw Error('Discord roles or Flowers staffRoles are missing.');
  const existing=new Set(staffRoles.filter(snowflake)),result={};
  for(const name of names){
    const candidates=roles.filter(r=>typeof r?.name==='string'&&r.name.toLowerCase()===name&&snowflake(r.id));
    if(candidates.length!==1)throw Error('Expected exactly one existing Discord '+name+' role; found '+candidates.length+'.');
    if(!existing.has(candidates[0].id))throw Error('Existing '+name+' role is not in the Flowers staffRoles list; refusing to grant access.');
    result[name]=candidates[0].id;
  }
  if(new Set(Object.values(result)).size!==names.length)throw Error('Role IDs must be distinct.');
  return result;
}
function envFile(file){
  if(!fs.existsSync(file))return {};
  const raw=fs.readFileSync(file,'utf8');
  if(typeof util.parseEnv==='function')return util.parseEnv(raw);
  // Compatibility for Node versions predating util.parseEnv; only the three
  // relevant single-line credential keys are read. Discord tokens are ASCII.
  const result={};
  for(const line of raw.split(/\r?\n/)){
    const match=line.match(/^\s*(?:export\s+)?(DISCORD_TOKEN|DISCORD_CLIENT_ID|DISCORD_CLIENT_SECRET)\s*=\s*(.*?)\s*$/);
    if(!match)continue;
    const value=match[2];
    result[match[1]]=value.startsWith('"')?value.match(/^"([^"]*)"/)?.[1]:value.startsWith("'")?value.match(/^'([^']*)'/)?.[1]:value.split('#')[0].trim();
  }
  return result;
}
function serviceEnvironment(){
  try{
    const pid=Number(execFileSync('systemctl',['--user','show','allium-website.service','-p','MainPID','--value'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim());
    if(!Number.isInteger(pid)||pid<=0)return null;
    return Object.fromEntries(fs.readFileSync('/proc/'+pid+'/environ','utf8').split('\0').filter(s=>s.includes('=')).map(s=>[s.slice(0,s.indexOf('=')),s.slice(s.indexOf('=')+1)]));
  }catch{return null;}
}
function checkOAuth(source){return source===null?null:{clientId:snowflake(source.DISCORD_CLIENT_ID),clientSecret:Boolean(source.DISCORD_CLIENT_SECRET)};}
function backupAndWrite(file,original,config){
  if(!fs.lstatSync(file).isFile())throw Error('Website config is not a regular file; refusing to replace it.');
  if(fs.readFileSync(file,'utf8')!==original)throw Error('Website configuration changed during setup; retry.');
  const suffix=new Date().toISOString().replace(/[^0-9]/g,'')+'-'+process.pid;
  const backupDir=path.join(path.dirname(file),'backups');
  fs.mkdirSync(backupDir,{recursive:true,mode:0o700});
  const backup=path.join(backupDir,'history-config-'+suffix+'.json');
  fs.writeFileSync(backup,original,{mode:0o600,flag:'wx'});
  const temp=file+'.history-'+suffix+'.tmp';
  try{
    fs.writeFileSync(temp,JSON.stringify(config,null,2)+'\n',{mode:0o600,flag:'wx'});
    if(fs.readFileSync(file,'utf8')!==original)throw Error('Website configuration changed during setup; retry.');
    fs.renameSync(temp,file);
  }finally{try{fs.unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
  return backup;
}
async function main(){
  const args=process.argv.slice(2),apply=args.includes('--apply'),paths=args.filter(a=>a!=='--apply');
  if(paths.length>1||paths.some(a=>a.startsWith('-')))throw Error('Usage: configure-history.mjs [website-directory] [--apply]');
  const base=path.resolve(paths[0]??path.join(os.homedir(),'allium-web')),file=path.join(base,'config.json');
  const original=fs.readFileSync(file,'utf8'),cfg=JSON.parse(original);
  if(typeof cfg.flowersDirectory!=='string'||!cfg.flowersDirectory)throw Error('Website flowersDirectory is missing.');
  const flowers=path.resolve(base,cfg.flowersDirectory),bot=load(path.join(flowers,'config.json'));
  if(!snowflake(bot.guild))throw Error('Flowers config does not identify a Discord guild.');
  if(cfg.guildId&&cfg.guildId!==bot.guild)throw Error('Website and Flowers guild IDs differ; refusing to change the configured guild.');
  if(new URL(cfg.publicOrigin).protocol!=='https:')throw Error('Website publicOrigin must be HTTPS for Discord authentication.');
  const botEnv=envFile(path.join(flowers,'.env')),token=botEnv.DISCORD_TOKEN;
  if(!token)throw Error('Flowers .env has no DISCORD_TOKEN. No files changed.');
  let response;
  try{response=await fetch('https://discord.com/api/v10/guilds/'+bot.guild+'/roles',{headers:{authorization:'Bot '+token},signal:AbortSignal.timeout(10000),redirect:'error'});}
  catch{throw Error('Unable to reach Discord role API from the Pi. No files changed.');}
  if(!response.ok)throw Error('Discord role lookup returned HTTP '+response.status+'. No files changed.');
  const roles=resolveModerators(await response.json(),bot.staffRoles);
  const oauth={serviceLaunchEnvironment:checkOAuth(serviceEnvironment()),websiteEnvFile:checkOAuth(envFile(path.join(base,'.env')))};
  console.log(JSON.stringify({guildId:bot.guild,historyStaffRoleIds:roles,oauth,redirectUri:new URL('/api/season14-claims/callback',cfg.publicOrigin).href},null,2));
  const next={...cfg,guildId:bot.guild,historyStaffRoleIds:roles};
  const same=cfg.guildId===bot.guild&&Object.keys(cfg.historyStaffRoleIds??{}).length===3&&names.every(n=>cfg.historyStaffRoleIds?.[n]===roles[n]);
  if(!apply)console.log('Read-only check. Add --apply to save the exact three role IDs.');
  else if(same)console.log('Website role configuration already matches. No files changed.');
  else console.log('Configured existing roles. Backup: '+backupAndWrite(file,original,next));
  if(apply)console.log('Restart allium-website.service to load the configuration. OAuth credentials, Flowers and Discord roles were not modified.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
