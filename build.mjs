import {mkdir,copyFile,rm,cp} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist');
for(const file of ['index.html','style.css','app.mjs','engine.mjs','db.mjs','heic.mjs','heic-worker.mjs','demo.svg','.nojekyll'])await copyFile(file,'dist/'+file);
await cp('vendor','dist/vendor',{recursive:true});
console.log('Production build ready in dist/');
