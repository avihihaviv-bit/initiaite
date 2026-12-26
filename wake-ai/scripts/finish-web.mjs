// Hosts such as Vercel leave out any folder called node_modules when files are uploaded, and Expo puts the
// database engine in one. Give it another name, in the files and in everything that refers to it.
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'dist', from = join(out, 'assets/node_modules');
if (existsSync(from)) renameSync(from, join(out, 'assets/lib'));
let changed = 0;
const walk = dir => { for (const f of readdirSync(dir, { withFileTypes: true })) {
  const p = join(dir, f.name);
  if (f.isDirectory()) walk(p);
  else if (/\.(js|css|html|json|map)$/.test(f.name)) { const s = readFileSync(p, 'utf8'), n = s.replaceAll('assets/node_modules/', 'assets/lib/'); if (n !== s) { writeFileSync(p, n); changed++; } }
} };
walk(out);
if (!changed) throw new Error('nothing referred to assets/node_modules: check that the database still loads');
console.log(`renamed assets/node_modules, ${changed} files updated`);
