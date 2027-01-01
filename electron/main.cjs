/**
 * Maestro-Lite - Electron Main Process
 *
 * This is the entry point for the Electron desktop app.
 * In development it loads from the Vite dev server (localhost:5173).
 * In production it loads the built files from the dist/ folder.
 */

const { app, BrowserWindow, Menu, shell, ipcMain, screen, session } = require('electron');
const path = require('path');

// ─── Workaround: suppress GPU shader disk-cache errors on some Windows machines ───
// Only disable the shader cache - NOT the full GPU. Disabling the GPU causes
// software rendering which breaks input hit-boxes in modal overlays on many machines.
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-software-rasterizer');

// ─── Environment ──────────────────────────────────────────────
const isDev = !app.isPackaged;
const preview = isDev && process.argv.includes('--maestro-preview');
const DEV_URL = preview ? 'http://localhost:5174' : 'http://localhost:5173';
// Both development ports use the same desktop station settings and single-instance lock.

/** @type {BrowserWindow | null} */
let mainWindow = null;
let setupWindow;
let recoverySession;
let support;
let activeSite='primary';
let switching=false;
function profiles(){
  const {list,defaultId}=support.sites();
  return {list,defaultId,active:activeSite};
}
ipcMain.handle('sites:list',event=>trusted(event,mainWindow)?profiles():null);
ipcMain.handle('sites:save',(event,input,key)=>trusted(event,mainWindow)&&!switching&&support.manage(input,key,activeSite));
ipcMain.handle('sites:switch',(event,id)=>{
  if(!trusted(event,mainWindow)||switching||(setupWindow&&!setupWindow.isDestroyed())||id===activeSite||!profiles().list.some(s=>s.id===id))return false;
  switching=true;
  support.lock();
  const old=mainWindow;
  activeSite=id;
  createWindow(true);
  old.destroy();
  switching=false;
  return true;
});
function showSupportSetup() {
  if (setupWindow && !setupWindow.isDestroyed()) return setupWindow.focus();
  setupWindow = new BrowserWindow({
    width:500,height:680,parent:mainWindow,modal:true,autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'support-preload.cjs'),contextIsolation:true,sandbox:true},
  });
  setupWindow.once('closed',()=>{recoverySession=undefined;});
  setupWindow.webContents.on('will-navigate',event=>event.preventDefault());
  setupWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  return setupWindow.loadFile(path.join(__dirname,'support-setup.html'));
}
function trusted(event,win) {
  if (!win || win.isDestroyed() || event.sender!==win.webContents || event.senderFrame!==win.webContents.mainFrame) return false;
  const url=new URL(event.senderFrame.url);
  if(win===mainWindow && isDev) return url.origin===DEV_URL && url.pathname==='/';
  const file=win===mainWindow ? path.join(__dirname,'..','dist','index.html') : path.join(__dirname,'support-setup.html');
  return url.protocol==='file:' && require('node:url').fileURLToPath(url)===file;
}
ipcMain.on('station:read',(event,legacy)=>{
  try {event.returnValue=trusted(event,mainWindow)?(activeSite==='primary'?support.address(legacy):profiles().list.find(s=>s.id===activeSite)?.address??null):null;}
  catch {event.returnValue=null;}
});
ipcMain.handle('station:unlock',(event,password)=>trusted(event,mainWindow)?support.unlock(password):{error:'Access denied'});
ipcMain.handle('station:save',(event,value,key)=>trusted(event,mainWindow)&&activeSite==='primary'&&support.save(value,key));
ipcMain.on('station:lock',event=>{if(trusted(event,mainWindow)) support.lock();});
ipcMain.handle('support:open',async (event,session)=>{
  if(!trusted(event,mainWindow)||activeSite!=='primary')return false;
  const route=new URL(event.senderFrame.url).hash.split('?')[0];
  const fromLogin=route==='#/login'&&!session;
  if(fromLogin?!support.configured():route!=='#/admin')return false;
  if(setupWindow&&!setupWindow.isDestroyed()){setupWindow.focus();return true;}
  if(!fromLogin&&(!session?.token||session.token==='demo'||!session.station))return false;
  const context=fromLogin?{fromLogin,route,reset:false}:{route,token:session.token,station:session.station,legacy:session.legacy===true,reset:false};
  if(fromLogin)context.recoveryAddress=support.recoveryAddress(context);
  recoverySession=context;
  await showSupportSetup();
  if(setupWindow.isDestroyed())return true;
  return new Promise(resolve=>setupWindow.once('closed',()=>resolve(context.reset?'reset':true)));
});
function recoveryAllowed(event,context){
  return !!context&&context===recoverySession&&!context.reset&&trusted(event,setupWindow)&&
    mainWindow&&!mainWindow.isDestroyed()&&new URL(mainWindow.webContents.getURL()).hash.split('?')[0]===context.route;
}
ipcMain.handle('support:can-recover',event=>recoveryAllowed(event,recoverySession)?(recoverySession.fromLogin?{login:true,address:recoverySession.recoveryAddress}:true):false);
ipcMain.handle('support:recover',async(event,username,password,next)=>{
  const context=recoverySession;
  if(!recoveryAllowed(event,context))return {error:'Reopen password settings.'};
  const result=await support.recover(context,username,password,next,()=>recoveryAllowed(event,context));
  if(result.saved)context.reset=true;
  return result;
});
ipcMain.handle('support:configured',event=>trusted(event,setupWindow)&&support.configured());
ipcMain.handle('support:setup',(event,old,next)=>trusted(event,setupWindow)?support.setup(old,next):{error:'Access denied'});

// ─── Single instance lock ─────────────────────────────────────
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event,args) => {
    if (mainWindow && args.includes('--setup-support')) return showSupportSetup();
    // Someone tried to open a second instance - focus existing window
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// ─── Create the main window ──────────────────────────────────
function createWindow(fresh=false) {
  const siteSession=activeSite==='primary'?session.defaultSession:session.fromPartition('persist:maestro-'+activeSite);
  configureNetwork(siteSession);
  // Remove default menu in production to prevent DevTools access
  if (!isDev) {
    Menu.setApplicationMenu(null);
  }

  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: Math.min(1440, width),
    height: Math.min(900, height),
    minWidth: 1024,
    minHeight: 680,
    title: 'Maestro-Lite',
    icon: isDev
      ? path.join(__dirname, '..', 'build', 'icon.ico')
      : path.join(path.dirname(app.getPath('exe')), 'icon.ico'),
    backgroundColor: '#f1f3f5', // light theme bg - avoids white flash
    show: false, // show when ready to prevent flicker
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      session:siteSession,
      additionalArguments:fresh?['--maestro-switch='+Date.now()]:[],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  mainWindow.webContents.on('did-start-navigation',(_e,_url,inPlace,main)=>{if(main&&!inPlace)support.lock();});
  if(process.argv.includes('--setup-support')) mainWindow.webContents.once('did-finish-load',showSupportSetup);

  // Disable DevTools in production
  if (!isDev) {
    // 1. Force-close DevTools if opened by any means (programmatic, extensions, etc.)
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools();
    });

    // 2. Block keyboard shortcuts: F12, Ctrl+Shift+I/J/C
    mainWindow.webContents.on('before-input-event', (_event, input) => {
      if (
        input.key === 'F12' ||
        (input.control && input.shift && ['I', 'J', 'C'].includes(input.key.toUpperCase()))
      ) {
        _event.preventDefault();
      }
    });

    // 3. Disable right-click context menu (prevents "Inspect Element")
    mainWindow.webContents.on('context-menu', (e) => {
      e.preventDefault();
    });
  }

  // Forward renderer console messages to terminal in dev (helps diagnose white-screen)
  if (isDev) {
    mainWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
      const tag = ['LOG', 'WARN', 'ERROR', 'DEBUG'][level] ?? 'LOG';
      console.log(`[Renderer ${tag}] ${message} (${sourceId}:${line})`);
    });
    mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error(`[Renderer] did-fail-load: ${code} ${desc}`);
    });
  }

  // Show when content is painted (avoids blank window flash)
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) {
      mainWindow.webContents.openDevTools({ mode: 'bottom' });
    }
  });

  // Load the app
  if (isDev) {
    // A different checkout may already be using the development port.
    const project = require('node:crypto').createHash('sha256').update(path.resolve(__dirname, '..')).digest('hex');
    fetch(DEV_URL + '/__maestro_project', {signal: AbortSignal.timeout(5000)})
      .then(async response => {
        if (!response.ok || await response.text() !== project) throw Error('Project mismatch');
        if (preview) {
          mainWindow.on('page-title-updated', event => event.preventDefault());
          mainWindow.setTitle('MaestroV4.1.0 - Station Shifts preview');
        }
        return mainWindow.loadURL(preview ? DEV_URL + '/#/station-shifts' : DEV_URL);
      })
      .catch(() => {
        require('electron').dialog.showErrorBox('Maestro development server',
          'This project is not running on ' + DEV_URL + '. Check for another Maestro checkout on that port, then run npm run dev:electron in ' + app.getAppPath());
        app.quit();
      });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  // Open external links in the OS browser, not in Electron
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const owner=mainWindow;
  mainWindow.on('closed', () => {
    if(mainWindow===owner)mainWindow = null;
  });
}

// ─── IPC Handlers ─────────────────────────────────────────────
// Expose safe APIs to the renderer via preload

ipcMain.handle('app:getVersion', () => app.getVersion());
ipcMain.handle('app:getName', () => app.getName());
ipcMain.handle('app:getPlatform', () => process.platform);
ipcMain.handle('app:isDev', () => isDev);

ipcMain.handle('app:getPath', (_event, name) => {
  const allowed = ['userData', 'documents', 'desktop', 'temp', 'logs'];
  if (!allowed.includes(name)) {
    throw new Error(`Access to path "${name}" is not allowed`);
  }
  return app.getPath(name);
});

// ─── Print handler ─────────────────────────────────────────
ipcMain.handle('print:html', async (_event, html) => {
  const fs = require('fs');
  const os = require('os');

  return new Promise((resolve, reject) => {
    // Write to a temp file - more reliable than data: URLs for large HTML content
    const tmpFile = path.join(os.tmpdir(), `maestro-print-${Date.now()}.html`);
    try {
      fs.writeFileSync(tmpFile, html, 'utf-8');
    } catch (err) {
      return reject(new Error(`Could not write print file: ${err.message}`));
    }

    const cleanup = () => {
      try { fs.unlinkSync(tmpFile); } catch {}
    };

    const printWin = new BrowserWindow({
      width: 900,
      height: 1200,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
      },
    });

    printWin.loadFile(tmpFile);

    printWin.webContents.once('did-finish-load', () => {
      printWin.webContents.print(
        { silent: false, printBackground: true, color: true },
        (success, errorType) => {
          printWin.close();
          cleanup();
          // 'cancelled' means the user closed the dialog - not an error
          if (success || errorType === 'cancelled') {
            resolve(success);
          } else {
            reject(new Error(errorType ?? 'Print failed'));
          }
        }
      );
    });

    printWin.webContents.once('did-fail-load', (_e, code, desc) => {
      printWin.close();
      cleanup();
      reject(new Error(`Failed to load print content: ${desc} (${code})`));
    });
  });
});

ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);

// ─── App lifecycle ────────────────────────────────────────────

app.whenReady().then(() => {
  support=require('./support.cjs').supportStore(app.getPath('userData'));
  activeSite=support.sites().defaultId;
  createWindow(support.sites().list.length>1);
});
function configureNetwork(siteSession){
  console.log('[Main] App ready, creating window...');

  // ─── Production CORS / null-origin fix ──────────────────────────────────
  //
  // WHY DEV WORKS AND PRODUCTION DOESN'T
  // ─────────────────────────────────────
  // In dev:electron, Electron loads from http://localhost:5173 (Vite dev server).
  // Every request carries:  Origin: http://localhost:5173
  // The backend accepts that origin and processes the request normally.
  //
  // In the built app, Electron loads from file://. Per the URL spec, file: pages
  // have an OPAQUE origin whose serialised value is the string "null". So every
  // request carries:  Origin: null
  //
  // This causes TWO separate failures:
  //
  // FAILURE A - Server-side 401 (the main symptom)
  //   Many Express CORS / auth middlewares see Origin: null and treat it as
  //   untrusted. They return 401 BEFORE even reading the Bearer token, which is
  //   why the token is valid but the call still fails.
  //   Fix: use onBeforeSendHeaders to replace "null" with "http://localhost:5173"
  //   (the same origin the backend already accepts in dev) before the request
  //   leaves the process. The server sees a recognised origin and proceeds.
  //
  // FAILURE B - Browser-side CORS block (secondary)
  //   Even if the server responds, Chromium's CORS check validates
  //   Access-Control-Allow-Origin against the document origin (null).
  //   "ACAO: *" does not always satisfy this check for opaque origins.
  //   Fix: use onHeadersReceived to force "ACAO: *" in every response so the
  //   browser always accepts it (spec-compliant for non-credentialed requests).
  //
  // Both fixes run only in production - dev already works without them.
  if (!isDev) {
    // Fix A: replace null origin on outgoing requests
    siteSession.webRequest.onBeforeSendHeaders(
      { urls: ['http://*/*', 'https://*/*'] },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        // Replace the null/missing Origin that file:// pages produce with the
        // same origin the backend accepts in development.
        if (!headers['Origin'] || headers['Origin'] === 'null') {
          headers['Origin'] = 'http://localhost:5173';
        }
        callback({ requestHeaders: headers });
      },
    );

    // Fix B: force permissive CORS headers on every response
    siteSession.webRequest.onHeadersReceived(
      { urls: ['http://*/*', 'https://*/*'] },
      (details, callback) => {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            // '*' is valid for non-credentialed requests (no credentials: 'include')
            // and allows the browser to accept responses regardless of origin.
            'Access-Control-Allow-Origin': ['*'],
            'Access-Control-Allow-Methods': ['GET, POST, PUT, DELETE, PATCH, OPTIONS'],
            'Access-Control-Allow-Headers': [
              'Authorization, Content-Type, Accept, X-Requested-With',
            ],
          },
        });
      },
    );
  }

}

app.on('window-all-closed', () => {
  // On macOS apps stay active until Cmd+Q, but Maestro is Windows-only
  app.quit();
});

app.on('activate', () => {
  // Re-create window on macOS dock click (defensive, mainly Windows app)
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
