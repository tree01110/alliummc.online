import fs from 'node:fs';
import path from 'node:path';
export function writeJson(file,value){
  const temporary=file+'.tmp-'+process.pid;
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  fs.writeFileSync(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});
  fs.renameSync(temporary,file);
}
export function loadJson(file){return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
