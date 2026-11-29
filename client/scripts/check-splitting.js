import fs from 'node:fs';
import assert from 'node:assert/strict';
const manifest = JSON.parse(fs.readFileSync(new URL('../dist/.vite/manifest.json', import.meta.url)));
const entry = Object.values(manifest).find((item) => item.isEntry);
const initial = new Set();
function visit(item) { initial.add(item.file); for (const key of item.imports || []) if (!initial.has(manifest[key].file)) visit(manifest[key]); }
visit(entry);
const pages = Object.entries(manifest).filter(([key]) => /^src\/pages\/.*\.jsx$/.test(key));
assert.equal(pages.length, 14, 'all fourteen page modules must remain separate');
for (const [key, page] of pages) { assert.ok(page.isDynamicEntry, `${key} is dynamically imported`); assert.ok(!initial.has(page.file), `${key} must not be fetched in the entry static graph`); }
console.log(`PASS ${pages.length} pages are dynamically split outside the initial static dependency graph`);
