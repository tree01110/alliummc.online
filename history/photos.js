const API='/api/history';
const byId=id=>document.getElementById(id);
const account=byId('historyAccount'),form=byId('historyUpload'),message=byId('historyMessage');
const mine=byId('historyMine'),mineList=byId('historyMineList'),moderation=byId('historyModeration'),modList=byId('historyModerationList');
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const setMessage=text=>{message.textContent=text;};
const action=(label,handler)=>{const b=el('button','history-action',label);b.type='button';b.addEventListener('click',handler);return b;};
const seasonName=id=>id==='origins'?'Origins':id==='s35'?'Season 3.5':id==='s13-5'?'Season 13.5':'Season '+id.slice(1);
const caption=p=>p.description||'Community screenshot';
let staff=false, busy=false;
async function request(path='',opts={}){
  const res=await fetch(API+path,{credentials:'same-origin',cache:'no-store',...opts});
  let data;try{data=await res.json();}catch{throw Error('History photo service is unavailable.');}
  if(!res.ok)throw Error(data.error||'Could not complete the request.');
  return data;
}
function historyLink(p,cls='history-lightbox-link'){
  const a=el('a',cls);a.href=p.url;a.dataset.caption=[caption(p),p.date,p.credit].filter(Boolean).join(' · ');
  const image=el('img');image.src=p.thumb||p.url;image.alt=caption(p);image.loading='lazy';image.decoding='async';a.append(image);return a;
}
function addPhoto(p){
  const era=byId(p.season);if(!era)return;
  let gallery=era.querySelector('.history-gallery');
  if(!gallery){gallery=el('div','history-gallery');era.querySelector('.chronicle')?.append(gallery);}
  const figure=el('figure','history-shot');figure.dataset.uploadId=p.id;
  figure.append(historyLink(p));
  const fc=el('figcaption');fc.append(el('b','',caption(p)));
  if(p.date)fc.append(el('span','',p.date));
  fc.append(el('span','photo-credit',p.credit));figure.append(fc);gallery.append(figure);
}
async function changePhoto(id,actionName,archive=false,button=null){
  if(busy)return;
  if((actionName==='remove'||actionName==='reject')&&!window.confirm(actionName==='remove'?'Hide this photo from the public gallery? Staff can restore it.':'Reject this submission? Staff can restore it to the queue.'))return;
  busy=true;if(button)button.disabled=true;
  try{
    await request('/moderate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action:actionName,archive})});
    if(archive){location.reload();return;}
    await refresh();setMessage('Photo '+({approve:'approved',reject:'rejected',remove:'hidden',restore:'restored'}[actionName])+'.');
  }catch(e){setMessage(e.message);}
  finally{busy=false;if(button)button.disabled=false;}
}
function galleryControls(){
  document.querySelectorAll('.history-remove').forEach(e=>e.remove());
  if(!staff)return;
  document.querySelectorAll('.history-shot[data-archive-id],.history-shot[data-upload-id]').forEach(figure=>{
    const archive=Boolean(figure.dataset.archiveId),id=figure.dataset.archiveId||figure.dataset.uploadId;
    const b=action('Hide photo',()=>changePhoto(id,'remove',archive,b));b.classList.add('history-remove');figure.querySelector('figcaption')?.append(b);
  });
}
function reviewCard(p,review=false){
  const card=el('div','history-review'),link=historyLink(p,'history-review-link');link.target='_blank';link.rel='noopener';link.title='Open full-size photo';card.append(link,el('strong','',caption(p)),el('span','',[seasonName(p.season),p.date,p.credit].filter(Boolean).join(' · ')),el('span','history-review-status',p.status));
  if(review){
    const buttons=el('div','history-review-actions');
    const actions=p.status==='pending'?[['Approve','approve'],['Reject','reject']]:p.status==='approved'?[['Hide','remove']]:[['Restore','restore']];
    for(const [label,value] of actions){const b=action(label,()=>changePhoto(p.id,value,false,b));buttons.append(b);}
    card.append(buttons);
  }
  return card;
}
function renderMine(photos){
  mine.hidden=!photos.length;mineList.replaceChildren();
  const list=el('div','history-review-list');photos.forEach(p=>list.append(reviewCard(p)));mineList.append(list);
}
async function loadModeration(){
  modList.replaceChildren();if(!staff){moderation.hidden=true;return;}moderation.hidden=false;
  try{
    const data=await request('/moderation'),pending=data.photos.filter(p=>p.status==='pending');
    byId('historyPendingCount').textContent='('+pending.length+' pending)';
    const active=el('div','history-review-list');pending.forEach(p=>active.append(reviewCard(p,true)));
    if(pending.length)modList.append(active);else modList.append(el('p','','No pending photos.'));
    const removed=data.photos.filter(p=>['removed','rejected'].includes(p.status));
    if(removed.length||data.hidden.length){
      const hidden=el('details');hidden.append(el('summary','','Hidden / rejected ('+(removed.length+data.hidden.length)+')'));
      const list=el('div','history-review-list');
      removed.forEach(p=>list.append(reviewCard(p,true)));
      for(const p of data.hidden){
        const card=el('div','history-review'),a=historyLink({...p,description:p.id},'history-review-link');a.target='_blank';a.rel='noopener';
        const b=action('Restore',()=>changePhoto(p.id,'restore',true,b));card.append(a,el('span','',p.id),b);list.append(card);
      }
      hidden.append(list);modList.append(hidden);
    }
  }catch(e){modList.append(el('p','',e.message));}
}
function renderAccount(state){
  account.replaceChildren();staff=state.staff===true;
  if(state.user){
    account.append(el('span','','Signed in as '+state.user.label));
    const logout=el('form');logout.method='post';logout.action=API+'/logout';
    const b=el('button','history-action','Sign out');b.type='submit';logout.append(b);account.append(logout);
  }else if(state.loginAvailable){
    const a=el('a','history-action','Sign in with Discord');a.href=API+'/login';account.append(a);
  }else account.append(el('span','','Photo sign-in unavailable.'));
  form.hidden=!(state.user&&state.submissionsOpen);
  if(state.user&&!state.submissionsOpen)account.append(el('span','','Submissions aren’t open yet.'));
}
async function refresh(){
  const state=await request();renderAccount(state);
  document.querySelectorAll('[data-upload-id]').forEach(node=>node.remove());
  state.photos.forEach(addPhoto);renderMine(state.mine);galleryControls();await loadModeration();
}
async function encodePhoto(file){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>30*1024*1024)throw Error('Choose a PNG, JPEG or WebP screenshot under 30 MB.');
  let bitmap;try{bitmap=await createImageBitmap(file);}catch{throw Error('The selected screenshot could not be opened.');}
  try{
    if(bitmap.width<64||bitmap.height<64)throw Error('The screenshot must be at least 64 × 64 pixels.');
    const scale=Math.min(1,2560/Math.max(bitmap.width,bitmap.height),Math.sqrt(4950000/(bitmap.width*bitmap.height)));
    const canvas=el('canvas');canvas.width=Math.floor(bitmap.width*scale);canvas.height=Math.floor(bitmap.height*scale);
    const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [.9,.8,.65]){
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
      if(blob?.type==='image/webp'&&blob.size<=4*1024*1024)return blob;
    }
    throw Error('The screenshot could not be converted to a supported WebP under 4 MB.');
  }finally{bitmap.close();}
}
form.elements.date.max=new Date().toISOString().slice(0,10);
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;busy=true;
  const button=form.querySelector('button[type="submit"]');button.disabled=true;setMessage('Preparing your screenshot…');
  try{
    const data=new FormData(form),original=data.get('photo'),photo=await encodePhoto(original);
    // The server checks encoded bytes; an original-file hash additionally catches
    // exact archive files before browser re-encoding (not used for authorization).
    if(globalThis.crypto?.subtle){const digest=await crypto.subtle.digest('SHA-256',await original.arrayBuffer());data.set('sourceHash',[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join(''));}
    data.set('photo',photo,'screenshot.webp');setMessage('Uploading screenshot…');
    await request('/submit',{method:'POST',body:data});form.reset();await refresh();setMessage('Screenshot submitted! It will appear after staff approval.');
  }catch(e){setMessage(e.message);}
  finally{busy=false;button.disabled=false;}
});
const notice=new URL(location.href).searchParams.get('notice');
if(notice){setMessage(({signin:'Sign-in could not be completed. Please try again.',member:'Join the Allium Discord server before signing in.',unavailable:'Discord sign-in is not configured.'})[notice]||'');const u=new URL(location.href);u.searchParams.delete('notice');history.replaceState(null,'',u);}
refresh().catch(e=>{account.textContent='Photo submissions unavailable.';console.warn(e.message);});
