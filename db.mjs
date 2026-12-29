let dbPromise;
function db(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('photo-jigsaw-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('puzzles',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(Error('Storage is blocked by another tab. Close it and reload.'));
 });
 return dbPromise;
}
async function transact(mode,fn){
 const d=await db();
 return new Promise((resolve,reject)=>{
  const tx=d.transaction('puzzles',mode),store=tx.objectStore('puzzles');
  let value;const req=fn(store);req.onsuccess=()=>{value=req.result};
  tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction aborted'));
 });
}
export const all=()=>transact('readonly',s=>s.getAll());
export const save=p=>transact('readwrite',s=>s.put(p));
export const remove=id=>transact('readwrite',s=>s.delete(id));
