import test from 'node:test';
import assert from 'node:assert/strict';
import {SIZES,geometry,shuffle,newSolve,commit,validateSolve,shareHash,parseShare,publicURL,replayFrame,replayDelay,isEdgePiece,availablePieces} from '../engine.mjs';
for(const n of [12,24,48,250,500]){
 test(n+' deterministic pieces and tray',()=>{const p=geometry(n,123);assert.equal(p.length,n);assert.deepEqual(geometry(n,123),p);assert.equal(new Set(p.map(x=>x.id)).size,n);assert.equal(new Set(shuffle(n,123)).size,n);assert.deepEqual(shuffle(n,123),shuffle(n,123));assert.notDeepEqual(shuffle(n,123),shuffle(n,456));assert.ok(p.every(x=>x.d.startsWith('M')&&x.d.endsWith('Z')));});
 test(n+' move reconstruction and validation',()=>{const s=newSolve(n,9,100);assert.equal(commit(s,2,n,'tap',200),true);assert.equal(commit(s,2,n,'drag',300),false);assert.equal(commit(s,n,n,'tap',400),false);assert.equal(commit(s,0,n,'drag',150),true);assert.deepEqual(s.moves.map(m=>m.elapsedMs),[100,100]);assert.deepEqual(validateSolve(s,n),s);assert.throws(()=>validateSolve({...s,placed:[0,2]},n));assert.throws(()=>validateSolve({...s,moves:s.moves.map(m=>({...m,seq:0}))},n));});
}
test('share URL round trip and safeguards',()=>{const image='https://example.com/a.jpg?size=large&x=1';assert.deepEqual(parseShare(shareHash(image,24,42)),{image,count:24,seed:42});assert.throws(()=>publicURL('http://example.com/a.jpg'));assert.throws(()=>publicURL('https://photos.app.goo.gl/abc'));assert.throws(()=>publicURL('https://www.icloud.com/photos/abc'));assert.throws(()=>publicURL('https://127.0.0.1/a.jpg'));assert.throws(()=>parseShare('#image=https://example.com/x&pieces=999&seed=10&v=1'));});

test('read-only replay reconstructs exact tray and ordered placements, clamps times and seek',()=>{
 const s=newSolve(12,91,100);commit(s,3,12,'tap',100);commit(s,11,12,'drag',100000);commit(s,0,12,'tap',100010);
 const before=structuredClone(s);
 assert.deepEqual(replayFrame(s,0).remaining,s.initialTray);assert.equal(replayFrame(s,0).next.pieceId,3);
 assert.deepEqual(replayFrame(s,2).placed,[3,11]);assert.deepEqual(replayFrame(s,2).remaining,s.initialTray.filter(x=>x!==3&&x!==11));
 assert.equal(replayFrame(s,2).elapsedMs,99900);assert.equal(replayFrame(s,2).last.pieceId,11);
 assert.deepEqual(replayFrame(s,100).placed,s.placed);assert.equal(replayFrame(s,-2).index,0);
 assert.equal(replayDelay(s,0),160);assert.equal(replayDelay(s,1),1100);assert.equal(replayDelay(s,1,4),275);assert.equal(replayDelay(s,3),0);
 assert.deepEqual(s,before);
});
test('replay works with archived and exported v1 solves without migration',()=>{
 const s=newSolve(48,5,100);commit(s,23,48,'drag',500);commit(s,5,48,'tap',5000);
 const archived=validateSolve(JSON.parse(JSON.stringify(s)),48),fresh=newSolve(48,5,6000);
 assert.deepEqual(replayFrame(archived,2).placed,[23,5]);assert.deepEqual(replayFrame(fresh,0).placed,[]);
 assert.equal(replayFrame(archived,2).remaining.length,46);assert.equal(replayFrame(fresh,0).remaining.length,48);
 assert.equal(replayDelay(fresh,0),0);
});

test('large puzzle edge filters and complete replay keep all stable IDs',()=>{
 for(const n of [250,500]){
  const s=newSolve(n,22,0);const [cols,rows]=SIZES[n];const edges=availablePieces(s,n,'edge'),inner=availablePieces(s,n,'inner');
  assert.equal(edges.length,cols*2+rows*2-4);assert.equal(edges.length+inner.length,n);
  assert.ok(edges.every(id=>isEdgePiece(n,id)));assert.ok(inner.every(id=>!isEdgePiece(n,id)));
  assert.deepEqual(availablePieces(s,n),s.initialTray);
  for(const id of s.initialTray)assert.equal(commit(s,id,n,'tap',id+1000),true);
  assert.equal(availablePieces(s,n).length,0);assert.equal(availablePieces(s,n,'edge').length,0);
  assert.deepEqual(validateSolve(s,n),s);assert.deepEqual(replayFrame(s,n).placed,s.placed);
  assert.equal(replayFrame(s,n).remaining.length,0);
  assert.deepEqual(parseShare(shareHash('https://example.com/photo.jpg',n,22)),{image:'https://example.com/photo.jpg',count:n,seed:22});
 }
});

test('Android photo selection distinguishes image signatures from puzzle backups',async()=>{
 const {classifyFile}=await import('../engine.mjs');
 const bytes=s=>new TextEncoder().encode(s);
 assert.deepEqual(classifyFile(new Uint8Array([255,216,255,224]),'image','application/octet-stream'),{kind:'photo',mime:'image/jpeg'});
 assert.deepEqual(classifyFile(new Uint8Array([137,80,78,71,13,10,26,10]),'photo.png',''),{kind:'photo',mime:'image/png'});
 assert.deepEqual(classifyFile(bytes('RIFF0000WEBP'),'untitled',''),{kind:'photo',mime:'image/webp'});
 assert.deepEqual(classifyFile(bytes('0000ftypheic0000mif1'),'photo',''),{kind:'photo',mime:'image/heic'});
 assert.deepEqual(classifyFile(bytes('0000ftypavif0000mif1'),'photo',''),{kind:'photo',mime:'image/avif'});
 assert.deepEqual(classifyFile(bytes('data'),'photo.HEIF','application/octet-stream'),{kind:'photo',mime:'image/heif'});
 assert.deepEqual(classifyFile(bytes('data'),'photo.JPG',''),{kind:'photo',mime:'image/jpeg'});
 assert.deepEqual(classifyFile(bytes('  {"format":"photo-jigsaw"}'),'untitled','application/octet-stream'),{kind:'puzzle'});
 assert.deepEqual(classifyFile(bytes('bad JSON'),'archive.jigsaw',''),{kind:'puzzle'});
 assert.deepEqual(classifyFile(bytes('hello'),'notes.txt','text/plain'),{kind:'unknown'});
});

test('bundled HEIC codec decodes an actual HEVC still photo locally',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {decodeHeic}=await import('../heic.mjs');
 const bytes=await readFile(new URL('./fixtures/color-quadrants.heic',import.meta.url));
 const {width,height,data}=await decodeHeic(bytes);
 assert.equal(width,320);assert.equal(height,240);assert.equal(data.length,width*height*4);
 const pixel=(x,y)=>Array.from(data.subarray((y*width+x)*4,(y*width+x)*4+4));
 assert.ok(pixel(40,40)[0]>180&&pixel(40,40)[1]<90);
 assert.ok(pixel(280,40)[1]>150&&pixel(280,40)[0]<90);
 assert.ok(pixel(40,200)[2]>150&&pixel(40,200)[0]<90);
 assert.ok(pixel(280,200)[0]>180&&pixel(280,200)[1]>150);
 assert.equal(pixel(40,40)[3],255);
 await assert.rejects(decodeHeic(new Uint8Array([0,0,0,0])));
});
