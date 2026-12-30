const api='/api/season14-claims';
const $=id=>document.getElementById(id);
const fields=['x1','z1','x2','z2'].map($);
const canvas=$('terrain');
const ctx=canvas.getContext('2d');
const image=new Image();
let bounds,pan={x:0,y:0},zoom=1,anchor=null,hover=null,gesture=null,claims=[],user=null,open=false,busy=false,ready=false;
let width=1,height=1,scale=1,preview=false;
const limits=()=>bounds.max-bounds.min+1;
const selected=()=>{
  if(fields.some(field=>field.value==='')) return null;
  const [x1,z1,x2,z2]=fields.map(field=>Number(field.value));
  if(!bounds || ![x1,z1,x2,z2].every(value=>Number.isInteger(value) && value>=bounds.min && value<=bounds.max)) return null;
  return {x1:Math.min(x1,x2),z1:Math.min(z1,z2),x2:Math.max(x1,x2),z2:Math.max(z1,z2)};
};
const conflict=(a,b)=>a.x1<=b.x2&&b.x1<=a.x2&&a.z1<=b.z2&&b.z1<=a.z2;
const span=c=>[c.x2-c.x1+1,c.z2-c.z1+1];
const status=message=>{$('claim-status').textContent=message;};
function screen(x,z) {
  return [width/2+pan.x+(x-bounds.min-limits()/2)*scale,height/2+pan.y+(z-bounds.min-limits()/2)*scale];
}
function at(x,y) {
  const [left,top]=screen(bounds.min,bounds.min);
  const chunk={x:Math.floor((x-left)/scale)+bounds.min,z:Math.floor((y-top)/scale)+bounds.min};
  return [chunk.x,chunk.z].every(value=>value>=bounds.min && value<=bounds.max)?chunk:null;
}
function overlay(c,color,fill) {
  const [left,top]=screen(c.x1,c.z1);
  const [w,h]=span(c).map(d=>d*scale);
  ctx.fillStyle=fill;
  ctx.fillRect(left,top,w,h);
  ctx.strokeStyle=color;
  ctx.lineWidth=1.5;
  ctx.strokeRect(left+.75,top+.75,Math.max(0,w-1.5),Math.max(0,h-1.5));
  if(c.label && w>45 && h>19) {
    ctx.save();
    ctx.beginPath();ctx.rect(left+2,top+2,w-4,h-4);ctx.clip();
    ctx.fillStyle='#171120d9';ctx.fillRect(left+2,top+2,w-4,16);
    ctx.fillStyle='#fff';ctx.font='11px system-ui';ctx.fillText(c.label,left+5,top+14);
    ctx.restore();
  }
}
function paint() {
  if(!bounds) return;
  scale=Math.min(width,height)/limits()*zoom;
  ctx.clearRect(0,0,width,height);
  const [left,top]=screen(bounds.min,bounds.min);
  const size=scale*limits();
  ctx.imageSmoothingEnabled=false;
  if(ready) ctx.drawImage(image,left,top,size,size);
  ctx.lineWidth=.6;
  ctx.strokeStyle='#0c10216a';
  if(scale>=5) {
    ctx.beginPath();
    for(let i=0;i<=limits();i++) {
      ctx.moveTo(left+i*scale,top);ctx.lineTo(left+i*scale,top+size);
      ctx.moveTo(left,top+i*scale);ctx.lineTo(left+size,top+i*scale);
    }
    ctx.stroke();
  }
  for(const claim of claims) overlay(claim,claim.mine?'#70e4e1':'#f6a986',claim.mine?'#54e5db36':'#fc976844');
  const picked=selected();
  if(picked) overlay(picked,'#d9b9ff','#bb7eff44');
  else if(anchor && hover) overlay({x1:Math.min(anchor.x,hover.x),z1:Math.min(anchor.z,hover.z),
    x2:Math.max(anchor.x,hover.x),z2:Math.max(anchor.z,hover.z)},'#d9b9ff','#bb7eff44');
  else if(anchor) overlay({x1:anchor.x,z1:anchor.z,x2:anchor.x,z2:anchor.z},'#d9b9ff','#bb7eff44');
}
function update() {
  const selection=selected();
  let error='';
  if(selection) {
    const [w,h]=span(selection);
    if(w>15||h>15) error='Maximum is 15 × 15 chunks.';
    else if(claims.some(claim=>!claim.mine && conflict(selection,claim))) error='Overlaps a reservation.';
    $('selection-info').textContent=w+' × '+h+' chunks · '+(w*h)+' total'+(error?' · '+error:'');
  } else $('selection-info').textContent=anchor?'Click the opposite corner.':'Click the first corner on the map.';
  $('save-claim').disabled=busy||!open||!user||!selection||Boolean(error);
  $('release-claim').hidden=!open||!claims.some(claim=>claim.mine);
  $('release-claim').disabled=busy;
  paint();
}
function syncList() {
  const list=$('reserved-areas');
  list.replaceChildren();
  if(!claims.length) {
    const empty=document.createElement('li');empty.textContent='No reservations yet.';list.append(empty);
  }
  for(const claim of claims) {
    const li=document.createElement('li'),button=document.createElement('button'), detail=document.createElement('small');
    button.textContent=claim.label+(claim.mine?' (you)':'');
    detail.textContent='X '+claim.x1+' to '+claim.x2+' · Z '+claim.z1+' to '+claim.z2;
    button.append(detail);
    button.addEventListener('click',()=>{
      zoom=Math.max(zoom,2);
      const next=Math.min(width,height)/limits()*zoom;
      pan={x:-((claim.x1+claim.x2+1)/2-bounds.min-limits()/2)*next,
        y:-((claim.z1+claim.z2+1)/2-bounds.min-limits()/2)*next};
      paint();
    });
    li.append(button);list.append(li);
  }
}
async function refresh() {
  const result=await fetch(api,{cache:'no-store'});
  if(!result.ok) throw new Error('Reservations are unavailable.');
  const data=await result.json();
  claims=data.claims;user=data.user;open=data.open;preview=Boolean(data.preview);
  $('sign-in').hidden=!open||Boolean(user);
  $('sign-out').hidden=!user;
  syncList();update();
}
const pointer=event=>{const box=canvas.getBoundingClientRect();return {x:event.clientX-box.left,y:event.clientY-box.top};};
function resize() {
  const box=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
  width=box.width;height=box.height;canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);paint();
}
function magnify(factor,x=width/2,y=height/2) {
  const before=zoom;
  zoom=Math.max(1,Math.min(8,zoom*factor));
  const change=zoom/before;
  pan.x=(pan.x-(x-width/2))*change+(x-width/2);
  pan.y=(pan.y-(y-height/2))*change+(y-height/2);
  paint();
}
canvas.addEventListener('pointerdown',event=>{
  if(!bounds || event.button!==0) return;
  gesture={...pointer(event),pan:{...pan},id:event.pointerId,drag:false};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove',event=>{
  if(!bounds) return;
  const pos=pointer(event);hover=at(pos.x,pos.y);
  if(hover) $('map-position').textContent='X '+hover.x+' · Z '+hover.z;
  if(gesture?.id===event.pointerId) {
    const dx=pos.x-gesture.x,dy=pos.y-gesture.y;
    if(gesture.drag||Math.hypot(dx,dy)>5) {
      gesture.drag=true;pan={x:gesture.pan.x+dx,y:gesture.pan.y+dy};
    }
  }
  paint();
});
canvas.addEventListener('pointerup',event=>{
  if(gesture?.id!==event.pointerId) return;
  const {drag}=gesture;gesture=null;
  if(drag) return;
  const pos=pointer(event);const chunk=at(pos.x,pos.y);
  if(!chunk) return;
  if(!anchor) {
    anchor=chunk;fields.forEach(field=>field.value='');
  } else {
    [anchor.x,anchor.z,chunk.x,chunk.z].forEach((value,index)=>fields[index].value=value);
    anchor=null;
  }
  hover=chunk;update();
});
canvas.addEventListener('pointercancel',()=>{gesture=null;});
canvas.addEventListener('wheel',event=>{
  event.preventDefault();const pos=pointer(event);magnify(event.deltaY<0?1.25:.8,pos.x,pos.y);
},{passive:false});
$('zoom-in').addEventListener('click',()=>magnify(1.4));
$('zoom-out').addEventListener('click',()=>magnify(1/1.4));
$('reset-map').addEventListener('click',()=>{zoom=1;pan={x:0,y:0};paint();});
$('clear-selection').addEventListener('click',()=>{fields.forEach(field=>field.value='');anchor=null;update();});
fields.forEach(field=>field.addEventListener('input',()=>{anchor=null;update();}));
async function save(method) {
  if(busy||!open||!user) return;
  busy=true;update();
  try {
    const response=await fetch(api+'/mine',{method,headers:{'content-type':'application/json'},
      body:method==='PUT'?JSON.stringify(selected()):undefined});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error||'Could not update the reservation.');
    await refresh();status(method==='PUT'?'Reservation saved.':'Reservation released.');
  } catch(error){status(error.message);}
  finally {busy=false;update();}
}
$('claim-form').addEventListener('submit',event=>{event.preventDefault();if(!$('save-claim').disabled) void save('PUT');});
$('release-claim').addEventListener('click',()=>{if(confirm('Release your Season 14 reservation?')) void save('DELETE');});
new ResizeObserver(resize).observe(canvas);

const messages={signin:'Discord sign-in did not finish. Try again.',role:'Use a Discord account with an approved Allium role.',closed:'Reservations are closed.'};
try {
  const map=await fetch('./map.json');
  if(!map.ok) throw new Error('Terrain is unavailable.');
  bounds=await map.json();
  fields.forEach(field=>{field.min=bounds.min;field.max=bounds.max;});
  image.src='./terrain.png';await image.decode();ready=true;resize();
  try {
    await refresh();
    status(messages[new URL(location.href).searchParams.get('notice')]||
      (preview?'Local preview · Select an area to preview its dimensions.':!open?'Reservations are closed.':
        user?'Signed in as '+user.label+'.':'Sign in with Discord to save a reservation.'));
  } catch {
    status('Reservations are not open yet. You can explore the map and preview a selection.');
  }
} catch(error) {
  $('sign-in').hidden=true;status(error.message);
}
