const api='/api/season14-claims', $=id=>document.getElementById(id);
const player=$('player-name'),canvas=$('terrain'),ctx=canvas.getContext('2d'),image=new Image();
let bounds,pan={x:0,y:0},zoom=1,hover=null,gesture=null,claims=[],areas=[],pois=[],user=null,open=false,busy=false,ready=false,preview=false,mode='pin',pin=null;
let width=1,height=1,scale=1,notice='';
const selection=new Map(),blocked=new Map(),pointers=new Map();
let pinch=null, labelBoxes=[];
const key=([x,z])=>x+','+z, limits=()=>bounds.borderMax-bounds.borderMin;
const canSelect=()=>Boolean(user)&&open;
const status=message=>{$('claim-status').textContent=message;};
function screen(x,z){return [width/2+pan.x+x*scale,height/2+pan.y+z*scale];}
function at(x,y){const [left,top]=screen(0,0);const cx=Math.floor((x-left)/scale),cz=Math.floor((y-top)/scale);return [cx,cz].every(v=>v>=bounds.min&&v<=bounds.max)?[cx,cz]:null;}
function overlay(tiles,color,fill){
  if(!tiles?.length)return;
  const keys=new Set(tiles.map(key));ctx.fillStyle=fill;ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.beginPath();
  for(const [x,z] of tiles){
    const [px,py]=screen(x,z);if(px+scale<0||px>width||py+scale<0||py>height)continue;
    ctx.fillRect(px,py,scale+.15,scale+.15);
    for(const [dx,dz,ax,ay,bx,by] of [[-1,0,0,0,0,1],[1,0,1,0,1,1],[0,-1,0,0,1,0],[0,1,0,1,1,1]]){
      if(!keys.has(key([x+dx,z+dz]))){ctx.moveTo(px+ax*scale,py+ay*scale);ctx.lineTo(px+bx*scale,py+by*scale);}
    }
  }ctx.stroke();
}
function marker(x,z,label,color,selected=false,drawDot=true,centerLabel=false){
  const [px,py]=screen(x/16,z/16);if(px<-30||px>width+30||py<-30||py>height+30)return;
  if(drawDot){ctx.beginPath();ctx.arc(px,py,selected?6:4.5,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#130e20';ctx.lineWidth=1.6;ctx.stroke();}
  if(label){
    ctx.font='600 11px system-ui';const w=ctx.measureText(label).width+10,h=17;
    const candidates=[[px+8,py-13],[px-w-8,py-13],[px-w/2,py+8],[px-w/2,py-h-8]];
    if(centerLabel)candidates.unshift([px-w/2,py-h/2]);
    for(const [x,y] of candidates){const lx=Math.max(2,Math.min(width-w-2,x)),ly=Math.max(2,Math.min(height-h-2,y));const rect={x:lx,y:ly,w,h};
      if(labelBoxes.some(r=>r.x<lx+w+3&&r.x+r.w+3>lx&&r.y<ly+h+3&&r.y+r.h+3>ly))continue;
      labelBoxes.push(rect);ctx.fillStyle='#14101fe6';ctx.fillRect(lx,ly,w,h);ctx.fillStyle='#fff';ctx.fillText(label,lx+5,ly+12);break;
    }
  }
}
function claimLabel(c){
  if(!c.tiles?.length||!c.label)return;
  const n=c.tiles.length,x=c.tiles.reduce((s,t)=>s+t[0]+.5,0)/n,z=c.tiles.reduce((s,t)=>s+t[1]+.5,0)/n;
  // Anchor to a visible claimed chunk nearest the center, including irregular claims.
  let nearest=null,distance=Infinity;
  for(const [tx,tz] of c.tiles){
    const [px,py]=screen(tx+.5,tz+.5);if(px+scale/2<0||px-scale/2>width||py+scale/2<0||py-scale/2>height)continue;
    const d=(tx+.5-x)**2+(tz+.5-z)**2;if(d<distance){nearest=[tx+.5,tz+.5];distance=d;}
  }
  if(nearest)marker(nearest[0]*16,nearest[1]*16,c.label,c.mine?'#70e4e1':'#66aaff',false,false,true);
}
function paint(){
  if(!bounds)return;labelBoxes=[];scale=Math.min(width,height)/limits()*zoom;ctx.clearRect(0,0,width,height);
  const [left,top]=screen(bounds.borderMin,bounds.borderMin),size=limits()*scale;
  ctx.imageSmoothingEnabled=false;if(ready)ctx.drawImage(image,left,top,size,size);
  if(scale>=5){ctx.lineWidth=.6;ctx.strokeStyle='#0c10216a';ctx.beginPath();
    for(let x=Math.max(bounds.min,Math.floor(-left/scale+bounds.borderMin));x<=Math.min(bounds.max+1,Math.ceil((width-left)/scale+bounds.borderMin));x++){const [px]=screen(x,0);ctx.moveTo(px,top);ctx.lineTo(px,top+size);}
    for(let z=Math.max(bounds.min,Math.floor(-top/scale+bounds.borderMin));z<=Math.min(bounds.max+1,Math.ceil((height-top)/scale+bounds.borderMin));z++){const [,py]=screen(0,z);ctx.moveTo(left,py);ctx.lineTo(left+size,py);}ctx.stroke();}
  ctx.strokeStyle='#bca2ef';ctx.lineWidth=1.5;ctx.strokeRect(left,top,size,size);
  for(const a of areas){overlay(a.tiles,a.color,a.color+'5c');}
  for(const c of claims)overlay(c.tiles,c.mine?'#70e4e1':'#66aaff',c.mine?'#70e4e15c':'#66aaff52');
  overlay([...selection.values()],'#f1d5ff','#d3a4ff85');
  if(canSelect()&&hover&&scale>=5){const [x,y]=screen(...hover);ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.strokeRect(x,y,scale,scale);}
  for(const p of pois){
    for(const t of p.members??[])marker(t[0],t[1],'',p.color);
    if(!p.members?.length)marker(p.x,p.z,'',p.color);
  }
  // Prioritize player names over other labels; zoom in to reveal crowded labels.
  for(const c of [...claims].sort((a,b)=>Number(b.mine)-Number(a.mine)))claimLabel(c);
  for(const p of pois)marker(p.x,p.z,p.short??p.label,p.color,false,false);
  if(pin)marker((pin[0]+.5)*16,(pin[1]+.5)*16,'Your pin','#f1d5ff',true);
}
function update(){
  const locked=!canSelect();
  for(const id of ['mode-pin','mode-chunks','clear-selection','player-name'])$(id).disabled=locked;
  canvas.dataset.locked=String(locked);
  canvas.setAttribute('aria-label',locked?'Terrain map. Sign in with Discord to select chunks. Plus and minus zoom; arrow keys pan.':'Terrain map. Click or tap to select. Plus and minus zoom; arrow keys pan.');
  $('claim-auth-notice').hidden=Boolean(user);
  if(user)canvas.removeAttribute('aria-describedby');else canvas.setAttribute('aria-describedby','claim-auth-notice');
  if(!user){selection.clear();pin=null;}
  $('selection-count').textContent=selection.size;
  const conflict=[...selection.keys()].find(k=>blocked.has(k));
  $('selection-info').textContent=locked?(!user?'Sign in with Discord to select chunks.':'Reservations are closed.'):conflict?'A selected chunk is no longer available. Clear or adjust your selection.':notice||(
    mode==='pin'?'Drop a pin to select a 4-chunk radius (up to 81 chunks).':'Click individual chunks to add or remove them. Zoom in for precision.');
  $('save-claim').disabled=busy||!open||!user||!selection.size||selection.size>150||Boolean(conflict)||!player.checkValidity();
  $('release-claim').hidden=!open||!claims.some(c=>c.mine);$('release-claim').disabled=busy;paint();
}
function pick(t){
  if(!canSelect())return;
  const k=key(t);notice='';
  if(mode==='pin'){
    if(blocked.has(k)){notice='This chunk is reserved by '+blocked.get(k)+'. Pick an available center.';update();return;}
    selection.clear();pin=t;let skipped=0;for(let z=t[1]-4;z<=t[1]+4;z++)for(let x=t[0]-4;x<=t[0]+4;x++){
      const p=[x,z],pk=key(p);if(x<bounds.min||x>bounds.max||z<bounds.min||z>bounds.max||blocked.has(pk)){skipped++;continue;}selection.set(pk,p);
    }notice=selection.size+' chunks selected'+(skipped?' · '+skipped+' unavailable or outside the border.':'.')+' Switch to Select chunks to adjust.';
  }else{
    if(selection.has(k)){selection.delete(k);}
    else if(blocked.has(k))notice='This chunk is reserved by '+blocked.get(k)+'.';
    else if(selection.size>=150)notice='Maximum of 150 chunks.';
    else selection.set(k,t);
  }
  update();
}
function setMode(next){if(!canSelect())return;mode=next;notice='';if(next==='chunks')pin=null;$('mode-pin').setAttribute('aria-pressed',String(mode==='pin'));$('mode-chunks').setAttribute('aria-pressed',String(mode==='chunks'));update();}
function focus(x,z){zoom=Math.max(zoom,3.5);const next=Math.min(width,height)/limits()*zoom;pan={x:-x/16*next,y:-z/16*next};paint();}
function row(list,label,detail,color,x,z){
  const li=document.createElement('li'),btn=document.createElement('button'),dot=document.createElement('i'),small=document.createElement('small');
  dot.style.background=color;btn.append(dot,document.createTextNode(label));small.textContent=detail;btn.append(small);btn.addEventListener('click',()=>focus(x,z));li.append(btn);list.append(li);
}
function syncList(){
  const list=$('reserved-areas');list.replaceChildren();blocked.clear();
  for(const c of [...areas,...claims]){
    if(!c.mine)for(const t of c.tiles)blocked.set(key(t),c.label);
    const n=c.tiles.length,x=c.tiles.reduce((s,t)=>s+t[0]+.5,0)/n*16,z=c.tiles.reduce((s,t)=>s+t[1]+.5,0)/n*16;
    row(list,c.label+(c.mine?' (you)':''),n+' chunks · X '+Math.round(x)+' / Z '+Math.round(z),c.color||(c.mine?'#70e4e1':'#66aaff'),x,z);
  }
  const list2=$('poi-list');list2.replaceChildren();for(const p of pois)row(list2,p.label,'X '+p.x+' / Z '+p.z+(p.note?' · '+p.note:''),p.color,p.x,p.z);
}
let initialized=false;
async function refresh(){
  const result=await fetch(api,{cache:'no-store'});if(!result.ok)throw Error('Reservations are unavailable.');
  const d=await result.json();claims=d.claims;areas=d.protectedAreas??areas;user=d.user;open=d.open;preview=Boolean(d.preview);
  const own=claims.find(c=>c.mine);if(!player.value)player.value=own?.label??'';
  if(!initialized&&own){for(const t of own.tiles)selection.set(key(t),t);if(own.tiles.length>150)notice='Your older reservation exceeds the new 150-chunk limit. Reduce it before saving.';}
  initialized=true;$('sign-in').hidden=!open||Boolean(user);$('sign-out').hidden=!user;syncList();update();
}
const pointer=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
function resize(){const r=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;width=r.width;height=r.height;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);paint();}
function magnify(factor,x=width/2,y=height/2,px=x,py=y){const old=zoom,max=bounds?Math.max(8,limits()*32/Math.min(width,height)):8;zoom=Math.max(1,Math.min(max,zoom*factor));const c=zoom/old;pan.x=(pan.x-(px-width/2))*c+(x-width/2);pan.y=(pan.y-(py-height/2))*c+(y-height/2);paint();}
function pinchPosition(){const [a,b]=pointers.values();return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};}
canvas.addEventListener('pointerdown',e=>{if(!bounds||e.button!==0)return;const p=pointer(e);pointers.set(e.pointerId,p);canvas.setPointerCapture(e.pointerId);if(pointers.size>=2){gesture=null;pinch=pinchPosition();return;}gesture={...p,pan:{...pan},id:e.pointerId,drag:false};});
canvas.addEventListener('pointermove',e=>{if(!bounds)return;const p=pointer(e);if(pointers.has(e.pointerId))pointers.set(e.pointerId,p);if(pinch&&pointers.size>=2){const n=pinchPosition();magnify(n.distance/pinch.distance,n.x,n.y,pinch.x,pinch.y);pinch=n;return;}hover=at(p.x,p.y);if(hover)$('map-position').textContent='X '+hover[0]*16+' / Z '+hover[1]*16+(blocked.has(key(hover))?' · '+blocked.get(key(hover)):'');if(gesture?.id===e.pointerId){const dx=p.x-gesture.x,dy=p.y-gesture.y;if(gesture.drag||Math.hypot(dx,dy)>5){gesture.drag=true;pan={x:gesture.pan.x+dx,y:gesture.pan.y+dy};}}paint();});
canvas.addEventListener('pointerup',e=>{pointers.delete(e.pointerId);if(pinch){pinch=pointers.size>=2?pinchPosition():null;gesture=null;return;}if(gesture?.id!==e.pointerId)return;const {drag}=gesture;gesture=null;if(drag||!canSelect())return;const p=pointer(e),t=at(p.x,p.y);if(t)pick(t);});
canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);pinch=pointers.size>=2?pinchPosition():null;gesture=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();const p=pointer(e);magnify(e.deltaY<0?1.25:.8,p.x,p.y);},{passive:false});
canvas.addEventListener('keydown',e=>{if(e.key==='+'||e.key==='=')magnify(1.4);else if(e.key==='-')magnify(1/1.4);else if(e.key==='ArrowUp')pan.y+=45;else if(e.key==='ArrowDown')pan.y-=45;else if(e.key==='ArrowLeft')pan.x+=45;else if(e.key==='ArrowRight')pan.x-=45;else return;e.preventDefault();paint();});
$('zoom-in').onclick=()=>magnify(1.4);$('zoom-out').onclick=()=>magnify(1/1.4);$('reset-map').onclick=()=>{zoom=1;pan={x:0,y:0};paint();};
$('mode-pin').onclick=()=>setMode('pin');$('mode-chunks').onclick=()=>setMode('chunks');
$('clear-selection').onclick=()=>{selection.clear();pin=null;notice='';update();};
player.addEventListener('input',update);
async function save(method){if(busy||!open||!user)return;busy=true;update();try{
  const r=await fetch(api+'/mine',{method,headers:{'content-type':'application/json'},body:method==='PUT'?JSON.stringify({tiles:[...selection.values()],playerName:player.value}):undefined});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Could not update the reservation.');
  if(method==='DELETE'){selection.clear();pin=null;notice='';}await refresh();status(method==='PUT'?'Reservation saved.':'Reservation released.');
}catch(e){status(e.message);if(method==='PUT')try{await refresh();}catch{}}finally{busy=false;update();}}
$('claim-form').addEventListener('submit',e=>{e.preventDefault();if(!$('save-claim').disabled)void save('PUT');});
$('release-claim').onclick=()=>{if(confirm('Release your Season 14 reservation?'))void save('DELETE');};
new ResizeObserver(resize).observe(canvas);
const messages={signin:'Discord sign-in did not finish. Try again.',role:'Use a Discord account with an approved Allium role.',closed:'Reservations are closed.'};
try{
  const [map,meta]=await Promise.all([fetch('./map.json?v=s14-claims-2'),fetch('./reservations.json?v=s14-claims-2')]);
  if(!map.ok||!meta.ok)throw Error('Terrain is unavailable.');bounds=await map.json();const d=await meta.json();areas=d.protectedAreas;pois=d.pointsOfInterest;syncList();
  image.src='./'+bounds.image+'?v=s14-claims-2';await image.decode();ready=true;resize();
  try{await refresh();status(messages[new URL(location.href).searchParams.get('notice')]||(preview?'Local preview. Explore the map; claims require Discord sign-in.':!open?'Reservations are closed.':user?'Signed in as '+user.label+'.':'Sign in with Discord before selecting chunks or saving a reservation.'));}
  catch{status('Reservations are unavailable. You can still explore the map.');update();}
}catch(e){$('sign-in').hidden=true;status(e.message);}


