import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'path'
import { createHash } from 'node:crypto'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), {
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
