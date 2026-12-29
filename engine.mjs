export const VERSION=1;
export const SIZES={12:[4,3],24:[6,4],48:[8,6],250:[25,10],500:[25,20]};
export const WIDTH=960,HEIGHT=720;
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
export function shuffle(n,seed){const a=Array.from({length:n},(_,i)=>i);const r=rng(seed^0x9e3779b9);for(let i=n-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function seed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
export function geometry(n,s){
 const [cols,rows]=SIZES[n]||[];if(!cols)throw Error("Unsupported piece count");
 const w=WIDTH/cols,h=HEIGHT/rows,r=rng(s);
 const horizontal=Array.from({length:rows-1},()=>Array.from({length:cols},()=>r()<.5?1:-1));
 const vertical=Array.from({length:rows},()=>Array.from({length:cols-1},()=>r()<.5?1:-1));
 // All paths traverse clockwise. Neighboring sides reverse both traversal and protrusion.
 // Symmetric Bézier tabs use the identical curve in reverse on adjacent pieces.
 function edge(x,y,dx,dy,sign){
  const length=Math.hypot(dx,dy),depth=Math.min(w,h)*.24;
  const nx=dy/length*depth*sign,ny=-dx/length*depth*sign;
  const p=(t,k=0)=>`${+(x+dx*t+nx*k).toFixed(4)} ${+(y+dy*t+ny*k).toFixed(4)}`;
  if(!sign)return ' L '+p(1);
  return ' C '+p(.12)+' '+p(.30)+' '+p(.39)+
   ' C '+p(.47)+' '+p(.30,.64)+' '+p(.40,.90)+
   ' C '+p(.45,1.12)+' '+p(.55,1.12)+' '+p(.60,.90)+
   ' C '+p(.70,.64)+' '+p(.53)+' '+p(.61)+
   ' C '+p(.70)+' '+p(.88)+' '+p(1);
 }
 return Array.from({length:n},(_,id)=>{
  const row=Math.floor(id/cols),col=id%cols,x=col*w,y=row*h;
  const d='M '+x+' '+y+
    edge(x,y,w,0,row===0?0:-horizontal[row-1][col])+
    edge(x+w,y,0,h,col===cols-1?0:vertical[row][col])+
    edge(x+w,y+h,-w,0,row===rows-1?0:horizontal[row][col])+
    edge(x,y+h,0,-h,col===0?0:-vertical[row][col-1])+' Z';
  return {id,x,y,w,h,d,cx:x+w/2,cy:y+h/2};
 });
}
export function isEdgePiece(n,id){
 const [cols,rows]=SIZES[n];const row=Math.floor(id/cols),col=id%cols;
 return row===0||row===rows-1||col===0||col===cols-1;
}
export function availablePieces(solve,n,filter='all'){
 const placed=new Set(solve.placed);
 return solve.initialTray.filter(id=>!placed.has(id)&&(filter==='all'||isEdgePiece(n,id)===(filter==='edge')));
}
export function newSolve(n,s,now=Date.now()){
 return {startedAt:now,seed:s,initialTray:shuffle(n,s),moves:[],placed:[]};
}
export function commit(solve,pieceId,n,method,now=Date.now()){
 if(!Number.isInteger(pieceId)||pieceId<0||pieceId>=n||solve.placed.includes(pieceId))return false;
 const at=Math.max(now,solve.moves.at(-1)?.at??solve.startedAt);
 solve.moves.push({seq:solve.moves.length+1,at,elapsedMs:at-solve.startedAt,pieceId,action:'place',from:'tray',to:{slot:pieceId},method:method==='drag'?'drag':'tap'});
 solve.placed.push(pieceId);return true;
}
export function validSeed(s){return Number.isInteger(s)&&s>=0&&s<=0xffffffff}
export function validateSolve(raw,n){
 if(!raw||!validSeed(raw.seed)||!Number.isSafeInteger(raw.startedAt)||raw.startedAt<0||!Array.isArray(raw.initialTray)||raw.initialTray.length!==n||!Array.isArray(raw.moves)||raw.moves.length>n||!Array.isArray(raw.placed))throw Error("Invalid solve history.");
 const expected=shuffle(n,raw.seed);if(raw.initialTray.some((v,i)=>v!==expected[i]))throw Error("The initial tray does not match the puzzle seed.");
 const out=newSolve(n,raw.seed,raw.startedAt);
 for(const m of raw.moves){
  if(!m||m.action!=='place'||m.from!=='tray'||m.to?.slot!==m.pieceId||m.seq!==out.moves.length+1||!Number.isSafeInteger(m.at)||m.at<(out.moves.at(-1)?.at??out.startedAt)||m.elapsedMs!==m.at-out.startedAt||!['tap','drag'].includes(m.method)||!commit(out,m.pieceId,n,m.method,m.at))throw Error("Invalid move record.");
 }
 if(raw.placed.length!==out.placed.length||raw.placed.some((v,i)=>v!==out.placed[i]))throw Error("Saved progress does not match move history.");
 return out;
}
// Replay is a read-only projection of a validated, deterministic solve.
export function replayFrame(solve,step){
 const index=Math.max(0,Math.min(solve.moves.length,Math.trunc(Number(step)||0)));
 const moves=solve.moves.slice(0,index),placed=moves.map(m=>m.pieceId),set=new Set(placed);
 return {index,placed,remaining:solve.initialTray.filter(id=>!set.has(id)),last:moves.at(-1)||null,next:solve.moves[index]||null,elapsedMs:moves.at(-1)?.elapsedMs??0};
}
export function replayDelay(solve,step,speed=1){
 const frame=replayFrame(solve,step);if(!frame.next)return 0;
 const gap=frame.next.elapsedMs-frame.elapsedMs;
 // Keep the order, compress long inactive periods, and avoid imperceptible moves.
 return Math.round(Math.max(160,Math.min(gap,1100))/Math.max(.5,Math.min(4,Number(speed)||1)));
}
export function shareHash(url,count,s){
 return '#'+new URLSearchParams({image:url,pieces:String(count),seed:String(s),v:String(VERSION)}).toString();
}
export function parseShare(hash){
 const p=new URLSearchParams(hash.replace(/^#/,''));if(!p.has('image'))return null;
 const image=publicURL(p.get('image')),count=Number(p.get('pieces')),s=Number(p.get('seed'));
 if(p.get('v')!==String(VERSION)||!SIZES[count]||!p.has('seed')||!validSeed(s))throw Error("Invalid or incompatible puzzle link.");
 return {image,count,seed:s};
}
export function publicURL(value){
 let url;try{url=new URL(value)}catch{throw Error("Enter a complete direct HTTPS image URL.")}
 if(url.protocol!=='https:'||url.username||url.password)throw Error("Only public HTTPS image URLs are supported.");
 if(/(^|\.)(photos\.google\.com|photos\.app\.goo\.gl|icloud\.com|apple\.com)$/i.test(url.hostname))throw Error("This is a photo share page, not a direct image. Download the photo to your device, then choose Upload photo.");
 if(url.hostname==='localhost'||url.hostname.endsWith('.local')||/^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^\[/.test(url.hostname))throw Error("Use a public image URL, not a local or private network address.");
 return url.href;
}

// Android file pickers sometimes return images with missing or generic MIME types.
// Prefer recognizable bytes; fall back to the declared photo type or filename.
export function classifyFile(bytes,name='',declared=''){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),mime=String(declared).toLowerCase().split(';')[0],ext=String(name).toLowerCase().split('.').pop();
 const ascii=(start,end)=>String.fromCharCode(...b.slice(start,end));
 let image='';
 if(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)image='image/jpeg';
 else if(b[0]===137&&ascii(1,4)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)image='image/png';
 else if(ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP')image='image/webp';
 else if(['GIF87a','GIF89a'].includes(ascii(0,6)))image='image/gif';
 else if(ascii(0,2)==='BM')image='image/bmp';
 else if(ascii(4,8)==='ftyp'){
  const brands=ascii(8,Math.min(b.length,80));
  if(/avif|avis/.test(brands))image='image/avif';
  else if(/heic|heix|hevc|hevx|heim|heis|mif1|msf1/.test(brands))image='image/heic';
 }else if((b[0]===73&&b[1]===73&&b[2]===42&&b[3]===0)||(b[0]===77&&b[1]===77&&b[2]===0&&b[3]===42))image='image/tiff';
 if(image)return {kind:'photo',mime:image};
 const first=new TextDecoder().decode(b).replace(/^﻿/,'').trimStart();
 if(first.startsWith('{')||ext==='jigsaw'||ext==='json'||mime==='application/json')return {kind:'puzzle'};
 if(/^image\//.test(mime))return {kind:'photo',mime};
 const extensions={jpg:'image/jpeg',jpeg:'image/jpeg',jfif:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',svg:'image/svg+xml',avif:'image/avif',heic:'image/heic',heif:'image/heif',tif:'image/tiff',tiff:'image/tiff'};
 if(Object.hasOwn(extensions,ext))return {kind:'photo',mime:extensions[ext]};
 if(/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(first))return {kind:'photo',mime:'image/svg+xml'};
 return {kind:'unknown'};
}
