import {VERSION,SIZES,WIDTH,HEIGHT,geometry,newSolve,commit,seed,shareHash,parseShare,publicURL,validateSolve,validSeed,replayFrame,replayDelay,availablePieces,classifyFile} from './engine.mjs?v=1.2.3';
import * as db from './db.mjs?v=1.2.3';
const $=id=>document.getElementById(id);
const ns='http://www.w3.org/2000/svg';
const MAX_INPUT=30*1024*1024,MAX_EXPORT=20*1024*1024;
let puzzles=[],active=null,pieces=[],selected=null,trayPage=0,filter="all",zoom=1,drag=null,serial=0,noticeTimer,storageOK=true,busy=false,queue=Promise.resolve(),imageURLs=new Map();
const sv=(tag,attrs={})=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
const nameOf=s=>String(s||'Untitled puzzle').trim().slice(0,80)||'Untitled puzzle';
const choice=()=>Number(document.querySelector('input[name=difficulty]:checked').value);
function notice(message,persistent=false){clearTimeout(noticeTimer);$('message').textContent=message;$('message').hidden=false;if(!persistent)noticeTimer=setTimeout(()=>$('message').hidden=true,5500)}
function state(message){$('save-state').textContent=message}
function setBusy(v){busy=v;for(const id of ['demo','upload','import'])$(id).disabled=v;$('url-form').querySelector('button').disabled=v}
function objectURL(p){if(!imageURLs.has(p.id))imageURLs.set(p.id,URL.createObjectURL(p.photo));return imageURLs.get(p.id)}
function forgetURL(id){const u=imageURLs.get(id);if(u)URL.revokeObjectURL(u);imageURLs.delete(id)}
function write(p){const snapshot=structuredClone(p);state('Saving…');const task=queue.catch(()=>{}).then(()=>db.save(snapshot));queue=task;return task.then(()=>{storageOK=true;if(active?.id===p.id)state('Saved locally');}).catch(e=>{storageOK=false;state('Not saved');notice('Could not save locally. Storage may be full or blocked. Export your puzzle before leaving.',true);throw e})}
function sort(){puzzles.sort((a,b)=>b.updatedAt-a.updatedAt)}
function library(){
 sort();$('library').replaceChildren();$('saved-count').textContent=puzzles.length?String(puzzles.length):'';
 for(const p of puzzles){const b=document.createElement('button');b.className='saved-card';b.dataset.id=p.id;b.setAttribute('aria-current',String(active?.id===p.id));
  const img=document.createElement('img');img.src=objectURL(p);img.alt='';const title=document.createElement('strong');title.textContent=p.name;const info=document.createElement('small');info.textContent=`${p.count} pieces · ${p.solve.placed.length}/${p.count}`;
  b.append(img,title,info);b.addEventListener('click',()=>open(p,true));$('library').append(b);}
}
function photoSVG(piece,photo,viewBox){
 const svg=sv('svg',{viewBox, 'aria-hidden':'true',preserveAspectRatio:'xMidYMid meet'});
 const defs=sv('defs'),clip=sv('clipPath',{id:'clip-'+(++serial)}),path=sv('path',{d:piece.d});clip.append(path);defs.append(clip);svg.append(defs);
 const im=sv('image',{href:photo,x:0,y:0,width:WIDTH,height:HEIGHT,preserveAspectRatio:'none','clip-path':`url(#${clip.id})`});svg.append(im,sv('path',{d:piece.d,fill:'none',stroke:'#284439','stroke-width':2,'stroke-linejoin':'round'}));return svg;
}
function box(piece){const m=Math.min(piece.w,piece.h)*.30;return [piece.x-m,piece.y-m,piece.w+2*m,piece.h+2*m].join(' ')}
function renderBoard(target,layout,placedIds,photo,highlight=null){
 const svg=sv('svg',{viewBox:`0 0 ${WIDTH} ${HEIGHT}`,preserveAspectRatio:'none',role:'img','aria-label':'Puzzle board with target outlines'});
 const defs=sv('defs');svg.append(defs);
 const placed=new Set(placedIds);
 // Draw all target outlines first, then snapped image pieces so tabs obscure the adjacent outlines.
 for(const piece of layout){const p=sv('path',{d:piece.d,class:'slot','data-slot':piece.id});svg.append(p)}
 for(const piece of layout){if(!placed.has(piece.id))continue;
  const clip=sv('clipPath',{id:'board-'+(++serial)});clip.append(sv('path',{d:piece.d}));defs.append(clip);svg.append(sv('image',{href:photo,x:0,y:0,width:WIDTH,height:HEIGHT,preserveAspectRatio:'none','clip-path':`url(#${clip.id})`}),sv('path',{d:piece.d,fill:'none',class:piece.id===highlight?'placed replay-highlight':'placed'}));}
 target.replaceChildren(svg);
}
function applyZoom(reset=false){
 const b=$('board'),svg=b.querySelector('svg');if(!svg)return;
 const prev=Number(svg.dataset.zoom)||1,centerX=(b.scrollLeft+b.clientWidth/2)/prev,centerY=(b.scrollTop+b.clientHeight/2)/prev;
 svg.style.width=(zoom*100)+'%';svg.style.height=(zoom*100)+'%';svg.dataset.zoom=zoom;
 b.classList.toggle('zoomed',zoom>1);
 if(reset){b.scrollLeft=0;b.scrollTop=0}else{b.scrollLeft=centerX*zoom-b.clientWidth/2;b.scrollTop=centerY*zoom-b.clientHeight/2}
 $('zoom-level').textContent=(zoom*100)+'%';$('zoom-out').disabled=zoom===1;$('zoom-fit').disabled=zoom===1;$('zoom-in').disabled=zoom===4;
 $('zoom-hint').hidden=active.count<250&&zoom===1;
}
function board(reset=false){
 const b=$('board'),left=b.scrollLeft,top=b.scrollTop;b.classList.toggle('large',active.count>=250);
 renderBoard(b,pieces,active.solve.placed,objectURL(active));applyZoom(true);
 if(!reset){b.scrollLeft=left;b.scrollTop=top}
}
$('zoom-in').onclick=()=>{zoom=Math.min(4,zoom+1);applyZoom()};
$('zoom-out').onclick=()=>{zoom=Math.max(1,zoom-1);applyZoom()};
$('zoom-fit').onclick=()=>{zoom=1;applyZoom(true)};
function appendPlaced(id){
 const svg=$('board').querySelector('svg'),defs=svg.querySelector('defs'),p=pieces[id];
 const clip=sv('clipPath',{id:'board-'+(++serial)});clip.append(sv('path',{d:p.d}));defs.append(clip);
 svg.append(sv('image',{href:objectURL(active),x:0,y:0,width:WIDTH,height:HEIGHT,preserveAspectRatio:'none','clip-path':`url(#${clip.id})`}),sv('path',{d:p.d,fill:'none',class:'placed'}));
}
function tray(){
 const area=$('tray'),top=area.scrollTop;area.replaceChildren();
 const available=availablePieces(active.solve,active.count,filter);
 const pageSize=12,pages=Math.max(1,Math.ceil(available.length/pageSize));trayPage=Math.min(trayPage,pages-1);
 $('tray-nav').hidden=pages===1;$('tray-prev').disabled=trayPage===0;$('tray-next').disabled=trayPage===pages-1;$('tray-page').textContent=`Page ${trayPage+1} / ${pages}`;
 $('tray-filter-tools').hidden=active.count<250;$('filtered-count').textContent=`${available.length} shown`;
 const jump=$('page-jump');jump.hidden=pages<=4;
 if(!jump.hidden){jump.replaceChildren();for(let i=0;i<pages;i++){const option=document.createElement('option');option.value=i;option.textContent=`${i+1} / ${pages}`;jump.append(option)}jump.value=trayPage;}
 $('tray-page').hidden=!jump.hidden;
 if(!available.length&&active.solve.placed.length<active.count){const empty=document.createElement('p');empty.className='empty-tray';empty.textContent='No pieces in this group. Choose All pieces to continue.';area.append(empty)}

 for(const id of available.slice(trayPage*pageSize,(trayPage+1)*pageSize)){const p=pieces[id],b=document.createElement('button');b.className='piece';b.dataset.piece=id;b.setAttribute('aria-label',`Select piece ${id+1}`);b.setAttribute('aria-pressed','false');b.append(photoSVG(p,objectURL(active),box(p)));b.addEventListener('pointerdown',e=>begin(e,id,b));b.addEventListener('click',e=>{if(e.detail===0){choose(id);e.preventDefault()}});area.append(b)}
 area.scrollTop=0;if(selected!==null){const b=area.querySelector('[data-piece="'+selected+'"]');if(b){b.classList.add('selected');b.setAttribute('aria-pressed','true')}}
}
function stats(){
 const n=active.solve.placed.length,max=active.count;$('progress-label').textContent=`${n} of ${max} pieces`;$('progress').max=max;$('progress').value=n;$('tray-count').textContent=`${max-n} left`;$('complete').hidden=n!==max;
 if(n===max)$('hint').textContent='Every piece is in place!';
 $('replay-open').disabled=!n&&!active.history?.some(s=>s.moves.length);
}
function open(p,scroll=false){
 cancelDrag();active=p;selected=null;trayPage=0;filter="all";zoom=1;$('tray-filter').value="all";pieces=geometry(p.count,p.solve.seed);$('game').hidden=false;$('create').hidden=true;$('manage').hidden=true;$('reference').hidden=true;$('preview').setAttribute('aria-pressed','false');$('puzzle-name').textContent=p.name;$('share').disabled=!p.publicImage;$('share').title=p.publicImage?'Share the public image and exact shuffle':'Uploaded photos are private; use Export file instead.';$('reference-image').src=objectURL(p);$('hint').textContent='Choose a piece to begin.';state(storageOK?'Saved locally':'Not saved');board(true);tray();stats();library();
 try{localStorage.setItem('photo-jigsaw-active',p.id)}catch{}
 if(scroll)$('game').scrollIntoView({block:'start',behavior:'instant'});
}
$('tray-prev').onclick=()=>{if(trayPage>0){selected=null;trayPage--;tray();$('hint').textContent='Choose a piece to begin.'}};
$('tray-next').onclick=()=>{selected=null;trayPage++;tray();$('hint').textContent='Choose a piece to begin.'};
$('page-jump').onchange=e=>{selected=null;trayPage=Number(e.target.value);tray();$('hint').textContent='Choose a piece to begin.'};
$('tray-filter').onchange=e=>{selected=null;trayPage=0;filter=e.target.value;tray();$('hint').textContent='Choose a piece to begin.'};

function choose(id){
 if(!active||active.solve.placed.includes(id))return;
 selected=selected===id?null:id;
 for(const b of $('tray').children){const yes=Number(b.dataset.piece)===selected;b.classList.toggle('selected',yes);b.setAttribute('aria-pressed',String(yes))}
 $('hint').textContent=selected===null?'Choose a piece to begin.':'Piece selected. Tap its matching spot on the board.';
}
function coords(x,y){const r=$('board').querySelector('svg').getBoundingClientRect(),v=$('board').getBoundingClientRect();return {x:(x-r.left)*WIDTH/r.width,y:(y-r.top)*HEIGHT/r.height,inside:x>=Math.max(r.left,v.left)&&x<=Math.min(r.right,v.right)&&y>=Math.max(r.top,v.top)&&y<=Math.min(r.bottom,v.bottom)}}
function place(id,x,y,method){
 if(!active||id===null)return false;const point=coords(x,y),p=pieces[id];
 // Center must be within the target cell plus a small snap margin; incorrect drops never change state.
 if(!point.inside||Math.abs(point.x-p.cx)>p.w*.54||Math.abs(point.y-p.cy)>p.h*.54){$('hint').textContent='Not quite. Try the matching spot.';return false}
 if(!commit(active.solve,id,active.count,method))return false;
 active.updatedAt=Date.now();selected=null;appendPlaced(id);tray();stats();library();$('hint').textContent=active.solve.placed.length===active.count?'Every piece is in place!':'Nice fit! Pick another piece.';write(active).catch(()=>{});return true;
}
function cancelDrag(){if(drag){drag.ghost?.remove();drag.b.classList.remove('dragging');try{drag.b.releasePointerCapture(drag.pointer)}catch{}drag=null}}
function begin(e,id,b){
 if(drag||e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);drag={pointer:e.pointerId,id,b,x:e.clientX,y:e.clientY,ghost:null};
}
window.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.pointer)return;
 if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7){
  const p=pieces[drag.id],g=document.createElement('div');g.className='ghost';const r=$('board').querySelector('svg').getBoundingClientRect(),m=Math.min(p.w,p.h)*.30;g.style.width=(p.w+2*m)/WIDTH*r.width+'px';g.style.height=(p.h+2*m)/HEIGHT*r.height+'px';g.append(photoSVG(p,objectURL(active),box(p)));document.body.append(g);drag.ghost=g;drag.b.classList.add('dragging');
 }
 if(drag.ghost){drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';}
});
window.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.pointer)return;const {id,ghost}=drag;cancelDrag();if(ghost){if(!place(id,e.clientX,e.clientY,'drag')){if(selected!==id)choose(id)}}else choose(id)});
window.addEventListener('pointercancel',cancelDrag);
$('board').addEventListener('click',e=>{if(selected!==null)place(selected,e.clientX,e.clientY,'tap')});
// Replay uses a snapshot of the selected solve, never the mutable active solve.
let replay=null,replayTimer=null,replayPlaying=false;
const replayDialog=$('replay-dialog');
function originalTime(ms){const seconds=Math.floor(ms/1000),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;return h?`${h}h ${m}m ${s}s`:`${m}m ${s}s`}
function pauseReplay(){clearTimeout(replayTimer);replayTimer=null;replayPlaying=false;$('replay-play').textContent='Play'}
function drawReplay(index){
 if(!replay)return;const f=replayFrame(replay.solve,index);replay.index=f.index;
 renderBoard($('replay-board'),replay.layout,f.placed,replay.photo,f.last?.pieceId);
 const upcoming=$('replay-piece');upcoming.replaceChildren();
 if(f.next){const p=replay.layout[f.next.pieceId];upcoming.append(photoSVG(p,replay.photo,box(p)))}
 $('replay-status').textContent=`Move ${f.index} of ${replay.solve.moves.length} · ${originalTime(f.elapsedMs)} elapsed · ${f.remaining.length} pieces left`+(f.next?` · Next: piece ${f.next.pieceId+1}`:' · End of recording');
 $('replay-seek').max=replay.solve.moves.length;$('replay-seek').value=f.index;
 $('replay-prev').disabled=f.index===0;$('replay-next').disabled=!f.next;
 if(!f.next){pauseReplay();$('replay-play').textContent='Replay again'}
}
function selectReplay(){
 pauseReplay();if(!replay)return;
 const index=Number($('replay-solve').value);
 replay.solve=replay.solves[index];replay.layout=geometry(replay.count,replay.solve.seed);
 drawReplay(0);
}
function scheduleReplay(){
 clearTimeout(replayTimer);if(!replayPlaying||!replay||!replayDialog.open)return;
 const delay=replayDelay(replay.solve,replay.index,$('replay-speed').value);
 if(!delay){pauseReplay();return}
 replayTimer=setTimeout(()=>{if(replayPlaying&&replayDialog.open){drawReplay(replay.index+1);scheduleReplay()}},delay)
}
$('replay-open').onclick=()=>{
 if(!active)return;cancelDrag();pauseReplay();
 const candidates=[active.solve,...(active.history||[]).slice().reverse()].filter(s=>s.moves.length>0);
 if(!candidates.length){notice('Place a piece before watching a replay.');return}
 try{replay={count:active.count,photo:objectURL(active),solves:candidates.map(s=>validateSolve(s,active.count)),index:0,solve:null,layout:null}}
 catch(e){notice('Unable to replay this history: '+e.message,true);return}
 const sel=$('replay-solve');sel.replaceChildren();
 candidates.forEach((s,i)=>{const o=document.createElement('option');o.value=i;const type=s===active.solve?'Current solve':'Archived solve';o.textContent=`${type} · ${s.moves.length}/${active.count} · ${new Date(s.startedAt).toLocaleString()}`;sel.append(o)});
 sel.value='0';$('replay-speed').value='1';selectReplay();replayDialog.showModal()
};
$('replay-solve').onchange=selectReplay;
$('replay-close').onclick=()=>replayDialog.close();
replayDialog.addEventListener('close',()=>{pauseReplay();replay=null;$('replay-board').replaceChildren();$('replay-piece').replaceChildren()});
$('replay-seek').oninput=e=>{pauseReplay();drawReplay(e.target.value)};
$('replay-prev').onclick=()=>{pauseReplay();drawReplay(replay.index-1)};
$('replay-next').onclick=()=>{pauseReplay();drawReplay(replay.index+1)};
$('replay-speed').onchange=()=>{if(replayPlaying)scheduleReplay()};
$('replay-play').onclick=()=>{if(!replay)return;if(replayPlaying){pauseReplay();return}if(replay.index===replay.solve.moves.length)drawReplay(0);replayPlaying=true;$('replay-play').textContent='Pause';scheduleReplay()};
$('preview').onclick=()=>{$('reference').hidden=!$('reference').hidden;$('preview').setAttribute('aria-pressed',String(!$('reference').hidden))};
$('collection').onclick=()=>$('saved-section').scrollIntoView({block:'start',behavior:'smooth'});
$('actions').onclick=()=>$('manage').hidden=!$('manage').hidden;
$('new-toggle').onclick=()=>{$('create').hidden=false;$('create').scrollIntoView({behavior:'smooth',block:'start'})};
$('close-create').onclick=()=>{$('create').hidden=true};
function decode(blob){return new Promise((resolve,reject)=>{const img=new Image(),u=URL.createObjectURL(blob);img.onload=()=>{URL.revokeObjectURL(u);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(u);reject(Error('This photo could not be opened. Try a JPG, PNG, HEIC or WebP file.'))};img.src=u})}
async function decodeHighEfficiency(blob){
 notice('Opening HEIC photo on this device…',true);
 const input=await blob.arrayBuffer();
 let worker;
 try{
  worker=new Worker(new URL('./heic-worker.mjs?v=1.2.3',import.meta.url),{type:'module'});
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('HEIC decoding timed out.')),90000);
   worker.onmessage=({data})=>{clearTimeout(timer);if(data.error)reject(Error(data.error));else resolve(data)};
   worker.onerror=()=>{clearTimeout(timer);reject(Error('HEIC decoder could not load.'))};
   worker.onmessageerror=()=>{clearTimeout(timer);reject(Error('HEIC decoder could not return the photo.'))};
   worker.postMessage(input,[input]);
  });
 }finally{worker?.terminate();}
}
async function normalize(blob){
 if(!blob||blob.size>MAX_INPUT)throw Error('Choose an image smaller than 30 MB.');
 const kind=classifyFile(new Uint8Array(await blob.slice(0,512).arrayBuffer()),blob.name||'',blob.type);
 if(kind.kind!=='photo')throw Error('Choose a photo (JPG, PNG, HEIC, WebP) or a saved .jigsaw puzzle file.');
 if(blob.type!==kind.mime)blob=blob.slice(0,blob.size,kind.mime);
 let img,w,h;
 try{img=await decode(blob);w=img.naturalWidth;h=img.naturalHeight;}
 catch(e){
  if(!/heic|heif/.test(kind.mime))throw e;
  try{
   const decoded=await decodeHighEfficiency(blob);w=decoded.width;h=decoded.height;
   img=document.createElement('canvas');img.width=w;img.height=h;
   img.getContext('2d').putImageData(new ImageData(decoded.data,w,h),0,0);
  }catch(err){throw Error('Could not open this HEIC/HEIF photo. '+(err.message||'Try a smaller image.')+' You can also save a JPEG copy or choose a screenshot.');}
 }
 if(!w||!h)throw Error('Invalid image dimensions.');
 const c=document.createElement('canvas');c.width=1440;c.height=1080;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
 const s=Math.max(c.width/w,c.height/h),dw=w*s,dh=h*s;ctx.drawImage(img,(c.width-dw)/2,(c.height-dh)/2,dw,dh);
 if(img instanceof HTMLCanvasElement){img.width=0;img.height=0;}
 return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('Could not prepare the photo.')), 'image/jpeg',.91));
}
async function fetchPhoto(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const r=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});if(!r.ok)throw Error('Image request failed ('+r.status+').');
  const type=r.headers.get('content-type')||'';if(!/^image\//i.test(type))throw Error('This URL returns a page rather than an image. Download the photo, then upload it.');
  if(Number(r.headers.get('content-length'))>MAX_INPUT)throw Error('The remote image is too large.');
  return await normalize(await r.blob());
 }catch(e){if(e instanceof TypeError||e.name==='AbortError')throw Error('Cannot read this image URL. It may require sign-in, block cross-origin access, or be unavailable. Download the photo and upload it instead.');throw e}
 finally{clearTimeout(timer)}
}
async function add(photo,name,count,source=null,s=seed(),solve=null,history=[]){
 const p={id:crypto.randomUUID(),name:nameOf(name),count,photo,publicImage:source,createdAt:Date.now(),updatedAt:Date.now(),solve:solve||newSolve(count,s),history};
 await write(p);puzzles.push(p);open(p,true);notice('Puzzle saved on this device.');return p;
}
async function createTask(fn){if(busy)return;setBusy(true);try{await fn()}catch(e){notice(e.message||String(e),true)}finally{setBusy(false)}}
$('demo').onclick=()=>createTask(async()=>{const b=await (await fetch('./demo.svg')).blob();await add(await normalize(b),'Coastal afternoon',choice())});
$('upload').onchange=e=>selectedFile(e,false);
function choosePhotoCount(name){
 const d=$('photo-dialog');$('selected-photo-name').textContent=name;$('photo-count').value=String(choice());d.returnValue='';
 return new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='create'?Number($('photo-count').value):null),{once:true});d.showModal()});
}
function selectedFile(e,askCount){
 const f=e.target.files[0];e.target.value='';if(!f)return;
 createTask(async()=>{
  const kind=classifyFile(new Uint8Array(await f.slice(0,512).arrayBuffer()),f.name,f.type);
  if(kind.kind==='photo'){
   const name=f.name.replace(/\.[^.]+$/,'')||'My photo';
   const photo=await normalize(f);
   if(/heic|heif/.test(kind.mime))$('message').hidden=true;
   const count=askCount?await choosePhotoCount(name):choice();
   if(count!==null)await add(photo,name,count);
  }else if(kind.kind==='puzzle'){await importPuzzle(f)}
  else throw Error('This file is not a photo or a Photo Jigsaw backup. Choose a JPG, PNG, HEIC, WebP, or .jigsaw file.');
 });
}
$('url-form').onsubmit=e=>{e.preventDefault();createTask(async()=>{const u=publicURL($('image-url').value);await add(await fetchPhoto(u),'Public image puzzle',choice(),u);$('image-url').value='';})};
function ask(title,desc,button){$('confirm-title').textContent=title;$('confirm-text').textContent=desc;$('confirm-button').textContent=button;const d=$('confirm-dialog');d.returnValue='';return new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='yes'),{once:true});d.showModal()})}
$('rename').onclick=()=>{const p=active,d=$('rename-dialog');$('new-name').value=p.name;d.returnValue='';d.addEventListener('close',async()=>{if(d.returnValue==='yes'){p.name=nameOf($('new-name').value);p.updatedAt=Date.now();if(active===p)$('puzzle-name').textContent=p.name;library();await write(p).catch(()=>{})}},{once:true});d.showModal()};
$('restart').onclick=async()=>{const p=active;if(!await ask('Restart this puzzle?','Your current solve will be archived. The puzzle will start again with the same shuffle.','Restart'))return;
 p.history.push(p.solve);p.solve=newSolve(p.count,p.solve.seed);p.updatedAt=Date.now();open(p);await write(p).catch(()=>{});notice('Fresh solve started. Prior move history retained.')};
$('delete').onclick=async()=>{const p=active;if(!await ask('Delete this puzzle?','This removes the local photo, progress and move history. Export it first if you want to keep it.','Delete'))return;
 try{await queue.catch(()=>{});await db.remove(p.id);puzzles=puzzles.filter(q=>q.id!==p.id);forgetURL(p.id);active=null;if(puzzles.length)open(puzzles[0]);else{$('game').hidden=true;$('create').hidden=false;library();try{localStorage.removeItem('photo-jigsaw-active')}catch{}}notice('Puzzle deleted.')}catch(e){notice('Could not delete puzzle: '+e.message,true)}};
$('share').onclick=async()=>{if(!active?.publicImage)return;const url=new URL(location.href);url.hash=shareHash(active.publicImage,active.count,active.solve.seed).slice(1);try{await navigator.clipboard.writeText(url.href);notice('Share link copied. It opens a fresh puzzle with the same shuffle.')}catch{window.prompt('Copy your puzzle link:',url.href)}};
function asData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)})}
$('export').onclick=()=>{const p=active,d=$('export-dialog');d.returnValue='';d.addEventListener('close',()=>{if(d.returnValue==='export')createTask(async()=>{
 const include=$('include-progress').checked,out={format:'photo-jigsaw',version:VERSION,name:p.name,count:p.count,seed:p.solve.seed,photo:await asData(p.photo),publicImage:p.publicImage};
 if(include){out.solve=p.solve;out.history=p.history}
 const blob=new Blob([JSON.stringify(out)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=p.name.replace(/[^a-z0-9 _-]/gi,'_')+'.jigsaw';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);notice('Puzzle export downloaded.');
 })},{once:true});d.showModal()};
$('import').onchange=e=>selectedFile(e,true);
async function importPuzzle(f){
 if(f.size>MAX_EXPORT)throw Error('Puzzle file is too large.');let p;try{p=JSON.parse(await f.text())}catch{throw Error('This backup file could not be read. Choose a .jigsaw file previously exported by Photo Jigsaw.')}
 if(p?.format!=='photo-jigsaw'||p.version!==VERSION||!SIZES[p.count]||!validSeed(p.seed)||typeof p.photo!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo))throw Error('This is not a valid Photo Jigsaw backup. Select a photo or a .jigsaw file exported by this app.');
 const photo=await (await fetch(p.photo)).blob(),img=await decode(photo);if(img.naturalWidth!==1440||img.naturalHeight!==1080)throw Error('Invalid puzzle image dimensions.');
 let solve=null,history=[];if(p.solve!==undefined){solve=validateSolve(p.solve,p.count);if(solve.seed!==p.seed)throw Error('Puzzle seed does not match progress.');if(p.history!==undefined){if(!Array.isArray(p.history)||p.history.length>1000)throw Error('Invalid archived solves.');history=p.history.map(s=>validateSolve(s,p.count));if(history.some(s=>s.seed!==p.seed))throw Error('Archived solve does not match puzzle.');}}
 const source=p.publicImage?publicURL(p.publicImage):null;await add(photo,nameOf(p.name),p.count,source,p.seed,solve,history);
}
async function init(){
 try{puzzles=await db.all();library();let id;try{id=localStorage.getItem('photo-jigsaw-active')}catch{}const p=puzzles.find(q=>q.id===id)||puzzles[0];if(p)open(p,matchMedia('(max-width:650px)').matches);
 }catch(e){storageOK=false;notice('Local storage could not be opened. Check your browser settings before creating puzzles.',true)}
 if(location.hash){await createTask(async()=>{const s=parseShare(location.hash);if(!s)return;await add(await fetchPhoto(s.image),'Shared image puzzle',s.count,s.image,s.seed);history.replaceState(null,'',location.pathname+location.search)})}
}
init();
