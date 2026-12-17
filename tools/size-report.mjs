import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const budgets = {
  markup: 8,
  core: 30,
  'layout-flex': 20,
  'layout-taffy': 10,
  'text-canvas': 10,
  'render-webgl': 15,
  'render-claygl': 10,
  'input-dom': 8,
  'input-minigame': 8,
  glue: 10
};

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (full.endsWith('.js')) files.push(full);
  }
  return files;
}

function measureDir(dir) {
  const files = walk(dir);
  const source = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const raw = Buffer.byteLength(source);
  const gz = gzipSync(Buffer.from(source)).length;
  return { files: files.length, raw, gz };
}

const rows = [];
let failed = false;
for (const [name, budgetKb] of Object.entries(budgets)) {
  const dir = path.join(root, 'packages', name, 'dist');
  const m = measureDir(dir);
  const kb = m.gz / 1024;
  const ok = kb <= budgetKb;
  if (!ok) failed = true;
  rows.push({ package: `@ndui/${name}`, files: m.files, rawKb: (m.raw / 1024).toFixed(1), gzipKb: kb.toFixed(2), budgetKb, ok });
}

const vendorDir = path.join(root, 'packages', 'render-claygl', 'vendor');
const vendor = measureDir(vendorDir);
rows.push({ package: 'claygl vendor (separate)', files: vendor.files, rawKb: (vendor.raw / 1024).toFixed(1), gzipKb: (vendor.gz / 1024).toFixed(2), budgetKb: 'n/a', ok: true });

const width = [28, 6, 9, 9, 9, 5];
const head = ['package', 'files', 'raw KB', 'gzip KB', 'budget', 'ok'];
console.log(head.map((h, i) => h.padEnd(width[i])).join(' '));
for (const r of rows) {
  const cells = [r.package, String(r.files), r.rawKb, r.gzipKb, String(r.budgetKb), r.ok ? 'yes' : 'NO'];
  console.log(cells.map((c, i) => c.padEnd(width[i])).join(' '));
}
if (failed) {
  console.error('size report FAILED: a package exceeds its gzip budget');
  process.exit(1);
}
console.log('size report passed');
