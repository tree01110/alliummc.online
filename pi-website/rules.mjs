export const BORDER_MIN=-2500, BORDER_MAX=2500;
export const MIN=Math.ceil(BORDER_MIN/16), MAX=Math.floor(BORDER_MAX/16)-1;
export const LIMIT=150;
export const tileKey=([x,z])=>x+','+z;
export function normalizeTiles(input,limit=LIMIT){
  if(!Array.isArray(input)||!input.length||input.length>limit)return null;
  const seen=new Set(),tiles=[];
  for(const t of input){
    if(!Array.isArray(t)||t.length!==2||!t.every(v=>Number.isSafeInteger(v)&&v>=MIN&&v<=MAX))return null;
    const k=tileKey(t);if(seen.has(k))return null;seen.add(k);tiles.push([...t]);
  }
  return tiles.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
}
export function rectangleTiles(input){
  if(!input||![input.x1,input.x2,input.z1,input.z2].every(v=>Number.isSafeInteger(v)&&v>=MIN&&v<=MAX))return null;
  const x1=Math.min(input.x1,input.x2),x2=Math.max(input.x1,input.x2),z1=Math.min(input.z1,input.z2),z2=Math.max(input.z1,input.z2);
  if(x2-x1>=15||z2-z1>=15)return null;
  const tiles=[];for(let z=z1;z<=z2;z++)for(let x=x1;x<=x2;x++)tiles.push([x,z]);return tiles;
}
export function radiusTiles(x,z,radius=4){
  const tiles=[];for(let j=z-radius;j<=z+radius;j++)for(let i=x-radius;i<=x+radius;i++)if(i>=MIN&&i<=MAX&&j>=MIN&&j<=MAX)tiles.push([i,j]);return tiles;
}
export function playerName(value){
  if(typeof value!=='string')return null;
  const name=value.trim();return /^[a-zA-Z0-9_]{3,16}$/.test(name)?name:null;
}
export function protectedConfigured(areas){
  return Array.isArray(areas)&&['spawn','community'].every(id=>areas.some(a=>a.id===id&&normalizeTiles(a.tiles,100000)));
}
