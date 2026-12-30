import fs from 'node:fs';
import path from 'node:path';
import {inflateSync,gunzipSync,deflateSync} from 'node:zlib';
const [regionDir,outputDir,minArg='-40',maxArg='39']=process.argv.slice(2);
const MIN=Number(minArg),MAX=Number(maxArg);
if (!regionDir || !outputDir || !Number.isInteger(MIN) || !Number.isInteger(MAX) || MAX<MIN) {
  throw Error('Usage: node render.mjs WORLD_REGION_DIRECTORY OUTPUT_DIRECTORY [MIN_CHUNK MAX_CHUNK]');
}

function readNbt(buffer) {
  let at=0;
  const read=(method,size)=>{const n=buffer[method](at);at+=size;return n;};
  const byte=()=>read('readInt8',1);
  const short=()=>read('readInt16BE',2);
  const int=()=>read('readInt32BE',4);
  const string=()=>{const size=read('readUInt16BE',2);const value=buffer.toString('utf8',at,at+size);at+=size;return value;};
  function tag(type) {
    switch(type) {
      case 1:return byte();
      case 2:return short();
      case 3:return int();
      case 4:return read('readBigInt64BE',8);
      case 5:return read('readFloatBE',4);
      case 6:return read('readDoubleBE',8);
      case 7:{const len=int();const bytes=buffer.subarray(at,at+len);at+=len;return bytes;}
      case 8:return string();
      case 9:{const kind=byte(),size=int();return Array.from({length:size},()=>tag(kind));}
      case 10:{
        const values=Object.create(null);
        for(let kind=byte();kind;kind=byte()) values[string()]=tag(kind);
        return values;
      }
      case 11:{const len=int();return Array.from({length:len},int);}
      case 12:{const len=int();return Array.from({length:len},()=>read('readBigUInt64BE',8));}
      default:throw Error('Unsupported NBT tag '+type);
    }
  }
  if(byte()!==10) throw Error('Expected an NBT compound');
  string();
  return tag(10);
}

function packed(data,bits,index) {
  const perLong=Math.floor(64/bits);
  const word=data[Math.floor(index/perLong)];
  return Number((word>>BigInt((index%perLong)*bits))&((1n<<BigInt(bits))-1n));
}
const files=new Map();
function readChunk(x,z) {
  const name='r.'+Math.floor(x/32)+'.'+Math.floor(z/32)+'.mca';
  if(!files.has(name)) files.set(name,fs.readFileSync(path.join(regionDir,name)));
  const source=files.get(name);
  const localX=x&31,localZ=z&31;
  const sector=source.readUIntBE((localX+localZ*32)*4,3);
  if(!sector) return null;
  const start=sector*4096;
  const size=source.readUInt32BE(start);
  const type=source[start+4];
  const payload=source.subarray(start+5,start+4+size);
  const chunk=readNbt(type===2?inflateSync(payload):type===1?gunzipSync(payload):
    type===3?payload:(()=>{throw Error('Unsupported chunk compression '+type);})());
  return ['minecraft:full','full'].includes(chunk.status ?? chunk.Status)?chunk:null;
}

function color(block,biome) {
  if(block==='water'||block==='bubble_column'||block==='seagrass'||block==='tall_seagrass'||block==='kelp'||block==='kelp_plant') {
    return /warm_ocean/.test(biome)?[58,132,152]:/cold|frozen/.test(biome)?[45,83,132]:[48,104,153];
  }
  if(/snow/.test(block)) return [219,231,231];
  if(/ice/.test(block)) return [151,199,226];
  if(block==='lava') return [218,95,49];
  if(/sand/.test(block)) return block.startsWith('red_')?[188,106,68]:[207,185,128];
  if(/terracotta/.test(block)) return /orange|red/.test(block)?[171,99,66]:[171,122,87];
  if(/gravel|stone|andesite|diorite|calcite|tuff|ore$/.test(block)) return [134,137,136];
  if(/leaves|wart_block/.test(block)) {
    if(/cherry/.test(block))return [216,142,173];
    if(/spruce/.test(block))return [51,93,73];
    if(/birch/.test(block))return [106,136,67];
    if(/dark_oak/.test(block))return [62,102,57];
    return [79,127,64];
  }
  if(/log|wood|dirt|mud|path|podzol/.test(block)) return [128,98,72];
  if(/grass|moss|flower|fern|petal|bush|vine|bamboo|roots/.test(block)) {
    return /savanna/.test(biome)?[151,158,88]:/swamp/.test(biome)?[106,128,67]:
      /taiga/.test(biome)?[101,145,108]:[120,161,83];
  }
  if(/cactus/.test(block)) return [109,141,72];
  return [135,145,106];
}

const scale=4;
const size=(MAX-MIN+1)*scale;
const samples=Array(size*size);
let missing=0;
for(let z=MIN;z<=MAX;z++) for(let x=MIN;x<=MAX;x++) {
  const chunk=readChunk(x,z);
  const heights=chunk?.Heightmaps?.WORLD_SURFACE;
  if(!heights) {missing++;continue;}
  const sections=new Map(chunk.sections.map(section=>[section.Y,section]));
  for(let dz=0;dz<scale;dz++) for(let dx=0;dx<scale;dx++) {
    const bx=dx*4+2,bz=dz*4+2;
    const y=packed(heights,9,bz*16+bx)-65;
    const section=sections.get(Math.floor(y/16));
    const blocks=section?.block_states;
    let block='air';
    if(blocks?.palette?.length) {
      const pi=blocks.data?packed(blocks.data,Math.max(4,Math.ceil(Math.log2(blocks.palette.length))),
        ((y&15)*16+bz)*16+bx):0;
      const entry=blocks.palette[pi];
      block=(typeof entry==='string'?entry:(entry.id ?? entry.Name ?? entry.name ?? entry[''])).replace('minecraft:','');
    }
    const biomes=section?.biomes;
    const biome=biomes?.palette?.[biomes.data?packed(biomes.data,Math.max(1,Math.ceil(Math.log2(biomes.palette.length))),
      ((y&15)>>2)*16+(bz>>2)*4+(bx>>2)):0]??'';
    samples[((z-MIN)*scale+dz)*size+(x-MIN)*scale+dx]={y,rgb:color(block,biome)};
  }
}
if(missing) throw Error(missing+' chunks are missing or incomplete. Finish generation before exporting.');

function pngChunk(type,payload) {
  const data=Buffer.concat([Buffer.from(type),payload]);
  let crc=-1;
  for(const byte of data) {
    crc^=byte;
    for(let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  const len=Buffer.alloc(4),sum=Buffer.alloc(4);
  len.writeUInt32BE(payload.length);
  sum.writeUInt32BE((crc^-1)>>>0);
  return Buffer.concat([len,data,sum]);
}
const header=Buffer.alloc(13);
header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
const pixels=Buffer.alloc(size*(size*3+1));
for(let z=0;z<size;z++) for(let x=0;x<size;x++) {
  const i=z*size+x,{y,rgb}=samples[i];
  const diff=y-samples[z>0?i-size:i].y;
  const light=Math.min(21,Math.max(-21,diff*2.8));
  const offset=z*(size*3+1)+1+x*3;
  for(let c=0;c<3;c++) pixels[offset+c]=Math.max(0,Math.min(255,Math.round(rgb[c]+light)));
}
fs.mkdirSync(outputDir,{recursive:true});
fs.writeFileSync(path.join(outputDir,'terrain-detail.png'),Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),
  pngChunk('IDAT',deflateSync(pixels,{level:9})),pngChunk('IEND',Buffer.alloc(0))
]));
console.log('Rendered '+samples.length+' terrain samples from '+(MAX-MIN+1)**2+' completed chunks.');
