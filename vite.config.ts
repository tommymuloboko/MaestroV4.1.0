import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

const projectRequire=createRequire(import.meta.url)
const demoBuilder=projectRequire.resolve('./scripts/build-training.cjs')
const buildDemo=():Promise<string>=>projectRequire(demoBuilder)()

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), {
    name: 'offline-demo',
    configureServer(server) {
      let html:Promise<string>|undefined
      // Keep an open development session in sync with the offline loader and the printable guide.
      delete projectRequire.cache[demoBuilder]
      server.watcher.on('change',file=>{
        const normalized=file.replaceAll('\\','/')
        if(normalized.endsWith('/scripts/build-training.cjs')){
          delete projectRequire.cache[demoBuilder]
          html=undefined
        } else if(normalized.includes('/src/') || normalized.endsWith('/docs/Maestro-Station-User-Manual.pdf'))html=undefined
      })
      server.middlewares.use('/station-demo.html',async (_req,res,next)=>{
        try {
          res.setHeader('Content-Type','text/html; charset=utf-8')
          res.setHeader('Cache-Control','no-store')
          res.end(await (html??=buildDemo()))
        } catch(error){html=undefined;next(error)}
      })
    },
    async generateBundle() {
      this.emitFile({type:'asset',fileName:'station-demo.html',source:await buildDemo()})
    },
  }, {
    name: 'maestro-desktop-project',
    configureServer(server) {
      const project = createHash('sha256').update(path.resolve(__dirname)).digest('hex')
      server.middlewares.use('/__maestro_project', (_req, res) => {
        res.setHeader('Cache-Control', 'no-store')
        res.end(project)
      })
    },
  }],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },

  // Use relative paths so Electron can load from file://
  base: './',

  // Only scan the app entry for dependencies (not release/ or test pages)
  optimizeDeps: {
    entries: ['index.html'],
  },

  build: {
    // Output dir (loaded by Electron main process in prod)
    outDir: 'dist',
    emptyOutDir: true,
    // echarts core is ~600 kB even when tree-shaken to the charts we use;
    // it is already isolated in its own chunk, loaded from local disk.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // Split large third-party libraries into their own chunks so the
        // app bundle stays small and vendors cache independently.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('echarts') || id.includes('zrender')) return 'vendor-echarts';
          if (id.includes('@tabler/icons')) return 'vendor-icons';
          if (id.includes('@mantine') || id.includes('@floating-ui')) return 'vendor-mantine';
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          return 'vendor';
        },
      },
    },
  },

  server: {
    // Fixed port so Electron dev:electron can find it
    port: 5173,
    strictPort: true,
    // electron-builder writes and locks files here; watching it crashes the dev server mid-build
    watch: { ignored: ['**/release/**'] },
    proxy: {
      '/api': {
        target: 'http://localhost:3008',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3008',
        ws: true,
      },
    },
  },
})
