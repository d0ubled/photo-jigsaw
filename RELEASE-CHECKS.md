import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {geometry} from '../engine.mjs';
const require=createRequire(import.meta.url);
const {chromium,webkit,devices}=require('playwright');
const root=resolve('dist'),types={'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{let path=new URL(req.url,'http://localhost').pathname;if(path==='/')path='/index.html';const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error();const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.slice(path.lastIndexOf('.'))]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const external='https://images.example.com/public-demo.svg';
const getDB=page=>page.evaluate(()=>new Promise((res,rej)=>{const q=indexedDB.open('photo-jigsaw-v1',1);q.onsuccess=()=>{const db=q.result,r=db.transaction('puzzles').objectStore('puzzles').getAll();r.onsuccess=()=>{res(r.result.map(({photo,...p})=>({...p,photoSize:photo.size})));db.close()};r.onerror=()=>rej(r.error)};q.onerror=()=>rej(q.error)}));
async function waitSaved(page){await page.waitForFunction(()=>document.getElementById('save-state').textContent==='Saved locally');}
async function tapPlacement(page,count,method='tap',touch=true){
 const b=page.locator('#tray .piece').first();await b.scrollIntoViewIfNeeded();const id=Number(await b.getAttribute('data-piece'));const list=await getDB(page);const current=await page.locator('.saved-card[aria-current=true]').getAttribute('data-id');const solve=list.find(p=>p.id===current).solve;const p=geometry(count,solve.seed)[id];const box=await page.locator('#board svg').boundingBox();const x=box.x+p.cx/960*box.width,y=box.y+p.cy/720*box.height;
 assert(x>=0&&y>=0&&y<(await page.viewportSize()).height,'target visible on phone');
 if(method==='drag'){const start=await b.boundingBox();await page.mouse.move(start.x+start.width/2,start.y+start.height/2);await page.mouse.down();await page.mouse.move(x,y,{steps:10});await page.mouse.up();}
 else if(touch){await b.tap();await page.touchscreen.tap(x,y)}else{await b.click();await page.mouse.click(x,y)}
 await waitSaved(page);const record=(await getDB(page)).find(p=>p.id===current);assert(record.solve.placed.includes(id),'piece committed');assert.equal(record.solve.moves.at(-1).method,method);return record;
}
async function scenario(browser,device,label){
 const context=await browser.newContext({...device,acceptDownloads:true});await context.route(external,r=>r.fulfill({status:200,contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:require('node:fs').readFileSync('dist/demo.svg')}));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.locator('#demo').tap();await page.locator('#game').waitFor();await waitSaved(page);
 assert.equal(await page.locator('#tray .piece').count(),12);
 let p=await tapPlacement(page,12);
 const original=p.id;assert.equal(p.solve.moves.length,1);await page.reload();await waitSaved(page);assert.equal(await page.locator('#progress-label').textContent(),'1 of 12 pieces');
 await tapPlacement(page,12,'drag',false);
 // Replay is read-only, including stepping, seeking and autoplay.
 const beforeReplay=(await getDB(page)).find(q=>q.id===original).solve;
 await page.locator('#replay-open').tap();await page.locator('#replay-dialog').waitFor();
 assert.match(await page.locator('#replay-status').textContent(),/Move 0 of 2/);
 await page.locator('#replay-next').tap();assert.equal(await page.locator('#replay-board .placed').count(),1);
 assert.equal(await page.locator('#board .placed').count(),2);
 await page.locator('#replay-seek').press('End');assert.equal(await page.locator('#replay-board .placed').count(),2);
 await page.locator('#replay-speed').selectOption('4');await page.locator('#replay-play').tap();
 await page.waitForFunction(()=>document.getElementById('replay-play').textContent==='Replay again');
 await page.locator('#replay-close').tap();
 assert.deepEqual((await getDB(page)).find(q=>q.id===original).solve,beforeReplay);

 await page.screenshot({path:'tests/'+label+'-phone.png',fullPage:false});
 await page.locator('#new-toggle').tap();await page.locator('input[value="48"] + span').tap();await page.locator('#upload').setInputFiles({name:'test-photo.svg',mimeType:'image/svg+xml',buffer:await readFile('dist/demo.svg')});await page.waitForFunction(()=>document.getElementById('progress-label').textContent==='0 of 48 pieces');await waitSaved(page);
 assert.equal(await page.locator('#tray-page').textContent(),'Page 1 / 4');await page.locator('#tray-next').tap();assert.equal(await page.locator('#tray-page').textContent(),'Page 2 / 4');const upload=await tapPlacement(page,48);assert.equal(upload.solve.moves.length,1);
 await page.locator('.saved-card[data-id="'+original+'"]').tap();assert.equal(await page.locator('#progress-label').textContent(),'2 of 12 pieces');await page.reload();await waitSaved(page);assert.equal(await page.locator('#progress-label').textContent(),'2 of 12 pieces');
 await page.locator('.saved-card[data-id="'+upload.id+'"]').tap();assert.equal(await page.locator('#progress-label').textContent(),'1 of 48 pieces');
 await page.locator('#actions').tap();await page.locator('#rename').tap();await page.locator('#new-name').fill('My upload');await page.locator('#rename-dialog button[value=yes]').tap();await waitSaved(page);assert.equal(await page.locator('#puzzle-name').textContent(),'My upload');
 await page.locator('#export').tap();const downloadPromise=page.waitForEvent('download');await page.locator('#export-dialog button[value=export]').tap();const download=await downloadPromise;const path=await download.path();
 const exported=JSON.parse(await readFile(path,'utf8'));assert.equal(exported.solve.moves.length,1);assert.equal(exported.solve.initialTray.length,48);
 await page.locator('#import').setInputFiles(path);await page.waitForFunction(()=>document.querySelectorAll('.saved-card').length===3);await waitSaved(page);
 const imported=(await getDB(page)).find(q=>q.id!==upload.id&&q.name==='My upload');assert.deepEqual(imported.solve,upload.solve);
 await page.locator('#actions').tap();await page.locator('#restart').tap();await page.locator('#confirm-button').tap();await waitSaved(page);
 let r=(await getDB(page)).find(q=>q.id===imported.id);assert.equal(r.solve.moves.length,0);assert.deepEqual(r.history[0].moves,upload.solve.moves);
 await page.reload();await waitSaved(page);await page.locator('#replay-open').tap();
 assert.match(await page.locator('#replay-solve option:checked').textContent(),/Archived solve/);
 await page.locator('#replay-seek').press('End');assert.equal(await page.locator('#replay-board .placed').count(),1);
 assert.equal(await page.locator('#board .placed').count(),0);await page.locator('#replay-close').tap();

 await page.locator('#actions').tap();await page.locator('#delete').tap();await page.locator('#confirm-button').tap();await page.waitForFunction(()=>document.querySelectorAll('.saved-card').length===2);
 await page.locator('#new-toggle').tap();await page.locator('input[value="24"] + span').tap();await page.locator('#image-url').fill(external);await page.locator('#url-form button').tap();await page.waitForFunction(()=>document.getElementById('progress-label').textContent==='0 of 24 pieces');await waitSaved(page);
 const shared=(await getDB(page)).find(q=>q.publicImage===external);
 const {shareHash}=await import('../engine.mjs');const url=base+'/'+shareHash(external,24,shared.solve.seed);
 const fresh=await browser.newContext(device);await fresh.route(external,r=>r.fulfill({status:200,contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:require('node:fs').readFileSync('dist/demo.svg')}));
 const page2=await fresh.newPage();await page2.goto(url);await page2.waitForFunction(()=>document.getElementById('progress-label').textContent==='0 of 24 pieces');await waitSaved(page2);
 const opened=(await getDB(page2))[0];assert.equal(opened.count,24);assert.deepEqual(opened.solve.initialTray,shared.solve.initialTray);assert.equal(opened.solve.moves.length,0);
 // Large mode: filter edge pieces, jump pages, place and save both puzzles.
 for(const count of [250,500]){
  await page.locator('#new-toggle').tap();await page.locator('input[value="'+count+'"] + span').tap();
  await page.locator('#demo').tap();await page.waitForFunction(n=>document.querySelector('#progress-label').textContent===`0 of ${n} pieces`,count);await waitSaved(page);
  assert.equal(await page.locator('#board .slot').count(),count);
  await page.locator('#tray-filter').selectOption('edge');assert.equal(await page.locator('#filtered-count').textContent(),count===250?'66 shown':'86 shown');
  await page.locator('#page-jump').selectOption('3');assert.equal(await page.locator('#page-jump').inputValue(),'3');
  await page.locator('#zoom-in').tap();await page.locator('#zoom-in').tap();await page.locator('#zoom-in').tap();
  assert.equal(await page.locator('#zoom-level').textContent(),'400%');
  assert(await page.locator('#board').evaluate(e=>e.scrollWidth>e.clientWidth&&e.scrollHeight>e.clientHeight));
  await page.locator('#zoom-fit').tap();assert.equal(await page.locator('#zoom-level').textContent(),'100%');
  const large=await tapPlacement(page,count);assert.equal(large.solve.moves.length,1);
  await page.reload();await waitSaved(page);assert.equal(await page.locator('#progress-label').textContent(),`1 of ${count} pieces`);
  await page.locator('#replay-open').tap();await page.locator('#replay-seek').press('End');assert.equal(await page.locator('#replay-board .placed').count(),1);
  await page.locator('#replay-close').tap();
 }
 assert.deepEqual(errors,[]);await fresh.close();await context.close();console.log(label+': demo, touch tap, mouse drag, upload, paging, independent resume, log, rename, export/import, restart, delete, fresh share PASS');
}
let failed=false;
try{const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});try{await scenario(browser,devices['Pixel 7'],'android-chromium')}finally{await browser.close()}}catch(e){console.error(e);failed=true}
try{const browser=await webkit.launch();try{await scenario(browser,devices['iPhone 13'],'iphone-webkit')}finally{await browser.close()}}catch(e){console.error('WebKit unavailable or test failed:',e.message)}
server.close();if(failed)process.exitCode=1;

## v1.2.1 cache compatibility patch

Live v1.2 HTML loaded in an existing browser while its unversioned script was still cached from v1.0. Added versioned CSS, app and module URLs so a refreshed HTML document loads matching assets without clearing IndexedDB. No schema changes.

## v1.2.2 photo import fix (2026-12-28)

- PASS: 15 Node tests, including JPEG/PNG/WebP/HEIC/AVIF identification, absent or generic Android-style MIME, .jigsaw/JSON backup detection, and unsupported-file routing.
- PASS in 390×844 Chromium preview using synthetic photos: a real JPEG with no extension and application/octet-stream reached the new photo difficulty dialog when selected via the import input, created and persisted 48 pieces; normal JPG with blank MIME also worked through Upload photo. An existing-format .jigsaw backup with generic MIME restored 1/24 and Replay. Unsupported file and synthetic undecodable HEIC showed specific actionable messages without altering the saved puzzle. Reload and switch verified both imported puzzle and photo.
- No actual Samsung device or family photo tested. Native Android Gallery picker and valid HEIC decoding remain device/browser-dependent. Temporary QA fixtures not deployed.

## v1.2.3 — local HEIC/HEIF conversion
- Actual synthetic HEVC still-image fixture (320 × 240, generated four-color quadrants, no personal photo) decoded by the pinned, unmodified libheif-js 1.23.7 WebAssembly module. The Node test verifies dimensions, pixel colors and damaged-file rejection. All 16 core tests passed; production build passed.
- Chromium at a 390 × 844 iframe: generic-MIME, extensionless HEIC selected from collection accepted, 48-piece puzzle created, reference looked correct; HEIF-named file through upload created a 12-piece puzzle; malformed HEIC gave actionable recovery without overwriting any puzzle. Reload/switch retained both new puzzles, prior 1/24 solve, and replay. Demo still works.
- Only the local decoder module/build assets are downloaded; the image bytes stay on device. Native HEIC decode attempted first; local worker fallback runs only when needed. Fallback bounds images to 32 MP and 30 MB input; malformed or unsupported files get JPEG/screenshot guidance.
- Physical Samsung/Android and iPhone device tests remain unverified; browser checks used Chromium, not an actual phone.
