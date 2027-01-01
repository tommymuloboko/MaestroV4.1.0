/**
 * Type declarations for the Electron preload bridge.
 * Accessible in the renderer as window.electronAPI
 */

export type SiteProfile={id:string;name:string;address:string};
export type SiteSettings={list:SiteProfile[];active:string;defaultId:string};
export interface ElectronAPI {
  listSites:()=>Promise<SiteSettings>;
  saveSites:(settings:SiteSettings,key:string)=>Promise<boolean>;
  switchSite:(id:string)=>Promise<boolean>;
  stationAddress: (legacy:string|null)=>string|null;
  openSupportSetup?: (session?:{token:string;station:string;legacy:boolean})=>Promise<boolean|'reset'>;
  unlockStation: (password:string)=>Promise<{key?:string;error?:string}>;
  saveStation: (address:string,key:string)=>Promise<boolean>;
  lockStation: ()=>void;
  // App info
  getVersion: () => Promise<string>;
  getName: () => Promise<string>;
  getPlatform: () => Promise<NodeJS.Platform>;
  isDev: () => Promise<boolean>;
  getPath: (name: 'userData' | 'documents' | 'desktop' | 'temp' | 'logs') => Promise<string>;

  // Window controls
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;

  // Print
  printHtml: (html: string) => Promise<boolean>;

  // Events
  onMaximizeChange: (callback: (maximized: boolean) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
