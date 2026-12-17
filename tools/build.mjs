import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const order = [
  'markup',
  'core',
  'layout-flex',
  'layout-taffy',
  'text-canvas',
  'render-webgl',
  'render-claygl',
  'input-dom',
  'input-minigame',
  'glue'
];

const tsc = path.join(root, 'node_modules', '.bin', 'tsc');
const only = process.argv.slice(2);

for (const name of order) {
  if (only.length && !only.includes(name)) continue;
  const dir = path.join(root, 'packages', name);
  if (!existsSync(path.join(dir, 'src', 'index.ts'))) continue;
  process.stdout.write(`building @ndui/${name} ... `);
  try {
    execFileSync(tsc, ['-p', dir], { cwd: root, stdio: 'pipe' });
    console.log('ok');
  } catch (error) {
    console.log('failed');
    process.stderr.write(String(error.stdout ?? '') + String(error.stderr ?? ''));
    process.exit(1);
  }
}
