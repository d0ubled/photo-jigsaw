// Unmodified LGPL libheif WASM distribution is vendored from libheif-js.
import createLibheif from './vendor/libheif-1.23.7.mjs';
export const MAX_PIXELS = 32_000_000;
export async function decodeHeic(bytes){
 const lib=await createLibheif(),decoder=new lib.HeifDecoder();
 let images=[];
 try{
  images=decoder.decode(bytes);
  if(!Array.isArray(images)||!images.length)throw Error('HEIC file contains no readable image.');
  const image=images.find(i=>i.is_primary())||images[0];
  const width=image.get_width(),height=image.get_height();
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>MAX_PIXELS)
   throw Error('This HEIC photo is too large or has invalid dimensions. Choose a smaller photo.');
  const result=await new Promise((resolve,reject)=>{
   image.display({width,height,data:new Uint8ClampedArray(width*height*4)},d=>d?resolve(d):reject(Error('HEIC decoding failed.')));
  });
  return {width,height,data:result.data};
 }finally{for(const image of images||[])image.free();}
}
