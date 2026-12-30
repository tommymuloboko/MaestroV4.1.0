// Files remain on the current device. Keep the binary outside the frequently loaded stock book.
export function storeRequestFile(id:string,file?:File,demo=false,onlyNew=false):Promise<File|undefined>{
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open(demo?'maestro-demo-attachments':'maestro-requisition-attachments',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('files')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result
   const tx=db.transaction('files',file?'readwrite':'readonly')
   const files=tx.objectStore('files')
   const operation=file?(onlyNew?files.add(file,id):files.put(file,id)):files.get(id)
   tx.oncomplete=()=>{db.close();resolve(file?undefined:operation.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}

export function requestFile(id:string,file?:File,onlyNew=false){
 if(parent===window)return storeRequestFile(id,file,false,onlyNew)
 // The embedded training frame has no IndexedDB access. Only the demo store is exposed.
 return new Promise<File|undefined>((resolve,reject)=>{
  const pair=new MessageChannel()
  const timeout=setTimeout(()=>{pair.port1.close();reject(Error('Attachment storage unavailable.'))},10000)
  pair.port1.onmessage=({data})=>{
   clearTimeout(timeout)
   pair.port1.close()
   if(data.error)reject(Error(data.error))
   else resolve(data.file)
  }
  parent.postMessage({type:'demo-requisition-file',id,file,onlyNew},'*',[pair.port2])
 })
}
