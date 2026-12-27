const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('setup',{
  canRecover:()=>ipcRenderer.invoke('support:can-recover'),
  recover:(name,password,next)=>ipcRenderer.invoke('support:recover',name,password,next),
  configured:()=>ipcRenderer.invoke('support:configured'),
  save:(old,next)=>ipcRenderer.invoke('support:setup',old,next),
});
