import fs from 'node:fs';
const cleanName=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,100):'';
const integer=v=>Number.isSafeInteger(v)&&v>=0;
export function publicLevels(input){
  if(input?.schema!==1||!Array.isArray(input.players)||!['live','shadow'].includes(input.mode))throw Error('Invalid snapshot');
  const players=input.players.filter(p=>integer(p.rank)&&p.rank>0&&integer(p.xp)&&integer(p.level)&&integer(p.remaining)&&integer(p.needed)&&p.needed>0).map(p=>({
    rank:p.rank, name:cleanName(p.displayName)||cleanName(p.minecraftName)||'Unknown player',
    ...(typeof p.minecraftName==='string'&&/^[a-zA-Z0-9_]{3,16}$/.test(p.minecraftName)?{minecraftName:p.minecraftName}:{}),
    xp:p.xp,level:p.level,remaining:p.remaining,needed:p.needed
  }));
  return {updatedAt:typeof input.updatedAt==='string'&&Number.isFinite(Date.parse(input.updatedAt))?new Date(input.updatedAt).toISOString():null,mode:input.mode,players};
}
export function createLevels(file,{clock=Date.now}={}){
  let expires=0,cached=null,signature=null;
  return function levels(url){
    if(clock()>=expires){
      expires=clock()+15000;
      try {
        const stat=fs.statSync(file);
        if(stat.size>8*1024*1024)throw Error('Oversized snapshot');
        const key=stat.mtimeMs+':'+stat.size;
        if(key!==signature){cached=publicLevels(JSON.parse(fs.readFileSync(file,'utf8')));signature=key;}
      }catch{cached=null;signature=null;}
    }
    if(!cached)return null;
    const query=(url.searchParams.get('q')??'').trim().toLowerCase().slice(0,100);
    const matching=query?cached.players.filter(p=>p.name.toLowerCase().includes(query)||p.minecraftName?.toLowerCase().includes(query)):cached.players;
    const size=25, pages=Math.max(1,Math.ceil(matching.length/size));
    const raw=Number(url.searchParams.get('page')??1);
    const page=Math.max(1,Math.min(pages,Number.isSafeInteger(raw)?raw:1));
    return {updatedAt:cached.updatedAt,mode:cached.mode,total:cached.players.length,matching:matching.length,page,pages,players:matching.slice((page-1)*size,page*size)};
  };
}
