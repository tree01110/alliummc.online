const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString();
let page=1,pages=1,sequence=0,timer=null;
const search=$('search'),rows=$('rows'),summary=$('summary'),updated=$('updated');
$('mobile-nav')?.addEventListener('click',()=>{const nav=document.querySelector('.nav-inner');const open=nav.classList.toggle('mobile-open');$('mobile-nav').setAttribute('aria-expanded',String(open));});
function empty(text){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty-row';td.textContent=text;tr.append(td);rows.replaceChildren(tr);}
function render(list){
 rows.replaceChildren();
 if(!list.length)return empty('No matching players.');
 for(const p of list){
   const tr=document.createElement('tr'),rank=tr.insertCell(),name=tr.insertCell(),level=tr.insertCell(),xp=tr.insertCell(),progress=tr.insertCell();
   const n=document.createElement('span');n.className='rank'+(p.rank<=3?' rank-'+p.rank:'');n.textContent='#'+p.rank;rank.append(n);
   const identity=document.createElement('div');identity.className='player-identity';
   const head=document.createElement('img');head.className='player-head';head.width=32;head.height=32;head.alt='';head.loading='lazy';head.decoding='async';head.referrerPolicy='no-referrer';
   const fallback='/assets/allium-flower.png';
   head.addEventListener('error',()=>{if(head.getAttribute('src')!==fallback)head.src=fallback;},{once:true});
   head.src=p.minecraftName&&/^[a-zA-Z0-9_]{3,16}$/.test(p.minecraftName)?'https://mc-heads.net/avatar/'+encodeURIComponent(p.minecraftName)+'/32':fallback;
   const names=document.createElement('div');names.className='player-names';names.textContent=p.name;
   if(p.minecraftName&&p.minecraftName.toLowerCase()!==p.name.toLowerCase()){const alt=document.createElement('span');alt.className='player-alt';alt.textContent=p.minecraftName;names.append(alt);}
   identity.append(head,names);name.append(identity);
   level.textContent=fmt(p.level);xp.textContent=fmt(p.xp);progress.className='progress-col';
   const meter=document.createElement('progress');meter.max=p.needed;meter.value=p.remaining;meter.setAttribute('aria-label','XP toward next level');
   const caption=document.createElement('span');caption.className='progress-label';caption.textContent=fmt(p.remaining)+' / '+fmt(p.needed)+' XP';
   progress.append(meter,caption);rows.append(tr);
 }
}
async function load(){
 const stamp=++sequence,q=search.value.trim(),params=new URLSearchParams({page:String(page),q});
 try{
   const response=await fetch('/api/levels?'+params,{cache:'no-store',signal:AbortSignal.timeout(8000)});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Leaderboard unavailable.');
   if(stamp!==sequence)return;
   page=data.page;pages=data.pages;render(data.players);
   summary.textContent=q?fmt(data.matching)+' matching players':fmt(data.total)+' ranked players';
   $('page').textContent='Page '+page+' of '+pages;
   $('prev').disabled=page<=1;$('next').disabled=page>=pages;
   updated.textContent=(data.mode==='shadow'?'Preview XP tracking. ':'')+(data.updatedAt?'Updated '+new Date(data.updatedAt).toLocaleString()+'.':'');
 }catch(e){if(stamp!==sequence)return;summary.textContent='Leaderboard unavailable';empty('Waiting for Flowers to export current levels.');$('prev').disabled=$('next').disabled=true;}
}
search.addEventListener('input',()=>{clearTimeout(timer);page=1;timer=setTimeout(load,220);});
$('prev').addEventListener('click',()=>{page=Math.max(1,page-1);load();});
$('next').addEventListener('click',()=>{page=Math.min(pages,page+1);load();});
load();setInterval(()=>{if(!document.hidden)load();},60000);
