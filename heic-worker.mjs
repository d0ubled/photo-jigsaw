import {decodeHeic} from './heic.mjs?v=1.2.3';
self.onmessage=async({data})=>{
 try{
  const image=await decodeHeic(new Uint8Array(data));
  // Transfer decoded pixels rather than copying them, then let the caller
  // terminate this worker and reclaim the decoder's WebAssembly heap.
  self.postMessage(image,[image.data.buffer]);
 }catch(e){self.postMessage({error:e?.message||'HEIC decoding failed.'});}
};
