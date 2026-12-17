import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: [path.join(root, 'packages', 'render-claygl', 'vendor', 'source', 'entry.js')],
  bundle: true,
  format: 'esm',
  minify: true,
  treeShaking: true,
  outfile: path.join(root, 'packages', 'render-claygl', 'vendor', 'claygl.js'),
  logLevel: 'info'
});
