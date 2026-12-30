import http from 'node:http';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=new URL('../../',import.meta.url);
const paths=new Set(['/claims/index.html','/claims/claims.css','/claims/claims.mjs','/claims/map.json',
  '/claims/terrain.png','/claims/terrain-full.png','/assets/allium-flower.png','/style.css']);
const mime={html:'text/html',css:'text/css',mjs:'text/javascript',json:'application/json',png:'image/png'};
const server=http.createServer((request,response)=>{
  const path=new URL(request.url,'http://127.0.0.1').pathname;
  if(path==='/api/season14-claims') {
    response.writeHead(200,{'content-type':'application/json'});
    response.end(JSON.stringify({claims:[],user:null,open:false,preview:true}));
    return;
  }
  const file=path==='/'||path==='/claims/'?'/claims/index.html':path;
  if(!paths.has(file)) {response.writeHead(404);response.end();return;}
  response.writeHead(200,{'content-type':mime[file.split('.').at(-1)]});
  fs.createReadStream(fileURLToPath(new URL('.'+file,root))).pipe(response);
});
server.listen(4178,'127.0.0.1',()=>console.log('Local claims preview: http://127.0.0.1:4178/claims/'));
