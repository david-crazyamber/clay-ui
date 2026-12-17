import { fileURLToPath, URL } from 'node:url';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vite';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  publicDir: 'examples/shared/public',
  plugins: [
    visualizer({
      filename: 'dist-claygl/stats.html',
      open: false,
      gzipSize: true,
      brotliSize: true,
      title: 'NDUI ClayGL build stats'
    })
  ],
  build: {
    outDir: 'dist-claygl',
    emptyOutDir: true,
    assetsDir: 'bundles',
    rollupOptions: {
      input: {
        claygl: r('./examples/h5-claygl/index.html')
      },
      treeshake: {
        moduleSideEffects: false
      },
      experimental: { chunkOptimization: false },
      output: {
        strictExecutionOrder: true,
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'claygl', test: /packages[\\/]render-claygl[\\/]vendor[\\/]source[\\/]/, priority: 30 },
            { name: 'ndui-render-claygl', test: /packages[\\/]render-claygl[\\/]/, priority: 20 },
            { name: 'ndui-core', test: /packages[\\/]core[\\/]/, priority: 20 },
            { name: 'ndui-markup', test: /packages[\\/]markup[\\/]/, priority: 20 },
            { name: 'ndui-layout-flex', test: /packages[\\/]layout-flex[\\/]/, priority: 20 },
            { name: 'ndui-glue', test: /packages[\\/]glue[\\/]/, priority: 20 },
            { name: 'ndui-text-canvas', test: /packages[\\/]text-canvas[\\/]/, priority: 20 },
            { name: 'ndui-input-dom', test: /packages[\\/]input-dom[\\/]/, priority: 20 },
            { name: 'app-business', test: /examples[\\/]shared[\\/]demo/, priority: 20 },
            { name: 'vendor', test: /node_modules/, priority: 1 }
          ]
        },
        entryFileNames: 'bundles/[name]-[hash].js',
        chunkFileNames: 'bundles/[name]-[hash].js'
      }
    }
  }
});
