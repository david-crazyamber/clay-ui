import { execFileSync } from 'node:child_process';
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
const dryRun = process.argv.includes('--dry-run');

for (const name of order) {
  const cwd = path.join(root, 'packages', name);
  console.log(`publishing @ndui/${name}${dryRun ? ' (dry run)' : ''} ...`);
  execFileSync('npm', ['publish', '--access', 'public', ...(dryRun ? ['--dry-run'] : [])], {
    cwd,
    stdio: 'inherit'
  });
}
