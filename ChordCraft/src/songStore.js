// Existing ideas stay readable in localStorage. Image-heavy songs use IndexedDB.
async function songs(mode, operation) {
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('chordcraft-songs',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('songs',{keyPath:'name'});
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction('songs',mode);
  const request=operation(transaction.objectStore('songs'));
  transaction.oncomplete=()=>{db.close();resolve(request.result)};
  transaction.onabort=()=>{db.close();reject(transaction.error)};
 });
}
export const readSongs=()=>songs('readonly',store=>store.getAll());
export const writeSong=song=>songs('readwrite',store=>store.put(song));
export const deleteSong=name=>songs('readwrite',store=>store.delete(name));
