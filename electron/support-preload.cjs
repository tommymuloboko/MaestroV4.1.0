const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('setup',{
  configured:()=>ipcRenderer.invoke('support:configured'),
  save:(old,next)=>ipcRenderer.invoke('support:setup',old,next),
});
