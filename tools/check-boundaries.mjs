import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const coreSrc = path.join(root, 'packages', 'core', 'src');

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (full.endsWith('.ts')) files.push(full);
  }
  return files;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
}

const forbidden = [
  ['window', /\bwindow\b/g],
  ['document', /\bdocument\b/g],
  ['gl.*', /\bgl\./g],
  ['WebGL*', /\bWebGL\w*/g],
  ['canvas', /\b(canvas|Canvas\w*|OffscreenCanvas)\b/g],
  ['wx./tt.', /\b(wx|tt)\./g],
  ['requestAnimationFrame', /\brequestAnimationFrame\b/g],
  ['DOM types', /\b(HTML\w+Element|ImageBitmap|ImageData|PointerEvent|TouchEvent|MouseEvent)\b/g],
  ['navigator/performance', /\b(navigator|performance)\b/g],
  ['platform imports', /from\s+['"](?!\.\/|\.\.\/)[^'"]*['"]/g]
];

let failures = 0;
const files = walk(coreSrc);
for (const file of files) {
  const source = stripComments(readFileSync(file, 'utf8'));
  const rel = path.relative(root, file);
  const lineOf = (index) => source.slice(0, index).split('\n').length;
  for (const [label, re] of forbidden) {
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(source))) {
      if (label === 'platform imports') {
        const spec = match[0];
        if (spec.includes("'@ndui/core'") || spec.includes('"@ndui/core"') || spec.includes("'@ndui/markup'") || spec.includes('"@ndui/markup"')) continue;
      }
      console.error(`${rel}:${lineOf(match.index)} forbidden core reference (${label}): ${match[0].slice(0, 60)}`);
      failures++;
    }
  }
}

const entry = path.join(coreSrc, 'index.ts');
if (!readFileSync(entry, 'utf8').includes("export * from './ui.js'")) {
  console.error('core entry missing ui export');
  failures++;
}

if (failures > 0) {
  console.error(`core boundary check FAILED (${failures} issue(s))`);
  process.exit(1);
}
console.log(`core boundary check passed (${files.length} files, no platform APIs)`);
