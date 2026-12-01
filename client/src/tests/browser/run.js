import { build } from 'vite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const output = resolve(root, '.ui-test');
mkdirSync(output, { recursive: true });
await build({ root, configFile: resolve(root, 'vite.config.js'), base: './', logLevel: 'error', build: { outDir: resolve(output, 'dist'), emptyOutDir: true, rollupOptions: { input: resolve(root, 'src/tests/browser/index.html') } } });
const pages = ['/', '/agents', '/agents/new', '/agents/507f1f77bcf86cd799439011/edit', '/agents/507f1f77bcf86cd799439011', '/explore', '/chat-history', '/conversations/507f1f77bcf86cd799439012', '/workflows', '/workflows/new', '/workflows/507f1f77bcf86cd799439013', '/settings', '/login', '/register', '/forgot-password', '/reset-password', '/reset-password#token=' + 'a'.repeat(64), '/missing-page', '/ui-components'];
const cases = pages.flatMap((page) => ['light', 'dark'].map((theme) => ({ page, theme, width: theme === 'dark' ? 390 : 1280 })));
cases.push({ page: '/agents', theme: 'light', width: 320 }, { page: '/agents/new', theme: 'dark', width: 768 }, { page: '/agents', theme: 'dark', width: 390, state: 'empty' }, { page: '/agents', theme: 'light', width: 390, state: 'error' }, { page: '/agents', theme: 'dark', width: 390, state: 'loading' });
cases.push({ page: '/settings', theme: 'light', width: 1280, scenario: 'delete-account' }, { page: '/settings', theme: 'dark', width: 390, scenario: 'delete-account' });
const selectedPages = new Set(process.argv.slice(2));
let failed = 0;
const results = [];
for (const [index, entry] of cases.filter((entry) => !selectedPages.size || selectedPages.has(entry.page.split('#')[0])).entries()) {
  const url = pathToFileURL(resolve(output, 'dist/src/tests/browser/index.html'));
  url.search = new URLSearchParams(entry).toString();
  const screenshot = entry.page === '/' || entry.page === '/explore' ? [`--screenshot=${resolve(output, `screenshot-${index}.png`)}`] : [];
  const result = spawnSync('google-chrome', ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-extensions', '--no-first-run', '--allow-file-access-from-files', '--hide-scrollbars', `--user-data-dir=${resolve(output, 'chrome-profile')}`, `--window-size=${entry.width},900`, '--virtual-time-budget=5000', '--dump-dom', ...screenshot, url.href], { encoding: 'utf8', timeout: 30000, maxBuffer: 6000000 });
  const match = result.stdout?.match(/<pre id="ui-test-results"[^>]*>(.*?)<\/pre>/s);
  let checks;
  try { checks = JSON.parse(match?.[1].replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')); } catch { checks = [{ name: 'Browser checks did not finish', passed: false }]; }
  const bad = checks.filter((check) => !check.passed);
  results.push({ ...entry, checks });
  if (bad.length) { failed++; console.log(`FAIL ${entry.page} ${entry.theme} ${entry.width}: ${bad.map((check) => check.name).join(', ')}`); if (!match) writeFileSync(resolve(output, 'browser-error.txt'), `${result.error || ''}\n${result.stderr}\n${result.stdout}`); }
  else console.log(`PASS ${entry.page} ${entry.theme} ${entry.width} (${checks.length} checks)`);
  if (!match) break;
}
writeFileSync(resolve(output, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.length} browser scenarios, ${failed} failures`);
process.exitCode = failed ? 1 : 0;
