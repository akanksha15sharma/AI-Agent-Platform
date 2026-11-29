import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

// Run after vite build. Follow static imports only: dynamic routes load on demand.
const root = path.resolve(import.meta.dirname, '../dist');
const manifest = JSON.parse(fs.readFileSync(path.join(root, '.vite/manifest.json')));
const entry = Object.values(manifest).find((item) => item.isEntry);
const initial = new Set();
function visit(item) { if (initial.has(item.file)) return; initial.add(item.file); for (const key of item.imports || []) visit(manifest[key]); }
visit(entry);
const rows = Object.values(manifest).filter((item) => item.file.endsWith('.js')).map((item) => {
  const buffer = fs.readFileSync(path.join(root, item.file));
  return { file: item.file, initial: initial.has(item.file), bytes: buffer.length, gzipBytes: gzipSync(buffer).length };
});
console.table(rows);
for (const [label, files] of [['initial JS', rows.filter((row) => row.initial)], ['all JS', rows]]) {
  console.log(label, JSON.stringify(files.reduce((total, row) => ({ bytes: total.bytes + row.bytes, gzipBytes: total.gzipBytes + row.gzipBytes }), { bytes: 0, gzipBytes: 0 })));
}
