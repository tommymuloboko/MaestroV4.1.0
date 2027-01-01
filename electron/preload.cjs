/**
 * Maestro-Lite - Electron Preload Script
 *
 * Exposes a safe, typed bridge between the Electron main process
 * and the React renderer process via contextBridge.
 *
 * The renderer accesses these via window.electronAPI.*
 */

const { contextBridge, ipcRenderer } = require('electron');
const change=process.argv.find(value=>value.startsWith('--maestro-switch='));
if(change&&process.isMainFrame&&sessionStorage.getItem('maestro-switch')!==change){
  for(const name of ['access_token','refresh_token','token_expires','station_id','user'])localStorage.removeItem('maestro_'+name);
  sessionStorage.setItem('maestro-switch',change);
}

contextBridge.exposeInMainWorld('electronAPI', {
  listSites:()=>ipcRenderer.invoke('sites:list'),
  saveSites:(settings,key)=>ipcRenderer.invoke('sites:save',settings,key),
  switchSite:id=>ipcRenderer.invoke('sites:switch',id),
  stationAddress: legacy=>ipcRenderer.sendSync('station:read',legacy),
  openSupportSetup: session=>ipcRenderer.invoke('support:open',session),
  unlockStation: password=>ipcRenderer.invoke('station:unlock',password),
  saveStation: (address,key)=>ipcRenderer.invoke('station:save',address,key),
  lockStation: ()=>ipcRenderer.send('station:lock'),
  // ─── App info ───
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getName: () => ipcRenderer.invoke('app:getName'),
  getPlatform: () => ipcRenderer.invoke('app:getPlatform'),
  isDev: () => ipcRenderer.invoke('app:isDev'),
  getPath: (name) => ipcRenderer.invoke('app:getPath', name),

  // ─── Window controls (for custom titlebar if needed) ───
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),

  // ─── Print ───
  printHtml: (html) => ipcRenderer.invoke('print:html', html),

  // ─── Event listeners ───
  onMaximizeChange: (callback) => {
    const handler = (_event, value) => callback(value);
    ipcRenderer.on('window:maximized-changed', handler);
    return () => ipcRenderer.removeListener('window:maximized-changed', handler);
  },
});
