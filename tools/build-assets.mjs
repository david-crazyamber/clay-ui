import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svgDir = path.join(root, 'examples', 'shared', 'svg');
const outDir = path.join(root, 'examples', 'shared', 'public', 'assets');

mkdirSync(outDir, { recursive: true });

let count = 0;
for (const file of readdirSync(svgDir).filter((f) => f.endsWith('.svg')).sort()) {
  const svgPath = path.join(svgDir, file);
  const svg = readFileSync(svgPath, 'utf8');
  const width = /<svg[^>]*\swidth="(\d+(?:\.\d+)?)"/.exec(svg)?.[1];
  const height = /<svg[^>]*\sheight="(\d+(?:\.\d+)?)"/.exec(svg)?.[1];
  const out = path.join(outDir, file.replace(/\.svg$/, '.png'));
  const args = [svgPath, '-o', out];
  if (width && height) args.push('-w', width, '-h', height);
  execFileSync('rsvg-convert', args, { stdio: 'pipe' });
  count++;
  console.log(`assets: ${file} -> examples/shared/public/assets/${path.basename(out)}`);
}
console.log(`generated ${count} PNG files`);
