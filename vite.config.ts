import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  publicDir: 'examples/shared/public',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false
  },
  build: {
    outDir: 'dist-examples',
    emptyOutDir: true,
    assetsDir: 'bundles',
    rollupOptions: {
      input: {
        webgl: r('./examples/h5-webgl/index.html'),
        claygl: r('./examples/h5-claygl/index.html')
      }
    }
  }
});
